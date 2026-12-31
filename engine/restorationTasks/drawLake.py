#!/usr/bin/env python3
"""Draws the lake task's metatiles, lakeTiles.json beside this file: brown splotches with soft, uneven rims for the clear water to show round, and the
net. Every pixel is this project's; the water under them is General's own still water, read from the engine when it is built ("copy").

    python3 engine/restorationTasks/drawLake.py
"""
import json
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
FIRST, N = 0x3EE, 16
WATER = 161                                                          # General
STAND_IN = 15                                                        # palette of an entry: each tileset gives them one it has free
FOLDERS = {'petalburg': 7, 'rustboro': 6, 'fortree': 7}
ANIMATED = {'rustboro': [[128, 160], [448, 452]]}                    # tiles an animation writes to
COLOURS = [(0, 0, 0), (124, 111, 100), (108, 96, 87), (145, 133, 121), (121, 143, 158), (117, 167, 205), (238, 230, 213), (172, 158, 139), (222, 90, 74), (156, 57, 49),
           (240, 130, 160), (120, 90, 160), (238, 178, 104), (176, 124, 212), (232, 232, 240), (160, 172, 196)]      # the last six are the reef's (drawReef.py)
SIDES = {'N': (0, -1), 'S': (0, 1), 'W': (-1, 0), 'E': (1, 0)}
# src/restoration_tasks.c counts on this order: the sides a tile of a splotch has clear water on, or the corner only
SHAPES = ['', 'N', 'E', 'S', 'W', 'NW', 'NE', 'SE', 'SW', 'nw', 'ne', 'se', 'sw']


def wobble(t):
    """How far the rim strays at t; the same every tile, so that neighbours meet."""
    return 1.1*math.sin(2*math.pi*(t + 3)/N) + .7*math.sin(4*math.pi*(t + 1)/N)


def depth(shape, x, y):
    """How deep inside the splotch a pixel is."""
    from_ = {'N': y, 'S': N - 1 - y, 'W': x, 'E': N - 1 - x}
    if not shape:
        return 99
    if shape.islower():                                              # clear water over one corner only
        i, j = from_[shape[1].upper()], from_[shape[0].upper()]
        return math.hypot(i, j) - 1.6
    if len(shape) == 1:
        return from_[shape] - 1.6 - wobble(x if shape in 'NS' else y)
    r, i, j = 11, from_[shape[1]], from_[shape[0]]
    if i < r and j < r:
        return r - math.hypot(r - i, r - j) - 1.6
    return min(i - wobble(y), j - wobble(x)) - 1.6


def splotch(shape):
    g = [[0]*N for _ in range(N)]
    for y in range(N):
        for x in range(N):
            d = depth(shape, x, y)
            if d < 0:
                continue
            ripple = (y % 8 == 3 and 2 <= x % 16 <= 6) or (y % 8 == 4 and 7 <= x % 16 <= 9) or (y == 12 and 10 <= x <= 13)
            swirl = (y == 7 and 11 <= x <= 14) or (y == 8 and 9 <= x <= 11) or (y == 14 and 3 <= x <= 5)
            g[y][x] = 5 if d < 1.4 else 4 if d < 3 else 3 if ripple else 2 if swirl else 1
    return g


def net():
    """Meshes with a float where the ropes cross."""
    g = [[0]*N for _ in range(N)]
    for y in range(N):
        for x in range(N):
            if (x + y) % 8 == 0 or (x - y) % 8 == 0:
                g[y][x] = 6 if (x + y) % 8 == 0 else 7
    for x, y in ((7, 7), (8, 7), (7, 8), (8, 8)):
        g[y][x] = 8 if y == 7 else 9
    return g


def write(name, doc, tiles, metas):
    lines = [f' {json.dumps(k)}: {json.dumps(v)}' for k, v in doc.items()] + [f' "{k}": [\n' + ',\n'.join('  ' + json.dumps(x) for x in v) + '\n ]' for k, v in (('drawnTiles', tiles), ('metatiles', metas))]
    with open(os.path.join(HERE, name), 'w', encoding='utf-8') as f:
        f.write('{\n' + ',\n'.join(lines) + '\n}\n')
    print(len(tiles), 'tiles', len(metas), 'metatiles')


if __name__ == '__main__':
    tiles, metas = [], []

    def add(name, g=None):
        over = []
        for y in (0, 8) if g else ():
            for x in (0, 8):
                t = [''.join(f'{v:x}' for v in row[x:x + 8]) for row in g[y:y + 8]]
                if t not in tiles:
                    tiles.append(t)
                over.append(512 + tiles.index(t) | STAND_IN << 12)
        metas.append({'id': FIRST + len(metas), 'name': name, 'copy': WATER, **({'over': over} if g else {}), 'collision': 0, 'elevation': 1})
    for k in range(3):
        add(f'clear water, splotch {k + 1}')
    add('clear water, net')
    for shape in SHAPES:
        add(f'muddy water{", clear " + shape if shape else ""}', splotch(shape))
    add('net', net())
    doc = {'format': 'poke-region-map-added-metatiles/1', 'status': "drawn by Claude 2026-12-31 after the splotches the owner approved on 2026-12-29",
           'note': 'The lake restoration task: marks for where the splotches and the net go, which look like clear water, and the splotches and the net the game draws there (src/restoration_tasks.c). "copy" is the metatile it is a copy of, "over" a top layer of its own; its 8x8 tiles from 512 on count in "drawnTiles" here, and palette 15 stands for the one in "palettes".',
           'folders': {f'data/tilesets/secondary/{k}': ANIMATED.get(k, []) for k in FOLDERS}, 'palettes': {f'data/tilesets/secondary/{k}': v for k, v in FOLDERS.items()}, 'colours': COLOURS}
    write('lakeTiles.json', doc, tiles, metas)
