#!/usr/bin/env python3
"""Draws the shrubland task's two metatiles of flowering heath and the mound over buried seeds, heathTiles.json beside this file. Every pixel is this project's; the
heath stands on General's grass, in General's colours, the mound is an object with its own.

    python3 engine/restorationTasks/drawHeath.py
"""
import json
import os

FIRST, N, GRASS = 0x39E, 16, 1
FOLDERS = {'petalburg': [], 'rustboro': [[128, 160], [448, 452]]}      # tiles an animation writes to
PALETTE = 2                                     # General's greens and flowers: 1 light, 2 mid, 3 dark, 8 darkest, 9 pale, a pink, b red
MOUND = [(0, 0, 0), (74, 49, 33), (115, 82, 49), (156, 115, 74), (197, 156, 107), (230, 197, 148), (90, 139, 57), (139, 197, 90)]


def bush(g, x0, y0, wide, high, blooms):
    """A low round shrub from its foot at (x0, y0), lit from the upper left, in bloom at some places."""
    for y in range(high):
        for x in range(-wide, wide + 1):
            d = (x/(wide + .4))**2 + ((y - high*.42)/(high*.62))**2
            if d > 1:
                continue
            light = -x/wide + (y - high*.4)/high*1.6
            c = '8' if d > .72 and light < .2 else '1' if light > .75 else '2' if light > -.1 else '3'
            if c == '2' and (x*5 + y*3) % 7 == 0:
                c = '3'
            g[y0 - y][x0 + x] = c
    for x, y in blooms:
        g[y][x], g[y][x + 1], g[y + 1][x] = '9', 'a', 'a'
        g[y + 1][x + 1] = 'b'


def heath(other):
    g = [['0']*N for _ in range(N)]
    if other:
        bush(g, 11, 8, 4, 7, ((9, 3), (12, 5)))
        bush(g, 5, 15, 5, 9, ((2, 9), (6, 8), (4, 12)))
    else:
        bush(g, 4, 8, 4, 7, ((2, 3), (5, 5)))
        bush(g, 10, 15, 5, 9, ((7, 9), (11, 8), (12, 12), (8, 12)))
    return [''.join(row) for row in g]


def mound():
    """Loose soil with the tip of a sprout."""
    g = [[0]*N for _ in range(N)]
    for y in range(8, 15):
        half = (3, 5, 6, 7, 7, 7, 6)[y - 8]
        for x in range(8 - half, 8 + half):
            edge = x in (8 - half, 7 + half) or y in (8, 14)
            g[y][x] = 1 if edge else 5 if y == 9 and x < 8 else 4 if x + y < 17 else 3 if x + y < 21 else 2
    for x, y, c in ((4, 12, 2), (6, 11, 5), (9, 12, 2), (11, 11, 4), (7, 13, 2), (12, 12, 1), (3, 11, 5)):
        g[y][x] = c
    for x, y, c in ((8, 8, 6), (8, 7, 6), (8, 6, 7), (7, 5, 7), (6, 4, 7), (6, 5, 6), (9, 5, 7), (10, 4, 7), (10, 5, 6)):
        g[y][x] = c
    return [''.join(f'{v:x}' for v in row) for row in g]


if __name__ == '__main__':
    tiles, metas = [], []
    for k, name in enumerate(('flowering heath', 'flowering heath, other')):
        g, over = heath(k), []
        for y in (0, 8):
            for x in (0, 8):
                t = [row[x:x + 8] for row in g[y:y + 8]]
                if t not in tiles:
                    tiles.append(t)
                over.append(512 + tiles.index(t) | PALETTE << 12)
        metas.append({'id': FIRST + k, 'name': name, 'entries': [0x2002, 0x2003, 0x2003, 0x2002] + over, 'attributes': 0x1002, 'collision': 0, 'elevation': 3})      # wild Pokemon as in tall grass
    doc = {'format': 'poke-region-map-added-metatiles/1', 'status': 'drawn by Claude 2026-12-31', 'note': 'The shrubland restoration task: the heath a patch of bare soil becomes, on General\'s grass, and "sprites", the mound over buried seeds, in "colours" (src/restoration_tasks.c). The soil is the parking lot\'s.',
           'folders': {f'data/tilesets/secondary/{k}': v for k, v in FOLDERS.items()}, 'colours': MOUND, 'sprites': {'SEED_MOUND': mound()}}
    lines = [f' {json.dumps(k)}: {json.dumps(v)}' for k, v in doc.items()] + [f' "{k}": [\n' + ',\n'.join('  ' + json.dumps(x) for x in v) + '\n ]' for k, v in (('drawnTiles', tiles), ('metatiles', metas))]
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'heathTiles.json'), 'w', encoding='utf-8', newline='\n') as f:
        f.write('{\n' + ',\n'.join(lines) + '\n}\n')
    print(len(tiles), 'tiles', len(metas), 'metatiles')
