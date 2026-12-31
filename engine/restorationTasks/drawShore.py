#!/usr/bin/env python3
"""Draws the shoreline task's metatiles and its heaps of washed-up trash, shoreTiles.json beside this file. Every pixel is this project's, on General's own grass
and in General's colours, so any tileset that goes with it can have them.

    python3 engine/restorationTasks/drawShore.py
"""
from drawLake import N, write

FIRST, GRASS, COLOUR = 0x3B9, 1, 1                                  # General's grass, and its palette of white, blue and red
KINDS = 3
# litter in General's colours: 1 white, 2 and 3 pale, 5 grey, 7 dark, 9 and a blue, b orange, d and e red
BOTTLE = ('.....77.', '....7aa7', '...7911a', '..79199a', '.791997.', '7199a7..', '7aaa7...', '.777....')
CAN = ('.77777.', '7122237', '7ddd1e7', '7d1dde7', '7ddddc7', '7223357', '.77777.')
PAPER = ('.7777...', '712217..', '7155127.', '.712217.', '..7777..')
CAP = ('.77.', '7db7', '7de7', '.77.')
RING = ('.33.33.', '3..3..3', '3..3..3', '.33.33.')
LITTER = (((BOTTLE, 1, 6), (CAP, 10, 2), (RING, 8, 11)), ((CAN, 7, 2), (PAPER, 1, 9), (CAP, 12, 11)), ((PAPER, 7, 9), (CAP, 2, 3), (RING, 7, 2)))

# the heaps: outline, wood in three shades, net in two, blue drum in three, white and red scraps, wet weed in two
COLOURS = [(0, 0, 0), (49, 41, 49), (222, 173, 115), (172, 115, 66), (115, 74, 49), (238, 230, 205), (172, 164, 139), (123, 197, 238), (66, 139, 205), (41, 90, 148), (246, 246, 246),
           (222, 82, 66), (148, 41, 49), (98, 148, 74), (57, 98, 57), (139, 139, 148)]
CRATE = ('................',
         '................',
         '....1111........',
         '..11222211......',
         '.1222222221.....',
         '.13322223311....',
         '.1423333241711..',
         '.142244224188811',
         '.143322334178891',
         '.142234224188991',
         '.143311334119911',
         '1d1331133d1d11..',
         '1ded11111dde1a11',
         '.1dded1bb1ddaaa1',
         '..11ed1cb1de1aa1',
         '....1111111.1111')
NET = ('................',
       '................',
       '......1111......',
       '....11565611....',
       '...1656165651...',
       '..156b156165611.',
       '..161bc1561b1651',
       '.1561cc1656b1561',
       '.165617716561651',
       '.156171781651561',
       '1651a178891565d1',
       '1561aa19911656e1',
       '15d61a1111561dd1',
       '1dde156561651ed1',
       '.11ed1616d1dde1.',
       '...111111111111.')
DRUM = ('................',
        '....111111......',
        '..1177777711....',
        '.177888888771...',
        '.188777777891...',
        '.178888888991...',
        '.1aa88b889991...',
        '.1aa8bbb8999111.',
        '.1788bcb89951561',
        '.17888b899915651',
        '.178888899916561',
        '1d1888899911561.',
        '1ded1899911d1651',
        '.1dde1111dded11.',
        '..11ddeddde11...',
        '....1111111.....')

if __name__ == '__main__':
    tiles, metas = [], [{'id': FIRST + k, 'name': f'grass, clean, {k}', 'copy': GRASS, 'collision': 0, 'elevation': 3} for k in range(KINDS)]     # overworld/solver/shores.js, src/restoration_tasks.c
    for k, things in enumerate(LITTER):
        g, over = [['0']*N for _ in range(N)], []
        for art, x0, y0 in things:
            for y, row in enumerate(art):
                for x, v in enumerate(row):
                    if v != '.' and y0 + y < N and x0 + x < N:
                        g[y0 + y][x0 + x] = v
        for y in (0, 8):
            for x in (0, 8):
                t = [''.join(row[x:x + 8]) for row in g[y:y + 8]]
                if t not in tiles:
                    tiles.append(t)
                over.append(512 + tiles.index(t) | COLOUR << 12)
        metas.append({'id': FIRST + KINDS + k, 'name': f'grass, littered, {k}', 'copy': GRASS, 'over': over, 'collision': 0, 'elevation': 3})
    doc = {'format': 'poke-region-map-added-metatiles/1', 'status': 'drawn by Claude 2026-12-31',
           'note': 'The shoreline restoration task: the grass round each heap of washed-up trash, clean, and the same with the litter the game draws there, and "sprites", the heaps (src/restoration_tasks.c), in "colours". "copy" is the metatile of General it is a copy of, "over" a top layer of its own; its 8x8 tiles from 512 on count in "drawnTiles" here.',
           'folders': {'data/tilesets/secondary/petalburg': [], 'data/tilesets/secondary/rustboro': [[128, 160], [448, 452]]}, 'colours': COLOURS,
           'sprites': {k: [row.replace('.', '0') for row in v] for k, v in (('TRASH_CRATE', CRATE), ('TRASH_NET', NET), ('TRASH_DRUM', DRUM))}}
    assert all(len(v) == N and all(len(r) == N for r in v) for v in doc['sprites'].values()), [[len(r) for r in v] for v in doc['sprites'].values()]
    write('shoreTiles.json', doc, tiles, metas)
