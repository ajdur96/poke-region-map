"""O4: the metatile knowledge base, extracted from the pinned engine (pokeemerald-expansion 1.17.2, EN-01).

Nothing here is invented (overworld-architecture > Rules for the implementer). Every fact comes from engine files:
  tilesets    data/tilesets/*/metatile_attributes.bin, include/constants/metatile_behaviors.h
  pairings    data/layouts/layouts.json (which primary/secondary pair each map draws with)
  adjacency   data/layouts/*/map.bin of every map drawn with the General primary, plus vanilla map connections
              (data/maps/*/map.json), read the way the game draws them
  cells       the collision and elevation each metatile carries in vanilla maps (they live in the map, not the
              metatile, so export sets them on purpose)
  pieces      rigid multi-tile pieces: groups of metatiles that, in every vanilla instance, sit next to one fixed
              partner (a house, the Center and Mart, a Secret Base tree). Mined from adjacency, not drawn by hand.
  edgeSets    the tiles that draw the border between two fills, each set named 16-tile, 47-tile or rule-based
              (tools/overworld/edgeSets.py says how)

Adjacency is stored for two directions only, east and south (OA-05 step 4: west and north are their reverse).
A pair is keyed by the tileset context it is legal in:
  "general"     both metatiles are General ids (< 512): the same art under every secondary, so legal everywhere
  "<secondary>" at least one id is a secondary id: that id means other art under another secondary
Seam pairs (across a vanilla map connection) are kept apart from in-map pairs. Where the two maps use different
secondaries only General pairs count: the game draws a neighbour's blocks with the current map's tilesets, so a
neighbour's secondary ids show the wrong art.

Usage: python3 tools/overworld/buildMetatileKb.py ENGINE_DIR [OUT]   (OUT default overworld/metatileKb.json)
Standard library only.
"""
import collections
import json
import os
import re
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'export'))
from exportMap import ENGINE_PIN  # noqa: E402
sys.path.insert(0, HERE)
import edgeSets  # noqa: E402

KB_FORMAT = 'poke-region-map-metatile-kb/1'
NUM_PRIMARY = 512                       # include/fieldmap.h NUM_METATILES_IN_PRIMARY
PRIMARY = 'gTileset_General'
OWN_ONLY = {'trickhousepuzzle': 'gTileset_Building'}      # tilesets of rooms drawn with another primary, not a tile of which they show: read the same way
LAYER_TYPES = {0: 'normal', 1: 'covered', 2: 'split'}   # include/global.fieldmap.h METATILE_LAYER_TYPE_*
PIECE_MIN_SEEN = 4                      # a forced partner must be seen at least this often to count
DIRS = {'east': (1, 0), 'south': (0, 1)}


def log(msg):
    print(f'[metatileKb] {msg}')


def behaviourNames(engine):
    """MB_* enum order from include/constants/metatile_behaviors.h, so behaviour numbers get their engine names."""
    src = open(os.path.join(engine, 'include/constants/metatile_behaviors.h')).read()
    body = src[src.index('{'):src.index('}')]
    names, i = {}, 0
    for line in body.splitlines():
        m = re.match(r'\s*MB_(\w+)\s*(?:=\s*(\w+))?\s*,', line)
        if m:
            if m.group(2):
                i = int(m.group(2), 0)
            names[i] = m.group(1)
            i += 1
    return names


def attributePaths(engine):
    """gMetatileAttributes_<Name> -> attribute file, from src/data/tilesets/metatiles.h."""
    src = open(os.path.join(engine, 'src/data/tilesets/metatiles.h')).read()
    return {m.group(1): m.group(2) for m in
            re.finditer(r'gMetatileAttributes_(\w+)\[\] = INCBIN_U16\("([^"]+)"\)', src)}


def tilesetKey(symbol):
    return symbol.replace('gTileset_', '').lower()


def readAttributes(engine, paths, symbol, behaviours):
    name = symbol.replace('gTileset_', '')
    raw = open(os.path.join(engine, paths[name]), 'rb').read()
    vals = struct.unpack(f'<{len(raw)//2}H', raw)
    out = []
    for v in vals:
        b, layer = v & 0xFF, v >> 12
        out.append({'behaviour': behaviours.get(b, f'UNKNOWN_{b}'), 'layer': LAYER_TYPES.get(layer, f'unknown_{layer}')})
    return out


def loadMaps(engine, layouts):
    """MAP_* constant -> (layout entry, connections) for every map drawn with the General primary, and the rooms of OWN_ONLY."""
    byId = {l['id']: l for l in layouts}
    maps = {}
    root = os.path.join(engine, 'data/maps')
    for d in sorted(os.listdir(root)):
        p = os.path.join(root, d, 'map.json')
        if not os.path.exists(p):
            continue
        m = json.load(open(p))
        lay = byId.get(m.get('layout'))
        if not lay or lay.get('primary_tileset') != OWN_ONLY.get(tilesetKey(lay['secondary_tileset']), PRIMARY) or 'blockdata_filepath' not in lay:
            continue
        bp = os.path.join(engine, lay['blockdata_filepath'])
        if not os.path.exists(bp):
            continue
        w, h = lay['width'], lay['height']
        cells = struct.unpack(f'<{w*h}H', open(bp, 'rb').read())
        if tilesetKey(lay['secondary_tileset']) in OWN_ONLY and any(v & 0x3FF < NUM_PRIMARY for v in cells):
            raise SystemExit(f'{m["name"]} draws with its primary tileset too')
        maps[m['id']] = {'name': m['name'], 'layout': lay['name'], 'secondary': tilesetKey(lay['secondary_tileset']),
                         'w': w, 'h': h, 'cells': cells, 'connections': m.get('connections') or []}
    return maps


def context(a, b, sec):
    return 'general' if a < NUM_PRIMARY and b < NUM_PRIMARY else sec


def buildKb(engine):
    behaviours = behaviourNames(engine)
    paths = attributePaths(engine)
    layouts = [l for l in json.load(open(os.path.join(engine, 'data/layouts/layouts.json')))['layouts'] if 'id' in l]
    maps = loadMaps(engine, layouts)
    log(f'{len(maps)} maps read')

    pairings = collections.defaultdict(list)
    for mid, m in sorted(maps.items()):
        pairings[m['secondary']].append({'map': mid, 'layout': m['layout'], 'width': m['w'], 'height': m['h']})

    tilesets = {'general': readAttributes(engine, paths, PRIMARY, behaviours)}
    for sec in pairings:
        sym = 'gTileset_' + next(l['secondary_tileset'] for l in layouts
                                 if l.get('primary_tileset') == OWN_ONLY.get(sec, PRIMARY) and tilesetKey(l['secondary_tileset']) == sec
                                 ).replace('gTileset_', '')
        if sym.replace('gTileset_', '') in paths:
            tilesets[sec] = readAttributes(engine, paths, sym, behaviours)

    inMap = collections.defaultdict(lambda: {d: collections.Counter() for d in DIRS})
    seam = collections.defaultdict(lambda: {d: collections.Counter() for d in DIRS})
    cellUse = collections.defaultdict(collections.Counter)     # (ctx, id) -> Counter((collision, elevation))
    for m in maps.values():
        w, h, c, sec = m['w'], m['h'], m['cells'], m['secondary']
        for y in range(h):
            for x in range(w):
                v = c[y*w + x]
                a = v & 0x3FF
                cellUse[(context(a, a, sec), a)][((v >> 10) & 3, v >> 12)] += 1
                for d, (dx, dy) in DIRS.items():
                    if x + dx < w and y + dy < h:
                        b = c[(y + dy)*w + x + dx] & 0x3FF
                        inMap[context(a, b, sec)][d][(a, b)] += 1

    seamMaps = 0
    for m in maps.values():
        for con in m['connections']:
            n = maps.get(con['map'])
            if not n:
                continue
            sameSecondary = n['secondary'] == m['secondary']
            off, d = con['offset'], con['direction']
            # take each seam from its west or north side only, so it is counted once
            if d == 'right':        # n sits east of m, shifted down by offset
                pairs = [(m['cells'][y*m['w'] + m['w'] - 1], n['cells'][(y - off)*n['w']])
                         for y in range(m['h']) if 0 <= y - off < n['h']]
                key = 'east'
            elif d == 'down':       # n sits south of m, shifted right by offset
                pairs = [(m['cells'][(m['h'] - 1)*m['w'] + x], n['cells'][x - off])
                         for x in range(m['w']) if 0 <= x - off < n['w']]
                key = 'south'
            else:
                continue
            seamMaps += 1
            for va, vb in pairs:
                a, b = va & 0x3FF, vb & 0x3FF
                if not sameSecondary and context(a, b, m['secondary']) != 'general':
                    continue
                seam[context(a, b, m['secondary'])][key][(a, b)] += 1
    log(f'{seamMaps} seams read')

    def packPairs(store):
        return {ctx: {d: [[a, b, n] for (a, b), n in sorted(cnt.items())] for d, cnt in dirs.items()}
                for ctx, dirs in sorted(store.items())}

    cells = collections.defaultdict(dict)
    for (ctx, a), cnt in sorted(cellUse.items()):
        cells[ctx][str(a)] = [[col, elev, n] for (col, elev), n in sorted(cnt.items())]

    return {
        'format': KB_FORMAT,
        'engine': ENGINE_PIN,
        'numPrimary': NUM_PRIMARY,
        'pieceMinSeen': PIECE_MIN_SEEN,
        'tilesets': tilesets,
        'pairings': dict(sorted(pairings.items())),
        'adjacency': packPairs(inMap),
        'seamAdjacency': packPairs(seam),
        'cells': dict(cells),
        'pieces': findPieces(inMap),
        'edgeSets': edgeSets.findEdgeSets([m for m in maps.values() if m['secondary'] not in OWN_ONLY], NUM_PRIMARY),
    }


def findPieces(inMap):
    """Rigid pieces per context. A secondary sees its own pairs plus the General ones; General pieces come from
    General pairs alone and are listed once, under "general"."""
    pieces = {'general': piecesFrom(inMap['general'], needSecondary=False)}
    for ctx, dirs in sorted(inMap.items()):
        if ctx != 'general':
            merged = {d: dirs[d] + inMap['general'][d] for d in DIRS}
            pieces[ctx] = piecesFrom(merged, needSecondary=True)
    return pieces


def piecesFrom(pairs, needSecondary):
    """Link a to b when every one of a's (>= PIECE_MIN_SEEN) neighbours on that side is b, and every one of b's
    neighbours on the facing side is a. A linked group whose offsets agree is a piece: [[id, dx, dy], ...]."""
    links = collections.defaultdict(list)       # id -> [(other, dx, dy)]
    for d, (dx, dy) in DIRS.items():
        fwd, back = collections.defaultdict(collections.Counter), collections.defaultdict(collections.Counter)
        for (a, b), n in pairs[d].items():
            fwd[a][b] += n
            back[b][a] += n
        for a, cnt in fwd.items():
            if len(cnt) != 1:
                continue
            (b, n), = cnt.items()
            if a == b or n < PIECE_MIN_SEEN or len(back[b]) != 1:
                continue
            links[a].append((b, dx, dy))
            links[b].append((a, -dx, -dy))
    seen, found = set(), []
    for start in sorted(links):
        if start in seen:
            continue
        pos, stack, ok = {start: (0, 0)}, [start], True
        while stack:
            a = stack.pop()
            for b, dx, dy in links[a]:
                p = (pos[a][0] + dx, pos[a][1] + dy)
                if b in pos:
                    ok = ok and pos[b] == p
                else:
                    pos[b] = p
                    stack.append(b)
        seen |= set(pos)
        if not ok or (needSecondary and not any(i >= NUM_PRIMARY for i in pos)):
            continue
        x0, y0 = min(p[0] for p in pos.values()), min(p[1] for p in pos.values())
        found.append(sorted([[i, p[0] - x0, p[1] - y0] for i, p in pos.items()], key=lambda t: (t[2], t[1])))
    return found


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    engine = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, '..', '..', 'overworld', 'metatileKb.json')
    kb = buildKb(engine)
    with open(out, 'w') as f:
        json.dump(kb, f, separators=(',', ':'), sort_keys=False)
        f.write('\n')
    log(f'wrote {out} ({os.path.getsize(out)//1024} KB)')
