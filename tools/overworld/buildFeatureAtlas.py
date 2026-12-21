"""O5 Feature Atlas, stage 2: build overworld/featureAtlas.json from the owner's picks and validate every hard stamp.

Picks: the owner's "Adjusted 30" plus H31 (O5 thread, 2026-12-21) from overworld/featureCandidates.json. Each pick is pinned
by id, kind and first source, so a re-mine that renumbers the candidates fails loudly here instead of picking the
wrong feature.

Every feature records (overworld-architecture › Feature composition): footprint, what may surround it, ports,
collision and elevation, real metatiles, source maps; plus the tileset context it needs (general-only features work
with any secondary).

Hard stamp validation (all must pass; the build stops otherwise):
  1. source    every source, cut fresh from the engine, equals the stamp's cells (no drift, no near matches);
  2. cells     every cell's collision and elevation was seen on that metatile somewhere in vanilla (O4 KB cells);
  3. inside    every east and south pair inside the footprint is attested in the O4 KB adjacency;
  4. border    every stamp cell on the footprint's edge has at least one attested neighbour across each open side,
               and every neighbour actually seen in the sources is attested (the solver's border domains, kept as
               counts in `borderDomains`);
  5. ports     stairs have walkable cells above and below the flight; a ledge stamp has at least one ledge cell
               with walkable ground on both sides of its jump (vanilla lets a ledge cell sit against a tree).
Soft templates keep their class grid, the leader's real cells and every member's source; micro-patterns are the
2x2 counts from stage 1 (all kept, as weights).

Usage: python3 tools/overworld/buildFeatureAtlas.py ENGINE_DIR [OUT_JSON] [SHEET_PNG]   (needs Pillow, numpy)
"""
import collections
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import mineFeatureCandidates as mine   # noqa: E402
from measureForestSecondaries import loadClassifier   # noqa: E402

FORMAT = 'poke-region-map-feature-atlas/1'
PICKS = [   # (candidate id, kind, first source route, x, y): owner's "Adjusted 30" + H31, 2026-12-21
    ('H1', 'rigid piece', 'Route101', 0, 1),
    ('H2', 'man-made', 'Route101', 4, 8),
    ('H3', 'ledge end', 'Route101', 9, 5),
    ('H4', 'cliff corner', 'Route116', 17, 1),
    ('H5', 'cliff corner', 'Route116', 20, 1),
    ('H6', 'rigid piece', 'Route121', 14, 2),
    ('H7', 'rigid piece', 'Route121', 17, 2),
    ('H8', 'ledge end', 'Route101', 1, 6),
    ('H9', 'ledge end', 'Route116', 15, 1),
    ('H10', 'rigid piece', 'Route116', 58, 17),
    ('H11', 'boulder', 'Route123', 43, 2),
    ('H12', 'ledge end', 'Route123', 77, 6),
    ('H13', 'ledge end', 'Route123', 62, 4),
    ('H15', 'ledge end', 'Route123', 68, 4),
    ('H20', 'ledge end', 'Route116', 15, 5),
    ('H21', 'ledge end', 'Route116', 16, 6),
    ('H25', 'rigid piece', 'Route121', 42, 6),
    ('H26', 'stairs', 'Route116', 52, 7),
    ('H28', 'stairs', 'Route116', 51, 10),
    ('H30', 'stairs', 'Route121', 36, 7),
    ('H31', 'stairs', 'Route121', 29, 9),   # owner added, 2026-12-21: the two-row flight
    ('H32', 'stairs', 'Route121', 41, 10),
    ('T2', 'template 8x8', 'Route102', 36, 12),
    ('T4', 'template 8x8', 'Route101', 0, 12),
    ('T7', 'template 12x12', 'Route102', 36, 8),
    ('T8', 'template 8x8', 'Route102', 0, 12),
    ('T9', 'template 8x8', 'Route101', 12, 0),
    ('T10', 'template 8x8', 'Route101', 4, 8),
    ('T11', 'template 8x8', 'Route116', 0, 4),
    ('T12', 'template 8x8', 'Route116', 8, 4),
    ('T13', 'template 8x8', 'Route116', 0, 8),
]
DIRS = {'east': (1, 0), 'south': (0, 1)}
SIDES = {'north': (0, -1), 'south': (0, 1), 'west': (-1, 0), 'east': (1, 0)}


def raw(cell):
    """('general' | secondary, metatile id) of a stage 1 cell [token, collision, elevation]."""
    tok = cell[0]
    if isinstance(tok, int):
        return 'general', tok
    sec, mid = tok.split(':')
    return sec, int(mid)


def ctxOf(a, b, sec):
    return 'general' if a < mine.NUM_PRIMARY and b < mine.NUM_PRIMARY else sec


class Kb:
    def __init__(self, kb):
        self.adj = {ctx: {d: {(a, b) for a, b, _ in v[d]} for d in DIRS} for ctx, v in kb['adjacency'].items()}
        self.cells = {ctx: {int(m): {(c, e) for c, e, _ in v} for m, v in cs.items()} for ctx, cs in kb['cells'].items()}
        self.east = {ctx: collections.defaultdict(set) for ctx in self.adj}
        self.west = {ctx: collections.defaultdict(set) for ctx in self.adj}
        self.south = {ctx: collections.defaultdict(set) for ctx in self.adj}
        self.north = {ctx: collections.defaultdict(set) for ctx in self.adj}
        for ctx, v in self.adj.items():
            for a, b in v['east']:
                self.east[ctx][a].add(b)
                self.west[ctx][b].add(a)
            for a, b in v['south']:
                self.south[ctx][a].add(b)
                self.north[ctx][b].add(a)

    def pairOk(self, a, b, d, sec):
        ctx = ctxOf(a, b, sec)
        return (a, b) in self.adj.get(ctx, {}).get(d, set())

    def neighbours(self, m, side, sec):
        """Every metatile attested across `side` of m, in General context and in sec's context."""
        table = {'east': self.east, 'west': self.west, 'south': self.south, 'north': self.north}[side]
        out = set(table['general'].get(m, ()))
        out |= table.get(sec, {}).get(m, set())
        return out


def secondaryOf(stamp, sources, routes):
    secs = {raw(c)[0] for c in stamp['cells'] if c != '.'} - {'general'}
    if secs:
        return sorted(secs)
    return None   # general only: works with any secondary


def validateStamp(stamp, routes, kb):
    """List of problems (empty = valid) and the border domains."""
    probs = []
    w, h, cells = stamp['w'], stamp['h'], stamp['cells']
    byRoute = {r['route']: r for r in routes}
    # 1. source
    for s in stamp['sources']:
        m = byRoute[s['route']]
        for y in range(h):
            for x in range(w):
                c = cells[y*w + x]
                if c == '.':
                    continue
                X, Y = s['x'] + x, s['y'] + y
                if not (0 <= X < m['w'] and 0 <= Y < m['h']) or list(m['cells'][Y*m['w'] + X]) != c:
                    probs.append(f"source {s['route']} ({s['x']},{s['y']}) differs at ({x},{y})")
    sec0 = byRoute[stamp['sources'][0]['route']]['sec']
    # 2. cells
    for i, c in enumerate(cells):
        if c == '.':
            continue
        ctx, mid = raw(c)
        seen = kb.cells.get(ctx, {}).get(mid, set())
        if (c[1], c[2]) not in seen:
            probs.append(f'cell ({i % w},{i // w}) metatile {c[0]} never has collision {c[1]} elevation {c[2]} in vanilla')
    # 3. inside
    for y in range(h):
        for x in range(w):
            a = cells[y*w + x]
            if a == '.':
                continue
            for d, (dx, dy) in DIRS.items():
                if x + dx < w and y + dy < h:
                    b = cells[(y + dy)*w + x + dx]
                    if b != '.' and not kb.pairOk(raw(a)[1], raw(b)[1], d, sec0):
                        probs.append(f'pair {a[0]} -> {b[0]} ({d}) at ({x},{y}) not attested')
    # 4. border
    domains = []
    for y in range(h):
        for x in range(w):
            a = cells[y*w + x]
            if a == '.':
                continue
            for side, (dx, dy) in SIDES.items():
                nx, ny = x + dx, y + dy
                if 0 <= nx < w and 0 <= ny < h and cells[ny*w + nx] != '.':
                    continue        # inside the stamp
                ma = raw(a)[1]
                allowed = kb.neighbours(ma, side, sec0)
                if not allowed:
                    probs.append(f'cell ({x},{y}) metatile {a[0]} has no attested {side} neighbour')
                for s in stamp['sources']:
                    m = byRoute[s['route']]
                    X, Y = s['x'] + nx, s['y'] + ny
                    if 0 <= X < m['w'] and 0 <= Y < m['h']:
                        nb = m['ids'][Y*m['w'] + X]
                        if nb not in kb.neighbours(ma, side, m['sec']):    # each source in its own secondary
                            probs.append(f"cell ({x},{y}) {side} neighbour {nb} in {s['route']} not attested")
                domains.append({'cell': [x, y], 'side': side, 'allowed': len(allowed)})
    # 5. ports
    ports = []
    first = byRoute[stamp['sources'][0]['route']]
    sx, sy = stamp['sources'][0]['x'], stamp['sources'][0]['y']

    def walkable(x, y):
        X, Y = sx + x, sy + y
        if not (0 <= X < first['w'] and 0 <= Y < first['h']):
            return None
        i = Y*first['w'] + X
        return first['cells'][i][1] == 0 and first['cl'][i] not in mine.ROCK | mine.LEDGE

    def cls(x, y):
        X, Y = sx + x, sy + y
        return first['cl'][Y*first['w'] + X] if 0 <= X < first['w'] and 0 <= Y < first['h'] else '#'

    if stamp['kind'] == 'stairs':
        for y in range(h):
            for x in range(w):
                if cls(x, y) == 'S':
                    for side, dy in (('north', -1), ('south', 1)):
                        if cls(x, y + dy) != 'S':
                            ok = walkable(x, y + dy)
                            ports.append({'cell': [x, y + dy], 'side': side, 'walkable': bool(ok)})
                            if not ok:
                                probs.append(f'stairs at ({x},{y}) blocked on the {side}')
    elif stamp['kind'] == 'ledge end':
        # a ledge cell may sit against a tree on one side (vanilla does it); the stamp needs one usable jump
        jump = {'s': (0, 1), 'e': (1, 0), 'w': (-1, 0)}
        usable = False
        for y in range(h):
            for x in range(w):
                c = cls(x, y)
                if c in jump:
                    dx, dy = jump[c]
                    both = True
                    for side, k in (('from', -1), ('to', 1)):
                        ok = bool(walkable(x + k*dx, y + k*dy))
                        ports.append({'cell': [x + k*dx, y + k*dy], 'side': side, 'jump': c, 'walkable': ok})
                        both = both and ok
                    usable = usable or both
        if not usable:
            probs.append('no ledge cell has walkable ground on both sides of its jump')
    return probs, domains, ports


def build(engine):
    ns = loadClassifier(engine)
    routes = mine.loadRoutes(engine, ns)
    cand = json.load(open(os.path.join(HERE, '..', '..', 'overworld', 'featureCandidates.json')))
    kb = Kb(json.load(open(os.path.join(HERE, '..', '..', 'overworld', 'metatileKb.json'))))
    byId = {c['id']: c for c in cand['hardStamps'] + cand['templates']}
    features, failed = [], []
    for pid, kind, route, x, y in PICKS:
        c = byId.get(pid)
        first = c and (c['lead'] if 'lead' in c else c['sources'][0])
        if not c or c['kind'] != kind or (first['route'], first['x'], first['y']) != (route, x, y):
            raise SystemExit(f'pick {pid} no longer matches featureCandidates.json: re-pin PICKS after a re-mine')
        sources = [dict(s) for s in c['sources']]
        if pid.startswith('H'):
            probs, domains, ports = validateStamp(c, routes, kb)
            if probs:
                failed.append((pid, probs))
            features.append({'id': pid, 'type': 'hardStamp', 'kind': kind, 'w': c['w'], 'h': c['h'],
                             'footprint': ''.join('#' if v != '.' else '.' for v in c['cells']),
                             'cells': c['cells'], 'surrounds': c['surrounds'], 'ports': ports,
                             'borderDomains': domains, 'secondaries': secondaryOf(c, sources, routes),
                             'count': c['count'], 'maps': c['maps'], 'sources': sources,
                             'validated': not probs})
        else:
            m = next(r for r in routes if r['route'] == route)
            lead = [list(m['cells'][(y + j)*m['w'] + x + i]) for j in range(c['h']) for i in range(c['w'])]
            secs = sorted({raw(v)[0] for v in lead} - {'general'}) or None
            features.append({'id': pid, 'type': 'softTemplate', 'kind': kind, 'w': c['w'], 'h': c['h'],
                             'classes': c['classes'], 'cells': lead, 'secondaries': secs,
                             'meanDist': c['meanDist'], 'count': c['count'], 'maps': c['maps'], 'sources': sources})
    return {'format': FORMAT, 'routes': cand['routes'], 'picks': 'owner, O5 thread, 2026-12-21 (Adjusted 30 plus H31)',
            'classCodes': 'G short grass, H tall grass, T trees, R rock, L ledge, P path, D sand, W water, X man-made',
            'features': features, 'micro': cand['micro']}, failed, ns, routes


def main(engine, outJson, outPng):
    atlas, failed, ns, routes = build(engine)
    stamps = [f for f in atlas['features'] if f['type'] == 'hardStamp']
    temps = [f for f in atlas['features'] if f['type'] == 'softTemplate']
    print(f"{len(atlas['features'])} features: {len(stamps)} hard stamps "
          f"({sum(f['validated'] for f in stamps)} validated), {len(temps)} soft templates; {len(atlas['micro'])} micro-patterns")
    for f in stamps:
        print(f"  {f['id']:4} {f['kind']:12} {'ok' if f['validated'] else 'FAIL':4} ports {len(f['ports'])} "
              f"border sides {len(f['borderDomains'])} min domain {min((d['allowed'] for d in f['borderDomains']), default='-')} "
              f"secondaries {f['secondaries'] or 'any'}")
    for pid, probs in failed:
        print(f'  {pid} FAILED:')
        for p in probs[:10]:
            print('    ' + p)
    if failed:
        raise SystemExit(f'{len(failed)} hard stamps failed validation; atlas not written')
    with open(outJson, 'w') as fh:
        json.dump(atlas, fh, separators=(',', ':'))
        fh.write('\n')
    print('wrote', os.path.normpath(outJson))
    if outPng:
        keep = {f['id'] for f in atlas['features']}
        cand = json.load(open(os.path.join(HERE, '..', '..', 'overworld', 'featureCandidates.json')))
        mine.sheet(ns['render'], routes, [c for c in cand['hardStamps'] if c['id'] in keep],
                   [c for c in cand['templates'] if c['id'] in keep], outPng,
                   [c['id'] for c in cand['hardStamps'] if c['id'] in keep] + [c['id'] for c in cand['templates'] if c['id'] in keep])
        print('wrote', outPng)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, '..', '..', 'overworld', 'featureAtlas.json'),
         sys.argv[3] if len(sys.argv) > 3 else None)
