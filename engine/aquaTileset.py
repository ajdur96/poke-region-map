"""Tilesets from Team Aqua's Asset Repo as the engine's own (engine/teamAqua.py; NOTICE credits the artists).

engine/<set>/metatiles.json lists a set's metatiles by their number in the repo's tileset ("source"). They are drawn for an engine
with three layers of 8x8 tiles a metatile; this one has two, and says for each metatile which two of the three they are. Every
metatile listed leaves a layer empty, so none loses a pixel: one that uses all three is refused. "drawn" metatiles are this
project's own, 16 rows of colour numbers of one palette. A set that says "packed" keeps only the tiles it uses, and may put a metatile
together from layers of several ("stack": [number, layer], bottom first), lay the ones that use all three layers down on two, where the
lower two are one picture, and take a metatile of the engine's own in other colours ("engine": number of a General one, on "ground"). "anim" names four frames of moving tiles, "tint" a change of every
colour (TINTS). Needs Pillow and git.
"""
import json
import os
import re
import struct

from PIL import Image

import cutTileset
import teamAqua

HERE = os.path.dirname(os.path.abspath(__file__))
NUM_PRIMARY = 512
# which layers hold something: (the two that are kept, METATILE_LAYER_TYPE)
KEPT = {(): ((0, 1), 1), (0,): ((0, 1), 1), (1,): ((0, 1), 1), (2,): ((0, 2), 2), (0, 1): ((0, 1), 1), (0, 2): ((0, 2), 2), (1, 2): ((1, 2), 0)}


class AquaError(Exception):
    pass


def readSpec(name):
    with open(os.path.join(HERE, name, 'metatiles.json'), encoding='utf-8') as f:
        return json.load(f)


def readTiles(path):
    """The 8x8 tiles of an indexed picture, each 8 rows of 8 colour numbers."""
    with Image.open(path) as im:
        if im.mode != 'P':
            raise AquaError(f'{path} is not an indexed picture')
        w, h, px = im.width, im.height, im.tobytes()
    return [[[px[(y + r)*w + x + c] % 16 for c in range(8)] for r in range(8)] for y in range(0, h, 8) for x in range(0, w, 8)]


def source(spec, art=None):
    return os.path.join(art or teamAqua.fetch([spec['source']]), *spec['source'].rstrip('/').split('/'))


def threeLayers(folder):
    """The repo's own metatiles, twelve entries each: bottom, middle, top."""
    with open(os.path.join(folder, 'metatiles.bin'), 'rb') as f:
        data = f.read()
    return [struct.unpack_from('<12H', data, i) for i in range(0, len(data), 24)]


def twoLayers(entries, tiles, name):
    """(eight entries, layer type) that draw the same as twelve."""
    def empty(e):
        t = e & 0x3ff
        return t == 0 or (t >= NUM_PRIMARY and not any(map(any, tiles[t - NUM_PRIMARY])))
    layers = [entries[4*k:4*k + 4] for k in range(3)]
    used = tuple(k for k in range(3) if not all(map(empty, layers[k])))
    if used not in KEPT:
        raise AquaError(f'{name}: all three layers are in use')
    kept, layerType = KEPT[used]
    return [0 if empty(e) else e for k in kept for e in layers[k]], layerType


def behaviours(engine):
    """The numbers of the engine's metatile behaviours, in the order its enum lists them."""
    with open(os.path.join(engine, 'include', 'constants', 'metatile_behaviors.h'), encoding='utf-8') as f:
        body = re.search(r'enum[^{]*\{(.*?)\}', f.read(), re.S)[1]
    out, n = {}, 0
    for name, value in re.findall(r'^\s*(MB_\w+)\s*(?:=\s*(\w+))?\s*,', body, re.M):
        n = int(value, 0) if value else n
        out[name[3:]] = n
        n += 1
    return out


def underwater(c):
    """A colour of the repo's as deep water lets it through. The engine's underwater weather brightens all it lies over, which turns the art's
    dry colours nearly white; corals keep more of their red and purple than sand and rock do."""
    r, g, b = c
    if r > g + 45:
        return round(r*0.72 + 10), round(g*0.5), round(b*0.6 + 24)
    return round(r*0.36), round(g*0.56 + 8), round(b*0.62 + 42)


def dusk(c):
    """A colour of the engine's General pond as a dark forest has it; None for the grass round it, where the forest's own ground shows."""
    r, g, b = c
    if b > r + 60:
        return round(r*0.42), round(g*0.55), round(b*0.52 + 8)
    return None if g > r else (round(r*0.6), round(g*0.5), round(b*0.62))


TINTS = {'underwater': underwater}
OWN = range(6, 13)              # the palettes a secondary tileset has


class Packer:
    """8x8 pictures in true colours, as tiles and palettes: in the repo's own palette where one has the colours, else in the slots that no listed metatile uses."""

    def __init__(self, palettes, asTheyAre):
        self.palettes = [[tuple(c) for c in p] if len(p) == 16 else [(0, 0, 0)]*16 for p in palettes]
        used = {k: set() for k in OWN}
        for k, colours in asTheyAre:
            used[k] |= colours
        self.known = {k: {self.palettes[k][i]: i for i in sorted(used[k], reverse=True)} for k in OWN}
        self.free = {k: [i for i in range(1, 16) if i not in used[k]] for k in OWN}
        self.tiles, self.at = [], {}

    def palette(self, colours, first=None):
        fits = {k: len(colours - set(self.known[k])) for k in OWN if len(colours - set(self.known[k])) <= len(self.free[k])}
        if not fits:
            raise AquaError(f'no palette has room for {len(colours)} colours')
        k = first if fits.get(first) == 0 else min(fits, key=lambda k: (fits[k], k))
        for c in sorted(colours - set(self.known[k])):
            i = self.free[k].pop(0)
            self.palettes[k][i], self.known[k][c] = c, i
        return k

    def entry(self, picture, first=None):
        """The entry for 8 rows of 8 colours, None where it is see-through."""
        colours = {c for row in picture for c in row if c}
        if not colours:
            return 0
        k = self.palette(colours, first)
        tile = tuple(tuple(self.known[k][c] if c else 0 for c in row) for row in picture)
        for flip in range(4):
            seen = tuple(tuple(row[::-1]) if flip & 1 else row for row in (tile[::-1] if flip & 2 else tile))
            if seen in self.at:
                return NUM_PRIMARY + self.at[seen] | flip << 10 | k << 12
        self.at[tile] = len(self.tiles)
        self.tiles.append([list(row) for row in tile])
        return NUM_PRIMARY + len(self.tiles) - 1 | k << 12


def shown(e, tiles, palettes):
    """What an entry draws: 8 rows of 8 colours, None where it is see-through."""
    k, t = e >> 12, e & 0x3ff
    return [[palettes[k][v] if v else None for v in (row[::-1] if e & 0x400 else row)] for row in (tiles[t][::-1] if e & 0x800 else tiles[t])]


def packed(engine, spec, folder):
    """(tiles, palettes, [(eight entries, layer type)]) of a set that says "packed"."""
    theirs, palettes = threeLayers(folder), cutTileset.readPalettes(folder)
    primary = os.path.join(engine, 'data', 'tilesets', 'primary', 'general')
    general = readTiles(os.path.join(primary, 'tiles.png'))
    tiles = general + [[[0]*8]*8]*(NUM_PRIMARY - len(general)) + readTiles(os.path.join(folder, 'tiles.png'))
    everything = cutTileset.readPalettes(primary)[:OWN[0]] + palettes[OWN[0]:]
    blank = lambda e: not any(map(any, tiles[e & 0x3ff])) or e & 0x3ff == 0          # noqa: E731

    metatiles = []
    for m in spec['metatiles']:
        if 'engine' in m:
            metatiles.append(None)
            continue
        three = [list(theirs[n][4*layer:4*layer + 4]) for n, layer in m['stack']] if 'stack' in m else [list(theirs[m['from']][4*k:4*k + 4]) for k in range(3)]
        metatiles.append([[0 if blank(e) else e for e in layer] for layer in three] + [[0]*4]*(3 - len(three)))
    three = [m for m in metatiles if m and all(map(any, m))]
    keep = [(e >> 12, {v for row in tiles[e & 0x3ff] for v in row if v}) for m in metatiles if m for k, layer in enumerate(m) for e in layer if e & 0x3ff >= NUM_PRIMARY and not (m in three and k < 2)]
    pack = Packer(palettes, keep)
    draw = lambda e: shown(e, tiles, everything) if e else [[None]*8]*8          # noqa: E731
    put = lambda e: e if e & 0x3ff < NUM_PRIMARY else pack.entry(draw(e), e >> 12)          # noqa: E731
    over = lambda low, high: [[b or a for a, b in zip(p, q)] for p, q in zip(low, high)]          # noqa: E731
    out = []
    for m, own in zip(spec['metatiles'], metatiles):
        if own is None:
            with open(os.path.join(primary, 'metatiles.bin'), 'rb') as f:
                f.seek(16*m['engine'])
                entries = struct.unpack('<8H', f.read(16))
            ground = [draw(e) for e in theirs[m['ground']][:4]]
            pictures = [over(ground[q], [[c and dusk(c) for c in row] for row in over(*(draw(entries[4*k + q]) for k in (0, 1)))]) for q in range(4)]
            colours = {c for p in pictures for row in p for c in row}
            k = pack.palette(colours)
            out.append(([pack.entry(p, k) for p in pictures] + [0]*4, 1))
        elif own in three:
            out.append(([pack.entry(over(draw(a), draw(b)), a >> 12) for a, b in zip(*own[:2])] + [put(e) for e in own[2]], 2))
        else:
            kept, layerType = KEPT[tuple(k for k in range(3) if any(own[k]))]
            out.append(([put(e) for k in kept for e in own[k]], layerType))
    if len(pack.tiles) > 512:
        raise AquaError(f'{len(pack.tiles)} tiles, and a tileset has room for 512')
    return pack.tiles, pack.palettes, out


def ownTiles(drawn, tiles):
    """The four entries of a metatile of this project's own; its tiles go behind the repo's."""
    out = []
    for q in range(4):
        tile = [[int(c, 16) for c in row[8*(q % 2):8*(q % 2) + 8]] for row in drawn['rows'][8*(q//2):8*(q//2) + 8]]
        if tile not in tiles:
            tiles.append(tile)
        out.append(NUM_PRIMARY + tiles.index(tile) | drawn['palette'] << 12)
    return out


def cut(engine, name, art=None):
    """(tiles, the sixteen palettes, metatile entries, attributes)."""
    spec = readSpec(name)
    folder = source(spec, art)
    tiles, theirs, number = readTiles(os.path.join(folder, 'tiles.png')), threeLayers(folder), behaviours(engine)
    entries, attributes = b'', b''
    if spec.get('packed'):
        tiles, palettes, laid = packed(engine, spec, folder)
        for m, (two, layerType) in zip(spec['metatiles'], laid):
            entries += struct.pack('<8H', *two)
            attributes += struct.pack('<H', number[m['behaviour']] | layerType << 12)
        return tiles, palettes, entries, attributes
    for m in spec['metatiles']:
        two, layerType = (ownTiles(m['drawn'], tiles) + [0]*4, 1) if 'drawn' in m else twoLayers(theirs[m['from']], tiles, m['name'])
        entries += struct.pack('<8H', *two)
        attributes += struct.pack('<H', number[m['behaviour']] | layerType << 12)
    tint = TINTS[spec['tint']] if 'tint' in spec else tuple
    palettes = [list(map(tint, p)) or [(0, 0, 0)]*16 for p in cutTileset.readPalettes(folder)]
    return tiles, palettes, entries, attributes


def picture(tiles, across=16):
    w, h = 8*across, 8*-(-len(tiles)//across)
    px = bytearray(w*h)
    for t, rows in enumerate(tiles):
        for r, row in enumerate(rows):
            at = (t//across*8 + r)*w + t % across*8
            px[at:at + 8] = bytes(row)
    im = Image.frombytes('P', (w, h), bytes(px))
    im.putpalette([v for k in range(16) for v in (k*17,)*3])
    return im


def frames(folder, anim):
    """The four pictures of moving tiles, in the numbers of their palette: the repo may have them in another order of the same colours."""
    out, palette = [], cutTileset.readPalettes(folder)[anim['palette']]
    for k in range(4):
        path = os.path.join(folder, *anim['source'].split('/'), f'{k}.png')
        with Image.open(path) as im:
            colours = im.getpalette()
        near = [0] + [min(range(1, 16), key=lambda i: sum(abs(a - b) for a, b in zip(palette[i], colours[3*c:3*c + 3]))) for c in range(1, len(colours)//3)]
        out.append([[[near[v] for v in row] for row in t] for t in readTiles(path)])
    return out


def write(engine, name, art=None):
    spec = readSpec(name)
    folder, anim = source(spec, art), spec.get('anim')
    tiles, palettes, entries, attributes = cut(engine, name, art)
    to = os.path.join(engine, *spec['folder'].split('/'))
    os.makedirs(os.path.join(to, 'palettes'), exist_ok=True)
    picture(tiles).save(os.path.join(to, 'tiles.png'), bits=4)
    for k, colours in enumerate(palettes):
        with open(os.path.join(to, 'palettes', f'{k:02d}.pal'), 'w', encoding='ascii', newline='') as f:
            f.write('\r\n'.join(['JASC-PAL', '0100', '16', *(' '.join(map(str, c)) for c in colours)]) + '\r\n')
    moving = os.path.join(to, *anim['to'].split('/')) if anim else None
    if anim:
        os.makedirs(moving, exist_ok=True)
    for k, f in enumerate(frames(folder, anim) if anim else []):
        picture(f, 2).save(os.path.join(moving, f'{k}.png'), bits=4)
    for file, data in (('metatiles.bin', entries), ('metatile_attributes.bin', attributes)):
        with open(os.path.join(to, file), 'wb') as f:
            f.write(data)
    return f'{len(spec["metatiles"])} metatiles from Team Aqua\'s Asset Repo'
