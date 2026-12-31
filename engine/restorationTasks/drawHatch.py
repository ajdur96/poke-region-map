#!/usr/bin/env python3
"""Draws the rusty steel hatch of the sunken hold for the shipwreck task: hatchTiles.json beside this file, an object in its own colours. Every pixel is this project's.

    python3 engine/restorationTasks/drawHatch.py
"""
import json
import math
import os

COLOURS = [(0, 0, 0), (32, 36, 44), (74, 84, 92), (112, 124, 128), (152, 164, 164), (196, 206, 200), (138, 74, 40), (180, 106, 56), (92, 48, 30), (232, 196, 72), (184, 140, 40)]
RUST = ((3, 4, 7), (4, 4, 6), (3, 5, 6), (12, 11, 7), (11, 12, 6), (12, 12, 8), (4, 12, 6), (3, 11, 8), (11, 3, 6))


def hatch():
    """A round lid with bolts on a steel plate, and a yellow wheel on it."""
    g = [[1 if x in (0, 15) or y in (0, 15) else 2 if x in (1, 14) or y in (1, 14) else 3 for x in range(16)] for y in range(16)]
    for y in range(16):
        for x in range(16):
            u, v = x - 7.5, y - 7.5
            r = math.hypot(u, v)
            if r < 6.6:
                g[y][x] = 1 if r > 5.8 else (5 if u + v < -4 else 2 if u + v > 5 else 4)
            if 2.6 < r < 3.7:
                g[y][x] = 9 if u + v < 1 else 10
            elif r <= 2.6 and (abs(u) < 1 or abs(v) < 1):
                g[y][x] = 10 if abs(u) > 1 or abs(v) > 1 else 9
    for x, y in ((2, 2), (13, 2), (2, 13), (13, 13)):
        g[y][x] = 5
    for x, y, c in RUST:
        g[y][x] = c
    return [''.join(f'{v:x}' for v in row) for row in g]


if __name__ == '__main__':
    doc = {'format': 'poke-region-map-added-metatiles/1', 'status': 'drawn by Claude 2026-12-31', 'note': 'The shipwreck restoration task: a hatch in a bulkhead, an object in "colours" (src/restoration_tasks.c)',
           'colours': COLOURS, 'sprites': {'HATCH': hatch()}}
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hatchTiles.json'), 'w', encoding='utf-8', newline='\n') as f:
        f.write('{\n' + ',\n'.join(f' {json.dumps(k)}: {json.dumps(v)}' for k, v in doc.items()) + '\n}\n')
