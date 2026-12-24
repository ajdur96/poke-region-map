#!/usr/bin/env python3
"""C1 config pass check: Rock Climb climbs a wall both ways, and mud stops running.

Usage (after tools/export/buildRom.py has built tests/fixtures/region-block-package into ENGINE):
    python3 tests/emu/projectConfigTest.py ENGINE MAP_JSON [--out DIR] [--timeout 300]

MAP_JSON is the package map of Route 101 (tests/fixtures/route101-package/maps/Route101.json).

1. Test build: walkTest's quick start, plus ROCK CLIMB on the starter.
2. The project's mud and Rock Climb tiles aren't drawn yet (OW-12), so two General metatiles Route 101 doesn't use
   take MB_NO_RUNNING and MB_ROCK_CLIMB in a copy of the ROM. regionBlock.py puts them on Route 101: a strip of
   path, a strip of mud, and a wall two tiles high.
3. In headless mGBA (scriptDriver.c): the same dash with B held covers about twice as many tiles on the path as on
   the mud; the wall blocks walking, and Rock Climb goes up it and back down.
The name banner and the FREE_* saves are checked by the other tests on this build (regionNewMapTest.py, and the
engine's own save size checks when it compiles). Exit code 0 when everything holds.
"""
import argparse
import json
import os
import shutil
import struct
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(REPO, 'tools', 'export'))
sys.path.insert(0, os.path.join(REPO, 'tools', 'overworld'))
import mapFormat as mf  # noqa: E402
import regionBlock  # noqa: E402
import walkTest  # noqa: E402
from buildMetatileKb import behaviourNames  # noqa: E402
from regionNewMapTest import compileDriver  # noqa: E402

CLIMB_PATCH = (
    'src/overworld.c',
    '    if (IS_FRLG)\n        gFieldCallback = FieldCB_WarpExitFadeFromBlack;\n',
    '    SetMonMoveSlot(&gParties[B_TRAINER_PLAYER][0], MOVE_ROCK_CLIMB, 1); // projectConfigTest\n'
    '    if (IS_FRLG)\n        gFieldCallback = FieldCB_WarpExitFadeFromBlack;\n')
PATH, MUD, WALL = 1, 8, 116  # General metatiles; Route 101 uses neither 8 nor 116
BEHAVIOURS = {MUD: 'NO_RUNNING', WALL: 'ROCK_CLIMB'}
DASH_FRAMES = 64  # 8 tiles running, 4 walking


def testMap(mapJson):
    m = mf.readJson(mapJson)
    b = m['blocks']

    def put(x, y, metatile, collision=0):
        b['metatile'][y][x], b['collision'][y][x], b['elevation'][y][x] = metatile, collision, 3
    for x in range(2, 16):
        for y, metatile in ((2, PATH), (3, PATH), (4, MUD)):
            put(x, y, metatile)
    for y in (1, 2):
        put(9, y, WALL, 1)
    return m


def setBehaviours(rom, table, engine):
    numbers = {name: i for i, name in behaviourNames(engine).items()}
    for metatile, name in BEHAVIOURS.items():
        at = table - regionBlock.ROM_BASE + 2 * metatile
        old, = struct.unpack_from('<H', rom, at)
        struct.pack_into('<H', rom, at, old & 0xFF00 | numbers[name])


def walk(x0, x1, y):
    """Steps along a row, from the tile after x0 to x1."""
    way = 1 if x1 > x0 else -1
    return [f'step|along to {x},{y}|{"RIGHT" if way > 0 else "LEFT"}|{x}|{y}' for x in range(x0 + way, x1 + way, way)]


def climb(name, x, y, mapNumber):
    return [f'tap|{name}: ask|A|200', f'tap|{name}: yes|A|200', f'tap|{name}: go|A|1',
            f'at|{name}|{x}|{y}|{mapNumber[0]}|{mapNumber[1]}|900']


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('engine')
    ap.add_argument('mapJson')
    ap.add_argument('--timeout', type=int, default=300)
    ap.add_argument('--out', default=None)
    ap.add_argument('--jobs', type=int, default=os.cpu_count() or 2)
    a = ap.parse_args()
    engine = os.path.abspath(a.engine)
    out = os.path.abspath(a.out or os.path.join(engine, 'project-config-test'))
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out)
    walkTest.patchEngine(engine, [CLIMB_PATCH])
    r = subprocess.run(['make', f'-j{a.jobs}'], cwd=engine, capture_output=True, text=True)
    if r.returncode:
        walkTest.fail('test build failed:\n' + '\n'.join((r.stdout + r.stderr).splitlines()[-30:]))

    with open(os.path.join(engine, 'pokeemerald.gba'), 'rb') as f:
        data = bytearray(f.read())
    setBehaviours(data, walkTest.symbolAddress(engine, 'gMetatileAttributes_General'), engine)
    rom, mapPath = os.path.join(out, 'test.gba'), os.path.join(out, 'Route101.json')
    with open(rom, 'wb') as f:
        f.write(data)
    mf.writeJson(mapPath, testMap(a.mapJson))
    regionBlock.writeRom(rom, rom, [mapPath], engine)

    route = walkTest.mapId(engine, 'Route101')
    startX, startY = walkTest.START  # (8, 3)
    cases = {  # each starts anew at START; a dash comes last, since where it ends may vary by a tile
        'path': [*walk(startX, 2, startY), *walk(2, 3, startY), f'dash|run on the path|RIGHT|{DASH_FRAMES}|7|9'],
        'mud': [f'step|onto the mud|DOWN|{startX}|4', *walk(startX, 15, 4), *walk(15, 14, 4),
                f'dash|no running on the mud|LEFT|{DASH_FRAMES}|3|5'],
        'climb': [*walk(startX, 9, startY), 'step|the wall blocks|UP|9|3', *climb('up the wall', 9, 0, route),
                  'step|the wall blocks from above|DOWN|9|0', *climb('down the wall', 9, 3, route)]}

    driver, running, results, ok = compileDriver('scriptDriver', out), [], {}, True
    saveBlock = f'0x{walkTest.symbolAddress(engine, "gSaveBlock1Ptr"):08X}'
    for name, actions in cases.items():
        caseOut = os.path.join(out, name)
        os.makedirs(caseOut)
        actionsPath = os.path.join(caseOut, 'actions.txt')
        with open(actionsPath, 'w', encoding='utf-8') as f:
            f.write('\n'.join(actions) + '\n')
        running.append((name, caseOut, len(actions), subprocess.Popen(
            [driver, rom, caseOut, saveBlock, str(walkTest.saveOffset(engine, 'flags')), *map(str, route), str(startX), str(startY), actionsPath])))
    for name, caseOut, wanted, process in running:
        try:
            process.wait(timeout=a.timeout)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()
            print(f'{name}: driver stopped after {a.timeout}s')
        path = os.path.join(caseOut, 'scriptResult.json')
        result = {}
        if os.path.exists(path) and process.returncode in (0, 1):
            with open(path, encoding='utf-8') as f:
                result = json.load(f)
        done = result.get('actions', [])
        for action in done:
            if not action['ok'] or not action['name'].startswith('along'):
                print(f'{"PASS" if action["ok"] else "FAIL"}  {name}: {action["name"]:<28} at {action["at"]}')
        passed = bool(result.get('ok')) and len(done) == wanted
        print(f'{name}: {"passed" if passed else "FAILED"} ({sum(d["ok"] for d in done)} of {wanted} actions)')
        ok, results[name] = ok and passed, result
    os.remove(rom)
    with open(os.path.join(out, 'projectConfigResult.json'), 'w', encoding='utf-8') as f:
        json.dump({'ok': ok, 'cases': results}, f, indent=1)
    print('project config test', 'passed' if ok else 'FAILED')
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
