#!/usr/bin/env python3
"""Draws the reef task's metatiles, reefTiles.json beside this file: coral under shallow water, in four kinds, and the broken coral that raiders leave.
Every pixel is this project's; the water is General's own still water, read from the engine when it is built ("copy").

    python3 engine/restorationTasks/drawReef.py
"""
import json
import math
import os

import drawLake

HERE = os.path.dirname(os.path.abspath(__file__))
FIRST, N = 0x3A0, 16              # on the open sea; from SHALLOW on the same on still water
SHALLOW, OPEN_SEA = 0x3B0, 368    # General's dark sea
FOLDERS = {k: drawLake.FOLDERS[k] for k in ('petalburg', 'rustboro')}      # the lake's palette holds the coral's colours too
SHADE = 5                       # the lake's
PINK, DEEP, GOLD, VIOLET, PALE, GREY = range(10, 16)


def blank():
    return [[0]*N for _ in range(N)]


def dot(g, x, y, r, colour):
    for j in range(N):
        for i in range(N):
            if math.hypot(i - x, j - y) <= r:
                g[j][i] = colour


def line(g, x, y, to, colour, wide=False):
    steps = max(abs(to[0] - x), abs(to[1] - y), 1)
    for k in range(steps + 1):
        i, j = round(x + (to[0] - x)*k/steps), round(y + (to[1] - y)*k/steps)
        for a in range(2 if wide else 1):
            if 0 <= i + a < N and 0 <= j < N:
                g[j][i + a] = colour


def branches(light, dark):
    """A coral that branches from its foot."""
    g = blank()
    for colour, off in ((dark, 1), (light, 0)):
        for x, y, to in ((7, 14, (7, 8)), (7, 11, (3, 7)), (3, 7, (2, 3)), (7, 9, (11, 5)), (11, 5, (12, 2)), (7, 8, (7, 2)), (10, 6, (14, 7)), (3, 8, (1, 9))):
            line(g, min(x + off, 14), y, (min(to[0] + off, 14), to[1]), colour, True)
    for x, y in ((2, 3), (12, 2), (7, 2), (14, 7), (1, 9)):
        g[y][x] = PALE
    return g


def brain(light, dark, at):
    """Round corals with grooves."""
    g = blank()
    for x, y, r in at:
        dot(g, x, y + .8, r, dark)
        dot(g, x, y - .3, r - .6, light)
        for j in range(N):
            for i in range(N):
                if g[j][i] == light and math.hypot(i - x, j - y) < r - 1.2 and (i + round(1.3*math.sin(j*1.1))) % 3 == 0:
                    g[j][i] = dark
    return g


def tubes():
    g = blank()
    for x, top, foot in ((2, 7, 13), (5, 3, 14), (9, 5, 13), (12, 8, 14)):
        for y in range(top, foot + 1):
            g[y][x:x + 3] = [VIOLET, VIOLET, DEEP]
        g[top][x:x + 3] = [PALE, DEEP, PALE]
    return g


def sunk(g):
    """With the shade of deeper water around it, so that it lies under the surface and neighbours run together."""
    near = lambda x, y: min((math.hypot(i - x, j - y) for j in range(N) for i in range(N) if g[j][i]), default=99)      # noqa: E731
    return [[v or (SHADE if near(x, y) < 2.3 + .7*math.sin(1.9*x + 2.6*y) else 0) for x, v in enumerate(row)] for y, row in enumerate(g)]


def rubble(turn):
    """Broken stumps and twigs, bleached."""
    g = blank()
    for x, y, to in (((3, 5, (6, 4)), (10, 3, (12, 5)), (5, 10, (8, 11)), (11, 10, (13, 9)), (2, 13, (4, 12)))
                     if turn else ((2, 3, (4, 5)), (8, 6, (11, 5)), (3, 10, (6, 9)), (9, 12, (12, 13)), (13, 2, (14, 3)))):
        line(g, x, min(y + 1, 15), (to[0], min(to[1] + 1, 15)), GREY, True)
        line(g, x, y, to, PALE, True)
    return g


if __name__ == '__main__':
    kinds = [branches(PINK, DEEP), brain(GOLD, DEEP, ((5, 5, 4.6), (11.5, 10.5, 4), (3.5, 12.5, 2.4))), tubes(), branches(GOLD, DEEP)]
    kinds[3] = [row[::-1] for row in kinds[3]]
    tiles, metas = [], []

    def add(name, g, water, sink=True):
        g, over = sunk(g) if sink else g, []
        for y in (0, 8):
            for x in (0, 8):
                t = [''.join(f'{v:x}' for v in row[x:x + 8]) for row in g[y:y + 8]]
                if t not in tiles:
                    tiles.append(t)
                over.append(512 + tiles.index(t) | drawLake.STAND_IN << 12)
        metas.append({'id': FIRST + len(metas), 'name': name, 'copy': water, 'over': over, 'collision': 0, 'elevation': 1})
    for water, where in ((OPEN_SEA, ' in the open sea'), (drawLake.WATER, '')):
        for k, name in enumerate(('pink coral', 'round coral', 'tube coral', 'gold coral')):
            add(name + where, kinds[k], water)
        for k in range(3):
            add(f'coral of gap {k + 1}' + where, kinds[k], water)
        add('broken coral' + where, rubble(0), water)
        add('broken coral, the other way' + where, rubble(1), water)
        if water == OPEN_SEA:           # the lost net's too: its mark, as lakeTiles.json's, and the net
            metas.append({'id': FIRST + len(metas), 'name': 'open sea, net', 'copy': OPEN_SEA, 'collision': 0, 'elevation': 1})
            add('net' + where, drawLake.net(), OPEN_SEA, False)
            while FIRST + len(metas) < SHALLOW:
                metas.append({'id': FIRST + len(metas), 'name': 'free', 'copy': OPEN_SEA, 'collision': 0, 'elevation': 1})
    doc = {'format': 'poke-region-map-added-metatiles/1', 'status': 'drawn by Claude 2026-12-31; the owner has not seen it yet',
           'note': 'The coral reef restoration task: coral in four kinds, the same coral once more for each gap, so that the game knows where it goes, and the broken coral it draws there until the raiders are gone (src/restoration_tasks.c); all of it on the open sea first, with the lost net, then on still water. The fields are lakeTiles.json\'s, and the two share a palette.',
           'folders': {f'data/tilesets/secondary/{k}': drawLake.ANIMATED.get(k, []) for k in FOLDERS}, 'palettes': {f'data/tilesets/secondary/{k}': v for k, v in FOLDERS.items()}, 'colours': drawLake.COLOURS}
    drawLake.write('reefTiles.json', doc, tiles, metas)
