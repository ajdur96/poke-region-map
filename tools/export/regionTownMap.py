"""The Town Map as data (X8): the Forge's region map for the region block. Used by tools/export/regionBlock.py.

A region file (tools/export/regionEvents.py) names the Forge's Town Map export the way a package does, by its
folder, from the region file's own folder:
    "townMap": "townMap"        holds region_export.json and graphics/map.png, map.pal, map.bin

It changes what tools/apply_to_pokeemerald.py changes before a build, plus the Pokedex:
- the names and positions of the map sections the region reuses. The engine reads one array of them all, so the
  block gets the whole array: the compiled entries, with the export's in place of theirs
- the grid of map sections under the cursor
- the picture, for the region map and for the Pokedex's area page. That page uses the same tiles and grid one
  tile lower on screen, with its own tilemap format (32x32, two bytes a tile)

Graphics go in as LZ77 streams of literals only: the engine's decompressor reads them as they are, and at 18 KB
of a 4 MB block they aren't worth a compressor.

Standard library only.
"""
import json
import os
import struct
import zlib

import regionEvents

FORMAT = 'regionMapForge-pokeemerald/1'
GRID_W, GRID_H = 28, 15
SECTION_SIZE, INFO_SIZE = 8, 28  # struct RegionMapLocation, struct RegionMapInfo
NAME_LENGTH = 16                 # MAP_NAME_LENGTH
TILE_BYTES, MAX_TILES = 64, 256  # 8 bits a pixel; a region map tilemap has one byte a tile
COLOURS = 48                     # three palettes, loaded from BG palette 7 up
PALETTE_START = 112
MAP_SIDE, DEX_SIDE = 64, 32      # tiles
HOENN = 0                        # REGION_MAP_HOENN: the only one an Emerald build shows


class TownMapError(Exception):
    pass


def readIndexedPng(path):
    """(width, height, pixel indices) of the Forge's map.png: 8-bit indexed, every row filter 0."""
    with open(path, 'rb') as f:
        data = f.read()
    pos, idat, size = 8, b'', None
    while pos < len(data):
        n, kind = struct.unpack('>I4s', data[pos:pos + 8])
        body = data[pos + 8:pos + 8 + n]
        if kind == b'IHDR':
            w, h, bits, colour = struct.unpack('>IIBB', body[:10])
            size = (w, h) if (bits, colour) == (8, 3) else None
        elif kind == b'IDAT':
            idat += body
        pos += 12 + n
    if not size:
        raise TownMapError(f'{path}: not an 8-bit indexed PNG')
    (w, h), raw = size, zlib.decompress(idat)
    if any(raw[y * (w + 1)] for y in range(h)):
        raise TownMapError(f'{path}: uses PNG row filters; the Forge writes none')
    return w, h, b''.join(raw[y * (w + 1) + 1:(y + 1) * (w + 1)] for y in range(h))


def readPalette(path):
    """A JASC palette as the GBA's 15-bit colours."""
    with open(path, encoding='utf-8') as f:
        lines = f.read().split('\n')
    colours = [[int(v) for v in line.split()] for line in lines[3:] if line.strip()]
    if lines[0].strip() != 'JASC-PAL' or len(colours) != COLOURS:
        raise TownMapError(f'{path}: not a JASC palette of {COLOURS} colours')
    return b''.join(struct.pack('<H', r >> 3 | g >> 3 << 5 | b >> 3 << 10) for r, g, b in colours)


def tilesOf(width, height, pixels, count, where):
    """The first count 8x8 tiles, each 64 bytes, left to right and top to bottom."""
    columns = width // 8
    if width % 8 or height % 8 or not 0 < count <= min(MAX_TILES, columns * (height // 8)):
        raise TownMapError(f'{where}: {width}x{height} pixels do not hold {count} tiles (at most {MAX_TILES})')
    return b''.join(pixels[(t // columns * 8 + y) * width + t % columns * 8:][:8] for t in range(count) for y in range(8))


def lz77(data):
    """An LZ77 stream (GBA BIOS format) of literals only."""
    out = b''.join(b'\0' + data[i:i + 8] for i in range(0, len(data), 8))
    return struct.pack('<I', 0x10 | len(data) << 8) + out


def readExport(folder):
    """The export, checked: {sections, layout, tiles, palette, tilemap}."""
    path = os.path.join(folder, 'region_export.json')
    try:
        with open(path, encoding='utf-8') as f:
            export = json.load(f)
    except (OSError, ValueError) as err:
        raise TownMapError(f'{path}: {err}')
    if export.get('format') != FORMAT:
        raise TownMapError(f'{path}: format is {export.get("format")!r}, expected {FORMAT!r}')
    layout = export['layout']
    if len(layout) != GRID_H or any(len(row) != GRID_W for row in layout):
        raise TownMapError(f'{path}: the layout is not {GRID_W}x{GRID_H}')
    ids = [s['id'] for s in export['sections']]
    if len(set(ids)) != len(ids):
        raise TownMapError(f'{path}: a map section is listed twice')
    for s in export['sections']:
        if not (s['width'] > 0 and s['height'] > 0 and 0 <= s['x'] <= GRID_W - s['width'] and 0 <= s['y'] <= GRID_H - s['height']):
            raise TownMapError(f'{s["id"]}: {s["width"]}x{s["height"]} at {s["x"]},{s["y"]} is not on the {GRID_W}x{GRID_H} map')
    unnamed = {name for row in layout for name in row} - set(ids) - {'MAPSEC_NONE'}
    if unnamed:
        raise TownMapError(f'{path}: the layout has sections without a name: {", ".join(sorted(unnamed))}')

    graphics = os.path.join(folder, 'graphics')
    png, count = os.path.join(graphics, 'map.png'), export['graphics']['numTiles']
    tiles = tilesOf(*readIndexedPng(png), count, png)
    if any(0 < p < PALETTE_START or p >= PALETTE_START + COLOURS for p in tiles):
        raise TownMapError(f'{png}: colours outside {PALETTE_START} to {PALETTE_START + COLOURS - 1}')
    path = os.path.join(graphics, 'map.bin')
    with open(path, 'rb') as f:
        tilemap = f.read()
    if len(tilemap) != MAP_SIDE * MAP_SIDE or max(tilemap) >= count:
        raise TownMapError(f'{path}: not a {MAP_SIDE}x{MAP_SIDE} tilemap of {count} tiles')
    return {'sections': export['sections'], 'layout': layout, 'tiles': tiles, 'tilemap': tilemap,
            'palette': readPalette(os.path.join(graphics, 'map.pal'))}


def dexTilemap(tilemap):
    """The Pokedex area page's tilemap: the picture's top left corner."""
    return b''.join(struct.pack('<H', tilemap[y * MAP_SIDE + x]) for y in range(DEX_SIDE) for x in range(DEX_SIDE))


def build(folder, rom, info, charmap, constants, place):
    """Place the export with place(bytes, align) -> address; returns struct RegionBlockTownMap's address.

    rom: regionEvents.Rom. info: the block header's mapSections, regionMaps and their counts.
    constants: the manifest's.
    """
    export = readExport(folder)
    unknown = [s['id'] for s in export['sections'] if not 0 <= constants.get(s['id'], -1) < info['mapSectionsCount']]
    if unknown:
        raise TownMapError(f'the engine has no {", ".join(unknown)}')
    sections = bytearray(rom.read(info['mapSections'], SECTION_SIZE * info['mapSectionsCount']))
    for s in export['sections']:
        name = regionEvents.encodeLine(s['name'], charmap, s['id'])
        if not 0 < len(name) <= NAME_LENGTH:
            raise TownMapError(f'{s["id"]}: the name "{s["name"]}" takes {len(name)} of {NAME_LENGTH} characters')
        struct.pack_into('<BBBBI', sections, SECTION_SIZE * constants[s['id']], s['x'], s['y'], s['width'], s['height'],
                         place(name + regionEvents.TERMINATOR, 1))
    layout = bytes(constants[name] for row in export['layout'] for name in row)

    maps = bytearray(rom.read(info['regionMaps'], INFO_SIZE * info['regionMapsCount']))
    palette, tiles = place(export['palette'], 4), place(lz77(export['tiles']), 4)
    # struct RegionMapInfo: the Pokedex's tilemap, tiles and palette, then the region map's
    struct.pack_into('<IIIIIIH', maps, INFO_SIZE * HOENN, place(lz77(dexTilemap(export['tilemap'])), 4), tiles, palette,
                     place(lz77(export['tilemap']), 4), tiles, palette, len(export['palette']))
    return place(struct.pack('<III', place(sections, 4), place(maps, 4), place(layout, 1)), 4)
