#!/usr/bin/env python3
"""Region block writer (X7, X8): maps, events and trainers into an already built ROM, with no recompiling.

Usage:
    python tools/export/regionBlock.py BASE_ROM OUT_ROM [MAP_JSON ...] [--region REGION_JSON --manifest MANIFEST_JSON]
                                         --engine ENGINE

BASE_ROM is a ROM built with the engine patch set "regionBlock" (engine/regionBlock). The engine keeps
reserved space in ROM (gRegionDataBlock, found here by its magic "PRMBLK01").

Each MAP_JSON is a package map (poke-region-map-map/1, tools/export/mapFormat.py):
- A map the engine has: its layout replaces the compiled layout with the same layout ID, for the map itself
  and wherever a connected map draws it. The rest of the map comes from the build and REGION_JSON.
- Any other map is new. It gets a layout ID and a map number the build doesn't use, both handed out in the
  order the files are given, so a save only fits a ROM written with the same maps in the same order. Its
  header, connections and events come from the file's "map" part.
REGION_JSON (poke-region-map-region/1, tools/export/regionEvents.py) changes the header, connections and
events of any map, compiled or new, gives trainers parties of their own, and names the Forge's wild encounter
tables (tools/export/regionEncounters.py) and Town Map (tools/export/regionTownMap.py), and moves Fly and heal
locations (tools/export/regionHealing.py). MANIFEST_JSON is
tools/export/engineManifest.py's for BASE_ROM, needed for new maps and with --region.
Tileset graphics still come from the build.

ENGINE is the checkout the ROM was built from: layout IDs come from data/layouts/layouts.json and
tileset indexes from src/data/tilesets/headers.h, the same lists the build compiled. Region files and new
maps also use charmap.txt and map_groups.json.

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
import encounters  # noqa: E402
import regionEncounters  # noqa: E402
import regionEvents  # noqa: E402
import regionHealing  # noqa: E402
import regionTownMap  # noqa: E402
from enginePatches import EnginePatchError, tilesetNames  # noqa: E402

MAGIC = b'PRMBLK01'
VERSION = 6  # REGION_BLOCK_VERSION in engine/regionBlock/files/src/region_block.c
HEADER_SIZE = 0x60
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
    engineVersion = struct.unpack_from('<H', rom, at + 0x30)[0]
    if engineVersion != VERSION:
        raise RegionBlockError(f'this ROM reads block format {engineVersion}; this writer makes format {VERSION}')
    return at, capacity


def compiledTables(rom, at):
    """What the build left in the block's header: where its own maps, trainers, tilesets, wild tables and Town Map are."""
    mapGroups, trainers, tilesets, trainersCount, tilesetsCount, _, _, wildHeaders = struct.unpack_from('<IIIHHHHI', rom, at + 0x20)
    mapSections, regionMaps, mapSectionsCount, regionMapsCount = struct.unpack_from('<IIHH', rom, at + 0x40)
    return {'mapGroups': mapGroups, 'trainers': trainers, 'tilesets': tilesets, 'trainersCount': trainersCount,
            'tilesetsCount': tilesetsCount, 'wildHeaders': wildHeaders, 'mapSections': mapSections,
            'regionMaps': regionMaps, 'mapSectionsCount': mapSectionsCount, 'regionMapsCount': regionMapsCount}


def layoutIds(engine):
    """Layout ID constant -> number, and the first number no layout has."""
    layouts = json.load(open(os.path.join(engine, 'data', 'layouts', 'layouts.json'), encoding='utf-8'))['layouts']
    return {l['id']: i + 1 for i, l in enumerate(layouts) if 'id' in l}, len(layouts) + 1  # mapjson numbers from 1


def buildBlock(maps, region, manifest, rom, at, capacity, engine, folder='.'):
    """Package maps and a region file (from folder) -> the block's bytes, as many as are used."""
    if not (maps or region):
        return bytes(rom[at:at + HEADER_SIZE])  # as built: the engine uses its compiled data
    info = compiledTables(rom, at)
    names = tilesetNames(engine)
    if len(names) != info['tilesetsCount']:
        raise RegionBlockError(f'the ROM has {info["tilesetsCount"]} tilesets, {engine} has {len(names)}: not the checkout it was built from')
    (ids, nextId), tilesets = layoutIds(engine), {n: i for i, n in enumerate(names)}
    mapNames = regionEvents.mapNumbers(engine)
    data = bytearray()

    def place(content, align):
        """Append to the block; returns the ROM address it will have in the game."""
        data.extend(bytes(-len(data) % align))
        address = ROM_BASE + at + HEADER_SIZE + len(data)
        data.extend(content)
        return address

    layouts, newMaps = {}, []
    for pkgMap in maps:
        mf.validatePackageMap(pkgMap)
        layout = pkgMap['layout']
        name = layout['id']
        isNew = pkgMap['map']['name'] not in mapNames
        if name not in ids:
            if not isNew:
                raise RegionBlockError(f'{name} is not a layout in this engine, but {pkgMap["map"]["name"]} is one of its maps')
            ids[name], nextId = nextId, nextId + 1
        if ids[name] in layouts:
            raise RegionBlockError(f'{name} is in the block twice')
        w, h = layout['width'], layout['height']
        if (w + 15) * (h + 14) > MAP_DATA_LIMIT:
            raise RegionBlockError(f'{name}: ({w}+15)x({h}+14) is over {MAP_DATA_LIMIT}')
        for key in ('primary_tileset', 'secondary_tileset'):
            if layout[key] not in tilesets:
                raise RegionBlockError(f'{name}: unknown {key} {layout[key]}')
        primary, secondary = (struct.unpack_from('<I', rom, info['tilesets'] - ROM_BASE + 4 * tilesets[layout[key]])[0]
                              for key in ('primary_tileset', 'secondary_tileset'))
        isFrlg = layout.get('layout_version') == 'frlg'
        bw, bh = mf.borderSize(layout)
        blocks = place(mf.encodeBlocks(pkgMap['blocks'], w, h), 4)
        border = place(mf.encodeBlocks(pkgMap['border'], bw, bh), 4)
        # struct MapLayout; only FRLG layouts give their border's size
        layouts[ids[name]] = place(struct.pack('<iiIIIIBBBx', w, h, border, blocks, primary, secondary, isFrlg,
                                               bw if isFrlg else 0, bh if isFrlg else 0), 4)
        if isNew:
            newMaps.append((pkgMap['map'], ids[name], layouts[ids[name]]))

    headers, trainers, healing, wildOffset, townMapOffset = [], [], [], 0, 0
    if region or newMaps:
        headers, trainers, constants = regionEvents.build(region, rom, info, engine, manifest, place, newMaps)
        if region and 'encounters' in region:
            wildAt, _ = regionEncounters.build(region['encounters'], folder, regionEvents.Rom(rom), info['wildHeaders'], engine,
                                               constants, [m['id'] for m, _, _ in newMaps], place)
            wildOffset = wildAt - ROM_BASE - at
        if region and 'townMap' in region:
            townMapOffset = regionTownMap.build(os.path.join(folder, region['townMap']), regionEvents.Rom(rom), info,
                                                regionEvents.loadCharmap(engine), constants, place) - ROM_BASE - at
        if region:
            healing = regionHealing.build(region.get('healLocations', []), constants, place)

    def table(entries):
        entries = sorted(entries)
        return place(b''.join(struct.pack('<HHI', i, 0, address) for i, address in entries), 4) - ROM_BASE - at
    tables = [table(layouts.items()), table(headers), table(trainers)]
    healingOffset = table(healing)
    header = MAGIC + struct.pack('<IHHHHIIIIIIHHHHIIIIIHHI16x', capacity, VERSION, len(layouts), len(headers), len(trainers), *tables,
                                 info['mapGroups'], info['trainers'], info['tilesets'], info['trainersCount'],
                                 info['tilesetsCount'], VERSION, len(healing), info['wildHeaders'], wildOffset, townMapOffset,
                                 info['mapSections'], info['regionMaps'], info['mapSectionsCount'], info['regionMapsCount'],
                                 healingOffset)
    if len(header) + len(data) > capacity:
        raise RegionBlockError(f'the region needs {len(header) + len(data)} bytes; the block holds {capacity}')
    return header + bytes(data)


def writeRom(baseRom, outRom, mapPaths, engine, regionPath=None, manifest=None):
    rom = bytearray(open(baseRom, 'rb').read())
    at, capacity = findBlock(rom)
    maps = [mf.readJson(p) for p in mapPaths]
    region = mf.readJson(regionPath) if regionPath else None
    before = bytes(rom)
    known = regionEvents.mapNumbers(engine)
    newMaps = [m['map']['name'] for m in maps if m.get('map', {}).get('name') not in known]
    if (region or newMaps) and (not manifest or manifest['romSha1'] != hashlib.sha1(before).hexdigest()):
        raise RegionBlockError('region files and new maps need the engine manifest of this very ROM (tools/export/engineManifest.py)')
    block = buildBlock(maps, region, manifest, before, at, capacity, engine,
                       os.path.dirname(os.path.abspath(regionPath)) if regionPath else '.')
    rom[at:at + len(block)] = block  # the rest of the reserved space is zero from the build
    open(outRom, 'wb').write(rom)
    changed = [i for i in range(at, at + len(block)) if rom[i] != before[i]]
    return {
        'blockOffset': at,
        'blockAddress': f'0x{ROM_BASE + at:08X}',
        'capacity': capacity,
        'used': len(block),
        'maps': [m['layout']['id'] for m in maps],
        'newMaps': newMaps,
        'eventMaps': len((region or {}).get('maps', [])),
        'trainers': len((region or {}).get('trainers', [])),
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
    ap.add_argument('--region', help='events and trainers (tools/export/regionEvents.py)')
    ap.add_argument('--manifest', help='engine_manifest.json of BASE_ROM, needed with --region and new maps')
    ap.add_argument('--engine', required=True)
    a = ap.parse_args()
    try:
        r = writeRom(a.baseRom, a.outRom, a.maps, os.path.abspath(a.engine), a.region,
                     mf.readJson(a.manifest) if a.manifest else None)
    except (RegionBlockError, EnginePatchError, encounters.EncounterError, regionEvents.RegionEventError,
            regionTownMap.TownMapError, mf.MapFormatError) as e:
        print(f'ERROR: {e}')
        sys.exit(1)
    print(f'region block at {r["blockAddress"]}: {r["used"]} of {r["capacity"]} bytes used by {", ".join(r["maps"]) or "no layouts"}, '
          f'{len(r["newMaps"])} new maps, changes to {r["eventMaps"]} maps, {r["trainers"]} trainers')
    print(f'{r["changedBytes"]} bytes changed' + (f' (0x{r["changedRange"][0]:X} to 0x{r["changedRange"][1]:X})' if r['changedRange'] else ''))
    print(f'wrote {a.outRom} (sha1 {r["sha1"][:7]})')


if __name__ == '__main__':
    main()
