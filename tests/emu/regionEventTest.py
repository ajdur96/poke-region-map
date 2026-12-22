#!/usr/bin/env python3
"""X8 maps check: headers, connections, people, signs, triggers and warps written into a built ROM as data, with no recompiling.

Usage (after tools/export/buildRom.py has built tests/fixtures/region-block-package into ENGINE):
    python3 tests/emu/regionEventTest.py ENGINE REGION_JSON LINKS_JSON MAP_JSON [--out DIR] [--timeout 300]

REGION_JSON is tests/fixtures/region-events/route101Events.json, LINKS_JSON route101Links.json beside it,
MAP_JSON the package map of Route 101.

1. Test build: walkTest's quick start patches, then make (nothing to do after regionBlockTest.py), then
   tools/export/engineManifest.py.
2. Every compiled map: its map.json through regionEvents' encoders must give the ROM's own event tables, header
   fields and connections, byte for byte. That proves them and the manifest on everything vanilla uses.
3. Three ROMs from the build by tools/export/regionBlock.py alone:
     compiled  empty block: Route 101 is as built, the old sign shows its compiled text
     written   Route 101 with a new sign and a door in the fence (its layout) and the events of REGION_JSON:
               a trigger speaks once; the new sign reads right; a new person blocks the way and talks; the door
               leads into a house in Oldale whose exit now leads back to the door; a new trainer sees the
               player, walks up, and battles under the file's name with the file's Pokemon; losing sets the
               trainer flag; spoken to again, they say the "after" text
     linked    with LINKS_JSON: Route 101 has other music, rain and another name, and its north edge leads to
               Route 103 instead of Oldale, and back
4. All run in headless mGBA (scriptDriver.c), which reads texts, opponent, flag and header from memory.
   The ROMs must differ only inside the block.
Writes regionEventResult.json in --out; exit code 0 when everything holds.
"""
import argparse
import copy
import json
import os
import re
import shutil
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
import walkTest  # noqa: E402

FLAGS_OFFSET = 0x1270        # SaveBlock1.flags (include/global.h)
TRAINER_FLAGS_START = 0x500  # include/constants/flags.h
BATTLE_MON_SIZE = 140        # struct BattlePokemon; species is its first field
STRING_VAR_4, BATTLE_TEXT, BATTLE_TEXT_SIZE = 'gStringVar4', 'gDisplayedStringBattle', 425


def steps(*moves):
    """(key, x, y) -> driver lines."""
    return [f'step|{k.lower()} to {x},{y}|{k}|{x}|{y}' for k, x, y in moves]


DOOR = (0x287, 1, 0)  # metatile, collision, elevation of Oldale's house door (same tilesets as Route 101)
SIGN = (0x003, 1, 0)  # the sign Route 101 already has at 5,9
DOOR_AT, SIGN_AT = (9, 6), (7, 9)
OVER_THE_LEDGE = steps(('DOWN', 8, 4), ('DOWN', 8, 5), ('DOWN', 8, 7), ('DOWN', 8, 8))


def editedMap(pkgMap):
    m = copy.deepcopy(pkgMap)
    for (x, y), values in ((DOOR_AT, DOOR), (SIGN_AT, SIGN)):
        for grid, value in zip(('metatile', 'collision', 'elevation'), values):
            m['blocks'][grid][y][x] = value
    return m


def compareCompiledMaps(engine, rom, manifest):
    """Names of the maps the encoders get wrong, and how many it gets right."""
    at, _ = regionBlock.findBlock(rom)
    mapGroups, reader, names = regionBlock.compiledTables(rom, at)['mapGroups'], regionEvents.Rom(rom), regionEvents.Names(manifest)
    wrong, right = [], 0
    for name, (group, num) in regionEvents.mapNumbers(engine).items():
        header = regionEvents.compiledHeader(reader, mapGroups, group, num)
        if header is None:
            continue  # FireRed and LeafGreen's maps are not in an Emerald build
        source = mapJson = mf.readJson(os.path.join(engine, 'data', 'maps', name, 'map.json'))
        if 'shared_events_map' in source:
            source = mf.readJson(os.path.join(engine, 'data', 'maps', source['shared_events_map'], 'map.json'))
        try:
            same = regionEvents.encodeEvents(source, names, names.script, name) == regionEvents.compiledEvents(reader, header)
            # over zeros, so a field the encoder misses shows; pointers and the layout ID (18) are not its job
            fields = regionEvents.encodeHeader({'night_music': 'MUS_NONE', **mapJson}, bytes(len(header)), names, name)
            same = same and fields[16:18] == header[16:18] and fields[20:] == header[20:]
            connections = [] if 'connections_no_include' in mapJson else mapJson['connections'] or []
            same = same and regionEvents.encodeConnections(connections, names, name) == regionEvents.compiledConnections(reader, header)
        except regionEvents.RegionEventError as e:
            same = print(e)
        right += bool(same)
        if not same:
            wrong.append(name)
    return wrong, right


def read(what, address, text, boxes=1, press=True):
    """Press A (unless the text starts by itself), expect the text, close its boxes."""
    lines = [f'tap|press A: {what}|A|4'] if press else []
    lines.append(f'mem|{what}|{address}|0|{text.hex()}|-|300')
    return lines + [f'tap|close box {i + 1}|A|200' for i in range(boxes)]


def compiledText(engine, label, charmap):
    """A text from Route 101's scripts.inc, encoded."""
    source = open(os.path.join(engine, 'data', 'maps', 'Route101', 'scripts.inc'), encoding='utf-8').read()
    m = re.search(rf'^{label}:\n((?:\t\.string ".*"\n)+)', source, re.M)
    text = ''.join(re.findall(r'"(.*)"', m.group(1))).rstrip('$').replace('\\n', '\n')
    return regionEvents.encodeText(text, charmap, label)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('engine')
    ap.add_argument('region')
    ap.add_argument('links')
    ap.add_argument('mapJson')
    ap.add_argument('--timeout', type=int, default=300)
    ap.add_argument('--out', default=None)
    ap.add_argument('--jobs', type=int, default=os.cpu_count() or 2)
    a = ap.parse_args()
    engine = os.path.abspath(a.engine)
    out = os.path.abspath(a.out or os.path.join(engine, 'region-event-test'))
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out)

    walkTest.patchEngine(engine)
    r = subprocess.run(['make', f'-j{a.jobs}'], cwd=engine, capture_output=True, text=True)
    if r.returncode:
        walkTest.fail('test build failed:\n' + '\n'.join((r.stdout + r.stderr).splitlines()[-30:]))
    base = os.path.join(engine, 'pokeemerald.gba')

    driver = os.path.join(out, 'scriptDriver')
    flags = subprocess.run(['pkg-config', '--cflags', '--libs', 'libmgba'], capture_output=True, text=True)
    libs = flags.stdout.split() if flags.returncode == 0 else ['-lmgba']
    r = subprocess.run(['cc', '-O1', '-o', driver, os.path.join(HERE, 'scriptDriver.c'), *libs], capture_output=True, text=True)
    if r.returncode:
        walkTest.fail('scriptDriver.c did not compile:\n' + r.stderr[-3000:])

    def address(name, offset=0):
        return f'0x{walkTest.symbolAddress(engine, name) + offset:08X}'

    try:
        manifest = engineManifest.make(engine)
    except engineManifest.ManifestError as e:
        walkTest.fail(str(e))
    wrong, right = compareCompiledMaps(engine, open(base, 'rb').read(), manifest)
    print(f'{"FAIL" if wrong or not right else "PASS"}  {right} compiled maps encoded byte for byte, {len(wrong)} wrong {wrong[:10] or ""}')

    spec = mf.readJson(a.region)
    editedPath = os.path.join(out, 'Route101_edited.json')
    mf.writeJson(editedPath, editedMap(mf.readJson(a.mapJson)))
    charmap = regionEvents.loadCharmap(engine)
    route = spec['maps'][0]
    talk, battle = (e['script'] for e in route['object_events'])
    message, sign = route['coord_events'][0]['script'], route['bg_events'][1]['script']['sign']
    trainer = next(t for t in spec['trainers'] if t['id'] == battle['trainer'])
    names = manifest['constants']
    flag, species = TRAINER_FLAGS_START + names[battle['trainer']], names[trainer['party'][0]['species']]
    routeId, houseId = walkTest.mapId(engine, 'Route101'), walkTest.mapId(engine, 'OldaleTown_House1')

    # the header in memory once Route 101 has loaded, from the file and the compiled map
    links = mf.readJson(a.links)['maps'][0]
    rom = regionEvents.Rom(open(base, 'rb').read())
    mapGroups = regionBlock.compiledTables(rom.data, regionBlock.findBlock(rom.data)[0])['mapGroups']
    oldHeader = regionEvents.compiledHeader(rom, mapGroups, *routeId)
    newHeader = regionEvents.encodeHeader(links, oldHeader, regionEvents.Names(manifest), 'Route101')
    north, oldale = walkTest.mapId(engine, 'Route103'), walkTest.mapId(engine, 'OldaleTown')

    def headerIs(header):
        return [f'mem|header in memory|{address("gMapHeader", 16)}|0|{header[16:].hex()}|-|1',
                f'mem|music playing|{address("sCurrentMapMusic")}|0|{header[16:18].hex()}|-|60']
    toNorthEdge = steps(*[('RIGHT', x, 3) for x in range(9, 12)], *[('UP', 11, y) for y in (2, 1, 0)])

    def text(s):
        return regionEvents.encodeText(s, charmap, 'test')

    var4, battleText = address(STRING_VAR_4), address(BATTLE_TEXT)
    cases = {
        'compiled': ([], None, OVER_THE_LEDGE + steps(('LEFT', 7, 8), ('LEFT', 6, 8), ('LEFT', 5, 8), ('DOWN', 5, 8))
                     + read('old sign', var4, compiledText(engine, 'Route101_Text_RouteSign', charmap))
                     + steps(*[('RIGHT', x, 8) for x in range(6, 11)])),  # nobody at 10,8
        'compiledNorth': ([], None, headerIs(oldHeader) + toNorthEdge
                          + [f'go|north into Oldale|UP|11|19|{oldale[0]}|{oldale[1]}|200']),
        'linked': ([], a.links, headerIs(newHeader) + toNorthEdge
                   + [f'go|north into Route 103|UP|11|21|{north[0]}|{north[1]}|200',
                      f'go|back to Route 101|DOWN|11|0|{routeId[0]}|{routeId[1]}|200'] + headerIs(newHeader)
                   + steps(('DOWN', 11, 1))),
        'written': ([editedPath], a.region, OVER_THE_LEDGE
                    + read('trigger speaks', var4, text(message['message']), press=False)
                    + steps(('LEFT', 7, 8), ('DOWN', 7, 8)) + read('new sign', var4, text(sign), sign.count('\n\n') + 1)
                    + steps(('RIGHT', 8, 8), ('RIGHT', 9, 8), ('RIGHT', 9, 8))  # the trigger stays quiet; the person blocks
                    + read('new person talks', var4, text(talk['talk']))
                    + steps(('UP', 9, 7))
                    + [f'go|door into the house|UP|3|8|{houseId[0]}|{houseId[1]}|600',
                       f'go|house exit back to Route 101|DOWN|9|7|{routeId[0]}|{routeId[1]}|600',
                       f'flag|not beaten yet|{flag}|0|-|1']
                    + steps(('DOWN', 9, 8), ('DOWN', 9, 9), ('RIGHT', 10, 9)) + [
                        f'mem|trainer walks up and speaks|{var4}|0|{text(battle["intro"]).hex()}|-|600',
                        f'mem|trainer name in battle|{battleText}|{BATTLE_TEXT_SIZE}|'
                        f'{regionEvents.encodeLine(trainer["name"], charmap, "name").hex()}|A|3000',
                        f'mem|opponent species|{address("gBattleMons", BATTLE_MON_SIZE)}|0|{species.to_bytes(2, "little").hex()}|A|3000',
                        # the quick start's Mudkip lists Growl first; pick Rock Throw, and the cursor stays there
                        'tap|wait for the battle menu|B|600', 'tap|choose Battle|A|40',
                        'tap|move cursor down|DOWN|10', 'tap|move cursor right|RIGHT|10', 'tap|use Rock Throw|A|10',
                        # the battle engine may add its own ending after the text
                        f'mem|defeat text|{battleText}|{BATTLE_TEXT_SIZE}|{text(battle["defeat"])[:-1].hex()}|A|9000',
                        f'flag|trainer flag set|{flag}|1|A|1200',
                        f'mem|after text when spoken to|{var4}|0|{text(battle["after"]).hex()}|A|1800',
                    ]),
    }

    baseBytes = open(base, 'rb').read()
    blockAt, capacity = regionBlock.findBlock(baseBytes)
    result, running = {'compiledMaps': {'right': right, 'wrong': wrong}, 'cases': [], 'ok': bool(right) and not wrong}, []
    for name, (maps, region, actions) in cases.items():
        caseOut = os.path.join(out, name)
        os.makedirs(caseOut)
        rom, actionsPath = os.path.join(out, f'{name}.gba'), os.path.join(caseOut, 'actions.txt')
        info = regionBlock.writeRom(base, rom, maps, engine, region, manifest)
        open(actionsPath, 'w', encoding='utf-8').write('\n'.join(actions) + '\n')
        cmd = [driver, rom, caseOut, address('gSaveBlock1Ptr'), str(FLAGS_OFFSET), *map(str, routeId),
               *map(str, walkTest.START), actionsPath]
        running.append((name, info, rom, caseOut, len(actions), subprocess.Popen(cmd)))
    for name, info, rom, caseOut, wanted, process in running:
        try:
            process.wait(timeout=a.timeout)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()
            print(f'{name}: driver stopped after {a.timeout}s')
        try:
            played = json.load(open(os.path.join(caseOut, 'scriptResult.json')))
        except (OSError, ValueError):
            played = {'ok': False, 'booted': False, 'actions': []}
        romBytes, end = open(rom, 'rb').read(), blockAt + capacity
        outside = len(romBytes) != len(baseBytes) or romBytes[:blockAt] != baseBytes[:blockAt] or romBytes[end:] != baseBytes[end:]
        ok = bool(played['ok']) and len(played['actions']) == wanted and not outside
        result['cases'].append({'name': name, 'ok': ok, 'blockUsed': info['used'], 'changedBytes': info['changedBytes'],
                                'changedOutsideBlock': outside, **{k: played[k] for k in ('booted', 'actions')}})
        result['ok'] = result['ok'] and ok
        os.remove(rom)
        print(f'== {name}: {info["used"]} block bytes, {info["changedBytes"]} bytes changed, '
              f'{"CHANGES OUTSIDE THE BLOCK" if outside else "none outside the block"}')
        for act in played['actions']:
            print(f'{"PASS" if act["ok"] else "FAIL"}  {act["name"]:<32} at {act["at"]}, {act["frames"]} frames')
        print(f'{name}: {"passed" if ok else "FAILED"} ({len(played["actions"])} of {wanted} actions ran)')
    json.dump(result, open(os.path.join(out, 'regionEventResult.json'), 'w'), indent=2)
    print('region event test', 'passed' if result['ok'] else 'FAILED')
    sys.exit(0 if result['ok'] else 1)


if __name__ == '__main__':
    main()
