#!/usr/bin/env python3
"""A town's Pokémon Center and Mart (tools/export/townRooms.py) in headless mGBA (scriptDriver.c): the nurse heals a hurt Pokémon, the escalator goes up and
down, the Center is where a blackout ends, and the Mart sells: its local shelf and the basics with no badge, with two and with all eight, when all it ever sold
is still there.

Usage (after tools/export/buildRom.py --quick-start has built a package with a town into ENGINE):
    python3 tests/emu/townRoomsTest.py ENGINE PACKAGE [--out DIR] [--timeout 120]
Exit code 0 when every step held.
"""
import argparse
import json
import os
import re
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

HP = 0x56          # struct Pokemon: the HP it has, then the most it can have


def shelf(engine, name):
    """All a Mart with this local shelf sells, in order, as [(item, badges)], read from the tables in src/town_mart.c."""
    with open(os.path.join(engine, 'src', 'town_mart.c'), encoding='utf-8') as f:
        c = f.read()
    slots = re.search(r'enum LocalSlot \{ (.*?), NUM_SLOTS', c)[1].split(', ')
    least = {k: int(v) for k, v in re.findall(r'\[(SLOT_\w+)\] = (\d)', c)}
    basics = [(i, int(n)) for i, n in re.findall(r'\{(ITEM_\w+), (\d)\}', c)]
    own = re.search(rf'\{{ // shelf {name}\n(.*?)\n    \}},', c, re.S)[1]
    has = dict(re.findall(r'\[(SLOT_\w+)\] = (ITEM_\w+)', own))
    balls = int(re.search(r'#define NUM_BASIC_BALLS (\d+)', c)[1])
    return basics[:balls] + [(has[k], least[k]) for k in slots if k in has] + basics[balls:]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('engine')
    ap.add_argument('package')
    ap.add_argument('--timeout', type=int, default=120)
    ap.add_argument('--out', default=None)
    a = ap.parse_args()
    engine = os.path.abspath(a.engine)
    out = os.path.abspath(a.out or os.path.join(engine, 'town-rooms-test'))
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out)
    pkg, maps = rwt.loadRegion(os.path.abspath(a.package))
    rooms, qs = {r['kind']: r for r in reversed(pkg['region']['rooms'])}, pkg['quickStart']
    heal = next(h for h in pkg['healLocations'] if h['id'] == rooms['pokemonCenter']['heal'])
    grid, owner, _, _, _, _ = rwt.world(pkg, maps, rwt.addedMetatiles.loadKb())
    cellOf = {o: c for c, o in owner.items()}
    ids = {m: walkTest.mapId(engine, d['map']['name']) for m, d in maps.items()}
    constants = engineManifest.make(engine)['constants']
    saveBlock, locked, parties = (walkTest.symbolAddress(engine, n) for n in ('gSaveBlock1Ptr', 'sLockFieldControls', 'gParties'))
    flagsAt, healAt, ballsAt = (walkTest.saveOffset(engine, f) for f in ('flags', 'lastHealLocation', 'bag.pokeBalls'))
    at, actions = cellOf[(qs['map'], qs['x'], qs['y'])], []
    free = f'mem|free to move|{locked}|0|00|A|6000'
    item = lambda n: constants[n].to_bytes(2, 'little').hex()          # noqa: E731

    def route(name, goal):
        nonlocal at
        keys = rwt.bfs(grid, at, 3, {goal})[0]
        if keys is None:
            walkTest.fail(f'no way from {owner[at]} to {owner[goal]}')
        at = goal
        if keys:
            m, x, y = owner[goal]
            actions.append(f'route|{name}|{"".join(keys)}|{x}|{y}|{ids[m][0]}|{ids[m][1]}')

    def enter(room, name):
        x, y = room['mat']
        front = (room['door'][0], room['door'][1] + 1)
        route(f'to the {name}', cellOf[(room['map'], *front)])
        actions.extend([f'shot|the {name}|10', f'go|into the {name}|UP|{x}|{y}|{ids[room["room"]][0]}|{ids[room["room"]][1]}|600', 'shot|inside|60'])
        return ids[room['room']], (x, y), front

    def leave(room, front):
        g = ids[room['map']]
        actions.extend([f'go|out again|DOWN|{front[0]}|{front[1]}|{g[0]}|{g[1]}|600', 'shot|outside|30'])

    c = rooms['pokemonCenter']
    (g, n), (x, y), front = enter(c, 'Pokémon Center')
    lands = bytes([*ids[heal['map']], 255, 0]).hex() + b''.join(heal[k].to_bytes(2, 'little') for k in 'xy').hex()
    actions += [f'via|a blackout ends here|{saveBlock}|{healAt}|{lands}|-|60', f'read|its HP|{parties + HP}|4', f'write|hurt it|{parties + HP}|0100',
                f'route|to the nurse|{"U"*(y - 4)}|{x}|4|{g}|{n}', 'tap|talk|A|120', 'shot|the nurse|1', free, 'shot|healed|10', f'read|its HP after|{parties + HP}|4']
    up = ids[c['upstairs']]
    actions += [f'route|to the escalator|{"DD" + "L"*(x - 2)}|2|6|{g}|{n}', f'go|upstairs|LEFT|1|6|{up[0]}|{up[1]}|900', 'shot|upstairs|60',
                f'at|off the escalator|2|6|{up[0]}|{up[1]}|300', free.replace('|A|', '|-|'), f'go|downstairs|LEFT|1|6|{g}|{n}|900', f'at|off it again|2|6|{g}|{n}|300', free.replace('|A|', '|-|'), f'route|back to the mat|{"R"*(x - 2)}DD|{x}|{y}|{g}|{n}']
    leave(c, front)

    m = rooms['mart']
    shop, opens = walkTest.symbolAddress(engine, 'sForSale'), 'the clerk listens'
    first = constants['FLAG_BADGE01_GET']
    badges = lambda n: f'poke|{n} badges|{flagsAt + first//8}|{(1 << first % 8) - 1 | ((1 << n) - 1) << first % 8}'          # the quick start has some; the flags before them stay set          # noqa: E731
    goods = shelf(engine, m['shelf'])
    def visit(n):          # noqa: E306
        """With n badges: what is for sale, in order."""
        actions.append(badges(n))
        want = [i for i, least in goods if n >= least]
        actions.extend([f'mem|{opens}|{locked}|0|01|A|300', 'shot|welcome|120', 'tap|read on|A|150',
                        f'shot|the clerk with {n} badges|1', f'mem|for sale with {n} badges|{shop}|0|{"".join(map(item, want))}0000|-|60'])
        return want
    (g, n), (x, y), front = enter(m, 'Mart')
    actions += [f'route|to the clerk|{"U"*(y - 3) + "L"*(x - 3)}|3|3|{g}|{n}', 'tap|face the clerk|LEFT|20']
    for k, name in ((0, 'ITEM_POKE_BALL'), (2, 'ITEM_GREAT_BALL'), (8, None)):
        want = visit(k)
        actions += ['tap|buy|A|200', f'shot|the list with {k} badges|60']
        if name:
            actions += [*(f'tap|down|DOWN|30' for _ in range(want.index(name))), f'via|{name} is in the bag|{saveBlock}|{ballsAt + 4*(k//2)}|{item(name)}|A|1500']
        actions.append(free.replace('|A|', '|B|'))
    actions.append(f'route|back to the mat|{"R"*(x - 3) + "D"*(y - 3)}|{x}|{y}|{g}|{n}')
    leave(m, front)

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
    for k, d in enumerate(done, 1):
        if not d['ok']:
            print(f'FAIL  {k} {d["name"]}: {d}')
    hp = [d for d in done if d['name'].startswith('its HP')]
    healed = len(hp) == 2 and hp[0].get('bytes') == hp[1].get('bytes')
    print(f'HP before it was hurt and after the nurse: {[d.get("bytes") for d in hp]}')
    ok = bool(result.get('ok')) and len(done) == len(actions) and healed
    print(f'Town rooms test {"passed" if ok else "FAILED"}: {sum(d["ok"] for d in done)} of {len(actions)} actions')
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
