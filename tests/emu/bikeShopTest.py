#!/usr/bin/env python3
"""Bike shop check (overworld/solver/bikeShop.js, tools/export/solvedRegion.py): read its sign, go in, get the free bike, come out; in headless mGBA (scriptDriver.c).

Usage (after tools/export/buildRom.py --quick-start has built a package with a bike shop into ENGINE):
    python3 tests/emu/bikeShopTest.py ENGINE PACKAGE [--out DIR] [--timeout 120]
The quick start's bag may already hold an Acro Bike; the test takes the Mach Bike. Exit code 0 when every step held.
"""
import argparse
import json
import os
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '..', '..', 'tools', 'export'))
import engineManifest  # noqa: E402
import regionWalkTest as rwt  # noqa: E402
import walkTest  # noqa: E402
from regionNewMapTest import compileDriver  # noqa: E402

OWNER = (3, 5)          # in front of Rydel, who stands to the left


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('engine')
    ap.add_argument('package')
    ap.add_argument('--timeout', type=int, default=120)
    ap.add_argument('--out', default=None)
    a = ap.parse_args()
    engine = os.path.abspath(a.engine)
    out = os.path.abspath(a.out or os.path.join(engine, 'bike-shop-test'))
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out)
    pkg, maps = rwt.loadRegion(os.path.abspath(a.package))
    shop, qs = pkg['region']['bikeShop'], pkg['quickStart']
    grid, owner, _, _, _, _ = rwt.world(pkg, maps, rwt.addedMetatiles.loadKb())
    cellOf = {o: c for c, o in owner.items()}
    ids = {m: walkTest.mapId(engine, d['map']['name']) for m, d in maps.items()}
    constants = engineManifest.make(engine)['constants']
    saveBlock, locked = (walkTest.symbolAddress(engine, n) for n in ('gSaveBlock1Ptr', 'sLockFieldControls'))
    keyItems, flagsAt = walkTest.saveOffset(engine, 'bag.keyItems'), walkTest.saveOffset(engine, 'flags')
    at, actions = cellOf[(qs['map'], qs['x'], qs['y'])], []

    def route(name, goal):
        nonlocal at
        keys = rwt.bfs(grid, at, 3, {goal})[0]
        if keys is None:
            walkTest.fail(f'no way from {owner[at]} to {owner[goal]}')
        at = goal
        m, x, y = owner[goal]
        if keys:
            actions.append(f'route|{name}|{"".join(keys)}|{x}|{y}|{ids[m][0]}|{ids[m][1]}')
    free = f'mem|free to move|{locked}|0|00|A|6000'
    if 'sign' in shop:
        route('to the sign', cellOf[(shop['map'], shop['sign'][0], shop['sign'][1] + 1)])
        actions += ['tap|face the sign|UP|20', 'tap|read it|A|200', 'shot|the sign|1', free]
    front = (shop['door'][0], shop['door'][1] + 1)
    route('to the door', cellOf[(shop['map'], *front)])
    room, (x, y) = ids[shop['room']], shop['mat']
    actions += ['shot|the shop|10', f'go|into the shop|UP|{x}|{y}|{room[0]}|{room[1]}|600', 'shot|inside|60', f'flag|no bike yet|{constants["FLAG_RECEIVED_BIKE"]}|0|-|5',
                f'route|to the owner|{"U"*(y - OWNER[1])}|{OWNER[0]}|{OWNER[1]}|{room[0]}|{room[1]}', 'tap|face the owner|LEFT|20', 'tap|talk|A|200', 'shot|the owner|1']
    # every A says yes or reads on, and the choice stands on the Mach Bike
    actions += [f'flag|the bike is ours|{constants["FLAG_RECEIVED_BIKE"]}|1|A|3000', *[line for _ in range(6) for line in ('shot|what the owner says|180', 'tap|read on|A|1')], free,
                f'via|the Mach Bike is in the bag|{saveBlock}|{keyItems + 4*bool(qs.get("bike"))}|{constants["ITEM_MACH_BIKE"].to_bytes(2, "little").hex()}|-|5']
    actions += [f'route|back to the mat|{"D"*(y - OWNER[1])}|{x}|{y}|{room[0]}|{room[1]}', f'go|out again|DOWN|{front[0]}|{front[1]}|{ids[shop["map"]][0]}|{ids[shop["map"]][1]}|600', 'shot|outside|30']

    path = os.path.join(out, 'actions.txt')
    with open(path, 'w', encoding='utf-8') as f:
        f.write('\n'.join(actions) + '\n')
    try:
        subprocess.run([compileDriver('scriptDriver', out), os.path.join(engine, 'pokeemerald.gba'), out, f'0x{saveBlock:08X}', str(flagsAt), *map(str, ids[qs['map']]), str(qs['x']), str(qs['y']), path], timeout=a.timeout)
    except subprocess.TimeoutExpired:
        print(f'driver stopped after {a.timeout}s')
    with open(os.path.join(out, 'scriptResult.json'), encoding='utf-8') as f:
        result = json.load(f)
    done = result['actions']
    for n, d in enumerate(done, 1):
        if not d['ok']:
            print(f'FAIL  {n} {d["name"]} at {d["at"]}')
    ok = bool(result.get('ok')) and len(done) == len(actions)
    print(f'Bike shop test {"passed" if ok else "FAILED"}: {sum(d["ok"] for d in done)} of {len(actions)} actions')
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
