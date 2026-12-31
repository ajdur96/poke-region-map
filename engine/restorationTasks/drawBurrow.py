#!/usr/bin/env python3
"""Draws the shallow scrape in the sand and the burrow the helper makes of it, for the desert task: burrowTiles.json beside this file, two objects in their own colours. Every
pixel is this project's.

    python3 engine/restorationTasks/drawBurrow.py
"""
import json
import os

COLOURS = [(0, 0, 0), (41, 24, 24), (82, 49, 32), (131, 82, 49), (172, 123, 66), (205, 156, 82), (222, 189, 115), (246, 222, 156)]


def scrape():
    """A shallow dent with claw marks in it."""
    g = [[0]*16 for _ in range(16)]
    for y in range(16):
        for x in range(16):
            u, v = (x - 7.5)/6.6, (y - 8.5)/4.4
            d = u*u + v*v
            if d <= 1:
                g[y][x] = 5 if d < .62 else 4 if v < 0 else 7
    for x in (5, 8, 11):
        for y, i in ((7, 0), (8, 0), (9, -1), (10, -1)):
            g[y][x + i] = 3 if y < 10 else 4
    return [''.join(f'{v:x}' for v in row) for row in g]


def burrow():
    """A way down under a mound of thrown-up sand, open to the front."""
    g = [[0]*16 for _ in range(16)]
    for y in range(16):
        for x in range(16):
            u, v = (x - 7.5)/7.8, (y - 9)/7.4
            if u*u + v*v <= 1 and y < 14:
                g[y][x] = 7 if v < -.62 else 6 if v < -.2 and u < .45 else 5 if v < .3 else 4
                if u*u + v*v > .84:
                    g[y][x] = 5 if v < -.3 else 3
            u, v = (x - 7.5)/4.4, (y - 11)/4.6
            if u*u + v*v <= 1 and y < 14:
                g[y][x] = 3 if u*u + v*v > .72 else 1 if y > 8 else 2
    for x, y, c in ((2, 14, 5), (4, 14, 4), (6, 14, 5), (9, 14, 5), (11, 14, 4), (13, 14, 5), (5, 15, 5), (10, 15, 5), (4, 5, 7), (11, 6, 5)):      # what was dug out
        g[y][x] = c
    return [''.join(f'{v:x}' for v in row) for row in g]


if __name__ == '__main__':
    doc = {'format': 'poke-region-map-added-metatiles/1', 'status': 'drawn by Claude 2026-12-31', 'note': 'The desert restoration task: a scrape in the sand and the burrow it becomes, objects in "colours" (src/restoration_tasks.c). The sand is General\'s.',
           'colours': COLOURS, 'sprites': {'SAND_SCRAPE': scrape(), 'SAND_BURROW': burrow()}}
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'burrowTiles.json'), 'w', encoding='utf-8', newline='\n') as f:
        f.write('{\n' + ',\n'.join(f' {json.dumps(k)}: {json.dumps(v)}' for k, v in doc.items()) + '\n}\n')
