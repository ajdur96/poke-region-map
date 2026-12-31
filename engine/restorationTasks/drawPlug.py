#!/usr/bin/env python3
"""Draws the plug of sand of the sea cave task, plugTiles.json beside this file. Every pixel is this project's.

    python3 engine/restorationTasks/drawPlug.py
"""
import json
import os

# outline, deep shade, shade, sand, light, gleam; bits of shell and driftwood
COLOURS = [(0, 0, 0), (107, 74, 33), (156, 115, 57), (189, 148, 82), (222, 189, 115), (238, 213, 148), (255, 238, 189), (238, 156, 139), (189, 98, 90), (115, 90, 74), (82, 57, 49)]
PLUG = ('................',
        '................',
        '......1111......',
        '....11566511....',
        '...1556665541...',
        '..154565545431..',
        '..145554575432..',
        '.14554545784431.',
        '.15455445434332.',
        '1445945443433321',
        '14549a5434343321',
        '1344594a43333221',
        '1334434343332321',
        '1233333333322221',
        '.12232322222211.',
        '..111111111111..')


if __name__ == '__main__':
    assert len(PLUG) == 16 and all(len(row) == 16 for row in PLUG)
    doc = {'format': 'poke-region-map-added-objects/1', 'status': 'drawn by Claude 2026-12-31', 'note': 'The sea cave restoration task: "sprites", the plug of sand in the tide channel (src/restoration_tasks.c), in "colours".',
           'colours': COLOURS, 'sprites': {'SAND_PLUG': [row.replace('.', '0') for row in PLUG]}}
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'plugTiles.json'), 'w', encoding='utf-8', newline='\n') as f:
        f.write(json.dumps(doc, indent=1) + '\n')
