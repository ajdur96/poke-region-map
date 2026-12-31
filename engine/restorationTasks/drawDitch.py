#!/usr/bin/env python3
"""Draws the marsh task's drainage ditch, three metatiles in a row, and the log that goes into it, ditchTiles.json beside this file. Every pixel is this project's; the
ditch is cut into General's brown dirt, in General's colours, the log is an object with its own.

    python3 engine/restorationTasks/drawDitch.py
"""
import json
import os

FIRST = 0x39B
FOLDERS = {'petalburg': [], 'rustboro': [[128, 160], [448, 452]]}      # tiles an animation writes to
DIRT = [0x310C, 0x311C, 0x311C, 0x310C]         # General's 268
PALETTE = 3                                     # General's rock and dirt: b light, c the dirt itself, d dark, e darker, 8 nearly black
LOG = [(0, 0, 0), (49, 32, 24), (90, 57, 32), (131, 90, 49), (172, 123, 74), (205, 164, 106), (238, 213, 164), (189, 139, 82), (98, 148, 65)]


def ditch(end):
    """16 by 16, over the dirt; end: the left one."""
    g = [['0']*16 for _ in range(16)]
    column = {2: 'd', 3: 'e', 4: '8', 5: '8', 6: '8', 7: 'e', 8: 'e', 9: 'e', 10: 'd', 11: 'd', 12: 'b'}
    for x in range(16):
        for y, c in column.items():
            g[y][x] = c
        if x % 8 in (2, 3):         # clods and cracks in its bed
            g[9][x] = 'd'
        if x % 8 == 6:
            g[8][x], g[10][x] = '8', 'e'
        if x % 8 in (0, 5):
            g[12][x] = '0'
    if end:
        for y in range(16):
            cut = {2: 7, 3: 5, 4: 4, 5: 3, 6: 3, 7: 3, 8: 3, 9: 3, 10: 4, 11: 5, 12: 7}.get(y, 16)
            for x in range(cut):
                g[y][x] = '0'
            if cut < 16:
                g[y][cut] = 'd' if y < 10 else g[y][cut]
    return [''.join(row) for row in g]


def log():
    """Lying across, its cut end to the right."""
    g = [[0]*16 for _ in range(16)]
    bark = {4: 1, 5: 4, 6: 5, 7: 4, 8: 4, 9: 3, 10: 3, 11: 3, 12: 2, 13: 1}
    for y, c in bark.items():
        for x in range(1 if y in (4, 13) else 0, 13):
            g[y][x] = c
        g[y][0] = 0 if y in (4, 13) else 1
    for x, y in ((3, 7), (4, 7), (8, 6), (9, 6), (6, 9), (7, 9), (2, 10), (9, 11), (10, 11), (4, 12), (5, 8)):
        g[y][x] = max(g[y][x] - 1, 1)
    for x, y in ((3, 5), (4, 5), (5, 5), (4, 6)):          # a bit of moss
        g[y][x] = 8
    ring = ['.111.', '16661', '16761', '16661', '17671', '16771', '16661', '16661', '16661', '.111.']
    for j, row in enumerate(ring):
        for i, v in enumerate(row):
            if v != '.':
                g[4 + j][11 + i] = int(v)
    return [''.join(f'{v:x}' for v in row) for row in g]


if __name__ == '__main__':
    tiles, metas = [], []
    parts = {}
    for name in ('end', 'middle'):
        g = ditch(name == 'end')
        parts[name] = []
        for y in (0, 8):
            for x in (0, 8):
                t = [row[x:x + 8] for row in g[y:y + 8]]
                if t not in tiles:
                    tiles.append(t)
                parts[name].append(512 + tiles.index(t) | PALETTE << 12)
    flip = [parts['end'][k] | 0x400 for k in (1, 0, 3, 2)]
    for k, (name, over) in enumerate((('ditch, left end', parts['end']), ('ditch, middle', parts['middle']), ('ditch, right end', flip))):
        metas.append({'id': FIRST + k, 'name': name, 'entries': DIRT + over, 'attributes': 0, 'collision': 1, 'elevation': 3})
    doc = {'format': 'poke-region-map-added-metatiles/1', 'status': 'drawn by Claude 2026-12-31', 'note': 'The marsh restoration task: the drainage ditch in the dried-out dirt (General\'s 268), and "sprites", the log that is rolled into it, in "colours" (src/restoration_tasks.c).',
           'folders': {f'data/tilesets/secondary/{k}': v for k, v in FOLDERS.items()}, 'colours': LOG, 'sprites': {'MARSH_LOG': log()}}
    lines = [f' {json.dumps(k)}: {json.dumps(v)}' for k, v in doc.items()] + [f' "{k}": [\n' + ',\n'.join('  ' + json.dumps(x) for x in v) + '\n ]' for k, v in (('drawnTiles', tiles), ('metatiles', metas))]
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ditchTiles.json'), 'w', encoding='utf-8', newline='\n') as f:
        f.write('{\n' + ',\n'.join(lines) + '\n}\n')
    print(len(tiles), 'tiles', len(metas), 'metatiles')
