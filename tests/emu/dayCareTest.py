#!/usr/bin/env python3
"""Day Care check (overworld/solver/dayCare.js, tools/export/townRooms.py): read its sign, talk to the man over the fence, leave two Pokémon with the lady, see them
in the yard, then take the Egg they have from the man, who waits outside the fence with it; in headless mGBA (scriptDriver.c).

Usage (after tools/export/buildRom.py --quick-start has built a package with a Day Care into ENGINE):
    python3 tests/emu/dayCareTest.py ENGINE PACKAGE [--out DIR] [--timeout 120]
The Egg would take many steps, so the test writes that there is one, as the engine does (src/daycare.c). Exit code 0 when every step held.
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

COUNTER = (2, 4)        # in front of the lady


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('engine')
    ap.add_argument('package')
    ap.add_argument('--timeout', type=int, default=120)
    ap.add_argument('--out', default=None)
    a = ap.parse_args()
    engine = os.path.abspath(a.engine)
    out = os.path.abspath(a.out or os.path.join(engine, 'day-care-test'))
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out)
    pkg, maps = rwt.loadRegion(os.path.abspath(a.package))
    care, qs = next(r for r in pkg['region']['rooms'] if r['kind'] == 'dayCare'), pkg['quickStart']
    grid, owner, _, _, _, _ = rwt.world(pkg, maps, rwt.addedMetatiles.loadKb())
    cellOf = {o: c for c, o in owner.items()}
    ids = {m: walkTest.mapId(engine, d['map']['name']) for m, d in maps.items()}
    constants = engineManifest.make(engine)['constants']
    saveBlock, locked, party = (walkTest.symbolAddress(engine, n) for n in ('gSaveBlock1Ptr', 'sLockFieldControls', 'gPartiesCount'))
    flagsAt, eggAt = walkTest.saveOffset(engine, 'flags'), walkTest.saveOffset(engine, 'daycare.offspringPersonality')
    egg, town, room = constants['FLAG_PENDING_DAYCARE_EGG'], ids[care['map']], ids[care['room']]
    at, actions = cellOf[(qs['map'], qs['x'], qs['y'])], []
    free = f'mem|free to move|{locked}|0|00|B|6000'
    count = lambda n: f'mem|{n} in the party|{party}|0|{n:02x}|-|60'          # noqa: E731

    def route(name, x, y):
        nonlocal at
        goal = cellOf[(care['map'], x, y)]
        keys = rwt.bfs(grid, at, 3, {goal})[0]
        if keys is None:
            walkTest.fail(f'no way from {owner[at]} to {owner[goal]}')
        at = goal
        if keys:
            actions.append(f'route|{name}|{"".join(keys)}|{x}|{y}|{town[0]}|{town[1]}')
    (sx, sy), (mx, my), (dx, dy), (ex, ey), (x, y) = (care[k] for k in ('sign', 'man', 'door', 'egg', 'mat'))
    enter = [f'go|into the Day Care|UP|{x}|{y}|{room[0]}|{room[1]}|600']
    leave = [f'go|out again|DOWN|{dx}|{dy + 1}|{town[0]}|{town[1]}|600', 'shot|outside|60']
    route('to the sign', sx, sy + 1)
    actions += ['tap|face the sign|UP|20', 'tap|read it|A|200', 'shot|the sign|1', free]
    route('to the gap in the fence', mx, my + 1)
    actions += ['tap|face the man|UP|20', 'shot|the yard, empty|1', f'flag|no Pokémon in the yard|{constants["FLAG_TEMP_1"]}|1|-|5', 'tap|talk|A|200', 'shot|the man|1', free]
    route('to the door', dx, dy + 1)
    steps = y - COUNTER[1]
    actions += [*enter, 'shot|inside|60', count(4), f'route|to the lady|{"U"*steps}|{COUNTER[0]}|{COUNTER[1]}|{room[0]}|{room[1]}', 'tap|talk|A|200', 'shot|the lady|1']
    # yes, and the Pokémon beside the first one in the party; then the same again, for she offers to raise one more
    for n, left in (('first', 3), ('second', 2)):
        actions += [*(['tap|read on|A|200', 'tap|read on|A|200', 'tap|yes|A|240', 'shot|which one|1', 'tap|read on|A|200'] if left == 3 else ['tap|yes|A|240', 'tap|read on|A|200']),
                    'shot|the boxes|120', 'tap|up|UP|20', 'tap|to the party|UP|20', 'tap|open it|A|60', 'tap|the second one|RIGHT|30', f'shot|the {n}|1', f'mem|the {n} is left there|{party}|0|{left:02x}|A|1500', 'shot|what she says|120']
    actions += [free, f'route|back to the mat|{"D"*steps}|{x}|{y}|{room[0]}|{room[1]}', *leave]
    actions += [f'flag|{name} in the yard|{constants[f"FLAG_TEMP_{k}"]}|0|-|5' for k, name in ((1, 'the first'), (2, 'the second'))]
    route('to the fence', mx, my + 2)
    actions.append('shot|both in the yard|30')
    route('to the door', dx, dy + 1)
    actions += [f'poke|an Egg|{eggAt}|4660', f'setflag|the man has it|{egg}', *enter, *leave]
    grid[(at[0] - dx + ex, at[1] - dy - 1 + ey)] = (False, 0)          # he waits outside the fence now
    route('to the man', ex, ey + 1)
    actions += ['tap|face him|UP|20', 'shot|he waits outside|1', 'tap|talk|A|200', 'shot|the Egg|1', f'flag|the Egg is ours|{egg}|0|A|6000', count(3), free]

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
    print(f'Day Care test {"passed" if ok else "FAILED"}: {sum(d["ok"] for d in done)} of {len(actions)} actions')
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
