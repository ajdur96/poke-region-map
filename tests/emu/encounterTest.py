#!/usr/bin/env python3
"""Time-of-day encounters seen in game (X3): does the ROM roll the Forge's table for the time on the clock?

Usage (after tools/export/buildRom.py has built a package with "encounters" into ENGINE):
    python3 tests/emu/encounterTest.py ENGINE PACKAGE [--map MAP_ROUTE101] [--want 24] [--out DIR]

1. Test build: the quick-start patches (tools/export/quickStart.py) plus one more: when the game
   rolls a land encounter it logs (species | timeOfDay << 16 | level << 24) to gEncounterTestLog and skips the battle,
   so one walk can collect many encounters. The roll itself is the game's own: same header lookup,
   time of day and slot odds as a real encounter.
2. For each time of day it runs encounterDriver.c with the cartridge clock fixed (TZ=UTC) at an hour in
   that period of the engine's OW_TIMES_OF_DAY (GEN_LATEST on 1.17.2: Morning 6-10, Day 10-19,
   Evening 19-20, Night 20-6) and paces Route 101's tall grass until WANT encounters are logged.
3. Checks, per run: the game's time of day is the one the clock says, and every species rolled is in
   the package's table for that map and time. Across runs: for at least one time, the chance that
   all its rolls would have landed in its table had the game used the Morning (fallback) table
   instead is below 1 in 1,000, so the tables really switch.

Needs what walkTest.py needs. Exit code 0 when every check passes.
"""
import argparse
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(REPO, 'tools', 'export'))
import walkTest  # noqa: E402
import encounters  # noqa: E402

MAP = 'MAP_ROUTE101'  # the walk paces Route 101's grass west of walkTest's start tile
LOG_MAX = 64
HOURS = {'Morning': 8, 'Day': 13, 'Evening': 19, 'Night': 23}  # all inside GEN_LATEST's periods
TIME_INDEX = {t: i for i, t in enumerate(encounters.TIMES)}  # enum TimeOfDay order

ENCOUNTER_PATCH = (
    'src/wild_encounter.c',
    '                // try a regular wild land encounter\n'
    '                if (TryGenerateWildMon(gWildMonHeaders[headerId].encounterTypes[timeOfDay].landMonsInfo, '
    'WILD_AREA_LAND, WILD_CHECK_REPEL | WILD_CHECK_KEEN_EYE) == TRUE)\n'
    '                {\n',
    '                // try a regular wild land encounter\n'
    '                if (TryGenerateWildMon(gWildMonHeaders[headerId].encounterTypes[timeOfDay].landMonsInfo, '
    'WILD_AREA_LAND, WILD_CHECK_REPEL | WILD_CHECK_KEEN_EYE) == TRUE)\n'
    '                {\n'
    f'                    // encounterTest: log the roll and skip the battle\n'
    f'                    if (gEncounterTestCount < {LOG_MAX})\n'
    '                        gEncounterTestLog[gEncounterTestCount] = GetMonData(&gParties[B_TRAINER_OPPONENT_A][0], MON_DATA_SPECIES) | ((u32)timeOfDay << 16)\n'
    '                                                                  | (GetMonData(&gParties[B_TRAINER_OPPONENT_A][0], MON_DATA_LEVEL) << 24);\n'
    '                    gEncounterTestCount++;\n'
    '                    return FALSE;\n',
)
GLOBALS_PATCH = (
    'src/wild_encounter.c',
    'EWRAM_DATA bool8 gIsFishingEncounter = 0;\n',
    'EWRAM_DATA bool8 gIsFishingEncounter = 0;\n'
    f'EWRAM_DATA u32 gEncounterTestLog[{LOG_MAX}] = {{0}}; // encounterTest\n'
    'EWRAM_DATA u32 gEncounterTestCount = 0; // encounterTest\n',
)


def expectedTables(packageDir, mapConst):
    """{time: [species constant per slot]} for the engine map, read from the package the way install() maps it,
    and the land slot rates."""
    pkg = json.load(open(os.path.join(packageDir, 'forge_package.json'), encoding='utf-8'))
    spec = pkg['encounters']
    forge = json.load(open(os.path.join(packageDir, spec['tables']), encoding='utf-8'))
    remap = spec.get('maps')
    out = {}
    for e in encounters.mapsGroup(forge, spec['tables'])['encounters']:
        dst = remap.get(e['map']) if remap is not None else e['map']
        if dst != mapConst or 'land_mons' not in e:
            continue
        t = encounters.splitLabel(e['base_label'])[1]
        out[t] = [m['species'] for m in e['land_mons']['mons']]
    rates = next(f['encounter_rates'] for f in encounters.mapsGroup(forge, spec['tables'])['fields'] if f['type'] == 'land_mons')
    return out, rates


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('engine')
    ap.add_argument('package')
    ap.add_argument('--want', type=int, default=24, help='encounters per time of day')
    ap.add_argument('--timeout', type=int, default=300, help='seconds per run')
    ap.add_argument('--out', default=None)
    ap.add_argument('--jobs', type=int, default=os.cpu_count() or 2)
    a = ap.parse_args()
    engine, packageDir = os.path.abspath(a.engine), os.path.abspath(a.package)
    out = os.path.abspath(a.out or os.path.join(engine, 'encounter-test'))
    os.makedirs(out, exist_ok=True)

    tables, rates = expectedTables(packageDir, MAP)
    if set(tables) != set(encounters.TIMES):
        walkTest.fail(f'the package has land tables for {sorted(tables)} on {MAP}; the test needs all four times')
    species = encounters.engineSpecies(engine)
    names = {}
    for name, num in species.items():
        names.setdefault(num, name)  # first name wins: the enum lists the real constant before its aliases
    want = {t: {species[s] for s in v} for t, v in tables.items()}

    walkTest.patchEngine(engine, [GLOBALS_PATCH, ENCOUNTER_PATCH])
    r = subprocess.run(['make', f'-j{a.jobs}'], cwd=engine, capture_output=True, text=True)
    if r.returncode:
        walkTest.fail('test build failed:\n' + '\n'.join((r.stdout + r.stderr).splitlines()[-30:]))

    driver = os.path.join(out, 'encounterDriver')
    flags = subprocess.run(['pkg-config', '--cflags', '--libs', 'libmgba'], capture_output=True, text=True)
    libs = flags.stdout.split() if flags.returncode == 0 else ['-lmgba']
    r = subprocess.run(['cc', '-O1', '-o', driver, os.path.join(HERE, 'encounterDriver.c'), *libs],
                       capture_output=True, text=True)
    if r.returncode:
        walkTest.fail('encounterDriver.c did not compile:\n' + r.stderr[-3000:])

    group, num = walkTest.mapId(engine, 'Route101')
    sym = lambda n: f'0x{walkTest.symbolAddress(engine, n):08X}'  # noqa: E731
    env = dict(os.environ, TZ='UTC')
    results, allOk = {}, True
    for t, hour in HOURS.items():
        resultPath = os.path.join(out, f'encounters_{t}.json')
        if os.path.exists(resultPath):
            os.remove(resultPath)
        cmd = [driver, os.path.join(engine, 'pokeemerald.gba'), resultPath, sym('gSaveBlock1Ptr'), str(group), str(num),
               str(walkTest.START[0]), str(walkTest.START[1]), sym('gEncounterTestLog'), sym('gEncounterTestCount'),
               str(LOG_MAX), str(hour), str(a.want)]
        print('running:', ' '.join(cmd), flush=True)
        try:
            subprocess.run(cmd, timeout=a.timeout, env=env)
        except subprocess.TimeoutExpired:
            print(f'driver stopped after {a.timeout}s')
        if not os.path.exists(resultPath):
            walkTest.fail(f'no {resultPath}: the driver never finished')
        res = json.load(open(resultPath))
        rolls = res.get('encounters', [])
        seen = sorted({names.get(e['species'], str(e['species'])) for e in rolls})
        wrongTime = [e for e in rolls if e['time'] != TIME_INDEX[t]]
        outside = sorted({names.get(e['species'], str(e['species'])) for e in rolls if e['species'] not in want[t]})
        checks = [
            (f'{t} ({hour:02d}:30): {len(rolls)} encounters, wanted {a.want}', bool(res.get('ok'))),
            (f'{t}: the game\'s time of day is {t}'
             + (f' (got {sorted({e["time"] for e in wrongTime})})' if wrongTime else ''), bool(rolls) and not wrongTime),
            (f'{t}: every species is in the {t} table' + (f' (not in it: {", ".join(outside)})' if outside else ''),
             bool(rolls) and not outside),
        ]
        for name, ok in checks:
            print(f'{"PASS" if ok else "FAIL"}  {name}')
            allOk &= ok
        print(f'      seen: {", ".join(s.replace("SPECIES_", "") for s in seen)}')
        if res.get('error'):
            print('ERROR:', res['error'])
        results[t] = {'hour': hour, 'rolls': len(rolls), 'seen': seen, 'ok': all(ok for _, ok in checks)}

    # had the game rolled the Morning table at time t, each roll lands in t's table with chance pIn
    switched = {}
    for t in HOURS:
        if t == 'Morning' or not results[t]['ok']:
            continue
        pIn = sum(r for s, r in zip(tables['Morning'], rates) if species[s] in want[t]) / sum(rates)
        switched[t] = pIn ** results[t]['rolls']
    ok = any(c < 1e-3 for c in switched.values())
    print(f'{"PASS" if ok else "FAIL"}  tables switch with the clock: chance of these rolls from the Morning table '
          + ', '.join(f'{t} {c:.1e}' for t, c in switched.items()))
    allOk &= ok
    json.dump({'ok': bool(allOk), 'map': MAP, 'runs': results, 'switchedAt': switched},
              open(os.path.join(out, 'encounterResult.json'), 'w'), indent=1)
    print('encounter test', 'passed' if allOk else 'FAILED', f'(results in {out})')
    sys.exit(0 if allOk else 1)


if __name__ == '__main__':
    main()
