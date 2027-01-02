"""O6: the solver's rule set for one tileset pair, from the O4 knowledge base, the O5 Feature Atlas and the engine.

Nothing here is invented (overworld-architecture > Rules for the implementer):
  states      every (metatile, collision, elevation) triple that the owner's grassland routes (featureAtlas.json
              routes) draw with General ids or the chosen secondary's ids, with its route class (the project's route
              classifier, tools/build_template_atlas.py class_grid), its behaviour (O4 KB) and how often it occurs
  free        states the solver may pick anywhere: classes FREE_CLASSES (short grass, tall grass, trees, path) at the
              collision and elevation that class carries most in those routes. Everything else (ledges, rock, stairs,
              man-made, water, sand) only enters a map inside a hard stamp from the atlas
  east/south  legal neighbour pairs: both metatiles attested side by side in the O4 KB (General context or the
              chosen secondary's context). A pair's count is how often the two states meet in the grassland routes
              (soft weight only; zero is still legal)
  stamps      the atlas hard stamps this tileset pair can draw, as state indices, with ports and whether every open
              side of every structure cell has a legal neighbour among the free states (placeable in an open field)
  micro       the atlas 2x2 micro-patterns over these states, with counts (soft weights only)
  templates   the atlas soft templates as class grids (composition weights only)
  road        the road piece: the dirt path's corner-based edge set from the O4 KB, as states keyed by corners
  pathArt     every metatile of the grassland path edge sets (kept off the open field)
  water       (rustboro only, O8a) pond and river water: its tile for each shape of bank, and the land tiles that carry
              the bank below it; the rocks that stand in it where the region ends
  buildings   (rustboro only, O8a) whole vanilla buildings as states, with their door; overworld/solver/town.js places them
  landmarks   (rustboro only, O8a) what stands at a landmark (overworld/landmarks.json). Some looks need tiles of another
              secondary: those states carry 'sec', and their square uses that tileset instead
  bridge      (rustboro only, O8a) Route 104's wooden bridge. Its pairs on plain water and its east-west ends
              (engine/bridgeEnds) come from overworld/approvedPairs.json, the only pairs here that vanilla doesn't show

Walkability follows the engine (src/event_object_movement.c, src/field_player_avatar.c): a state is walkable when its
collision is 0 and its behaviour is not water, a ledge or a directional wall. Ledges (MB_JUMP_*) are jumped over in
their direction; diagonal ledges count as walls (the gate stays conservative). Elevation 0 (transition) and 15 (multi-level) match any elevation.

Usage: python3 tools/overworld/buildSolverRules.py ENGINE_DIR [SECONDARY] [OUT]
       (default secondary petalburg, OUT overworld/solver/rules-<secondary>.json; needs Pillow, like the classifier)
"""
import collections
import json
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..')
sys.path.insert(0, HERE)
from measureForestSecondaries import loadClassifier   # noqa: E402
from mineFeatureCandidates import loadRoutes          # noqa: E402
from addedMetatiles import loadKb                     # noqa: E402
from buildKantoSets import BIKE_SHOP                  # noqa: E402

RULES_FORMAT = 'poke-region-map-solver-rules/1'
NUM_PRIMARY = 512
FREE_CLASSES = 'GHTP'
GRASS = 1
ROAD_FILL = 289                 # General dirt path fill (class P); its edge set with grass is the road piece
PATH_SETS = (289, 473)          # both General path fills the grassland routes use (473 is Route 101's light path)
# O8a water and bridges. Ids are measured on Petalburg City, Routes 102, 104, 117 and 120; the KB must know every triple.
BRIDGE_SECONDARY = 'rustboro'
WATER_SHAPES = {'fill': 161, 'n': 177, 'nw': 176, 'ne': 178, 'w': 184, 'e': 186,     # land on these sides
                'cnw': 192, 'cne': 194,                                              # land only diagonally
                'wBelow': 204, 'eBelow': 203}                                        # w / e with water diagonally above
# the sea, shape by shape as above; its south bank is the pond's (Routes 103 to 115)
OCEAN_SHAPES = {'fill': 368, 'n': 393, 'nw': 392, 'ne': 394, 'w': 400, 'e': 402, 'cnw': 408, 'cne': 410, 'wBelow': 377, 'eBelow': 376}
# rocks that stand in the water where the region ends, row by row. small: two tiles square, as Emerald's sea routes line them
# up (Routes 105, 108, 134). block: a rock of any size from nine parts (corners, sides, middle), drawn over the water it
# stands in: in fresh water as Route 120's rock mound, at sea as Route 134's. boulder: one tile, for each shape of shore (engine/boulders)
SMALL_ROCKS = {'sea': [[336, 337, 344, 345], [373, 374, 381, 382]], 'pond': [[152, 154, 168, 170]]}
BLOCK_ROCKS = {'pond': [152, 153, 154, 160, 113, 162, 168, 121, 170], 'sea': [370, 371, 372, 378, 113, 380, 386, 121, 388]}
BOULDERS = {'pond': {'fill': 197, 'n': 189, 'w': 227, 'e': 228, 'wBelow': 227, 'eBelow': 228}, 'sea': {'fill': 396, 'n': 229, 'w': 230, 'e': 231, 'wBelow': 230, 'eBelow': 231}}
# land right below water: bank edge, its two ends, and tree crowns in front of it, all walkable; and a tree whose crown is blocked, as Emerald
# has it 30 times in 71, the one thing that closes this row (nothing blocked that looks open: owner, 2026-12-24)
BANK_CELLS = [(2, 0, 3), (211, 0, 3), (212, 0, 3), (488, 0, 3), (489, 0, 3), (29, 1, 3)]
# east-west rows are [middle, west end, east end]; the ends are this project's own metatiles (engine/bridgeEnds)
BRIDGE_CELLS = {'nsTop': [848, 849], 'ns': [846, 847], 'ewTop': [836, 862, 863], 'ewBottom': [844, 864, 865],
                'ewShadow': [845, 866, 867]}
# O8a town buildings, cut whole from vanilla maps: map, x, y, w, h, door column and row. All General tiles, so they fit any Emerald-family secondary.
# O8a relief: General's cliff as Routes 116 and 123 build raised rock from it (up: the second tier, standing on the first), its
# stairs (one tile wide, or the first and second of two) and Route 101's ledge (west end, middle, east end)
CLIFF = {'NW': 104, 'N': 105, 'NE': 106, 'W': 112, 'E': 114, 'SW': 120, 'S': 121, 'SE': 122, 'inNW': 190, 'inNE': 191, 'inSW': 137, 'inSE': 116,
         'upW': 115, 'upE': 117, 'upSW': 123, 'upS': 124, 'upSE': 125}
ROCK = {'top': (113, 1), 'foot': (145, 1), 'wall': (169, 1), 'lintel': (159, 1), 'door': (167, 0)}
# a pit's south rims from the outside in, and the ground behind each: open, as Emerald has them, each hole at a height of its own, so the drop stops the player
PIT_RIM, PIT_HEIGHTS = {'rim': 2, 'rimW': 211, 'rimE': 212, 'ground': GRASS}, [3, 5, 7]
# O8a a volcano (mountain.js): the same roles in Lavaridge's red rock, as on Mt. Chimney and Jagged Pass, and its crater, row by row
RED_CLIFF = {'NW': 619, 'N': 620, 'NE': 621, 'W': 611, 'E': 796, 'SW': 627, 'S': 628, 'SE': 629, 'inNW': 638, 'inNE': 639, 'inSW': 636, 'inSE': 635,
             'upW': 624, 'upE': 626, 'upSW': 632, 'upS': 628, 'upSE': 634}
RED_ROCK = {'top': 625, 'foot': 628, 'wall': 628, 'lintel': 598, 'door': 606}
CRATER = [[635, 628, 628, 628, 636], [838, 811, 811, 811, 649], [838, 701, 701, 701, 649], [932, 931, 931, 931, 639]]
# O8a the raised bridge (gorge.js), as Route 120 has it: two rows of planks from hilltop to hilltop (end, over the wall, first, middle, last, over
# the wall, end) and its shadow on the water. The hilltop beside an end is a tile between two heights, as there
RAISED_SECONDARY = 'fortree'
RAISED = {'deck': [[751, 779, 661, 663, 662, 780, 751], [759, 787, 669, 671, 670, 788, 759]], 'shadow': [622, 631, 623]}
# O8a a sheer cliff (sheer.js): General's rim, its ground at the height of the walkway, and the foot of a cliff that stands on rock
SHEER_GENERAL = {'rim': (105, 1, 0), 'rimW': (104, 1, 0), 'rimE': (106, 1, 0), 'top': (113, 0, 5), 'face': (124, 1, 0)}
CLIFF_TOP, STAIRS, LEDGE = 113, [175, 207], [213, 135, 214]
# O8a a paved city (overworld/solver/cityPaint.js), Rustboro's: the corners of its paving on grass and of its stone streets on the paving
# (NW NE SW SE, 'A' the ground outside, 'B' inside; an inner corner is the plain tile, as with dirt), and its buildings, cut whole with the
# paving, roof overhang and shadow round them: x, y, w, h, door column and row (None: nothing to enter), the kind the map records
PAVED_TOWN = 'RustboroCity'
PAVING = {'fill': 699, 'corners': {'AAAB': 736, 'AABB': 737, 'AABA': 738, 'ABAB': 744, 'BABA': 746, 'ABAA': 752, 'BBAA': 753, 'BAAA': 754}}
STONE = {'fill': 94, 'corners': {'AAAB': 760, 'AABB': 761, 'AABA': 762, 'ABAB': 768, 'BABA': 770, 'ABAA': 776, 'BBAA': 777, 'BAAA': 778}}
PIECES = {'gym': (24, 15, 6, 5, 3, 4), 'pokemonCenter': (15, 35, 4, 4, 1, 3), 'mart': (15, 42, 4, 4, 1, 3), 'grayHouse': (31, 15, 5, 5, 2, 4),
          'tanHouse': (7, 34, 5, 5, 2, 4), 'tanShop': (24, 42, 6, 5, 2, 4), 'tanWide': (24, 30, 7, 5, 3, 4), 'office': (9, 25, 10, 7, 4, 5),
          'tower': (31, 39, 5, 9, None, None), 'fountain': (27, 38, 3, 3, None, None), 'lamp': (19, 15, 1, 2, None, None), 'gymSign': (23, 18, 1, 2, None, None)}
# O8a a city of more than four squares: Lilycove's tan streets on grass, and its buildings whole, metatile by metatile (0 is grass). Its museum
# is the landmark look. The department store has the roof its tileset holds and Emerald's map cuts off; tanBlock is put together from the
# front of the Safari Zone's gate, without its door. All of Lilycove stands at elevation 5, COAST_LEVEL, brought down to the field.
COAST, COAST_LEVEL = 'lilycove', 5
COAST_STREET = {'fill': 563, 'corners': {'AAAB': 554, 'AABB': 555, 'AABA': 556, 'ABAB': 562, 'BABA': 564, 'ABAA': 570, 'BBAA': 571, 'BAAA': 572}}
COAST_PIECES = {
    'departmentStore': ([4, 7], [[744, *[745]*7, 746], [752, *[753]*7, 754], [760, *[761]*7, 762], [768, 749, 750, 769, 763, 769, 749, 750, 770], [768, *[769]*7, 770],
                                 [768, 749, 750, 757, 758, 759, 749, 750, 770], [766, 764, 783, 771, 772, 773, 782, 764, 767], [774, 765, 727, 779, 780, 781, 726, 765, 775]]),
    'contestHall': ([3, 6], [[704, *[705]*5, 706], *[[712, *[713]*5, 714]]*3, [720, *[721]*5, 722], [728, 729, 730, 467, 731, 729, 732], [736, 737, 738, 475, 739, 737, 740]]),
    'motel': ([1, 4], [[0, 659, 660, 660, 661, 0], [659, 662, 668, 668, 663, 661], [667, 670, 703, 703, 671, 669], [675, 646, 687, 677, 677, 678], [683, 654, 695, 685, 685, 686]]),
    'terminal': ([3, 5], [[840, *[841]*5, 842], *[[848, *[849]*5, 850]]*2, [856, *[857]*5, 858], [859, 843, 844, 845, 846, 847, 860], [861, 851, 852, 743, 854, 851, 862]]),
    'blueHouse': ([1, 3], [[557, 558, 558, 559], [565, 566, 566, 567], [573, 574, 575, 589], [581, 582, 583, 597]]),
    'blueWide': ([2, 3], [[557, 558, 558, 558, 559], [565, 566, 566, 566, 567], [579, 580, 574, 575, 589], [587, 588, 582, 583, 597]]),
    'tanBlock': (None, [[808, *[809]*5, 810], [816, *[817]*5, 818], [824, *[825]*5, 826], *[[811, 822, 823, 820, 822, 823, 751], [811, *[820]*5, 751]]*2,
                        [811, 822, 823, 820, 822, 823, 751], [827, *[828]*5, 829]])}
# O8a a town of more than two squares: Slateport's pale streets, houses, tent and museum, and its market, a plaza (0 is its floor) of the
# rows round two lines of tents. Unlike Lilycove's street, this one draws the inside of a corner ('ABBB': grass to the north-west only).
MARKET = 'slateport'
MARKET_STREET = {'fill': 529, 'corners': {'AAAB': 520, 'AABB': 521, 'AABA': 522, 'ABAB': 528, 'BABA': 530, 'ABAA': 536, 'BBAA': 537, 'BAAA': 538,
                                          'ABBB': 562, 'BABB': 563, 'BBAB': 570, 'BBBA': 571}}
MARKET_PIECES = {
    'purpleHouse': ([1, 3], [[704, 705, 705, 706], [712, 713, 713, 714], [720, 724, 721, 722], [32, 732, 19, 34]]),
    'battleTent': ([2, 4], [[a + i for i in range(5)] for a in (881, 889, 897, 905, 913)]),
    'oceanMuseum': ([2, 5], [[776, 777, 778, 778, 779, 780], [784, 785, 786, 763, 787, 788], [792, 793, 794, 771, 795, 796], [800, 801, 802, 802, 803, 804],
                             [808, 809, 810, 810, 811, 812], [816, 817, 818, 818, 819, 820]]),
    'market': (None, [[0, 830, 524, 540, 524, 0, 0, 0, 0, 831, 836, 0], [0]*12,
                      [517, 525, 526, 527, 551, 555, 836, 0, 549, 525, 527, 519], [565, 760, 761, 762, 559, 830, 0, 0, 557, 760, 762, 567],
                      [573, 539, 539, 645, 620, 539, 0, 0, 619, 654, 654, 575], [0, 524, 0, 0, 0, 0, 0, 0, 0, 0, 555, 0],
                      [517, 525, 526, 527, 551, 547, 0, 0, 549, 525, 527, 519], [565, 760, 761, 762, 559, 831, 547, 0, 557, 760, 762, 567],
                      [573, 653, 645, 645, 620, 836, 524, 0, 619, 645, 645, 575], [0]*12])}
RAILING = {'left': 702, 'mid': 679, 'right': 703}
BUILDINGS = {'house': ('PetalburgCity', 9, 16, 4, 4, 1, 3), 'pokemonCenter': ('PetalburgCity', 19, 13, 4, 4, 1, 3),
             'mart': ('SlateportCity', 12, 23, 4, 4, 1, 3), 'gym': ('PetalburgCity', 12, 4, 6, 5, 3, 4)}
# the Day Care (owner, 2027-01-01) as Route 117 has it, house, fence and yard in one piece, for a yard that runs off the north, west or east edge of its map: the
# side, Route 117's columns in their order, where the door is, and how many tiles of the fence at that side's end give way to trees. Towards the east the house
# comes first. What differs from Route 117 (x, y: metatile, collision): beside an edge that isn't the map's top the pond ends, and to the east its water runs on
DAY_CARE, DAY_CARE_ROWS, DAY_CARE_SECONDARY = 'Route117', 6, 'mauville'
POND_END = lambda x, right: {(x, 0): (200, 0), (x + 1, 0): (201, 0), (x + 2, 0): (201, 0), (x + 3, 0): (right, 0)}   # noqa: E731
DAY_CARES = {'dayCare': ('N', [*range(40, 56)], 11, 0, {}),
             'dayCareWest': ('W', [*range(38, 56)], 13, 7, {**POND_END(5, 202), (13, 0): (1, 0)}),
             'dayCareEast': ('E', [48, 49, 50, 51, 52, 53, 54, 55, 47, *range(38, 47)], 3, 7, {**POND_END(14, 201), (17, 1): (209, 0), (17, 2): (217, 0), (17, 3): (1, 0), (3, 0): (1, 0), (0, 4): (1, 0), (9, 1): (1, 0), (9, 2): (1, 0)})}
WATER = ('WATER', 'POND', 'PUDDLE', 'WATERFALL', 'CURRENT', 'SURF', 'DIVE', 'SEAWEED')
JUMP = {'JUMP_SOUTH': 's', 'JUMP_NORTH': 'n', 'JUMP_EAST': 'e', 'JUMP_WEST': 'w'}


def log(msg):
    print(f'[solverRules] {msg}')


def keyOf(cell):
    """A route cell's metatile key: General ids as ints, secondary ids as '<secondary>:<id>'."""
    return cell[0]


def numericId(key):
    return key if isinstance(key, int) else int(key.split(':')[1])


def behaviourOf(kb, sec, mid):
    if mid < NUM_PRIMARY:
        return kb['tilesets']['general'][mid]['behaviour']
    return kb['tilesets'][sec][mid - NUM_PRIMARY]['behaviour']


def walkInfo(beh, coll):
    jump = JUMP.get(beh)
    wall = beh.startswith('IMPASSABLE') or beh.startswith('JUMP_') or (beh != 'SHALLOW_WATER' and any(w in beh for w in WATER))
    return (coll == 0 and not jump and not wall), jump


def legalPairs(kb, sec, d):
    pairs = set()
    for ctx in ('general', sec):
        for a, b, _n in kb['adjacency'].get(ctx, {}).get(d, []):
            pairs.add((a, b))
    return pairs


def loadApproved(sec):
    sets = json.load(open(os.path.join(ROOT, 'overworld', 'approvedPairs.json')))['sets']
    return {d: {tuple(p) for a in sets if a['secondary'] in ('general', sec) for p in a[d]} for d in ('east', 'south')}


def standIns(pairs):
    """pairs plus the approved 'as' metatiles: each may stand wherever another one may (a boulder in the same water)."""
    sets, like = json.load(open(os.path.join(ROOT, 'overworld', 'approvedPairs.json')))['sets'], collections.defaultdict(list)
    for a in sets:
        for m, other in a.get('as', []):
            like[other].append(m)
    return pairs | {(x, y) for a, b in pairs if a in like or b in like for x in [a, *like[a]] for y in [b, *like[b]]}


def approvedFor(sec, d):
    """The approved pairs of one landmark tileset, and General's."""
    sets = json.load(open(os.path.join(ROOT, 'overworld', 'approvedPairs.json')))['sets']
    return {tuple(p) for a in sets if a['secondary'] in (sec, 'general') for p in a[d]}


def buildingCells(engine):
    """{id: building} with its cells as (metatile, collision, elevation), row by row, straight from the vanilla map."""
    layouts = {v['name']: v for v in json.load(open(os.path.join(engine, 'data', 'layouts', 'layouts.json')))['layouts'] if 'name' in v}
    out = {'bikeShop': bikeShop()}
    for name, (town, x0, y0, w, h, dx, dy) in BUILDINGS.items():
        lay = layouts[f'{town}_Layout']
        data = open(os.path.join(engine, lay['blockdata_filepath']), 'rb').read()
        blocks = struct.unpack(f'<{len(data)//2}H', data)
        cells = [(v & 0x3FF, v >> 10 & 3, v >> 12) for y in range(h) for v in blocks[(y0 + y)*lay['width'] + x0:][:w]]
        assert all(c[0] < NUM_PRIMARY for c in cells), f'{name} uses secondary tiles'
        out[name] = {'w': w, 'h': h, 'door': [dx, dy], 'cells': cells}
    return out


def bikeShop():
    """Mauville's bike shop as engine/cyclingRoad cuts it (its metatiles shop0, shop1, ..), the one building of a small town that isn't General's."""
    with open(os.path.join(ROOT, 'engine', 'cyclingRoad', 'metatiles.json'), encoding='utf-8') as f:
        added = json.load(f)
    of, (_, _, _, w, h, dx, dy) = {m['name']: m for m in added['metatiles']}, BIKE_SHOP
    cells = [(f'{added["secondary"]}:{m["id"]}', m['collision'], m['elevation']) for m in (of[f'shop{k}'] for k in range(w*h))]
    return {'w': w, 'h': h, 'door': [dx, dy], 'far': True, 'cells': cells}          # far: keeps off the square's edges, as every tileset of its own


def dayCares(engine, kb):
    """The Day Care with its yard for each side, its cells as states; None where a tree of the town's own stands."""
    lay = next(v for v in json.load(open(os.path.join(engine, 'data', 'layouts', 'layouts.json')))['layouts'] if v.get('name') == f'{DAY_CARE}_Layout')
    data = open(os.path.join(engine, lay['blockdata_filepath']), 'rb').read()
    blocks = struct.unpack(f'<{len(data)//2}H', data)
    key = lambda m: m if m < NUM_PRIMARY else f'{DAY_CARE_SECONDARY}:{m}'   # noqa: E731
    elev = {v & 0x3FF: v >> 12 for v in blocks}
    legal, out = {d: legalPairs(kb, DAY_CARE_SECONDARY, d) for d in ('east', 'south')}, {}
    for name, (edge, cols, door, trees, other) in DAY_CARES.items():
        w, h = len(cols), DAY_CARE_ROWS
        cells = [(key(v & 0x3FF), v >> 10 & 3, v >> 12) for y in range(h) for v in (blocks[y*lay['width'] + x] for x in cols)]
        for (x, y), (m, coll) in other.items():
            cells[y*w + x] = (m, coll, elev.get(m, elev[209]))
        for x in range(w if edge != 'N' else 0):
            if cells[x][0] in (key(525), key(13)):      # no tree of Emerald stands right above Mauville's flowers, few above tall grass
                cells[x] = (1, 0, elev[209])
        for k in range(trees):
            cells[(h - 1)*w + (k if edge == 'W' else w - 1 - k)] = None
        at = lambda x, y: cells[y*w + x]   # noqa: E731
        for y in range(h):
            for x in range(w):
                for d, X, Y in (('east', x + 1, y), ('south', x, y + 1)):
                    if X < w and Y < h and at(x, y) and at(X, Y):
                        pair = tuple(numericId(keyOf(c)) for c in (at(x, y), at(X, Y)))
                        assert pair in legal[d], f'{name}: no map of Emerald has {pair} {d} at {x}, {y}'
        out[name] = {'w': w, 'h': h, 'door': [door, h - 1], 'far': True, 'edge': edge, 'cells': cells}
    return out


def pavedCity(engine, kb, sec):
    """The paved city's ground and pieces, cells as (key, collision, elevation); every cell as vanilla has it."""
    lay = next(v for v in json.load(open(os.path.join(engine, 'data', 'layouts', 'layouts.json')))['layouts'] if v.get('name') == f'{PAVED_TOWN}_Layout')
    data = open(os.path.join(engine, lay['blockdata_filepath']), 'rb').read()
    blocks, w = struct.unpack(f'<{len(data)//2}H', data), lay['width']
    key = lambda m: m if m < NUM_PRIMARY else f'{sec}:{m}'   # noqa: E731
    cell = lambda v: (key(v & 0x3FF), v >> 10 & 3, v >> 12)   # noqa: E731

    def most(m):
        seen = kb['cells']['general' if m < NUM_PRIMARY else sec].get(str(m))
        return (key(m), *max(seen, key=lambda x: x[2])[:2]) if seen else (key(m), 0, 3)      # three of the nine tiles of the paving's edge stand on no map
    ground = lambda s: {'fill': (key(s['fill']), 0, 3), 'corners': {k: (key(m), 0, 3) for k, m in s['corners'].items()}}   # noqa: E731
    pieces = {n: {'w': pw, 'h': ph, 'door': None if dx is None else [dx, dy], 'cells': [cell(v) for y in range(ph) for v in blocks[(y0 + y)*w + x0:][:pw]]}
              for n, (x0, y0, pw, ph, dx, dy) in PIECES.items()}
    return {'paving': ground(PAVING), 'stone': ground(STONE), 'pieces': pieces, 'railing': {k: most(m) for k, m in RAILING.items()}}


def cityLooks(kb, looks):
    """{look: its streets and buildings} for the cities drawn in a tileset of their own; cells as landmarkLooks has them, None for grass (in a
    'plaza' for the street's own floor)."""
    with open(os.path.join(ROOT, 'overworld', 'approvedPairs.json'), encoding='utf-8') as f:
        sets = json.load(f)['sets']
    out = {}
    for name, (sec, level, street, rowsOf) in {'coast': (COAST, COAST_LEVEL, COAST_STREET, COAST_PIECES), 'market': (MARKET, None, MARKET_STREET, MARKET_PIECES)}.items():
        own = {c[0]: c[1:] for s in sets if s['secondary'] == sec for c in s.get('cells', [])}

        def cell(m):
            seen = kb['cells']['general' if m < NUM_PRIMARY else sec].get(str(m))   # noqa: B023
            coll, elev = max(seen, key=lambda t: t[2])[:2] if seen else own[m]   # noqa: B023
            return (m if m < NUM_PRIMARY else f'{sec}:{m}', coll, 3 if elev == level else elev, 'landmark')   # noqa: B023
        pieces = {n: {'w': len(rows[0]), 'h': len(rows), 'door': door, 'cells': [cell(m) if m else None for r in rows for m in r]} for n, (door, rows) in rowsOf.items()}
        if name == 'coast':
            museum = looks['museum']      # the way up to its door starts at the foot of the steps
            pieces['museum'] = {'w': museum['w'], 'h': museum['h'], 'door': [museum['door'][0], museum['h'] - 1], 'enter': museum['door'], 'cells': museum['cells']}
        else:
            pieces['market']['plaza'] = True
            pieces['oceanMuseum']['enter'] = [2, 4]      # its porch reaches over the row before the door
        out[name] = {'secondary': sec, 'street': {'fill': cell(street['fill']), 'corners': {k: cell(m) for k, m in street['corners'].items()}}, 'pieces': pieces}
    return out


def landmarkLooks(kb):
    """{look: spec} from overworld/landmarks.json, its cells as (key, collision, elevation) with the collision and elevation
    each metatile carries most in vanilla ('landmark' keeps them apart from the field's own states: they only stand in a look);
    plain grass (plain sea for a look at sea) is None, for the solver to fill. Every pair inside and against the grass around must be attested in the look's own tileset, or approved for it."""
    looks = json.load(open(os.path.join(ROOT, 'overworld', 'landmarks.json')))['looks']
    with open(os.path.join(ROOT, 'overworld', 'approvedPairs.json'), encoding='utf-8') as f:
        approved = json.load(f)['sets']
    out = {}
    for name, look in looks.items():
        sec, rows, legal = look['secondary'] or 'petalburg', look['cells'], {}
        for d in ('east', 'south'):
            legal[d] = legalPairs(kb, sec, d) | approvedFor(sec, d)
        h, w, ground = len(rows), len(rows[0]), OCEAN_SHAPES['fill'] if look.get('sea') else GRASS
        at = lambda x, y: rows[y][x] if 0 <= x < w and 0 <= y < h else ground   # noqa: E731, B023
        for y in range(-1, h):
            for x in range(-1, w):
                for d, (dx, dy) in (('east', (1, 0)), ('south', (0, 1))):
                    p = (at(x, y), at(x + dx, y + dy))
                    assert p in legal[d], f'landmark {name}: {d} pair {p} at ({x}, {y}) never occurs in Emerald and is not approved'
        def cell(m):
            own = [[*c[1:], 1] for s in approved if s['secondary'] == sec for c in s.get('cells', []) if c[0] == m]   # noqa: B023  (a door a script opens stands in no map)
            seen = kb['cells']['general' if m < NUM_PRIMARY else sec].get(str(m)) or own   # noqa: B023
            c = max(seen, key=lambda t: t[2])
            elev = 3 if m >= NUM_PRIMARY and c[1] == look.get('level') else c[1]   # noqa: B023
            return (m if m < NUM_PRIMARY else f'{sec}:{m}', c[0], elev, 'landmark')   # noqa: B023
        out[name] = {**{k: look[k] for k in ('secondary', 'door', 'wide', 'ring', 'sea', 'up', 'reward') if k in look}, 'w': w, 'h': h,
                     'cells': [None if m == ground else cell(m) for r in rows for m in r]}
    return out


def rockCell(kb, m):
    """(metatile, collision, elevation) of a rock's tile: what Emerald gives it most, blocked;
    'landmark' keeps it apart from the field's own state of that tile."""
    _, elev, _ = max((t for t in kb['cells']['general'][str(m)] if t[0]), key=lambda t: t[2])
    return m, 1, elev, 'landmark'


def reliefCells(kb):
    """Relief's states by name; collision and elevation are ones Emerald gives each metatile."""
    out = {'cliff': {k: (m, 1, 0, 'landmark') for k, m in CLIFF.items()}, 'stairs': [(m, 0, 3, 'landmark') for m in STAIRS],
           'ledge': [(m, 1, 0, 'landmark') for m in LEDGE]}
    out['cliff']['top'] = (CLIFF_TOP, 0, 3, 'landmark')
    # the mountain or the pit of a cave (mountain.js, pit.js): rock nobody stands on, the foot of a tall wall, Route 116's doorway
    out['rock'] = {k: (m, c, 0, 'landmark') for k, (m, c) in ROCK.items()}
    out['rims'] = [{k: (m, 0, e, 'landmark') for k, m in PIT_RIM.items()} for e in PIT_HEIGHTS]
    own = [c for s in json.load(open(os.path.join(ROOT, 'overworld', 'approvedPairs.json')))['sets'] if s['secondary'] == 'general' for c in s.get('cells', [])]
    for m, c, e, _ in [*out['cliff'].values(), *out['stairs'], *out['ledge'], *out['rock'].values(), *(c for r in out['rims'] for c in r.values())]:
        assert [c, e] in [t[:2] for t in kb['cells']['general'][str(m)]] or [m, c, e] in own, f'{m} never carries collision {c}, elevation {e}'
    return out


def volcanoCells(kb):
    """The volcano's states by role: nobody walks on it but through its door."""
    def cell(m, c=1):
        seen = kb['cells']['lavaridge'][str(m)]
        best = max([t for t in seen if t[0] == c] or seen, key=lambda t: t[2])       # the crater's rim is only ever open ground; the cliffs close it in
        return f'lavaridge:{m}', best[0], best[1], 'landmark'
    return {'cliff': {k: cell(m) for k, m in RED_CLIFF.items()}, 'rock': {k: cell(m, 0 if k == 'door' else 1) for k, m in RED_ROCK.items()},
            'crater': [[cell(m) for m in row] for row in CRATER]}


def raisedCells(kb):
    """The raised bridge's states, each at Route 120's collision and elevation."""
    def cell(m):
        (coll, elev, _n), = kb['cells'][RAISED_SECONDARY][str(m)]
        return f'{RAISED_SECONDARY}:{m}', coll, elev, 'landmark'
    assert [0, 0] in [t[:2] for t in kb['cells']['general'][str(CLIFF_TOP)]]
    return {'deck': [[cell(m) for m in row] for row in RAISED['deck']], 'shadow': [cell(m) for m in RAISED['shadow']], 'beside': (CLIFF_TOP, 0, 0, 'landmark')}


def sheerCells(kb):
    """The sheer cliff's states by name (sheer.js): General's own, its ground at the height of the walkway, and all of engine/sheerCliffs."""
    with open(os.path.join(ROOT, 'engine', 'sheerCliffs', 'metatiles.json'), encoding='utf-8') as f:
        added = json.load(f)
    out = {k: (m, *c, 'landmark') for k, (m, *c) in SHEER_GENERAL.items()}
    for m, c, e, _ in out.values():
        assert [c, e] in [t[:2] for t in kb['cells']['general'][str(m)]], f'{m} never carries collision {c}, elevation {e}'
    return {**out, **{m['name']: (f'{added["secondary"]}:{m["id"]}', m['collision'], m['elevation'], 'landmark') for m in added['metatiles'] if not m['name'].startswith('shop')}}


def deckCells():
    """The Cycling Road's tiles by name (deck.js): all of engine/cyclingRoad, and General's shaded grass."""
    with open(os.path.join(ROOT, 'engine', 'cyclingRoad', 'metatiles.json'), encoding='utf-8') as f:
        added = json.load(f)
    return {'28': (28, 0, 3, 'landmark'), **{m['name']: (f'{added["secondary"]}:{m["id"]}', m['collision'], m['elevation'], 'landmark') for m in added['metatiles']}}


def waterCells(kb, sec):
    """{(key, collision, elevation): class} of the water, bank and bridge states; each must occur in vanilla or be one of our own ends."""
    out = {(m, 0, 1): 'W' for m in [*WATER_SHAPES.values(), *OCEAN_SHAPES.values()]}
    out.update({c: 'G' for c in BANK_CELLS})
    out.update({rockCell(kb, m): 'X' for m in {m for rs in [*SMALL_ROCKS.values(), [*BLOCK_ROCKS.values()]] for r in rs for m in r}})
    out.update({(m, 1, 0, 'landmark'): 'X' for b in BOULDERS.values() for m in b.values()})
    for part, ids in BRIDGE_CELLS.items():
        out.update({(f'{sec}:{m}', 0, 1 if part == 'ewShadow' else 3): 'B' for m in ids})
    for m, c, e, *mark in out:
        if m in {v for b in BOULDERS.values() for v in b.values()}:
            continue        # no Emerald map has them: approved with 'as' and 'cells'
        seen = kb['cells']['general' if isinstance(m, int) else sec][str(numericId(m))]
        assert any((x[0], x[1]) == (c, e) for x in seen), f'{m} never carries collision {c}, elevation {e}'
    return out


def build(engine, sec):
    kb = loadKb()
    secOf = lambda c: '' if isinstance(c[0], int) or c[0].startswith(sec + ':') else c[0].split(':')[0]   # noqa: E731
    atlas = json.load(open(os.path.join(ROOT, 'overworld', 'featureAtlas.json')))
    ns = loadClassifier(engine)
    routes = loadRoutes(engine, ns)
    assert [r['route'] for r in routes] == atlas['routes'], 'atlas routes changed'

    ours = lambda k: isinstance(k, int) or k.startswith(sec + ':')   # noqa: E731
    count, cls = collections.Counter(), {}
    pairCount = {'east': collections.Counter(), 'south': collections.Counter()}
    for r in routes:
        w, h, cells = r['w'], r['h'], r['cells']
        for i, c in enumerate(cells):
            if not ours(keyOf(c)):
                continue
            count[c] += 1
            cls.setdefault(c, collections.Counter())[r['cl'][i]] += 1
            x, y = i % w, i // w
            for d, (dx, dy) in (('east', (1, 0)), ('south', (0, 1))):
                if x + dx < w and y + dy < h:
                    o = cells[(y + dy)*w + x + dx]
                    if ours(keyOf(o)):
                        pairCount[d][(c, o)] += 1

    # the collision and elevation each free class carries most: the open field's flat level
    level = {}
    for k in FREE_CLASSES:
        ce = collections.Counter()
        for c, n in count.items():
            if cls[c].most_common(1)[0][0] == k:
                ce[(c[1], c[2])] += n
        level[k] = ce.most_common(1)[0][0]

    # stamp cells join the alphabet as stamp-only states
    stampCells = set()
    usable = []
    for f in atlas['features']:
        if f['type'] != 'hardStamp' or (f['secondaries'] and sec not in f['secondaries']):
            continue
        usable.append(f)
        for c in f['cells']:
            if c != '.':
                stampCells.add((c[0], c[1], c[2]))
    wet = waterCells(kb, sec) if sec == BRIDGE_SECONDARY else {}
    bank = set(BANK_CELLS) if wet else set()
    kit = buildingCells(engine) if wet else {}
    walls = {c for b in kit.values() for c in b['cells']}
    paved = pavedCity(engine, kb, sec) if wet else {}
    if paved:
        walls |= {c for g in ('paving', 'stone') for c in [paved[g]['fill'], *paved[g]['corners'].values()]} | {c for p in paved['pieces'].values() for c in p['cells']} | set(paved['railing'].values())
    looks = landmarkLooks(kb) if wet else {}
    cities = cityLooks(kb, looks) if wet else {}
    relief = reliefCells(kb) if wet else {}
    red = volcanoCells(kb) if wet else {}
    raised = raisedCells(kb) if wet else {}
    sheer = sheerCells(kb) if wet else {}
    deck = deckCells() if wet else {}
    marks = {c for b in [*looks.values(), *(p for t in cities.values() for p in t['pieces'].values())] for c in b['cells'] if c} | {c for t in cities.values() for c in [t['street']['fill'], *t['street']['corners'].values()]} | ({*relief['cliff'].values(), *relief['stairs'], *relief['ledge'], *relief['rock'].values(), *(c for r in relief['rims'] for c in r.values()),
                                                                           *red['cliff'].values(), *red['rock'].values(), *(c for row in red['crater'] for c in row),
                                                                           *(c for row in raised['deck'] for c in row), *raised['shadow'], raised['beside'], *sheer.values(), *deck.values()} if relief else set())
    keys = sorted(set(count) | stampCells | set(wet) | walls | marks, key=lambda c: (numericId(keyOf(c)), c[1], c[2], secOf(c), len(c)))
    yards = dayCares(engine, kb) if wet else {}
    fence = [c for c in dict.fromkeys(c for y in yards.values() for c in y['cells'] if c) if c not in set(keys)]       # last, so that every other state keeps its number
    keys += fence
    index = {c: i for i, c in enumerate(keys)}

    states = []
    for c in keys:
        mid = numericId(keyOf(c))
        own = secOf(c) or sec
        beh = behaviourOf(kb, own, mid)
        walk, jump = walkInfo(beh, c[1])
        k = 'M' if c in walls else wet[c] if c in wet else cls[c].most_common(1)[0][0] if c in cls else 'M' if c in marks or c in fence else '?'
        free = c in count and c not in wet and c not in walls and k in FREE_CLASSES and (c[1], c[2]) == level[k]
        states.append({'id': mid, 'coll': c[1], 'elev': c[2], 'cls': k, 'behaviour': beh, 'count': count.get(c, 0),
                       'walk': walk, 'jump': jump, 'free': free, **({'sec': own} if own != sec else {})})

    out = {'format': RULES_FORMAT, 'engine': kb['engine'], 'secondary': sec, 'routes': atlas['routes'],
           'freeClasses': FREE_CLASSES, 'level': {k: list(v) for k, v in level.items()}, 'states': states}
    approved = loadApproved(sec) if wet else {'east': set(), 'south': set()}
    for d in ('east', 'south'):
        # a tile of another tileset only ever meets General tiles and its own, by that tileset's pairs
        legal = {s: standIns(legalPairs(kb, s or sec, d) | (approved[d] if not s else approvedFor(s, d))) for s in {secOf(c) for c in keys}}
        if wet:      # a raised bridge's hill stands right at the bank; every other hill keeps off the water
            legal[''] |= {p for p in approvedFor(RAISED_SECONDARY, d) if max(p) < NUM_PRIMARY}
            legal[''] |= {p for p in approvedFor('sheercliffs', d) if max(p) < NUM_PRIMARY}      # General's rim at a sheer cliff's water
            legal[''] |= {p for p in approvedFor('cyclingroad', d) if max(p) < NUM_PRIMARY}      # the shaded grass beside the Cycling Road
        ids = [(c, numericId(keyOf(c)), secOf(c)) for c in keys]
        out[d] = [[index[a], index[b], pairCount[d].get((a, b), 0)] for a, i, s in ids for b, j, t in ids
                  if (i, j) in legal[s or t] and (s == t or min(i, j) < NUM_PRIMARY)]

    freeIdx = {i for i, s in enumerate(states) if s['free']}
    nb = {d: collections.defaultdict(set) for d in ('east', 'west', 'south', 'north')}
    for a, b, _n in out['east']:
        nb['east'][a].add(b)
        nb['west'][b].add(a)
    for a, b, _n in out['south']:
        nb['south'][a].add(b)
        nb['north'][b].add(a)
    step = {'east': (1, 0), 'west': (-1, 0), 'south': (0, 1), 'north': (0, -1)}
    out['stamps'] = []
    for f in usable:
        w, h = f['w'], f['h']
        grid = [None if c == '.' else index[(c[0], c[1], c[2])] for c in f['cells']]
        placeable = True
        for i, s in enumerate(grid):
            if s is None:
                continue
            x, y = i % w, i // w
            for d, (dx, dy) in step.items():
                nx, ny = x + dx, y + dy
                inside = 0 <= nx < w and 0 <= ny < h and grid[ny*w + nx] is not None
                if not inside and not (nb[d][s] & freeIdx):
                    placeable = False
        out['stamps'].append({'id': f['id'], 'kind': f['kind'], 'w': w, 'h': h, 'cells': grid, 'ports': f['ports'],
                              'count': f['count'], 'placeable': placeable})
    # 2x2 micro-patterns (atlas micro) whose four cells are all states: soft weights for the solver
    out['micro'] = []
    for m in atlas['micro']:
        q = [(c[0], c[1], c[2]) for c in m['cells']]
        if all(c in index and c not in fence for c in q):
            out['micro'].append([index[c] for c in q] + [m['count']])
    # the road piece: Emerald's dirt-path edge set (General fills 1 = grass and ROAD_FILL = dirt, O4 KB edgeSets).
    # Vanilla draws it corner-based (16-tile scheme) with the 4 straight edges and 4 outer corners only: no inner
    # corner exists, so where a path turns the cell in the crook is plain dirt (Route 117). pathArt lists every metatile of the path edge sets, so the
    # solver can keep path art off the open field.
    sets = {tuple(e['fills']): e for e in kb['edgeSets']['sets'] if e['context'] == 'general'}
    road = sets[(1, ROAD_FILL)]
    assert road['scheme'] == '16-tile', road['scheme']
    fieldKey = lambda m: (m, 0, level['P'][1]) if (m, 0, level['P'][1]) in index else None   # noqa: E731
    out['road'] = {'fill': ROAD_FILL, 'fillState': index[(ROAD_FILL, 0, level['P'][1])],
                   'corners': {t['corners']: index[fieldKey(t['tile'])] for t in road['tiles']}}
    out['pathArt'] = sorted({m for f in PATH_SETS for m in [f] + [t['tile'] for t in sets[(1, f)]['tiles'] + sets[(1, f)]['extras']]})
    if wet:
        at = lambda m, e: index[(m if m < NUM_PRIMARY else f'{sec}:{m}', 0, e)]   # noqa: E731
        out['water'] = {'shapes': {k: at(m, 1) for k, m in WATER_SHAPES.items()}, 'bank': sorted(index[c] for c in bank),
                        'edgeOnly': [],
                        'ocean': {k: at(m, 1) for k, m in OCEAN_SHAPES.items()},
                        'rocks': {'small': {k: [[index[rockCell(kb, m)] for m in r] for r in rs] for k, rs in SMALL_ROCKS.items()},
                                  'block': {k: [index[rockCell(kb, m)] for m in r] for k, r in BLOCK_ROCKS.items()},
                                  'boulder': {k: {shape: index[(m, 1, 0, 'landmark')] for shape, m in b.items()} for k, b in BOULDERS.items()}}}
        out['bridge'] = {k: [at(m, 1 if k == 'ewShadow' else 3) for m in ids] for k, ids in BRIDGE_CELLS.items()}
    if kit:
        out['buildings'] = {n: {**b, 'cells': [None if c is None else index[c] for c in b['cells']]} for n, b in [*kit.items(), *yards.items()]}
    if paved:
        out['paved'] = {**{g: {'fill': index[paved[g]['fill']], 'corners': {k: index[c] for k, c in paved[g]['corners'].items()}} for g in ('paving', 'stone')},
                        'pieces': {n: {**p, 'cells': [index[c] for c in p['cells']]} for n, p in paved['pieces'].items()}, 'railing': {k: index[c] for k, c in paved['railing'].items()}}
    if cities:
        out['cityLooks'] = {n: {**t, 'street': {'fill': index[t['street']['fill']], 'corners': {k: index[c] for k, c in t['street']['corners'].items()}},
                                'pieces': {k: {**p, 'cells': [index[c] if c else None for c in p['cells']]} for k, p in t['pieces'].items()}} for n, t in cities.items()}
    if looks:
        out['landmarks'] = {n: {**b, 'cells': [index[c] if c else None for c in b['cells']]} for n, b in looks.items()}
    if relief:
        out['relief'] = {'cliff': {k: index[c] for k, c in relief['cliff'].items()}, 'stairs': [index[c] for c in relief['stairs']],
                         'ledge': [index[c] for c in relief['ledge']], 'rock': {k: index[c] for k, c in relief['rock'].items()},
                         'rims': [{k: index[c] for k, c in r.items()} for r in relief['rims']]}
        out['volcano'] = {'secondary': 'lavaridge', 'cliff': {k: index[c] for k, c in red['cliff'].items()}, 'rock': {k: index[c] for k, c in red['rock'].items()},
                          'crater': [[index[c] for c in row] for row in red['crater']]}
        out['raised'] = {'secondary': RAISED_SECONDARY, 'deck': [[index[c] for c in row] for row in raised['deck']],
                         'shadow': [index[c] for c in raised['shadow']], 'beside': index[raised['beside']]}
        out['sheer'] = {'secondary': 'sheercliffs', 'tiles': {k: index[c] for k, c in sheer.items()}}
        out['deck'] = {'secondary': 'cyclingroad', 'tiles': {k: index[c] for k, c in deck.items()}}
    out['templates'] = [{'id': f['id'], 'w': f['w'], 'h': f['h'], 'classes': f['classes'], 'count': f['count']}
                        for f in atlas['features'] if f['type'] == 'softTemplate'
                        and (not f['secondaries'] or sec in f['secondaries'])]
    log(f"{sec}: {len(states)} states ({len(freeIdx)} free), {len(out['east'])} east and {len(out['south'])} south "
        f"pairs, {len(out['stamps'])} stamps ({sum(s['placeable'] for s in out['stamps'])} placeable in open field), "
        f"{len(out['micro'])} micro-patterns, {len(out['templates'])} templates")
    return out


def main(engine, sec, outPath):
    out = build(engine, sec)
    with open(outPath, 'w') as f:
        json.dump(out, f, separators=(',', ':'))
        f.write('\n')
    log(f'wrote {outPath}')


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    sec = sys.argv[2] if len(sys.argv) > 2 else 'petalburg'
    main(sys.argv[1], sec, sys.argv[3] if len(sys.argv) > 3
         else os.path.normpath(os.path.join(ROOT, 'overworld', 'solver', f'rules-{sec}.json')))
