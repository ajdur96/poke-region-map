#!/usr/bin/env python3
"""Does the game draw what the O7 checkers assume it draws? (tools/overworld/regionCheck.py, Region.view)

Usage (after tests/emu/regionWalkTest.py's build: a quick-start ROM of PACKAGE in ENGINE):
    python3 tests/emu/regionViewTest.py ENGINE PACKAGE [--out DIR] [--timeout 600]

The checkers judge trees and seams on a model of the screen: the map the player is in, a strip of each connected map,
and the border block everywhere else. This walks the player, in headless mGBA, to the spot in every square that shows
the most of what lies past each of its four corners, takes a picture there, and compares it with the model drawn from
the engine's own tile art. Colours are matched through a table (the engine tints by time of day), so a tile passes
when its pixels follow the picture's one colour table. The tiles around the player's sprite and animated flowers are
left out. Exit code 0 when every tile of every picture matches.

Needs: regionWalkTest.py's tools, and Pillow.
"""
import argparse
import collections
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path[:0] = [HERE, os.path.join(REPO, 'tools', 'overworld')]
import regionCheck as rc  # noqa: E402
import regionWalkTest as walk  # noqa: E402
from walkTest import fail, mapId, symbolAddress  # noqa: E402

TS = 16
PLAYER_AT = (112, 72)       # screen pixel of the player's tile on a 240x160 screen
FLOWERS = {4}
POND = {161, 176, 177, 178, 184, 186, 192, 194, 203, 204}     # General pond water: the player's reflection shows two tiles down


def lookouts(region, stand):
    """For every map and corner, the cell the player can stand in that shows most cells past both edges, then past either."""
    out = []
    for m in [m for m in region.maps if m not in region.lookOnly]:
        w, h = region.size[m]

        def past(x, y):
            cols = max(0, x + rc.VIEW_X - w + 1), max(0, rc.VIEW_X - x)
            rows = max(0, y + rc.VIEW_Y - h + 1), max(0, rc.VIEW_Y - y)
            return cols, rows
        for sx in (0, 1):
            for sy in (0, 1):
                def score(c):
                    cols, rows = past(*c)
                    return cols[sx]*rows[sy], cols[sx] + rows[sy], c
                best = max(stand[m], key=score)
                if (m, *best) not in out:
                    out.append((m, *best))
    # and for every scenery map, the cell that shows most of its river
    for m, conns in region.conns.items():
        for o in {c['map'] for c in conns} & region.lookOnly:
            river = {p for p, (mid, c) in region.view(m).items() if c and c[0] == o and mid in POND}
            seen = {c: len(river & rc.seenFrom([c])) for c in stand[m]}
            best = max(seen, key=lambda c: (seen[c], c))
            if not seen[best]:
                continue
            print(f'{o}: {seen[best]} river tiles on screen from {best}')
            if (m, *best) not in out:
                out.append((m, *best))
    return out


def tour(region, start, targets, surf=False):
    """Shortest walks from target to target, nearest first: [(key, cell)], with the step number of each target.
    A lower-case key steps from the bank onto the water (regionWalkDriver.c uses Surf there)."""
    todo, cur, moves, stops = set(targets), start, [], {}
    names = {'up': 'U', 'down': 'D', 'left': 'L', 'right': 'R'}
    state = (cur, region.cell(cur)[2])
    if cur in todo:
        todo.remove(cur)
    while todo:
        prev, queue, hit = {state: None}, collections.deque([state]), None
        while queue and hit is None:
            a = queue.popleft()
            for d, (dx, dy) in rc.STEP.items():
                n = region.at(a[0][0], a[0][1] + dx, a[0][2] + dy)
                for b in region.moves(a, surf):
                    if b[0] == n and b not in prev:
                        embark = b[1] == 1 and region.surfable(n) and not (a[1] == 1 and region.surfable(a[0]))
                        prev[b] = (a, names[d].lower() if embark else names[d])
                        queue.append(b)
                        if n in todo:
                            hit = b
                if hit:
                    break
        if hit is None:
            fail(f'no walk from {state[0]} to {sorted(todo)}')
        path, k = [], hit
        while prev[k]:
            path.append((prev[k][1], k[0]))
            k = prev[k][0]
        moves += path[::-1]
        stops[len(moves)] = hit[0]
        todo.remove(hit[0])
        state = hit
    return moves, stops


def expected(region, render, m, x, y, views):
    """The model's screen: {(column, row): 16x16 tile image}, by offset from the player's tile."""
    view = views.setdefault(m, region.view(m))
    sec = region.maps[m]['layout']['secondary_tileset'].replace('gTileset_', '').lower()
    return {(dx, dy): (view[(x + dx, y + dy)][0], render('general', sec, view[(x + dx, y + dy)][0]).convert('RGB'))
            for dx in range(-rc.VIEW_X, rc.VIEW_X + 1) for dy in range(-rc.VIEW_Y, rc.VIEW_Y + 1)}


def compare(shot, tiles):
    """Cells whose pixels don't follow the picture's colour table."""
    pairs, votes = {}, collections.defaultdict(collections.Counter)
    for (dx, dy), (mid, art) in tiles.items():
        if mid in FLOWERS or (abs(dx) <= 1 and -2 <= dy <= 1) or (abs(dx) <= 1 and dy == 2 and mid in POND):
            continue
        got = []
        for py in range(TS):
            for px in range(TS):
                sx, sy = PLAYER_AT[0] + dx*TS + px, PLAYER_AT[1] + dy*TS + py
                if 0 <= sx < shot.width and 0 <= sy < shot.height:
                    got.append((art.getpixel((px, py)), shot.getpixel((sx, sy))))
        pairs[(dx, dy)] = got
        for a, b in got:
            votes[a][b] += 1
    table = {a: c.most_common(1)[0][0] for a, c in votes.items()}
    return [c for c, got in pairs.items() if any(table[a] != b for a, b in got)], len(pairs)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('engine')
    ap.add_argument('package')
    ap.add_argument('--out', default=None)
    ap.add_argument('--timeout', type=int, default=600)
    a = ap.parse_args()
    from PIL import Image
    from measureForestSecondaries import loadClassifier
    engine, out = os.path.abspath(a.engine), os.path.abspath(a.out or os.path.join(a.engine, 'region-views'))
    os.makedirs(out, exist_ok=True)
    maps, start, _, lookOnly = rc.loadPackage(a.package)
    region = rc.Region(maps, rc.loadKb(), lookOnly)
    stand = {m: set() for m in maps}
    with open(os.path.join(a.package, 'forge_package.json'), encoding='utf-8') as f:
        surf = any(s.get('sea') for s in json.load(f)['region']['squares'])      # a sea route: look from the water too
    for c, _ in region.reach(start, surf)[0]:
        stand[c[0]].add(c[1:])
    moves, stops = tour(region, start, lookouts(region, stand), surf)
    print(f'tour: {len(moves)} steps to {len(stops)} lookouts')

    ids = {m: mapId(engine, d['map']['name']) for m, d in maps.items()}
    stepsPath = os.path.join(out, 'steps.txt')
    with open(stepsPath, 'w') as f:
        for i, (key, (m, x, y)) in enumerate(moves, 1):
            f.write(f'{"shot" if i in stops else "step"}_{i:04d} {key} {ids[m][0]} {ids[m][1]} {x} {y}\n')
    driver = walk.buildDriver(out)
    cmd = [driver, os.path.join(engine, 'pokeemerald.gba'), out, f'0x{symbolAddress(engine, "gSaveBlock1Ptr"):08X}',
           *map(str, ids[start[0]]), str(start[1]), str(start[2]), stepsPath,
           f'0x{symbolAddress(engine, "gTasks"):08X}', f'0x{symbolAddress(engine, "Task_MapNamePopUpWindow"):08X}']
    r = subprocess.run(cmd, timeout=a.timeout, capture_output=True, text=True)
    if r.returncode:
        fail('the walk to the lookouts failed:\n' + '\n'.join(r.stdout.splitlines()[-5:]))

    render, views, bad, tilesSeen, report = loadClassifier(engine)['render'], {}, 0, 0, []
    for i, (m, x, y) in sorted(stops.items()):
        shot = Image.open(os.path.join(out, f'shot_{i:04d}.ppm')).convert('RGB')
        wrong, n = compare(shot, expected(region, render, m, x, y, views))
        tilesSeen += n
        bad += len(wrong)
        report.append({'shot': i, 'map': m, 'x': x, 'y': y, 'wrong': wrong})
        if wrong:
            print(f'FAIL  shot {i} at {m} ({x}, {y}): {len(wrong)} of {n} tiles differ, {wrong[:8]}')
    with open(os.path.join(out, 'views.json'), 'w') as f:
        json.dump(report, f)
    print(f'{tilesSeen - bad} of {tilesSeen} tiles in {len(stops)} pictures drawn as the checkers assume')
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
