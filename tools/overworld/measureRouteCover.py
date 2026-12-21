"""O5 input: land cover shares for every vanilla Emerald route, to choose the grassland routes the Feature Atlas mines.

Every tile is classed with the project's existing route classifier (tools/build_template_atlas.py class_grid, the
same one measureForestSecondaries.py and Step 7 use), then the classes are grouped into cover types:

    shortGrass G, tallGrass H, trees T, rock C v ^ < > K S (cliffs, corners, stairs), ledges s e w,
    path P, sand D, sea W, freshWater O (ponds, rivers, waterfalls), shallow Q, manMade X (roofs, signs, fences,
    pavement and anything off colour)

Shares are given two ways: of all tiles, and of land tiles (all minus sea, freshWater and shallow), because the sea
routes would otherwise swamp every land number.

Usage: python3 tools/overworld/measureRouteCover.py ENGINE_DIR [OUT_JSON]   (needs Pillow, like the classifier)
"""
import collections
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from measureForestSecondaries import loadClassifier   # noqa: E402

GROUPS = {'shortGrass': 'G', 'tallGrass': 'H', 'trees': 'T', 'rock': 'Cv^<>KS', 'ledges': 'sew', 'path': 'P',
          'sand': 'D', 'sea': 'W', 'freshWater': 'O', 'shallow': 'Q', 'manMade': 'X'}
WATER = ('sea', 'freshWater', 'shallow')


def measure(engine):
    ns = loadClassifier(engine)
    toGroup = {c: g for g, cs in GROUPS.items() for c in cs}
    rows = []
    for lay in ns['routes']:
        if lay['_game'] != 'emerald':
            continue
        w, h, cl, sec, ids = ns['class_grid'](lay)
        counts = collections.Counter(toGroup[c] for c in cl)
        land = w*h - sum(counts[g] for g in WATER)
        rows.append({'route': lay['name'].replace('_Layout', ''), 'secondary': sec, 'tiles': w*h, 'landTiles': land,
                     'counts': {g: counts[g] for g in GROUPS}})
    return rows


def pct(n, d):
    return round(100*n/d, 1) if d else 0.0


def report(rows):
    print(f"{'route':9} {'sec':10} {'land%':>5} | of land: {'grass':>5} {'short':>5} {'tall':>5} {'trees':>5} "
          f"{'rock':>5} {'ledge':>5} {'path':>5} {'sand':>5} {'man':>5}")
    for r in rows:
        c, L = r['counts'], r['landTiles']
        print(f"{r['route']:9} {r['secondary']:10} {pct(L, r['tiles']):5} | {'':8} "
              f"{pct(c['shortGrass'] + c['tallGrass'], L):5} {pct(c['shortGrass'], L):5} {pct(c['tallGrass'], L):5} "
              f"{pct(c['trees'], L):5} {pct(c['rock'], L):5} {pct(c['ledges'], L):5} {pct(c['path'], L):5} "
              f"{pct(c['sand'], L):5} {pct(c['manMade'], L):5}")


if __name__ == '__main__':
    engine = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), '..', '..', 'overworld', 'routeCover.json')
    rows = measure(engine)
    report(rows)
    with open(out, 'w') as f:
        json.dump({'classifier': 'tools/build_template_atlas.py class_grid', 'groups': GROUPS, 'routes': rows}, f, indent=1)
        f.write('\n')
    print('wrote', os.path.normpath(out))
