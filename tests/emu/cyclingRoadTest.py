#!/usr/bin/env python3
"""Cycling Road check (engine/cyclingRoad): the timed ride and a trainer's battle, played in headless mGBA (scriptDriver.c).

Usage (after tools/export/buildRom.py --quick-start has built tests/fixtures/deck-towns-package into ENGINE):
    python3 tests/emu/cyclingRoadTest.py ENGINE PACKAGE [--out DIR] [--timeout 300]

One playthrough over a road from west to east, with a battle against the trainer of its first square:
  1. the timekeeper times nobody yet; the road is ridden past all the trainers unseen, and nothing is timed
  2. on the way back the first trainer battles and is beaten; the timekeeper still wants the others
  3. with all beaten (the test sets the others' flags) the timekeeper offers the ride: declined, then accepted, but the player rides back down the
     same ramp and nothing is timed
  4. asked again, the whole road is ridden at full speed: the clock agrees with the frames that went by, over the seams too, and 9 points bring the prizes for 5 to 9
  5. the east timekeeper tells the fastest time; on the way back the clock is set to a short ride without bumps just before the far ramp: 10 points,
     and only the last prize comes
  6. bumps into the rail are counted, and kept over the seams; another ride of 10 points brings no prize again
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
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(REPO, 'tools', 'export'))
import engineManifest  # noqa: E402
import regionWalkTest as rwt  # noqa: E402
import walkTest  # noqa: E402
from regionNewMapTest import compileDriver  # noqa: E402

PRIZES = {5: 'FLAG_UNUSED_0x1DE', 6: 'FLAG_UNUSED_0x1DF', 7: 'FLAG_UNUSED_0x1E0', 8: 'FLAG_UNUSED_0x1E2', 9: 'FLAG_UNUSED_0x1E1', 10: 'FLAG_UNUSED_0x1E3'}          # score: the flag once it is given
ROUTE_110, FPS = 115, 60


def score(frames, bumps, steps):
    """As src/cycling_road.c has it."""
    return next((5 - i for i, n in enumerate((1, 4, 10, 20, 100)) if bumps < n), 0) + next((5 - i for i, s in enumerate((11, 16, 21, 41, 60)) if frames*ROUTE_110 < s*FPS*steps), 0)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('engine')
    ap.add_argument('package')
    ap.add_argument('--timeout', type=int, default=300)
    ap.add_argument('--out', default=None)
    a = ap.parse_args()
    engine = os.path.abspath(a.engine)
    out = os.path.abspath(a.out or os.path.join(engine, 'cycling-road-test'))
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out)
    pkg, maps = rwt.loadRegion(os.path.abspath(a.package))
    grid, owner, _, _, _, _ = rwt.world(pkg, maps, rwt.addedMetatiles.loadKb())
    cellOf = {o: c for c, o in owner.items()}
    squares = {s['map']: s for s in pkg['region']['squares']}
    ends = sorted((s for s in squares.values() if s.get('deck', {}).get('ramp')), key=lambda s: (s['x'], s['y']))          # west and east below, or north and south
    west, east = ({'map': s['map'], 'foot': cellOf[(s['map'], *s['deck']['ramp']['foot'])], 'host': cellOf[(s['map'], s['deck']['host']['x'], s['deck']['host']['y'])], 'face': s['deck']['host']['face']} for s in ends)
    steps = ends[0]['deck']['ride']
    ids = {m: walkTest.mapId(engine, d['map']['name']) for m, d in maps.items()}
    constants = engineManifest.make(engine)['constants']
    symbol = {n: walkTest.symbolAddress(engine, n) for n in ('gMain', 'CB2_Overworld', 'gSaveBlock1Ptr', 'sRideFrames', 'sRideBumps', 'sRidingFrom', 'sAskedFrom', 'sLockFieldControls', 'BattleMainCB2', 'gBattleMons')}
    varsAt, flagsAt = walkTest.saveOffset(engine, 'vars'), walkTest.saveOffset(engine, 'flags')
    overworld, battle = ((symbol[n] | 1).to_bytes(4, 'little').hex() for n in ('CB2_Overworld', 'BattleMainCB2'))

    seen = {cellOf[r] for r in rwt.ridersOf(squares.values())}
    riders = [(r, s['map']) for s in sorted((s for s in squares.values() if s.get('deck')), key=lambda s: (s['deck'].get('at', 0), s['x'], s['y'])) for r in s['deck'].get('riders', [])]          # an end in a crowded town may have none
    first, firstMap = riders[0]
    trainer = cellOf[(firstMap, first['x'], first['y'])]
    ahead, back = {'W': ((-1, 0), 'RIGHT'), 'E': ((1, 0), 'LEFT'), 'N': ((0, -1), 'DOWN'), 'S': ((0, 1), 'UP')}[first['face']]
    inSight = lambda k: (trainer[0] + ahead[0]*k, trainer[1] + ahead[1]*k)          # noqa: E731
    road = {}
    for c, o in owner.items():
        coll, elev, mid = rwt.tilesOf(maps, o)
        road[c] = (coll == 0 and mid >= rwt.NUM_PRIMARY and c not in seen, elev)
    for e in (west, east):
        road[e['foot']] = (True, 3)

    actions, at, notes = [], (pkg['quickStart']['map'], pkg['quickStart']['x'], pkg['quickStart']['y']), {}
    at = cellOf[at]

    def path(cells, goal, elev=3):
        found = rwt.bfs(cells, at, elev, {goal})[0]
        if found is None:
            walkTest.fail(f'no way from {owner[at]} to {owner[goal]}')
        return ''.join(found)

    def route(name, cells, goal, elev=3):
        nonlocal at
        if at == goal:
            return 0
        keys = path(cells, goal, elev)
        at = goal
        m, x, y = owner[goal]
        actions.append(f'route|{name}|{keys}|{x}|{y}|{ids[m][0]}|{ids[m][1]}')
        return len(keys)

    def do(*lines):
        actions.extend(lines)

    def read(name, what, count):
        do(f'read|{name}|{symbol[what]}|{count}')

    def flag(name, which, value):
        do(f'flag|{name}|{constants[which]}|{value}|-|5')

    def is_(name, what, value, size=1):
        do(f'mem|{name}|{symbol[what]}|0|{value.to_bytes(size, "little").hex()}|-|5')

    def closed(what, key='B'):
        """Reads on until the player is free to move."""
        do(f'mem|{what}|{symbol["sLockFieldControls"]}|0|00|{key}|6000')

    def ask(end, side, yes=True):
        """Beside the timekeeper, off the bike or on it."""
        toward = 1 if end['face'] == 'E' else -1
        route('to the timekeeper', grid, (end['host'][0] + toward, end['host'][1]))
        do(f'tap|face the timekeeper|{"LEFT" if toward > 0 else "RIGHT"}|20', 'tap|talk|A|300', 'shot|what the timekeeper says|1')
        do(*['tap|read on|A|300'] * (3 if yes == 'best' else 2), 'shot|the question|1', f'tap|answer|{"A" if yes else "B"}|300', 'shot|the answer|1')
        closed('the timekeeper is done')
        is_('asked' if yes else 'not asked', 'sAskedFrom', side if yes else 0)

    # nobody is timed before all the trainers are beaten
    def refused():
        toward = 1 if west['face'] == 'E' else -1
        route('to the timekeeper', grid, (west['host'][0] + toward, west['host'][1]))
        do(f'tap|face the timekeeper|{"LEFT" if toward > 0 else "RIGHT"}|20', 'tap|talk|A|300', "tap|read on|A|300", 'shot|the trainers first|1')
        closed('the timekeeper is done')
        is_('not asked', 'sAskedFrom', 0)
    refused()
    do('tap|on the bike|SELECT|60')
    route('to the west ramp', grid, west['foot'])
    # where the road forks both ways are ridden: past each of their trainers, in the lane beside them
    height = 3
    for r, m in riders:
        if r.get('fork'):
            x, y = cellOf[(m, r['x'], r['y'])]
            route('past a trainer where the road forks', road, next(c for c in ((x, y - 1), (x, y + 1)) if road.get(c, (False, 0))[0] and road[c][1] in (4, 15)), height)
            height = 4
    route('over, untimed', road, east['foot'], height)
    is_('nobody timed it', 'sRidingFrom', 0)
    for n, f in PRIZES.items():
        flag(f'no prize for {n}', f, 0)

    # back into the first trainer's lane
    for k in (2, 1):          # the last step straight at the trainer
        route('towards the first trainer', road, inSight(first['sight'] + k), 3 if k == 2 else 4)
    do(f'tap|into sight|{back}|1', 'shot|seen|30')
    at = inSight(first['sight'])
    do(f'mem|the battle|{symbol["gMain"] + 4}|0|{battle}|A|3000', 'shot|the battle|300', *['tap|on|A|300'] * 4)
    do(f'write|a stronger Mudkip|{symbol["gBattleMons"] + 2}|{"e703" * 5}')          # its attack, defense, speed and both special stats
    do(f'mem|the battle is over|{symbol["gMain"] + 4}|0|{overworld}|A|30000')
    closed('the trainer is done')
    own = re.search(r'trainerbattle_single (\w+)', maps[firstMap]['scripts'])[1]
    beaten = [constants['TRAINER_FLAGS_START'] + constants[t] for t in sorted(re.findall(r'goto_if_not_defeated (\w+)', maps[west['map']]['scripts']), key=lambda t: t != own)]
    assert len(beaten) == len(riders) > 1
    do(f'flag|the first trainer is beaten|{beaten[0]}|1|-|5')
    route('down the west ramp', road | {at: (True, 4)}, west['foot'], 4)          # past it by the other lane
    refused()
    do(*[f'setflag|the others are beaten|{f}' for f in beaten[1:]])

    ask(west, 1, yes=False)
    ask(west, 1)
    route('to the ramp', grid, west['foot'])
    up = (west['foot'][0], west['foot'][1] - 5)
    route('up a little', road, up)
    is_('the clock runs', 'sRidingFrom', 1)
    route('down again', road, west['foot'], 4)
    do('tap|settle|-|10')
    is_('no longer', 'sRidingFrom', 0)

    ask(west, 1)
    route('to the ramp again', grid, west['foot'])
    ridden = route('the timed ride', road, east['foot'])
    read('timed frames', 'sRideFrames', 4)
    read('timed bumps', 'sRideBumps', 2)
    do('shot|the result|300', 'tap|read on|A|300', 'shot|the score|1', 'tap|read on|A|300', 'shot|the fastest|1')
    closed('the result is read', 'A')
    for n, f in PRIZES.items():          # 9 points on the Acro Bike
        flag(f'the prize for {n}' if n < 10 else 'not yet the last', f, int(n < 10))

    ask(east, 2, yes='best')
    route('to the east ramp', grid, east['foot'])
    route('back to the west ramp', road, up)
    for prizes in (0, 1):
        do(f'write|a short ride|{symbol["sRideFrames"]}|{(300).to_bytes(4, "little").hex()}', f'write|without bumps|{symbol["sRideBumps"]}|0000')
        route('down the west ramp', road, west['foot'], 4)
        do(*[f for n in range(5 if prizes else 14) for f in ('shot|10 points|300', 'tap|read on|A|1')])
        closed('the prizes', 'A')
        flag('the last prize', PRIZES[10], 1)
        if prizes:
            break
        ask(west, 1, yes='best')
        route('to the ramp', grid, west['foot'])
        route('up the ramp', road, up)
        do('dash|against the rail|LEFT|60|0|0')
        read('bumps on the first map', 'sRideBumps', 2)
        route('over', road, east['foot'], 4)
        read('bumps at the end', 'sRideBumps', 2)
        closed('the result again', 'A')
        ask(east, 2, yes='best')
        route('to the east ramp', grid, east['foot'])
        route('back to the west ramp', road, up)

    path_ = os.path.join(out, 'actions.txt')
    with open(path_, 'w', encoding='utf-8') as f:
        f.write('\n'.join(actions) + '\n')
    qs = pkg['quickStart']
    try:
        subprocess.run([compileDriver('scriptDriver', out), os.path.join(engine, 'pokeemerald.gba'), out, f'0x{symbol["gSaveBlock1Ptr"]:08X}', str(flagsAt), *map(str, ids[qs['map']]), str(qs['x']), str(qs['y']), path_], timeout=a.timeout)
    except subprocess.TimeoutExpired:
        print(f'driver stopped after {a.timeout}s')
    result = json.load(open(os.path.join(out, 'scriptResult.json'), encoding='utf-8'))
    done = result['actions']
    for n, d in enumerate(done, 1):
        if not d['ok']:
            print(f'FAIL  {n} {d["name"]:<28} at {d["at"]}')
        if d.get('bytes'):
            notes[d['name']] = int.from_bytes(bytes.fromhex(d['bytes']), 'little')
        if d['name'] == 'the timed ride':
            notes['frames held'] = d['frames']
    if len(done) == len(actions):
        for what, held in (('the clock agrees with the frames ridden', abs(notes['timed frames'] - notes['frames held']) <= 20),
                           ('bumps are counted and kept over the seams', 0 < notes['bumps on the first map'] <= notes['bumps at the end'])):
            print('PASS' if held else 'FAIL', what)
            result['ok'] = result['ok'] and held
    print(notes, 'ridden', ridden, 'score', score(notes.get('timed frames', 0), notes.get('timed bumps', 0), steps))
    ok = bool(result.get('ok')) and len(done) == len(actions)
    print(f'Cycling Road test {"passed" if ok else "FAILED"}: {sum(d["ok"] for d in done)} of {len(actions)} actions')
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
