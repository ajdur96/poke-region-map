#!/usr/bin/env python3
"""X8 Fly and heal locations check: a new town that Fly and blackouts lead to, written into a built ROM.

Usage (after tools/export/buildRom.py has built tests/fixtures/region-block-package into ENGINE):
    python3 tests/emu/regionFlyTest.py ENGINE PACKAGE REGION_JSON TOWN_MAP [--out DIR] [--timeout 300]

PACKAGE and REGION_JSON are regionNewMapTest.py's; TOWN_MAP is a Forge Town Map export
(tests/fixtures/encounter-slice-package/townMap).

1. Test build: walkTest's quick start, plus FLY and the badge it needs.
2. Every heal location in the build is compared with heal_locations.json as regionHealing.py encodes it.
3. regionBlock.py makes the new map north of Route 101 a town: it takes Petalburg's map section, marks Petalburg
   visited, and Petalburg's heal location is moved into it. One ROM gives the town a healer (Oldale's nurse), the
   other none.
4. In headless mGBA (scriptDriver.c):
     healer      walk in: Petalburg turns from not visited to visited. Walk back out, open the Fly map, pick the town
                 at its place on the Forge's Town Map, land there. Black out: the nurse heals the party
     no healer   the same, and the blackout ends in the town
     as built    Oldale is visited: Fly leads to the compiled heal location
Exit code 0 when everything holds and the ROMs changed only inside the block.
"""
import argparse
import json
import os
import re
import shutil
import struct
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(REPO, 'tools', 'export'))
import engineManifest  # noqa: E402
import mapFormat as mf  # noqa: E402
import regionBlock  # noqa: E402
import regionEvents  # noqa: E402
import regionHealing  # noqa: E402
import walkTest  # noqa: E402
from regionEventTest import STRING_VAR_4, steps  # noqa: E402
from regionNewMapTest import KEYS, TO_NORTH_EDGE, compileDriver, openRegion  # noqa: E402

FLY_PATCH = (
    'src/overworld.c',
    '    NewGameInitData();\n    ResetInitialPlayerAvatarState();\n    PlayTimeCounter_Start();\n',
    '    NewGameInitData();\n'
    '    SetMonMoveSlot(&gParties[B_TRAINER_PLAYER][0], MOVE_FLY, 0); // regionFlyTest\n'
    '    FlagSet(FLAG_BADGE06_GET); // regionFlyTest\n'
    '    ResetInitialPlayerAvatarState();\n    PlayTimeCounter_Start();\n')
SECTION, FLAG, HEAL = 'MAPSEC_PETALBURG_CITY', 'FLAG_VISITED_PETALBURG_CITY', 'HEAL_LOCATION_PETALBURG_CITY'
CENTER, NURSE = 'MAP_OLDALE_TOWN_POKEMON_CENTER_1F', 'LOCALID_OLDALE_NURSE'
ROUTE_SIZE = 20  # Route 101 is 20x20
BLACKOUT = 'EventScript_FieldWhiteOut'
CENTER_CELL = regionHealing.CENTER_X, regionHealing.CENTER_Y


def compareCompiledHealing(engine, rom, constants):
    """Heal locations of the build that differ from the JSON as regionHealing.py encodes it, and how many agree."""
    names = regionEvents.Names({'constants': constants, 'scripts': {}})
    entries = mf.readJson(os.path.join(engine, 'src', 'data', 'heal_locations.json'))['heal_locations']
    places, centers, healers = (walkTest.symbolAddress(engine, s) for s in (
        'sHealLocations', 'sWhiteoutRespawnHealCenterMapIdxs', 'sWhiteoutRespawnHealerNpcIds'))
    wrong = []
    for entry in entries:
        i = constants[entry['id']] - 1
        coded = regionHealing.encodeLocation(entry, names, entry['id'])
        if (coded[:6], coded[8:16], coded[16:17]) != (rom.read(places + 8 * i, 6), rom.read(centers + 8 * i, 8), rom.read(healers + i, 1)):
            wrong.append(entry['id'])
    return wrong, len(entries) - len(wrong)


def cursorMoves(start, end):
    dx, dy = end[0] - start[0], end[1] - start[1]
    return [f'tap|cursor|{key}|20' for key, n in (('LEFT', -dx), ('RIGHT', dx), ('UP', -dy), ('DOWN', dy)) for _ in range(n)]


def fly(start, square, landing, mapNumber):
    """From the overworld: Start menu, Pokemon, Mudkip, FLY, the square on the map, and landing there."""
    return (['tap|Start menu|START|40', 'tap|to POKEMON|DOWN|12', 'tap|party|A|200', 'tap|Mudkip|A|40', 'tap|to FLY|DOWN|12',
             'tap|FLY|A|300', *cursorMoves(start, square), 'shot|the Fly map|10']
            + [f'go|fly there|A|{landing[0]}|{landing[1]}|{mapNumber[0]}|{mapNumber[1]}|2000', 'tap|land|-|400'])


def squareOf(layout, section):
    return next((x, y) for y, row in enumerate(layout) for x, name in enumerate(row) if name == section)


def cursorStart(section, cell):
    """The Town Map square the cursor opens on, for a player at cell on a map as big as Route 101 (region_map.c)."""
    return tuple(section[at] + min(c // max(ROUTE_SIZE // section[size], 1), section[size] - 1)
                 for at, size, c in (('x', 'width', cell[0]), ('y', 'height', cell[1])))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('engine')
    ap.add_argument('package')
    ap.add_argument('region')
    ap.add_argument('townMap')
    ap.add_argument('--timeout', type=int, default=300)
    ap.add_argument('--out', default=None)
    ap.add_argument('--jobs', type=int, default=os.cpu_count() or 2)
    a = ap.parse_args()
    engine = os.path.abspath(a.engine)
    out = os.path.abspath(a.out or os.path.join(engine, 'region-fly-test'))
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out)
    walkTest.patchEngine(engine, [FLY_PATCH])
    r = subprocess.run(['make', f'-j{a.jobs}'], cwd=engine, capture_output=True, text=True)
    if r.returncode:
        walkTest.fail('test build failed:\n' + '\n'.join((r.stdout + r.stderr).splitlines()[-30:]))
    base = os.path.join(engine, 'pokeemerald.gba')
    manifest, charmap = engineManifest.make(engine), regionEvents.loadCharmap(engine)
    constants = manifest['constants']
    with open(base, 'rb') as f:
        before = f.read()
    wrong, right = compareCompiledHealing(engine, regionEvents.Rom(before), constants)
    ok = bool(right) and not wrong
    print(f'{"PASS" if ok else "FAIL"}  {right} compiled heal locations encoded byte for byte, {len(wrong)} wrong {wrong[:5] or ""}')

    # the region: newMaps.json, with its first new map as a town
    _, maps, entryMap, entry, paths = openRegion(a.package, a.region, out)
    region = mf.readJson(a.region)
    town = next(m for m in region['maps'] if m['map'] == maps[entryMap]['map']['name'])
    person = town['object_events'][0]
    person['script'] = BLACKOUT
    square = person['x'] + 2, person['y']  # one step from the person
    town.update(region_map_section=SECTION, on_transition={'set_flags': [FLAG], 'set_respawn': HEAL})
    region['townMap'] = os.path.relpath(os.path.abspath(a.townMap), out)
    export = mf.readJson(os.path.join(a.townMap, 'region_export.json'))
    routeSection = next(s for s in export['sections'] if s['id'] == 'MAPSEC_ROUTE_101')
    heal = {'id': HEAL, 'map': entryMap, 'x': square[0], 'y': square[1]}
    healer = {'respawn_map': CENTER, 'respawn_npc': NURSE}

    routeId = walkTest.mapId(engine, 'Route101')
    townId = dict(zip(maps, regionEvents.newMapNumbers(engine, len(maps))))[entryMap]
    centerId = constants[CENTER] >> 8, constants[CENTER] & 0xFF
    saveBlock, var4 = (f'0x{walkTest.symbolAddress(engine, s):08X}' for s in ('gSaveBlock1Ptr', STRING_VAR_4))
    source = open(os.path.join(engine, 'data', 'event_scripts.s'), encoding='utf-8').read()
    text = re.search(r'gText_FirstShouldRestoreMonsHealth::\n((?:\t\.string ".*"\n)+)', source).group(1)
    nurseSays = regionEvents.encodeText(''.join(re.findall(r'"(.*)"', text)).rstrip('$').replace('\\n', '\n'), charmap, 'nurse')

    x, y = TO_NORTH_EDGE[-1][1:]
    visit = ([f'flag|town not visited yet|{constants[FLAG]}|0|-|10'] + steps(*[(KEYS[k], cx, cy) for k, cx, cy in TO_NORTH_EDGE])
             + [f'go|into the town|UP|{entry[0]}|{entry[1]}|{townId[0]}|{townId[1]}|200',
                f'flag|town visited|{constants[FLAG]}|1|-|60',
                f'go|back to Route 101|DOWN|{x}|{y}|{routeId[0]}|{routeId[1]}|200'])
    flight = fly(cursorStart(routeSection, (x, y)), squareOf(export['layout'], SECTION), square, townId)
    blackOut = [*steps(('LEFT', square[0] - 1, square[1])), 'tap|face the person|LEFT|30', 'tap|black out|A|250', 'tap|next box|A|250']
    inTown = ['tap|close the box|A|60', f'at|wake up in the town|{square[0]}|{square[1]}|{townId[0]}|{townId[1]}|1200']
    inCenter = [f'go|wake up at the nurse|A|{CENTER_CELL[0]}|{CENTER_CELL[1]}|{centerId[0]}|{centerId[1]}|1200',
                f'mem|the nurse heals the party|{var4}|0|{nurseSays.hex()}|A|1200']
    visited = constants['FLAG_VISITED_OLDALE_TOWN']
    vanillaLayout = [re.findall(r'MAPSEC_\w+', line) for line in open(os.path.join(
        engine, 'src', 'data', 'region_map', 'region_map_layout.h'), encoding='utf-8') if 'MAPSEC_' in line]
    oldale = next(e for e in mf.readJson(os.path.join(engine, 'src', 'data', 'heal_locations.json'))['heal_locations']
                  if e['id'] == 'HEAL_LOCATION_OLDALE_TOWN')
    oldaleId = constants[oldale['map']] >> 8, constants[oldale['map']] & 0xFF
    cases = {
        'healer': (dict(heal, **healer), visit + flight + blackOut + inCenter),
        'noHealer': (heal, visit + flight + blackOut + inTown),
        'asBuilt': (None, [f'setflag|Oldale visited|{visited}'] + fly(squareOf(vanillaLayout, 'MAPSEC_ROUTE_101'), squareOf(
            vanillaLayout, 'MAPSEC_OLDALE_TOWN'), (oldale['x'], oldale['y']), oldaleId))}

    driver, running, results = compileDriver('scriptDriver', out), [], {}
    for name, (location, actions) in cases.items():
        caseOut, rom = os.path.join(out, name), base
        os.makedirs(caseOut)
        if location:
            regionPath, rom = os.path.join(out, name + '.json'), os.path.join(out, name + '.gba')
            mf.writeJson(regionPath, dict(region, healLocations=[location]))
            info = regionBlock.writeRom(base, rom, paths, engine, regionPath, manifest)
            with open(rom, 'rb') as f:
                after = f.read()
            at, end = info['blockOffset'], info['blockOffset'] + info['capacity']
            inside = before[:at] == after[:at] and before[end:] == after[end:]
            print(f'{"PASS" if inside else "FAIL"}  {name}: nothing changed outside the block')
            ok = ok and inside
        actionsPath = os.path.join(caseOut, 'actions.txt')
        with open(actionsPath, 'w', encoding='utf-8') as f:
            f.write('\n'.join(actions) + '\n')
        running.append((name, rom, caseOut, len(actions), subprocess.Popen(
            [driver, rom, caseOut, saveBlock, str(walkTest.saveOffset(engine, 'flags')), *map(str, routeId), *map(str, walkTest.START), actionsPath])))
    for name, rom, caseOut, wanted, process in running:
        try:
            process.wait(timeout=a.timeout)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()
            print(f'{name}: driver stopped after {a.timeout}s')
        path = os.path.join(caseOut, 'scriptResult.json')
        result = json.load(open(path)) if os.path.exists(path) else {}
        done = result.get('actions', [])
        for action in done:
            if not action['ok'] or not action['name'].startswith(('cursor', 'up to', 'right to')):
                print(f'{"PASS" if action["ok"] else "FAIL"}  {name}: {action["name"]:<28} at {action["at"]}, {action["frames"]} frames')
        passed = bool(result.get('ok')) and len(done) == wanted
        print(f'{name}: {"passed" if passed else "FAILED"} ({sum(d["ok"] for d in done)} of {wanted} actions)')
        ok, results[name] = ok and passed, result
        if rom != base:
            os.remove(rom)
    with open(os.path.join(out, 'regionFlyResult.json'), 'w') as f:
        json.dump({'ok': ok, 'healLocations': {'right': right, 'wrong': wrong}, 'cases': results}, f, indent=1)
    print('region fly test', 'passed' if ok else 'FAILED')
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
