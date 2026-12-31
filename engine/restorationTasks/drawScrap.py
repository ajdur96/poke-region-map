#!/usr/bin/env python3
"""Draws the mine task's metatiles and the heap of scrap the helper shoves about, scrapTiles.json beside this file. The drawings are this project's; the ground under them is
the Cave tileset's own metatile ("copy"), read from the engine when it is built.

    python3 engine/restorationTasks/drawScrap.py
"""
import json
import os
import random

HERE = os.path.dirname(os.path.abspath(__file__))
FIRST, FLOOR, PALETTE = 0x3F5, 795, 12                               # the mine's ground; the machines' colours (engine/caveTiles), the tileset has no palette free
ENCOUNTERS, COVERED = 8, 1 << 12                                     # MB_INDOOR_ENCOUNTER; both layers under the player
COLOURS = [(0, 0, 0), (41, 41, 57), (74, 82, 98), (115, 123, 139), (164, 172, 189), (222, 230, 238), (90, 41, 33), (148, 74, 41), (205, 115, 57), (238, 172, 98),
           (74, 65, 65), (106, 90, 82), (139, 115, 98), (238, 197, 65), (172, 57, 49), (106, 65, 65)]
# the heap has these colours; what is drawn on the ground has the machines' own that come closest: which one each is
MACHINE = (0, 8, 7, 5, 9, 11, 4, 3, 2, 1, 7, 6, 5, 13, 4, 6)


class Sheet:
    def __init__(self, w=16, h=16):
        self.g = [[0]*w for _ in range(h)]

    def put(self, x, y, v):
        if 0 <= y < len(self.g) and 0 <= x < len(self.g[0]):
            self.g[y][x] = v

    def stamp(self, x, y, rows):
        """Rows of hex digits; a dot is left alone."""
        for j, row in enumerate(rows):
            for i, v in enumerate(row):
                if v != '.':
                    self.put(x + i, y + j, int(v, 16))
        return self

    def rows(self):
        return [''.join(f'{v:x}' for v in r) for r in self.g]


GEAR = ('..111..', '.14431.', '1431341', '143.131', '1431321', '.13321.', '..111..')
SPRING = ('11....', '1541..', '.1431.', '..1541', '...131', '....1.')
PIPE = ('.1111111.', '145555431', '133333321', '.1111111.')
NUT = ('.11.', '1541', '1321', '.11.')
SHEET = ('..11111..', '.1899871.', '189887761', '187777661', '.1111111.')
BOLT = ('11...', '1541.', '.1431', '..11.')
PLATE = ('.6666.', '689876', '687766', '.6666.')
CAN = ('.111.', '1ddd1', '1eee1', '1eee1', '.111.')

# the heap the helper shoves: a mound of pipes, plates and a gear, seen as Emerald's boulder is
HEAP = ('................',
        '......111.......',
        '.....14431.11...',
        '..11.1431311541.',
        '.198114313411431',
        '18987114432198.1',
        '1877611111198761',
        '.16611555541776.',
        '1431143333321661',
        '15431111111114d1',
        '1331e1899871ddd1',
        '11e1ee1777761331',
        '14311e1166611431',
        '1333311431333321',
        '.11111111111111.',
        '..ffffffffffff..')


def litter(k):
    s, (a, b, c) = Sheet(), [((NUT, 2, 2), (BOLT, 9, 4), (PLATE, 4, 10)), ((SPRING, 1, 7), (CAN, 9, 2), (NUT, 10, 11)), ((GEAR, 7, 1), (NUT, 1, 4), (BOLT, 3, 11))][k]
    for rows, x, y in (a, b, c):
        s.stamp(x + 1, y + 1, [''.join('f' if v != '.' else '.' for v in r) for r in rows]).stamp(x, y, rows)
    return s


def plate(s=None):
    """The iron floor of the scrap pit: riveted, with a worn edge."""
    s = s or Sheet()
    for y in range(16):
        for x in range(16):
            edge = x in (0, 15) or y in (0, 15)
            s.put(x, y, 0xA if edge else 0xB if (x + y) % 8 or x in (1, 14) else 0xC)
    for x, y in ((2, 2), (12, 2), (2, 12), (12, 12)):
        s.stamp(x, y, ('4a', 'aa'))
    return s


def full(k):
    """The same with scrap piled on it, side by side with itself."""
    s, r = plate(), random.Random(k + 5)
    parts = [GEAR, SHEET, PIPE, SPRING, PLATE, NUT, CAN, SHEET, GEAR, PIPE, BOLT, PLATE]
    r.shuffle(parts)
    for i, rows in enumerate(parts + parts[:4]):
        s.stamp(i % 4*4 - 1 + r.randint(-1, 1), i//4*4 - 1 + r.randint(-1, 1), rows)
    return s


if __name__ == '__main__':
    tiles = [['0'*8]*8]

    def cut(sheet):
        out = []
        for y in (0, 8):
            for x in (0, 8):
                t = [''.join(f'{MACHINE[int(v, 16)]:x}' for v in row[x:x + 8]) for row in sheet.rows()[y:y + 8]]
                if t not in tiles:
                    tiles.append(t)
                out.append(512 + tiles.index(t) | PALETTE << 12)
        return out
    # src/restoration_tasks.c and overworld/solver/scraps.js count on this order
    ground = [f'under the litter of heap {k + 1}' for k in range(3)] + ['where the scrap pit is']
    metas = [{'id': FIRST + i, 'name': name, 'copy': FLOOR, 'collision': 0, 'elevation': 3} for i, name in enumerate(ground)]
    for name, sheet, solid in [*((f'litter {k + 1}', litter(k), 0) for k in range(3)), ('scrap pit', plate(), 1), *((f'scrap pit, full {k + 1}', full(k), 1) for k in range(2))]:
        metas.append({'id': FIRST + len(metas), 'name': name, 'copy': FLOOR, 'over': cut(sheet), 'attributes': ENCOUNTERS | COVERED, 'collision': solid, 'elevation': 0 if solid else 3})
    cave = 'data/tilesets/secondary/cave'
    doc = {'format': 'poke-region-map-added-metatiles/1', 'status': 'drawn by Claude 2026-12-31',
           'note': 'The mine restoration task: litter on the ground, the scrap pit, and "sprites", the heap the helper shoves into it (src/restoration_tasks.c). "copy" is the metatile of the tileset it is a copy of, "over" a top layer of its own in the colours engine/caveTiles brings; "colours" are for the sprite; 8x8 tiles from 512 on count in "drawnTiles" here.',
           'folders': {cave: []}, 'colours': COLOURS, 'sprites': {'SCRAP_HEAP': Sheet().stamp(0, 0, HEAP).rows()},
           'copies': {cave: {f'data/tilesets/secondary/{k}': False for k in ('volcano_cave', 'ice_cave')}}}
    lines = [f' {json.dumps(k)}: {json.dumps(v)}' for k, v in doc.items()] + [f' "{k}": [\n' + ',\n'.join('  ' + json.dumps(x) for x in v) + '\n ]' for k, v in (('drawnTiles', tiles), ('metatiles', metas))]
    with open(os.path.join(HERE, 'scrapTiles.json'), 'w', encoding='utf-8') as f:
        f.write('{\n' + ',\n'.join(lines) + '\n}\n')
    print(len(tiles), 'tiles', len(metas), 'metatiles')
