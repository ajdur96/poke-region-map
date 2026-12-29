#!/usr/bin/env python3
"""X8 and C2 wild encounters check: Forge tables written into a built ROM, rolled in game, with no recompiling.

Usage (after tools/export/buildRom.py has built tests/fixtures/region-block-package into ENGINE):
    python3 tests/emu/regionEncounterTest.py ENGINE PACKAGE REGION_JSON FORGE_TABLES RESTORATION_TABLES [--want 24] [--out DIR]

PACKAGE and REGION_JSON are regionNewMapTest.py's; FORGE_TABLES is the Forge's wild_encounters.json
(tests/fixtures/encounter-slice-package/encounters); RESTORATION_TABLES is one with tables before and after habitat
restoration (tests/fixtures/restoration).

1. Test build: encounterTest.py's patches, which log each encounter the game rolls and skip the battle.
2. Every wild table of the build is compared with src/data/wild_encounters.json as regionEncounters.py encodes it,
   byte for byte: map, time of day, rate, levels and species.
3. regionBlock.py writes a ROM with Forge tables on a new map and on Route 101. The compiled tables of every
   other map must still be there, unchanged.
4. In headless mGBA (encounterDriver.c), WANT encounters each:
     new map     the nearest tall grass in the region, reached on foot from Route 101, at four clock times
     Route 101   the Forge's Night table instead of the compiled one
     untouched   the ROM as built, Route 101 at night: the compiled table (it has one for all times)
     Champion    the new map at night again, with eight badges and the game cleared
   The quick start gives badges for its field moves, so the driver takes them all away first.
   Without a badge, only the species open from the start may appear, at the zone's lowest levels; as Champion the
   locked species, high levels and evolved forms must turn up too. No form may appear below the level it can evolve
   at. The new map's tables must switch with the clock. testWildZone.py checks the odds.
5. A second ROM with RESTORATION_TABLES, by day, without a badge: grassland (T4) on the new map, forest (T2) on Route 101.
   With no biome restored, both maps give only their Pokemon from before. With the flag of T4 set, the new map must give
   newcomers, and Route 101 still none; with the flag of T2, Route 101 must.
Exit code 0 when everything holds.
"""
import argparse
import json
import os
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(REPO, 'tools', 'export'))
import encounters  # noqa: E402
import engineManifest  # noqa: E402
import mapFormat as mf  # noqa: E402
import regionBlock  # noqa: E402
import regionEncounters  # noqa: E402
import regionEvents  # noqa: E402
import regionWalkTest  # noqa: E402
import walkTest  # noqa: E402
from encounterTest import ENCOUNTER_PATCH, GLOBALS_PATCH, HOURS, LOG_MAX  # noqa: E402
from regionNewMapTest import TO_NORTH_EDGE, compileDriver, openRegion  # noqa: E402

FORGE_FOR_NEW_MAP, FORGE_FOR_ROUTE101 = 'MAP_ROUTE_1_2', 'MAP_ROUTE_1_1'  # both differ between day and night
RESTORED_FOR_ROUTE101 = 'MAP_ROUTE_2'  # of another biome than the new map's
TALL_GRASS = 0x00D
GRASS_RUN = 4  # metatiles in a row
CAPS = [15, 19, 24, 29, 31, 33, 42, 46, 58, 68]  # by badges; 9: Champion
CHAMPION, CHAMPION_WANT = 9, 60
ROUTE101_GRASS = 2, 5  # x on the start tile's row, as encounterDriver.c
CHAMPION_FLAGS = [f'FLAG_BADGE0{i}_GET' for i in range(1, 9)] + ['FLAG_SYS_GAME_CLEAR']


def compareCompiledTables(engine, rom, headersAt, constants, slots):
    """Maps whose compiled tables differ from the JSON as regionEncounters.py encodes it, and how many agree."""
    fallback = 0  # OW_TIME_OF_DAY_FALLBACK: TIME_MORNING
    wanted = {}
    for table in regionEncounters.engineGroup(engine)['encounters']:
        if 'FireRed' in table['base_label'] or 'LeafGreen' in table['base_label']:
            continue  # not in an Emerald build
        methods = {k: (table[k]['encounter_rate'], regionEncounters.monBytes(table[k], constants))
                   for k in encounters.MON_TYPES if k in table}
        wanted.setdefault(constants[table['map']], []).append({fallback: methods})
    wrong, right = [], 0
    for header in regionEncounters.compiledHeaders(rom, headersAt):
        mapId, times = regionEncounters.decodeHeader(rom, header, slots)
        if wanted.get(mapId) and wanted[mapId].pop(0) == times:
            right += 1
        else:
            wrong.append(mapId)
    return wrong + [m for m, left in wanted.items() if left], right


def meetable(mons, unlocks, zone, badges, constants):
    """{species number: lowest level it can have} of one table, by the zone's rules (src/wild_zone.c)."""
    top = CAPS[badges] + zone['top_offset']
    out, queue = {}, [(m['species'], zone['floor']) for m, need in zip(mons, unlocks) if need <= badges]
    while queue:
        species, level = queue.pop()
        if constants[species] not in out and level <= top:
            out[constants[species]] = level
            queue += [(e['to'], max(level, e['level'] + 1)) for e in zone['evolutions'] if e['from'] == species]
    return out


def nearestGrass(pkg, maps, entryMap, entry, blocked):
    """(moves from the entry, west end, east end) of the nearest run of tall grass inside the entered map."""
    metatiles = maps[entryMap]['blocks']['metatile']
    runs = {(x + i, y): (x, x + GRASS_RUN - 1) for y, row in enumerate(metatiles) for x in range(len(row) - GRASS_RUN + 1)
            if row[x:x + GRASS_RUN] == [TALL_GRASS] * GRASS_RUN for i in range(GRASS_RUN)}
    for x, y in blocked:
        maps[entryMap]['blocks']['collision'][y][x] = 1  # for the planner only; the ROM is written already
    kb = regionWalkTest.addedMetatiles.loadKb()
    grid, owner = regionWalkTest.world(pkg, maps, kb)[:2]
    cells = {o: c for c, o in owner.items()}
    start = cells[entryMap, *entry]
    path, end, _ = regionWalkTest.bfs(grid, start, grid[start][1], {cells[entryMap, *c] for c in runs})
    if path is None:
        walkTest.fail('no tall grass to walk to in the new map')
    at = owner[end][1:]
    return ''.join(path), at, runs[at]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('engine')
    ap.add_argument('package')
    ap.add_argument('region')
    ap.add_argument('tables')
    ap.add_argument('restoration')
    ap.add_argument('--want', type=int, default=24, help='encounters per run')
    ap.add_argument('--timeout', type=int, default=300)
    ap.add_argument('--out', default=None)
    ap.add_argument('--jobs', type=int, default=os.cpu_count() or 2)
    a = ap.parse_args()
    engine = os.path.abspath(a.engine)
    out = os.path.abspath(a.out or os.path.join(engine, 'region-encounter-test'))
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out)
    walkTest.patchEngine(engine, [GLOBALS_PATCH, ENCOUNTER_PATCH])
    r = subprocess.run(['make', f'-j{a.jobs}'], cwd=engine, capture_output=True, text=True)
    if r.returncode:
        walkTest.fail('test build failed:\n' + '\n'.join((r.stdout + r.stderr).splitlines()[-30:]))
    base, romPath, restoredPath = os.path.join(engine, 'pokeemerald.gba'), os.path.join(out, 'encounters.gba'), os.path.join(out, 'restoration.gba')
    manifest = engineManifest.make(engine)
    constants = dict(manifest['constants'])

    # the build's own tables
    with open(base, 'rb') as f:
        built = regionEvents.Rom(f.read())
    blockAt, _ = regionBlock.findBlock(built.data)
    compiledAt = regionBlock.compiledTables(built.data, blockAt)['wildHeaders']
    slots = {f['type']: len(f['encounter_rates']) for f in regionEncounters.engineGroup(engine)['fields']}
    wrong, right = compareCompiledTables(engine, built, compiledAt, constants, slots)
    ok = bool(right) and not wrong
    print(f'{"PASS" if ok else "FAIL"}  {right} compiled wild tables encoded byte for byte, {len(wrong)} wrong {wrong[:10] or ""}')

    # the ROM with Forge tables
    pkg, maps, entryMap, entry, paths = openRegion(a.package, a.region, out)
    region = mf.readJson(a.region)
    region['encounters'] = {'tables': os.path.abspath(a.tables),
                            'maps': {FORGE_FOR_NEW_MAP: entryMap, FORGE_FOR_ROUTE101: 'MAP_ROUTE101'}}
    regionPath = os.path.join(out, 'region.json')
    mf.writeJson(regionPath, region)
    info = regionBlock.writeRom(base, romPath, paths, engine, regionPath, manifest)
    region['encounters'] = {'tables': os.path.abspath(a.restoration),
                            'maps': {FORGE_FOR_NEW_MAP: entryMap, RESTORED_FOR_ROUTE101: 'MAP_ROUTE101'}}
    mf.writeJson(regionPath, region)
    regionBlock.writeRom(base, restoredPath, paths, engine, regionPath, manifest)
    with open(romPath, 'rb') as f:
        written = regionEvents.Rom(f.read())
    route = walkTest.mapId(engine, 'Route101')
    newMap = dict(zip(maps, regionEvents.newMapNumbers(engine, len(maps))))[entryMap]
    routeId, newMapId = route[0] << 8 | route[1], newMap[0] << 8 | newMap[1]
    writtenAt = regionBlock.ROM_BASE + blockAt + int.from_bytes(written.data[blockAt + 0x38:blockAt + 0x3C], 'little')
    before = regionEncounters.compiledHeaders(built, compiledAt)
    after = regionEncounters.compiledHeaders(written, writtenAt)
    kept = [h for h in before if h[0] << 8 | h[1] != routeId]
    keptOk = after[:len(kept)] == kept and [h[0] << 8 | h[1] for h in after[len(kept):]] == [routeId, newMapId]
    end = blockAt + info['capacity']
    inside = built.data[:blockAt] == written.data[:blockAt] and built.data[end:] == written.data[end:]
    print(f'{"PASS" if keptOk else "FAIL"}  {len(kept)} other tables kept, 2 maps with Forge tables; {info["used"]} block bytes')
    print(f'{"PASS" if inside else "FAIL"}  nothing changed outside the block')
    ok = ok and keptOk and inside

    # what each run may meet
    forge, tables = {}, mf.readJson(a.tables)
    zones = tables['zone_progression']
    for table in encounters.mapsGroup(tables, a.tables)['encounters']:
        if 'land_mons' in table:
            time = encounters.splitLabel(table['base_label'])[1]
            forge[table['map'], time] = table['land_mons']['mons'], zones[table['map']]['unlocks'][time]['land_mons']

    def forgeRun(name, time, badges=0):
        """{species: lowest level}, (floor, top), wanted encounters."""
        zone = zones[name]
        return (meetable(*forge[name, time], zone, badges, constants), (zone['floor'], max(zone['floor'], CAPS[badges] + zone['top_offset'])),
                CHAMPION_WANT if badges == CHAMPION else a.want)
    vanilla = next(t for t in regionEncounters.engineGroup(engine)['encounters'] if t['map'] == 'MAP_ROUTE101')
    vanilla = vanilla['land_mons']['mons']
    vanillaRun = ({constants[m['species']]: min(n['min_level'] for n in vanilla if n['species'] == m['species']) for m in vanilla},
                  (min(m['min_level'] for m in vanilla), max(m['max_level'] for m in vanilla)), a.want)
    person = next(m for m in region['maps'] if m['map'] == maps[entryMap]['map']['name'])['object_events'][0]
    path, grass, (west, east) = nearestGrass(pkg, maps, entryMap, entry, [(person['x'], person['y'])])
    path = ''.join(k for k, _, _ in TO_NORTH_EDGE) + 'U' + path
    flagsAt = walkTest.saveOffset(engine, 'flags')
    champion, none = (','.join(f'{flagsAt + constants[f] // 8}:{sign * (1 << constants[f] % 8)}' for f in CHAMPION_FLAGS)
                      for sign in (1, -1))
    toGrass = ['L' * (walkTest.START[0] - ROUTE101_GRASS[1]), *map(str, ROUTE101_GRASS)]
    runs = {f'new map, {time}': (romPath, time, forgeRun(FORGE_FOR_NEW_MAP, time), [path, str(west), str(east), none], [*newMap, *grass])
            for time in encounters.TIMES}
    runs['new map, Champion'] = (romPath, 'Night', forgeRun(FORGE_FOR_NEW_MAP, 'Night', CHAMPION),
                                 [path, str(west), str(east), champion], [*newMap, *grass])
    runs['Route 101, Night'] = romPath, 'Night', forgeRun(FORGE_FOR_ROUTE101, 'Night'), [*toGrass, none], None

    # before and after restoration
    both = mf.readJson(a.restoration)
    biomes = both['restoration']['biomes']
    stages = {'before': (encounters.mapsGroup(both, a.restoration)['encounters'], both['zone_progression']),
              'after': (both['restoration']['encounters'], both['restoration']['zone_progression'])}

    def dayRun(name, stage):
        table, zone = next(t for t in stages[stage][0] if t['map'] == name and t['base_label'].endswith('_Day')), stages[stage][1][name]
        mons = table['land_mons']['mons']
        return meetable(mons, [0] * len(mons), zone, 0, constants), (zone['floor'], max(zone['floor'], CAPS[0] + zone['top_offset'])), a.want
    newBiome, routeBiome = biomes[FORGE_FOR_NEW_MAP], biomes[RESTORED_FOR_ROUTE101]
    restored = {b: f'{none},{flagsAt + constants["FLAG_RESTORED_" + b] // 8}:{1 << constants["FLAG_RESTORED_" + b] % 8}' for b in (newBiome, routeBiome)}
    newcomers = {}  # by run: species only the tables after restoration have
    for where, name, biome, stage in (('new map', FORGE_FOR_NEW_MAP, None, 'before'), ('new map', FORGE_FOR_NEW_MAP, newBiome, 'after'),
                                      ('Route 101', RESTORED_FOR_ROUTE101, newBiome, 'before'), ('Route 101', RESTORED_FOR_ROUTE101, routeBiome, 'after')):
        run = f'{where} ({biomes[name]}), Day, {biome or "nothing"} restored'
        walk = ([path, str(west), str(east)], [*newMap, *grass]) if where == 'new map' else (toGrass, None)
        runs[run] = restoredPath, 'Day', dayRun(name, stage), [*walk[0], restored.get(biome, none)], walk[1]
        if stage == 'after':
            newcomers[run] = set(dayRun(name, 'after')[0]) - set(dayRun(name, 'before')[0])
    runs['untouched ROM, Route 101, Night'] = base, 'Night', vanillaRun, [], None

    driver = compileDriver('encounterDriver', out)
    saveBlock, log, count = (f'0x{walkTest.symbolAddress(engine, s):08X}'
                             for s in ('gSaveBlock1Ptr', 'gEncounterTestLog', 'gEncounterTestCount'))
    running = []
    for i, (name, (rom, time, (_, _, want), extra, _)) in enumerate(runs.items()):
        resultPath = os.path.join(out, f'encounters_{i}.json')
        running.append((name, resultPath, subprocess.Popen(
            [driver, rom, resultPath, saveBlock, *map(str, route), *map(str, walkTest.START), log, count, str(LOG_MAX),
             str(HOURS[time]), str(want), *extra], env=dict(os.environ, TZ='UTC'), stdout=subprocess.DEVNULL)))
    names = {}
    for name, value in constants.items():
        if name.startswith('SPECIES_'):
            names.setdefault(value, name[len('SPECIES_'):])
    results, rolled = {}, {}
    for name, resultPath, process in running:
        try:
            process.wait(timeout=a.timeout)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()
            print(f'{name}: driver stopped after {a.timeout}s')
        try:
            result = mf.readJson(resultPath)
        except (OSError, ValueError):
            result = {'ok': False, 'encounters': [], 'error': 'the driver never finished'}
        rom, time, (table, (floor, top), want), _, at = runs[name]
        rolls = result['encounters']
        rolled[name] = [e['species'] for e in rolls]
        seen = sorted({names.get(s, str(s)) for s in rolled[name]})
        problems = [result['error']] if result.get('error') else []
        if name in newcomers and not newcomers[name] & set(rolled[name]):
            problems.append('no newcomer after restoration')
        if len(rolls) < want:
            problems.append(f'{len(rolls)} encounters, wanted {want}')
        if at and result.get('arrived') != at:
            problems.append(f'arrived at {result.get("arrived")}, wanted {at}')
        if set(rolled[name]) - set(table):
            problems.append(f'not in the table: {sorted(names.get(s, str(s)) for s in set(rolled[name]) - set(table))}')
        levels = [e['level'] for e in rolls] or [0]
        if min(levels) < floor or max(levels) > top:
            problems.append(f'levels {min(levels)}-{max(levels)}, the range is {floor}-{top}')
        early = sorted({f'{names.get(e["species"])} at {e["level"]}' for e in rolls if e['level'] < table.get(e['species'], 0)})
        if early:
            problems.append(f'evolved too early: {early}')
        # a map with one table for all times reports the time it falls back to, Morning
        wantTime = 0 if rom is base else encounters.TIMES.index(time)
        if {e['time'] for e in rolls} != {wantTime}:
            problems.append(f'time of day {sorted({e["time"] for e in rolls})}, wanted {wantTime}')
        print(f'{"FAIL" if problems else "PASS"}  {name}: levels {min(levels)}-{max(levels)}; {", ".join(seen)}{"; " + "; ".join(problems) if problems else ""}')
        ok = ok and not problems
        results[name] = {'encounters': len(rolls), 'seen': seen, 'levels': [min(levels), max(levels)], 'arrived': result.get('arrived'), 'problems': problems}

    # had the new map used its Morning table at night, each roll would be in the Night table with chance pIn
    rates = next(f['encounter_rates'] for f in regionEncounters.engineGroup(engine)['fields'] if f['type'] == 'land_mons')
    night = runs['new map, Night'][2][0]
    morning = [(constants[m['species']] in night, rate) for m, need, rate in zip(*forge[FORGE_FOR_NEW_MAP, 'Morning'], rates) if need == 0]
    pIn = sum(rate for shared, rate in morning if shared) / sum(rate for _, rate in morning)
    chance = pIn ** len(rolled['new map, Night'])
    switched = chance < 1e-3
    print(f'{"PASS" if switched else "FAIL"}  the new map\'s tables switch with the clock: chance of the night rolls from '
          f'the Morning table {chance:.1e}')
    ok = ok and switched

    # badges bring back locked species, raise levels and let families evolve
    start, (mons, unlocks) = runs['new map, Night'][2], forge[FORGE_FOR_NEW_MAP, 'Night']
    slotSpecies = {constants[m['species']] for m in mons}
    openMons = [m for m, need in zip(mons, unlocks) if need == 0]
    openLines = meetable(openMons, [0] * len(openMons), zones[FORGE_FOR_NEW_MAP], CHAMPION, constants)
    champion = mf.readJson(running[list(runs).index('new map, Champion')][1])['encounters'] if rolled['new map, Champion'] else []
    signs = {'levels above the first range': sum(e['level'] > start[1][1] for e in champion),
             'evolved forms': sum(e['species'] not in slotSpecies for e in champion),
             'of families locked at the start': sum(e['species'] not in openLines for e in champion)}
    healed = all(signs.values())
    print(f'{"PASS" if healed else "FAIL"}  as Champion, of {len(champion)}: ' + ', '.join(f'{n} {what}' for what, n in signs.items()))
    ok = ok and healed
    os.remove(romPath)
    os.remove(restoredPath)
    with open(os.path.join(out, 'regionEncounterResult.json'), 'w') as f:
        json.dump({'ok': ok, 'compiledTables': {'right': right, 'wrong': wrong}, 'runs': results}, f, indent=1)
    print('region encounter test', 'passed' if ok else 'FAILED')
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
