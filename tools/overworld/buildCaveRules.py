"""Rules for cave floors (overworld/solver/cave.js): every look's tiles by the part they play, and the neighbour pairs Emerald's
own caves show between them, plus those the owner approved (overworld/approvedPairs.json, the sets each look names under "sets"). Written from the O4 knowledge base; ids are read off Emerald's maps, named by each look.

Usage: python3 tools/overworld/buildCaveRules.py      writes overworld/solver/rules-cave.json
"""
import collections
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
          'wall': {'S': [644], 'SW': [645], 'SE': [646], 'E': [653], 'W': [654], 'N': [636], 'NW': [637], 'NE': [638], 'inSE': [518], 'inSW': [519], 'inNE': [547, 546], 'inNW': [546, 547]},
          # a cave mouth in a wall, as Route 127's to the Marine Cave, in a rise of its own three tiles high; mouth: which tile of it the diver swims into
          'mouth': {'at': [2, 3], 'cells': [[525, 526, 526, 526, 527], [533, 531, 531, 531, 535], [541, 542, 550, 542, 543], [644, 644, 558, 644, 644]]}}
# What lies behind such a mouth (overworld/solver/diveSpot.js): the Marine Cave's own way in from the sea, where a diver comes up anywhere, and the
# two rooms of the Sealed Chamber, three walls deep, whose shapes and mounds diveSpot.js draws. up: where a diver is who came down from the chamber
PASSAGE = {'secondary': 'underwater', 'border': 531, 'music': 'MUS_UNDERWATER', 'back': [9, 8], 'up': [9, 6], 'cells': [
    [531]*20, [531]*3 + [518] + [542]*11 + [519] + [531]*4, [531]*3 + [532, 531, 518] + [542]*7 + [519, 531, 530] + [531]*4, [531]*3 + [532, 518, 543] + [531]*7 + [541, 519, 530] + [531]*4,
    [531]*3 + [532, 532, 531, 518] + [542]*5 + [519, 531, 530, 530] + [531]*4, [531]*3 + [532, 532, 531, 532, 518, 542, 542, 542, 519, 530, 531, 530, 530] + [531]*4,
    *[[531]*3 + [532, 532, 531, 532, 532, 552, 552, 552, 530, 530, 531, 530, 530] + [531]*4]*2, [531]*3 + [532, 532, 531, 532, 532, 552, 548, 552, 530, 530, 531, 530, 530] + [531]*4,
    [531]*3 + [546]*5 + [555, 556, 557] + [546]*5 + [531]*4]}
SEALED = {'secondary': 'cave', 'floor': 513, 'border': 35, 'music': 'MUS_SEALED_CHAMBER',
          'outer': {'N': 537, 'NW': 539, 'NE': 540, 'W': 530, 'E': 528, 'SW': 548, 'SE': 547, 'foot': 615, 'S': 521, 'door': [[608, 554, 555, 556, 609], [553, 562, 563, 564, 553]], 'mound': [[520, 521, 522], [536, 565, 538]],
                    'pool': [[384, 393, 393, 393, 385], [400, 342, 342, 342, 402], [400, 342, 327, 342, 402]], 'under': 607},
          'inner': {'N': 761, 'NW': 747, 'NE': 748, 'W': 754, 'E': 752, 'SW': 756, 'SE': 755, 'foot': 745, 'S': 745, 'mat': 519, 'exit': [741, 742, 743], 'pillar': [[744, 745, 746], [752, 753, 754], [760, 567, 762]],
                    'altar': [[748, 753, 753, 753, 747], [752, 753, 753, 753, 754], [760, 567, 567, 567, 762]]}}


# A deep forest (overworld/solver/forest.js), as Petalburg Woods is drawn: trees two tiles wide whose crowns stand over the tile behind them (crownTall over
# tall grass), fences either side of a dirt path at its gates, and General's pond, whose bank to the south belongs to the ground
WOODS = {'secondary': 'rustboro', 'grass': 1, 'tall': 13, 'path': 517, 'low': 329, 'gate': {'N': 515, 'S': 516}, 'ledge': GRASS_LEDGE, 'border': [468, 469, 476, 477],
         'tree': {'crown': [462, 463], 'crownTall': [454, 455], 'top': [468, 469], 'topW': 470, 'topE': 471, 'body': [476, 477], 'foot': [484, 485], 'footW': 486, 'footE': 487},
         'pond': {'fill': 161, 'n': 177, 'nw': 176, 'ne': 178, 'w': 184, 'e': 186, 'cnw': 192, 'cne': 194, 'bank': 2}, 'music': 'MUS_PETALBURG_WOODS'}


# A cemetery (overworld/solver/graves.js), as the inside of Mt. Pyre is drawn: gravestones on a tiled floor, darker right below a wall and along the floor's west side
GRAVES = {'secondary': 'facility', 'black': 513, 'floor': 742, 'shade': 743, 'grave': 750, 'graveShade': 806, 'pale': 749, 'steps': 734, 'beside': [744, 745], 'mat': [518, 519],
          'wall': {'plain': [751, 759], 'post': [740, 748], 'gapW': [746, 747]}, 'up': [[691, 692, 693], [699, 700, 701]], 'down': [[707, 708, 709], [715, 716, 717]], 'music': 'MUS_MT_PYRE'}


# A tower (overworld/solver/pillar.js), as the inside of Sky Pillar is drawn: a wall two tiles high to the north, its shadow, pits, rubble, cracked ground
PILLAR = {'secondary': 'pacifidlog', 'black': 513, 'wall': [551, 559], 'floor': 701, 'shade': 702, 'cracked': 566, 'rubble': [527, 543], 'shadeRubble': [519, 535], 'mat': [546, 547],
          'up': [[571, 572, 573], [579, 580, 581]], 'down': [[571, 572, 573], [579, 588, 581]],
          'pit': {'nw': 568, 'n': 569, 'ne': 570, 'w': 576, 'fill': 577, 'e': 578, 'sw': 585, 's': 589, 'se': 586}, 'music': 'MUS_MT_CHIMNEY'}
# Sky Pillar's floors without wild Pokémon have tiles of their own that look the same
PILLAR_SAME = {564: 701, 565: 702}


# A shipwreck (overworld/solver/wreck.js), as the inside of the Abandoned Ship is drawn: decks of corridors round blocks of cabins, and the cabins behind their doors
WRECK = {'secondary': 'insideship', 'black': 513, 'hull': [[520, 521, 680, 681], [528, 529, 688, 689]], 'shade': 515, 'floor': 514, 'holeW': 685, 'holeE': 684, 'mat': [667, 668],
         'down': [[522, 523], [514, 531]], 'up': [[545, 545], [553, 671], [678, 679]],
         'block': {'top': [536, 540], 'joint': [539, 537], 'notch': {'open': 538, 'locked': 564}, 'fill': [560, 561, 562], 'face': [[549, 550], [557, 558]], 'faceJoint': [[548, 546], [556, 554]],
                   'door': {'open': [547, 555], 'locked': [547, 563], 'broken': [686, 694]}, 'east': 516, 'under': [517, 518, 519]},
         'cabin': {'wall': [[566, 551, 567], [574, 559, 575]], 'nw': 570, 'n': 571, 'w': 573, 'floor': 568, 'inner': 572, 'bedInner': 614, 'mat': [612, 613], 'holeW': 683, 'holeE': 682,
                   'door': {'open': [[661, 611, 662], [669, 663, 670]], 'broken': [[661, 687, 662], [669, 695, 670]]}, 'passage': 573, 'linkE': [583, 591, 571], 'linkW': [582, 590, 571],
                   'bedW': [[576, 577, 578], [584, 585, 586], [592, 593, 570], [600, 601, 573], [570, 571, 572]], 'bedWDoor': [619, 627], 'bedE': [[579, 580, 581], [587, 588, 589], [571, 596, 597], [568, 604, 605], [568, 571, 571]], 'bedEDoor': [621, 629],
                   'table': [[598, 599], [606, 607]], 'small': [608, 609, 610]},
         'water': {'nw': 384, 'n': 393, 'ne': 385, 'w': 400, 'fill': 368, 'e': 402}, 'music': 'MUS_ABANDONED_SHIP'}
# Emerald's own maps of the ship end in these tiles, west, east, north and south, with its black border beyond: a deck here is several such maps in one
WRECK_ENDS = {'W': [393, 515, 520, 528, 545, 553, 566, 574, 667, 678, 685], 'E': [514, 515, 518, 520, 523, 528, 531, 548, 556, 561, 567, 575, 684], 'N': [520, 521, 545, 551, 560, 561, 566, 567, 576, 577, 578, 579, 580, 581, 611, 619, 621, 661, 662, 680, 681, 687],
              'S': [400, 402, 514, 515, 568, 573, 574, 575, 606, 607, 608, 609, 610, 612, 613, 667, 668, 682, 683]}
# and what the owner saw on the sketch: deeper water without its dark patches, and a flood in the middle of a deck rather than against a block
WRECK_FLOOD = {'east': [(513, 368), (368, 513), (393, 513), (385, 514), (402, 514), (514, 384), (514, 400)], 'south': [(368, 513), (514, 384), (514, 393), (514, 540)]}
# a door and a doorway look the same open and locked
WRECK_SAME = {538: 564, 564: 538, 555: 563, 563: 555}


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


# A coral reef (overworld/solver/seabed.js, engine/coralReef): the seabed's parts in Team Aqua's tiles, and what grows on its sand and its rock
def reefTiles():
    n = named('coralReef')
    pieces = {}
    for name, i in n.items():
        base, *at = name.rsplit(' ', 2)
        if len(at) == 2 and at[0].isdigit() and at[1].isdigit():
            pieces.setdefault(base, {}).setdefault(int(at[0]), []).append(i)
    whole = {k: [rows[j] for j in sorted(rows)] for k, rows in pieces.items()}
    rise = [[n[f'rise {j} W'], *[n[f'rise {j} M']]*3, n[f'rise {j} E']] for j in range(4)]
    rise[3][2] = n['cave mouth']
    return {'secondary': 'coralreef', 'music': 'MUS_UNDERWATER', 'top': n['rock'], 'dark': n['sand'], 'light': n['light'], 'weed': n['seaweed'], 'clump': 45,
            'shade': {s: n[f'sand, light {t}'] for s, t in (('N', 'S'), ('S', 'N'), ('W', 'E'), ('E', 'W'), ('NW', 'SE'), ('NE', 'SW'), ('SW', 'NE'), ('SE', 'NW'))},
            'wall': {s: [n['wall ' + (f'in {s[2:]}' if s.startswith('in') else s)]] for s in ('S', 'SW', 'SE', 'E', 'W', 'N', 'NW', 'NE', 'inSE', 'inSW', 'inNE', 'inNW')},
            'mouth': {'at': [2, 3], 'cells': rise}, 'sandPer': 7, 'rockPer': 35,
            'onSand': [v for k, v in whole.items() if 'on rock' not in k], 'onRock': [v for k, v in whole.items() if 'on rock' in k]}


def reefPairs(look):
    """What may stand beside what on a reef, from the shape of the ground alone: rock at least two tiles thick each way beside sand, its patches of light, the rise over a cave mouth, and
    whatever grows there wherever the ground it grows on may be. Written without a look at overworld/solver/seabed.js, which it is there to check."""
    wall, sand, rock, out = look['wall'], look['dark'], look['top'], {'east': set(), 'south': set()}

    def tile(g, x, y):          # g: which cells are rock, one more on every side
        if not g[y][x]:
            return sand
        if not any(all(g[y + j][x + i] for j in (0, b) for i in (0, a)) for a in (-1, 1) for b in (-1, 1)):
            return None
        north, south, west, east = not g[y - 1][x], not g[y + 1][x], not g[y][x - 1], not g[y][x + 1]
        if (north and south) or (west and east):
            return None
        side = ('N' if north else 'S' if south else '') + ('W' if west else 'E' if east else '')
        inner = [d for d, a, b in (('SE', 1, 1), ('SW', -1, 1), ('NE', 1, -1), ('NW', -1, -1)) if not g[y + b][x + a]]
        if side or not inner:
            return wall[side][0] if side else rock
        return wall['in' + inner[0]][0] if len(inner) == 1 else None

    for bits in range(1 << 12):
        cells = [bits >> k & 1 for k in range(12)]
        for d, g, other in (('east', [cells[4*j:4*j + 4] for j in range(3)], (2, 1)), ('south', [cells[3*j:3*j + 3] for j in range(4)], (1, 2))):
            a, b = tile(g, 1, 1), tile(g, *other)
            if a is not None and b is not None:
                out[d].add((a, b))

    def scene(rows):
        for y, row in enumerate(rows):
            for x, v in enumerate(row):
                if x + 1 < len(row):
                    out['east'].add((v, row[x + 1]))
                if y + 1 < len(rows):
                    out['south'].add((v, rows[y + 1][x]))
    s, light = look['shade'], look['light']
    scene([[sand]*6, [sand, s['NW'], s['N'], s['N'], s['NE'], sand], *[[sand, s['W'], light, light, s['E'], sand]]*2, [sand, s['SW'], s['S'], s['S'], s['SE'], sand], [sand]*6])
    face = wall['S'][0]
    # a pool at the map's edge has its light right up to the rock
    for v in (light, s['N'], s['S']):
        out['east'] |= {(wall['E'][0], v), (v, wall['W'][0])}
    for v in (light, s['W'], s['E']):
        out['south'] |= {(face, v), (v, wall['N'][0])}
    scene([[rock]*7, *[[rock, *r, rock] for r in look['mouth']['cells'][:3]], [face, *look['mouth']['cells'][3], face], [sand]*7])
    # a piece: inside, its own neighbours; outside, whatever the bare ground may stand by
    stands = {sand: [look['weed']], rock: []}
    edges = {'east': (collections.defaultdict(set), collections.defaultdict(set)), 'south': (collections.defaultdict(set), collections.defaultdict(set))}
    for ground, pieces in ((sand, look['onSand'] + [[[look['weed']]]]), (rock, look['onRock'])):
        for p in pieces:
            scene(p)
            for y, row in enumerate(p):
                for x, v in enumerate(row):
                    if x == 0:
                        edges['east'][1][ground].add(v)
                    if x == len(row) - 1:
                        edges['east'][0][ground].add(v)
                    if y == 0:
                        edges['south'][1][ground].add(v)
                    if y == len(p) - 1:
                        edges['south'][0][ground].add(v)
    for t in s:          # sand at a patch of light is bare sand on the sides away from it
        for side in t:
            edges['east' if side in 'WE' else 'south'][side in 'WN'][sand].add(s[t])
    for d, (first, second) in edges.items():
        out[d] |= {(a, b) for g, h in list(out[d]) if {g, h} & set(stands) for a in {g, *first.get(g, ())} for b in {h, *second.get(h, ())}}
    return {d: sorted(list(p) for p in v) for d, v in out.items()}


def reef():
    look = reefTiles()
    with open(os.path.join(OVERWORLD, '..', 'engine', 'coralReef', 'metatiles.json'), encoding='utf-8') as f:
        solid = [m['id'] for m in json.load(f)['metatiles'] if m['collision']]
    return {**look, 'solid': solid, **reefPairs(look)}


# A trick house (overworld/solver/trick.js), as the eight rooms of Emerald's: low walls by the sides they go on to (1 east, 2 south, 4 west, 8 north), its
# buttons and holes, warp pads, polished floor with iron balls, and what each turns into: a button pressed, a hole shut, the door open. door: open here, shut by a script until the code is written on it
TRICK = {'secondary': 'trickhousepuzzle', 'music': 'MUS_TRICK_HOUSE', 'black': 1, 'floor': 520, 'shade': 528, 'mat': [529, 530], 'scroll': 531, 'hole': 617, 'button': 600, 'pad': 647, 'shutHole': 618, 'pressed': 601, 'shutDoor': 631, 'openDoor': 523,
         'back': {'plain': [513, 521], 'window': [517, 525], 'beam': [518, 526, 534]}, 'door': [[514, 623, 516], [522, 631, 524]], 'slick': {'floor': 619, 'ball': 620, 'ballMat': 532, 'ballShade': 533},
         'wall': {'0': 644, '1': 641, '2': 640, '3': 649, '4': 643, '5': 642, '6': 650, '7': 659, '8': 656, '9': 657, '10': 648, '11': 652, '12': 658, '13': 660, '14': 651}}


# what a thing in a trick house stands on: floor, polished floor, floor in the wall's shade, the shut door
TRICK_ON = {600: 520, 601: 520, 617: 520, 618: 520, 647: 520, 531: 520, 532: 520, 620: 619, 533: 528, 534: 528, 523: 631}


def trickPairs():
    """Pairs Emerald's eight rooms don't show, but show with the bare floor in the place of what stands on it: a button, a hole, a pad or the scroll beside any end of a wall, a ball on the last row of polished floor."""
    with open(os.path.join(OVERWORLD, 'metatileKb.json'), encoding='utf-8') as f:
        near = json.load(f)['adjacency']['trickhousepuzzle']
    ids, out = sorted(set(gather(TRICK)) - {TRICK['black']}), {}
    for d in ('east', 'south'):
        shown = {(a, b) for a, b, _ in near[d]}
        out[d] = [[a, b] for a in ids for b in ids if (a, b) not in shown and (TRICK_ON.get(a, a), TRICK_ON.get(b, b)) in shown and not (d == 'south' and b == 534)]
    return {**out, 'cells': [[523, 0, 3], [601, 0, 3], [618, 0, 0]]}


def trick(kb):
    ids, seen = set(gather(TRICK)), kb['cells']['trickhousepuzzle']
    most = {m: max(seen[str(m)], key=lambda c: c[2])[:2] for m in ids if str(m) in seen}
    return {**TRICK, 'solid': sorted(m for m, c in most.items() if c[0]), 'elevation': {str(m): c[1] for m, c in sorted(most.items())}, **{d: sorted([a, b] for a, b, _ in kb['adjacency']['trickhousepuzzle'][d] if a in ids and b in ids) + trickPairs()[d] for d in ('east', 'south')}}


def sealed():
    return {**SEALED, 'passage': PASSAGE}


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


def brickTiles():
    """A sewer of brick (overworld/solver/sewer.js, engine/brickSewer), its tiles by name; things: how often each stands along a wall, against the others."""
    n = named('brickSewer')
    return {'look': 'brick', 'secondary': 'bricksewer', 'black': n['black'], 'music': 'MUS_AQUA_MAGMA_HIDEOUT', 'names': n, 'drains': 0.2, 'grates': 0.12, 'gap': [2, 6],
            'things': {'arch': 4, 'pipes': 3, 'upright': 2, 'outlet': 3, 'lamp': 3, 'valve': 1, 'barrel': 1, 'can': 1, 'bag': 1}}


def brickPairs():
    """What may stand beside what in the brick sewer: a face of three rows with black over it and something open under it; things on the face stand whole, with bare brick, black or an
    opening beside them. Written without a look at overworld/solver/sewer.js, which it is there to check."""
    n, east, south = named('brickSewer'), set(), set()
    plain = ['brick a', 'brick b']
    dry, wet = ['floor a', 'floor b', 'grate'], ['water']
    dryTop, wetTop = ['floor, in shadow a', 'floor, in shadow b'], ['water, in shadow']
    ledge = [f'water, ledge {k}' for k in ('W', 'a', 'b', 'E', 'drain')]
    props = {'barrel, top': 'barrel', 'trash can, top': 'trash can'}
    # things on the face: columns of what may stand in rows one to three, and what each needs under it
    one = [[plain, ['lamp', 'valve'], ['brick, foot'], None], [plain, plain, ['brick, foot'], ['trash bag']], [['pipe, top'], ['pipe, upright'], ['pipe, upright'], ['pipe, foot', 'pipe, foot in water']],
           [['ladder 0'], ['ladder 1'], ['ladder 2'], dryTop], *[[plain, plain, [top], [low]] for top, low in props.items()]]
    bare, across = [plain, plain, ['brick, foot'], None], [plain, plain, ['pipe, across', 'pipe, across, ring'], None]
    down = lambda k: [['pipe, top'], ['pipe, upright'], [f'pipe, {k}'], None]          # noqa: E731
    arch = lambda mid, low, under: [[plain, ['arch 1 0'], ['arch 2 0'], None], *[[[f'arch 0 {i}'], [mid if i == 2 else f'arch 1 {i}'], [low if i == 2 else f'arch 2 {i}'], under if i == 2 else None] for i in (1, 2, 3)],          # noqa: E731
                                    [plain, ['arch 1 4'], ['arch 2 4'], None]]
    outlet = lambda flows, under: [[[f'outlet {j} {i}' + (flows if i == 1 and j else '')] for j in range(3)] + [under if i == 1 else None] for i in range(3)]          # noqa: E731
    way = arch('arch 1 2', 'steps down', dryTop)
    walls = [[bare], *[[c] for c in one], [down('corner W'), across, across, down('corner E')], [down('corner W'), across, down('T'), across, down('corner E')], arch('arch lamp', 'arch 2 2', None), way, way[1:4], way[:4], way[1:],
             outlet('', dryTop), outlet(', flowing', ['splash'])]
    join = lambda out, a, b: out.update((n[x], n[y]) for x in a for y in b)          # noqa: E731
    ends = [([], []) for _ in range(3)]
    for wall in walls:
        for col in wall:
            join(south, ['black'], col[0])
            join(south, col[0], col[1])
            join(south, col[1], col[2])
            join(south, col[2], col[3] or dryTop + wetTop)
        for a, b in zip(wall, wall[1:]):
            for j in range(3):
                join(east, a[j], b[j])
        for j in range(3):
            ends[j][0].extend(wall[-1][j])
            ends[j][1].extend(wall[0][j])
    opened = dry + wet + ledge
    for j in range(3):
        join(east, ends[j][0], ends[j][1] + ['black'] + dry + wet)
        join(east, ['black'] + dry + wet, ends[j][1])
    # the open ground: a row right under a wall, a ledge from ground to water, and black round it all
    blocks = ['barrel', 'trash can', 'trash bag', 'pipe, foot']
    top = dryTop + wetTop + blocks + ['pipe, foot in water', 'splash']
    join(east, top, top + ['black'] + dry + wet)
    join(east, ['black'] + dry + wet, top)
    join(east, dry + wet, dry + wet + ['black'])
    join(east, ['black'], dry + wet + ['black'])
    join(east, ledge, ['black'] + dry + wetTop + ['splash', 'pipe, foot in water', 'water'] + dryTop + blocks)
    join(east, ['black'] + dry + wetTop + ['splash', 'pipe, foot in water', 'water'] + dryTop + blocks, ledge)
    east |= {(n[a], n[b]) for a in ledge for b in ledge if a != 'water, ledge E' and b != 'water, ledge W'}
    join(south, dryTop + blocks, dry)
    join(south, wetTop + ['splash', 'pipe, foot in water'], wet)
    join(south, dry, dry + ledge + ['black'])
    join(south, ledge, wetTop)
    join(south, wet, wet + dry + ['black'])
    join(south, ['black'], ['black'])
    # daylight at the way out
    join(east, dry, ['way out'])
    join(east, ['way out'], dry)
    join(east, ['black'], ['way out, light'])
    join(east, ['way out, light'], ['black'])
    join(south, dry, ['way out'])
    join(south, ['way out'], ['way out, light'])
    join(south, ['way out, light'], ['black'])
    return {'east': sorted(map(list, east)), 'south': sorted(map(list, south))}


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
    return {'plant': {'secondary': 'powerplanthalls', 'black': n['plant 648'], 'music': 'MUS_RG_POKE_MANSION', **own(PLANT_HALLS), 'stairs': {k: [n[f'stairs {k} {i}'] for i in range(6)] for k in ('up', 'down')}, **switchRuns('powerPlant', 13, ('blue button', 'green button'))}}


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
    # the bars and the buttons, each looked at as what it stands on: across a doorway from floor to floor between two walls, or from a wall's cap down over the floor
    base, bars = (667, 671, 671, 667, 671, 671, 653, 661, 680, 688, 669, 671, 671), {}
    for s in (0, 1):
        for c in ('blue', 'green'):
            for j, m in enumerate(base):
                name = f'switch {s}: {c} {j}'
                t[name], bars[name] = {**t[m]}, (j, s, c)
            t[f'switch {s}: {c} button'] = {**t[671]}
    built, barrel = ('top', 'cap', 'face'), {720: 'top', 721: 'top', 728: 'mid', 729: 'low'}

    def beside(a, b):
        p, q = t[a], t[b]
        (i, *u), (j, *v) = bars.get(a, (-1, 0)), bars.get(b, (-1, 0))
        if 0 <= i < 6 or 0 <= j < 6:          # three tiles side by side, with a wall at either end
            if i in (0, 1, 3, 4) or j in (1, 2, 4, 5):
                return u == v and j == i + 1
            if i >= 0 and j >= 0 or 'floor' == (q if i >= 0 else p)['kind']:
                return False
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
        (i, *u), (j, *v) = bars.get(a, (-1, 0)), bars.get(b, (-1, 0))
        follows = {0: 3, 1: 4, 2: 5, 6: 7, 7: 10, 8: 9, 9: 10, 10: 11, 11: 12}
        if i in follows or j in follows.values():
            return u == v and follows.get(i) == j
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
    names = {m: f'stairs {m}' if isinstance(m, str) and not m.startswith('switch') else m for m in t}
    return {d: sorted([at(names[a]), at(names[b])] for a in t for b in t if rule(a, b)) for d, rule in (('east', beside), ('south', below))}


# A mansion as FireRed's (overworld/solver/mansion.js, engine/mansionHalls), by FireRed's numbers. Tops of walls by the sides they go on to, west, east and south
MANSION_BARS = [760, 761, 762, 768, 769, 770, 848, 856, 864, 872, 880]
MANSION = {'black': 8, 'side': {'left': {'': 680, 'wall': 672, 'edge': 739}, 'right': {'': 684, 'wall': 676, 'edge': 740}}, 'foot': {'left': [817, 825, 833], 'right': [818, 826, 834]},
           'join': {'E': 749, 'W': 750, 'WE': 751}, 'wall': {'': 701, 'S': 692, 'WE': 674, 'E': 755, 'W': 756, 'ES': 757, 'WS': 758, 'WES': 759, 'first': 673, 'last': 675},
           'cap': {'': 682, 'W': 763, 'E': 764, 'WE': 677, 'first': 681, 'last': 683}, 'face': {'': 690, 'W': 771, 'E': 772, 'WE': 685, 'first': 689, 'last': 691},
           'edge': {'': 693, 'E': 747, 'W': 748, 'WE': 668, 'dark': 731, 'first': 667, 'last': 669}, 'floor': {'': 644, 'dark': 645, 'first': 648, 'last': 649}, 'dark': {'right': 652, 'under': 653, 'corner': 661},
           'stairs': {'up': [[0, 0, 884], [725, 726, 727], [733, 734, 735], [741, 742, 743], [890, 653, 653]], 'down': [[0, 0, 0], [723, 0, 0], [720, 721, 722], [728, 729, 730], [736, 737, 738]], 'open': [733, 741, 890, 653, 722, 730, 736, 737, 738]},
           'rug': [694, 710, 695], 'way': [744, 745, 746], 'wayUnder': [26, 27, 28], 'statue': 796, 'pillar': [[693, 0], [701, 0], [709, 652], [717, 652], [653, 661]], 'rubble': [715, 716],
           'table': [[776, 777, 778, 0], [784, 785, 786, 652], [792, 793, 794, 652], [800, 801, 802, 652]], 'chair': {'W': 752, 'E': 753}, 'plant': [779, 787], 'potted': [804, 803],
           'consoles': [[682, 797, 805], [682, 798, 806], [791, 799, 807]], 'window': [[888, 889], [896, 897]],
           'torn': {'NW': 696, 'N': 697, 'NE': 698, 'W': 704, 'E': 706, 'SW': 712, 'S': 713, 'SE': 714, 'inNW': 708, 'inNE': 707, 'inSW': 700, 'inSE': 699},
           'open': [644, 652, 653, 661, 693, 776, 777, 778, 800, 801, 802]}


def switchRuns(folder, bar, shown):
    """The tiles a switch changes, before and after it, and which of them are solid: of 'bar' tiles of each colour and the 'shown' that show how it stands."""
    n = named(folder)
    with open(os.path.join(HERE, '..', '..', 'engine', folder, 'metatiles.json'), encoding='utf-8') as f:
        solid = {m['id']: m['collision'] for m in json.load(f)['metatiles']}
    runs = [[n[f'switch {s}: {c} {j}'] for c in ('blue', 'green') for j in range(bar)] + [n[f'switch {s}: {c}'] for c in shown] for s in (0, 1)]
    return {'bar': bar, 'switch': runs, 'switchShut': [[solid[m] for m in run] for run in runs]}


def mansion():
    """The same with the ids of engine/mansionHalls."""
    n = named('mansionHalls')
    own = lambda v: {k: own(q) for k, q in v.items()} if isinstance(v, dict) else [own(q) for q in v] if isinstance(v, list) else v and n[f'mansion {v}']          # noqa: E731
    with open(os.path.join(HERE, '..', '..', 'engine', 'mansionHalls', 'metatiles.json'), encoding='utf-8') as f:
        solid = {m['id']: m['collision'] for m in json.load(f)['metatiles']}
    runs = [[n[f'switch {s}: {b} shut in {i}'] for i in (0, 1) for b in MANSION_BARS] + [n[f'switch {s}: statue']] for s in (0, 1)]
    return {'secondary': 'mansionhalls', 'music': 'MUS_RG_POKE_MANSION', **own(MANSION), 'bar': len(MANSION_BARS), 'switch': runs, 'switchShut': [[solid[m] for m in run] for run in runs]}


# A power plant as Emerald's New Mauville (overworld/solver/mauville.js, engine/newMauville), by Emerald's numbers. What a wall or a floor tile is, as mauville.js calls it, and what stands on the floors
MAUVILLE_TILES = {'black': 520, 'wall': 551, 'wall west': 677, 'wall east': 678, 'foot': 551, 'foot west': 661, 'foot east': 662, 'foot thin': 656, 'face': 551, 'face west': 659, 'face east': 660,
                  'face thin': 672, 'cap': 543, 'cap west': 651, 'cap east': 652, 'cap thin': 664, 'cap over west': 608, 'cap over east': 609, 'thin low': 657, 'west joined': 649, 'east joined':
                  650, 'west low': 632, 'east low': 634, 'side west': 624, 'side east': 626, 'side thin': 656, 'corner west': 640, 'corner east': 642, 'top west': 616, 'top west joined': 671, 'top east joined': 679, 'top east': 618, 'top thin':
                  648, 'lip': 567, 'lip dark': 633, 'lip dark joined': 663, 'lip post': 658, 'lip end': 669, 'lip start': 670, 'lip side end': 653, 'lip side start': 654, 'floor': 528, 'floor dark':
                  637, 'floor shade': 559, 'floor shade corner': 629, 'floor shade start': 639, 'floor corner': 638, 'floor notch': 645}
MAUVILLE = {'machine': [[724, 725, 0], [732, 733, 629], [740, 741, 637], [639, 559, 638]], 'shelf': [[665, 666], [673, 674], [681, 682]], 'table': [[675, 676], [683, 684]], 'chair': 712,
            'consoles': {'first': [[[726], [750]], [[727], [751]]], 'next': [[[726], [734]], [[727], [735]]]}, 'wallThings': [[[688, 689], [696, 697]], [[690], [698]], [[691], [699]], [[692], [700]], [[692, 692], [700, 701]]],
            'crate': {'lit': [704, 704, 705], 'dark': [706, 706, 707]}, 'window': [623, 631], 'under': [559, 629, 637, 638, 639, 681, 682, 696, 697, 698, 699, 700, 701, 734, 735, 750, 751]}


def mauville():
    """The same with the ids of engine/newMauville."""
    n = named('newMauville')
    own = lambda v: {k: own(q) for k, q in v.items()} if isinstance(v, dict) else [own(q) for q in v] if isinstance(v, list) else v and n[f'mauville {v}']          # noqa: E731
    framed = {k: [[n[f'stairs {k} {i}'] for i in range(j, j + 3)] for j in (0, 3)] for k in ('up', 'down')}
    return {'secondary': 'newmauvillehalls', 'music': 'MUS_MT_PYRE', 'tile': own(MAUVILLE_TILES), **own(MAUVILLE), 'stairs': {'out': own([[604, 622, 605], [659, 630, 660]]), **framed}, **switchRuns('newMauville', 4, ('blue button', 'green button'))}


# what a tile of New Mauville's stands in the place of: a bar, a console or a crate is a piece of cap, face, shaded floor or floor to whatever is beside it
MAUVILLE_PLAIN = {543: (694, 695, 617, 665, 666, 680, 622), 551: (702, 703, 625, 673, 674, 688, 689, 690, 691, 692, 724, 725, 726, 727, 720, 721, 722, 723, 631), 559: (710, 711, 621, 681, 682, 696, 697, 698, 699, 700, 701, 708,
                  732, 733, 734, 735, 750, 751, 728, 729, 730, 731, 630), 567: (718, 719, 641, 623), 528: (558, 566, 574, 591, 600, 675, 676, 683, 684, 704, 705, 712, 740, 741, 736, 737, 738, 739, 744, 745, 746, 747), 637: (706, 707), 629: (693,),
                  633: (647,), 608: (604,), 609: (605,)}
MAUVILLE_PIECES = [[[665, 666], [673, 674], [681, 682]], [[675, 676], [683, 684]], [[688, 689], [696, 697]], [[724, 725], [732, 733], [740, 741]], [[604, 622, 605], [659, 630, 660]]]


def mauvillePairs():
    """What may stand beside what in New Mauville's rooms: whatever Emerald's own New Mauville shows, with anything that stands against a wall or on a floor looked at as the wall or floor it hides;
    and whatever is made of several tiles stands whole. MAUVILLE_MORE are the joints that Emerald has the tiles for but doesn't show."""
    n = named('newMauville')
    with open(os.path.join(HERE, '..', '..', 'engine', 'newMauville', 'metatiles.json'), encoding='utf-8') as f:
        shown = json.load(f)['shown']
    plain = {m: k for k, ms in MAUVILLE_PLAIN.items() for m in ms}
    view = {name: int(name.split()[1]) for name in n if name.startswith('mauville')}
    view.update({f'stairs {k} {i}': (543, 551)[i//3] for k in ('up', 'down') for i in range(6)})
    view.update({f'switch {s}: {c} {j}': (543, 551, 559, 567)[j] for s in (0, 1) for c in ('blue', 'green') for j in range(4)})
    view.update({f'switch {s}: {c} button': 528 for s in (0, 1) for c in ('blue', 'green')})
    view = {name: plain.get(m, m) for name, m in view.items()}
    may = {d: {(plain.get(a, a), plain.get(b, b)) for a, b in shown[d] + MAUVILLE_MORE[d]} for d in ('east', 'south')}
    pieces = [[[f'mauville {m}' for m in row] for row in p] for p in MAUVILLE_PIECES] + [[[f'stairs {k} {i}' for i in range(j, j + 3)] for j in (0, 3)] for k in ('up', 'down')]
    pieces += [[[f'switch {s}: {c} {j}'] for j in range(4)] for s in (0, 1) for c in ('blue', 'green')]
    joined = {'east': {}, 'south': {}}
    for p in pieces:
        for y, row in enumerate(p):
            for x, m in enumerate(row):
                if m not in ('mauville 659', 'mauville 660'):          # the ends of a wall, beside the stairs and elsewhere
                    if x + 1 < len(row) and row[x + 1] != 'mauville 660':
                        joined['east'][m] = row[x + 1]
                    if y + 1 < len(p) and p[y + 1][x] not in ('mauville 659', 'mauville 660'):
                        joined['south'][m] = p[y + 1][x]
    ends = {d: set(v.values()) for d, v in joined.items()}
    rule = lambda d, a, b: joined[d][a] == b if a in joined[d] else b not in ends[d] and (view[a], view[b]) in may[d]          # noqa: E731
    return {d: sorted([n[a], n[b]] for a in n for b in n if rule(d, a, b)) for d in ('east', 'south')}


# Emerald has these tiles, but not beside one another in the one map it draws with them
MAUVILLE_MORE = {'east': [(520, 649), (567, 652), (653, 567), (661, 551), (663, 669), (677, 660), (678, 677)],
                 'south': [(551, 608), (551, 609), (551, 616), (551, 648), (551, 671), (551, 679), (567, 677), (640, 543), (640, 671), (642, 618), (642, 679), (661, 649), (661, 651)]}


def mansionPairs():
    """What may stand beside what in the mansion: the tops of walls join where both go on, their edge lies over the floor behind them, two tiles of face stand below every top with nothing
    south of it, floor is in shadow beside and below a wall, and whatever is made of several tiles stands whole. Written without a look at overworld/solver/mansion.js, which it is there to check."""
    n, t = named('mansionHalls'), {}
    put = lambda m, kind, v='', **more: t.__setitem__(m, {'kind': kind, 'v': v, 'E': None, 'W': None, 'S': None, 'N': None, **more})          # noqa: E731
    M = MANSION
    for m, k in ((701, 'N'), (692, 'NS'), (674, 'EW'), (673, 'EW first'), (675, 'EW last'), (755, 'E'), (756, 'W'), (757, 'ES'), (758, 'SW'), (759, 'ESW'), (749, 'NS e'), (750, 'NS w'), (751, 'NS ew')):
        put(m, 'top', k)
    for side, d in M['side'].items():
        for k, m in d.items():
            put(m, side, k)
    for side, ms in M['foot'].items():
        for i, m in enumerate(ms):
            put(m, side, f'foot {i}')
    for kind in ('cap', 'face'):
        for k, m in M[kind].items():
            put(m, kind, k)
    for m in (884, 888, 889, 791):
        put(m, 'cap')
    for m in (725, 726, 727, 723, 797, 798, 799, 804, 896, 897):
        put(m, 'face')
    for k, m in M['edge'].items():
        put(m, 'edge', k)
    # floor: '' in the light, 'dark' in a wall's shadow, '*' either; what several tiles make is joined below
    for m, k in ((644, ''), (645, 'dark'), (648, 'first'), (649, 'last'), (652, ''), (653, ''), (661, ''), (694, '*'), (710, '*'), (695, '*'), (744, ''), (745, ''), (746, ''), (715, ''), (716, ''), (752, ''), (753, ''), (779, ''), (787, ''),
                 (803, 'dark'), (805, 'dark'), (806, 'dark'), (807, 'dark'), (722, 'dark'), (720, 'dark'), (721, 'dark'), (728, ''), (729, ''), (730, ''), (736, ''), (737, ''), (738, ''), (733, 'dark'), (734, 'dark'), (735, 'dark'),
                 (741, ''), (742, ''), (743, ''), (890, ''), (796, ''), (709, ''), (717, ''), *((m, '') for row in M['table'] for m in row[:3]), *((m, '') for m in M['torn'].values())):
        put(m, 'floor', k)
    for m in (26, 27, 28, 8):
        put(m, 'black')
    for s in (0, 1):
        for i in (0, 1):
            for b, o in ((760, 645), (761, 644), (762, 644), (768, 645), (769, 644), (770, 644), (848, 677), (856, 685), (864, 645), (872, 644), (880, 693)):
                put(f'switch {s}: {b} shut in {i}', 'bar', (b if i == s else o, i, s, b))
        put(f'switch {s}: statue', 'floor', '')
    join = lambda a, b, d: (t[a].__setitem__(d, b), t[b].__setitem__({'E': 'W', 'S': 'N'}[d], a))          # noqa: E731
    pieces = [[row[:3] for row in M['table']], [[720, 721, 722], [728, 729, 730], [736, 737, 738]], [[733, 734, 735], [741, 742, 743]], [[888, 889], [896, 897]], [[725, 726, 727], [733, 734, 735]], [[744, 745, 746], [26, 27, 28]]]
    for piece in pieces:
        for y, row in enumerate(piece):
            for x, m in enumerate(row):
                if x + 1 < len(row):
                    join(m, row[x + 1], 'E')
                if y + 1 < len(piece):
                    join(m, piece[y + 1][x], 'S')
    for a, b in ((694, 710), (710, 695)):
        join(a, b, 'E')
    for a, b in ((723, 720), (884, 727), (779, 787), (804, 803), (791, 799), (799, 807), (797, 805), (798, 806), (709, 717)):
        join(a, b, 'S')
    t[741]['S'], t[890]['N'] = 890, 741
    fixed = {(k, d): m[d] for k, m in t.items() for d in 'EWSN' if m[d] is not None}
    torn, inner = {m: k for k, m in M['torn'].items()}, {715, 716}
    # a torn tile's sides that go on as torn floor: for each side, which of its two halves
    half = {'NW': 'es', 'N': 'ews', 'NE': 'ws', 'W': 'nes', 'E': 'nws', 'SW': 'ne', 'S': 'new', 'SE': 'nw', 'inNW': 'news', 'inNE': 'news', 'inSW': 'news', 'inSE': 'news'}
    corner = lambda m, c: m in inner or m in torn and (torn[m] != f'in{c}' if torn[m].startswith('in') else {'NW': 'SE', 'N': 'SW SE', 'NE': 'SW', 'W': 'NE SE', 'E': 'NW SW', 'SW': 'NE', 'S': 'NW NE', 'SE': 'NW'}[torn[m]].split().__contains__(c))          # noqa: E731
    sides = lambda m, d: m in inner or m in torn and d in half[torn[m]]          # noqa: E731
    shut = lambda q: q['kind'] in ('top', 'cap', 'face', 'left', 'right')          # noqa: E731
    lit = {760: 'dark', 768: 'dark', 864: 'dark'}

    def view(m, d):
        """A barrier's tile as what it stands in the place of: floor between two faces, or the end of a wall and the floor before it."""
        q = t[m]
        if q['kind'] != 'bar':
            return q
        b = q['v'][3]
        return {**q, 'kind': 'cap' if b == 848 else 'face' if b == 856 else 'edge' if b == 880 else 'floor', 'v': 'WE' if b in (848, 856) else '' if b not in lit else lit[b]}

    def beside(a, b):
        if (a, 'E') in fixed or (b, 'W') in fixed:
            return fixed.get((a, 'E')) == b and fixed.get((b, 'W')) == a
        p, q = view(a, 'E'), view(b, 'W')
        if t[a]['kind'] == 'bar' or t[b]['kind'] == 'bar':          # a barrier across a face stands whole, between two faces or tops
            u, v = t[a], t[b]
            wide = lambda z: z['kind'] == 'bar' and z['v'][3] < 800          # noqa: E731
            tops = lambda side: (('top', 'NS'), ('top', 'N'), ('top', 'ES' if side == 'right' else 'SW'), ('top', 'NS e' if side == 'right' else 'NS w'), (side, ''))          # noqa: E731
            if wide(u) and wide(v):
                return u['v'][1:3] == v['v'][1:3] and v['v'][3] == u['v'][3] + 1
            if wide(u):
                part = {762: 'cap', 770: 'face'}.get(u['v'][3])
                return part is not None and (q['kind'], q['v']) in ((part, 'W'), (part, 'WE'), *tops('right'))
            if wide(v):
                part = {760: 'cap', 768: 'face'}.get(v['v'][3])
                return part is not None and (p['kind'], p['v']) in ((part, 'E'), (part, 'WE'), *tops('left'))
            if u['kind'] == v['kind']:
                return False
        k, m = p['kind'], q['kind']
        if a in torn or a in inner or b in torn or b in inner:
            if sides(a, 'e') != sides(b, 'w') or sides(a, 'e') and (corner(a, 'NE') != corner(b, 'NW') or corner(a, 'SE') != corner(b, 'SW')):
                return False
        if k == 'left':
            v = p['v']
            if v.startswith('foot'):
                return (m, q['v']) == (('top', 'EW'), ('cap', ''), ('face', ''))[int(v[-1])]
            if v == 'wall':
                return b == 673
            if v == 'edge':
                return b == 667
            return m in ('cap', 'face') and q['v'] == 'first' or m == 'floor' and q['v'] in ('dark', 'first', '*')
        if m == 'right':
            v = q['v']
            if v.startswith('foot'):
                return (k, p['v']) == (('top', 'EW'), ('cap', ''), ('face', ''))[int(v[-1])]
            if v == 'wall':
                return a == 675
            if v == 'edge':
                return a == 669
            return a in (884, 727) or k in ('cap', 'face') and p['v'] == 'last' or k == 'floor' and p['v'] not in ('first',)
        if 'black' in (k, m):
            return k == m
        if m == 'left' or k == 'right':
            return False
        arms = lambda z: z['v'].split(' ')[0]          # noqa: E731
        if k == m == 'top':
            if 'last' in p['v'] or 'first' in q['v']:
                return False
            return 'E' in arms(p) and 'W' in arms(q)
        if k == 'top' and 'E' in arms(p) or m == 'top' and 'W' in arms(q):
            return False
        # the edge of a top, over the floor behind it, goes on where the top does
        on = lambda z, d: z['kind'] == 'edge' and (d in z['v'] and z['v'] not in ('first', 'last', 'dark') or z['v'] in ('dark', 'first', 'last')) or z['kind'] == 'top' and d.lower() in z['v'].partition(' ')[2] and arms(z) == 'NS'          # noqa: E731
        if on(p, 'E') != on(q, 'W'):
            return False
        if m == 'edge':
            return {'dark': k in ('top', 'cap', 'face'), 'first': False}.get(q['v'], k in ('floor', 'edge') or k == 'top' and q['v'] == 'last') and not (k == 'floor' and q['v'] == 'dark')
        if k in ('cap', 'face') and m in ('cap', 'face'):
            return k == m and p['v'] in ('', 'W', 'first') and q['v'] in ('', 'E', 'last')
        if k in ('cap', 'face') and p['v'] == 'last' or m in ('cap', 'face') and q['v'] == 'first':
            return False
        if k in ('cap', 'face'):
            if ('E' in p['v']) != (m in ('floor', 'edge')):
                return False
        if m in ('cap', 'face') and ('W' in q['v']) != (k in ('floor', 'edge')):
            return False
        if m == 'floor':
            if q['v'] == 'first':
                return False
            if shut(p):
                return q['v'] in ('dark', '*', 'last') or (a, b) == (701, 644)          # a pillar's top casts none
        return not (k == 'floor' and p['v'] == 'last')

    def below(a, b):
        if (a, 'S') in fixed or (b, 'N') in fixed:
            return fixed.get((a, 'S')) == b and fixed.get((b, 'N')) == a
        p, q = view(a, 'S'), view(b, 'N')
        if t[a]['kind'] == 'bar' or t[b]['kind'] == 'bar':
            u, v = t[a], t[b]
            order = {760: 768, 761: 769, 762: 770, 848: 856, 856: 864, 864: 872, 872: 880}
            if u['kind'] == v['kind'] == 'bar':
                return u['v'][1:3] == v['v'][1:3] and order.get(u['v'][3]) == v['v'][3]
            if u['kind'] == 'bar':
                b0 = u['v'][3]
                return b in (692, 749, 750, 751) if b0 == 880 else b0 in (768, 769, 770) and q['kind'] in ('floor', 'edge') and (q['v'] == 'dark' or b0 != 768 and q['v'] == '') and q['kind'] == 'floor'
            b0 = v['v'][3]
            return a == 701 if b0 == 848 else b0 in (760, 761, 762) and p['kind'] == 'floor' and a in (645, 644) and (a == 645 or b0 != 760)
        k, m = p['kind'], q['kind']
        if a in torn or a in inner or b in torn or b in inner:
            if sides(a, 's') != sides(b, 'n') or sides(a, 's') and (corner(a, 'SW') != corner(b, 'NW') or corner(a, 'SE') != corner(b, 'NE')):
                return False
        if k in ('left', 'right') or m in ('left', 'right'):
            if k != m:
                return k == 'left' and b == 8 or k == 'right' and b == 8
            u, v = p['v'], q['v']
            if u.startswith('foot') or v == 'foot 1' or v == 'foot 2':
                return u.startswith('foot') and v.startswith('foot') and int(v[-1]) == int(u[-1]) + 1
            return (u == 'edge') == (v in ('wall', 'foot 0'))
        if 'black' in (k, m):
            return m == 'black' and (k in ('floor', 'black') and b == 8 and a not in (26, 27, 28) or a == 692 and b == 8 or k == 'black' and False)
        arms = lambda z: z['v'].split(' ')[0]          # noqa: E731
        south = {'EW', 'E', 'W', 'N'}
        if m == 'top':
            want = {'EW': 'ew', 'ESW': 'ew', 'E': 'e', 'ES': 'e', 'W': 'w', 'SW': 'w'}.get(arms(q))
            if k == 'top':
                return p['v'].partition(' ')[2] == want if want else (arms(p) in ('NS', 'ES', 'SW', 'ESW') and not p['v'].partition(' ')[2])
            if k != 'edge':
                return False
            v = p['v']
            if want is None:
                return v == ''
            if v == 'first' or 'first' in q['v']:
                return v == 'first' and (b in (673, 674))
            if v == 'last' or 'last' in q['v']:
                return v == 'last' and (b in (675, 674))
            return v == 'dark' and want == 'ew' or v.lower() in (want, want[::-1])
        if k == 'edge':
            return b == 701 and a == 693 or b in (709,) and False
        if k == 'top':
            if a == 701 and b == 709:
                return True
            if arms(p) not in south:
                return False
            if m != 'cap':
                return False
            if a == 673:
                return q['v'] == 'first'
            if a == 675:
                return q['v'] == 'last' or b == 884
            if a == 674:
                return q['v'] == ''
            return q['v'] == {'E': 'W', 'W': 'E', 'N': 'WE'}[arms(p)]
        if k == 'cap':
            return m == 'face' and p['v'] == q['v']
        if k == 'face':
            if m == 'black':
                return b == 8
            return m == 'floor' and (q['v'] == '*' or q['v'] == {'first': 'first', 'last': 'last'}.get(p['v'], 'dark'))
        if m in ('cap', 'face'):
            return False
        return not (m == 'floor' and q['v'] in ('first', 'last')) and not (b in (720, 733, 709, 803, 805, 806, 807))
    names = {m: m if isinstance(m, str) else f'mansion {m}' for m in t}
    return {d: sorted([n[names[a]], n[names[b]]] for a in t for b in t if rule(a, b)) for d, rule in (('east', beside), ('south', below))}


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


def shadyTiles():
    """A deep forest of dark pines (overworld/solver/forest.js, engine/shadyForest), in the places Petalburg Woods' tiles have. shades: the same trees in blue and in green."""
    n = named('shadyForest')
    pair, colours = lambda k: [n[k.format(s)] for s in 'WE'], ('blue', 'green')          # noqa: E731
    return {'secondary': 'shadyforest', 'grass': n['ground'], 'tall': n['fern'], 'path': pair('path {}'), 'low': pair('log {}'), 'gate': {s: pair(f'gate {s} {{}}') for s in 'NS'}, 'ledge': [n[f'ledge {s}'] for s in 'WME'],
            'border': [*pair('body blue {}'), *pair('foot blue {}, tip blue')], 'music': 'MUS_PETALBURG_WOODS',
            'tree': {'crown': pair('tip blue {}'), 'crownTall': pair('tip blue {}, fern'), 'top': pair('body blue {}'), 'topW': n['body blue W'], 'topE': n['body blue E'], 'body': pair('foot blue {}, tip blue'),
                     'foot': pair('foot blue {}'), 'footW': n['foot blue W'], 'footE': n['foot blue E']},
            'pond': {k: n[f'pond {k}'] for k in WOODS['pond']},
            'shades': {'body': [pair(f'body {c} {{}}') for c in colours], 'foot': [pair(f'foot {c} {{}}') for c in colours], 'footTip': [[pair(f'foot {c} {{}}, tip {t}') for t in colours] for c in colours],
                       'tip': [pair(f'tip {c} {{}}') for c in colours], 'tipTall': [pair(f'tip {c} {{}}, fern') for c in colours], 'ground': [n['ground, tufts'], n['ground, thick']], 'stump': n['stump'], 'dead': [n['dead tree, top'], n['dead tree']]}}


def shadyPairs(kb):
    """What may stand beside what among the dark pines: whatever Emerald shows of the same parts of Petalburg Woods, wherever a tree's two halves and its three rows have one colour, a
    path and a log their two halves; and bare ground of any kind, stumps and dead trees with ground all round. The generator is checked by it."""
    n, look, wood = named('shadyForest'), shadyTiles(), woods(kb)
    plays = collections.defaultdict(set)          # Petalburg's tile -> the pines' that stand in its place

    def match(theirs, ours):
        if isinstance(theirs, dict):
            for k in theirs:
                match(theirs[k], ours[k])
        elif isinstance(theirs, list):
            for a, b in zip(theirs, ours):
                match(a, b)
        else:
            plays[theirs] |= set(ours if isinstance(ours, list) else [ours])
    match({k: WOODS[k] for k in ('grass', 'tall', 'path', 'low', 'gate', 'ledge', 'tree', 'pond')}, look)
    # a tree's tiles: (row, colour of the tree, half, colour of the tree south of it)
    of = {}
    for name, i in n.items():
        words = name.replace(',', '').split()
        if words[0] in ('body', 'foot'):
            of[i] = (words[0], words[1], words[2], words[4] if 'tip' in words else None)
        elif words[0] == 'tip':
            of[i] = ('tip', None, words[2], words[1])
    alike = {name: name.replace('green', 'blue') for name in n}          # the same tile whatever its colours
    first = {i: [j for other, j in n.items() if alike[other] == alike[name]] for name, i in n.items() if i in of}
    halves = {n[f'{k} {s}']: s for k in ('path', 'log', 'gate N', 'gate S') for s in 'WE'} | {i: t[2] for i, t in of.items()}
    variants = lambda i: {k for j in plays[i] for k in first.get(j, [j])}          # noqa: E731

    def fits(d, a, b):
        p, q = of.get(a), of.get(b)
        if d == 'east':
            if halves.get(a) == 'W' or halves.get(b) == 'E':          # two halves of one thing, or grass where only one tile of a tree's row is a tip: never
                if halves.get(a) != 'W' or halves.get(b) != 'E' or (p is None) != (q is None):
                    return False
                return p is None or (p[0], p[1], p[3]) == (q[0], q[1], q[3])
            return True
        if (a in halves and b in halves) and halves[a] != halves[b]:
            return False
        if q and q[0] == 'body':
            return p is not None and p[3] == q[1]
        if q and q[0] == 'foot':
            return p is not None and p[0] == 'body' and p[1] == q[1]
        return not (p and (p[0] == 'body' or p[3]))
    out = {d: {(p, q) for a, b in wood[d] for p in variants(a) for q in variants(b) if fits(d, p, q)} for d in ('east', 'south')}
    kinds = {look['grass'], *look['shades']['ground']}
    for d in out:
        out[d] |= {(p, q) for a, b in out[d] for p in (kinds if a == look['grass'] else [a]) for q in (kinds if b == look['grass'] else [b])}
    ground, top, dead, stump = kinds | {look['tall']}, n['dead tree, top'], n['dead tree'], n['stump']
    for i in (top, dead, stump):
        out['east'] |= {(g, i) for g in ground} | {(i, g) for g in ground}
    out['south'] |= {(g, i) for g in ground for i in (top, stump)} | {(i, g) for g in ground for i in (dead, stump)} | {(top, dead)}
    return {d: sorted(map(list, v)) for d, v in out.items()}


def shady(kb):
    return {**shadyTiles(), **shadyPairs(kb)}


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


LANDFILL_FLOOR = {513: 'floor', 519: 'way out', 573: 'ladder up', 575: 'ladder down'}


def landfillPairs(kb):
    """What may stand beside what in a landfill: Emerald's cave rock and floor as in its caves, and junk and mud wherever the bare floor may be, mud's corners meeting."""
    n = named('landfill')
    old = {n[v]: k for k, v in LANDFILL_FLOOR.items()} | {i: int(k.split()[1]) for k, i in n.items() if k.startswith('rock')}
    new, junk, out = {v: k for k, v in old.items()}, [i for k, i in n.items() if k.startswith('junk')], {}
    mud = {i: MUD[name.partition('edge ')[2] if 'edge' in name else ''] for name, i in n.items() if name.startswith('mud')} | {n['floor']: (0, 0, 0, 0)}
    for d, (a0, a1, b0, b1) in (('east', (1, 3, 0, 2)), ('south', (2, 3, 0, 1))):
        have = {(new[a], new[b]) for a, b, *_ in kb['adjacency']['cave'][d] if a in new and b in new}
        like = lambda i, q0, q1: [i] + (junk + [m for m, p in mud.items() if m != i and (p[q0], p[q1]) == (0, 0)] if i == n['floor'] else [])          # noqa: E731
        both = {(p, q) for a, b in have for p in like(a, a0, a1) for q in like(b, b0, b1)}
        out[d] = sorted(list(p) for p in both | {(a, b) for a, p in mud.items() for b, q in mud.items() if (p[a0], p[a1]) == (q[b0], q[b1])})
    return out


HALL = {552: 'floor', 553: 'floor, in shadow', 531: 'floor, foot of a post', 710: 'floor, stairs, west', 711: 'floor, stairs, east', 522: 'wall side', 601: 'wall top', 523: 'wall top, in shadow', 521: 'wall joint', 542: 'wall end',
        736: 'wall face', 545: 'wall face below', 528: 'wall post', 544: 'wall post below', 529: 'wall post, wall goes on', 513: 'black',
        **{m: f'stairs {k} {i}' for k, ms in (('up', (691, 692, 693, 699, 700, 701)), ('down', (707, 708, 709, 715, 716, 717))) for i, m in enumerate(ms)}}


def hallPairs(kb):
    """What may stand beside what in a landfill's hall: Emerald's pairs of Aqua Hideout and the sewer's, both by the names of their tiles, and junk and mud wherever the same floor, bare, may be."""
    n, sewers, out = named('wasteHall'), {i: k for k, i in named('sewer').items()}, {}
    mud = {i: MUD[name.partition('edge ')[2] if 'edge' in name else ''] for name, i in n.items() if name.startswith('mud')} | {n['floor']: (0, 0, 0, 0)}
    on = {n[floor]: [i for k, i in n.items() if k.startswith('junk') and ('shadow' in k) == ('shadow' in floor) and ('behind' in k) == ('top' in floor)]
          for floor in ('floor', 'floor, in shadow', 'wall top', 'wall top, in shadow')}
    ours = sewerPairs()
    for d, (a0, a1, b0, b1) in (('east', (1, 3, 0, 2)), ('south', (2, 3, 0, 1))):
        have = {(n[HALL[a]], n[HALL[b]]) for a, b, *_ in kb['adjacency']['facility'][d] if a in HALL and b in HALL}
        have |= {(n[sewers[a]], n[sewers[b]]) for a, b in ours[d] if sewers.get(a) in n and sewers.get(b) in n}
        like = lambda i, q0, q1: [i] + on.get(i, []) + ([m for m, p in mud.items() if m != i and (p[q0], p[q1]) == (0, 0)] if i == n['floor'] else [])          # noqa: E731
        both = {(p, q) for a, b in have for p in like(a, a0, a1) for q in like(b, b0, b1)}
        out[d] = sorted(list(p) for p in both | {(a, b) for a, p in mud.items() for b, q in mud.items() if (p[a0], p[a1]) == (q[b0], q[b1])})
    return out


def wasteHall(kb):
    """A landfill between walls (overworld/solver/dump.js, engine/wasteHall)."""
    n, tiles = named('wasteHall'), sewer()['tiles']
    back = {i: k for k, i in named('sewer').items()}
    floors = {'floor': '', 'floor, in shadow': ', in shadow', 'wall top': ', behind a wall', 'wall top, in shadow': ', in shadow, behind a wall'}
    return {'secondary': 'wastehall', 'black': n['black'], 'out': n['way out'], 'outLight': n['way out, light'], 'floor': n['floor'], 'tiles': {k: n[back[i]] for k, i in tiles.items() if back[i] in n},
            'stairs': {k: [n[f'stairs {k} {i}'] for i in range(6)] for k in ('up', 'down')}, 'mud': {k: n['mud' + (f', edge {k}' if k else '')] for k in MUD}, 'mudWet': n['mud, wet'],
            'junk': {str(n[f]): {k[5:len(k) - len(tail)]: i for k, i in n.items() if k.startswith('junk') and k.endswith(tail) and k[5:len(k) - len(tail) or None].count(',') == ('chair' in k)} for f, tail in floors.items()},
            'music': 'MUS_AQUA_MAGMA_HIDEOUT', **hallPairs(kb)}


def landfill(kb):
    """A landfill (overworld/solver/dump.js, engine/landfill): a pit in cave rock with junk heaped into a maze, and mud."""
    n = named('landfill')
    rock = {k: [n[f'rock {i}'] for i in v] for k, v in GRANITE.items()}
    return {'secondary': 'landfill', 'floor': n['floor'], 'top': n['rock 529'], 'wall': rock, 'exit': [n[f'rock {i}'] for i in (600, 601, 602)], 'exitFloor': n['way out'], 'ladder': {'up': n['ladder up'], 'down': n['ladder down']},
            'mud': {k: n['mud' + (f', edge {k}' if k else '')] for k in MUD}, 'mudWet': n['mud, wet'], 'junk': {str(n['floor']): {k[5:]: i for k, i in n.items() if k.startswith('junk')} | {'rock': n['rock 514'], 'rocks': n['rock 515']}}, 'music': 'MUS_ABANDONED_SHIP', **landfillPairs(kb)}


def graves(kb):
    ids = set(gather(GRAVES))
    return {**GRAVES, **{d: sorted([a, b] for a, b, *_ in kb['adjacency']['facility'][d] if a in ids and b in ids) for d in ('east', 'south')}}


def pillarPairs():
    """Pairs Sky Pillar shows, but for which of two tiles of one picture it shows them on: its cracked ground lies on floors without wild Pokémon, a tower here has them on every floor."""
    with open(os.path.join(OVERWORLD, 'metatileKb.json'), encoding='utf-8') as f:
        near = json.load(f)['adjacency']['pacifidlog']
    ids = set(gather(PILLAR)) - {PILLAR['black']}
    out = {}
    for d in ('east', 'south'):
        shown = {(a, b) for a, b, *_ in near[d]}
        out[d] = sorted([a, b] for a, b in {(PILLAR_SAME.get(a, a), PILLAR_SAME.get(b, b)) for a, b in shown} - shown if a in ids and b in ids)
    return out


def pillar(kb):
    ids = set(gather(PILLAR))
    added = pillarPairs()
    return {**PILLAR, **{d: sorted([[a, b] for a, b, *_ in kb['adjacency']['pacifidlog'][d] if a in ids and b in ids] + added[d]) for d in ('east', 'south')}}


def wreckPairs():
    """What the Abandoned Ship's maps do not show beside each other but at their ends (WRECK_ENDS), and its floods (WRECK_FLOOD)."""
    black, out = WRECK['black'], {}
    with open(os.path.join(OVERWORLD, 'metatileKb.json'), encoding='utf-8') as f:
        near = json.load(f)['adjacency']['insideship']
    ids = set(gather(WRECK))
    for d, before, after in (('east', 'E', 'W'), ('south', 'S', 'N')):
        shown = {(a, b) for a, b, *_ in near[d]}
        same = {(x, y) for a, b in shown | set(WRECK_FLOOD[d]) for x in (a, WRECK_SAME.get(a, a)) for y in (b, WRECK_SAME.get(b, b)) if x in ids and y in ids}
        out[d] = sorted([a, b] for a, b in (same | {(m, black) for m in WRECK_ENDS[before]} | {(black, m) for m in WRECK_ENDS[after]}) - shown)
    return out


def wreck(kb):
    ids, added = set(gather(WRECK)), wreckPairs()
    most = {m: max(kb['cells']['insideship' if m >= 512 else 'general'][str(m)], key=lambda c: c[2])[:2] for m in ids}
    return {**WRECK, 'cells': {str(m): c for m, c in sorted(most.items())}, **{d: sorted({(a, b) for ctx in ('general', 'insideship') for a, b, *_ in kb['adjacency'][ctx][d] if a in ids and b in ids} | {tuple(p) for p in added[d]}) for d in ('east', 'south')}}


def build(kb):
    looks = {}
    for name, look in {**LOOKS, 'dotted': dottedLook(), 'mirage': mirageLook()}.items():
        ids = idsOf(look)
        shown = {d: [p[:2] for ctx in ('general', COPY_OF.get(look['secondary'], look['secondary'])) for p in kb['adjacency'].get(ctx, {}).get(d, [])] + [p for s in approvedPairs(look['secondary']) if s['id'] in look.get('sets', []) for p in s[d]] for d in ('east', 'south')}
        pairs = {d: sorted([a, b] for a, b in shown[d] if a in ids and b in ids) for d in shown}
        looks[name] = {**look, **pairs}
    return {'format': 'poke-region-map-cave-rules/1', 'engine': kb['engine'], 'looks': looks, 'peak': peak(kb), 'seabed': seabed(kb), 'reef': reef(), 'sealed': sealed(), 'trick': trick(kb), 'landfill': {'pit': landfill(kb), 'hall': wasteHall(kb)}, 'woods': woods(kb), 'shady': shady(kb), 'swamp': swamp(kb), 'graves': graves(kb), 'chambers': chambers(), 'sewer': sewer(), 'brickSewer': brickTiles(), 'halls': halls(), 'mansion': mansion(), 'mauville': mauville(), 'pillar': pillar(kb), 'wreck': wreck(kb), 'inFog': IN_FOG}


def main():
    kb = json.load(open(os.path.join(OVERWORLD, 'metatileKb.json'), encoding='utf-8'))
    with open(os.path.join(OVERWORLD, 'solver', 'rules-cave.json'), 'w', encoding='utf-8') as f:
        json.dump(build(kb), f, separators=(',', ':'), sort_keys=True)
        f.write('\n')


if __name__ == '__main__':
    main()
