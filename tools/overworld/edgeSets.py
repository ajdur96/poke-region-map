"""O4: find the edge sets (the metatiles that draw the border between two fills) and name each one's scheme.

Everything is counted from vanilla maps; thresholds are listed below and reported in the KB.
  fill          a metatile seen at least FILL_MIN_INTERIOR times with all 8 neighbours the same metatile, or a
                periodic fill: a 2x2 block of ids that tiles a 4x4 window (Emerald's forest is one), labelled
                "tiling:a-b-c-d"; a cell is in it only where such a window covers it
  edge tile     a non-fill metatile whose fill neighbours (all 8 sides, over all its vanilla instances) are two fills
                A and B, each at least TOUCH_MIN_SHARE of them; it joins edge set {A, B}
  corners       for each corner (NW, NE, SW, SE), the fill most often among the 3 cells that share it with the tile
                ('A', 'B'; '.' when none is a fill); sides likewise for N, W, E, S
Scheme, from the signatures (Wang-tile terms):
  16-tile       corner-based: every core tile is fixed by its 4 corners (tiles that share corners also share sides,
                so they are variants). 16 = every A/B corner mix, 14 of them mixed.
  47-tile       blob: core tiles share corners but differ on a straight side, so all 8 neighbours are needed.
  rule-based    anything else: fewer than MIN_CORE tiles sit in one clear place (decorations, trees, objects that
                happen to touch two fills), or collision or elevation steps across the edge (cliffs, ledges), which
                a terrain mix alone can't place.
Core tiles are consistent (each corner's majority fill holds SIGNATURE_MIN_SHARE), touch a fill at all 4 corners and
show both fills; the scheme is named from them. The rest are kept as extras: they touch both fills but sit in no
single place in the edge.
"""
import collections

FILL_MIN_INTERIOR = 20
TOUCH_MIN_SHARE = 0.1
SIGNATURE_MIN_SHARE = 0.8      # a side's majority fill must hold this share, or the side is contradictory
EDGE_MIN_SEEN = 4
MIN_CORE = 4                   # fewer clear edge tiles than this is not a tile scheme
SIDES = [('NW', -1, -1), ('N', 0, -1), ('NE', 1, -1), ('W', -1, 0), ('E', 1, 0), ('SW', -1, 1), ('S', 0, 1), ('SE', 1, 1)]
CORNERS = ('NW', 'NE', 'SW', 'SE')
STRAIGHT = ('N', 'W', 'E', 'S')


def ctxOf(ids, sec, numPrimary):
    return 'general' if all(i < numPrimary for i in ids) else sec


def periodicBlocks(m):
    """Every 4x4 window that repeats one 2x2 block of 2+ ids, as (x, y, canonical block). The canonical block is the
    smallest of its 4 phases, so the same tiling found at any offset gets one name."""
    w, h, ids = m['w'], m['h'], m['ids']
    for y in range(h - 3):
        for x in range(w - 3):
            b = (ids[y*w + x], ids[y*w + x + 1], ids[(y + 1)*w + x], ids[(y + 1)*w + x + 1])
            if len(set(b)) < 2:
                continue
            if all(ids[(y + dy)*w + x + dx] == b[(dy % 2)*2 + dx % 2] for dy in range(4) for dx in range(4)):
                yield x, y, min(b, (b[1], b[0], b[3], b[2]), (b[2], b[3], b[0], b[1]), (b[3], b[2], b[1], b[0]))


def findFills(maps, numPrimary):
    """Plain fills (one id, all 8 neighbours the same) and periodic fills (a 2x2 tiling, like Emerald's forest),
    each seen at least FILL_MIN_INTERIOR times. A General fill counts over all maps; a secondary one per secondary."""
    plain, periodic = collections.defaultdict(collections.Counter), collections.defaultdict(collections.Counter)
    for m in maps:
        w, h, ids, sec = m['w'], m['h'], m['ids'], m['secondary']
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                a = ids[y*w + x]
                if all(ids[(y + dy)*w + x + dx] == a for _, dx, dy in SIDES):
                    plain[ctxOf([a], sec, numPrimary)][a] += 1
        for _, _, b in periodicBlocks(m):
            periodic[ctxOf(b, sec, numPrimary)][b] += 1
    keep = lambda cnt: sorted(a for a, n in cnt.items() if n >= FILL_MIN_INTERIOR)
    return ({ctx: keep(cnt) for ctx, cnt in plain.items()}, {ctx: keep(cnt) for ctx, cnt in periodic.items()})


def fillLabel(fill):
    return fill if isinstance(fill, int) else 'tiling:' + '-'.join(map(str, fill))


def labelCells(m, plain, periodic, numPrimary):
    """Per cell: the fill it belongs to (an id, or a periodic fill's label), or None for an edge or other cell."""
    sec, ids = m['secondary'], m['ids']
    plainSet = set(plain.get('general', [])) | set(plain.get(sec, []))
    perSet = set(periodic.get('general', [])) | set(periodic.get(sec, []))
    lab = [a if a in plainSet else None for a in ids]
    for x, y, b in periodicBlocks(m):
        if b in perSet:
            for dy in range(4):
                for dx in range(4):
                    lab[(y + dy)*m['w'] + x + dx] = fillLabel(b)
    return lab


def fillIds(label):
    return [label] if isinstance(label, int) else [int(v) for v in label.split(':')[1].split('-')]


def findEdgeSets(maps, numPrimary):
    """maps: iterable of dicts with w, h, cells (raw 16-bit block values) and secondary."""
    maps = [dict(m, ids=[v & 0x3FF for v in m['cells']]) for m in maps]
    plain, periodic = findFills(maps, numPrimary)

    # per (context, tile): the fill at each of its 4 corners (the fill among the 3 cells that share the corner with
    # it, when exactly one fill is there), the fill on each straight side, and how often collision or elevation
    # steps between the fills around it
    cornerFills = collections.defaultdict(lambda: {c: collections.Counter() for c in CORNERS})
    sideFills = collections.defaultdict(lambda: {s: collections.Counter() for s in STRAIGHT})
    seen, steps = collections.Counter(), collections.Counter()
    cornerCells = {'NW': ((-1, -1), (0, -1), (-1, 0)), 'NE': ((1, -1), (0, -1), (1, 0)),
                   'SW': ((-1, 1), (0, 1), (-1, 0)), 'SE': ((1, 1), (0, 1), (1, 0))}
    straight = {'N': (0, -1), 'W': (-1, 0), 'E': (1, 0), 'S': (0, 1)}
    for m in maps:
        w, h, c, sec, ids = m['w'], m['h'], m['cells'], m['secondary'], m['ids']
        lab = labelCells(m, plain, periodic, numPrimary)
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                if lab[y*w + x] is not None:
                    continue
                t = ids[y*w + x]
                got = {}
                for corner, cells in cornerCells.items():
                    f = {lab[(y + dy)*w + x + dx] for dx, dy in cells} - {None}
                    if len(f) == 1:
                        got[corner] = f.pop()
                sideGot = {}
                for side, (dx, dy) in straight.items():
                    k = (y + dy)*w + x + dx
                    if lab[k] is not None:
                        sideGot[side] = (lab[k], c[k])
                touchedIds = [t] + [i for f in list(got.values()) + [f for f, _ in sideGot.values()] for i in fillIds(f)]
                # General only when the tile and every fill it touches are General ids; else this map's secondary
                key = (ctxOf(touchedIds, sec, numPrimary), t)
                seen[key] += 1
                for corner, f in got.items():
                    cornerFills[key][corner][f] += 1
                levels = set()
                for side, (f, v) in sideGot.items():
                    sideFills[key][side][f] += 1
                    levels.add(((v >> 10) & 3, v >> 12))
                if len(levels) > 1:
                    steps[key] += 1

    sets = collections.defaultdict(list)                 # (ctx, A, B) -> [tile record]
    for key, corners in cornerFills.items():
        if seen[key] < EDGE_MIN_SEEN:
            continue
        total = collections.Counter()
        for cnt in corners.values():
            total.update(cnt)
        n = sum(total.values())
        touched = sorted((f for f, k in total.items() if k >= TOUCH_MIN_SHARE*n), key=str)
        if len(touched) != 2:
            continue
        a, b = touched

        def label(cnt):
            cnt = {f: k for f, k in cnt.items() if f in (a, b)}
            if not cnt:
                return '.', False
            f, k = max(cnt.items(), key=lambda kv: kv[1])
            return ('A' if f == a else 'B'), k < SIGNATURE_MIN_SHARE*sum(cnt.values())
        cl = [label(corners[c]) for c in CORNERS]
        sl = [label(sideFills[key][s]) for s in STRAIGHT]
        sets[(key[0], a, b)].append({'tile': key[1], 'corners': ''.join(x for x, _ in cl),
                                     'sides': ''.join(x for x, _ in sl),
                                     'contradictory': any(bad for _, bad in cl + sl),
                                     'stepShare': round(steps[key]/seen[key], 3), 'seen': seen[key]})
    out = []
    for (ctx, a, b), tiles in sorted(sets.items(), key=lambda kv: (kv[0][0], str(kv[0][1]), str(kv[0][2]))):
        scheme, why = nameScheme(tiles)
        out.append({'context': ctx, 'fills': [a, b], 'scheme': scheme, 'why': why,
                    'tiles': sorted((t for t in tiles if isCore(t)), key=lambda t: t['tile']),
                    'extras': sorted((t for t in tiles if not isCore(t)), key=lambda t: t['tile'])})
    params = {'fillMinInterior': FILL_MIN_INTERIOR, 'touchMinShare': TOUCH_MIN_SHARE,
              'signatureMinShare': SIGNATURE_MIN_SHARE, 'edgeMinSeen': EDGE_MIN_SEEN, 'minCore': MIN_CORE,
              'cornerOrder': list(CORNERS), 'sideOrder': list(STRAIGHT)}
    return {'params': params,
            'fills': {ctx: v for ctx, v in sorted(plain.items())},
            'periodicFills': {ctx: [fillLabel(b) for b in v] for ctx, v in sorted(periodic.items()) if v},
            'sets': out}


def isCore(t):
    """A tile that sits in one clear place in the edge: consistent, all 4 corners known, both fills at its corners."""
    return not t['contradictory'] and '.' not in t['corners'] and t['corners'] not in ('AAAA', 'BBBB')


def nameScheme(tiles):
    """Name the scheme from the core tiles; the rest (decorations that touch both fills) are listed as extras."""
    core = [t for t in tiles if isCore(t)]
    if len(core) < MIN_CORE:
        return 'rule-based', f'{len(core)} tiles sit in one clear place in the edge (need {MIN_CORE})'
    if any(t['stepShare'] >= 0.5 for t in core):
        return 'rule-based', 'collision or elevation steps across the edge'
    byCorner = collections.defaultdict(set)
    for t in core:
        byCorner[t['corners']].add(t['sides'])
    if all(len(v) == 1 for v in byCorner.values()):
        return '16-tile', f'{len(byCorner)} of 14 mixed corner cases drawn'
    return '47-tile', f'corners alone do not fix {sum(len(v) > 1 for v in byCorner.values())} cases'
