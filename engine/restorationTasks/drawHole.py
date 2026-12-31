#!/usr/bin/env python3
"""Draws the hole in the mud that a marsh muncher sits in, for the tidal marsh task: holeTiles.json beside this file, an object in its own colours. Every pixel is this project's.

    python3 engine/restorationTasks/drawHole.py
"""
import json
import os

COLOURS = [(0, 0, 0), (36, 24, 32), (62, 42, 48), (96, 66, 62), (138, 98, 88), (176, 134, 116), (206, 168, 146)]


def hole():
    """A round hole with a rim of thrown-up mud, lit from above, and a few crumbs of it round about."""
    g = [[0]*16 for _ in range(16)]
    for y in range(16):
        for x in range(16):
            u, v = (x - 7.5)/7.2, (y - 8.5)/5.6
            d = u*u + v*v
            if d <= 1:
                g[y][x] = 5 if v < -.35 else 4 if v < .45 else 3
                if d > .8:
                    g[y][x] = 6 if v < -.4 else 4 if v < .3 else 2
                if (u/.68)**2 + ((v - .02)/.6)**2 <= 1:
                    g[y][x] = 1 if v < .28 else 2
    for x, y, c in ((1, 4, 5), (14, 13, 3), (13, 4, 4), (2, 13, 4), (4, 6, 6), (11, 5, 6), (12, 11, 5), (4, 12, 5)):
        g[y][x] = c
    return [''.join(f'{v:x}' for v in row) for row in g]


if __name__ == '__main__':
    doc = {'format': 'poke-region-map-added-metatiles/1', 'status': 'drawn by Claude 2026-12-31', 'note': 'The tidal marsh restoration task: the hole of a marsh muncher, an object in "colours" (src/restoration_tasks.c). The mud is General\'s.',
           'colours': COLOURS, 'sprites': {'MARSH_HOLE': hole()}}
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'holeTiles.json'), 'w', encoding='utf-8', newline='\n') as f:
        f.write('{\n' + ',\n'.join(f' {json.dumps(k)}: {json.dumps(v)}' for k, v in doc.items()) + '\n}\n')
