#!/usr/bin/env python3
"""Draws the sewer task's metatiles and the junk stuck in the murk, murkTiles.json beside this file. Every pixel is this project's; the ground under the murk is each sewer
tileset's own ("copy"), read from the engine when it is built.

    python3 engine/restorationTasks/drawMurk.py
"""
from drawLake import N, SHAPES, STAND_IN, depth, write

FIRST, ENCOUNTERS, COVERED = 0x3D0, 8, 1 << 12                       # MB_INDOOR_ENCOUNTER; both layers under the player
# overworld/solver/drains.js: the ground of each look, plain and in shadow, in the order of the copies
GROUND = {'sewer': (512, 513, 518, 519), 'brick_sewer': (513, 514, 515, 516)}
PALETTES = {'sewer': 9, 'brick_sewer': 7}
BRICK = [0, 8, 6, 4, 10, 12]           # the brick sewer has no palette free: its own colours in palette 7 for the murk's five colours
# murk: rim, shallow, itself, darker, bubbles; then what the junk is made of
COLOURS = [(0, 0, 0), (164, 164, 90), (123, 131, 65), (90, 106, 57), (74, 82, 49), (197, 205, 123), (41, 41, 49), (74, 74, 82), (115, 115, 123), (180, 180, 189),
           (238, 238, 230), (197, 74, 57), (131, 49, 49), (156, 106, 65), (106, 74, 49), (57, 65, 41)]

TYRE = ('................',
        '................',
        '....66666666....',
        '..667787877766..',
        '.67877777777876.',
        '6777766666677776',
        '678766fff6667786',
        '6777f6ffff6f7776',
        '66777666666f7766',
        '6f667777777766f6',
        '67f6666666666f76',
        '6777ffffffff7776',
        '.67787778777876.',
        '.36667777776663.',
        '3322666666662233',
        '.33322222222333.')
CAN = ('................',
       '................',
       '......6666......',
       '....66999966....',
       '...69aa88aa96...',
       '...6888888886...',
       '...6966666696...',
       '...6b99999986...',
       '...6bbab9b886...',
       '...6bbbbbbcc6...',
       '...6aabbbccc6...',
       '...6aaabbccc6...',
       '...69999888c6...',
       '...3688888863...',
       '..332666666233..',
       '...3332222333...')
BOOT = ('................',
        '....66666.......',
        '...6dddde6......',
        '...6deeee6......',
        '...6dddde6......',
        '...6dddde6......',
        '...6dddee6......',
        '...6dddee6......',
        '...6dddde666....',
        '...6ddddddde66..',
        '...6dddddddddd6.',
        '...6eddddddddee6',
        '...6666eeeeeee66',
        '...3777666666673',
        '..3326666666633.',
        '...3322222233...')


# thick water: slow swirls (l light, d dark) and bubbles with a gleam, on a tile that repeats
SWIRL = ('................',
         '..lll...........',
         '.l...ll....ddd..',
         '.......llll...d.',
         '..dd............',
         'dd..ddd.....bbb.',
         '...........bg..b',
         'l..........b...b',
         '.ll....d....bbb.',
         '...lll..dd......',
         '......l...dddd..',
         '.bb.............',
         'bg.b......lll...',
         'b..b..dd.l...ll.',
         '.bb..d..d......l',
         '................')


def murk(shape):
    g = [[0]*N for _ in range(N)]
    for y in range(N):
        for x in range(N):
            d = depth(shape, x, y)
            if d >= 0:
                g[y][x] = 1 if d < 1.2 else 2 if d < 2.6 else {'.': 3, 'l': 2, 'd': 4, 'b': 1, 'g': 5}[SWIRL[y][x]]
    return g


if __name__ == '__main__':
    tiles, metas = [], []
    # src/restoration_tasks.c and overworld/solver/drains.js count on this order
    for i, name in enumerate(('', ', other', ', shadow', ', other, shadow')):
        metas.append({'id': FIRST + i, 'name': f'dry ground{name}', 'copy': {k: v[i] for k, v in GROUND.items()}, 'collision': 0, 'elevation': 3})
    for shape in SHAPES:
        g, over = murk(shape), []
        for y in (0, 8):
            for x in (0, 8):
                t = [''.join(f'{v:x}' for v in row[x:x + 8]) for row in g[y:y + 8]]
                if t not in tiles:
                    tiles.append(t)
                over.append(512 + tiles.index(t) | STAND_IN << 12)
        metas.append({'id': FIRST + len(metas), 'name': f'murk{", dry " + shape if shape else ""}', 'copy': {k: v[0] for k, v in GROUND.items()}, 'over': over, 'attributes': ENCOUNTERS | COVERED, 'collision': 1, 'elevation': 3})
    folder = 'data/tilesets/secondary/'
    doc = {'format': 'poke-region-map-added-metatiles/1', 'status': 'drawn by Claude 2026-12-31',
           'note': 'The sewer restoration task: the dry ground of a clogged corridor, the murk the game draws over it, and "sprites", the junk stuck in it (src/restoration_tasks.c). "copy" is the metatile it is a copy of, by tileset, "over" a top layer of its own; its 8x8 tiles from 512 on count in "drawnTiles" here, and palette 15 stands for the one in "palettes" ("recolour": the colours of that one instead of the first of "colours").',
           'folders': {folder + k: [] for k in GROUND}, 'palettes': {folder + k: v for k, v in PALETTES.items()}, 'recolour': {folder + 'brick_sewer': BRICK}, 'colours': COLOURS, 'sprites': {'JUNK_TYRE': TYRE, 'JUNK_CAN': CAN, 'JUNK_BOOT': BOOT}}
    doc['sprites'] = {k: [row.replace('.', '0') for row in v] for k, v in doc['sprites'].items()}
    assert all(len(r) == N for v in doc['sprites'].values() for r in v)
    write('murkTiles.json', doc, tiles, metas)
