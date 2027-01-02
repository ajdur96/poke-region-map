#!/usr/bin/env python3
"""Works out engine/<set>/metatiles.json for tilesets cut from the engine's own, most of them FireRed's (engine/cutTileset.py): which 8x8 tiles, palettes and metatiles, never a pixel.

FireRed's maps draw their halves of a tileset by other numbers than Emerald's (640 tiles, metatiles and seven palettes in the first one), so
every tile is written down by where it is in the engine's own files. A metatile is listed here by its FireRed id, or put together out of the
quarters of others. Usage, with the pinned engine checked out:  python tools/overworld/buildKantoSets.py ENGINE [SET ...]
"""
import json
import os
import re
import struct
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..')
sys.path.insert(0, os.path.join(ROOT, 'engine'))
import cutTileset  # noqa: E402

FIRST_ID, FIRST_TILE, FIRST_PALETTE, LAST_PALETTE = 512, 512, 6, 12
BEHAVIOUR = {'NORMAL': 0, 'CAVE': 8, 'POND_WATER': 16, 'BRIDGE_OVER_OCEAN': 0x70, 'OCEAN_WATER': 21, 'LONG_GRASS_SOUTH_EDGE': 9, 'NO_RUNNING': 10, 'THIN_ICE': 38, 'CRACKED_ICE': 39, 'NON_ANIMATED_DOOR': 0x60, 'ANIMATED_DOOR': 0x69, 'NORTH_ARROW_WARP': 0x64, 'LADDER': 0x61, 'SOUTH_ARROW_WARP': 0x65, 'CRACKED_FLOOR_HOLE': 0x66, 'UP_RIGHT_STAIR_WARP': 0xEB, 'DOWN_LEFT_STAIR_WARP': 0xEE, 'ROCK_CLIMB': 239}
FULL = (1 << 64) - 1


class Half:
    """One of the engine's tilesets: its metatiles, and where its tiles and palettes end."""
    def __init__(self, engine, folder):
        self.folder, path = folder, os.path.join(engine, 'data', 'tilesets', folder)
        self.meta = open(os.path.join(path, 'metatiles.bin'), 'rb').read()
        attributes = open(os.path.join(path, 'metatile_attributes.bin'), 'rb').read()
        self.wide = len(attributes)//(len(self.meta)//16) == 4          # FireRed's attributes are twice as long
        self.layers = [(struct.unpack_from('<I', attributes, 4*i)[0] >> 29) & 3 if self.wide else struct.unpack_from('<H', attributes, 2*i)[0] >> 12 for i in range(len(self.meta)//16)]
        self.sheet = cutTileset.readPng(os.path.join(path, 'tiles.png'))


class Cutter:
    def __init__(self, engine):
        self.engine, self.halves, self.sources, self.palettes, self.tiles, self.at = engine, {}, [], [], [], {}

    def half(self, folder):
        if folder not in self.halves:
            self.halves[folder] = Half(self.engine, folder)
            self.sources.append(folder)
        return self.halves[folder]

    def palette(self, folder, p):
        if (folder, p) not in self.palettes:
            self.palettes.append((folder, p))
        return FIRST_PALETTE + self.palettes.index((folder, p))

    def mix(self, *parts):
        """A palette put together: (folder, palette, colours) and so on, in the place of a cut one."""
        for folder, _, _ in parts:
            self.half(folder)
        self.palettes.append(tuple((f, p, i) for f, p, ids in parts for i in ids))
        return FIRST_PALETTE + len(self.palettes) - 1

    def tile(self, folder, t, p, folderOfPalette, keep=None, into=None, flip='0'):
        """The entry for one 8x8 tile in a palette, with only the pixels of 'keep' (a test of x, y and colour index); 'into' is a mixed palette that has its colours."""
        self.half(folderOfPalette)
        sheet = self.half(folder).sheet
        across, mask = len(sheet[0])//8, 0
        for y in range(8):
            for x in range(8):
                if t//across*8 + y < len(sheet):
                    v = sheet[t//across*8 + y][t % across*8 + x]
                    mask |= (v != 0 and (keep is None or keep(x, y, v))) << (8*(7 - y if flip == 'v' else y) + x)
        if not mask:
            return 0
        k = into or self.palette(folderOfPalette, p)
        key = (f'{self.sources.index(folder)}:{t}:{flip}:{self.sources.index(folderOfPalette)}:{p}:{mask:x}', k)
        if key not in self.at:
            self.at[key] = len(self.tiles)
            self.tiles.append({'palette': k, 'parts': [key[0]]})
        return FIRST_TILE + self.at[key] | k << 12

    def over(self, pictures, into=None):
        """One 8x8 tile out of several of a palette, (folder, tile, palette) from the top one down, each seen where those above it are empty; 'into' is a mixed palette that has the colours of all."""
        parts, seen = [], 0
        for folder, t, p, *only in pictures:          # only: the colours to take of it, or all
            sheet = self.half(folder).sheet
            across = len(sheet[0])//8
            mask = sum(1 << (8*y + x) for y in range(8) for x in range(8) for v in [sheet[t//across*8 + y][t % across*8 + x]] if v and (not only or v in only[0])) & ~seen
            seen |= mask
            parts.append(f'{self.sources.index(folder)}:{t}:0:{self.sources.index(folder)}:{p}:{mask:x}')
        k = into or self.palette(*pictures[0][::2])
        self.tiles.append({'palette': k, 'parts': parts})
        return FIRST_TILE + len(self.tiles) - 1 | k << 12

    def entries(self, primary, secondary, m, keep=None):
        """A metatile's eight entries and its layers, out of a pair of tilesets."""
        count, tiles, palettes = (640, 640, 7) if primary.endswith('frlg') else (512, 512, 6)
        half = self.half(primary if m < count else secondary)
        k, out = m if m < count else m - count, []
        for q, e in enumerate(struct.unpack_from('<8H', half.meta, 16*k)):
            t, p = e & 1023, e >> 12
            v = self.tile(primary if t < tiles else secondary, t if t < tiles else t - tiles, p, primary if p < palettes else secondary, keep and (lambda x, y, c, q=q: keep(q, x, y, c)))
            out.append(v and v | e & 0xC00)
        return out, half.layers[k]


def drawn(cutter, folder, p, rows):
    """An 8x8 tile this project drew, in a cut palette: 'drawn' holds its colours' numbers, a row a string."""
    k = cutter.palette(folder, p)
    cutter.tiles.append({'palette': k, 'drawn': rows})
    return FIRST_TILE + len(cutter.tiles) - 1 | k << 12


def write(name, cutter, metatiles, about):
    """metatiles: [(name, entries, layers, behaviour, collision, elevation)] in the order of their ids."""
    refs = [[(f, p, i) for i in range(1, 16)] if isinstance(f, str) else k for k in cutter.palettes for f, p, *_ in [k]]
    count = [len(cutTileset.readPalettes(os.path.join(cutter.engine, 'data', 'tilesets', f))[p]) for k in refs for f, p, _ in k]
    if len(cutter.palettes) > LAST_PALETTE - FIRST_PALETTE + 1 or len(cutter.tiles) > 512 or min(count) < 16:
        raise SystemExit(f'{name}: {len(cutter.palettes)} palettes and {len(cutter.tiles)} tiles do not fit')
    out = {'format': 'poke-region-map-added-metatiles/1', **about, 'newTileset': True, 'vanillaCount': 0, 'sources': cutter.sources,
           'palettes': [[f'{cutter.sources.index(f)}:{p}:{i}' for f, p, i in k] for k in refs], 'tiles': cutter.tiles,
           'metatiles': [{'id': FIRST_ID + i, 'name': n, 'like': 1, 'behaviour': b, 'entries': e, 'attributes': BEHAVIOUR[b] | layers << 12, 'collision': c, 'elevation': z}
                         for i, (n, e, layers, b, c, z) in enumerate(metatiles)]}
    with open(os.path.join(ROOT, 'engine', name, 'metatiles.json'), 'w', encoding='utf-8') as f:
        rows = [json.dumps(k) + ': ' + ('[\n  ' + ',\n  '.join(json.dumps(v) for v in out[k]) + '\n ]' if k in ('palettes', 'tiles', 'metatiles') else json.dumps(out[k])) for k in out]
        f.write('{\n ' + ',\n '.join(rows) + '\n}\n')
    print(f'{name}: {len(cutter.palettes)} palettes, {len(cutter.tiles)} tiles, {len(metatiles)} metatiles')


# Tanoby's chambers. A wall is a strip of its top, which the player walks behind, over its face; the shadow it throws to the south and east is in the floor.
# Its maps have corners and ends, but no wall that branches: those are put together from the halves of its corners (JOINTS).
TANOBY = ('primary/building_frlg', 'secondary/tanoby_ruins_frlg')
BRICK = {'white': 10, 'grey': 11, 'blue': 12, 'orange': 8}          # the bricks' caps, a colour a floor
TOPS = {'EW': 673, 'E': 677, 'W': 678, 'S': 675, 'ES': 672, 'SW': 674, 'EN': 688, 'NW': 690, 'N': 683, 'NS': 680}
JOINTS = {'ESW': (674, 672), 'ENW': (690, 688), 'ENS': (680, (688, 672)), 'NSW': ((690, 674), 680), 'ENSW': ((690, 674), (688, 672))}
WORN = {'EW': [707], 'E': [720], 'W': [721], 'S': [714, 715], 'ES': [712], 'SW': [713], 'EN': [728], 'NW': [729], 'N': [730, 731], 'NS': [706, 727],
        'face': [726], 'faceE': [722], 'faceW': [723], 'faceN': [724, 725]}


def floorOf(cut, shade):
    """The floor's four quarters, 'shade' the ones in shadow (0 top left, 1 top right, 2 bottom left, 3 bottom right)."""
    return [cut.tile(TANOBY[1], (n if i not in shade else d) - 640, 7, TANOBY[1]) for i, (n, d) in enumerate([(641, 643), (642, 644), (657, 659), (658, 660)])]


def tanoby(engine):
    cut, out = Cutter(engine), []
    whole = lambda m: cut.entries(*TANOBY, m)[0]          # noqa: E731
    add = lambda name, e, layers=1, b='CAVE', c=0, z=3: out.append((name, e, layers, b, c, z))          # noqa: E731
    cave = ('primary/general', 'secondary/cave')
    hole = lambda m: overFloor(cut, cave, m)          # noqa: E731
    floors = [(), (0, 1), (0, 1, 2), (0, 2), (0,), (2,), (0, 1, 2, 3)]
    for s in floors[:6]:
        add('floor' + (', shadow ' + ''.join(map(str, s)) if s else ''), floorOf(cut, s) + [0]*4)
    add('hole', floorOf(cut, ()) + hole(518), 1, 'CRACKED_FLOOR_HOLE')           # 518, where STEP_CB_THIN_ICE looks for it
    add('floor, all in shadow', floorOf(cut, floors[6]) + [0]*4)
    add('ladder down', floorOf(cut, ()) + hole(517), 1, 'LADDER')
    add('ladder up', floorOf(cut, ()) + cut.entries(*cave, 573)[0][4:], 1, 'LADDER')
    add('way out', whole(705), 1, 'SOUTH_ARROW_WARP')
    slab = lambda rows: [drawn(cut, TANOBY[1], 7, r) for r in rows]          # noqa: E731
    add('loose slab', slab(SLAB) + [0]*4, 1, 'THIN_ICE')
    add('cracked slab', slab(CRACKED) + [0]*4, 1, 'CRACKED_ICE')
    # the walls: under a strip the floor may lie in the shadow of a wall to the west
    pick = lambda part, i: cut.entries(*TANOBY, part if isinstance(part, int) else part[i//2])[0][4:][i]          # noqa: E731
    tops = {k: cut.entries(*TANOBY, m)[0][4:] for k, m in TOPS.items()} | {k: [pick(a, 0), pick(b, 1), pick(a, 2), pick(b, 3)] for k, (a, b) in JOINTS.items()}
    solid = lambda k: 'N' in k or 'S' in k          # noqa: E731
    for k, e in tops.items():
        add(f'wall top {k}', floorOf(cut, ()) + e, 1, 'NORMAL' if solid(k) else 'CAVE', int(solid(k)), 0 if solid(k) else 3)
    for k in ('EW', 'W'):
        add(f'wall top {k}, in shadow', floorOf(cut, (0, 2)) + tops[k])
    for k, m in {'face': 697, 'faceE': 685, 'faceW': 686, 'faceN': 691}.items():
        add(f'wall {k}', whole(m), 1, 'NORMAL', 1, 0)
    for k, ms in WORN.items():
        for i, m in enumerate(ms):
            up = cut.entries(*TANOBY, m)[0]
            face = k.startswith('face')
            add(f'wall {"" if face else "top "}{k}, worn {i}', (whole(697)[:4] if m == 726 else up[:4]) + up[4:], 1, 'NORMAL' if face or solid(k) else 'CAVE', int(face or solid(k)), 0 if face or solid(k) else 3)
    # the bricks to the north, the edge all round
    for k, m in {'shadow, west corner': 670, 'shadow, east corner': 671, 'shadow under a pillar': 654, 'shadow, west': 732, 'shadow, east': 733}.items():
        add(k, whole(m))
    for k, m in {'north-west corner': 704, 'north-east corner': 655, 'west edge': 684, 'east edge': 687, 'south edge': 693, 'south edge, west': 664, 'way out, light': 694,
                 'south-west corner': 692, 'south-east corner': 695, 'bricks': 647, 'bricks, west end': 662, 'bricks, east end': 663}.items():
        add(k, whole(m), 1, 'NORMAL', 1, 0)
    add('black', [cut.tile(TANOBY[0], 16, 5, TANOBY[0])]*4 + [0]*4, 1, 'NORMAL', 1, 0)
    for colour, p in BRICK.items():
        for k, m in {'bricks\' cap': 641, 'pillar\'s cap': 646, 'pillar': 649, 'cap, west end': 657, 'cap, east end': 665}.items():
            src = [struct.unpack_from('<8H', cut.half(TANOBY[1]).meta, 16*(m - 640))[i] for i in range(4)]
            t = [cut.tile(TANOBY[1], (v & 1023) - 640, p, TANOBY[1]) | v & 0xC00 for v in src]
            add(f'{k}, {colour}', t + [0]*4, 1, 'NORMAL', 1, 0)
    write('tanobyChambers', cut, out, {
        'status': "the owner chose FireRed's tileset 2026-12-24; its joints and its slabs are ours, waiting for the owner's OK", 'needs': ['caveTiles', 'iceCave'],
        'note': "The chambers of FireRed's Tanoby Ruins as a tileset of its own, for ruins: cut from the engine's FireRed tilesets by engine/cutTileset.py, which explains sources, palettes and tiles; "
                "worked out by tools/overworld/buildKantoSets.py. No pixel or colour of the games is stored here. Walls that branch are put together from the halves of its corners. "
                "Emerald's ladders and hole stand on its floor; the loose slab and the cracked one are this project's drawing ('drawn', colours by their number in the palette).",
        'tileset': 'gTileset_TanobyChambers', 'secondary': 'tanobychambers', 'folder': 'data/tilesets/secondary/tanoby_chambers'})


def overFloor(cut, pair, m):
    """The top of a metatile that is a hole with floor round it: row by row, only what lies between its darkest pixels."""
    DARK = 7
    half = cut.half(pair[1])
    raw = struct.unpack_from('<8H', half.meta, 16*(m - 512))
    across = len(half.sheet[0])//8
    pixel = lambda q, x, y: half.sheet[((raw[q] & 1023) - 512)//across*8 + y][((raw[q] & 1023) - 512) % across*8 + x]          # noqa: E731
    ends = {}
    for y in range(16):
        dark = [x for x in range(16) if pixel(y//8*2 + x//8, x % 8, y % 8) in (DARK, 12, 13, 14, 15)]
        if dark:
            ends[y] = (min(dark), max(dark))
    keep = lambda q, x, y, c: q//2*8 + y in ends and ends[q//2*8 + y][0] <= q % 2*8 + x <= ends[q//2*8 + y][1]          # noqa: E731
    return cut.entries(*pair, m, keep)[0][:4]


# in the colours of Tanoby's floor: D light, E dark, A darker, 2 and C the lines
SLAB = [['EEEEEEEE', 'EDDDDDDD', 'EDEEEEEE', 'EDEEEEEE', 'EDEEEEEE', 'EDEEEEEE', 'EDEEEEEE', 'EDEEEAEE'], ['EEEEEEEC', 'DDDDDDAC', 'EEEEEEAC', 'EEEEEEAC', 'EEEEEEAC', 'EEAEEEAC', 'EEEEEEAC', 'EEEEEEAC'],
        ['EDEEEEEE', 'EDEEEEEE', 'EDEEEEEE', 'EDEEEEEE', 'EDEEEEEE', 'EDEEEEEE', 'EAAAAAAA', 'CCCCCCCC'], ['EEEEEEAC', 'EEEEEEAC', 'EEEEEEAC', 'EEEAEEAC', 'EEEEEEAC', 'EEEEEEAC', 'AAAAAAAC', 'CCCCCCCC']]
CRACKED = [['EEEEEEEE', 'EDDDDDDD', 'EDEEEEBE', 'EDEEEB2E', 'EDBEB2EE', 'ED2B2EEE', 'EDEE2BEE', 'EDEEE2BB'], ['EEEEEEEC', 'DDDDDDAC', 'EEEEEEAC', 'EEEEBEAC', 'EEEB2EAC', 'EEB2EEAC', 'EB2EEEAC', 'B2EEEEAC'],
           ['EDEEEEB2', 'EDEEEB2E', 'EDEEB2EE', 'EDEB2EEE', 'EDB2EEEE', 'EDEEEEEE', 'EAAAAAAA', 'CCCCCCCC'], ['2BEEEEAC', 'E2BEEEAC', 'EE2BBEAC', 'EEEE2BAC', 'EEEEE2AC', 'EEEEEEAC', 'AAAAAAAC', 'CCCCCCCC']]
# the same slabs in Dotted Hole's colours
IN_DOTTED = str.maketrans('EDAC2B', '4352FE')
SLAB_DOTTED, CRACKED_DOTTED = ([[r.translate(IN_DOTTED) for r in t] for t in s] for s in (SLAB, CRACKED))


# Dotted Hole, the ruin behind Ruin Valley's stone door: a floor of teal stones between walls of pale rock. The names say what overworld/solver/cave.js calls each part of
# a wall; 'raised' are those that stand on rock instead of floor, for a second wall behind the first.
DOTTED = ('primary/general_frlg', 'secondary/navel_rock_frlg')


def dotted(engine):
    cut, out = Cutter(engine), []
    whole = lambda m: cut.entries(*DOTTED, m)[0]          # noqa: E731
    add = lambda name, e, b='NORMAL', c=1, z=0: out.append((name, e, 1, b, c, z))          # noqa: E731
    slab = lambda rows: [drawn(cut, DOTTED[1], 8, r) for r in rows]          # noqa: E731
    add('floor', whole(641), 'CAVE', 0, 3)
    add('top', whole(657))
    add('loose slab', slab(SLAB_DOTTED) + [0]*4, 'THIN_ICE', 0, 3)
    add('cracked slab', slab(CRACKED_DOTTED) + [0]*4, 'CRACKED_ICE', 0, 3)
    add('boulder', whole(642))
    add('rubble', whole(643))
    add('hole', whole(646), 'CRACKED_FLOOR_HOLE', 0, 3)           # 518, where STEP_CB_THIN_ICE looks for it
    add('ladder down', whole(645), 'LADDER', 0, 3)
    add('ladder up', whole(655), 'LADDER', 0, 3)
    add('way out', whole(647), 'SOUTH_ARROW_WARP', 0, 3)
    for k, m in {'west': 712, 'middle': 713, 'east': 714}.items():
        add(f'way out, light, {k}', whole(m))
    for k, ms in {'S': (665, 708), 'SW': (664, 707), 'SE': (666, 709), 'W': (656, 710), 'E': (658, 711), 'inSE': (667,), 'inSW': (668,), 'N': (649, 673), 'NW': (648, 672), 'NE': (650, 674), 'inNE': (675,), 'inNW': (676,)}.items():
        for i, m in enumerate(ms):
            add(f'wall {k}' + (', raised' if i else ''), whole(m))
    for i, m in enumerate((755, 756, 757, 763, 764, 765, 771, 772, 773)):
        add(f'sand {("north", "middle", "south")[i//3]} {("west", "middle", "east")[i % 3]}', whole(m), 'CAVE', 0, 3)
    write('dottedHole', cut, out, {
        'status': "the owner chose FireRed's tileset 2026-12-24; its slabs are ours, waiting for the owner's OK", 'needs': ['caveTiles', 'iceCave'],
        'note': "FireRed's Dotted Hole as a tileset of its own, for ruins: cut from the engine's FireRed tilesets by engine/cutTileset.py, which explains sources, palettes and tiles; "
                "worked out by tools/overworld/buildKantoSets.py. No pixel or colour of the games is stored here. The loose slab and the cracked one "
                "are this project's drawing ('drawn', colours by their number in the palette).",
        'tileset': 'gTileset_DottedHole', 'secondary': 'dottedhole', 'folder': 'data/tilesets/secondary/dotted_hole'})


# Mirage Tower, Emerald's own ruin: its rock has the shapes and the numbers of the Cave tileset, with planer cuts. A set of its own only for the slabs, which
# behave as thin ice does (engine/iceCave): Emerald's cracked floor gives way at the first step, with no loose slab before it. By the Cave's numbers (also in tools/overworld/buildCaveRules.py)
MIRAGE = ('primary/general', 'secondary/mirage_tower')
MIRAGE_FLOOR = {'floor': 513, 'way out': 519, 'ladder up': 573, 'ladder down': 575}
MIRAGE_ROCK = [514, 515, 520, 521, 522, 528, 529, 530, 536, 537, 538, 539, 540, 544, 545, 546, 547, 548, 600, 601, 602]
MIRAGE_SAND = [664, 665, 666, 672, 673, 674, 680, 681, 682]
SLAB_MIRAGE = [['66666666', '63336333', '63446344', '63444654', '63444634', '63444463', '63444446', '63444446'], ['66666666', '33333336', '44444456', '44464456', '46633456', '65444456', '44444456', '34444456'],
               ['63444444', '63444544', '63444444', '63444334', '63433443', '63444444', '63555555', '66666666'], ['64443456', '63444456', '46444456', '43444456', '44444456', '44444456', '55555556', '66666666']]


def mirage(engine):
    cut, out = Cutter(engine), []
    whole = lambda m: cut.entries(*MIRAGE, m)[0]          # noqa: E731
    add = lambda name, e, b='NORMAL', c=1, z=0: out.append((name, e, 1, b, c, z))          # noqa: E731
    for k, m in MIRAGE_FLOOR.items():
        add(k, whole(m), {'floor': 'CAVE', 'way out': 'SOUTH_ARROW_WARP'}.get(k, 'LADDER'), 0, 3)
    add('loose slab', [drawn(cut, MIRAGE[1], 6, r) for r in SLAB_MIRAGE] + [0]*4, 'THIN_ICE', 0, 3)
    add('cracked slab', whole(559), 'CRACKED_ICE', 0, 3)
    add('hole', whole(518), 'CRACKED_FLOOR_HOLE', 0, 3)           # 518, where STEP_CB_THIN_ICE looks for it
    for m in MIRAGE_ROCK:
        add(f'rock {m}', whole(m))
    for m in MIRAGE_SAND:
        add(f'sand {m}', whole(m), 'CAVE', 0, 3)
    write('mirageRuins', cut, out, {
        'status': "Emerald's Mirage Tower, chosen by the owner 2026-12-24; its loose slab is ours, waiting for the owner's OK", 'needs': ['caveTiles', 'iceCave'],
        'note': "The inside of Emerald's Mirage Tower as a tileset of its own, for ruins in a desert: cut from the engine's tilesets by engine/cutTileset.py, which explains sources, palettes and tiles; "
                "worked out by tools/overworld/buildKantoSets.py. No pixel or colour of the games is stored here. The loose slab is this project's drawing ('drawn', colours by their number in the palette).",
        'tileset': 'gTileset_MirageRuins', 'secondary': 'mirageruins', 'folder': 'data/tilesets/secondary/mirage_ruins'})


# A sewer in the tiles of Emerald's Aqua Hideout: white walls with a grey face two tiles high round a matted floor, and General's own water, which keeps its waves. Water next to
# ground has a lip of concrete drawn for this project, on the side the ground is on; the walls' tops over water are the hideout's.
HIDEOUT = ('primary/general', 'secondary/facility')
WALLS = {'side': 522, 'top': 601, 'top, in shadow': 523, 'joint': 521, 'end': 542, 'face': 736, 'face below': 545, 'post': 528, 'post below': 544, 'post, wall goes on': 529}
STAIRS = {'up': (691, 692, 693, 699, 700, 701), 'down': (707, 708, 709, 715, 716, 717)}
SIDES = ['N', 'S', 'W', 'E', 'NW', 'NE', 'SW', 'SE']
# rows of the lip on each side, in the walls' colours: 1 white, A and C greys, 5 the outline
LIP = {'N': ['11111111', 'AAAAAAAA', 'CCCCCCCC', 'CCCCCCCC', '55555555'], 'S': ['55555555', '11111111'], 'W': '1A5', 'E': '51A'}
LIGHT = [['11111111']*4 + ['AAAAAAAA']*2 + ['BBBBBBBB', 'CCCCCCCC'], ['00000000']*8]


def lipOf(cut, sides):
    """The four quarters of a tile with a lip on the sides named, 0 where there is none."""
    g = [['0']*16 for _ in range(16)]
    if 'W' in sides or 'E' in sides:
        for row in g:
            if 'W' in sides:
                row[:3] = LIP['W']
            if 'E' in sides:
                row[13:] = LIP['E']
    if 'N' in sides:
        g[:5] = [list(r*2) for r in LIP['N']]
    if 'S' in sides:
        g[14:] = [list(r*2) for r in LIP['S']]
    quarters = [[''.join(r[x:x + 8]) for r in g[y:y + 8]] for y in (0, 8) for x in (0, 8)]
    return [drawn(cut, HIDEOUT[1], 6, q) if any(set(r) != {'0'} for r in q) else 0 for q in quarters]


def capped(cut, s, q):
    """The lower half of a wall's top, over water with ground to the west or east."""
    edge = {('W', 0): ('L', LIP['W']), ('E', 1): ('R', LIP['E'])}.get((s, q))
    rows = ['00000000' if edge is None else edge[1] + '00000' if edge[0] == 'L' else '00000' + edge[1]]*4 + ['55555555'] + ['11111111']*3
    return drawn(cut, HIDEOUT[1], 6, rows)


def sewer(engine):
    cut, out = Cutter(engine), []
    whole = lambda m: cut.entries(*HIDEOUT, m)          # noqa: E731
    general = cut.half(HIDEOUT[0]).meta
    water = {k: list(struct.unpack_from('<8H', general, 16*m)) for k, m in {'': 368, ', in shadow': 369}.items()}          # General's own tiles: they stay animated
    add = lambda name, e, layers, b='NORMAL', c=1, z=0: out.append((name, e, layers, b, c, z))          # noqa: E731
    for k, m in {'floor': 552, 'floor, in shadow': 553, 'floor, foot of a post': 531, 'floor, stairs, west': 710, 'floor, stairs, east': 711}.items():
        add(k, *whole(m), 'CAVE', 0, 3)
    for k, m in WALLS.items():
        top = k.startswith('top')
        add(f'wall {k}', *whole(m), 'CAVE' if top else 'NORMAL', 0 if top else 1, 3 if top else 0)
    for k, ms in STAIRS.items():
        for i, m in enumerate(ms):
            door = i == 4
            add(f'stairs {k} {i}', *whole(m), 'NON_ANIMATED_DOOR' if door else 'NORMAL', 0 if door else 1, 3 if door else 0)
    add('way out', whole(552)[0], 1, 'SOUTH_ARROW_WARP', 0, 3)
    glow = [drawn(cut, HIDEOUT[1], 6, r) for r in LIGHT[:1]]*2
    add('way out, light', whole(513)[0][:4] + glow + [0]*2, 1)
    add('black', *whole(513))
    for shade, e in water.items():
        for s in ['', *SIDES]:
            add(f'water{shade}' + (f', ground {s}' if s else ''), e[:4] + lipOf(cut, s), 1, 'OCEAN_WATER', 0, 1)
        for s in ('', 'W', 'E'):          # the lip runs down to the wall's own top
            top = lipOf(cut, s)[:2] + ([capped(cut, s, q) for q in (0, 1)] if s else whole(601)[0][6:])
            add(f'water, wall top{shade}' + (f', ground {s}' if s else ''), e[:4] + top, 0, 'OCEAN_WATER', 0, 1)
    add('water, wall end', water[''][:4] + whole(542)[0][4:], 0)
    wet, dry = water[''][:4], whole(542)[0]
    add('water, wall end, ground W', [dry[0], wet[1], dry[2], wet[3]] + dry[4:], 0)
    add('water, wall end, ground E', [wet[0], dry[1], wet[2], dry[3]] + dry[4:], 0)
    write('sewer', cut, out, {
        'status': "Aqua Hideout's tiles, as the owner's settings say; its water between walls is ours, waiting for the owner's OK",
        'note': "The inside of Emerald's Aqua Hideout as a tileset of its own, for sewers: cut from the engine's tilesets by engine/cutTileset.py, which explains sources, palettes and tiles; worked out by "
                "tools/overworld/buildKantoSets.py. No pixel or colour of the games is stored here. Tiles below 512 are General's own water. The lip between ground and water and the light "
                "of the way out are this project's drawing ('drawn', colours by their number in the palette).",
        'tileset': 'gTileset_Sewer', 'secondary': 'sewer', 'folder': 'data/tilesets/secondary/sewer'})


# A power plant in the tiles of FireRed's: walls one tile thick with a striped face two tiles high, rubble, barrels, generators and consoles. FireRed's has a single floor, so the stairs
# in the walls are Aqua Hideout's, whose faces are as high. Its tiles keep their FireRed numbers in their names (also in tools/overworld/buildCaveRules.py)
PLANT = ('primary/building_frlg', 'secondary/power_plant_frlg')
PLANT_SOLID = [641, 642, 643, 644, 645, 646, 647, 648, 649, 650, 651, 652, 653, 654, 655, 656, 657, 658, 659, 660, 661, 662, 663, 664, 665, 666, 672, 673, 674, 675, 676, 677, 678, 679, 680, 681, 682, 683, 684, 685, 686, 688,
               689, 692, 693, 694, 696, 697, 698, 700, 701, 711, 713, 714, 715, 719, 722, 723, 724, 725, 726, 727, 728, 729, 730, 731, 732, 733, 734, 735, 738, 742, 743, 747, 748, 749, 750, 751, 755, 756, 757, 763, 764, 765, 776, 784]
PLANT_FLOOR = [667, 668, 669, 670, 671, 690, 691, 705, 706, 707, 716, 720, 721, 758, 759, 771, 772, 773, 792]

# what a bar stands on, row by row: across a doorway three tiles wide, then through a wall from its cap to the third row of floor, twice, for the wall's middle and for a wall one tile wide. (tile, end of the bar, floor)
PLANT_BARS = [(667, 'top', True), (671, 'top', True), (671, 'top', True), (667, 'foot', True), (671, 'foot', True), (671, 'foot', True), (653, 'top', False), (661, '', False), (680, 'top', False), (688, '', False),
              (669, '', True), (671, '', True), (671, 'foot', True)]
BAR_TILES, BUTTON_TILES = {'blue': (581, 535), 'green': (580, 596)}, {'blue': (583, 599, 8), 'green': (582, 598, 7), 'pressed': (584, 600, 7)}          # 8x8 tiles of New Mauville's: a bar's end and its middle; a button's upper and lower half and its palette


def plant(engine):
    cut, out = Cutter(engine), []
    for m in PLANT_SOLID + PLANT_FLOOR:
        walk = m in PLANT_FLOOR
        out.append((f'plant {m}', *cut.entries(*PLANT, m), 'SOUTH_ARROW_WARP' if m == 706 else 'CAVE' if walk else 'NORMAL', int(not walk), 3 if walk else 0))
    for k, ms in STAIRS.items():
        for i, m in enumerate(ms):
            door = i == 4
            out.append((f'stairs {k} {i}', *cut.entries(*HIDEOUT, m), 'NON_ANIMATED_DOOR' if door else 'NORMAL', int(not door), 3 if door else 0))
    # New Mauville's coloured bars and buttons on this floor: two bars to a tile, with the end of one turned over for its foot
    shop = MAUVILLE[1]
    colours, ground = cut.mix((shop, 8, [1, 2, 3, 4, 5, 12]), (shop, 7, [5, 6, 7])), {m: cut.entries(*PLANT, m) for m, _, _ in PLANT_BARS}
    part = lambda c, t, flip='0': cut.tile(shop, t - FIRST_TILE, {'blue': 8, 'green': 7}[c], shop, into=colours, flip=flip)          # noqa: E731
    bar = lambda c, end: [part(c, BAR_TILES[c][0]) if end == 'top' else part(c, BAR_TILES[c][1])]*2 + [part(c, BAR_TILES[c][0], 'v') if end == 'foot' else part(c, BAR_TILES[c][1])]*2          # noqa: E731
    for state, up in enumerate(('blue', 'green')):
        for c in ('blue', 'green'):
            for j, (m, end, walk) in enumerate(PLANT_BARS):
                (below, layers), shut = ground[m], c == up
                out.append((f'switch {state}: {c} {j}', below[:4] + bar(c, end) if shut else below, 1 if shut else layers, 'CAVE' if walk and not shut else 'NORMAL', int(shut or not walk), 3))
        for c in ('blue', 'green'):
            t = BUTTON_TILES[c if c == up else 'pressed']
            tops = [cut.tile(shop, t[k] - FIRST_TILE, t[2], shop, into=colours) for k in (0, 1)]
            out.append((f'switch {state}: {c} button', ground[671][0][:4] + [tops[0], tops[0] | 0x400, tops[1], tops[1] | 0x400], 1, 'CAVE', 0, 3))
    write('powerPlant', cut, out, {
        'status': "FireRed's Power Plant, with Aqua Hideout's stairs in its walls (approved), and New Mauville's bars and buttons (to be shown to the owner)",
        'note': "The inside of FireRed's Power Plant as a tileset of its own: cut from the engine's tilesets by engine/cutTileset.py, which explains sources, palettes and tiles; worked out by "
                "tools/overworld/buildKantoSets.py. No pixel or colour of the games is stored here.",
        'needs': ['statueSwitches'], 'tileset': 'gTileset_PowerPlantHalls', 'secondary': 'powerplanthalls', 'folder': 'data/tilesets/secondary/power_plant_halls'})


# A swamp: Petalburg Woods' gates, the foot of Route 119's very tall grass, and mud drawn for this project in the browns of the Cave tileset's rock, on General's grass. Mud's corners say where
# it lies: north-west, north-east, south-west, south-east
MUD = {'': (1, 1, 1, 1), 'N': (0, 0, 1, 1), 'S': (1, 1, 0, 0), 'W': (0, 1, 0, 1), 'E': (1, 0, 1, 0), 'NW': (0, 0, 0, 1), 'NE': (0, 0, 1, 0), 'SW': (0, 1, 0, 0), 'SE': (1, 0, 0, 0),
       'inNW': (0, 1, 1, 1), 'inNE': (1, 0, 1, 1), 'inSW': (1, 1, 0, 1), 'inSE': (1, 1, 1, 0)}          # tools/overworld/buildCaveRules.py has them too
WAVE = [0, 0, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0]          # how the edge of the mud runs, over a tile
RIPPLES = {'': [(3, 4, 4), (9, 10, 5)], 'wet': [(2, 9, 5), (10, 3, 4), (8, 13, 3)]}          # x, y, how long


def mudTile(corners, ripples):
    """Sixteen rows of a mud tile, colours by their number in the Cave tileset's palette 6: 6 the mud, 7 its shaded edge, 5 light, 0 the grass."""
    nw, ne, sw, se = corners

    def mud(x, y):
        west, north = x < 8, y < 8
        own, side, over = ((nw, ne), (sw, se))[not north][not west], ((nw, ne), (sw, se))[not north][west], ((nw, ne), (sw, se))[north][not west]
        dx, dy = (x if west else 15 - x), (y if north else 15 - y)
        if own:
            return True
        if side and over:          # grass in this corner alone
            return dx*dx + dy*dy >= 10
        if side:
            return dx >= 2 + WAVE[y]
        if over:
            return dy >= 2 + WAVE[x]
        return dx >= 7 and dy >= 7 or (7 - dx)**2 + (7 - dy)**2 <= 27
    inside = [[mud(x, y) for x in range(16)] for y in range(16)]
    at = lambda x, y: inside[y][x] if 0 <= x < 16 and 0 <= y < 16 else True          # noqa: E731
    rows = [['0' if not inside[y][x] else '7' if not at(x, y - 1) or not at(x, y - 2) or not at(x - 1, y) or not at(x + 1, y) else '5' if not at(x, y + 1) else '6' for x in range(16)] for y in range(16)]
    for x0, y, n in RIPPLES[ripples]:
        for x in range(x0, x0 + n):
            if rows[y][x] == '6' and rows[y + 1][x] == '6':
                rows[y][x], rows[y + 1][x] = '5', '7'
    return [''.join(r) for r in rows]


def swamp(engine):
    cut, out = Cutter(engine), []
    for name, m, b in (('path', 517, 'NORMAL'), ('gate N', 515, 'NORTH_ARROW_WARP'), ('gate S', 516, 'SOUTH_ARROW_WARP')):
        out.append((name, *cut.entries('primary/general', 'secondary/rustboro', m), b, int(name == 'path'), 0))
    out.append(('foot of very tall grass', *cut.entries('primary/general', 'secondary/fortree', 520), 'LONG_GRASS_SOUTH_EDGE', 0, 3))
    grass = list(struct.unpack_from('<4H', cut.half('primary/general').meta, 16))          # General's own grass
    cut.half('secondary/cave')          # for the mud's colours
    for name, corners in MUD.items():
        for ripples in RIPPLES if not name else ['']:
            rows = mudTile(corners, ripples)
            top = [drawn(cut, 'secondary/cave', 6, [r[x:x + 8] for r in rows[y:y + 8]]) for y in (0, 8) for x in (0, 8)]
            out.append(('mud' + (f', edge {name}' if name else '') + (', wet' if ripples else ''), grass + top, 1, 'NO_RUNNING', 0, 3))
    write('swamp', cut, out, {
        'status': "Emerald's gates and very tall grass; the mud is ours (approved by the owner)",
        'note': "What a swamp needs beside General's own tiles: cut from the engine's tilesets by engine/cutTileset.py, which explains sources, palettes and tiles; worked out by tools/overworld/buildKantoSets.py. "
                "No pixel or colour of the games is stored here. Tiles below 512 are General's grass. The mud is this project's drawing ('drawn', colours by their number in the palette); nobody runs or cycles on it.",
        'tileset': 'gTileset_Swamp', 'secondary': 'swamp', 'folder': 'data/tilesets/secondary/swamp'})


# A mansion in the tiles of FireRed's Pokemon Mansion. Its tiles keep their FireRed numbers in their names (also in tools/overworld/buildCaveRules.py). The tiles a statue's switch changes come
# last, twice in the same order: as they are until it is pressed, then as they are after it (engine/mansionHalls/files/src/statue_switches.c swaps them by that order)
MANSION = ('primary/building_frlg', 'secondary/pokemon_mansion_frlg')
MANSION_SOLID = [8, 26, 27, 28, 672, 673, 674, 675, 676, 677, 680, 681, 682, 683, 684, 685, 689, 690, 691, 692, 701, 709, 717, 715, 716, 723, 725, 726, 727, 739, 740, 749, 750, 751, 755, 756, 757, 758, 759, 763, 764, 771, 772,
                 720, 721, 728, 729, 734, 735, 742, 743, 784, 785, 786, 787, 791, 792, 793, 794, 796, 797, 798, 799, 803, 804, 817, 818, 825, 826, 833, 834, 884, 888, 889, 896, 897]
MANSION_FLOOR = [644, 645, 648, 649, 652, 653, 661, 667, 668, 669, 693, 694, 695, 696, 697, 698, 699, 700, 704, 706, 707, 708, 710, 712, 713, 714, 722, 730, 731, 733, 736, 737, 738, 741,
                 744, 745, 746, 747, 748, 752, 753, 776, 777, 778, 779, 800, 801, 802, 805, 806, 807, 890]
MANSION_BARS = [(760, 645), (761, 644), (762, 644), (768, 645), (769, 644), (770, 644), (848, 677), (856, 685), (864, 645), (872, 644), (880, 693)]          # a barrier's tiles, shut and open
MANSION_WARPS = {722: 'DOWN_LEFT_STAIR_WARP', 733: 'UP_RIGHT_STAIR_WARP', 745: 'SOUTH_ARROW_WARP'}


def mansion(engine):
    cut, out = Cutter(engine), []

    def add(m, name, walk, height=None):
        out.append((name, *cut.entries(*MANSION, m), MANSION_WARPS.get(m, 'CAVE' if walk else 'NORMAL'), int(not walk), (3 if walk else 0) if height is None else height))
    for m in MANSION_SOLID + MANSION_FLOOR:
        add(m, f'mansion {m}', m in MANSION_FLOOR)
    for state in (0, 1):
        for shutIn in (0, 1):          # the barriers shut before the switch is pressed, then those shut after it
            for shut, open_ in MANSION_BARS:
                m = shut if shutIn == state else open_
                add(m, f'switch {state}: {shut} shut in {shutIn}', m in MANSION_FLOOR, 3)          # swapped in place, so at one height
        add((788, 845)[state], f'switch {state}: statue', True)
    write('mansionHalls', cut, out, {
        'status': "FireRed's Pokemon Mansion; approved by the owner",
        'note': "The inside of FireRed's Pokemon Mansion as a tileset of its own: cut from the engine's tilesets by engine/cutTileset.py, which explains sources, palettes and tiles; worked out by "
                "tools/overworld/buildKantoSets.py. No pixel or colour of the games is stored here. The metatiles named 'switch' come in two runs of the same length: statue_switches.c turns one into the other.",
        'needs': ['statueSwitches'], 'tileset': 'gTileset_MansionHalls', 'secondary': 'mansionhalls', 'folder': 'data/tilesets/secondary/mansion_halls'})


# A power plant in the tiles of Emerald's New Mauville, which keep their Emerald numbers in their names (also in tools/overworld/buildCaveRules.py), with Aqua Hideout's framed stairs. The tiles its
# buttons change come last, twice in the same order, as the mansion's do: the blue bars, shut until a blue button is pressed, the green bars, and a button of each colour
MAUVILLE = ('primary/general', 'secondary/bike_shop')
MAUVILLE_SOLID = [520, 543, 551, 604, 605, 608, 609, 616, 618, 671, 679, 622, 624, 626, 631, 632, 634, 640, 642, 648, 649, 650, 651, 652, 656, 657, 659, 660, 661, 662, 664, 672, 677, 678,
                  665, 666, 673, 674, 675, 676, 683, 684, 688, 689, 690, 691, 692, 704, 705, 706, 707, 712, 724, 725, 726, 727, 732, 733, 740, 741]
MAUVILLE_FLOOR = [528, 559, 567, 623, 629, 630, 633, 637, 638, 639, 645, 653, 654, 658, 663, 669, 670, 681, 682, 696, 697, 698, 699, 700, 701, 734, 735, 750, 751]
MAUVILLE_BARS = {'blue': [695, 703, 711, 719], 'green': [694, 702, 710, 718], 'open': [617, 625, 621, 641]}          # from the wall's cap down to the last row of floor
MAUVILLE_BUTTONS = {'blue': 566, 'green': 558, 'pressed': 591}


def mauville(engine):
    cut, out = Cutter(engine), []

    def add(m, name, walk, height=None, warp=False):
        out.append((name, *cut.entries(*MAUVILLE, m), 'NON_ANIMATED_DOOR' if warp else 'CAVE' if walk else 'NORMAL', int(not walk), (3 if walk else 0) if height is None else height))
    for m in MAUVILLE_SOLID + MAUVILLE_FLOOR:
        add(m, f'mauville {m}', m in MAUVILLE_FLOOR, warp=m == 630)
    for k, ms in STAIRS.items():
        for i, m in enumerate(ms):
            out.append((f'stairs {k} {i}', *cut.entries(*HIDEOUT, m), 'NON_ANIMATED_DOOR' if i == 4 else 'NORMAL', int(i != 4), 3 if i == 4 else 0))
    for state, up in enumerate(('blue', 'green')):          # which bars stand, and which button does
        for colour in ('blue', 'green'):
            for j in range(4):
                add(MAUVILLE_BARS[colour if colour == up else 'open'][j], f'switch {state}: {colour} {j}', j > 1 and colour != up, 3)
        for colour in ('blue', 'green'):
            add(MAUVILLE_BUTTONS[colour if colour == up else 'pressed'], f'switch {state}: {colour} button', True)
    with open(os.path.join(engine, 'data', 'layouts', 'NewMauville_Inside', 'map.bin'), 'rb') as f:
        grid = [v & 1023 for v, in struct.iter_unpack('<H', f.read())]
    wide = 41
    shown = {'east': sorted({(a, b) for i, (a, b) in enumerate(zip(grid, grid[1:])) if i % wide != wide - 1}), 'south': sorted(set(zip(grid, grid[wide:])))}
    write('newMauville', cut, out, {
        'status': "Emerald's New Mauville, with Aqua Hideout's stairs in its walls; to be shown to the owner",
        'note': "The inside of Emerald's New Mauville as a tileset of its own: cut from the engine's tilesets by engine/cutTileset.py, which explains sources, palettes and tiles; worked out by "
                "tools/overworld/buildKantoSets.py. No pixel or colour of the games is stored here. The metatiles named 'switch' come in two runs of the same length: statue_switches.c turns one into the other. 'shown' is what stands beside what in Emerald's own New Mauville, by Emerald's numbers.",
        'shown': shown, 'needs': ['statueSwitches'], 'tileset': 'gTileset_NewMauvilleHalls', 'secondary': 'newmauvillehalls', 'folder': 'data/tilesets/secondary/new_mauville_halls'})


# A landfill: a pit in the Cave tileset's rock, with mud on its ground as in the swamp and the games' own crates, barrels, chairs and machines thrown away in it
CAVE = ('primary/general', 'secondary/cave')
LANDFILL_ROCK = [514, 515, 520, 521, 522, 528, 529, 530, 536, 537, 538, 539, 540, 544, 545, 546, 547, 548, 600, 601, 602]
JUNK = {'marked crate': (138, 7), 'plain crate': (136, 7), 'barrel': (102, 7)}          # Slateport's: the first of its four tiles, its palette
THROWN = [('box', 'primary/general', 'secondary/facility', 575), ('drum', 'primary/general', 'secondary/facility', 517), ('monitor', 'primary/general', 'secondary/facility', 560), ('console', 'primary/general', 'secondary/facility', 561),
          ('cabinet', 'primary/general', 'secondary/facility', 612), ('chair, left', 'primary/building', 'secondary/inside_ship', 542), ('chair, right', 'primary/building', 'secondary/inside_ship', 543),
          ('jar', 'primary/building', 'secondary/inside_ship', 565), ('machine', 'primary/building_frlg', 'secondary/pokemon_mansion_frlg', 798)]


def alone(cut, primary, secondary, m):
    """A thing without the floor it stands on: its top layer, or what is left of its only one once the colours of that tileset's floor (its second metatile) are taken off from the edges in."""
    count, tiles, palettes = (640, 640, 7) if primary.endswith('frlg') else (512, 512, 6)
    top = cut.entries(primary, secondary, m, lambda q, x, y, c: q > 3)[0][4:]
    if any(top):
        return top

    def picture(i):
        raw, out = struct.unpack_from('<8H', cut.half(secondary).meta, 16*(i - count)), {}
        for q, e in enumerate(raw[:4]):
            t, p = e & 1023, e >> 12
            sheet = cut.half(primary if t < tiles else secondary).sheet
            colours = cutTileset.readPalettes(os.path.join(cut.engine, 'data', 'tilesets', primary if p < palettes else secondary))[p]
            t, across = t if t < tiles else t - tiles, len(sheet[0])//8
            for y in range(8):
                for x in range(8):
                    out[q % 2*8 + (7 - x if e & 0x400 else x), q//2*8 + (7 - y if e & 0x800 else y)] = (tuple(colours[sheet[t//across*8 + y][t % across*8 + x]]), (q, x, y))
        return out
    here, floor = picture(m), {c for c, _ in picture(count + 1).values()}
    todo, gone = [(x, y) for x in range(16) for y in range(16) if x in (0, 15) or y in (0, 15)], set()
    while todo:
        x, y = c = todo.pop()
        if c in gone or c not in here or here[c][0] not in floor:
            continue
        gone.add(c)
        todo += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
    off = {here[c][1] for c in gone}
    return cut.entries(primary, secondary, m, lambda q, x, y, c: q < 4 and (q, x, y) not in off)[0][:4]


def junkOf(cut, but=()):
    """What lies in a landfill, each thing as the four quarters of a top layer."""
    return [(name, [cut.tile('secondary/slateport', t + i, p, 'secondary/slateport') for i in (0, 1, 16, 17)]) for name, (t, p) in JUNK.items()] + [(name, alone(cut, *at)) for name, *at in THROWN if name not in but]


def landfill(engine):
    cut, out = Cutter(engine), []
    whole = lambda m: cut.entries(*CAVE, m)          # noqa: E731
    for name, m, b in (('floor', 513, 'CAVE'), ('way out', 519, 'SOUTH_ARROW_WARP'), ('ladder up', 573, 'LADDER'), ('ladder down', 575, 'LADDER')):
        out.append((name, *whole(m), b, 0, 3))
    for m in LANDFILL_ROCK:
        out.append((f'rock {m}', *whole(m), 'NORMAL', 1, 0))
    ground = whole(513)[0][:4]
    for name, corners in MUD.items():
        for ripples in RIPPLES if not name else ['']:
            rows = mudTile(corners, ripples)
            top = [drawn(cut, CAVE[1], 6, [r[x:x + 8] for r in rows[y:y + 8]]) for y in (0, 8) for x in (0, 8)]
            out.append(('mud' + (f', edge {name}' if name else '') + (', wet' if ripples else ''), ground + top, 1, 'NO_RUNNING', 0, 3))
    for name, e in junkOf(cut):
        out.append((f'junk {name}', ground + e, 1, 'NORMAL', 1, 0))
    write('landfill', cut, out, {
        'status': "Emerald's cave rock and the games' own things, chosen by the owner 2026-12-25; the mud is ours (approved by the owner on grass)", 'needs': ['swamp'],
        'note': "A landfill as a tileset of its own: the rock of Emerald's caves, and crates, barrels, chairs and machines of Emerald and FireRed on its ground; cut from the engine's tilesets by engine/cutTileset.py, "
                "which explains sources, palettes and tiles; worked out by tools/overworld/buildKantoSets.py. No pixel or colour of the games is stored here. The mud is this project's drawing, the swamp's; nobody runs or cycles on it.",
        'tileset': 'gTileset_Landfill', 'secondary': 'landfill', 'folder': 'data/tilesets/secondary/landfill'})


# A landfill's other look: a waste hall between the walls of Emerald's Aqua Hideout, with the same mud and junk on its matted floor. Beyond the walls all is black.
# The colours of the pit's 'machine' would be a palette too many
def wasteHall(engine):
    cut, out = Cutter(engine), []
    whole = lambda m: cut.entries(*HIDEOUT, m)          # noqa: E731
    add = lambda name, e, layers, b='NORMAL', c=1, z=0: out.append((name, e, layers, b, c, z))          # noqa: E731
    floors = {'': 552, ', in shadow': 553}
    for k, m in {'floor': 552, 'floor, in shadow': 553, 'floor, foot of a post': 531, 'floor, stairs, west': 710, 'floor, stairs, east': 711}.items():
        add(k, *whole(m), 'CAVE', 0, 3)
    for k, m in WALLS.items():
        top = k.startswith('top')
        add(f'wall {k}', *whole(m), 'CAVE' if top else 'NORMAL', 0 if top else 1, 3 if top else 0)
    for k, ms in STAIRS.items():
        for i, m in enumerate(ms):
            door = i == 4
            add(f'stairs {k} {i}', *whole(m), 'NON_ANIMATED_DOOR' if door else 'NORMAL', 0 if door else 1, 3 if door else 0)
    add('way out', whole(552)[0], 1, 'SOUTH_ARROW_WARP', 0, 3)
    black, cap = whole(513)[0], whole(601)[0][4:]
    add('way out, light', black[:4] + [drawn(cut, HIDEOUT[1], 6, r) for r in LIGHT[:1]]*2 + [0]*2, 1)
    add('black', *whole(513))
    ground = whole(552)[0][:4]
    for name, corners in MUD.items():
        for ripples in RIPPLES if not name else ['']:
            rows = mudTile(corners, ripples)
            top = [drawn(cut, CAVE[1], 6, [r[x:x + 8] for r in rows[y:y + 8]]) for y in (0, 8) for x in (0, 8)]
            add('mud' + (f', edge {name}' if name else '') + (', wet' if ripples else ''), ground + top, 1, 'NO_RUNNING', 0, 3)
    for name, e in junkOf(cut, but=['machine']) + [(k, alone(cut, *CAVE, m)) for k, m in (('rock', 514), ('rocks', 515))]:
        for shade, m in floors.items():
            add(f'junk {name}{shade}', whole(m)[0][:4] + e, 1)
            add(f'junk {name}{shade}, behind a wall', whole(m)[0][:4] + e[:2] + cap[2:], 0)          # the player walks behind a wall's top too
    write('wasteHall', cut, out, {
        'status': "Aqua Hideout's walls and the games' own things, chosen by the owner 2026-12-25; the mud is ours (approved by the owner on grass)", 'needs': ['swamp'],
        'note': "A landfill's hall as a tileset of its own: the walls, floor and stairs of Emerald's Aqua Hideout, and crates, barrels, chairs and machines of Emerald and FireRed on its floor; cut from the engine's tilesets by "
                "engine/cutTileset.py, which explains sources, palettes and tiles; worked out by tools/overworld/buildKantoSets.py. No pixel or colour of the games is stored here. The mud is this project's drawing, the swamp's, "
                "and so is the light of the way out.",
        'tileset': 'gTileset_WasteHall', 'secondary': 'wastehall', 'folder': 'data/tilesets/secondary/waste_hall'})


# Sheer cliffs after Route 47 of HeartGold and SoulSilver (owner, 2026-12-29): the player only gets up them with Rock Climb. The cliff's top row, its ground, its north rim and the cave
# mouth are Emerald's own; the plain wall, the climbing holds and the walkway are drawn here in General's cliff colours, by their number in its palette 3
CLIFF_PALETTE = ('primary/general', 3)
DARK, MID, LIGHT, PALE, PALEST, FOAM = 'e', 'd', 'c', 'b', 'a', '1'
RIBS = [(0, 5), (5, 5), (10, 6)]          # x, how wide
COURSES = [(0, 0, 1), (0, 1, 7)]          # how far each rib's knobs are shifted, for two walls that take turns
HOLDS = [(3, 2), (10, 4), (5, 8), (11, 11), (2, 13)]
PEBBLES = [[(11, 10), (5, 6)], []]          # y, x
HIGH = 5          # how high the walkway and the top lie, so nobody steps on or off at their ends
MOUTH, MOUTH_DARK = (159, 167), 8          # the doorway's lintel and its threshold, and the dark's number in the palette


def plainWall(shifts):
    g = [[MID]*16 for _ in range(16)]
    for (x, w), shift in zip(RIBS, shifts):
        for y in range(16):
            k = (y + shift) % 8
            for i in range(w):
                if i == w - 1 or (k == 7 and i > 0) or (k > 4 and i == w - 2):
                    g[y][x + i] = DARK
                elif (k == 0 and 0 < i < w - 2) or (i == 0 and k < 4):
                    g[y][x + i] = LIGHT
    return g


def afloat(grid, wet, rim=()):
    """The same edge where it stands in water to the 'wet' sides (s, w, e): what lay there moves in by two pixels, and a pale waterline takes its place. 'rim': the rows of a foot."""
    g = [list(r) for r in grid]
    if 's' in wet:
        for y in rim:
            g[y - 2] = list(g[y])
        g[14], g[15] = [FOAM]*16, [FOAM]*16
    for r in g:
        if 'w' in wet:
            r[2:5], r[:2] = r[:3], [FOAM]*2
        if 'e' in wet:
            r[11:14], r[14:] = r[13:], [FOAM]*2
    return g


def wallTrim(foot=False, side=None, holds=0):
    """What lies on a wall: a lit foot, the corner to the west (lit) or to the east (dark), holds from row 'holds' down (0: none)."""
    g = [['0']*16 for _ in range(16)]
    for x in range(16 if foot else 0):
        g[12][x], g[13][x], g[14][x], g[15][x] = DARK, PALE, PALE if x % 4 else PALEST, MID if x % 5 in (1, 2, 3) else DARK
    for y in range(16):
        if side == 'W':
            g[y][0], g[y][1] = PALE if y % 8 else LIGHT, MID
        if side == 'E':
            g[y][13:16] = [DARK if y % 3 else g[y][13], DARK, DARK]
    for x, y in HOLDS if holds else []:
        if y >= holds:
            g[y][x:x + 3], g[y + 1][x:x + 3] = [PALEST]*3, [PALE, PALE, LIGHT]
            if y + 2 < 16:
                g[y + 2][x:x + 3] = [DARK]*3
    return g


def walkway(under, side=None, rises=False, pebbles=()):
    """Two rows of ground cut into the wall: 'under' the wall behind it, else at the drop. To a side the wall rises, or the walkway drops off too."""
    g = [[LIGHT]*16 for _ in range(16)]
    for y, x in pebbles:
        g[y][x] = MID
    if under:
        g[0], g[3], g[4] = [DARK]*16, [MID]*16, [MID]*16
        g[1], g[2] = [PALE if x % 3 == 1 else MID for x in range(16)], [MID if x % 3 else DARK for x in range(16)]
    for k in range(16):
        bump, at = k % 4 in (1, 2), {'W': (0, 1, 2), 'E': (15, 14, 13)}.get(side, ())
        for x, c in zip(at, (DARK, MID, MID) if rises else (PALE, PALEST if bump else PALE, PALE if bump else MID)):
            g[k][x] = c
        if not under:
            g[15][k], g[14][k], g[13][k] = PALE, PALEST if bump else PALE, PALE if bump else MID
    return g


def topTrim(side):
    """The edge of the cliff's ground where the wall below it turns a corner."""
    g = [['0']*16 for _ in range(16)]
    for y in range(16):
        lit = LIGHT if y % 4 else MID
        if side == 'W':
            g[y][:2] = [lit, PALE]
        else:
            g[y][13:] = [PALE, lit, MID]
    return g


def sheerCliffs(engine):
    cut, out, seen = Cutter(engine), [], {}
    general = lambda m: list(struct.unpack_from('<4H', cut.half('primary/general').meta, 16*m))          # noqa: E731

    def lay(grid):
        """A metatile's four tiles, each drawn once and turned over where that is all that sets two apart; 0 where nothing is drawn."""
        entries = []
        for y0, x0 in ((0, 0), (0, 8), (8, 0), (8, 8)):
            rows = tuple(''.join(r[x0:x0 + 8]) for r in grid[y0:y0 + 8])
            across = tuple(r[::-1] for r in rows)
            ways = {rows: 0, across: 0x400, rows[::-1]: 0x800, across[::-1]: 0xC00}
            if set(rows) == {'0'*8}:
                entries.append(0)
                continue
            old = next((w for w in ways if w in seen), None)
            if old is None:
                seen[rows], old = drawn(cut, *CLIFF_PALETTE, list(rows)), rows
            entries.append(seen[old] | ways[old])
        return entries

    def add(name, base, trim=None, b='NORMAL', c=1, z=0):
        out.append((name, base + (lay(trim) if trim else [0]*4), 1, b, c, z))
    walls = [lay(plainWall(c)) for c in COURSES]
    for name, base in [('face', general(124)), *((f'wall{n}', w) for n, w in enumerate(walls)), *((f'foot{n}', w) for n, w in enumerate(walls))]:
        for side in ('', 'W', 'E'):
            foot, trim = name.startswith('foot'), wallTrim(name.startswith('foot'), side)
            if name != 'face' or side:          # the plain one is General's own
                add(name + side, base, trim)
            for wet in filter(None, [a + b for a in ('', 's' if foot else '') for b in dict.fromkeys(('', side.lower()))]):
                if f'{name}{side}_{wet}' not in {o[0] for o in out}:
                    add(f'{name}{side}_{wet}', base, afloat(trim, wet, (12, 13, 14, 15) if foot else ()))
    for name, base in (('face', general(124)), ('wall', walls[0]), ('foot', walls[0])):
        add(name + 'Holds', base, wallTrim(name == 'foot', None, 4 if name == 'face' else 1), 'ROCK_CLIMB', 1, 3)
    for part, under in (('back', True), ('drop', False)):
        for n, stones in enumerate(PEBBLES):
            add(f'{part}{n}', lay(walkway(under, pebbles=stones)), c=0, z=HIGH)
        for side in 'WE':
            for rises in (False, True):
                add(f'{part}{side}{"wall" if rises else ""}', lay(walkway(under, side, rises)), c=0, z=HIGH)
            add(f'{part}{side}_{side.lower()}', lay(afloat(walkway(under, side), side.lower())), c=0, z=HIGH)
    for side in 'WE':
        add(f'top{side}', general(113), topTrim(side), c=0, z=HIGH)
        add(f'top{side}_{side.lower()}', general(113), afloat(topTrim(side), side.lower()), c=0, z=HIGH)
    # Emerald's own cave mouth on the plain wall: its dark, a rim round that, the brow over it and the sill
    rows, sheet = [[None]*16 for _ in range(32)], cut.half('primary/general').sheet
    for k, m in enumerate(MOUTH):
        for q, e in enumerate(general(m)):
            t = e & 0x3FF
            for y in range(8):
                for x in range(8):
                    rows[16*k + 8*(q >> 1) + y][8*(q & 1) + x] = sheet[t//16*8 + y][t % 16*8 + x]
    inside = {(x, y) for x in range(16) for y in range(8, 32) if rows[y][x] == MOUTH_DARK}
    keep = ({(x + i, y + j) for x, y in inside for i in (-1, 0, 1) for j in (-1, 0, 1)} | {(x, y - k) for x, y in inside if (x, y - 1) not in inside for k in (1, 2, 3)}
            | {(x, y) for x in range(2, 15) for y in (30, 31)})
    for k, m in enumerate(MOUTH):
        e, _ = cut.entries('primary/general', 'secondary/rustboro', m, lambda q, x, y, c, k=k: (8*(q & 1) + x, 16*k + 8*(q >> 1) + y) in keep)
        out.append((('mouth', 'door')[k], walls[0] + e[:4], 1, 'NON_ANIMATED_DOOR' if k else 'NORMAL', 1 - k, 0))
    write('sheerCliffs', cut, out, {
        'status': "the wall, the holds and the walkway are ours (approved by the owner 2026-12-29); the cliff's top row, its ground and the cave mouth are Emerald's",
        'note': "Sheer cliffs that only Rock Climb gets up, on General's own cliff: worked out by tools/overworld/buildKantoSets.py, cut by engine/cutTileset.py, which explains sources, palettes and tiles. No pixel or colour of the "
                "games is stored here. Tiles below 512 are General's; 'drawn' is this project's drawing, colours by their number in the palette.",
        'needs': ['projectConfig'],          # Rock Climb works on the map
        'tileset': 'gTileset_SheerCliffs', 'secondary': 'sheercliffs', 'folder': 'data/tilesets/secondary/sheer_cliffs'})


# The Cycling Road's deck (overworld/solver/deck.js names its tiles): Mauville's own, on grass, with longer posts and one shadow for the whole deck.
DECK = ('primary/general', 'secondary/mauville')
BIKE_SHOP = ('MauvilleCity', 34, 2, 5, 4, 1, 3)          # O8a the bike shop of a small town, whole: map, x, y, w, h, door column and row
LIT, SHADED = {454: 2, 455: 3, 2: 2, 3: 3}, {456: 402, 457: 386, 402: 402, 386: 386}          # Mauville's sea in light and in shade, and the grass in its place
GRASS = {False: (2, 3, 3, 2), True: (402, 386, 386, 402)}
POST = {'T': 852, 'M': (709, 710, 709, 710), 'F': (709, 710, 725, 726)}          # under the girder, Emerald's top end; then the lattice, down to its foot
SHAFT, SHAFT_FOOT, POST_PALETTE = 723, 724, 3
RIVER = {False: 286 | 1 << 12, True: 270}          # General's river, in light and in shade
BANKS = {'f': {}, 'w': {0: 124, 2: 140}, 'e': {1: 127, 3: 143}, 'n': {0: 110, 1: 109}, 's': {0: 174, 1: 175}}          # what stands on it: the bank of its west, east or north side, by quarter, in General's palette 3;
#   s: the land below it, where the bank is all of the tile but its grass (LIP: the bank's colours)
LIP = range(10, 15)
TREETOP = 4          # General's column of trees (metatiles 198 and 199)


def cyclingRoad(engine):
    cut, out = Cutter(engine), []
    at = lambda t, p: 0 if not t else t | p << 12 if t < 512 and p < 6 else cut.tile(DECK[t >= 512], t % 512, p, DECK[p >= 6])          # noqa: E731
    seat = cut.half(DECK[1])
    crown = cut.over([(DECK[0], TREETOP, 2), (DECK[0], GRASS[False][0], 2)])
    mixes, damp = {}, []
    names = json.loads(subprocess.run(['node', os.path.join(ROOT, 'overworld', 'solver', 'deck.js'), '--names'], check=True, capture_output=True).stdout)
    for v in names:
        m, dark, _, woods, top, posts, water = re.fullmatch(r'(\d+)(s?)(u?)(t?)(r?)(?:-(\w+))?(?:~([fwens]))?', v['name']).groups()
        m, posts = int(m), re.findall(r'[A-Z]e?', posts or '')
        dark = bool(dark) or m == 28
        half = cut.half(DECK[m >= 512])
        raw = list(struct.unpack_from('<8H', half.meta, 16*(m % 512))) if m not in (1, 28) else [0]*8
        layers = half.layers[m % 512] if m not in (1, 28) else 0
        if 'T' in posts:          # as Emerald has it, on the grass
            raw, layers = list(struct.unpack_from('<8H', seat.meta, 16*(POST['T'] - 512))), seat.layers[POST['T'] - 512]
        entries = []
        for q, e in enumerate(raw):
            t, p, turned = e & 1023, e >> 12, e & 0xC00
            if q < 4 and (t in LIT or t in SHADED or not t):          # the ground shows here
                t, p, turned = GRASS[dark][q], 2, 0
            entries.append((t, p, turned))
        for post in posts:
            if post in 'MF':
                entries[4:] = [(t, POST_PALETTE, 0) for t in POST[post]]
            elif post[0] in 'LR':
                for q in ((4, 6) if post[0] == 'L' else (5, 7)):
                    if entries[q][0] in (0, SHAFT_FOOT):
                        entries[q] = (0, 0, 0) if post[1:] and q > 5 else (SHAFT_FOOT if post[1:] else SHAFT, POST_PALETTE, 0)
        wet = [q for q in range(4) if entries[q][0] in GRASS[dark]] if water else []          # the river shows here
        built = [at(t, p) for t, p, _ in entries]
        for q in wet:
            bank, over = BANKS[water].get(q), entries[4 + q][0]
            if water != 's':
                built[q], entries[q] = RIVER[dark or bool(bank)], (0, 0, 0)          # Emerald's banks stand on dark water
            if bank and not over:
                built[4 + q] = bank | 3 << 12 if water != 's' else cut.tile(DECK[0], bank, 3, DECK[0], lambda x, y, c: c in LIP)
            elif bank:          # the bank behind a rail or a girder: one tile of both, in a palette of both
                damp.append((len(out), q, entries[4 + q][2], (DECK[over >= 512], over % 512, entries[4 + q][1]), (DECK[0], bank, 3, *([tuple(LIP)] if water == 's' else []))))
        if water and m in (1, 28) and not posts:
            layers = 1          # as Emerald's own water: whoever surfs is drawn over it
        if top:            # whoever comes up still has the ground's height on the tile below, and this one would hide their head: it lies under everyone
            layers = 1
        if woods:          # above the rail, the tops of the trees behind it in place of bare grass
            built[:2] = [crown, crown]
        behaviour = 'NORMAL' if not water or water == 's' or v['coll'] else 'BRIDGE_OVER_OCEAN' if v['elev'] == 15 else 'POND_WATER'          # Route 110's floor over the sea, and water to surf on
        out.append((v['name'], [b and b | turned for b, (_, _, turned) in zip(built, entries)], layers, behaviour, v['coll'], v['elev']))
    seen = {}
    for _, _, _, *pictures in damp:
        for folder, t, p, *only in pictures:
            sheet = cut.half(folder).sheet
            seen.setdefault((folder, p), set()).update({v for y in range(8) for x in range(8) for v in [sheet[t//16*8 + y][t % 16*8 + x]] if v and (not only or v in only[0])})
    both = cut.mix(*[(f, p, sorted(ids)) for (f, p), ids in seen.items()])
    for i, q, turned, *pictures in damp:
        if tuple(pictures) not in mixes:
            mixes[tuple(pictures)] = cut.over(pictures, both)
        out[i][1][4 + q] = mixes[tuple(pictures)] | turned          # a rail turned about turns the bit of bank behind it too
    # Mauville's bike shop, for a town on the road or near it; each tile as Emerald's map has it
    town, x0, y0, w, h, dx, dy = BIKE_SHOP
    lay = next(v for v in json.load(open(os.path.join(engine, 'data', 'layouts', 'layouts.json')))['layouts'] if v.get('name') == f'{town}_Layout')
    blocks = open(os.path.join(engine, lay['blockdata_filepath']), 'rb').read()
    for k in range(w*h):
        v, = struct.unpack_from('<H', blocks, 2*((y0 + k//w)*lay['width'] + x0 + k % w))
        half, m = cut.half(DECK[1]), (v & 1023) - 512
        built = [e and at(e & 1023, e >> 12) | e & 0xC00 for e in struct.unpack_from('<8H', half.meta, 16*m)]
        out.append((f'shop{k}', built, half.layers[m], 'ANIMATED_DOOR' if k == dy*w + dx else 'NORMAL', v >> 10 & 3, v >> 12))
    write('cyclingRoad', cut, out, {
        'status': "every pixel is Emerald's, put together anew: the pictures were approved by the owner 2026-12-29, over a river 2026-12-30",
        'note': "The raised deck of the Cycling Road, on grass: worked out by tools/overworld/buildKantoSets.py from the tiles overworld/solver/deck.js names, cut by engine/cutTileset.py, which explains sources, palettes and tiles. No pixel or "
                "colour of the games is stored here. A name is the metatile of Route 110 a tile comes from (28: shaded grass), s where the deck's shadow falls, u where the player passes beneath, t where trees run on under it, r at the top of a ramp, the posts on it, and after a ~ the river beneath: open water (f), or its west or east bank.",
        'tileset': 'gTileset_CyclingRoad', 'secondary': 'cyclingroad', 'folder': 'data/tilesets/secondary/cycling_road'})


SETS = {'cyclingRoad': cyclingRoad, 'sheerCliffs': sheerCliffs, 'wasteHall': wasteHall, 'landfill': landfill, 'newMauville': mauville, 'mansionHalls': mansion, 'swamp': swamp, 'powerPlant': plant, 'sewer': sewer, 'tanobyChambers': tanoby, 'dottedHole': dotted, 'mirageRuins': mirage}


def main():
    engine, names = sys.argv[1], sys.argv[2:] or list(SETS)
    for name in names:
        SETS[name](engine)


if __name__ == '__main__':
    main()
