#!/usr/bin/env python3
"""Draws the lost trap of the deep sea task, trapTiles.json beside this file: a rusted crab pot of 32x32, open between its bars so who is in it shows. Every pixel is this project's.

    python3 engine/restorationTasks/drawTrap.py
"""
import json
import os

# nothing, outline, rust dark to light, iron dark to light, weed on it
COLOURS = [(0, 0, 0), (41, 33, 41), (99, 49, 33), (156, 82, 41), (206, 123, 66), (90, 90, 107), (139, 139, 156), (197, 197, 205), (41, 99, 74), (82, 148, 90)]
SIZE, LEFT, RIGHT, TOP, FRONT, BOTTOM = 32, 3, 28, 7, 13, 30        # the lid's back edge, the front's upper edge, the ground


def draw():
    p = [[0]*SIZE for _ in range(SIZE)]

    def put(x, y, c):
        if 0 <= x < SIZE and 0 <= y < SIZE:
            p[y][x] = c
    lean = lambda y: (FRONT - y)//2        # noqa: E731   the lid narrows to the back
    for y in range(TOP, FRONT + 1):                 # the lid's bars, from back to front
        for x in range(LEFT + lean(y), RIGHT + 1 - lean(y)):
            if (x - LEFT) % 5 == 2 or y == (TOP + FRONT)//2:
                put(x, y, 6 if (x - LEFT) % 5 == 2 else 5)
    for y in range(FRONT, BOTTOM):                  # the front's: a wide mesh
        for x in range(LEFT, RIGHT + 1):
            if (x - LEFT) % 6 == 0 or (x - LEFT) % 6 == 5 and x > LEFT + 20:
                put(x, y, 6 if y < BOTTOM - 6 else 5)
    for x in range(LEFT, RIGHT + 1):
        put(x, (FRONT + BOTTOM)//2, 5)

    def beam(x0, y0, x1, y1):                       # the frame: two thick, lit from above, dark round it
        for x in range(x0, x1 + 1):
            for y in range(y0, y1 + 1):
                rust = (x*7 + y*5) % 11
                put(x, y, 1 if y == y1 and y1 > y0 + 1 else 4 if rust < 3 else 3 if rust < 8 else 2)
    for y in range(TOP, FRONT + 1):
        for side in (LEFT + lean(y), RIGHT - lean(y)):
            put(side, y, 3)
            put(side + (-1 if side < SIZE//2 else 1), y, 1)
    beam(LEFT + lean(TOP), TOP, RIGHT - lean(TOP), TOP + 1)
    for x in range(LEFT + lean(TOP), RIGHT + 1 - lean(TOP)):
        put(x, TOP - 1, 1)
    beam(LEFT, FRONT, RIGHT, FRONT + 2)
    beam(LEFT, BOTTOM - 2, RIGHT, BOTTOM)
    for y in range(FRONT, BOTTOM + 1):
        for x, c in ((LEFT - 1, 1), (LEFT, 4), (LEFT + 1, 3), (RIGHT - 1, 3), (RIGHT, 2), (RIGHT + 1, 1)):
            put(x, y, c)
    for x in range(LEFT, RIGHT + 1):
        put(x, BOTTOM + 1, 1)
    for x, y in ((14, FRONT + 1), (17, FRONT + 1), (14, FRONT + 2), (15, FRONT + 2), (16, FRONT + 2), (17, FRONT + 2), (15, FRONT + 3), (16, FRONT + 3)):       # the latch
        put(x, y, 7)
    for x, y, n in ((6, FRONT, 6), (7, FRONT + 1, 3), (23, TOP + 1, 5), (24, FRONT, 4), (4, BOTTOM - 4, 4)):             # slime
        for k in range(n):
            put(x + k % 2, y + k, 9 if k % 2 else 8)
    return [''.join(f'{v:x}' for v in row) for row in p]


if __name__ == '__main__':
    doc = {'format': 'poke-region-map-added-objects/1', 'status': 'drawn by Claude 2026-12-31', 'note': 'The deep sea restoration task: "sprites", the lost trap (src/restoration_tasks.c), in "colours".',
           'colours': COLOURS, 'sprites': {'LOST_TRAP': draw()}}
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'trapTiles.json'), 'w', encoding='utf-8', newline='\n') as f:
        f.write(json.dumps(doc, indent=1) + '\n')
