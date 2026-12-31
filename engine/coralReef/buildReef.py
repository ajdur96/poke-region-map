"""A coral reef's sea floor as an engine tileset, from Team Aqua's Asset Repo (engine/teamAqua.py; NOTICE credits the artists).

metatiles.json lists the metatiles by their number in the repo's "Underwater Reef Secondary". They are drawn for an engine with
three layers of 8x8 tiles a metatile; this one has two, and says for each metatile which two of the three they are. Every metatile
here leaves a layer empty, so none loses a pixel: one that uses all three is refused. The colours are made deeper and bluer
(underwater). Needs Pillow and git.
"""
import json
import os
import re
import struct
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import cutTileset  # noqa: E402
import teamAqua  # noqa: E402

FOLDER = 'Tilesets/The Great Tileset Exchange/Full Tilesets/Underwater Reef Secondary/'
NUM_PRIMARY = 512
# which layers hold something: (the two that are kept, METATILE_LAYER_TYPE)
KEPT = {(): ((0, 1), 1), (0,): ((0, 1), 1), (1,): ((0, 1), 1), (2,): ((0, 2), 2), (0, 1): ((0, 1), 1), (0, 2): ((0, 2), 2), (1, 2): ((1, 2), 0)}


class ReefError(Exception):
    pass


def readSpec():
    with open(os.path.join(HERE, 'metatiles.json'), encoding='utf-8') as f:
        return json.load(f)


def readTiles(path):
    """The 8x8 tiles of an indexed picture, each 8 rows of 8 colour numbers."""
    with Image.open(path) as im:
        if im.mode != 'P':
            raise ReefError(f'{path} is not an indexed picture')
        w, h, px = im.width, im.height, im.tobytes()
    return [[[px[(y + r)*w + x + c] % 16 for c in range(8)] for r in range(8)] for y in range(0, h, 8) for x in range(0, w, 8)]


def source(art=None):
    return os.path.join(art or teamAqua.fetch([FOLDER]), *FOLDER.rstrip('/').split('/'))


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
        raise ReefError(f'{name}: all three layers are in use')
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


def cut(engine, art=None):
    """(tiles, the palettes a secondary tileset owns, metatile entries, attributes)."""
    spec, folder = readSpec(), source(art)
    tiles, theirs, number = readTiles(os.path.join(folder, 'tiles.png')), threeLayers(folder), behaviours(engine)
    entries, attributes = b'', b''
    for m in spec['metatiles']:
        two, layerType = twoLayers(theirs[m['from']], tiles, m['name'])
        entries += struct.pack('<8H', *two)
        attributes += struct.pack('<H', number[m['behaviour']] | layerType << 12)
    palettes = [list(map(underwater, p)) or [(0, 0, 0)]*16 for p in cutTileset.readPalettes(folder)]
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


def frames(folder):
    """The seaweed's four pictures, in the numbers of its palette: the repo has them in another order of the same colours."""
    out, palette = [], cutTileset.readPalettes(folder)[6]
    for k in range(4):
        path = os.path.join(folder, 'anim', 'seaweed', f'{k}.png')
        with Image.open(path) as im:
            colours = im.getpalette()
        near = [0] + [min(range(1, 16), key=lambda i: sum(abs(a - b) for a, b in zip(palette[i], colours[3*c:3*c + 3]))) for c in range(1, len(colours)//3)]
        out.append([[[near[v] for v in row] for row in t] for t in readTiles(path)])
    return out


def write(engine, art=None):
    spec, folder = readSpec(), source(art)
    tiles, palettes, entries, attributes = cut(engine, art)
    to = os.path.join(engine, *spec['folder'].split('/'))
    os.makedirs(os.path.join(to, 'palettes'), exist_ok=True)
    os.makedirs(os.path.join(to, 'anim', 'seaweed'), exist_ok=True)
    picture(tiles).save(os.path.join(to, 'tiles.png'), bits=4)
    for k, colours in enumerate(palettes):
        with open(os.path.join(to, 'palettes', f'{k:02d}.pal'), 'w', encoding='ascii', newline='') as f:
            f.write('\r\n'.join(['JASC-PAL', '0100', '16', *(' '.join(map(str, c)) for c in colours)]) + '\r\n')
    for k, f in enumerate(frames(folder)):
        picture(f, 2).save(os.path.join(to, 'anim', 'seaweed', f'{k}.png'), bits=4)
    for name, data in (('metatiles.bin', entries), ('metatile_attributes.bin', attributes)):
        with open(os.path.join(to, name), 'wb') as f:
            f.write(data)
    return f'{len(spec["metatiles"])} metatiles from Team Aqua\'s Asset Repo'
