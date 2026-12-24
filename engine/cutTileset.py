"""A secondary tileset cut from tilesets the engine already carries (engine/<set>/metatiles.json with "newTileset": true).

Emerald builds leave the FireRed tilesets out, and those are laid out for FireRed's 640 primary tiles, so the ones a landmark
needs are cut into one tileset of Emerald's layout. metatiles.json holds no pixels or colours, only where each comes from:
  sources    folders under data/tilesets
  palettes   Emerald's secondary palettes 6 to 12, each colour as "source:palette:index"
  tiles      a palette and its parts, "source:tile:flip:paletteSource:palette:keep"; flip is 0, h, v or hv, keep a 64-bit mask in
             hex of the pixels taken (bit 0 top left, row by row); a pixel no part takes shows the layer below
             or 'drawn', this project's own: a row of colour numbers a line
Standard library only.
"""
import os
import struct
import zlib

FIRST_PALETTE = 6
PALETTES = 16


def readPng(path):
    """The palette indices of a 4-bit indexed PNG, row by row (what every tiles.png in the engine is)."""
    data, at, idat, head = open(path, 'rb').read(), 8, b'', None
    while at < len(data):
        size, kind = struct.unpack_from('>I4s', data, at)
        body = data[at + 8:at + 8 + size]
        if kind == b'IHDR':
            head = struct.unpack('>IIBBBBB', body)
        elif kind == b'IDAT':
            idat += body
        at += 12 + size
    w, h, depth, colour, _, _, interlace = head
    if (depth, colour, interlace) != (4, 3, 0):
        raise ValueError(f'{path}: not a 4-bit indexed PNG')
    raw, stride, last, rows = zlib.decompress(idat), (w + 1)//2, bytearray((w + 1)//2), []
    for y in range(h):
        kind, line = raw[y*(stride + 1)], bytearray(raw[y*(stride + 1) + 1:(y + 1)*(stride + 1)])
        for i in range(stride):
            left, up, corner = line[i - 1] if i else 0, last[i], last[i - 1] if i else 0
            p = left + up - corner
            paeth = min((abs(p - left), 0, left), (abs(p - up), 1, up), (abs(p - corner), 2, corner))[2]
            line[i] = (line[i] + (0, left, up, (left + up)//2, paeth)[kind]) & 255
        rows.append([v for b in line for v in (b >> 4, b & 15)][:w])
        last = line
    return rows


def writePng(path, rows, colours):
    chunk = lambda kind, body: struct.pack('>I', len(body)) + kind + body + struct.pack('>I', zlib.crc32(kind + body))   # noqa: E731
    raw = b''.join(b'\0' + bytes(r[i] << 4 | r[i + 1] for i in range(0, len(r), 2)) for r in rows)
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', len(rows[0]), len(rows), 4, 3, 0, 0, 0))
                + chunk(b'PLTE', bytes(v for c in colours for v in c)) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))


def readPalettes(folder):
    out = []
    for k in range(PALETTES):
        path = os.path.join(folder, 'palettes', f'{k:02d}.pal')
        lines = open(path, encoding='ascii').read().split('\n')[3:19] if os.path.exists(path) else []
        out.append([tuple(int(v) for v in s.split()[:3]) for s in lines])
    return out


def recoloured(engine, added):
    """The palettes of a tileset that copies another one's tiles ("from"): that one's, but for those listed, colour by colour."""
    sources = [readPalettes(os.path.join(engine, 'data', 'tilesets', s)) for s in added['sources']]
    out = readPalettes(os.path.join(engine, added['from']))
    for k, refs in added['palettes'].items():
        out[int(k)] = [sources[s][p][i] for s, p, i in (map(int, r.split(':')) for r in refs)]
    return out


def cut(engine, added):
    """(tiles, palettes): each tile 8 rows of 8 indices, each palette 16 colours, index 0 see-through."""
    folders = [os.path.join(engine, 'data', 'tilesets', s) for s in added['sources']]
    sheets, sourcePalettes = [readPng(os.path.join(f, 'tiles.png')) for f in folders], [readPalettes(f) for f in folders]
    shade = lambda c: tuple(v >> 3 for v in c)          # noqa: E731  (what the GBA shows)
    palettes = []
    for refs in added['palettes']:
        colours = [sourcePalettes[s][p][i] for s, p, i in (map(int, r.split(':')) for r in refs)]
        palettes.append([(0, 0, 0)] + colours + [(0, 0, 0)]*(15 - len(colours)))
    tiles = []
    for t in added['tiles']:
        index = {shade(c): i for i, c in reversed(list(enumerate(palettes[t['palette'] - FIRST_PALETTE]))) if i}
        if 'drawn' in t:
            tiles.append([[int(v, 16) for v in row] for row in t['drawn']])
            continue
        out = [[0]*8 for _ in range(8)]
        for part in t['parts']:
            s, tile, flip, ps, p, keep = part.split(':')
            sheet, colours, tile, keep = sheets[int(s)], sourcePalettes[int(ps)][int(p)], int(tile), int(keep, 16)
            across = len(sheet[0])//8
            for y in range(8):
                for x in range(8):
                    if keep >> (8*y + x) & 1:
                        v = sheet[tile//across*8 + (7 - y if 'v' in flip else y)][tile % across*8 + (7 - x if 'h' in flip else x)]
                        out[y][x] = index[shade(colours[v])]
        tiles.append(out)
    return tiles, palettes


def tables(added):
    """(metatiles.bin, metatile_attributes.bin)."""
    return (b''.join(struct.pack('<8H', *m['entries']) for m in added['metatiles']),
            b''.join(struct.pack('<H', m['attributes']) for m in added['metatiles']))


def write(engine, added):
    folder = os.path.join(engine, added['folder'])
    os.makedirs(os.path.join(folder, 'palettes'), exist_ok=True)
    tiles, palettes = cut(engine, added)
    tiles += [[[0]*8 for _ in range(8)]]*(-len(tiles) % 16)
    writePng(os.path.join(folder, 'tiles.png'), [[v for t in tiles[r:r + 16] for v in t[y]] for r in range(0, len(tiles), 16) for y in range(8)],
             palettes[0])
    for k in range(PALETTES):
        own = palettes[k - FIRST_PALETTE] if 0 <= k - FIRST_PALETTE < len(palettes) else [(0, 0, 0)]*16
        with open(os.path.join(folder, 'palettes', f'{k:02d}.pal'), 'w', encoding='ascii', newline='') as f:
            f.write('\r\n'.join(['JASC-PAL', '0100', '16', *(' '.join(map(str, c)) for c in own)]) + '\r\n')
    for name, data in zip(('metatiles.bin', 'metatile_attributes.bin'), tables(added)):
        with open(os.path.join(folder, name), 'wb') as f:
            f.write(data)
    return f'{len(added["tiles"])} tiles and {len(added["metatiles"])} metatiles cut into {added["tileset"]}'
