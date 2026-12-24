"""Rules for cave floors (overworld/solver/cave.js): every look's tiles by the part they play, and the neighbour pairs Emerald's
own caves show between them, plus those the owner approved (overworld/approvedPairs.json, the sets each look names under "sets"). Written from the O4 knowledge base; ids are read off Emerald's maps, named by each look.

Usage: python3 tools/overworld/buildCaveRules.py      writes overworld/solver/rules-cave.json
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from buildSolverRules import CLIFF, LEDGE as GRASS_LEDGE  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
OVERWORLD = os.path.join(HERE, '..', '..', 'overworld')

# Parts of a wall, named by the side that is lower: S a front, W and E the sides, N the rim seen from behind; SW and SE a front's
# ends, NW and NE a rim's; inSE and inSW where a front meets a side from inside, inN where a rim does. Rims and their ends come as
# they stand over the low floor and over higher ground. Where a part has several tiles, the first that fits is used.
# walls with shallow water at their foot, as in Shoal Cave at high tide: taken where the dry ones don't fit
WET = {'S': [684], 'SW': [683], 'SE': [685], 'W': [675], 'E': [677]}
GRANITE = {'S': [537], 'SW': [536], 'SE': [538], 'W': [528], 'E': [530], 'inSE': [539], 'inSW': [540], 'inN': [547, 548], 'N': [521, 545],
           'NW': [520, 544], 'NE': [522, 546]}
# Scorched Slab's lake: corners and edges by the side the land is on, the open water, and the rim to the south of it
LAKE = {'NW': 649, 'N': 657, 'NE': 641, 'W': 650, 'E': 648, 'inNW': 658, 'inNE': 656, 'mid': 368, 'rim': 606, 'rimEnd': 583}
# Victory Road's lake, for one that leans on any wall or none: low ground comes right up to it. outSW and outSE stand beside the ground
# to the south as it steps up; lip is that ground's first row, right south of the water
SHORE = {'NW': 384, 'N': 393, 'NE': 385, 'W': 400, 'E': 402, 'inNW': 408, 'inNE': 410, 'outSW': 377, 'outSE': 376, 'mid': 368, 'lip': 580}
# Ledges, each jumped off one way: a row's west end, middle and east end, or a column's top, middle and bottom; the first that fits. corner is
# where a column turns into a row. Emerald draws both sides, but only its west-facing ones have ends on its maps
LEDGE = {'S': {'first': [588, 593], 'mid': 593, 'last': [589, 593]}, 'W': {'first': [848, 568], 'mid': 568, 'last': [850, 568], 'corner': 576},
         'E': {'first': [849, 569], 'mid': 569, 'last': [851, 569], 'corner': 577}}
LOOKS = {
    # Granite Cave, Victory Road
    'granite': {'secondary': 'cave', 'low': 513, 'high': 529, 'top': 529, 'wall': GRANITE, 'stairs': 516, 'exit': [600, 601, 602], 'exitFloor': 519,
                'up': {'low': 573}, 'down': {'low': 575, 'high': 517}, 'rocks': [514, 515], 'music': 'MUS_PETALBURG_WOODS',
                # Victory Road's bridge, two tiles deep: its west end, its middle over the ground below, its east end
                'bridge': [[699, 700, 701], [707, 708, 709]], 'lake': LAKE, 'shore': SHORE, 'ledge': LEDGE},
    # Shoal Cave at low tide: Granite Cave's rock, with sand and pools of shallow water that end at a south wall
    'shoal': {'secondary': 'cave', 'low': 513, 'high': 529, 'top': 529, 'wall': {k: v + WET.get(k, []) for k, v in GRANITE.items()}, 'stairs': 516, 'exit': [600, 601, 602], 'exitFloor': 519,
              'up': {'low': 573}, 'down': {'low': 575, 'high': 517}, 'rocks': [514, 515], 'music': 'MUS_MT_PYRE',
              'sand': [664, 665, 666, 672, 673, 674, 680, 681, 682], 'pool': [398, 422, 397, 415, 414, 413, 390, 406, 389],
              # Shoal Cave at high tide: deep water in the shallows, row by row
              'deep': [420, 446, 419, 439, 368, 437, 412, 430, 411], 'lake': LAKE, 'shore': SHORE, 'ledge': LEDGE},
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
    _added = json.load(_f)['metatiles']
_new = {m['like']: m['id'] for m in _added if 'under the fog' not in m['name']}
_water = {i: _new[i] for i in (649, 657, 641, 650, 648, 658, 656, 606)}      # its own copies, in this rock's palette
LOOKS['gems']['sets'], LOOKS['shoal']['sets'], LOOKS['granite']['sets'] = ['cave-mine', 'mine-machines', 'mine-shores'], ['pool-edges', 'pool-sides', 'lake-shores', 'ledge-ends'], ['lake-shores', 'ledge-ends']
# Victory Road's bridge turned to run north to south (engine/caveTiles): its west and east half over a wall, low ground and a terrace
for _name, _from in (('granite', 975), ('gems', 981)):
    LOOKS[_name]['bridgeNS'] = {part: [_from + 2*k, _from + 2*k + 1] for k, part in enumerate(('wall', 'mid', 'rim'))}
    LOOKS[_name]['bridgeNS']['lip'] = [545, 545] if _name == 'granite' else [987, 987]      # the terrace's own rim, where the planks end
    LOOKS[_name]['sets'] = [*LOOKS[_name]['sets'], 'bridge-north-south']
LOOKS['gems']['lake'] = {k: _water.get(i, i) for k, i in {**LAKE, 'rimEnd': 804}.items()}
LOOKS['gems']['shore'] = {**SHORE, 'lip': _new[580]}
MACHINES = {'drill, left': [[856, 857], [864, 865]], 'drill, right': [[858, 859], [866, 867]], 'console': [[896, 897], [904, 905], [912, 913]],
            'tank': [[877, 878], [885, 886], [893, 894]], 'console and tank': [[896, 897, 877, 878], [904, 905, 885, 886], [912, 913, 893, 894]],
            'control desk': [[872, 873, 874, 875, 875, 875, 878], [880, 881, 882, 883, 883, 883, 886], [888, 889, 890, 891, 891, 891, 894]]}
# Sealed Chamber's pool to dive in, against a south wall: its water, the rim right below it and the rim on either side of that
LOOKS['shoal']['dive'] = {'mid': 342, 'foot': 607, 'beside': 615, 'end': [548, 547]}
LOOKS['gems']['machines'] = [[[_new[i] for i in row] for row in m] for m in MACHINES.values()]
# a soft edge where deep water starts in the shallows, for Emerald's square one: its own arrangement, tile for tile
SOFT = {i: _new[i] for i in LOOKS['shoal']['deep'] if i in _new}
LOOKS['shoal']['deep'] = [SOFT.get(i, i) for i in LOOKS['shoal']['deep']]
COPY_OF = {'icecave': 'cave', 'volcanocave': 'cave'}
TWIN.update({**_water, 583: 804, 368: 368})
# An ice cave: Granite Cave's floors in the colours of Shoal Cave's ice room (engine/iceCave), a tileset of its own with the same ids. Its lake shore has icy
# rock (SHORE_ICE). A rink is slick ice, with floor's edges by the side the ice is on, a patch of snow to stop on and its rocks; thin ice cracks, then breaks
_ice = json.load(open(os.path.join(HERE, '..', '..', 'engine', 'iceCave', 'metatiles.json'), encoding='utf-8'))['metatiles']
SHORE_ICE = {m['like']: m['id'] for m in _ice if m['like'] in SHORE.values()}
RINK = {'ice': 909, 'E': 908, 'W': 910, 'S': 903, 'N': 911, 'patch': 655, 'rocks': [893, 894]}
LOOKS['ice'] = {**{k: v for k, v in LOOKS['granite'].items() if not k.startswith('bridge')}, 'secondary': 'icecave', 'shore': {k: SHORE_ICE.get(i, i) for k, i in SHORE.items()},
                'rink': RINK, 'thin': [1002, 1003], 'music': 'MUS_MT_PYRE', 'sets': ['lake-shores', 'ledge-ends', 'ice-cave']}
# what the ice room's own tiles are in the rest of the cave's rock, which looks the same here
ICE_TWIN = {631: 588, 639: 589, 647: 593, 867: 516, 887: 527, 888: 520, 889: 521, 890: 522, 891: 539, 892: 540, 895: 534, 896: 528, 897: 529, 898: 530, 901: 513, 902: 513,
            904: 536, 905: 537, 906: 538, 907: 574}
# A volcano: the same floors in Magma Hideout's red (engine/volcanoCave), with Terra Cave's lava in a basin of its own, tile for tile as Terra Cave has it (slantW, slantE: the rim's slants), and Magma Hideout's machines
LAVA = {368: 868, 649: 869, 657: 870, 641: 871, 650: 881, 648: 880, 658: 883, 656: 882, 606: 865}
LOOKS['volcano'] = {**LOOKS['granite'], 'secondary': 'volcanocave', 'lake': {**{k: LAVA.get(i, i) for k, i in LAKE.items()}, 'slantW': 866, 'slantE': 864}, 'lava': True,
                    'machines': [[[_new[i] for i in row] for row in m] for m in MACHINES.values()], 'sets': [*LOOKS['granite']['sets'], 'volcano-cave']}
CELLS = [[819, 0, 4], [829, 0, 4], [918, 0, 0]]


# The open top of a mountain (overworld/solver/summit.js), as Mt. Pyre's summit is drawn: General's cliff on grass and, as up..., over bare rock;
# 833 to 835 are the summit's edge against the sky, which is General's still water. The cave mouth is General's own, in a mound
PEAK = {'secondary': 'facility', 'grass': 1, 'tall': 13, 'flower': 4, 'rock': 113, 'sky': 161, 'stairs': [175, 207], 'music': 'MUS_ROUTE101',
        'ledge': GRASS_LEDGE,
        'face': {**CLIFF, 'wall': 169, 'foot': 145, 'backNW': 107, 'backN': 108, 'backNE': 109,
                 'skyNW': 833, 'skyNE': 835, 'edge': 834, 'rim': 2, 'rimW': 211, 'rimE': 212},
        'mound': [[1, 104, 105, 106, 1], [104, 115, 113, 117, 106], [112, 123, 100, 125, 114], [120, 121, 167, 145, 122]], 'door': [2, 3], 'lintel': 159}


# Emerald draws the rims at a cave's water over everything else, so fog would pass under them: on a floor with fog, engine/caveTiles' copies stand in
IN_FOG = {m['like']: m['id'] for m in _added if 'under the fog' in m['name']}
# The seabed under a sea cave (overworld/solver/seabed.js), as Underwater Route 124 is drawn: rock one wall high, dark sand and seaweed where a
# diver can't come up, and light sand where one can, with the dark sand's edges by the side of the light sand they stand on
SEABED = {'secondary': 'underwater', 'top': 531, 'dark': 681, 'light': 534, 'weed': 641, 'shade': {'N': 649, 'S': 633, 'W': 642, 'E': 640}, 'music': 'MUS_UNDERWATER',
          'wall': {'S': [644], 'SW': [645], 'SE': [646], 'E': [653], 'W': [654], 'N': [636], 'NW': [637], 'NE': [638], 'inSE': [518], 'inSW': [519], 'inNE': [547, 546], 'inNW': [546, 547]}}


# A deep forest (overworld/solver/forest.js), as Petalburg Woods is drawn: trees two tiles wide whose crowns stand over the tile behind them (crownTall over
# tall grass), fences either side of a dirt path at its gates, and General's pond, whose bank to the south belongs to the ground
WOODS = {'secondary': 'rustboro', 'grass': 1, 'tall': 13, 'path': 517, 'low': 329, 'gate': {'N': 515, 'S': 516}, 'ledge': GRASS_LEDGE, 'border': [468, 469, 476, 477],
         'tree': {'crown': [462, 463], 'crownTall': [454, 455], 'top': [468, 469], 'topW': 470, 'topE': 471, 'body': [476, 477], 'foot': [484, 485], 'footW': 486, 'footE': 487},
         'pond': {'fill': 161, 'n': 177, 'nw': 176, 'ne': 178, 'w': 184, 'e': 186, 'cnw': 192, 'cne': 194, 'bank': 2}, 'music': 'MUS_PETALBURG_WOODS'}


# A cemetery (overworld/solver/graves.js), as the inside of Mt. Pyre is drawn: gravestones on a tiled floor, darker right below a wall and along the floor's west side
GRAVES = {'secondary': 'facility', 'black': 513, 'floor': 742, 'shade': 743, 'grave': 750, 'graveShade': 806, 'pale': 749, 'steps': 734, 'beside': [744, 745], 'mat': [518, 519],
          'wall': {'plain': [751, 759], 'post': [740, 748], 'gapW': [746, 747]}, 'up': [[691, 692, 693], [699, 700, 701]], 'down': [[707, 708, 709], [715, 716, 717]], 'music': 'MUS_MT_PYRE'}


def named(secondary):
    """The ids of a tileset of this project's own, by the names engine/<set>/metatiles.json gives them."""
    with open(os.path.join(HERE, '..', '..', 'engine', secondary, 'metatiles.json'), encoding='utf-8') as f:
        return {m['name']: m['id'] for m in json.load(f)['metatiles']}


def chambers():
    """Ruins as FireRed's Tanoby chambers (overworld/solver/chambers.js, engine/tanobyChambers)."""
    n = named('tanobyChambers')
    tiles, worn = {}, {}
    for name, i in n.items():
        if name.startswith('wall '):
            key, _, extra = name[5:].replace('top ', '').partition(', ')
            if extra.startswith('worn'):
                worn.setdefault(tiles[key], []).append(i)
            else:
                tiles[key + ('dark' if extra else '')] = i
    caps = [{'mid': n[f"bricks' cap, {c}"], 'pillarTop': n[f"pillar's cap, {c}"], 'pillar': n[f'pillar, {c}'], 'west': n[f'cap, west end, {c}'], 'east': n[f'cap, east end, {c}']}
            for c in (k.split(', ')[1] for k in n if k.startswith('pillar, '))]
    return {'secondary': 'tanobychambers', 'floors': {k.partition('shadow ')[2]: i for k, i in n.items() if k.startswith('floor') and 'all' not in k} | {'0123': n['floor, all in shadow']},
            'tiles': {**tiles, 'worn': worn}, 'thin': [n['loose slab'], n['cracked slab']], 'down': n['ladder down'], 'up': n['ladder up'], 'out': n['way out'], 'outLight': n['way out, light'],
            'under': [n[f'shadow, {k}'] for k in ('west corner', 'west')] + [n['shadow under a pillar'], n['shadow, east'], n['shadow, east corner']],
            'corner': [n['north-west corner'], n['north-east corner']], 'side': [n['west edge'], n['east edge']], 'foot': [n['south-west corner'], n['south edge'], n['south-east corner']],
            'footWest': n['south edge, west'], 'bricks': [n['bricks, west end'], n['bricks'], n['bricks, east end']], 'caps': caps, 'black': n['black'], 'music': 'MUS_RG_SEVII_DUNGEON'}


def gather(v):
    """Every metatile id in a look."""
    for x in v.values() if isinstance(v, dict) else v if isinstance(v, list) else []:
        yield from [x] if isinstance(x, int) else gather(x)


def seabed(kb):
    ids = set(gather(SEABED))
    return {**SEABED, **{d: sorted([a, b] for a, b in {tuple(p[:2]) for p in kb['adjacency']['underwater'][d]} if a in ids and b in ids) for d in ('east', 'south')}}


def peak(kb):
    ids = set()

    def gather(v):
        for x in v.values() if isinstance(v, dict) else v if isinstance(v, list) else [v] if isinstance(v, int) else []:
            ids.add(x) if isinstance(x, int) else gather(x)
    gather({k: v for k, v in PEAK.items() if k != 'door'})
    return {**PEAK, **{d: sorted([a, b] for a, b in {tuple(p[:2]) for ctx in ('general', 'facility') for p in kb['adjacency'][ctx][d]} if a in ids and b in ids) for d in ('east', 'south')}}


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


# A pool or a lake on any side: tiles Emerald draws for just that, beside neighbours it never has a reason to set them by. Sand below and
# beside a pool that ends in it (its General tileset draws those corners, Shoal Cave has no such pool), a pool right up to one wall and not
# the next, and low ground or a rim south of Victory Road's water.
POOL_SIDES = {'east': [[530, 422], [530, 406], [422, 528], [406, 528], [673, 390], [389, 673]],
              'south': [[530, 677], [677, 530], [528, 675], [675, 528], [537, 415], [537, 413], [390, 673], [406, 673], [389, 673], [672, 422], [406, 672], [674, 422], [406, 674]]}
LAKE_SHORES = {'east': [[513, 580], [580, 513], [376, 580], [580, 377], [538, 580], [580, 536], [521, 583], [583, 521]],
               'south': [[400, 580], [402, 580], [368, 580], [376, 580], [377, 580], [580, 513], [400, 583], [402, 583], [368, 583]]}


LEDGE_ENDS = {'east': [[513, 849], [849, 513], [513, 851], [851, 513], [593, 577], [577, 513]],
              'south': [[850, 513], [851, 513], [513, 849], [849, 569], [569, 851], [851, 521], [536, 849], [537, 849], [538, 849], [569, 577], [577, 513]]}


def bridgePairs():
    """A bridge from a south front, over low ground, to a rim: its halves beside every wall, floor and rim that can stand there."""
    out = {'east': set(), 'south': set()}
    for name in ('granite', 'gems'):
        look, ns = LOOKS[name], LOOKS[name]['bridgeNS']
        for part, by in (('wall', look['wall']['S']), ('mid', [look['low']]), ('rim', look['wall']['N']), ('lip', look['wall']['N'])):
            west, east = ns[part]
            out['east'] |= {(west, east), *((i, west) for i in by), *((east, i) for i in by)}
            out['south'] |= {(i, i) for i in (west, east) if part != 'lip'}
        out['south'] |= {(look['high'], i) for i in ns['wall']} | {(ns['lip'][0], look['high'])} | {*zip(ns['wall'], ns['mid']), *zip(ns['mid'], ns['rim']), *zip(ns['rim'], ns['lip'])}
    return {d: sorted(list(p) for p in v) for d, v in out.items()}


def shorePairs(kb, sides):
    """Those of 'sides' that Emerald doesn't show."""
    have = {d: {(a, b) for ctx in ('general', 'cave') for a, b, _ in kb['adjacency'][ctx][d]} for d in sides}
    return {d: sorted(p for p in v if tuple(p) not in have[d]) for d, v in sides.items()}


def mineShores(kb):
    """Every pair with Victory Road's water, Emerald's and LAKE_SHORES, in the mine's rock."""
    out, wet = {}, set(SHORE.values()) - {SHORE['lip']}
    twin = {**TWIN, **{i: i for i in wet}, 580: _new[580], 606: _new[606]}
    for d in ('east', 'south'):
        have = {(a, b) for ctx in ('general', 'cave') for a, b, _ in kb['adjacency'][ctx][d]}
        out[d] = sorted(list(p) for p in {(twin[a], twin[b]) for a, b in have | {tuple(p) for p in LAKE_SHORES[d]}
                                          if a in twin and b in twin and {a, b} & (wet | {580})} - have)
    return out


def recoloured(kb, to, ids):
    """Every pair the Cave tileset's lakes and rims stand in, Emerald's and LAKE_SHORES, for the tiles 'to' puts in their place."""
    out = {}
    for d in ('east', 'south'):
        have = {(a, b) for ctx in ('general', 'cave') for a, b, _ in kb['adjacency'][ctx][d]}
        out[d] = {(to.get(a, a), to.get(b, b)) for a, b in have | {tuple(p) for p in LAKE_SHORES[d]} if a in ids and b in ids and (a in to or b in to)} - have
    return out


def icePairs(kb):
    """The ice room's pairs in the rock that looks the same, its ice and the edges of it beside any wall or floor Granite Cave's own floor stands by, and thin ice where floor may be."""
    look = LOOKS['granite']
    ids, out = idsOf({k: v for k, v in look.items() if not k.startswith('bridge')}), {}
    shore, low, rink, thin = recoloured(kb, SHORE_ICE, ids), look['low'], RINK, LOOKS['ice']['thin']
    loose = {rink['ice'], rink['patch'], *rink['rocks']}
    for d, (first, second) in {'east': ('E', 'W'), 'south': ('S', 'N')}.items():
        have = {(a, b) for ctx in ('general', 'cave') for a, b, _ in kb['adjacency'][ctx][d]}
        pairs = {(ICE_TWIN.get(a, a), ICE_TWIN.get(b, b)) for a, b in have if {a, b} & {*loose, *(rink[s] for s in 'NSWE')}} | shore[d]
        pairs |= {(a, b) for a in loose for b in loose}                                         # rocks and patches anywhere on it
        beside = {(a, b) for a, b in have if low in (a, b) and a in ids and b in ids}
        walls = {i for part in look['wall'].values() for i in part}
        for a, b in beside:
            for i in (rink['ice'], *thin, *(rink[s] for s in 'NSWE')):
                side = next((s for s in 'NSWE' if rink[s] == i), None)                          # an edge is floor on every side but the ice's
                if a == low and side != first and (b in walls or i != rink['ice']) and b not in look['rocks']:
                    pairs.add((i, b))
                if b == low and side != second and (a in walls or i != rink['ice']) and a not in look['rocks']:
                    pairs.add((a, i))
        edges = [rink[s] for s in 'NSWE']
        pairs |= {(a, b) for a in edges for b in edges if a != rink[first] and b != rink[second]} | {(rink[first], rink['ice']), (rink['ice'], rink[second])} | {(a, b) for a in thin for b in thin}
        out[d] = sorted(list(p) for p in pairs - have)
    return out


def sewerPairs():
    """What may stand beside what in the sewer tileset, told from the names of its tiles: walls and faces go on, ground and water are in shadow right of and below a wall, and
    water has a lip wherever ground is right beside it. Written without a look at overworld/solver/sewer.js, which it is there to check."""
    n, kind = named('sewer'), {}
    for name, i in n.items():
        base, *more = name.split(', ')
        ground = next((m[7:] for m in more if m.startswith('ground ')), '')
        dark = 'in shadow' in more or 'foot of a post' in more or 'stairs' in more
        if name.startswith('water, wall end') or name in ('way out, light', 'black') or base.startswith('stairs') or (base.startswith('wall') and base != 'wall top'):
            kind[i] = ('solid', name, '', True)
        else:
            kind[i] = ('water' if base == 'water' else 'ground', 'top' if 'wall top' in name else 'way out' if base == 'way out' else more[0] if base == 'floor' and more and more != ['in shadow'] else '', ground, dark)
    ends = {'wall end': 'ground ground', 'water, wall end': 'water water', 'water, wall end, ground W': 'ground water', 'water, wall end, ground E': 'water ground'}          # what stands west and east
    faces, belows = {'wall face'}, {'wall face below'}
    uprights = [{'wall post', 'wall post, wall goes on', 'wall side'}, {'wall post below', 'wall side'}]

    def beside(a, b):
        (k, v, lip, _), (m, u, lap, dark) = a, b
        if k == m == 'solid':
            for face, upright, up, light in ((faces, uprights[0], 0, 'way out, light'), (belows, uprights[1], 3, 'black')):
                step = lambda t: (int(t[-1]) - up, t[:-1]) if t.startswith('stairs') and 0 <= int(t[-1]) - up < 3 else None          # noqa: E731
                if (v in face | upright and u in face | upright and (v in face or u in face)) or (v in face | upright and step(u) and step(u)[0] == 0) or (step(v) and step(v)[0] == 2 and u in face | upright) \
                        or (step(v) and step(u) and step(u) == (step(v)[0] + 1, step(v)[1])) or (light in (v, u) and (v in face or u in face)):
                    return True
            return False
        if v in ends and m != 'solid':          # ground there may have the water's lip right beside it
            return dark and ('W' in lap) == (m == 'water' and v.endswith(('end', 'ground E')) and v != 'water, wall end') and (m == 'water' or ends[v].split()[1] == m)
        if u in ends and k != 'solid':
            return ('E' in lip) == (k == 'water' and u in ('wall end', 'water, wall end, ground W')) and (k == 'water' or ends[u].split()[0] == k)
        if k == 'solid':
            return dark and 'W' not in lap and v not in faces | belows and not v.startswith(('stairs', 'way out', 'black'))
        if m == 'solid':
            return 'E' not in lip and u not in faces | belows and not u.startswith(('stairs', 'way out', 'black'))
        return ('E' in lip) == (k == 'water' and m == 'ground') and ('W' in lap) == (k == 'ground' and m == 'water')

    def below(a, b):
        (k, v, lip, _), (m, u, lap, dark) = a, b
        if k == m == 'solid':
            if v.startswith('stairs') or u.startswith('stairs'):
                return v[:-1] == u[:-1] and int(u[-1]) == int(v[-1]) + 3
            return u in {'wall side': {'wall side', 'wall joint'}, 'wall joint': uprights[0] - {'wall side'}, **{e: uprights[0] - {'wall side'} for e in ends},
                         'wall post': {'wall post below'}, 'wall post, wall goes on': {'wall side'}, 'wall face': belows, 'way out, light': {'black'}}.get(v, ())
        if k == 'solid':          # out from under a wall
            if m == 'water':
                return dark and 'N' not in lap and u != 'top' and v in belows | {'wall post below'}
            return u == {'wall face below': '', 'wall post below': 'foot of a post', 'stairs up 3': 'stairs, west', 'stairs down 3': 'stairs, west', 'stairs up 4': '', 'stairs down 4': '', 'stairs up 5': 'stairs, east',
                         'stairs down 5': 'stairs, east'}.get(v) and dark
        if m == 'solid':
            if v == 'top' or u in faces or u[:-1] in ('stairs up ', 'stairs down '):
                return v == 'top' and (u in faces or u[-1] in '012')
            return u == 'way out, light' if v == 'way out' else (u in ends and u != 'wall end' if k == 'water' and 'S' not in lip else u in ends and u != 'water, wall end')
        return v not in ('top', 'way out') and ('S' in lip) == (k == 'water' and m == 'ground') and ('N' in lap) == (k == 'ground' and m == 'water') and not u.startswith(('foot', 'stairs'))

    # a floor's name keeps which side of the stairs it is on
    for name, i in n.items():
        if name.startswith('floor, stairs'):
            kind[i] = ('ground', name[7:], '', True)
    return {d: sorted([a, b] for a in kind for b in kind if rule(kind[a], kind[b])) for d, rule in (('east', beside), ('south', below))}


def chamberPairs():
    """What may stand beside what in the Tanoby tileset, told from the names of its tiles: walls go on where they have an arm, a face ends where its wall does,
    and floor is in shadow right of and below whatever casts one. Written without a look at overworld/solver/chambers.js, which it is there to check."""
    n, kind = named('tanobyChambers'), {}
    for name, i in n.items():
        base, dark = name.split(', worn')[0].replace(', in shadow', ''), 'in shadow' in name
        if name.startswith('floor'):
            kind[i] = ('floor', '0123' if 'all' in name else name.partition('shadow ')[2])
        elif base == 'wall top NS':
            kind[i] = ('along', '')
        elif base.startswith('wall top'):
            kind[i] = ('top', base[9:] + ('!' if dark else ''))
        elif base.startswith('wall face'):
            kind[i] = ('face', base[9:])
        elif name.startswith('shadow'):
            kind[i] = ('under', name)
        elif name in ('hole', 'ladder down', 'ladder up', 'way out', 'loose slab', 'cracked slab'):
            kind[i] = ('floor', '')
    casts = lambda k, v: k in ('along', 'face') or (k == 'top' and ('N' in v or ('S' in v and 'E' not in v)))    # noqa: E731

    def beside(a, b):
        (k, v), (m, u) = a, b
        if 'under' in (k, m):
            order = ['west corner', 'west', None, 'east', 'east corner']
            at = lambda t: order.index(t[8:]) if t[8:] in order else 2                                             # noqa: E731
            if k == m:
                return (at(v), at(u)) in ((0, 1), (1, 2), (2, 3), (3, 1), (3, 4))
            return (k, at(u) if m == 'under' else at(v)) in (('along', 3), ('under', 1))
        if m == 'floor':
            if k == 'floor':
                return u != '0123' and '2' not in u
            return u != '0123' and ('2' in u) == casts(k, v) and not (k == 'top' and 'E' in v) and not (k == 'face' and v in ('', 'E'))
        if m == 'top' and k in ('floor', 'along', 'face'):
            return k == 'floor' and 'W' not in u and '!' not in u
        if k == 'top':
            return m == 'top' and 'E' in v and 'W' in u and ('!' in u or not (casts(k, v) and u in ('EW', 'W'))) and not ('!' in u and not casts(k, v))
        if m == 'face':
            return u in ('', 'W') if k in ('along',) or (k == 'face' and v in ('', 'E')) else k == 'floor' and u in ('E', 'N')
        return m == 'along' and (k == 'floor' or (k == 'face' and v in ('', 'E')))

    def below(a, b):
        (k, v), (m, u) = a, b
        if m == 'under':
            return False
        if k == 'top':
            return m == 'along' if 'S' in v else m == 'face' and u == ('' if 'E' in v and 'W' in v else 'E' if 'E' in v else 'W' if 'W' in v else 'N')
        if k == 'along':
            return m == 'along' or (m == 'top' and 'N' in u)
        if m == 'floor':
            return u == '0123' or ('1' in u) == (k == 'face')
        return m == 'top' and 'N' not in u and k in ('floor', 'under')

    out = {'east': {(a, b) for a in kind for b in kind if beside(kind[a], kind[b])}, 'south': {(a, b) for a in kind for b in kind if below(kind[a], kind[b])}}
    # the outer walls: bricks to the north, plain edges on the other sides
    of = lambda *ks: [i for i, (k, v) in kind.items() if k in ks]                                                 # noqa: E731
    inner, west, east = of('floor', 'top', 'face', 'along'), n['west edge'], n['east edge']
    out['east'] |= {(west, i) for i in inner if kind[i] == ('floor', '0123') or (kind[i][0] == 'top' and 'W' in kind[i][1] and ('!' in kind[i][1] or kind[i][1] not in ('EW', 'W'))) or kind[i] in (('face', ''), ('face', 'W'))}
    out['east'] |= {(i, east) for i in inner if kind[i][0] == 'floor' or (kind[i][0] == 'top' and 'E' in kind[i][1]) or kind[i] in (('face', ''), ('face', 'E'))}
    out['east'] |= {(west, n['shadow, west corner']), (n['shadow, east corner'], east), (n['south-west corner'], n['south edge, west']), (n['south edge, west'], n['south edge']), (n['south edge'], n['south edge']),
                    (n['south edge'], n['south-east corner']), (n['south edge'], n['way out, light']), (n['way out, light'], n['south edge']), (n['south edge, west'], n['way out, light']), (n['way out, light'], n['south-east corner']),
                    (west, n['bricks, west end']), (n['bricks, west end'], n['bricks']), (n['bricks'], n['bricks, east end']), (n['bricks, east end'], east)}
    out['south'] |= {(n['north-west corner'], west), (n['north-east corner'], east), (west, west), (east, east), (west, n['south-west corner']), (east, n['south-east corner']), (n['way out'], n['way out, light'])}
    out['south'] |= {(i, n['south edge']) for i in of('floor', 'along') if i != n['way out']} | {(n['floor, all in shadow'], n['south edge, west'])}
    out['south'] |= {(n['bricks'], n[f'shadow, {k}']) for k in ('west', 'east')} | {(n['bricks, west end'], n['shadow, west corner']), (n['bricks, east end'], n['shadow, east corner'])}
    for c in (k.split(', ')[1] for k in n if k.startswith('pillar, ')):
        mid, top, pillar, w, e = (n[f'{k}, {c}'] for k in ("bricks' cap", "pillar's cap", 'pillar', 'cap, west end', 'cap, east end'))
        out['east'] |= {(n['north-west corner'], w), (w, mid), (mid, top), (top, mid), (mid, mid), (mid, e), (e, n['north-east corner']), (n['bricks, west end'], n['bricks']), (n['bricks'], pillar), (pillar, n['bricks']), (n['bricks'], n['bricks'])}
        out['south'] |= {(mid, n['bricks']), (top, pillar), (w, n['bricks, west end']), (e, n['bricks, east end']), (pillar, n['shadow under a pillar'])} | {(pillar, i) for i in of('along')}
    return {d: sorted(list(p) for p in v) for d, v in out.items()}


def mirageIds():
    """The tiles of engine/mirageRuins by their numbers in the Cave tileset, which Mirage Tower's rock shares."""
    n = named('mirageRuins')
    out = {int(k.split()[1]): i for k, i in n.items() if k.split()[0] in ('rock', 'sand')}
    return n, {**out, 513: n['floor'], 519: n['way out'], 573: n['ladder up'], 575: n['ladder down']}


def mirageLook():
    """Ruins as Mirage Tower, drawn by overworld/solver/cave.js."""
    n, at = mirageIds()
    granite = LOOKS['granite']
    return {'secondary': 'mirageruins', 'low': at[513], 'high': None, 'top': at[529], 'wall': {k: [at[i] for i in v] for k, v in granite['wall'].items()}, 'stairs': None,
            'exit': [at[i] for i in granite['exit']], 'exitFloor': at[519], 'up': {'low': at[573]}, 'down': {'low': at[575]}, 'rocks': [at[i] for i in granite['rocks']],
            'thin': [n['loose slab'], n['cracked slab']], 'rug': [at[i] for i in LOOKS['shoal']['sand']], 'music': 'MUS_MT_CHIMNEY', 'sets': ['mirage-ruins']}


def miragePairs(kb):
    """The Cave tileset's pairs between the tiles whose numbers Mirage Tower shares, its own, and slabs that collapse wherever floor may be."""
    look, (n, at) = mirageLook(), mirageIds()
    out, low, thin, rocks = {}, look['low'], look['thin'], set(look['rocks'])
    for d in ('east', 'south'):
        have = {(at[a], at[b]) for ctx in ('cave', 'miragetower') for a, b, _ in kb['adjacency'][ctx][d] if a in at and b in at}
        # its sand lies on 529, which is its floor
        floor = lambda i: low if i == 529 else at.get(i)                                                              # noqa: E731
        have |= {(floor(a), floor(b)) for a, b, _ in kb['adjacency']['miragetower'][d] if (a == 529 and at.get(b) in look['rug']) or (b == 529 and at.get(a) in look['rug'])}
        bare = {(a, b) for a, b in have if not {a, b} & rocks}
        out[d] = have | {(i, b) for a, b in bare if a == low for i in thin} | {(a, i) for a, b in bare if b == low for i in thin} | {(a, b) for a in thin for b in thin}
    return {d: sorted(list(p) for p in v) for d, v in out.items()}


def volcanoPairs(kb):
    """Terra Cave's lava in the place of Scorched Slab's water, down between rock walls, and Magma Hideout's machines whole, with this floor all round."""
    look = LOOKS['granite']
    lava, machines, swap = recoloured(kb, LAVA, set(LOOKS['volcano']['lake'].values()) | set(LAKE.values()) | set(gather(look['wall']))), machinePairs(), {LOOKS['gems']['low']: look['low']}
    have = {d: {(a, b) for ctx in ('general', 'cave') for a, b, _ in kb['adjacency'][ctx][d]} for d in lava}
    return {d: sorted(list(p) for p in (lava[d] | {(swap.get(a, a), swap.get(b, b)) for a, b in machines[d]}) - have[d]) for d in lava}


def machinePairs():
    """Every machine whole, as Magma Hideout sets it, with open floor all round."""
    out, low = {'east': set(), 'south': set()}, LOOKS['gems']['low']
    for rows in LOOKS['gems']['machines']:
        w = len(rows[0]) + 2
        g = [[low]*w, *[[low, *row, low] for row in rows], [low]*w]
        out['east'] |= {(r[x], r[x + 1]) for r in g for x in range(w - 1)}
        out['south'] |= {(a[x], b[x]) for a, b in zip(g, g[1:]) for x in range(w)}
    return {d: sorted(list(p) for p in v - {(low, low)}) for d, v in out.items()}


def sewer():
    """A sewer as Aqua Hideout (overworld/solver/sewer.js, engine/sewer)."""
    n = named('sewer')
    sides = ('', 'N', 'S', 'W', 'E', 'NW', 'NE', 'SW', 'SE')
    water = {k: {s: n[f'water{shade}' + (f', ground {s}' if s else '')] for s in sides} for k, shade in (('open', ''), ('shade', ', in shadow'))}
    return {'secondary': 'sewer', 'black': n['black'], 'out': n['way out'], 'outLight': n['way out, light'], 'music': 'MUS_AQUA_MAGMA_HIDEOUT',
            'tiles': {'floor': n['floor'], 'shade': n['floor, in shadow'], 'foot': n['floor, foot of a post'], 'stairsWest': n['floor, stairs, west'], 'stairsEast': n['floor, stairs, east'],
                      'side': n['wall side'], 'top': n['wall top'], 'topShade': n['wall top, in shadow'], 'joint': n['wall joint'], 'end': n['wall end'], 'endWet': n['water, wall end'], 'endWest': n['water, wall end, ground W'], 'endEast': n['water, wall end, ground E'], 'face': n['wall face'],
                      'faceBelow': n['wall face below'], 'post': n['wall post'], 'postBelow': n['wall post below'], 'postOn': n['wall post, wall goes on']},
            'water': {**water, **{k: {s: n[f'water, wall top{shade}' + (f', ground {s}' if s else '')] for s in ('', 'W', 'E')} for k, shade in (('top', ''), ('topShade', ', in shadow'))}}, 'stairs': {k: [n[f'stairs {k} {i}'] for i in range(6)] for k in ('up', 'down')}}


# A power plant as FireRed's (overworld/solver/halls.js, engine/powerPlant), by FireRed's numbers. Tops of walls by the sides they go on to; what the outer walls have of their own after a space
PLANT_TOPS = {'E': 673, 'E b': 684, 'ES': 641, 'ES lt': 643, 'ESW': 677, 'ESW t': 692, 'EW': 674, 'EW b': 683, 'EW t': 645, 'N': 672, 'NE': 649, 'NE l': 696, 'NE lb': 681, 'NES': 679, 'NES l': 719, 'NESW': 689, 'NEW': 676,
              'NEW b': 686, 'NS': 664, 'NS l': 659, 'NS r': 663, 'NSW': 678, 'NSW r': 711, 'NW': 650, 'NW rb': 685, 'S': 656, 'S l': 701, 'SW': 642, 'SW rt': 647, 'W': 675, 'W b': 682}
PLANT_HALLS = {'tops': PLANT_TOPS, 'topWest': 644, 'topEast': 646, 'under': 700, 'first': {'l': 651, 'r': 655},
               'cap': {'': 653, 'W': 657, 'E': 658, 'EW': 680}, 'face': {'': 661, 'W': 665, 'E': 666, 'EW': 688}, 'pillars': {'W': [652, 660, 668], 'E': [654, 662, 670]},
               'braces': {'outerW': [[726, 742], [734, 661]], 'outerE': [[743, 727], [661, 735]], 'W': [[724, 725], [732, 733]], 'E': [[722, 723], [730, 731]]},
               'floor': {'': 671, 'W': 667, 'N': 669, 'NW': 690, 'corner': 691}, 'rubble': {'': 694, 'W': 738, 'N': 693, 'NW': 693}, 'barrel': {'top': 720, 'topShade': 721, 'mid': 728, 'low': 729},
               'machine': [[747, 748, 749], [755, 756, 757], [763, 764, 765], [771, 772, 773]], 'consoles': [[653, 750, 758], [653, 751, 759], [776, 784, 792]], 'box': [697, 698],
               'mat': 716, 'way': [705, 706, 707], 'wayUnder': [713, 714, 715]}


def halls():
    """The same with the ids of engine/powerPlant."""
    n = named('powerPlant')
    own = lambda v: {k: own(q) for k, q in v.items()} if isinstance(v, dict) else [own(q) for q in v] if isinstance(v, list) else n[f'plant {v}']          # noqa: E731
    return {'plant': {'secondary': 'powerplanthalls', 'black': n['plant 648'], 'music': 'MUS_RG_POKE_MANSION', **own(PLANT_HALLS), 'stairs': {k: [n[f'stairs {k} {i}'] for i in range(6)] for k in ('up', 'down')}}}


def hallPairs():
    """What may stand beside what in the power plant: the tops of walls join where both go on, a cap and a face lie under every top that has nothing south of it, floor is in shadow right of
    a wall and below a face, and whatever is made of several tiles stands whole. Written without a look at overworld/solver/halls.js, which it is there to check."""
    n, t = named('powerPlant'), {}
    put = lambda m, kind, v='': t.__setitem__(m, {'kind': kind, 'v': v, 'E': None, 'W': None, 'S': None, 'N': None})          # noqa: E731
    for k, m in PLANT_TOPS.items():
        put(m, 'top', k)
    for m, k in ((644, 'EW t'), (646, 'EW t'), (651, 'NS l'), (655, 'NS r'), (700, 'NS')):
        put(m, 'top', k)
    for kind, more in (('cap', (652, 654, 722, 723, 724, 725, 726, 727, 742, 743, 697, 776)), ('face', (660, 662, 730, 731, 732, 733, 734, 735, 698, 750, 751, 784, 747, 748, 749))):
        for k, m in PLANT_HALLS[kind].items():
            put(m, kind, k)
        for m in more:
            put(m, kind)
    for i in (0, 1, 2):
        for k in ('up', 'down'):
            put(f'{k} {i}', 'cap')
            put(f'{k} {i + 3}', 'face')
    for m, k in ((671, ''), (667, 'W'), (669, 'N'), (690, 'NW'), (668, 'NW'), (670, 'N'), (691, '*'), (694, ''), (738, 'W'), (693, 'N*'), (720, ''), (721, 'N'), (728, ''), (729, ''), (716, ''), (705, ''), (706, ''), (707, ''),
                 (758, 'N'), (759, 'N'), (792, 'N'), *((m, 'N') for m in (755, 756, 757)), *((m, '') for m in (763, 764, 765, 771, 772, 773))):
        put(m, 'floor', k)
    for m in (713, 714, 715):
        put(m, 'under')
    put(648, 'black')
    join = lambda a, b, d: (t[a].__setitem__(d, b), t[b].__setitem__({'E': 'W', 'S': 'N'}[d], a))          # noqa: E731
    for a, b in ((726, 742), (743, 727), (724, 725), (732, 733), (722, 723), (730, 731), (705, 706), (706, 707), (713, 714), (714, 715)):
        join(a, b, 'E')
    for a, b in ((726, 734), (727, 735), (724, 732), (725, 733), (722, 730), (723, 731), (697, 698), (750, 758), (751, 759), (776, 784), (784, 792), (652, 660), (660, 668), (654, 662), (662, 670), (692, 700), (643, 651), (647, 655),
                 (644, 652), (646, 654), (705, 713), (706, 714), (707, 715)):
        join(a, b, 'S')
    machine = PLANT_HALLS['machine']
    for y, row in enumerate(machine):
        for x, m in enumerate(row):
            if x < 2:
                join(m, row[x + 1], 'E')
            if y < 3:
                join(m, machine[y + 1][x], 'S')
    for k in ('up', 'down'):
        for i in range(6):
            if i % 3 < 2:
                join(f'{k} {i}', f'{k} {i + 1}', 'E')
            if i < 3:
                join(f'{k} {i}', f'{k} {i + 3}', 'S')
    built, barrel = ('top', 'cap', 'face'), {720: 'top', 721: 'top', 728: 'mid', 729: 'low'}

    def beside(a, b):
        p, q = t[a], t[b]
        if p['E'] is not None or q['W'] is not None:
            return p['E'] == b
        k, m = p['kind'], q['kind']
        arms, edge = (lambda v: v['v'].partition(' ')[0]), (lambda v: v['v'].partition(' ')[2])          # noqa: E731
        if 'under' in (k, m):
            return (k, m) == ('top', 'under') and p['v'] == 'W b' or (k, m) == ('under', 'top') and q['v'] == 'E b'
        if k == m == 'top':
            return 'E' in arms(p) and 'W' in arms(q) and ('t' in edge(p)) == ('t' in edge(q)) and ('b' in edge(p)) == ('b' in edge(q))
        if (k == 'top' and ('E' in arms(p) or set(edge(p)) & set('tbr'))) or (m == 'top' and ('W' in arms(q) or set(edge(q)) & set('tbl'))):
            return False
        if k in ('cap', 'face') and m in ('cap', 'face'):
            return k == m and 'E' not in p['v'] and 'W' not in q['v']
        if k in ('cap', 'face') and m in ('top', 'floor'):
            if ('E' in p['v']) != (m == 'floor') or a in (652, 660):
                return False
        if m in ('cap', 'face') and ('W' in q['v']) != (k == 'floor'):
            return False
        if (a in (654, 662, 670) and m != 'top') or (b in (652, 660, 668) and k != 'top'):
            return False
        casts = k in ('cap', 'face') or k == 'top' and 'N' in arms(p)
        return m != 'floor' or q['v'] == 'N*' or ('W' in q['v']) == casts and not (q['v'] == '*' and k in built)

    def below(a, b):
        p, q = t[a], t[b]
        if a in barrel or b in barrel:
            u, v = barrel.get(a), barrel.get(b)
            if u in ('top', 'mid') or v in ('mid', 'low'):
                return u in ('top', 'mid') and v in ('mid', 'low')
        if p['S'] is not None or q['N'] is not None:
            return p['S'] == b
        k, m = p['kind'], q['kind']
        arms, edge = (lambda v: v['v'].partition(' ')[0]), (lambda v: v['v'].partition(' ')[2])          # noqa: E731
        if 'under' in (k, m):
            return False
        if k == m == 'top':
            return 'S' in arms(p) and 'N' in arms(q) and ('l' in edge(p)) == ('l' in edge(q)) and ('r' in edge(p)) == ('r' in edge(q))
        if k == 'top':
            return m == 'cap' and 'S' not in arms(p) and 'b' not in edge(p) and not ('t' in edge(p) and q['v'])
        if k == 'cap':
            return m == 'face' and p['v'] == q['v']
        if m == 'top':
            return k == 'floor' and 'N' not in arms(q) and 't' not in edge(q)
        return m == 'floor' and (q['v'] == '*' and k == 'floor' or q['v'] != '*' and ('N' in q['v']) == (k == 'face'))
    at = lambda m: n[m if isinstance(m, str) else f'plant {m}']          # noqa: E731
    names = {m: f'stairs {m}' if isinstance(m, str) else m for m in t}
    return {d: sorted([at(names[a]), at(names[b])] for a in t for b in t if rule(a, b)) for d, rule in (('east', beside), ('south', below))}


# The heights of a Dotted Hole tile's corners, north-west, north-east, south-west, south-east: 0 floor, 1 the top of the wall that borders it, 2 of one behind that
CORNERS = {'S': (1, 1, 0, 0), 'SW': (0, 1, 0, 0), 'SE': (1, 0, 0, 0), 'W': (0, 1, 0, 1), 'E': (1, 0, 1, 0), 'inSE': (1, 1, 1, 0), 'inSW': (1, 1, 0, 1),
           'N': (0, 0, 1, 1), 'NW': (0, 0, 0, 1), 'NE': (0, 0, 1, 0), 'inNE': (1, 0, 1, 1), 'inNW': (0, 1, 1, 1)}


def dottedPairs():
    """What may stand beside what in the Dotted Hole tileset: tiles whose corners have the same heights where they meet, on the floor's level or a wall higher.
    The inner corners stand on both, as FireRed sets them. Sand lies on open floor only, and its nine tiles as they do in FireRed's square of it."""
    n, at = named('dottedHole'), {}
    for name, i in n.items():
        if name.startswith('wall '):
            part, _, raised = name[5:].partition(', ')
            for up in (0, 1) if part.startswith('in') else (int(bool(raised)),):
                at.setdefault(i, []).append(tuple(v + up for v in CORNERS[part]))
        elif name == 'top':
            at[i] = [(1, 1, 1, 1)]
        elif name.startswith('way out, light'):
            at[i] = [CORNERS['N']]
        elif not name.startswith('sand'):
            at[i] = [(0, 0, 0, 0)]
    level = lambda a, b: (a - min(a, b) + 1, b - min(a, b) + 1) if min(a, b) else (a, b)                              # noqa: E731
    out = {'east': {(a, b) for a in at for b in at if {level(c[1], c[3]) for c in at[a]} & {level(c[0], c[2]) for c in at[b]}},
           'south': {(a, b) for a in at for b in at if {level(c[2], c[3]) for c in at[a]} & {level(c[0], c[1]) for c in at[b]}}}
    west, middle, east, door = (n[k] for k in ('way out, light, west', 'way out, light, middle', 'way out, light, east', 'way out'))
    out['east'] = {(a, b) for a, b in out['east'] if (b == middle) == (a == west) and (a == middle) == (b == east)}
    out['south'] = {(a, b) for a, b in out['south'] if (a == door) == (b == middle)}
    floor, rows = n['floor'], [[n[f'sand {j} {i}'] for i in ('west', 'middle', 'east')] for j in ('north', 'middle', 'south')]
    for j, row in enumerate(rows):
        out['east'] |= {(floor, row[0]), (row[0], row[1]), (row[1], row[1]), (row[1], row[2]), (row[2], floor)}
        out['south'] |= {(floor, i) for i in rows[0]} | {(i, floor) for i in rows[2]} | {(row[k], rows[m][k]) for k in range(3) for m in ((1, 2) if j < 2 else ())}
    return {d: sorted(list(p) for p in v) for d, v in out.items()}


def dottedLook():
    """Ruins as FireRed's Dotted Hole (engine/dottedHole), drawn by overworld/solver/cave.js."""
    n = named('dottedHole')
    wall, raised = ({**{k: [n.get(f'wall {k}{up}', n[f'wall {k}'])] for k in CORNERS if not k.startswith('inN')}, 'inN': [n['wall inNE'], n['wall inNW']]} for up in ('', ', raised'))
    return {'secondary': 'dottedhole', 'low': n['floor'], 'high': None, 'top': n['top'], 'wall': wall, 'raised': raised, 'stairs': None,
            'exit': [n[f'way out, light, {k}'] for k in ('west', 'middle', 'east')], 'exitFloor': n['way out'], 'up': {'low': n['ladder up']}, 'down': {'low': n['ladder down']},
            'rocks': [n['boulder'], n['rubble']], 'thin': [n['loose slab'], n['cracked slab']], 'rug': [n[f'sand {j} {i}'] for j in ('north', 'middle', 'south') for i in ('west', 'middle', 'east')],
            'music': 'MUS_RG_SEVII_DUNGEON', 'sets': ['dotted-hole']}


def approvedPairs(sec):
    with open(os.path.join(OVERWORLD, 'approvedPairs.json'), encoding='utf-8') as f:
        return [s for s in json.load(f)['sets'] if s['secondary'] in (sec, 'cave')]          # the cave's own copies in other colours take its sets too


def ledgeIds(look):
    return {i for side in look.get('ledge', {}).values() for v in side.values() for i in (v if isinstance(v, list) else [v])}


def idsOf(look):
    out = {look['low'], look['top'], look['exitFloor'], *look['exit'], *look['rocks'], *look['up'].values(), *look['down'].values(), *look.get('sand', []), *look.get('rug', []), *look.get('pool', []), *look.get('deep', []), *look.get('lake', {}).values(), *gather(look.get('dive', {})), *gather(look.get('rink', {})), *look.get('thin', []), *look.get('shore', {}).values(), *ledgeIds(look), *(i for row in look.get('bridge', []) for i in row), *(i for part in look.get('bridgeNS', {}).values() for i in part)}
    out |= {i for walls in (look['wall'], look.get('raised', {})) for part in walls.values() for i in part} | {look['high'], look['stairs']} | {i for g in look.get('gems', {}).values() for i in g} | {i for m in look.get('machines', []) for row in m for i in row}
    return out - {None}


def woods(kb):
    ids = set(gather(WOODS))
    return {**WOODS, **{d: sorted({(a, b) for ctx in ('general', WOODS['secondary']) for a, b, *_ in kb['adjacency'][ctx][d] if a in ids and b in ids}) for d in ('east', 'south')}}


# Which corners of a mud tile are mud: north-west, north-east, south-west, south-east
MUD = {'': (1, 1, 1, 1), 'N': (0, 0, 1, 1), 'S': (1, 1, 0, 0), 'W': (0, 1, 0, 1), 'E': (1, 0, 1, 0), 'NW': (0, 0, 0, 1), 'NE': (0, 0, 1, 0), 'SW': (0, 1, 0, 0), 'SE': (1, 0, 0, 0),
       'inNW': (0, 1, 1, 1), 'inNE': (1, 0, 1, 1), 'inSW': (1, 1, 0, 1), 'inSE': (1, 1, 1, 0)}


def swampPairs(kb):
    """What may stand beside what in a swamp, but for General's own pairs: Petalburg Woods' gates and the foot of Route 119's very tall grass as Emerald has them, and mud whose corners meet."""
    n, wood, wild = named('swamp'), {517: 'path', 515: 'gate N', 516: 'gate S'}, {520: 'foot of very tall grass'}
    general, out = set(gather({k: v for k, v in WOODS.items() if k != 'border'})) | {WOODS['grass'], VERY_TALL}, {}
    mud = {i: MUD[name.partition('edge ')[2] if 'edge' in name else ''] for name, i in n.items() if name.startswith('mud')} | {WOODS['grass']: (0, 0, 0, 0)}
    for d, (a0, a1, b0, b1) in (('east', (1, 3, 0, 2)), ('south', (2, 3, 0, 1))):
        have = set()
        for ctx, own in (('rustboro', wood), ('fortree', wild)):
            at = lambda i: n[own[i]] if i in own else i if i in general else None          # noqa: E731,B023
            have |= {(at(a), at(b)) for a, b, *_ in kb['adjacency'][ctx][d] if (a in own or b in own) and at(a) is not None and at(b) is not None}
        # the side of a mud tile with no mud on it is grass, and stands wherever grass may
        like = lambda i, q0, q1: [i] + ([m for m, p in mud.items() if m != i and (p[q0], p[q1]) == (0, 0)] if i == WOODS['grass'] else [])          # noqa: E731
        beside = have | {(a, b) for a, b, *_ in kb['adjacency']['general'][d] if WOODS['grass'] in (a, b) and a in general and b in general}
        have |= {(p, q) for a, b in beside for p in like(a, a0, a1) for q in like(b, b0, b1) if p > 511 or q > 511}
        out[d] = sorted(list(p) for p in have | {(a, b) for a, p in mud.items() for b, q in mud.items() if a + b > 2*WOODS['grass'] and (p[a0], p[a1]) == (q[b0], q[b1])})
    return out


VERY_TALL = 21


def swamp(kb):
    """A swamp (overworld/solver/forest.js, engine/swamp): the forest's trees and ponds on open ground, very tall grass and mud."""
    n = named('swamp')
    own = {**WOODS, 'secondary': 'swamp', 'tall': VERY_TALL, 'tallFoot': n['foot of very tall grass'], 'path': n['path'], 'gate': {'N': n['gate N'], 'S': n['gate S']},
           'mud': {k: n['mud' + (f', edge {k}' if k else '')] for k in MUD}, 'mudWet': n['mud, wet']}
    ids, pairs = set(gather(own)), swampPairs(kb)
    return {**own, **{d: sorted({(a, b) for a, b, *_ in kb['adjacency']['general'][d] if a in ids and b in ids} | {tuple(p) for p in pairs[d]}) for d in ('east', 'south')}}


def graves(kb):
    ids = set(gather(GRAVES))
    return {**GRAVES, **{d: sorted([a, b] for a, b, *_ in kb['adjacency']['facility'][d] if a in ids and b in ids) for d in ('east', 'south')}}


def build(kb):
    looks = {}
    for name, look in {**LOOKS, 'dotted': dottedLook(), 'mirage': mirageLook()}.items():
        ids = idsOf(look)
        shown = {d: [p[:2] for ctx in ('general', COPY_OF.get(look['secondary'], look['secondary'])) for p in kb['adjacency'].get(ctx, {}).get(d, [])] + [p for s in approvedPairs(look['secondary']) if s['id'] in look.get('sets', []) for p in s[d]] for d in ('east', 'south')}
        pairs = {d: sorted([a, b] for a, b in shown[d] if a in ids and b in ids) for d in shown}
        looks[name] = {**look, **pairs}
    return {'format': 'poke-region-map-cave-rules/1', 'engine': kb['engine'], 'looks': looks, 'peak': peak(kb), 'seabed': seabed(kb), 'woods': woods(kb), 'swamp': swamp(kb), 'graves': graves(kb), 'chambers': chambers(), 'sewer': sewer(), 'halls': halls(), 'inFog': IN_FOG}


def main():
    kb = json.load(open(os.path.join(OVERWORLD, 'metatileKb.json'), encoding='utf-8'))
    with open(os.path.join(OVERWORLD, 'solver', 'rules-cave.json'), 'w', encoding='utf-8') as f:
        json.dump(build(kb), f, separators=(',', ':'), sort_keys=True)
        f.write('\n')


if __name__ == '__main__':
    main()
