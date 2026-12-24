"""O5 Feature Atlas, stage 1: mine grassland feature candidates from vanilla Emerald routes for the owner to pick.

Routes: the owner's grassland pick (O5 thread, 2026-12-21), chosen from overworld/routeCover.json.
Every tile is classed with the project's route classifier (tools/build_template_atlas.py class_grid). A cell's exact
identity is its metatile (General ids as is, secondary ids as "<secondary>:<id>"), collision and elevation.

Three kinds (docs/decisions/overworld-architecture.md › Feature composition):

* Hard stamps. Anchored on structure: cliff corners (class K; a lone K cell is a boulder), stair flights (S), ledge run ends (s e w) and small
  man-made groups (X, at most MAX_X_CELLS cells and MAX_X_SIDE wide). Each anchor group is cut with a one-tile margin.
  Structure cells (rock, stairs, ledges, man-made) keep their exact identity; the other cells are context: they
  record the class around the stamp (what may surround it) but are not part of the key. Identical keys merge, and
  each candidate keeps every source and every distinct surround it was seen with. Rigid pieces from the O4 KB
  (forced-partner groups such as trees) that occur in these routes are added as hard stamps too, except building
  parts (mostly man-made cells): house footprints wait for O8a towns (owner, 2026-12-21).
* Soft templates. 8x8 and 12x12 (CHUNKS) class grids on a LATTICE lattice, with fills (one class over FILL_SHARE) and towny
  chunks (man-made over MAX_X_SHARE) left out. Clustered by density leaders: the chunk with the most neighbours within
  CLUSTER_DIST (share of cells that differ) leads a cluster of those neighbours, then they are removed and it repeats.
  A cluster counts if it has MIN_MEMBERS members from MIN_MAPS maps. The leader is the candidate. A leader within
  DISTINCT_DIST of a better-ranked leader of the same size is dropped as a near repeat.
* Micro-patterns. Exact 2x2 windows, counted. Not picked: they all feed the solver's weights.

Hard stamps and templates are ranked by maps seen, then count, and numbered H1.., T1.. for the review sheet.

Usage: python3 tools/overworld/mineFeatureCandidates.py ENGINE_DIR [OUT_JSON] [SHEET_PNG]   (needs Pillow, numpy)
"""
import collections
import json
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from measureForestSecondaries import loadClassifier   # noqa: E402

ROUTES = ['Route101', 'Route102', 'Route116', 'Route117', 'Route121', 'Route123']
NUM_PRIMARY = 512
ROCK, LEDGE, MAN = set('Cv^<>KS'), set('sew'), set('X')
STRUCT = ROCK | LEDGE | MAN
MAX_X_CELLS, MAX_X_SIDE = 12, 4
CHUNKS, LATTICE = (8, 12), 4
FILL_SHARE, MAX_X_SHARE = 0.85, 0.25
CLUSTER_DIST, MIN_MEMBERS, MIN_MAPS = 0.30, 2, 2
DISTINCT_DIST = 0.35          # a template this close to a better-ranked one of its size is dropped as a near repeat
MAX_TEMPLATES = 24
# template codes: rock (cliffs, corners, stairs) and ledges each collapse to one code; all water is one code
TCODE = {c: i for i, cs in enumerate(['G', 'H', 'T', 'Cv^<>KS', 'sew', 'P', 'D', 'WOQ', 'X']) for c in cs}
CONTEXT = {'G': 'g', 'H': 'h', 'T': 't', 'P': 'p', 'D': 'd', 'W': 'w', 'O': 'w', 'Q': 'w'}


def loadRoutes(engine, ns):
    byName = {l['name']: l for l in ns['routes'] if l['_game'] == 'emerald'}
    out = []
    for r in ROUTES:
        lay = byName[r + '_Layout']
        w, h, cl, sec, ids = ns['class_grid'](lay)
        raw = struct.unpack(f'<{w*h}H', open(os.path.join(engine, lay['blockdata_filepath']), 'rb').read())
        cells = [((v & 0x3FF) if (v & 0x3FF) < NUM_PRIMARY else f'{sec}:{v & 0x3FF}', (v >> 10) & 3, v >> 12)
                 for v in raw]
        out.append({'route': r, 'sec': sec, 'w': w, 'h': h, 'cl': cl, 'cells': cells, 'ids': [v & 0x3FF for v in raw]})
    return out


def components(m, pred):
    w, h, cl = m['w'], m['h'], m['cl']
    seen, comps = set(), []
    for i in range(w*h):
        if i in seen or not pred(i):
            continue
        st, comp = [i], []
        seen.add(i)
        while st:
            j = st.pop()
            comp.append(j)
            x, y = j % w, j // w
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                k = ny*w + nx
                if 0 <= nx < w and 0 <= ny < h and k not in seen and pred(k):
                    seen.add(k)
                    st.append(k)
        comps.append(comp)
    return comps


def anchorGroups(m):
    """(kind, cells) for every anchor group in one route."""
    w, cl = m['w'], m['cl']
    def lone(c):        # one K cell with no rock beside it is a boulder, not a corner
        i = c[0]
        x, y = i % w, i // w
        return len(c) == 1 and not any(0 <= x + dx < w and 0 <= y + dy < m['h'] and cl[(y + dy)*w + x + dx] in ROCK
                                       for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))
    groups = [('boulder' if lone(c) else 'cliff corner', c) for c in components(m, lambda i: cl[i] == 'K')]
    groups += [('stairs', c) for c in components(m, lambda i: cl[i] == 'S')]
    for i, c in enumerate(cl):
        if c in LEDGE:
            x = i % w
            # a ledge run end: the run continues on one side only (runs go across for 's', down for 'e' and 'w')
            step = 1 if c == 's' else w
            lo = (x > 0 if step == 1 else i >= w) and cl[i - step] == c
            hi = (x < w - 1 if step == 1 else i + w < len(cl)) and cl[i + step] == c
            if lo != hi:
                groups.append(('ledge end', [i]))
    for c in components(m, lambda i: cl[i] == 'X'):
        xs, ys = [i % w for i in c], [i // w for i in c]
        if len(c) <= MAX_X_CELLS and max(xs) - min(xs) < MAX_X_SIDE and max(ys) - min(ys) < MAX_X_SIDE:
            groups.append(('man-made', c))
    return groups


def window(m, cells):
    w, h = m['w'], m['h']
    xs, ys = [i % w for i in cells], [i // w for i in cells]
    return min(xs) - 1, min(ys) - 1, max(xs) - min(xs) + 3, max(ys) - min(ys) + 3


def cut(m, x0, y0, ww, hh):
    """Structure key (exact structure cells, '.' elsewhere) and surround (context classes) of one window."""
    key, sur = [], []
    for y in range(y0, y0 + hh):
        for x in range(x0, x0 + ww):
            if not (0 <= x < m['w'] and 0 <= y < m['h']):
                key.append('.')
                sur.append('#')
                continue
            i = y*m['w'] + x
            if m['cl'][i] in STRUCT:
                key.append(list(m['cells'][i]))
                sur.append('*')
            else:
                key.append('.')
                sur.append(CONTEXT.get(m['cl'][i], '?'))
    return key, ''.join(sur)


def mineStamps(routes):
    found = {}
    for m in routes:
        for kind, cells in anchorGroups(m):
            x0, y0, ww, hh = window(m, cells)
            key, sur = cut(m, x0, y0, ww, hh)
            k = json.dumps([kind, ww, hh, key])
            e = found.setdefault(k, {'kind': kind, 'w': ww, 'h': hh, 'cells': key, 'sources': [], 'surrounds': collections.Counter()})
            e['sources'].append({'route': m['route'], 'x': x0, 'y': y0})
            e['surrounds'][sur] += 1
    return list(found.values())


def minePieces(routes, kb):
    """KB rigid pieces (general and each route's secondary) seen in these routes, as hard stamps."""
    out = []
    for ctx in ['general'] + sorted({m['sec'] for m in routes}):
        for piece in kb['pieces'].get(ctx, []):
            pw, ph = max(p[1] for p in piece) + 1, max(p[2] for p in piece) + 1
            sources = []
            for m in routes:
                if ctx != 'general' and m['sec'] != ctx:
                    continue
                w, h, ids = m['w'], m['h'], m['ids']
                id0, dx0, dy0 = piece[0]
                for i, v in enumerate(ids):
                    if v != id0:
                        continue
                    x, y = i % w - dx0, i // w - dy0
                    if all(0 <= x + dx < w and 0 <= y + dy < h and ids[(y + dy)*w + x + dx] == pid for pid, dx, dy in piece):
                        sources.append({'route': m['route'], 'x': x, 'y': y})
            if not sources:
                continue
            first = next(m for m in routes if m['route'] == sources[0]['route'])
            cls = [first['cl'][(sources[0]['y'] + dy)*first['w'] + sources[0]['x'] + dx] for _, dx, dy in piece]
            if cls.count('X')*2 > len(cls):        # building parts: houses are O8a's (owner, 2026-12-21)
                continue
            cells = ['.']*(pw*ph)
            for pid, dx, dy in piece:
                cells[dy*pw + dx] = list(first['cells'][(sources[0]['y'] + dy)*first['w'] + sources[0]['x'] + dx])
            out.append({'kind': 'rigid piece', 'w': pw, 'h': ph, 'cells': cells, 'sources': sources,
                        'surrounds': collections.Counter()})
    return out


def mineTemplates(routes):
    out, total = [], 0
    for size in CHUNKS:
        t, n = mineTemplatesOfSize(routes, size)
        out += t
        total += n
    return out, total


def mineTemplatesOfSize(routes, CHUNK):
    import numpy as np      # here, so that reading the routes needs only Python itself
    chunks = []
    for m in routes:
        w, h, cl = m['w'], m['h'], m['cl']
        for y0 in range(0, h - CHUNK + 1, LATTICE):
            for x0 in range(0, w - CHUNK + 1, LATTICE):
                codes = [TCODE.get(cl[(y0 + y)*w + x0 + x], 8) for y in range(CHUNK) for x in range(CHUNK)]
                cnt = collections.Counter(codes)
                if cnt.most_common(1)[0][1] > FILL_SHARE*len(codes) or cnt[8] > MAX_X_SHARE*len(codes):
                    continue
                chunks.append((m['route'], x0, y0, codes))
    if not chunks:
        return [], 0
    a = np.array([c[3] for c in chunks], dtype=np.uint8)
    dist = np.zeros((len(a), len(a)), dtype=np.float32)
    for i in range(len(a)):
        dist[i] = (a != a[i]).mean(axis=1)
    near = dist <= CLUSTER_DIST
    alive = np.ones(len(a), dtype=bool)
    clusters = []
    while alive.any():
        counts = (near & alive[None, :]).sum(axis=1) * alive
        lead = int(counts.argmax())
        members = np.where(near[lead] & alive)[0]
        alive[members] = False
        maps = {chunks[j][0] for j in members}
        if len(members) >= MIN_MEMBERS and len(maps) >= MIN_MAPS:
            route, x0, y0, codes = chunks[lead]
            clusters.append({'kind': f'template {CHUNK}x{CHUNK}', 'w': CHUNK, 'h': CHUNK, 'lead': {'route': route, 'x': x0, 'y': y0},
                             'classes': ''.join('GHTRLPDWX'[c] for c in codes),
                             'meanDist': round(float(dist[lead, members].mean()), 3),
                             'sources': [{'route': chunks[j][0], 'x': chunks[j][1], 'y': chunks[j][2]} for j in members],
                             '_lead': lead})
    rank(clusters)
    kept = []
    for c in clusters:
        if all(dist[c['_lead'], k['_lead']] > DISTINCT_DIST for k in kept):
            kept.append(c)
    for c in kept:
        del c['_lead']
    return kept, len(chunks)


def mineMicro(routes):
    count, maps = collections.Counter(), collections.defaultdict(set)
    for m in routes:
        w, h, c = m['w'], m['h'], m['cells']
        for y in range(h - 1):
            for x in range(w - 1):
                k = json.dumps([list(c[y*w + x]), list(c[y*w + x + 1]), list(c[(y + 1)*w + x]), list(c[(y + 1)*w + x + 1])])
                count[k] += 1
                maps[k].add(m['route'])
    return [{'cells': json.loads(k), 'count': n, 'maps': sorted(maps[k])} for k, n in count.most_common()]


def rank(cands):
    for c in cands:
        c['count'] = len(c['sources'])
        c['maps'] = sorted({s['route'] for s in c['sources']})
    cands.sort(key=lambda c: (-len(c['maps']), -c['count'], c.get('kind', '')))
    return cands


# ---------------------------------------------------------------- review sheet
S = 32
LABEL = 14


def drawWindow(render, routes, src, ww, hh, mask=None):
    from PIL import Image
    m = next(r for r in routes if r['route'] == src['route'])
    im = Image.new('RGB', (ww*16, hh*16), (40, 40, 40))
    for y in range(hh):
        for x in range(ww):
            X, Y = src['x'] + x, src['y'] + y
            if not (0 <= X < m['w'] and 0 <= Y < m['h']):
                continue
            tile = render('general', m['sec'], m['ids'][Y*m['w'] + X])
            if mask is not None and not mask[y*ww + x]:
                tile = Image.blend(tile.convert('RGB'), Image.new('RGB', (16, 16), (255, 255, 255)), 0.45)
            im.paste(tile, (x*16, y*16))
    return im


def sheet(render, routes, stamps, templates, outPath, ids=None):
    from PIL import Image, ImageDraw
    items = []
    ids = ids or [f'H{i}' for i in range(1, len(stamps) + 1)] + [f'T{i}' for i in range(1, len(templates) + 1)]
    for i, c in enumerate(stamps, 1):
        mask = [cell != '.' for cell in c['cells']]
        img = drawWindow(render, routes, c['sources'][0], c['w'], c['h'], mask)
        items.append((f"{ids[i - 1]} {c['kind']}", f"x{c['count']} / {len(c['maps'])} maps", img.resize((img.width*2, img.height*2), Image.NEAREST)))
    for i, c in enumerate(templates, 1):
        img = drawWindow(render, routes, c['lead'], c['w'], c['h'])
        items.append((f"{ids[len(stamps) + i - 1]} {c['kind']}", f"x{c['count']} / {len(c['maps'])} maps", img))
    colW, pad, cols = 160, 8, 8
    rows, x, y, rowH = [], 0, 0, 0
    pos = []
    for name, sub, img in items:
        cw = max(colW, img.width + pad)
        if x + cw > cols*colW:
            x, y, rowH = 0, y + rowH, 0
        if name.startswith('T') and pos and not items[len(pos) - 1][0].startswith('T') and x:
            x, y, rowH = 0, y + rowH, 0
        pos.append((x, y))
        x += cw
        rowH = max(rowH, img.height + 2*LABEL + pad)
    out = Image.new('RGB', (cols*colW, y + rowH), (250, 250, 248))
    d = ImageDraw.Draw(out)
    for (name, sub, img), (x, y) in zip(items, pos):
        d.text((x + 2, y), name, fill=(0, 0, 0))
        d.text((x + 2, y + LABEL - 2), sub, fill=(90, 90, 90))
        out.paste(img, (x + 2, y + 2*LABEL))
    out.save(outPath)


def main(engine, outJson, outPng):
    ns = loadClassifier(engine)
    routes = loadRoutes(engine, ns)
    kb = json.load(open(os.path.join(HERE, '..', '..', 'overworld', 'metatileKb.json')))
    stamps = rank(mineStamps(routes) + minePieces(routes, kb))
    stamps = [s for s in stamps if s['count'] >= 2 or s['kind'] in ('stairs', 'rigid piece')]
    templates, nChunks = mineTemplates(routes)
    templates = rank(templates)[:MAX_TEMPLATES]
    micro = mineMicro(routes)
    for s in stamps:
        s['surrounds'] = [{'surround': k, 'count': n} for k, n in s['surrounds'].most_common()]
    for i, s in enumerate(stamps, 1):
        s['id'] = f'H{i}'
    for i, t in enumerate(templates, 1):
        t['id'] = f'T{i}'
    print(f'{len(routes)} routes; {len(stamps)} hard stamp candidates; {nChunks} chunks -> {len(templates)} templates; '
          f'{len(micro)} distinct 2x2 patterns')
    for s in stamps:
        print(f"  {s['id']:4} {s['kind']:12} {s['w']}x{s['h']} x{s['count']:<3} {len(s['maps'])} maps {s['maps']}")
    for t in templates:
        print(f"  {t['id']:4} {t['kind']} x{t['count']:<3} {len(t['maps'])} maps meanDist {t['meanDist']}")
    with open(outJson, 'w') as f:
        json.dump({'format': 'poke-region-map-feature-candidates/1', 'routes': ROUTES,
                   'params': {'maxManMadeCells': MAX_X_CELLS, 'maxManMadeSide': MAX_X_SIDE, 'chunks': CHUNKS,
                              'distinctDist': DISTINCT_DIST,
                              'lattice': LATTICE, 'fillShare': FILL_SHARE, 'maxManMadeShare': MAX_X_SHARE,
                              'clusterDist': CLUSTER_DIST, 'minMembers': MIN_MEMBERS, 'minMaps': MIN_MAPS},
                   'hardStamps': stamps, 'templates': templates, 'micro': micro}, f, separators=(',', ':'))
        f.write('\n')
    print('wrote', os.path.normpath(outJson))
    if outPng:
        sheet(ns['render'], routes, stamps, templates, outPng)
        print('wrote', outPng)


if __name__ == '__main__':
    eng = sys.argv[1]
    main(eng, sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, '..', '..', 'overworld', 'featureCandidates.json'),
         sys.argv[3] if len(sys.argv) > 3 else None)
