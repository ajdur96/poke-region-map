#!/usr/bin/env python3
"""Draws the nest on the rock for the snow task, empty and with eggs in it: nestTiles.json beside this file, two objects in their own colours. Every pixel is this project's.

    python3 engine/restorationTasks/drawNest.py
"""
import json
import os

COLOURS = [(0, 0, 0), (49, 32, 24), (90, 60, 36), (131, 92, 52), (172, 131, 78), (206, 172, 112), (246, 246, 238), (206, 214, 222), (156, 172, 190)]
TWIGS = ((1, 10, 5), (2, 13, 4), (14, 9, 5), (13, 13, 3), (4, 14, 4), (11, 14, 5), (0, 11, 3), (15, 11, 3))


def nest(eggs):
    """A bowl of twigs seen from a little above."""
    g = [[0]*16 for _ in range(16)]
    for y in range(16):
        for x in range(16):
            u, v = (x - 7.5)/7.3, (y - 10)/4.9
            if u*u + v*v <= 1:
                g[y][x] = (4, 3, 5, 3)[(x + 2*y) % 4] if v < .2 else (3, 2, 4, 2)[(x*2 + y) % 4]
                if u*u + v*v > .84 and v > 0:
                    g[y][x] = 1
            u, v = (x - 7.5)/5.2, (y - 8.6)/2.7
            if u*u + v*v <= 1:
                g[y][x] = 1 if v < 0 else 2
    for x, y, c in TWIGS:
        g[y][x] = c
    for cx, cy in ((3.9, 7), (7.5, 7.6), (11.1, 7)) if eggs else ():
        for y in range(16):
            for x in range(16):
                u, v = (x - cx)/1.9, (y - cy)/3.1
                if u*u + v*v <= 1 and y < 11:
                    g[y][x] = 6 if u < .3 and v < .3 else 7 if u + v < 1 else 8
    return [''.join(f'{v:x}' for v in row) for row in g]


if __name__ == '__main__':
    doc = {'format': 'poke-region-map-added-metatiles/1', 'status': 'drawn by Claude 2026-12-31', 'note': 'The snow restoration task: a nest, empty and with eggs, objects in "colours" (src/restoration_tasks.c). The rock they are on is General\'s.',
           'colours': COLOURS, 'sprites': {'NEST_EMPTY': nest(False), 'NEST_EGGS': nest(True)}}
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'nestTiles.json'), 'w', encoding='utf-8', newline='\n') as f:
        f.write('{\n' + ',\n'.join(f' {json.dumps(k)}: {json.dumps(v)}' for k, v in doc.items()) + '\n}\n')
