"""Measure tall grass, details and objects on the vanilla Emerald + FireRed/LeafGreen routes (composition step 5).

So the generator's field sizes and detail budgets come from the games instead of guesses. For every route map:
  * tall-grass fields: components of tall grass, their sizes, shape, share of open ground, and how the path meets them;
  * a catalogue of every *detail* metatile: rare tiles that sit inside one kind of ground (not along an edge between
    two), or man-made pieces (fences, signs, posts), or tiles with a special behaviour (ash grass, puddles, berry
    soil...), with how often they occur, in which environments, how they cluster, and what they sit next to;
  * object events (trainers, item balls, Cut trees, Rock Smash rocks, Strength boulders, berry trees, NPCs), signs,
    hidden items, Secret Base spots and warps (caves, houses), per area and by what they stand beside.
Anchors are reported as *lift*: how much more often a detail sits within 2 tiles of an anchor (path, path bend, tall
grass, tree edge, water, rock, building, door, sign, map edge) than an ordinary open tile does. Lift > 1.5 = a real
anchor. Budgets are per 1,000 open (walkable) tiles, as median and middle half (p25–p75) per environment, so a square
can draw its own number from the range.

Usage: python3 tools/measure_details.py /path/to/pokeemerald-expansion [outdir]
Writes: <outdir>/detail_measurements.json, <outdir>/detail_report.md, <outdir>/details_*.png
"""
import json, re, struct, sys, os, collections, statistics as st
from PIL import Image, ImageDraw

PE = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/ext/pe'
OUTD = sys.argv[2] if len(sys.argv) > 2 else 'tools/out/details'
os.makedirs(OUTD, exist_ok=True)
_here = os.path.dirname(os.path.abspath(__file__))
_argv = sys.argv; sys.argv = [sys.argv[0], PE, OUTD]
_src = open(os.path.join(_here, 'build_template_atlas.py')).read()
os.chdir(os.path.dirname(_here))
exec(_src.split('MASS = {')[0])            # routes, class_grid(), biome_of(), render(), render_frlg(), behaviour*()
sys.argv = _argv

# ---- behaviour names (Emerald MB_* list order, FRLG MB_FRLG_* defines)
_mt = open(f'{PE}/include/constants/metatile_behaviors.h').read(); _body = _mt[_mt.index('{'):]
MBN, _i = {}, 0
for line in _body.splitlines():
    m = re.match(r'\s*MB_(\w+)\s*(?:=\s*(\w+))?,', line)
    if m:
        if m.group(2): _i = int(m.group(2), 0)
        MBN[_i] = m.group(1); _i += 1
MBF = {v: n[8:] for n, v in _FB.items()}
PLAIN = {'NORMAL', 'TALL_GRASS', 'LONG_GRASS', 'POND_WATER', 'DEEP_WATER', 'OCEAN_WATER', 'SEMI_DEEP_WATER', 'SAND',
         'JUMP_EAST', 'JUMP_WEST', 'JUMP_NORTH', 'JUMP_SOUTH', 'JUMP_SOUTHEAST', 'JUMP_SOUTHWEST', 'JUMP_NORTHEAST', 'JUMP_NORTHWEST',
         'WATERFALL', 'SHALLOW_WATER', 'INVALID', 'IMPASSABLE_EAST', 'IMPASSABLE_WEST', 'IMPASSABLE_NORTH', 'IMPASSABLE_SOUTH', 'CAVE'}
def bname(game, sec, m):
    try:
        if game == 'frlg': return MBF.get(behaviour_frlg(sec, m), '?')
        return MBN.get(behaviour('general', sec, m), '?')
    except Exception: return '?'

# ---- map.json for each route layout (events)
maps_by_layout = collections.defaultdict(list)
for d in sorted(os.listdir(f'{PE}/data/maps')):
    p = f'{PE}/data/maps/{d}/map.json'
    if os.path.exists(p):
        j = json.load(open(p)); maps_by_layout[j['layout']].append(j)
lay_id = {l['name']: l['id'] for l in json.load(open(f'{PE}/data/layouts/layouts.json'))['layouts'] if 'width' in l}

OPEN = set('GHPDQSsew')
DIRS4 = ((1, 0), (-1, 0), (0, 1), (0, -1))
def q(vals, p):
    if not vals: return None
    v = sorted(vals); k = (len(v) - 1)*p; f = int(k); c = min(f + 1, len(v) - 1)
    return round(v[f] + (v[c] - v[f])*(k - f), 2)
def rng(vals): return {'median': q(vals, 0.5), 'p25': q(vals, 0.25), 'p75': q(vals, 0.75), 'n': len(vals)}

ANCHORS = ['path', 'path bend', 'tall grass', 'tree edge', 'water', 'rock', 'building', 'door', 'sign', 'map edge']
per_map, catalog, obj_rows = [], {}, []
anchor_base = collections.Counter(); anchor_base_n = 0

for l in routes:
    game = l['_game']; W, H, cl, sec, mt = class_grid(l)
    env = biome_of(game, sec); maps = maps_by_layout.get(lay_id.get(l['name']), [])
    mj = maps[0] if maps else {'object_events': [], 'bg_events': [], 'warp_events': [], 'name': l['name']}
    raw = list(cl)                                   # keep X (man-made) visible: class_grid already marks it
    base = ['C' if c in 'v^<>K' else c for c in raw]
    openN = sum(1 for c in base if c in OPEN); meadowN = sum(1 for c in base if c in 'GH')
    if openN < 200: continue
    # anchor masks
    P = [c == 'P' for c in base]
    bend = [P[i] and any(P[i + d] for d in (-1, 1) if 0 <= (i % W) + d < W) and any(P[i + d*W] for d in (-1, 1) if 0 <= i//W + d < H) for i in range(W*H)]
    warps = {(w['x'], w['y']) for w in mj.get('warp_events', [])}
    signs = {(b['x'], b['y']) for b in mj.get('bg_events', []) if b.get('type') == 'sign'}
    def anchors_at(x, y, r=2):
        a = set()
        for yy in range(max(0, y - r), min(H, y + r + 1)):
            for xx in range(max(0, x - r), min(W, x + r + 1)):
                if (xx, yy) == (x, y): continue
                j = yy*W + xx; c = base[j]
                if c == 'P': a.add('path')
                if bend[j]: a.add('path bend')
                if c == 'H': a.add('tall grass')
                if c == 'T': a.add('tree edge')
                if c in 'WQ': a.add('water')
                if c == 'C': a.add('rock')
                if c == 'X': a.add('building')
                if (xx, yy) in warps: a.add('door')
                if (xx, yy) in signs: a.add('sign')
        if x < 4 or y < 4 or x >= W - 4 or y >= H - 4: a.add('map edge')
        return a
    # baseline: what an ordinary open tile is near (sampled every 3rd tile)
    for i in range(0, W*H, 3):
        if base[i] in 'GD':
            anchor_base.update(anchors_at(i % W, i//W)); anchor_base_n += 1
    # ---- tall-grass fields
    seen = [False]*(W*H); fields = []
    for i0 in range(W*H):
        if base[i0] != 'H' or seen[i0]: continue
        comp, stk = [], [i0]; seen[i0] = True
        while stk:
            i = stk.pop(); comp.append(i); x, y = i % W, i//W
            for dx, dy in DIRS4:
                nx, ny = x + dx, y + dy
                if 0 <= nx < W and 0 <= ny < H and not seen[ny*W + nx] and base[ny*W + nx] == 'H':
                    seen[ny*W + nx] = True; stk.append(ny*W + nx)
        xs = [i % W for i in comp]; ys = [i//W for i in comp]
        bw, bh = max(xs) - min(xs) + 1, max(ys) - min(ys) + 1
        touchP = any(base[(i//W + dy)*W + i % W + dx] == 'P' for i in comp for dx in range(-2, 3) for dy in range(-2, 3) if 0 <= i % W + dx < W and 0 <= i//W + dy < H)   # within 2 tiles
        fields.append({'size': len(comp), 'fill': round(len(comp)/(bw*bh), 2), 'aspect': round(max(bw, bh)/min(bw, bh), 2), 'touchesPath': touchP})
    big = [f for f in fields if f['size'] >= 4]
    # ---- detail metatiles: per tile, a key; record clusters of the same key
    seen = [False]*(W*H); keyTiles = collections.Counter(); keyClusters = collections.Counter()
    for i0 in range(W*H):
        if seen[i0]: continue
        m0 = mt[i0]; prim = (m0 < 512) if game == 'emerald' else (m0 < 640)
        key = f"{'E' if game == 'emerald' else 'F'}:{'general' if prim else sec}:{m0}"
        comp, stk = [], [i0]; seen[i0] = True
        while stk:
            i = stk.pop(); comp.append(i); x, y = i % W, i//W
            for dx, dy in DIRS4:
                nx, ny = x + dx, y + dy
                if 0 <= nx < W and 0 <= ny < H and not seen[ny*W + nx] and mt[ny*W + nx] == m0:
                    seen[ny*W + nx] = True; stk.append(ny*W + nx)
        e = catalog.setdefault(key, {'key': key, 'game': game, 'sec': 'general' if prim else sec, 'renderSec': sec, 'm': m0, 'cls': collections.Counter(),
                                     'tiles': 0, 'maps': set(), 'envs': collections.Counter(), 'clusters': [], 'ring': collections.Counter(),
                                     'ringMix': [], 'anch': collections.Counter(), 'behaviour': bname(game, sec, m0)})
        e['tiles'] += len(comp); e['maps'].add(l['name']); e.setdefault('bySec', collections.Counter())[sec] += len(comp); e['envs'][env] += len(comp); e['cls'][base[comp[0]]] += len(comp)
        e['clusters'].append(len(comp)); keyTiles[key] += len(comp); keyClusters[key] += 1
        ring = collections.Counter(); cs = set(comp)
        for i in comp:
            x, y = i % W, i//W
            for dx, dy in DIRS4:
                nx, ny = x + dx, y + dy
                if 0 <= nx < W and 0 <= ny < H and ny*W + nx not in cs: ring[base[ny*W + nx]] += 1
        e['ring'].update(ring)
        if ring: e['ringMix'].append(ring.most_common(1)[0][1]/sum(ring.values()))
        if len(e['clusters']) <= 400:              # anchors from the first 400 clusters of each key is plenty
            cx, cy = comp[0] % W, comp[0]//W; e['anch'].update(anchors_at(cx, cy)); e.setdefault('anchN', 0); e['anchN'] += 1
    # ---- events
    objs = collections.Counter(); objAnch = collections.defaultdict(collections.Counter)
    def okind(o):
        g = o['graphics_id']; tt = o.get('trainer_type', '')
        if 'CUTTABLE_TREE' in g: return 'Cut tree'
        if 'BREAKABLE_ROCK' in g: return 'Rock Smash rock'
        if 'PUSHABLE_BOULDER' in g: return 'Strength boulder'
        if 'BERRY_TREE' in g: return 'berry tree'
        if 'ITEM_BALL' in g: return 'item ball'
        if tt and tt != 'TRAINER_TYPE_NONE': return 'trainer'
        return 'NPC'
    for o in mj.get('object_events', []):
        try: x, y = int(o['x']), int(o['y'])
        except Exception: continue
        k = okind(o); objs[k] += 1; objAnch[k].update(anchors_at(x, y)); objAnch[k]['_n'] += 1
    for b in mj.get('bg_events', []):
        k = {'sign': 'sign', 'hidden_item': 'hidden item', 'secret_base': 'Secret Base spot'}.get(b.get('type'), b.get('type'))
        if k == 'sign' and 'RouteSign' in str(b.get('script', '')): k = 'route sign'
        x, y = int(b['x']), int(b['y']); objs[k] += 1
        a = anchors_at(x, y); a.discard('sign'); objAnch[k].update(a); objAnch[k]['_n'] += 1
    for w in mj.get('warp_events', []):
        dest = w.get('dest_map', ''); k = 'cave entrance' if any(s in dest for s in ('CAVE', 'TUNNEL', 'FALLS', 'MT_', 'TOWER', 'ROCK', 'MOUNTAIN', 'DEN', 'RUINS', 'CHAMBER', 'ISLAND_')) else 'building door'
        objs[k] += 1
    per_map.append({'map': l['name'].replace('_Layout', ''), 'game': game, 'env': env, 'W': W, 'H': H, 'open': openN, 'meadow': meadowN,
                    'tallShare': round(sum(f['size'] for f in fields)/max(1, meadowN), 3), 'fields': big, 'specks': len(fields) - len(big),
                    'objs': dict(objs), 'objAnch': {k: dict(v) for k, v in objAnch.items()}, 'keyTiles': keyTiles, 'keyClusters': keyClusters})

# ---- which catalogue entries are details
TOTAL = sum(m['W']*m['H'] for m in per_map)
# base textures: per game and secondary tileset, the metatiles that make up 10%+ of a ground class's tiles there
_bt = collections.defaultdict(collections.Counter)
for e in catalog.values():
    for sec_, n in e.get('bySec', {}).items(): _bt[(e['game'], sec_, e['cls'].most_common(1)[0][0])][e['key']] += n
BASE_TEX = {k for c in _bt.values() for k, n in c.items() if n >= 0.10*sum(c.values())}
def _img(e, sec_=None):
    try: return (render_frlg(sec_ or e['renderSec'], e['m']) if e['game'] == 'frlg' else render('general', sec_ or e['renderSec'], e['m'])).convert('RGB')
    except Exception: return None
_pal = collections.defaultdict(list)                        # open-ground base colours per game and tileset
for (g, sec_, c), cnt in _bt.items():
    if c not in 'GHPDQ': continue
    for k, n in cnt.items():
        if n < 0.10*sum(cnt.values()): continue
        im = _img(catalog[k], sec_)
        if im: _pal[(g, sec_)] += [col for _, col in sorted(im.getcolors(256) or [], reverse=True)[:4]]
def accent(e):
    im = _img(e)
    if not im: return 0
    px = list(im.getdata()); pal = _pal[(e['game'], e['renderSec'])] or [c for (g, _), v in _pal.items() if g == e['game'] for c in v]
    far = sum(1 for p in px if min((p[0] - c[0])**2 + (p[1] - c[1])**2 + (p[2] - c[2])**2 for c in pal) > 55**2)
    return far/len(px)
def is_detail(e):
    beh = e['behaviour']; special = beh not in PLAIN and beh != '?'
    medc = st.median(e['clusters']); mix = st.median(e['ringMix']) if e['ringMix'] else 0
    if e['cls'].most_common(1)[0][0] == 'X':        # a stand-alone piece (fence, post, sign), not part of a building
        ringX = e['ring'].get('X', 0)/max(1, sum(e['ring'].values()))
        return 'man-made' if len(e['maps']) >= 2 and ringX < 0.5 else None
    if special and e['tiles'] >= 3 and len(e['maps']) >= 2: return 'special behaviour'
    # a decoration sits in open ground (the tiles around it are mostly open ground), in small clusters, on 2+ maps,
    # and *looks different* from the ground: a good share of its pixels are colours the base textures don't have
    # (flower petals, leaves, stones). Edge pieces between grass, sand and path only mix base colours, so they fail.
    own = e['cls'].most_common(1)[0][0]
    if own in 'GPDHQ' and len(e['maps']) >= 2 and medc <= 12 and e['key'] not in BASE_TEX:
        ringOpen = sum(v for c, v in e['ring'].items() if c in 'GHPDQT')/max(1, sum(e['ring'].values()))   # trees stand on ground too
        if ringOpen >= 0.6: return 'decoration'
    return None
details = []
for e in catalog.values():
    kind = is_detail(e)
    if not kind: continue
    n = e.get('anchN', 0) or 1
    lift = {a: round((e['anch'][a]/n)/max(1e-6, anchor_base[a]/max(1, anchor_base_n)), 2) for a in ANCHORS}
    details.append({'key': e['key'], 'game': e['game'], 'sec': e['sec'], 'renderSec': e['renderSec'], 'm': e['m'], 'kind': kind, 'behaviour': e['behaviour'],
                    'tiles': e['tiles'], 'maps': len(e['maps']), 'mapList': sorted(e['maps'])[:6], 'envs': dict(e['envs'].most_common(4)),
                    'clusterMedian': st.median(e['clusters']), 'clusterMax': max(e['clusters']), 'ring': dict(e['ring'].most_common(3)),
                    'anchorLift': {a: v for a, v in sorted(lift.items(), key=lambda kv: -kv[1]) if v >= 1.5}})
details.sort(key=lambda d: (-d['maps'], -d['tiles']))

# ---- budgets per environment
envs = sorted({m['env'] for m in per_map})
def per1000(m, n): return round(n*1000/max(1, m['open']), 2)
budget = {}
OBJ_KINDS = ['trainer', 'item ball', 'hidden item', 'route sign', 'sign', 'Cut tree', 'Rock Smash rock', 'Strength boulder', 'berry tree', 'NPC', 'Secret Base spot', 'cave entrance', 'building door']
for env in envs + ['all']:
    ms = [m for m in per_map if env == 'all' or m['env'] == env]
    if not ms: continue
    b = {'maps': len(ms), 'tallShare': rng([m['tallShare'] for m in ms if m['meadow'] > 100]),
         'fieldsPer1000Meadow': rng([round(len(m['fields'])*1000/max(1, m['meadow']), 2) for m in ms if m['meadow'] > 100]),
         'fieldSize': rng([f['size'] for m in ms for f in m['fields']]), 'fieldFill': rng([f['fill'] for m in ms for f in m['fields']]),
         'fieldTouchesPath': round(sum(f['touchesPath'] for m in ms for f in m['fields'])/max(1, sum(len(m['fields']) for m in ms)), 2)}
    for k in OBJ_KINDS: b[k] = rng([per1000(m, m['objs'].get(k, 0)) for m in ms])
    budget[env] = b
# detail metatile density per environment (top decoration keys)
dens = {}
for d in details:
    for env, n in d['envs'].items():
        ms = [m for m in per_map if m['env'] == env]; openT = sum(m['open'] for m in ms) or 1
        dens.setdefault(d['key'], {})[env] = round(n*1000/openT, 2)
obj_anchor = collections.defaultdict(collections.Counter)
for m in per_map:
    for k, c in m['objAnch'].items(): obj_anchor[k].update(c)
obj_lift = {k: {a: round((c[a]/max(1, c['_n']))/max(1e-6, anchor_base[a]/max(1, anchor_base_n)), 2) for a in ANCHORS} for k, c in obj_anchor.items()}

# ---- families: hand-labelled decoration and man-made keys (tools/detail_families.json), special behaviours by name
FAM = {}
_ff = os.path.join(_here, 'detail_families.json')
if os.path.exists(_ff): FAM.update(json.load(open(_ff))['families'])
for d in details:
    if d['kind'] == 'special behaviour': FAM.setdefault(d['key'], 'behaviour: ' + d['behaviour'].lower().replace('_', ' '))
families = {}
for fam in sorted(set(FAM.values())):
    if fam.startswith('edge piece'): continue
    keys = [k for k, f in FAM.items() if f == fam and k in catalog]
    if not keys: continue
    anch = collections.Counter(); an = 0; sizes = []
    for k in keys: anch.update(catalog[k]['anch']); an += catalog[k].get('anchN', 0); sizes += catalog[k]['clusters']
    envs_ = collections.Counter()
    for k in keys: envs_.update(catalog[k]['envs'])
    fb = {}
    for env in sorted(envs_) + ['all']:
        ms = [m for m in per_map if env == 'all' or m['env'] == env]
        fb[env] = {'tiles': rng([per1000(m, sum(m['keyTiles'].get(k, 0) for k in keys)) for m in ms]),
                   'clusters': rng([per1000(m, sum(m['keyClusters'].get(k, 0) for k in keys)) for m in ms]),
                   'clustersWhere': rng([per1000(m, sum(m['keyClusters'].get(k, 0) for k in keys)) for m in ms if any(m['keyTiles'].get(k) for k in keys)]),
                   'mapsWithIt': sum(1 for m in ms if any(m['keyTiles'].get(k) for k in keys)), 'maps': len(ms)}
    families[fam] = {'keys': keys, 'tiles': sum(catalog[k]['tiles'] for k in keys), 'maps': len({mm for k in keys for mm in catalog[k]['maps']}),
                     'games': sorted({catalog[k]['game'] for k in keys}), 'envs': dict(envs_.most_common(5)), 'clusterSize': rng(sizes),
                     'anchorLift': {a: round((anch[a]/max(1, an))/max(1e-6, anchor_base[a]/max(1, anchor_base_n)), 2) for a in ANCHORS}, 'byEnv': fb}
for m in per_map: m['keyTiles'] = dict(m['keyTiles']); m['keyClusters'] = dict(m['keyClusters'])
json.dump({'families': families, 'maps': per_map, 'budgets': budget, 'details': details, 'detailDensity': dens, 'objectAnchorLift': obj_lift,
           'anchorBaseline': {a: round(anchor_base[a]/max(1, anchor_base_n), 3) for a in ANCHORS}},
          open(f'{OUTD}/detail_measurements.json', 'w'), indent=1, default=list)

# ---- contact sheets of the detail tiles (each with its catalogue number)
def tile_img(d):
    try:
        if d['game'] == 'frlg': return render_frlg(d['renderSec'], d['m'])
        return render('general', d['renderSec'], d['m'])
    except Exception:
        return Image.new('RGB', (16, 16), (255, 0, 255))
for kind in ('decoration', 'special behaviour', 'man-made'):
    items = [(n, d) for n, d in enumerate(details, 1) if d['kind'] == kind][:160]
    if not items: continue
    cols = 10; S = 48; im = Image.new('RGB', (cols*(S + 30), ((len(items) + cols - 1)//cols)*(S + 16)), (255, 255, 255)); dr = ImageDraw.Draw(im)
    for k, (n, d) in enumerate(items):
        x, y = (k % cols)*(S + 30), (k//cols)*(S + 16)
        im.paste(tile_img(d).convert('RGB').resize((S, S), Image.NEAREST), (x, y)); dr.text((x, y + S + 2), f"#{n} {d['game'][0].upper()}", fill=(200, 0, 0))
    im.save(f"{OUTD}/details_{kind.replace(' ', '_')}.png")

# ---- report
R = ['# Details, tall grass and objects measured on the vanilla routes (Emerald + FireRed/LeafGreen)', '',
     f'{len(per_map)} route maps ({sum(m["game"] == "emerald" for m in per_map)} Emerald, {sum(m["game"] == "frlg" for m in per_map)} FRLG), '
     f'{sum(m["open"] for m in per_map):,} open tiles. Generated by `tools/measure_details.py`; raw numbers in `detail_measurements.json`.', '',
     'Budgets are **per 1,000 open (walkable) tiles** — a 36×36 square of open ground is about 1,300 — given as median and middle half (p25–p75). '
     '**Lift** = how much more often something sits within 2 tiles of an anchor than an ordinary grass or sand tile does; above 1.5 counts as an anchor.', '',
     '## Tall grass', '', '| Environment | Maps | Tall grass share of meadow | Fields per 1,000 meadow tiles | Field size (tiles) | Fill of bounding box | Fields within 2 tiles of the path |',
     '|---|---|---|---|---|---|---|']
fmt = lambda r: '–' if not r or r['median'] is None else f"{r['median']} ({r['p25']}–{r['p75']})"
for env, b in budget.items():
    R.append(f"| {env} | {b['maps']} | {fmt(b['tallShare'])} | {fmt(b['fieldsPer1000Meadow'])} | {fmt(b['fieldSize'])} | {fmt(b['fieldFill'])} | {int(b['fieldTouchesPath']*100)}% |")
R += ['', '## Objects and events per 1,000 open tiles', '', '| Environment | ' + ' | '.join(OBJ_KINDS) + ' |', '|---|' + '---|'*len(OBJ_KINDS)]
for env, b in budget.items():
    R.append(f"| {env} | " + ' | '.join(fmt(b[k]) for k in OBJ_KINDS) + ' |')
R += ['', '### What objects and events stand beside (anchor lift)', '', '| Kind | Count | Anchors (lift ≥ 1.5) |', '|---|---|---|']
for k in OBJ_KINDS:
    c = obj_anchor.get(k)
    if not c: continue
    R.append(f"| {k} | {c['_n']} | " + ', '.join(f'{a} ×{v}' for a, v in sorted(obj_lift[k].items(), key=lambda kv: -kv[1]) if v >= 1.5) + ' |')
fams = collections.defaultdict(list)
for n, d in enumerate(details, 1):
    if d['kind'] == 'special behaviour': fams[d['behaviour']].append((n, d))
R += ['', f'## Tiles with a special behaviour, by family ({len(fams)} families)', '', 'Contact sheet: `details_special_behaviour.png` (numbers match the # column).', '',
      '| Behaviour | Tiles | Maps | Environments | Anchors (lift) | # on the contact sheet |', '|---|---|---|---|---|---|']
for beh, rows in sorted(fams.items(), key=lambda kv: -sum(d['tiles'] for _, d in kv[1])):
    envc = collections.Counter(); lift = collections.defaultdict(list)
    for _, d in rows:
        envc.update(d['envs'])
        for a, v in d['anchorLift'].items(): lift[a].append(v)
    mp = len({m for _, d in rows for m in d['mapList']})
    R.append(f"| {beh} | {sum(d['tiles'] for _, d in rows)} | {mp}+ | " + ', '.join(e for e, _ in envc.most_common(4)) + ' | ' +
             ', '.join(f'{a} ×{round(st.median(v), 1)}' for a, v in sorted(lift.items(), key=lambda kv: -len(kv[1]))[:3]) + ' | ' + ', '.join(str(n) for n, _ in rows[:12]) + ('…' if len(rows) > 12 else '') + ' |')
for kind, title in (('decoration', 'Decoration tiles'), ('man-made', 'Man-made pieces')):
    rows = [(n, d) for n, d in enumerate(details, 1) if d['kind'] == kind]
    R += ['', f'## {title} ({len(rows)})', '', f'Contact sheet: `details_{kind.replace(" ", "_")}.png` (numbers match the # column).', '',
          '| # | Game · tileset · metatile | Behaviour | Tiles | Maps | Environments | Cluster (median / max) | Anchors (lift) | Example maps |', '|---|---|---|---|---|---|---|---|---|']
    for n, d in rows[:160]:
        R.append(f"| {n} | {d['game']} · {d['sec']} · {d['m']} | {d['behaviour']} | {d['tiles']} | {d['maps']} | " + ', '.join(d['envs']) +
                 f" | {d['clusterMedian']} / {d['clusterMax']} | " + ', '.join(f'{a} ×{v}' for a, v in list(d['anchorLift'].items())[:4]) + ' | ' + ', '.join(m.replace('_Layout', '') for m in d['mapList'][:3]) + ' |')
R += ['', '## Detail families', '',
      'Decoration and man-made tiles were grouped into families by eye once (`tools/detail_families.json`); tiles with a special '
      'behaviour are grouped by that behaviour. Per 1,000 open tiles, over **all** maps of that environment (so a family that only some '
      'maps have shows a low median and a wider range). Clusters = separate patches.', '',
      '| Family | Games | Maps | Tiles | Cluster size (tiles) | Patches per 1,000 open tiles, on maps that have it | Main environments (maps with it / maps) | Anchors (lift ≥ 1.5) |', '|---|---|---|---|---|---|---|---|']
for fam, f in sorted(families.items(), key=lambda kv: -kv[1]['maps']):
    envtxt = ', '.join(f"{e} {f['byEnv'][e]['mapsWithIt']}/{f['byEnv'][e]['maps']}" for e in list(f['envs'])[:3])
    R.append(f"| **{fam}** | {', '.join(f['games'])} | {f['maps']} | {f['tiles']} | {fmt(f['clusterSize'])} | {fmt(f['byEnv']['all']['clustersWhere'])} | {envtxt} | " +
             ', '.join(f'{a} ×{v}' for a, v in sorted(f['anchorLift'].items(), key=lambda kv: -kv[1]) if v >= 1.5) + ' |')
# ---- what this means for one 36×36 square (about 1,300 open tiles; meadow share varies)
SQ = 1300
R += ['', '## What this means for one generated square', '',
      f'A 36×36 square has about {SQ:,} open tiles. Numbers below = the measured rate × {SQ:,} / 1,000, as median (middle half). '
      '**Chance** = share of maps in that environment that have the family at all — roll it per square, then use the count.', '',
      '### Tall grass per square', '', '| Environment | Share of meadow ground | Fields per 1,000 meadow tiles | Field size, tiles (2×2 blocks) |', '|---|---|---|---|']
for env, b in budget.items():
    fs_ = b['fieldSize']
    if fs_['median'] is None: continue
    R.append(f"| {env} | {fmt(b['tallShare'])} | {fmt(b['fieldsPer1000Meadow'])} | {fs_['median']} ({fs_['p25']}–{fs_['p75']}) ≈ {round(fs_['median']/4, 1)} blocks |")
R += ['', '### Details and objects per square (all environments)', '', '| Family | Chance a square has it | Patches if it does | Patch size (tiles) | Anchor to use |', '|---|---|---|---|---|']
for fam, f in sorted(families.items(), key=lambda kv: -kv[1]['maps']):
    a = f['byEnv']['all']; cw = a['clustersWhere']
    if cw['median'] is None: continue
    top = [k for k, v in sorted(f['anchorLift'].items(), key=lambda kv: -kv[1]) if v >= 1.5][:2]
    R.append(f"| {fam} | {round(a['mapsWithIt']/a['maps']*100)}% | {round(cw['median']*SQ/1000, 1)} ({round(cw['p25']*SQ/1000, 1)}–{round(cw['p75']*SQ/1000, 1)}) | {f['clusterSize']['median']} | {', '.join(top) or '–'} |")
for k in OBJ_KINDS:
    b = budget['all'][k]; ms_ = [m for m in per_map if m['objs'].get(k)]
    vals = [per1000(m, m['objs'][k]) for m in ms_]
    if not vals: continue
    R.append(f"| {k} (event) | {round(len(ms_)/len(per_map)*100)}% | {round(q(vals, .5)*SQ/1000, 1)} ({round(q(vals, .25)*SQ/1000, 1)}–{round(q(vals, .75)*SQ/1000, 1)}) | 1 | " +
             ', '.join([a for a, v in sorted(obj_lift.get(k, {}).items(), key=lambda kv: -kv[1]) if v >= 1.5][:2]) + ' |')
R += ['', '## Per map', '', '| Map | Game | Environment | Open tiles | Tall grass share | Fields (4+ tiles) | Specks | Objects and events |', '|---|---|---|---|---|---|---|---|']
for m in per_map:
    R.append(f"| {m['map']} | {m['game']} | {m['env']} | {m['open']} | {m['tallShare']} | {len(m['fields'])} | {m['specks']} | " + ', '.join(f'{k} {v}' for k, v in sorted(m['objs'].items())) + ' |')
open(f'{OUTD}/detail_report.md', 'w').write('\n'.join(R) + '\n')
print('maps', len(per_map), 'details', len(details), collections.Counter(d['kind'] for d in details), '→', OUTD)
