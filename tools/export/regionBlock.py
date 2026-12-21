#!/usr/bin/env python3
"""Region block writer (X7 delivery spike): maps into an already built ROM, with no recompiling.

Usage:
    python tools/export/regionBlock.py BASE_ROM OUT_ROM MAP_JSON [MAP_JSON ...] --engine ENGINE

BASE_ROM is a ROM built with the engine patch set "regionBlock" (engine/regionBlock). The engine keeps
reserved space in ROM (gRegionDataBlock, found here by its magic "PRMBLK01"). Each MAP_JSON is a package
map (poke-region-map-map/1, tools/export/mapFormat.py); its layout replaces the compiled layout with the
same layout ID, for the map itself and wherever a connected map draws it. Headers, events, connections,
scripts and tileset graphics still come from the build.

ENGINE is the checkout the ROM was built from: layout IDs come from data/layouts/layouts.json and
tileset indexes from src/data/tilesets/headers.h, the same lists the build compiled.

Writes OUT_ROM and prints how many bytes changed and where. Standard library only.
"""
import argparse
import hashlib
import json
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(REPO, 'engine'))
import mapFormat as mf  # noqa: E402
from enginePatches import tilesetNames  # noqa: E402

MAGIC = b'PRMBLK01'
VERSION = 1  # REGION_BLOCK_VERSION in engine/regionBlock/files/src/region_block.c
HEADER_SIZE = 0x10
ENTRY_SIZE = 24
MAX_LAYOUTS = 16  # REGION_BLOCK_MAX_LAYOUTS
MAP_DATA_LIMIT = 10240  # (width + 15) * (height + 14), overworld > Engine facts
ROM_BASE = 0x08000000


class RegionBlockError(Exception):
    pass


def findBlock(rom):
    at = rom.find(MAGIC)
    if at < 0:
        raise RegionBlockError('no region block in this ROM (was it built with the "regionBlock" engine patch?)')
    if rom.find(MAGIC, at + 1) >= 0:
        raise RegionBlockError('the magic "PRMBLK01" appears more than once in the ROM')
    if at % 4:
        raise RegionBlockError(f'region block at 0x{at:X} is not 4-aligned')
    capacity = struct.unpack_from('<I', rom, at + 8)[0]
    if capacity < HEADER_SIZE or at + capacity > len(rom):
        raise RegionBlockError(f'region block at 0x{at:X} claims {capacity} bytes')
    return at, capacity


def layoutIds(engine):
    layouts = json.load(open(os.path.join(engine, 'data', 'layouts', 'layouts.json'), encoding='utf-8'))['layouts']
    return {l['id']: i + 1 for i, l in enumerate(layouts) if 'id' in l}  # mapjson numbers layouts from 1


def align4(n):
    return (n + 3) & ~3


def buildBlock(maps, capacity, engine):
    """Package maps -> the block's bytes (exactly capacity long)."""
    if len(maps) > MAX_LAYOUTS:
        raise RegionBlockError(f'{len(maps)} maps; the spike engine holds at most {MAX_LAYOUTS}')
    ids, tilesets = layoutIds(engine), {n: i for i, n in enumerate(tilesetNames(engine))}
    entries, data = [], bytearray()
    dataStart = align4(HEADER_SIZE + ENTRY_SIZE * len(maps))
    seen = set()
    for pkgMap in maps:
        mf.validatePackageMap(pkgMap)
        layout = pkgMap['layout']
        name = layout['id']
        if name not in ids:
            raise RegionBlockError(f'{name} is not a layout in this engine (the spike replaces existing layouts only)')
        if name in seen:
            raise RegionBlockError(f'{name} is in the block twice')
        seen.add(name)
        w, h = layout['width'], layout['height']
        if (w + 15) * (h + 14) > MAP_DATA_LIMIT:
            raise RegionBlockError(f'{name}: ({w}+15)x({h}+14) is over {MAP_DATA_LIMIT}')
        for key in ('primary_tileset', 'secondary_tileset'):
            if layout[key] not in tilesets:
                raise RegionBlockError(f'{name}: unknown {key} {layout[key]}')
        isFrlg = layout.get('layout_version') == 'frlg'
        bw, bh = mf.borderSize(layout)
        blocks = mf.encodeBlocks(pkgMap['blocks'], w, h)
        border = mf.encodeBlocks(pkgMap['border'], bw, bh)
        blockOffset = dataStart + len(data)
        data += blocks
        data += bytes(align4(len(data)) - len(data))
        borderOffset = dataStart + len(data)
        data += border
        data += bytes(align4(len(data)) - len(data))
        entries.append(struct.pack('<HHHBBHHIIB3x', ids[name], w, h, bw if isFrlg else 0, bh if isFrlg else 0,
                                   tilesets[layout['primary_tileset']], tilesets[layout['secondary_tileset']],
                                   blockOffset, borderOffset, 1 if isFrlg else 0))
    out = bytearray(MAGIC + struct.pack('<IHH', capacity, VERSION if maps else 0, len(maps)))
    out += b''.join(entries)
    out += bytes(dataStart - len(out))
    out += data
    if len(out) > capacity:
        raise RegionBlockError(f'the maps need {len(out)} bytes; the block holds {capacity}')
    return bytes(out + bytes(capacity - len(out))), len(out)


def writeRom(baseRom, outRom, mapPaths, engine):
    rom = bytearray(open(baseRom, 'rb').read())
    at, capacity = findBlock(rom)
    maps = [mf.readJson(p) for p in mapPaths]
    block, used = buildBlock(maps, capacity, engine)
    before = bytes(rom)
    rom[at:at + capacity] = block
    open(outRom, 'wb').write(rom)
    changed = [i for i in range(at, at + capacity) if rom[i] != before[i]]
    return {
        'blockOffset': at,
        'blockAddress': f'0x{ROM_BASE + at:08X}',
        'capacity': capacity,
        'used': used,
        'maps': [m['layout']['id'] for m in maps],
        'changedBytes': len(changed),
        'changedRange': [changed[0], changed[-1]] if changed else None,
        'romSize': len(rom),
        'sha1': hashlib.sha1(rom).hexdigest(),
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('baseRom')
    ap.add_argument('outRom')
    ap.add_argument('maps', nargs='*')
    ap.add_argument('--engine', required=True)
    a = ap.parse_args()
    try:
        r = writeRom(a.baseRom, a.outRom, a.maps, os.path.abspath(a.engine))
    except (RegionBlockError, mf.MapFormatError) as e:
        print(f'ERROR: {e}')
        sys.exit(1)
    print(f'region block at {r["blockAddress"]}: {r["used"]} of {r["capacity"]} bytes used by {", ".join(r["maps"]) or "no maps"}')
    print(f'{r["changedBytes"]} bytes changed' + (f' (0x{r["changedRange"][0]:X} to 0x{r["changedRange"][1]:X})' if r['changedRange'] else ''))
    print(f'wrote {a.outRom} (sha1 {r["sha1"][:7]})')


if __name__ == '__main__':
    main()
