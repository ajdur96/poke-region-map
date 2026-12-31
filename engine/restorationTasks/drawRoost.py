#!/usr/bin/env python3
"""Draws the cave task's metatiles, roostTiles.json beside this file. The daylight on the cave floor is this project's; the open way in and the
fallen rocks are the Cave tileset's own metatiles under new numbers ("copy"), read from the engine when it is built.

    python3 engine/restorationTasks/drawRoost.py
"""
import json
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
FIRST, N = 0x3EE, 32
FLOOR, FRONT, BEHIND = 513, 0x22D, 0x229                             # Cave: its ground, rocks piled up in the light, the same in the dark
ENCOUNTERS, COVERED = 8, 1 << 12                                     # MB_INDOOR_ENCOUNTER; both layers under the player
SETS = 'data/tilesets/secondary/'
COPIES = {'volcano_cave': True, 'ice_cave': False}                   # Cave in other colours, with its 8x8 tiles; an ice cave has no roost


def light():
    """A round patch of daylight, 32x32: bright in the middle, broken up at the rim, with the grain of the floor in it."""
    g = [['0']*N for _ in range(N)]
    for y in range(N):
        for x in range(N):
            d = math.hypot((x - 15.5)/15.5, (y - 15.5)/13.5)
            grain = (x + y) % 8 == 0 and (x//4 + y//3) % 3 != 0
            if d < .34:
                g[y][x] = '2' if grain else '1'
            elif d < .56:
                g[y][x] = '1' if (x + y) % 2 else '2'
            elif d < .84:
                g[y][x] = '3' if grain else '2'
            elif d <= 1:
                g[y][x] = '2' if (x + y) % 2 else '0'
    return [''.join(r) for r in g]


if __name__ == '__main__':
    tiles, picture = [], light()
    # src/restoration_tasks.c and overworld/solver/roosts.js count on this order
    metas = [{'id': FIRST + i, 'name': name, 'copy': copy, 'collision': solid, 'elevation': 0 if solid else 3}
             for i, (name, copy, solid) in enumerate((('roost, way in', FLOOR, 0), ('fallen rocks', FRONT, 1), ('fallen rocks, more in front', BEHIND, 1)))]
    for i, name in enumerate(('north west', 'north east', 'south west', 'south east')):
        over = []
        for y in (0, 8):
            for x in (0, 8):
                t = [row[i % 2*16 + x:i % 2*16 + x + 8] for row in picture[i//2*16 + y:i//2*16 + y + 8]]
                if t not in tiles:
                    tiles.append(t)
                over.append(512 + tiles.index(t) | 6 << 12)
        metas.append({'id': FIRST + len(metas), 'name': f'daylight, {name}', 'copy': FLOOR, 'over': over, 'attributes': ENCOUNTERS | COVERED, 'collision': 0, 'elevation': 3})
    doc = {'format': 'poke-region-map-added-metatiles/1', 'status': 'drawn by Claude 2026-12-31',
           'note': 'The cave restoration task: the way into the roost, the rocks that shut it and the daylight in it (src/restoration_tasks.c). "copy" is the metatile of the tileset it is a copy of, "over" a top layer of its own; its 8x8 tiles from 512 on count in "drawnTiles" here.',
           'folders': {SETS + 'cave': []}, 'copies': {SETS + 'cave': {SETS + k: v for k, v in COPIES.items()}}}
    lines = [f' {json.dumps(k)}: {json.dumps(v)}' for k, v in doc.items()] + [f' "{k}": [\n' + ',\n'.join('  ' + json.dumps(x) for x in v) + '\n ]' for k, v in (('drawnTiles', tiles), ('metatiles', metas))]
    with open(os.path.join(HERE, 'roostTiles.json'), 'w', encoding='utf-8') as f:
        f.write('{\n' + ',\n'.join(lines) + '\n}\n')
    print(len(tiles), 'tiles', len(metas), 'metatiles')
