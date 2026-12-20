"""O4 / OW-10: which secondary tileset do vanilla Emerald routes with forest cover, and with mangrove-like cover, use?

Every tile of every vanilla Emerald route (Route101 to Route134) is classed with the project's existing route
classifier (tools/build_template_atlas.py class_grid, the same one Step 7 used), so these numbers line up with the
earlier measurements. Per route:
  tree share       T tiles / all tiles
  own-art share    T tiles whose metatile is a secondary id (tree art the secondary supplies, not General)
  wet-tree share   T tiles with water (W deep or Q shallow) on one of their four sides / all T tiles
                   (the closest thing to mangrove the classifier can see: trees standing at water)
Then per secondary: routes, tiles, tree tiles and wet-tree tiles, and each secondary's share of all route trees.
The owner picks the forest and mangrove rows from these numbers (OW-10); nothing here chooses.

Usage: python3 tools/overworld/measureForestSecondaries.py ENGINE_DIR [OUT_JSON]   (needs Pillow, like the classifier)
Prints a Markdown report; writes the numbers to OUT_JSON (default overworld/forestSecondaries.json).
"""
import collections
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS = os.path.join(HERE, '..')


def loadClassifier(engine):
    """Run the top of build_template_atlas.py (routes, class_grid) the way tools/measure_details.py does."""
    argv, cwd = sys.argv, os.getcwd()
    sys.argv = [argv[0], engine, os.path.join('/tmp', 'o4-template-scratch')]
    os.chdir(os.path.join(TOOLS, '..'))
    ns = {'__file__': os.path.join(TOOLS, 'build_template_atlas.py')}
    src = open(ns['__file__']).read()
    exec(src.split('MASS = {')[0], ns)
    sys.argv = argv
    os.chdir(cwd)
    return ns


def measure(engine):
    ns = loadClassifier(engine)
    rows = []
    for lay in ns['routes']:
        if lay['_game'] != 'emerald':
            continue
        w, h, cl, sec, ids = ns['class_grid'](lay)
        trees = wet = own = 0
        for y in range(h):
            for x in range(w):
                if cl[y*w + x] != 'T':
                    continue
                trees += 1
                own += ids[y*w + x] >= 512
                if any(0 <= x + dx < w and 0 <= y + dy < h and cl[(y + dy)*w + x + dx] in 'WQ'
                       for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                    wet += 1
        rows.append({'route': lay['name'].replace('_Layout', ''), 'secondary': sec, 'tiles': w*h,
                     'trees': trees, 'wetTrees': wet, 'ownTrees': own})
    return rows


def report(rows):
    allTrees = sum(r['trees'] for r in rows) or 1
    allWet = sum(r['wetTrees'] for r in rows) or 1
    bySec = collections.defaultdict(lambda: collections.Counter())
    for r in rows:
        s = bySec[r['secondary']]
        s['routes'] += 1
        for k in ('tiles', 'trees', 'wetTrees', 'ownTrees'):
            s[k] += r[k]
    lines = ['| Route | Secondary | Tree share | Wet-tree share |', '|---|---|---|---|']
    for r in sorted(rows, key=lambda r: -r['trees']/r['tiles']):
        lines.append(f"| {r['route']} | {r['secondary']} | {100*r['trees']/r['tiles']:.1f}% | "
                     f"{100*r['wetTrees']/max(1, r['trees']):.1f}% |")
    lines += ['', '| Secondary | Routes | Tree share of its tiles | Trees drawn with its own art | Share of all route trees | Share of all wet trees |',
              '|---|---|---|---|---|---|']
    for sec, s in sorted(bySec.items(), key=lambda kv: -kv[1]['trees']):
        lines.append(f"| {sec} | {s['routes']} | {100*s['trees']/s['tiles']:.1f}% | {100*s['ownTrees']/max(1, s['trees']):.1f}% | "
                     f"{100*s['trees']/allTrees:.1f}% | "
                     f"{100*s['wetTrees']/allWet:.1f}% |")
    return '\n'.join(lines), {k: dict(v) for k, v in bySec.items()}


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    rows = measure(sys.argv[1])
    md, bySec = report(rows)
    print(md)
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, '..', '..', 'overworld', 'forestSecondaries.json')
    with open(out, 'w') as f:
        json.dump({'routes': rows, 'bySecondary': bySec}, f, indent=1)
        f.write('\n')
    print(f'[forestSecondaries] wrote {out}')
