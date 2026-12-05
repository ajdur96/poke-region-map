"""Learn a real-tile model from Emerald's own routes, for the overworld preview (and later, export).

Every tile on the vanilla routes gets a class from its metatile behaviour, its collision and its colour:
  G grass/ground · P path/sand · H tall grass · T tree · C cliff/rock · W water · S stairs · s/e/w ledge (jump S/E/W)
Then, for each class, we count which real metatile Emerald uses given (a) which of the 8 neighbours share the class
and (b) the metatiles already placed to the west and north. The preview replays those counts row by row, falling back
to coarser keys when an exact context was never seen (and reports how often it had to).

Usage: python3 tools/build_tile_model.py /path/to/pokeemerald-expansion   (writes overworld/tileModel.js)
One model per secondary tileset in SETS (composition step 7): each learns General tiles from every route and its own
secondary tiles from the routes that use it. Petalburg stays the top-level model (its atlas holds General + Petalburg);
the others ship only the secondary tiles they use. Water is split: W sea (ocean, deep, currents) · O pond, river,
waterfall. Each set also gets its vanilla guess rate: the share of tiles on its own routes that the model can only
place from a coarse context (level 3+), replayed here in Python — the yardstick for our own maps.
"""
import json, os, re, struct, sys, base64, io, collections
from PIL import Image

PE = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/ext/pe'
OUT = sys.argv[2] if len(sys.argv) > 2 else 'overworld/tileModel.js'
PRIMARY, SECONDARY = 'general', 'petalburg'
STAIR_IDS = {175, 207, 232}

def pals(d):
    out = []
    for k in range(16):
        try: lines = open(f'{d}/palettes/{k:02d}.pal').read().split('\n')[3:19]
        except FileNotFoundError: lines = []
        out.append([tuple(int(v) for v in ln.split()[:3]) for ln in lines if ln.strip()] or [(0, 0, 0)]*16)
    return out

def tiles(d):
    im = Image.open(f'{d}/tiles.png'); w, h = im.size; px = im.load(); T = []
    for ty in range(h//8):
        for tx in range(w//8):
            T.append([[px[tx*8 + x, ty*8 + y] for x in range(8)] for y in range(8)])
    return T

_cache = {}
def tileset_pair(prim, sec):
    key = (prim, sec)
    if key in _cache: return _cache[key]
    P, S = f'{PE}/data/tilesets/primary/{prim}', f'{PE}/data/tilesets/secondary/{sec}'
    pal = pals(P)[:6] + pals(S)[6:]
    T = tiles(P); T += [[[0]*8]*8]*(512 - len(T)); T += tiles(S)
    mbP, mbS = open(f'{P}/metatiles.bin', 'rb').read(), open(f'{S}/metatiles.bin', 'rb').read()
    atP, atS = open(f'{P}/metatile_attributes.bin', 'rb').read(), open(f'{S}/metatile_attributes.bin', 'rb').read()
    _cache[key] = (pal, T, mbP, mbS, atP, atS)
    return _cache[key]

def render(prim, sec, m):
    pal, T, mbP, mbS, _, _ = tileset_pair(prim, sec)
    mb, k = (mbP, m) if m < 512 else (mbS, m - 512)
    im = Image.new('RGB', (16, 16), (0, 0, 0))
    if k*16 + 16 > len(mb): return im
    e = struct.unpack('<8H', mb[k*16:k*16 + 16])
    for layer in range(2):
        for q in range(4):
            v = e[layer*4 + q]; ti, hf, vf, pi = v & 0x3ff, v >> 10 & 1, v >> 11 & 1, v >> 12
            if ti >= len(T): continue
            t = T[ti]
            for y in range(8):
                for x in range(8):
                    c = t[7 - y if vf else y][7 - x if hf else x]
                    if c == 0 and layer: continue
                    im.putpixel(((q % 2)*8 + x, (q//2)*8 + y), pal[pi][c] if c < len(pal[pi]) else (0, 0, 0))
    return im

def behaviour(prim, sec, m):
    _, _, _, _, atP, atS = tileset_pair(prim, sec)
    at, k = (atP, m) if m < 512 else (atS, m - 512)
    return struct.unpack('<H', at[k*2:k*2 + 2])[0] & 0xFF if k*2 + 2 <= len(at) else 0

src = open(f'{PE}/include/constants/metatile_behaviors.h').read()
MB = re.findall(r'^\s*(MB_[A-Z0-9_]+)', src[src.index('enum'):], re.M)
MBI = {n: i for i, n in enumerate(MB)}
WATER_MB = {i for n, i in MBI.items() if 'WATER' in n and 'SHALLOW' not in n and 'PUDDLE' not in n} | {MBI.get('MB_WATERFALL', -1)}
WATER_MB |= {i for n, i in MBI.items() if n.endswith('_CURRENT')}
SAND_MB = {MBI.get(n, -1) for n in ('MB_SAND', 'MB_DEEP_SAND', 'MB_FOOTPRINTS')}
SEA_MB = {i for n, i in MBI.items() if n in ('MB_OCEAN_WATER', 'MB_DEEP_WATER', 'MB_INTERIOR_DEEP_WATER', 'MB_SOOTOPOLIS_DEEP_WATER', 'MB_NO_SURFACING', 'MB_SEMI_DEEP_WATER') or n.endswith('_CURRENT')}
TALL = {MBI['MB_TALL_GRASS'], MBI['MB_LONG_GRASS']}
LEDGE = {MBI['MB_JUMP_SOUTH']:'s', MBI['MB_JUMP_EAST']:'e', MBI['MB_JUMP_WEST']:'w'}

_cls = {}
def classify(prim, sec, m, coll):
    key = (prim, sec, m, coll)
    if key in _cls: return _cls[key]
    b = behaviour(prim, sec, m)
    if (m & 0x3ff) in STAIR_IDS: c = 'S'
    elif b in LEDGE: c = LEDGE[b]
    elif b in WATER_MB: c = 'W' if b in SEA_MB else 'O'        # sea vs pond / river / waterfall
    elif b in TALL: c = 'H'
    elif b in SAND_MB and not coll: c = 'D'                    # sand: beaches, desert, footprints (step 7)
    elif b == MBI.get('MB_SHALLOW_WATER', -1): c = 'Q'         # shallow water you wade through
    else:
        im = render(prim, sec, m); px = list(im.getdata()); n = len(px)
        r = sum(p[0] for p in px)/n; g = sum(p[1] for p in px)/n; bl = sum(p[2] for p in px)/n
        if coll: c = 'T' if g > r + 12 and g > bl else 'C'
        else: c = 'P' if (r > g - 8 and r - bl > 40) else 'G'
    _cls[key] = c
    return c

_fit = {}
def fits_class(prim, sec, m, c):
    """Only natural-looking pieces may stand in for a class: e.g. no roof, sign or pavement tile as 'cliff' or 'grass'."""
    key = (prim, sec, m, c)
    if key in _fit: return _fit[key]
    px = list(render(prim, sec, m).getdata()); n = len(px)
    r = sum(p[0] for p in px)/n; g = sum(p[1] for p in px)/n; b = sum(p[2] for p in px)/n
    blue = sum(1 for p in px if p[2] > p[0] + 30 and p[2] > p[1])/n          # share of water-blue pixels
    red = sum(1 for p in px if p[0] > 180 and p[1] < 110 and p[2] < 110)/n   # roofs, signs
    grey = sum(1 for p in px if abs(p[0] - p[1]) < 14 and abs(p[1] - p[2]) < 14 and p[0] > 120)/n   # pavement, metal
    ok = True
    if c == 'G': ok = g >= r and blue < 0.15 and red < 0.05 and grey < 0.25
    elif c in 'PD': ok = blue < 0.15 and red < 0.05 and grey < 0.3
    elif c == 'C': ok = blue < 0.12 and red < 0.05 and grey < 0.35
    elif c == 'T': ok = blue < 0.1 and red < 0.05
    elif c == 'H': ok = blue < 0.1
    _fit[key] = ok
    return ok

layouts = [l for l in json.load(open(f'{PE}/data/layouts/layouts.json'))['layouts'] if 'width' in l]
routes = [l for l in layouts if re.fullmatch(r'Route1\d\d_Layout', l['name']) and l['primary_tileset'] == 'gTileset_General']
def learn(S):
    counts = [collections.defaultdict(collections.Counter) for _ in range(5)]; used = set(); grids = []
    for l in routes:
        W, H = l['width'], l['height']; b = struct.unpack(f'<{W*H}H', open(f"{PE}/{l['blockdata_filepath']}", 'rb').read())
        prim = l['primary_tileset'].replace('gTileset_', '').lower(); sec = l['secondary_tileset'].replace('gTileset_', '').lower()
        own = sec == S
        if S != 'petalburg' and not own: continue      # other sets learn only from their own routes, so their own look wins;
        ids = [v & 0x3ff for v in b]                    # anything they never saw falls back to the Petalburg model at run time
        cl = [classify(prim, sec, v & 0x3ff, (v >> 10) & 3 != 0) for v in b]
        if own: grids.append((l['name'], W, H, cl))
        ok = lambda q: q >= 0 and (q < 512 or own)
        for y in range(H):
            for x in range(W):
                i = y*W + x; m = ids[i]
                if not ok(m): continue                                 # General everywhere, secondary only on its own routes
                c = cl[i]
                if not fits_class(prim, sec, m, c): continue          # keep man-made or off-colour pieces out of the pool
                mask = 0; bit = 0
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        if dx == 0 and dy == 0: continue
                        nx, ny = x + dx, y + dy
                        same = True if not (0 <= nx < W and 0 <= ny < H) else cl[ny*W + nx] == c
                        mask |= (1 if same else 0) << bit; bit += 1
                wid = ids[i - 1] if x > 0 else -1; nid = ids[i - W] if y > 0 else -1
                if ok(wid) and ok(nid): counts[0][f'{c}{mask}|{wid}|{nid}'][m] += 1
                if ok(wid): counts[1][f'{c}{mask}|{wid}|'][m] += 1
                if ok(nid): counts[2][f'{c}{mask}||{nid}'][m] += 1
                counts[3][f'{c}{mask}'][m] += 1
                counts[4][c][m] += 1
                used.add(m)
    classIds = {c: [m for m, _ in ctr.most_common()] for c, ctr in counts[4].items()}   # every metatile seen for each class
    model = []
    for lv, tab in enumerate(counts):
        keep = {}
        for k, ctr in tab.items():
            tot = sum(ctr.values())
            if lv < 3 and tot < 2: continue      # rare exact contexts: the coarser levels cover them
            keep[k] = [[m, n] for m, n in ctr.most_common(4 if S == 'petalburg' else 3)]
        model.append(keep)
    return model, used, grids, classIds

def guess_rate(model, grids, fb=None):
    """Replay the placement (same keys as placeRealTiles) on the set's own routes: share of tiles placed from level 3+."""
    rates = {}
    for name, W, H, cl in grids:
        out = [0]*(W*H); coarse = 0
        for y in range(H):
            for x in range(W):
                i = y*W + x; c = cl[i]; mask = 0; bit = 0
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        if dx == 0 and dy == 0: continue
                        nx, ny = x + dx, y + dy
                        same = True if not (0 <= nx < W and 0 <= ny < H) else cl[ny*W + nx] == c
                        mask |= (1 if same else 0) << bit; bit += 1
                wid = out[i - 1] if x > 0 else -1; nid = out[i - W] if y > 0 else -1
                keys = [f'{c}{mask}|{wid}|{nid}', f'{c}{mask}|{wid}|', f'{c}{mask}||{nid}', f'{c}{mask}', c]
                lvl = 5; out[i] = 1
                for k in range(5):
                    e = model[k].get(keys[k]) or (fb[k].get(keys[k]) if fb else None)   # same fallback as placeRealTiles
                    if e: out[i] = e[0][0]; lvl = k; break
                if lvl >= 3: coarse += 1
        rates[name.replace('_Layout', '')] = round(coarse/(W*H), 3)
    v = sorted(rates.values())
    return {'routes': rates, 'median': v[len(v)//2] if v else None, 'max': v[-1] if v else None}

def atlas_url(img):
    buf = io.BytesIO(); img.save(buf, 'PNG', optimize=True); return 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode(), len(buf.getvalue())

# edge vocabulary (step 7): every 2×2 arrangement of tile classes on the vanilla routes and how often it occurs.
# Water kinds merge (sea/pond); anything our maps make that Emerald never does is an "odd edge" to clean up.
EDGE = collections.Counter()
for l in routes:
    W, H = l['width'], l['height']; b = struct.unpack(f"<{W*H}H", open(f"{PE}/{l['blockdata_filepath']}", 'rb').read())
    prim = l['primary_tileset'].replace('gTileset_', '').lower(); sec = l['secondary_tileset'].replace('gTileset_', '').lower()
    cl = [classify(prim, sec, v & 0x3ff, (v >> 10) & 3 != 0) for v in b]
    cl = ['W' if c == 'O' else c for c in cl]
    for y in range(H - 1):
        for x in range(W - 1):
            EDGE[cl[y*W + x] + cl[y*W + x + 1] + cl[(y + 1)*W + x] + cl[(y + 1)*W + x + 1]] += 1
print('edge vocabulary', len(EDGE), 'patterns from', len(routes), 'routes')
# 3×3 shape vocabulary (step 7, zero illegal tiles): every 3×3 arrangement of tile classes (pond and sea kept apart)
# on all outdoor maps drawn with our tilesets — a layout spot whose 3×3 shape Emerald never shows is reshaped
SHAPE3 = collections.Counter()
for l in [l for l in json.load(open(f'{PE}/data/layouts/layouts.json'))['layouts'] if 'width' in l and l['primary_tileset'] == 'gTileset_General'
          and l['secondary_tileset'].replace('gTileset_', '').lower() in ('petalburg', 'rustboro', 'fortree', 'mauville', 'lavaridge', 'fallarbor', 'mossdeep', 'dewford', 'slateport', 'lilycove')
          and os.path.exists(f"{PE}/{l['blockdata_filepath']}")]:
    W, H = l['width'], l['height']; b = struct.unpack(f"<{W*H}H", open(f"{PE}/{l['blockdata_filepath']}", 'rb').read())
    sec = l['secondary_tileset'].replace('gTileset_', '').lower()
    if sec not in ('petalburg', 'rustboro', 'fortree', 'mauville', 'lavaridge', 'fallarbor', 'mossdeep'): sec = 'petalburg' if any(v & 0x3ff >= 512 for v in b[:0]) else sec
    try: cl = [classify('general', sec, v & 0x3ff, (v >> 10) & 3 != 0) for v in b]
    except FileNotFoundError: continue
    for y in range(H - 2):
        for x in range(W - 2):
            SHAPE3[''.join(cl[(y + dy)*W + x + dx] for dy in range(3) for dx in range(3))] += 1
print('3x3 shape vocabulary', len(SHAPE3))
# adjacency rules (step 7, owner's idea): for every metatile, which metatiles Emerald puts to its east and below it,
# with counts, from every outdoor Emerald map (routes, towns, outdoor areas). General–General pairs come from all of
# them; pairs with a tileset's own tiles only from the maps that use that tileset. Placement only uses legal pairs.
SETS = ['petalburg', 'rustboro', 'fortree', 'mauville', 'lavaridge', 'fallarbor', 'mossdeep']
OUTDOOR = {'petalburg', 'rustboro', 'dewford', 'slateport', 'mauville', 'lavaridge', 'fallarbor', 'fortree', 'lilycove', 'mossdeep', 'sootopolis', 'pacifidlog', 'evergrande'}
outdoor = [l for l in json.load(open(f'{PE}/data/layouts/layouts.json'))['layouts'] if 'width' in l and l['primary_tileset'] == 'gTileset_General'
           and l['secondary_tileset'].replace('gTileset_', '').lower() in OUTDOOR and os.path.exists(f"{PE}/{l['blockdata_filepath']}")]
ADJ = {'all': [collections.defaultdict(collections.Counter), collections.defaultdict(collections.Counter)]}
IDCLS = collections.defaultdict(collections.Counter)
for l in outdoor:
    W, H = l['width'], l['height']; b = struct.unpack(f"<{W*H}H", open(f"{PE}/{l['blockdata_filepath']}", 'rb').read())
    sec = l['secondary_tileset'].replace('gTileset_', '').lower(); ids = [v & 0x3ff for v in b]
    for v in b:                                      # the class of every metatile seen outdoors (look-ahead needs it)
        m = v & 0x3ff
        if m >= 512 and sec not in SETS: continue    # tilesets we don't draw with
        IDCLS[('g' if m < 512 else sec, m)][classify('general', sec if m >= 512 else 'petalburg', m, (v >> 10) & 3 != 0)] += 1
    own = ADJ.setdefault(sec, [collections.defaultdict(collections.Counter), collections.defaultdict(collections.Counter)])
    for y in range(H):
        for x in range(W):
            a = ids[y*W + x]
            for d, (nx, ny) in enumerate(((x + 1, y), (x, y + 1))):
                if nx >= W or ny >= H: continue
                c = ids[ny*W + nx]
                (ADJ['all'] if a < 512 and c < 512 else own)[d][a][c] += 1
def pack(tabs):                                    # {"a": "b:n,b:n"} per direction (east, south)
    return [{str(a): ','.join(f'{c}:{n}' for c, n in ctr.most_common()) for a, ctr in t.items()} for t in tabs]
print('adjacency from', len(outdoor), 'outdoor maps;', sum(len(v) for t in ADJ['all'] for v in t.values()), 'General pairs')
cols = 32; sets = {}; main = None
for S in SETS:
    model, used, grids, classIds = learn(S); gr = guess_rate(model, grids, main['levels'] if main else None)
    if S == 'petalburg':
        nAt = 512 + 144; rows = (nAt + cols - 1)//cols
        atlas = Image.new('RGBA', (cols*16, rows*16), (0, 0, 0, 0))
        for m in range(nAt): atlas.paste(render(PRIMARY, S, m), ((m % cols)*16, (m//cols)*16))
        url, nb = atlas_url(atlas); main = {'cols': cols, 'atlas': url, 'levels': model, 'guess': gr, 'classIds': classIds}
        print(S, 'routes', len(grids), 'guess', gr['median'], gr['max'], 'atlas bytes', nb)
        continue
    secIds = sorted(m for m in used if m >= 512)                # only the secondary tiles this model can place
    rows = max(1, (len(secIds) + cols - 1)//cols); atlas = Image.new('RGBA', (cols*16, rows*16), (0, 0, 0, 0))
    for k, m in enumerate(secIds): atlas.paste(render(PRIMARY, S, m), ((k % cols)*16, (k//cols)*16))
    url, nb = atlas_url(atlas)
    sets[S] = {'levels': model, 'slots': {str(m): k for k, m in enumerate(secIds)}, 'atlas': url, 'guess': gr, 'classIds': classIds}
    print(S, 'routes', len(grids), 'guess', gr['median'], gr['max'], 'secondary tiles', len(secIds), 'atlas bytes', nb)
main['sets'] = sets
main['edge2'] = dict(EDGE)
main['shape3'] = ' '.join(k for k, n in SHAPE3.items())
main['adjGeneral'] = pack(ADJ['all']); main['adj'] = pack(ADJ.get('petalburg', [{}, {}]))
def idclasses(owner):                              # {class: [ids]} by each metatile's most common class outdoors
    out = collections.defaultdict(list)
    for (o, m), ctr in IDCLS.items():
        if o == owner: out[ctr.most_common(1)[0][0]].append(m)
    return dict(out)
main['idClassGeneral'] = idclasses('g'); main['idClass'] = idclasses('petalburg')
for k, v in sets.items(): v['idClass'] = idclasses(k)
for k, v in sets.items(): v['adj'] = pack(ADJ.get(k, [{}, {}]))
# guess-rate report: the vanilla yardstick per tileset (step 7)
import os
os.makedirs('docs/tile-report', exist_ok=True)
R = ['# Guess rate of the real-tile models on the vanilla routes', '',
     'Generated by `tools/build_tile_model.py`. For each tileset, the model replays its own vanilla routes and counts the share of tiles it '
     'could only place from a coarse context (level 3+: just the class and its 8 neighbours, or the class alone). These are in-sample numbers — '
     'the models learned from these same maps — so they are a floor, not a target. **Provisional pass rule:** a generated square passes '
     'when its guessed share is at or below the highest vanilla route of its tileset; the Forge reports both per window.', '',
     '| Tileset | Vanilla routes | Median | Highest | Per route |', '|---|---|---|---|---|']
for name, g in [('petalburg', main['guess'])] + [(k, v['guess']) for k, v in sets.items()]:
    R.append(f"| {name} | {len(g['routes'])} | {round(g['median']*100, 1)}% | {round(g['max']*100, 1)}% | " + ', '.join(f"{r} {round(v*100, 1)}%" for r, v in g['routes'].items()) + ' |')
open('docs/tile-report/guess_rate.md', 'w').write('\n'.join(R) + '\n')
js = ('// Generated by tools/build_tile_model.py from pokeemerald-expansion (General + secondary tilesets; graphics © Nintendo / Game Freak).\n'
      '// Real-tile models for the overworld preview: atlases + learned metatile choices, one per tileset. Do not edit by hand.\n'
      '(function (root){ root.OW_TILE_MODEL = ' + json.dumps(main, separators=(',', ':')) + '; })(typeof self !== "undefined" ? self : this);\n')
open(OUT, 'w').write(js)
print('js bytes', len(js))
print('class counts', collections.Counter(c for (p, s, m, co), c in _cls.items()))
