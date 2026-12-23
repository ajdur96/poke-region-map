"""The metatiles this project adds to a vanilla tileset (engine/<set>/metatiles.json), joined to the O4 knowledge
base at load time. overworld/metatileKb.json itself stays what it says it is: vanilla. overworld/solver/gates.js withAdded does
the same in JavaScript.
"""
import glob
import json
import os
import struct

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
KB = os.path.join(ROOT, 'overworld', 'metatileKb.json')
ADDED = sorted(glob.glob(os.path.join(ROOT, 'engine', '*', 'metatiles.json')))
NUM_PRIMARY = 512


def readJson(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def withAdded(kb, added):
    """kb plus the added metatiles: behaviour from the vanilla metatile each is like, one collision and elevation."""
    tiles, cells = kb['tilesets'][added['secondary']], kb['cells'][added['secondary']]
    for m in added['metatiles']:
        if m['id'] - NUM_PRIMARY != len(tiles):
            raise ValueError(f'{added["secondary"]}: metatile {m["id"]} does not follow the {len(tiles)} already there')
        tiles.append(dict(tiles[m['like'] - NUM_PRIMARY]))
        cells[str(m['id'])] = [[m['collision'], m['elevation'], 0]]
    return kb


def loadKb():
    kb = readJson(KB)
    for path in ADDED:
        withAdded(kb, readJson(path))
    return kb


def addToRenderer(ns):
    """Teach the classifier's render() (measureForestSecondaries.loadClassifier) the added metatiles, on a clean engine."""
    for added in map(readJson, ADDED):
        key = ('general', added['secondary'])
        pal, tiles, prim, sec, primAttr, secAttr = ns['tileset_pair'](*key)
        if len(sec) == 16*added['vanillaCount']:
            sec += b''.join(struct.pack('<8H', *m['entries']) for m in added['metatiles'])
            secAttr += b''.join(struct.pack('<H', m['attributes']) for m in added['metatiles'])
            ns['_cache'][key] = (pal, tiles, prim, sec, primAttr, secAttr)
