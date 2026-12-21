#!/usr/bin/env python3
"""X7 delivery spike check: a ROM built once takes a map from its region block, with no recompiling.

Usage (after tools/export/buildRom.py has built tests/fixtures/region-block-package into ENGINE):
    python3 tests/emu/regionBlockTest.py ENGINE MAP_JSON [--out DIR] [--timeout 300]

MAP_JSON is the package map of Route 101 (tests/fixtures/route101-package/maps/Route101.json).

1. Test build: walkTest's quick start patches, then make. This one ROM is the base for every case.
2. Three ROMs from it, each by tools/export/regionBlock.py alone (no make):
     empty    the block as built (no maps): the compiled Route 101 is used
     vanilla  Route 101 from MAP_JSON in the block: walks exactly like the compiled map
     edited   Route 101 with a fence across the path at (10,3) and the fence at (12,1) opened: the
              player is stopped at the new fence and walks through the opened one, so the map in game
              is the block's, not the compiled one
3. Each walks in headless mGBA (walkDriver.c). The three ROMs must differ only inside the block.
Writes regionBlockResult.json in --out; exit code 0 when everything holds.
"""
import argparse
import copy
import json
import os
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(REPO, 'tools', 'export'))
import regionBlock  # noqa: E402
import walkTest  # noqa: E402

FENCE = (0x87, 1)  # metatile and collision of the fence piece Route 101 already uses at (6..9,6)
PATH = (0x01, 0)   # plain path
NEW_FENCE_AT, OPENED_AT = (10, 3), (12, 1)
EDITED_STEPS = [  # name, key, x, y, toOldale; starts at quickStart.START (8,3)
    ('path east 1', 'RIGHT', 9, 3, 0),
    ('new fence blocks east', 'RIGHT', 9, 3, 0),
    ('north round the fence', 'UP', 9, 2, 0),
    ('east 1', 'RIGHT', 10, 2, 0),
    ('east 2', 'RIGHT', 11, 2, 0),
    ('north', 'UP', 11, 1, 0),
    ('opened fence lets through', 'RIGHT', 12, 1, 0),
]


def editedMap(pkgMap):
    m = copy.deepcopy(pkgMap)
    b = m['blocks']
    for (x, y), (metatile, collision) in ((NEW_FENCE_AT, FENCE), (OPENED_AT, PATH)):
        b['metatile'][y][x], b['collision'][y][x] = metatile, collision
    return m


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('engine')
    ap.add_argument('mapJson')
    ap.add_argument('--timeout', type=int, default=300)
    ap.add_argument('--out', default=None)
    ap.add_argument('--jobs', type=int, default=os.cpu_count() or 2)
    a = ap.parse_args()
    engine = os.path.abspath(a.engine)
    out = os.path.abspath(a.out or os.path.join(engine, 'region-block-test'))
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out)

    walkTest.patchEngine(engine)
    r = subprocess.run(['make', f'-j{a.jobs}'], cwd=engine, capture_output=True, text=True)
    if r.returncode:
        walkTest.fail('test build failed:\n' + '\n'.join((r.stdout + r.stderr).splitlines()[-30:]))
    base = os.path.join(out, 'base.gba')
    shutil.copyfile(os.path.join(engine, 'pokeemerald.gba'), base)

    driver = os.path.join(out, 'walkDriver')
    flags = subprocess.run(['pkg-config', '--cflags', '--libs', 'libmgba'], capture_output=True, text=True)
    libs = flags.stdout.split() if flags.returncode == 0 else ['-lmgba']
    r = subprocess.run(['cc', '-O1', '-o', driver, os.path.join(HERE, 'walkDriver.c'), *libs], capture_output=True, text=True)
    if r.returncode:
        walkTest.fail('walkDriver.c did not compile:\n' + r.stderr[-3000:])
    saveBlock = f'0x{walkTest.symbolAddress(engine, "gSaveBlock1Ptr"):08X}'
    route101, oldale = walkTest.mapId(engine, 'Route101'), walkTest.mapId(engine, 'OldaleTown')

    pkgMap = json.load(open(a.mapJson, encoding='utf-8'))
    editedPath = os.path.join(out, 'Route101_edited.json')
    json.dump(editedMap(pkgMap), open(editedPath, 'w'))
    stepsPath = os.path.join(out, 'edited_steps.txt')
    open(stepsPath, 'w').write(''.join(f'{n}|{k}|{x}|{y}|{o}\n' for n, k, x, y, o in EDITED_STEPS))

    result = {'cases': [], 'ok': True}
    baseBytes = open(base, 'rb').read()
    blockAt, capacity = regionBlock.findBlock(baseBytes)
    result['block'] = {'offset': blockAt, 'address': f'0x{regionBlock.ROM_BASE + blockAt:08X}', 'capacity': capacity,
                       'romSize': len(baseBytes)}
    for name, maps, steps in (('empty', [], None), ('vanilla', [a.mapJson], None), ('edited', [editedPath], stepsPath)):
        rom = os.path.join(out, f'{name}.gba')
        info = regionBlock.writeRom(base, rom, maps, engine)
        romBytes = open(rom, 'rb').read()
        end = blockAt + capacity
        outside = len(romBytes) != len(baseBytes) or romBytes[:blockAt] != baseBytes[:blockAt] or romBytes[end:] != baseBytes[end:]
        caseOut = os.path.join(out, name)
        os.makedirs(caseOut)
        cmd = [driver, rom, caseOut, saveBlock, *map(str, route101), *map(str, oldale), *map(str, walkTest.START)]
        if steps:
            cmd.append(steps)
        print(f'== {name}: {info["used"]} block bytes, {info["changedBytes"]} bytes changed from base', flush=True)
        try:
            subprocess.run(cmd, timeout=a.timeout)
        except subprocess.TimeoutExpired:
            print(f'driver stopped after {a.timeout}s')
        walkPath = os.path.join(caseOut, 'walkResult.json')
        walk = json.load(open(walkPath)) if os.path.exists(walkPath) else {'ok': False, 'error': 'driver never finished'}
        ok = bool(walk.get('ok')) and not outside
        result['cases'].append({'name': name, 'ok': ok, 'blockUsed': info['used'], 'changedBytes': info['changedBytes'],
                                'changedOutsideBlock': outside, 'walk': walk})
        result['ok'] = result['ok'] and ok
        os.remove(rom)
    os.remove(base)
    json.dump(result, open(os.path.join(out, 'regionBlockResult.json'), 'w'), indent=2)
    for c in result['cases']:
        print(f'{"PASS" if c["ok"] else "FAIL"}  {c["name"]:<8} walk {"ok" if c["walk"].get("ok") else "failed"}, '
              f'{c["changedBytes"]} bytes changed, {"changes outside the block" if c["changedOutsideBlock"] else "none outside the block"}')
    print('region block test', 'passed' if result['ok'] else 'FAILED')
    sys.exit(0 if result['ok'] else 1)


if __name__ == '__main__':
    main()
