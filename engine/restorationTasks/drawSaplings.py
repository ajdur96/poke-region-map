#!/usr/bin/env python3
"""Draws the tropical forest task's saplings, two kinds, each on General's brown dirt and on its grass: saplingTiles.json beside this file. Every pixel is this project's, in
General's colours.

    python3 engine/restorationTasks/drawSaplings.py
"""
import json
import os

FIRST = 0x397
FOLDERS = {'petalburg': [], 'rustboro': [[128, 160], [448, 452]]}      # tiles an animation writes to
DIRT, GRASS = [0x310C, 0x311C, 0x311C, 0x310C], [0x2002, 0x2003, 0x2003, 0x2002]       # General's 268, and its grass
PALETTE = 2                                     # General's greens: 1 light, 2 mid, 3 dark, 8 darkest, 9 pale
KINDS = [               # a young palm, and a big-leaved one
    ['................',
     '......88..8.....',
     '...8883288188...',
     '..832211318128..',
     '.83211328211238.',
     '.8218831221382.8',
     '.83.8213121838..',
     '..8.8328318 283.'.replace(' ', '8'),
     '....838818..88..',
     '....88.88.......',
     '.......88.......',
     '......8538......',
     '.......838......',
     '......8538......',
     '.....888888.....',
     '................'],
    ['................',
     '.......88.......',
     '......8118......',
     '.....812138.....',
     '.....812138.....',
     '..8888121388888.',
     '.81118213881228.',
     '.812218133122138',
     '.832211331221338',
     '..8333213213388.',
     '...88832132888..',
     '....821331238...',
     '...82133831338..',
     '...8338..8338...',
     '....88....88....',
     '................']]


if __name__ == '__main__':
    tiles, metas, over = [], [], []
    for rows in KINDS:
        assert all(len(r) == 16 for r in rows), [len(r) for r in rows]
        g, own = [r.replace('.', '0') for r in rows], []
        for y in (0, 8):
            for x in (0, 8):
                t = [row[x:x + 8] for row in g[y:y + 8]]
                if t not in tiles:
                    tiles.append(t)
                own.append(512 + tiles.index(t) | PALETTE << 12)
        over.append(own)
    for k in range(4):
        metas.append({'id': FIRST + k, 'name': f'{("young palm", "big-leaved sapling")[k % 2]}, on {("dirt", "grass")[k // 2]}', 'entries': (GRASS if k > 1 else DIRT) + over[k % 2],
                      'attributes': 0x1002 if k > 1 else 0x1000, 'collision': 0, 'elevation': 3})      # on grass, wild Pokemon as in tall grass
    doc = {'format': 'poke-region-map-added-metatiles/1', 'status': 'drawn by Claude 2026-12-31', 'note': 'The tropical forest restoration task: the saplings that come up in a bare clearing, on its dirt and then on grass (src/restoration_tasks.c).',
           'folders': {f'data/tilesets/secondary/{k}': v for k, v in FOLDERS.items()}}
    lines = [f' {json.dumps(k)}: {json.dumps(v)}' for k, v in doc.items()] + [f' "{k}": [\n' + ',\n'.join('  ' + json.dumps(x) for x in v) + '\n ]' for k, v in (('drawnTiles', tiles), ('metatiles', metas))]
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'saplingTiles.json'), 'w', encoding='utf-8', newline='\n') as f:
        f.write('{\n' + ',\n'.join(lines) + '\n}\n')
    print(len(tiles), 'tiles', len(metas), 'metatiles')
