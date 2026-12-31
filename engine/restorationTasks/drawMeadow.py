#!/usr/bin/env python3
"""Draws the grassland task's metatiles, meadowTiles.json beside this file. Every pixel is this project's, but for the meadow itself, which is General's
own grass, flowers and tall grass under new numbers. All colours are General's, so any tileset that goes with it can have them.

    python3 engine/restorationTasks/drawMeadow.py ENGINE
"""
import json, os, random, struct, sys
HERE = os.path.dirname(os.path.abspath(__file__))
FIRST, N = 0x3E1, 16
GRASS, FLOWERS, TALL = 1, 4, 13                                      # General
FOLDERS = ['petalburg', 'rustboro', 'fortree', 'fallarbor', 'kantolandmarks']
ANIMATED = {'rustboro': [[128, 160], [448, 452]]}                    # tiles an animation writes to


def blade(g, x0, y0, x1, y1):
    """A stalk two pixels wide from its foot to its tip, bent over at the top: lit on the left, dark behind on the right."""
    high = y0 - y1
    for i in range(high + 1):
        x, y = round(x0 + (x1 - x0)*(i/high)**1.8), y0 - i
        for k, c in ((2, '7' if i < high*.55 else None), (0, 'b' if i > high*.45 else 'c'), (1, 'c' if i > high*.6 else 'd')):
            if c and 0 <= y < N and (k != 1 or i < high): g[y][(x + k) % N] = c


def growth(seed, inner=False):
    """A tuft of dry grass as high as the player, thick enough to hide what is behind it; more of it right above an inner one."""
    r = random.Random(seed); g = [[None]*N for _ in range(N)]
    for x in range(N):
        for y in range(0 if inner else 4 + (x*7 + seed) % 3, N): g[y][x] = 'e' if (x*3 + y*5 + seed) % 7 else '7'
    for foot, tips in ((9, (-2, 4, 9, 13)), (15, (-3, 1, 7, 12, 17))):
        for k, tip in enumerate(tips): blade(g, (tip + 3)*N//(N + 6) + (1 if foot > 9 else 3), foot, tip + r.randrange(-1, 2), foot - r.randrange(8, 11) + (foot == 9))
    return g


def ash(seed):
    """Burnt ground, with the green showing through here and there."""
    r = random.Random(seed); g = [['d' if r.random() < .13 else 'e' for _ in range(N)] for _ in range(N)]
    for x, y in ((r.randrange(2, 13), r.randrange(4, 14)) for _ in range(4)):
        for i, j, c in ((0, 0, '8'), (1, 0, '8'), (0, -1, '8'), (1, -2, '8'), (-1, -1, '4')): g[y + j][x + i] = c
    for x, y in ((0, 0), (9, 1), (14, 9), (4, 14)):
        for i, j in ((0, 0), (1, 0), (0, 1), (1, 1), (2, 1))[:3 + (x + seed) % 3]: g[(y + j) % N][(x + i) % N] = None
    return g


def fire(seed, inner=False):
    """Flames where the dry grass was."""
    g = [['e' if inner and y < 5 else '8' if y > 6 or (x + y) % 4 == 0 and y > 3 else None for x in range(N)] for y in range(N)]
    for x0, foot, high in ((13, 9, 9), (5, 9, 8), (2, 15, 10), (9, 15, 13), (15, 15, 9)):
        for i in range(high):
            wide = 3.4*(1 - i/high)**.65*(.75 if i == 0 else 1); mid = x0 + (seed % 2*2 - 1)*(0, .4, .9, .9, .4, 0, -.5, -.5)[i % 8]
            for x in range(x0 - 5, x0 + 6):
                d = abs(x - mid)
                if d <= wide: g[foot - i][x % N] = 'e' if d > wide - 1 else 'd' if d > wide - 1.9 else 'c' if i > high*.45 else 'b'
    return g


ART = [(f'{name}{", inner" if inner else ""}{", other" if other else ""}', draw(*more), palette) for name, draw, seeds, palette in (('dry growth', growth, (3, 8), 5), ('fire', fire, (1, 2), 1))
       for inner in (0, 1) for other, more in enumerate((k, inner) for k in seeds)] + [('ash', ash(1), 3), ('ash, other', ash(2), 3)]
if __name__ == '__main__':
    general = os.path.join(sys.argv[1], 'data', 'tilesets', 'primary', 'general')
    entries = struct.unpack('<%dH' % (os.path.getsize(general + '/metatiles.bin')//2), open(general + '/metatiles.bin', 'rb').read())
    attributes = struct.unpack('<%dH' % (os.path.getsize(general + '/metatile_attributes.bin')//2), open(general + '/metatile_attributes.bin', 'rb').read())
    tiles, metas = [], []
    add = lambda name, e, a, solid: metas.append({'id': FIRST + len(metas), 'name': name, 'entries': list(e), 'attributes': a, 'collision': solid, 'elevation': 0 if solid else 3})
    # src/restoration_tasks.c counts on this order
    for name, m in (('meadow', GRASS), ('meadow, flowers', FLOWERS), ('meadow, tall grass', TALL)): add(name, entries[m*8:m*8 + 8], attributes[m], 0)
    for name, g, pal in ART:
        over = []
        for y in (0, 8):
            for x in (0, 8):
                t = [''.join(c or '0' for c in row[x:x + 8]) for row in g[y:y + 8]]
                if t not in tiles: tiles.append(t)
                over.append(512 + tiles.index(t) | pal << 12)
        add(name, list(entries[GRASS*8:GRASS*8 + 4]) + over, 4096, 0 if name.startswith('ash') else 1)
    doc = {'format': 'poke-region-map-added-metatiles/1', 'status': 'drawn by Claude 2026-12-30',
           'note': "The grassland restoration task: a meadow, and the dry growth, ash and fire the game draws over it (src/restoration_tasks.c). An entry's 8x8 tile from 512 on counts in \"tiles\" here; each tileset gives them numbers it has free.",
           'folders': {f'data/tilesets/secondary/{k}': ANIMATED.get(k, []) for k in FOLDERS}}
    lines = [f' {json.dumps(k)}: {json.dumps(v)}' for k, v in doc.items()] + [f' "{k}": [\n' + ',\n'.join('  ' + json.dumps(x) for x in v) + '\n ]' for k, v in (('drawnTiles', tiles), ('metatiles', metas))]
    with open(os.path.join(HERE, 'meadowTiles.json'), 'w') as f: f.write('{\n' + ',\n'.join(lines) + '\n}\n')
    print(len(tiles), 'tiles', len(metas), 'metatiles')
