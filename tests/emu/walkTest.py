#!/usr/bin/env python3
"""Headless boot and scripted walk (rest of X1): does a harness-built ROM boot and walk Route 101?

Usage (after tools/export/buildRom.py has built the package into ENGINE):
    python3 tests/emu/walkTest.py ENGINE [--timeout 300] [--out DIR]

1. Test build. Copies nothing: patches three lines in ENGINE's C (then rebuilds incrementally) so a
   new game skips Birch's speech and the truck and starts on Route 101 at START. This build is only
   for the walk; the harness's next run resets ENGINE. The patches are in BOOT_PATCHES below.
2. Looks up gSaveBlock1Ptr (arm-none-eabi-nm) and the map IDs of Route 101 and Oldale Town (from
   data/maps/map_groups.json, numbered as mapjson does).
3. Compiles walkDriver.c against libmgba and runs it: no window, no sound. It presses A until the
   player stands on Route 101, then walks the steps in walkDriver.c, checking map and position after
   each: path, a fence that blocks, the connection north into Oldale and back, a ledge hop down and
   the blocked climb back up. It writes walkResult.json and start.ppm / end.ppm screen grabs.
   (Released mGBA 0.10.x has no command-line way to run a Lua script, hence the small driver.)
4. Prints the result; exit code 0 when every step matched.

Needs: arm-none-eabi-nm, a C compiler, libmgba 0.10 with headers (Ubuntu 24.04: libmgba-dev).
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
START = (8, 3)  # a path tile on Route 101, away from the Birch-rescue triggers (y >= 13)

# (file, exact text, replacement): each must match exactly once on the pinned engine
BOOT_PATCHES = [
    ('src/main_menu.c',
     'static void Task_NewGameBirchSpeech_Init(u8 taskId)\n{\n',
     'static void Task_NewGameBirchSpeech_Init(u8 taskId)\n{\n'
     '    // walkTest: skip the speech, straight into a new game\n'
     '    FreeAllWindowBuffers();\n    SetMainCallback2(CB2_NewGame);\n    DestroyTask(taskId);\n    return;\n'),
    ('src/new_game.c',
     'SetWarpDestination(MAP_GROUP(MAP_INSIDE_OF_TRUCK), MAP_NUM(MAP_INSIDE_OF_TRUCK), WARP_ID_NONE, -1, -1);',
     f'SetWarpDestination(MAP_GROUP(MAP_ROUTE101), MAP_NUM(MAP_ROUTE101), WARP_ID_NONE, {START[0]}, {START[1]}); // walkTest'),
    ('src/overworld.c',
     '        gFieldCallback = ExecuteTruckSequence;',
     '        gFieldCallback = FieldCB_WarpExitFadeFromBlack; // walkTest: no truck'),
]


def fail(msg):
    print(f'ERROR: {msg}')
    sys.exit(1)


def patchEngine(engine):
    for rel, old, new in BOOT_PATCHES:
        path = os.path.join(engine, rel)
        text = open(path, encoding='utf-8').read()
        if new in text:
            continue
        if text.count(old) != 1:
            fail(f'{rel}: expected the patch target once, found {text.count(old)} (engine not at the pinned commit?)')
        open(path, 'w', encoding='utf-8', newline='\n').write(text.replace(old, new))
        print(f'patched {rel}')


def symbolAddress(engine, name):
    out = subprocess.run(['arm-none-eabi-nm', os.path.join(engine, 'pokeemerald.elf')],
                         capture_output=True, text=True, check=True).stdout
    m = re.search(rf'^([0-9a-fA-F]+) \w {re.escape(name)}$', out, re.M)
    if not m:
        fail(f'{name} not found in pokeemerald.elf')
    return int(m.group(1), 16)


def mapId(engine, folderName):
    """(group, num) the way mapjson numbers them: group = index in group_order, num = index within the group."""
    groups = json.load(open(os.path.join(engine, 'data', 'maps', 'map_groups.json'), encoding='utf-8'))
    for gi, g in enumerate(groups['group_order']):
        if folderName in groups[g]:
            return gi, groups[g].index(folderName)
    fail(f'{folderName} is not in data/maps/map_groups.json')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('engine')
    ap.add_argument('--timeout', type=int, default=300, help='seconds before the driver is stopped')
    ap.add_argument('--out', default=None, help='folder for walkResult.json and screenshots')
    ap.add_argument('--jobs', type=int, default=os.cpu_count() or 2)
    a = ap.parse_args()
    engine = os.path.abspath(a.engine)
    out = os.path.abspath(a.out or os.path.join(engine, 'walk-test'))

    patchEngine(engine)
    r = subprocess.run(['make', f'-j{a.jobs}'], cwd=engine, capture_output=True, text=True)
    if r.returncode:
        fail('test build failed:\n' + '\n'.join((r.stdout + r.stderr).splitlines()[-30:]))

    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out)
    route101, oldale = mapId(engine, 'Route101'), mapId(engine, 'OldaleTown')
    driver = os.path.join(out, 'walkDriver')
    flags = subprocess.run(['pkg-config', '--cflags', '--libs', 'libmgba'], capture_output=True, text=True)
    libs = flags.stdout.split() if flags.returncode == 0 else ['-lmgba']
    r = subprocess.run(['cc', '-O1', '-o', driver, os.path.join(HERE, 'walkDriver.c'), *libs], capture_output=True, text=True)
    if r.returncode:
        fail('walkDriver.c did not compile:\n' + r.stderr[-3000:])
    cmd = [driver, os.path.join(engine, 'pokeemerald.gba'), out, f'0x{symbolAddress(engine, "gSaveBlock1Ptr"):08X}',
           *map(str, route101), *map(str, oldale), str(START[0]), str(START[1])]
    print('running:', ' '.join(cmd), flush=True)
    try:
        subprocess.run(cmd, timeout=a.timeout)
    except subprocess.TimeoutExpired:
        print(f'driver stopped after {a.timeout}s')

    resultPath = os.path.join(out, 'walkResult.json')
    if not os.path.exists(resultPath):
        fail(f'no {resultPath}: the driver never finished')
    result = json.load(open(resultPath))
    for s in result.get('steps', []):
        print(f'{"PASS" if s["ok"] else "FAIL"}  {s["name"]:<28} expected {s["expected"]}, got {s["got"]}')
    if result.get('error'):
        print('ERROR:', result['error'])
    print('walk test', 'passed' if result.get('ok') else 'FAILED', f'(screenshots in {out})')
    sys.exit(0 if result.get('ok') else 1)


if __name__ == '__main__':
    main()
