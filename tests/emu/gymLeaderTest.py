#!/usr/bin/env python3
"""Gym leader sprites check (engine/gymLeaders): every added leader stands in the overworld and in battle as drawn.

Usage: python3 tests/emu/gymLeaderTest.py [ENGINE] [--out DIR] [--timeout 300]

1. Test build: a yard with Johto's leaders in one row and Sinnoh's in another. Each has the team of one of Emerald's trainers.
2. One game per leader in headless mGBA (scriptDriver.c): walk up, talk, and let the battle open.
3. Both screens must hold the leader's picture pixel for pixel, in its own colours: the front frame of the walking
   sprite, then the battle sprite. ENGINE defaults to buildRom.py's own copy.
Exit code 0 when all of them match.
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
for folder in (('tools', 'export'), ('engine', 'gymLeaders')):
    sys.path.insert(0, os.path.join(REPO, *folder))
import addGymLeaders  # noqa: E402
import buildRom  # noqa: E402
import mapFormat as mf  # noqa: E402
import quickStart  # noqa: E402
import walkTest  # noqa: E402
from exportMap import ENGINE_PIN, PACKAGE_FORMAT  # noqa: E402
from regionEventTest import steps  # noqa: E402
from regionNewMapTest import compileDriver  # noqa: E402

WIDTH, HEIGHT, START, ROWS = 20, 34, (10, 16), {2: 4, 4: 28}      # the rows are too far apart to be drawn together
GRASS, TREES, EDGE = 1, ((198, 199), (199, 198)), 2


def writePackage(folder, spots):
    def grid(inside, outside):
        return [[inside if EDGE <= x < WIDTH - EDGE and EDGE <= y < HEIGHT - EDGE else outside(x, y) for x in range(WIDTH)] for y in range(HEIGHT)]
    pkg = mf.readJson(os.path.join(REPO, 'tests', 'fixtures', 'parking-lot-package', 'maps', 'ParkingLot.json'))
    pkg['map'].update(id='MAP_LEADER_YARD', name='LeaderYard', layout='LAYOUT_LEADER_YARD', coord_events=[], object_events=[
        {'graphics_id': f'OBJ_EVENT_GFX_LEADER_{name.upper()}', 'x': x, 'y': y, 'elevation': 3, 'movement_type': 'MOVEMENT_TYPE_FACE_DOWN',
         'movement_range_x': 0, 'movement_range_y': 0, 'trainer_type': 'TRAINER_TYPE_NONE', 'trainer_sight_or_berry_tree_id': '0',
         'script': f'LeaderYard_{name}', 'flag': '0'} for name, (x, y) in spots.items()])
    pkg['layout'].update(id='LAYOUT_LEADER_YARD', name='LeaderYard_Layout', width=WIDTH, height=HEIGHT)
    pkg['blocks'] = {'metatile': grid(GRASS, lambda x, y: TREES[y % 2][x % 2]), 'collision': grid(0, lambda x, y: 1), 'elevation': grid(3, lambda x, y: 0)}
    return pkg


def testBuild(engine, out, leaders, spots, jobs):
    package = os.path.join(out, 'package')
    os.makedirs(os.path.join(package, 'maps'))
    pkg = writePackage(package, spots)
    party = os.path.join('src', 'data', 'trainers.party')
    ids = re.findall(r'^=== (TRAINER_\w+) ===$', subprocess.run(['git', '-C', engine, 'show', f'HEAD:{party.replace(os.sep, "/")}'], capture_output=True, text=True, check=True).stdout, re.M)
    trainers = dict(zip([leader['name'] for leader in leaders], [i for i in ids if i != 'TRAINER_NONE']))
    pkg['scripts'] = '\t.byte 0\n\n' + ''.join(f'LeaderYard_{name}::\n\ttrainerbattle_no_intro {trainer}, LeaderYard_Text\n\tend\n\n' for name, trainer in trainers.items()) \
        + 'LeaderYard_Text:\n\t.string "Well played.$"\n'
    mf.writeJson(os.path.join(package, 'maps', 'LeaderYard.json'), pkg)
    start = {'map': 'MAP_LEADER_YARD', 'x': START[0], 'y': START[1]}
    mf.writeJson(os.path.join(package, 'forge_package.json'), {'format': PACKAGE_FORMAT, 'engine': ENGINE_PIN, 'enginePatches': ['gymLeaders'],
                                                             'maps': [{'file': 'maps/LeaderYard.json', 'group': 'gMapGroup_LeaderYard'}], 'quickStart': start})
    if subprocess.run([sys.executable, os.path.join(REPO, 'tools', 'export', 'buildRom.py'), package, '--engine', engine, '--quick-start', '--no-build']).returncode:
        walkTest.fail('the package does not apply')
    path = os.path.join(engine, party)
    with open(path, encoding='utf-8') as f:
        text = f.read()
    for name, trainer in trainers.items():
        def asLeader(m):
            return re.sub(r'^Class: .*$', 'Class: Leader', re.sub(r'^Pic: .*$', f'Pic: Leader {name}', re.sub(r'^Name: .*$', f'Name: {name.upper()}', m[0], flags=re.M), flags=re.M), flags=re.M)
        text, n = re.subn(rf'^=== {trainer} ===\n(?:.+\n)+', asLeader, text, flags=re.M)
        if n != 1:
            walkTest.fail(f'{trainer} not found once in {party}')
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)
    # the night's tint would change the colours
    quickStart.apply(engine, [('include/config/overworld.h', *(f'#define OW_ENABLE_DNS                   {v}' for v in ('TRUE ', 'FALSE')))], start=start)
    buildRom.build(engine, jobs, print)


def holds(screen, sprite):
    """Where the screen shows the sprite, every pixel in the colours the GBA gives it."""
    w, h = sprite.size
    colours = [tuple(v >> 3 for v in sprite.getpalette()[3*i:3*i + 3]) for i in range(16)]
    want = [(x, y, colours[sprite.getpixel((x, y))]) for y in range(h) for x in range(w) if sprite.getpixel((x, y))]
    data = screen.convert('RGB').tobytes()
    shown = [tuple(v >> 3 for v in data[i:i + 3]) for i in range(0, len(data), 3)]
    W, H = screen.size
    for top in range(H - h + 1):
        for left in range(W - w + 1):
            if all(shown[(top + y)*W + left + x] == c for x, y, c in want):
                return left, top
    return None


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('engine', nargs='?', default=buildRom.DEFAULT_ENGINE)
    ap.add_argument('--timeout', type=int, default=300)
    ap.add_argument('--out', default=None)
    ap.add_argument('--jobs', type=int, default=os.cpu_count() or 2)
    a = ap.parse_args()
    engine = os.path.abspath(a.engine)
    out = os.path.abspath(a.out or os.path.join(engine, 'gym-leader-test'))
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out)
    leaders, spots, seen = addGymLeaders.loadLeaders()['leaders'], {}, {}
    for leader in leaders:
        k = seen[leader['gen']] = seen.get(leader['gen'], -1) + 1
        spots[leader['name']] = 3 + 2*k, ROWS[leader['gen']]
    testBuild(engine, out, leaders, spots, a.jobs)
    yard, driver = walkTest.mapId(engine, 'LeaderYard'), compileDriver('scriptDriver', out)
    saveBlock, flags = walkTest.symbolAddress(engine, 'gSaveBlock1Ptr'), walkTest.saveOffset(engine, 'flags')
    battle = (walkTest.symbolAddress(engine, 'BattleMainCB2') | 1).to_bytes(4, 'little').hex()

    def play(leader):
        name = leader['name']
        (x, y), (px, py), path, folder = spots[name], START, [], os.path.join(out, name.lower())
        while py != y + 2:                                  # down or up column 10, which is between two leaders
            step = 1 if py < y + 2 else -1
            py += step
            path.append(('DOWN' if step > 0 else 'UP', px, py))
        for i in range(abs(x - px)):
            px += 1 if px < x else -1
            path.append(('LEFT' if x < START[0] else 'RIGHT', px, py))
        # looked at from two tiles off: next to the leader the player stands in front of its feet
        actions = [*steps(*path), 'shot|the leader|30', *steps(('UP', x, y + 1)), 'tap|talk|A|4',
                   f'mem|the battle|{walkTest.symbolAddress(engine, "gMain") + 4}|0|{battle}|A|1500', *[f'shot|battle {i}|60' for i in range(8)]]
        os.makedirs(folder)
        actionsPath = os.path.join(folder, 'actions.txt')
        with open(actionsPath, 'w', encoding='utf-8') as f:
            f.write('\n'.join(actions) + '\n')
        try:
            subprocess.run([driver, os.path.join(engine, 'pokeemerald.gba'), folder, f'0x{saveBlock:08X}', str(flags), *map(str, yard), *map(str, START), actionsPath],
                           timeout=a.timeout, capture_output=True)
        except subprocess.TimeoutExpired:
            return name, [f'driver stopped after {a.timeout}s']
        with open(os.path.join(folder, 'scriptResult.json'), encoding='utf-8') as f:
            done = json.load(f).get('actions', [])
        if len(done) != len(actions) or not all(d.get('ok') for d in done):
            return name, [f'stopped at action {len(done)} of {len(actions)}: {actions[max(0, len(done) - 1)]}']
        shots = [Image.open(os.path.join(folder, n)) for n in sorted((n for n in os.listdir(folder) if n.endswith('.ppm')), key=lambda n: int(re.sub(r'\D', '', n)))]
        art = os.path.join(engine, 'graphics')
        walk = Image.open(os.path.join(art, 'object_events', 'pics', 'people', 'aqua_leaders', f'{name.lower()}.png'))
        walk = walk.crop((0, 0, addGymLeaders.WIDTHS[walk.width], 32))
        front = Image.open(os.path.join(art, 'trainers', 'front_pics', f'leader_{name.lower()}.png'))
        wrong = []
        if not holds(shots[0], walk):
            wrong.append('the walking sprite is not on the screen as drawn')
        at = next((i for i, s in enumerate(shots[-8:]) if holds(s, front)), None)
        if at is None:
            wrong.append('the battle sprite is not on the screen as drawn')
        shots[0].save(os.path.join(folder, 'overworld.png'))
        shots[-8 + (at or 0)].save(os.path.join(folder, 'battle.png'))
        return name, wrong

    with ThreadPoolExecutor(a.jobs) as pool:
        results = dict(pool.map(play, leaders))
    for name, wrong in results.items():
        print(f'{"FAIL" if wrong else "ok  "}  {name}{": " + "; ".join(wrong) if wrong else ""}')
    with open(os.path.join(out, 'gymLeaderResult.json'), 'w', encoding='utf-8') as f:
        json.dump(results, f, indent=1)
    sys.exit(any(results.values()))


if __name__ == '__main__':
    main()
