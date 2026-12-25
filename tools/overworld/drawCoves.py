"""Draw the looks of a dive spot that comes up outdoors: a pocket of sea shut in by rocks, as those of Emerald's Routes 124 to 127,
with deep water to come up in and an islet of sand with the reward, and beside it the deep water to dive in.

Usage: python3 tools/overworld/drawCoves.py [--check]
Writes the looks coveA, coveB, .. into overworld/landmarks.json and lets a dive spot take turns between them and the plain one
(overworld/solver/fromPlan.js). --check only compares. Every tile is General's and every pair of neighbours one Emerald has (no
approval needed), so a cove may stand anywhere in open sea.
"""
import argparse
import json
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import addedMetatiles                                                            # noqa: E402

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
SEA = 368
DEEP = [[368, 342, 342, 368], [342, 327, 327, 342], [342, 327, 327, 342], [368, 342, 342, 368]]
ISLET = [[429, 430, 430, 430, 431], [437, 405, 406, 407, 439], [437, 413, 292, 415, 439], [437, 421, 422, 423, 439], [445, 446, 446, 446, 447]]
ROCKS = [[336, 337, 344, 345], [373, 374, 381, 382]]                             # one low rock with foam round it, one tall, each two by two
CLIFF = {'NW': [370], 'N': [371], 'NE': [372], 'W': [378], 'E': [380], 'SW': [386, 381], 'S': [121], 'SE': [388, 382], 'fill': [113], 'inSW': [137], 'inSE': [116]}
SIZES = [('E', 19, 16), ('S', 19, 16), ('W', 16, 19), ('N', 19, 16), ('E', 16, 19), ('W', 19, 16)]          # the side the player dives on, and the pocket's size
GAP = 2                                                                          # sea between the rocks and the deep water outside
ROCKS_AT_MOST = 12
STEPS = ((1, 0), (-1, 0), (0, 1), (0, -1))


def legalPairs():
    kb = addedMetatiles.loadKb()
    return {d: {(p[0], p[1]) for p in kb['adjacency']['general'][d]} for d in ('east', 'south')}


def fits(legal, at, x, y):
    return ((at(x - 1, y), at(x, y)) in legal['east'] and (at(x, y), at(x + 1, y)) in legal['east']
            and (at(x, y - 1), at(x, y)) in legal['south'] and (at(x, y), at(x, y + 1)) in legal['south'])


def cliffTile(rock, x, y):
    n, s, w, e = ((x + dx, y + dy) in rock for dx, dy in ((0, -1), (0, 1), (-1, 0), (1, 0)))
    if not n or not s:
        return CLIFF[('S' if n else 'N') + ('W' if not w else 'E' if not e else '')]
    if not w or not e:
        return CLIFF['E' if w else 'W']
    if (x - 1, y - 1) not in rock or (x + 1, y - 1) not in rock:
        return []                                                                # General has no such corner
    return CLIFF['inSW' if (x - 1, y + 1) not in rock else 'inSE' if (x + 1, y + 1) not in rock else 'fill']


def pocket(seed, w, h, legal):
    """One pocket of sea: {'cells', 'up': its deep water, 'reward': the islet's middle}, or None where it doesn't hold together."""
    r = random.Random(seed)
    cx, cy, rx, ry, turn = w/2 - .5, h/2 - .5, w/2 - 2.2, h/2 - 2.2, [r.random()*2*math.pi for _ in range(2)]

    def far(x, y):                                                               # 1 on the ring the rocks stand on, a circle with bumps
        a = math.atan2(y - cy, x - cx)
        return math.hypot((x - cx)/rx, (y - cy)/ry)*(1 + .06*math.sin(2*a + turn[0]) + .05*math.sin(3*a + turn[1]))
    cells, rock = [[SEA]*w for _ in range(h)], set()
    inner = {(x, y) for x in range(w) for y in range(h) if far(x, y) < .72}

    def at(x, y):
        return cells[y][x] if 0 <= x < w and 0 <= y < h else SEA
    # three to five cliffs on the ring, none thinner than three tiles
    count, first = r.randint(3, 5), r.random()*2*math.pi
    for k in range(count):
        a = first + 2*math.pi*k/count + r.uniform(-.35, .35)
        for _ in range(r.randint(2, 3)):
            a0, b0 = r.randint(3, 6), r.randint(3, 5)
            x0, y0 = (round(m - s/2 + r.uniform(-1.5, 1.5)) for m, s in ((cx + math.cos(a)*rx, a0), (cy + math.sin(a)*ry, b0)))
            rock |= {(x, y) for x in range(x0, x0 + a0) for y in range(y0, y0 + b0) if 0 <= x < w and 0 <= y < h and (x, y) not in inner}
    square = [(i, j) for i in range(3) for j in range(3)]
    rock = {(x + i, y + j) for x in range(w - 2) for y in range(h - 2) if all((x + a, y + b) in rock for a, b in square) for i, j in square}
    # the islet at one end and the deep water at the other
    boxes = [(a, b) for a in range(w - 4) for b in range(h - 4) if all((a + i, b + j) in inner for i in range(5) for j in range(5))]
    pools = [(a, b) for a in range(w - 3) for b in range(h - 3) if all((a + i, b + j) in inner for i in range(4) for j in range(4))]
    both = [(i, p) for i in boxes for p in pools if p[0] > i[0] + 5 or p[0] + 4 < i[0] or p[1] > i[1] + 5 or p[1] + 4 < i[1]]
    if not both:
        return None
    islet, pool = r.choice(both)
    for (x0, y0), stamp in ((islet, ISLET), (pool, DEEP)):
        for j, row in enumerate(stamp):
            cells[y0 + j][x0:x0 + len(row)] = row
    for x, y in sorted(rock, key=lambda c: (c[1], c[0])):
        tile = next((v for v in cliffTile(rock, x, y) if (not x or (at(x - 1, y), v) in legal['east']) and (not y or (at(x, y - 1), v) in legal['south'])), None)
        if tile is None:
            return None
        cells[y][x] = tile
    # single rocks wherever the sea still gets in, as few as it takes
    solid, rocks = set(rock), 0

    def leak():
        came, todo = {(-1, -1): None}, [(-1, -1)]
        for c in todo:
            if c == (pool[0] + 1, pool[1] + 1):
                way = []
                while c:
                    way.append(c)
                    c = came[c]
                return way
            for dx, dy in STEPS:
                n = (c[0] + dx, c[1] + dy)
                if -1 <= n[0] <= w and -1 <= n[1] <= h and n not in solid and n not in came:
                    came[n] = c
                    todo.append(n)
        return None
    while way := leak():
        spots = [(x - i, y - j) for x, y in way for i in (0, 1) for j in (0, 1)]
        spots = [(a, b) for a, b in spots if all(0 <= a + i < w and 0 <= b + j < h and at(a + i, b + j) == SEA for i in (0, 1) for j in (0, 1))]
        spots.sort(key=lambda c: abs(far(c[0] + .5, c[1] + .5) - 1) + r.random()*.12)
        for a, b in spots[:8]:
            four, kind = [(a, b), (a + 1, b), (a, b + 1), (a + 1, b + 1)], None
            for kind in r.sample(ROCKS, 2):
                for (x, y), v in zip(four, kind):
                    cells[y][x] = v
                if all(fits(legal, at, *c) for c in four):
                    break
                for x, y in four:
                    cells[y][x] = SEA
            else:
                continue
            solid.update(four)
            rocks += 1
            break
        else:
            return None
        if rocks > ROCKS_AT_MOST:
            return None
    if not all(fits(legal, at, x, y) for x in range(w) for y in range(h)):
        return None
    return {'cells': cells, 'up': [pool[0] + 1, pool[1] + 1], 'reward': [islet[0] + 2, islet[1] + 2]}


def look(seed, side, w, h, legal):
    p = next(filter(None, (pocket(seed*100000 + k, w, h, legal) for k in range(20000))))
    more, cells = 4 + GAP, p['cells']
    wide, tall = (w + more, h) if side in 'EW' else (w, h + more)
    dx, dy = more if side == 'W' else 0, more if side == 'N' else 0
    out = [[cells[y - dy][x - dx] if dx <= x < dx + w and dy <= y < dy + h else SEA for x in range(wide)] for y in range(tall)]
    r = random.Random(seed)
    x0 = {'E': w + GAP, 'W': 0}.get(side, r.randint(3, w - 7))
    y0 = {'S': h + GAP, 'N': 0}.get(side, r.randint(3, h - 7))
    for j, row in enumerate(DEEP):
        out[y0 + j][x0:x0 + 4] = row
    return {'secondary': None, 'source': 'drawn by tools/overworld/drawCoves.py after the pockets of sea on Routes 124 to 127', 'sea': True,
            'door': [x0 + 1, y0 + 1], 'up': [p['up'][0] + dx, p['up'][1] + dy], 'reward': [p['reward'][0] + dx, p['reward'][1] + dy], 'cells': out}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--check', action='store_true')
    a = ap.parse_args()
    path, legal = os.path.join(ROOT, 'overworld', 'landmarks.json'), legalPairs()
    with open(path, encoding='utf-8') as f:
        text = f.read()
    marks = json.loads(text)
    coves = {f'cove{"ABCDEFGH"[k]}': look(k + 1, *s, legal) for k, s in enumerate(SIZES)}
    turns = [n for c in coves for n in ('diveSpot', c)]
    if a.check:
        sys.exit(0 if marks['kinds']['dive-spot'] == turns and all(marks['looks'].get(k) == v for k, v in coves.items()) else 'overworld/landmarks.json has other coves than tools/overworld/drawCoves.py draws')
    marks['kinds']['dive-spot'] = turns
    marks['looks'].update(coves)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(dumps(marks))


def dumps(marks):
    """landmarks.json as it is written by hand: a kind to a line, a look's cells a row to a line."""
    def value(v):
        return json.dumps(v, ensure_ascii=False)

    def shown(name, v):
        lines = [f'   {value(k)}: {value(v[k])}' for k in v if k != 'cells']
        rows = ',\n'.join('    [' + ', '.join(f'{c:3d}' for c in row) + ']' for row in v['cells'])
        return f'  {value(name)}: {{\n' + ',\n'.join(lines) + f',\n   "cells": [\n{rows}]}}'
    top = [f' {value(k)}: {value(v)}' for k, v in marks.items() if k != 'looks']
    return '{\n' + ',\n'.join(top) + ',\n "looks": {\n' + ',\n'.join(shown(k, v) for k, v in marks['looks'].items()) + '}\n}\n'


if __name__ == '__main__':
    main()
