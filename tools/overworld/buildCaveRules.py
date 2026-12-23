"""Rules for cave floors (overworld/solver/cave.js): every look's tiles by the part they play, and the neighbour pairs Emerald's
own caves show between them, plus those the owner approved (overworld/approvedPairs.json, the sets each look names under "sets"). Written from the O4 knowledge base; ids are read off Emerald's maps, named by each look.

Usage: python3 tools/overworld/buildCaveRules.py      writes overworld/solver/rules-cave.json
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OVERWORLD = os.path.join(HERE, '..', '..', 'overworld')

# Parts of a wall, named by the side that is lower: S a front, W and E the sides, N the rim seen from behind; SW and SE a front's
# ends, NW and NE a rim's; inSE and inSW where a front meets a side from inside, inN where a rim does. Rims and their ends come as
# they stand over the low floor and over higher ground. Where a part has several tiles, the first that fits is used.
GRANITE = {'S': [537], 'SW': [536], 'SE': [538], 'W': [528], 'E': [530], 'inSE': [539], 'inSW': [540], 'inN': [547, 548], 'N': [521, 545],
           'NW': [520, 544], 'NE': [522, 546]}
# Scorched Slab's lake: corners and edges by the side the land is on, the open water, and the rim to the south of it
LAKE = {'NW': 649, 'N': 657, 'NE': 641, 'W': 650, 'E': 648, 'inNW': 658, 'inNE': 656, 'mid': 368, 'rim': 606, 'rimEnd': 583}
LOOKS = {
    # Granite Cave, Victory Road
    'granite': {'secondary': 'cave', 'low': 513, 'high': 529, 'top': 529, 'wall': GRANITE, 'stairs': 516, 'exit': [600, 601, 602], 'exitFloor': 519,
                'up': {'low': 573}, 'down': {'low': 575, 'high': 517}, 'rocks': [514, 515], 'music': 'MUS_PETALBURG_WOODS',
                # Victory Road's bridge, two tiles deep: its west end, its middle over the ground below, its east end
                'bridge': [[699, 700, 701], [707, 708, 709]], 'lake': LAKE},
    # Shoal Cave at low tide: Granite Cave's rock, with sand and pools of shallow water that end at a south wall
    'shoal': {'secondary': 'cave', 'low': 513, 'high': 529, 'top': 529, 'wall': GRANITE, 'stairs': 516, 'exit': [600, 601, 602], 'exitFloor': 519,
              'up': {'low': 573}, 'down': {'low': 575, 'high': 517}, 'rocks': [514, 515], 'music': 'MUS_MT_PYRE',
              'sand': [664, 665, 666, 672, 673, 674, 680, 681, 682], 'pool': [398, 422, 397, 415, 414, 413],
              # Shoal Cave at high tide: deep water in the shallows, row by row
              'deep': [420, 446, 419, 439, 368, 437, 412, 430, 411], 'lake': LAKE},
    # Cave of Origin, 1F: no stairs in it, so its floors are all on one level
    'origin': {'secondary': 'cave', 'low': 795, 'high': None, 'top': 819,
               'wall': {'S': [809], 'SW': [808], 'SE': [810], 'W': [800], 'E': [802], 'inSE': [796], 'inSW': [797], 'inN': [804], 'N': [818],
                        'NW': [792, 783], 'NE': [794, 791]},
               'stairs': None, 'exit': [824, 825, 826], 'exitFloor': 827, 'up': {'low': 828}, 'down': {'low': 829}, 'rocks': [], 'music': 'MUS_CAVE_OF_ORIGIN'},
}

# A mine in the Cave of Origin's rock, gems in its walls. Emerald has stairs in this rock (918) but no map uses them, and its
# bridges only ever meet Granite Cave's rock: the same arrangements, tile for tile, in this one (proposed() lists them).
LOOKS['gems'] = {**LOOKS['origin'], 'high': 819, 'stairs': 918, 'bridge': LOOKS['granite']['bridge'], 'rocks': [816], 'down': {'low': 829, 'high': 829},
                 'gems': {'800': [840, 846, 806], '802': [799, 845]}}
TWIN = {513: 795, 529: 819, 537: 809, 536: 808, 538: 810, 528: 800, 530: 802, 539: 796, 540: 797, 547: 804, 548: 804, 521: 818, 545: 818, 520: 792,
        544: 783, 522: 794, 546: 791, 516: 918, 517: 829}
# Magma Hideout's machines (engine/caveTiles), as rows of metatiles
with open(os.path.join(HERE, '..', '..', 'engine', 'caveTiles', 'metatiles.json'), encoding='utf-8') as _f:
    _new = {m['like']: m['id'] for m in json.load(_f)['metatiles']}
_water = {i: _new[i] for i in (649, 657, 641, 650, 648, 658, 656, 606)}      # its own copies, in this rock's palette
LOOKS['gems']['sets'], LOOKS['shoal']['sets'] = ['cave-mine', 'mine-machines'], ['pool-edges']
LOOKS['gems']['lake'] = {k: _water.get(i, i) for k, i in {**LAKE, 'rimEnd': 804}.items()}
MACHINES = {'drill, left': [[856, 857], [864, 865]], 'drill, right': [[858, 859], [866, 867]], 'console': [[896, 897], [904, 905], [912, 913]],
            'tank': [[877, 878], [885, 886], [893, 894]], 'console and tank': [[896, 897, 877, 878], [904, 905, 885, 886], [912, 913, 893, 894]],
            'control desk': [[872, 873, 874, 875, 875, 875, 878], [880, 881, 882, 883, 883, 883, 886], [888, 889, 890, 891, 891, 891, 894]]}
LOOKS['gems']['machines'] = [[[_new[i] for i in row] for row in m] for m in MACHINES.values()]
# a soft edge where deep water starts in the shallows, for Emerald's square one: its own arrangement, tile for tile
SOFT = {i: _new[i] for i in LOOKS['shoal']['deep'] if i in _new}
LOOKS['shoal']['deep'] = [SOFT.get(i, i) for i in LOOKS['shoal']['deep']]
TWIN.update({**_water, 583: 804, 368: 368})
CELLS = [[819, 0, 4], [829, 0, 4], [918, 0, 0]]


def proposed(kb):
    """The pairs with stairs, a bridge, a terrace's ladder or a lake that Emerald shows in Granite Cave's rock, in the mine's."""
    bridge = {i for row in LOOKS['granite']['bridge'] for i in row}
    new, twin = {516, 517} | bridge | set(_water) | {583}, {**TWIN, **{i: i for i in bridge}}
    out = {}
    for d in ('east', 'south'):
        have = {(a, b) for ctx in ('general', 'cave') for a, b, _ in kb['adjacency'][ctx][d]}
        pairs = {(twin[a], twin[b]) for a, b, _ in kb['adjacency']['cave'][d] if a in twin and b in twin and (a in new or b in new)}
        if d == 'south':
            pairs.add((TWIN[547], TWIN[544]))                      # a second wall behind the first, where the rock steps back
        out[d] = sorted(list(p) for p in pairs - have)
    return out


def poolPairs(kb):
    """The pairs Emerald shows at the square edge of deep water in a pool, for the soft edge."""
    keep = set(LOOKS['shoal']['pool']) | {368} | set(SOFT)
    return {d: sorted([SOFT.get(a, a), SOFT.get(b, b)] for a, b in {tuple(p[:2]) for ctx in ('general', 'cave') for p in kb['adjacency'][ctx][d]}
                      if a in keep and b in keep and (a in SOFT or b in SOFT)) for d in ('east', 'south')}


def machinePairs():
    """Every machine whole, as Magma Hideout sets it, with open floor all round."""
    out, low = {'east': set(), 'south': set()}, LOOKS['gems']['low']
    for rows in LOOKS['gems']['machines']:
        w = len(rows[0]) + 2
        g = [[low]*w, *[[low, *row, low] for row in rows], [low]*w]
        out['east'] |= {(r[x], r[x + 1]) for r in g for x in range(w - 1)}
        out['south'] |= {(a[x], b[x]) for a, b in zip(g, g[1:]) for x in range(w)}
    return {d: sorted(list(p) for p in v - {(low, low)}) for d, v in out.items()}


def approvedPairs(sec):
    with open(os.path.join(OVERWORLD, 'approvedPairs.json'), encoding='utf-8') as f:
        return [s for s in json.load(f)['sets'] if s['secondary'] == sec]


def idsOf(look):
    out = {look['low'], look['top'], look['exitFloor'], *look['exit'], *look['rocks'], *look['up'].values(), *look['down'].values(), *look.get('sand', []), *look.get('pool', []), *look.get('deep', []), *look.get('lake', {}).values(), *(i for row in look.get('bridge', []) for i in row)}
    out |= {i for part in look['wall'].values() for i in part} | {look['high'], look['stairs']} | {i for g in look.get('gems', {}).values() for i in g} | {i for m in look.get('machines', []) for row in m for i in row}
    return out - {None}


def build(kb):
    looks = {}
    for name, look in LOOKS.items():
        ids = idsOf(look)
        shown = {d: [p[:2] for ctx in ('general', look['secondary']) for p in kb['adjacency'][ctx][d]] + [p for s in approvedPairs(look['secondary']) if s['id'] in look.get('sets', []) for p in s[d]] for d in ('east', 'south')}
        pairs = {d: sorted([a, b] for a, b in shown[d] if a in ids and b in ids) for d in shown}
        looks[name] = {**look, **pairs}
    return {'format': 'poke-region-map-cave-rules/1', 'engine': kb['engine'], 'looks': looks}


def main():
    kb = json.load(open(os.path.join(OVERWORLD, 'metatileKb.json'), encoding='utf-8'))
    with open(os.path.join(OVERWORLD, 'solver', 'rules-cave.json'), 'w', encoding='utf-8') as f:
        json.dump(build(kb), f, separators=(',', ':'), sort_keys=True)
        f.write('\n')


if __name__ == '__main__':
    main()
