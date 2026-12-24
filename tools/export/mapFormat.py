"""Read and write pokeemerald-expansion maps in the package map format (poke-region-map-map/1).

A package map is one JSON file that holds everything the engine keeps about one map in four places:
  data/maps/<Name>/map.json            header, connections, events          -> "map" (verbatim)
  data/layouts/layouts.json entry      size, tilesets, layout version       -> "layout" (minus file paths)
  data/layouts/<Dir>/map.bin           block data                           -> "blocks"
  data/layouts/<Dir>/border.bin        border blocks                        -> "border"

Block data is 16 bits per metatile, little-endian: metatile ID bits 0-9, collision bits 10-11,
elevation bits 12-15 (overworld > Engine facts). The package splits these into three grids so a
generator can write them separately and a reviewer can read them.

Standard library only, so it runs on a clean machine and in CI.
"""
import json
import os
import re
import struct

MAP_FORMAT = 'poke-region-map-map/1'
LAYOUT_FILE_KEYS = ('border_filepath', 'blockdata_filepath')

METATILE_MASK = 0x3FF
COLLISION_SHIFT, COLLISION_MASK = 10, 0x3
ELEVATION_SHIFT, ELEVATION_MASK = 12, 0xF


class MapFormatError(Exception):
    pass


# ---- block data ----

def decodeBlocks(raw, width, height):
    """Bytes of a map.bin or border.bin -> {"metatile", "collision", "elevation"} grids (rows of ints)."""
    if len(raw) != width * height * 2:
        raise MapFormatError(f'block data is {len(raw)} bytes; {width}x{height} needs {width * height * 2}')
    values = struct.unpack(f'<{width * height}H', raw)
    grids = {'metatile': [], 'collision': [], 'elevation': []}
    for y in range(height):
        row = values[y * width:(y + 1) * width]
        grids['metatile'].append([v & METATILE_MASK for v in row])
        grids['collision'].append([(v >> COLLISION_SHIFT) & COLLISION_MASK for v in row])
        grids['elevation'].append([(v >> ELEVATION_SHIFT) & ELEVATION_MASK for v in row])
    return grids


def encodeBlocks(grids, width, height):
    """Inverse of decodeBlocks. Refuses values that don't fit their bits rather than truncating them."""
    out = []
    for name, limit in (('metatile', METATILE_MASK), ('collision', COLLISION_MASK), ('elevation', ELEVATION_MASK)):
        grid = grids.get(name)
        if grid is None or len(grid) != height or any(len(r) != width for r in grid):
            raise MapFormatError(f'"{name}" grid is not {width}x{height}')
        bad = [(x, y, v) for y, r in enumerate(grid) for x, v in enumerate(r) if not (isinstance(v, int) and 0 <= v <= limit)]
        if bad:
            x, y, v = bad[0]
            raise MapFormatError(f'"{name}" value {v!r} at x={x}, y={y} is outside 0..{limit} ({len(bad)} bad cells)')
    for y in range(height):
        for x in range(width):
            out.append(grids['metatile'][y][x]
                       | (grids['collision'][y][x] << COLLISION_SHIFT)
                       | (grids['elevation'][y][x] << ELEVATION_SHIFT))
    return struct.pack(f'<{len(out)}H', *out)


def borderSize(layout):
    """Emerald layouts have a 2x2 border; layouts may say otherwise with border_width/border_height."""
    return layout.get('border_width', 2), layout.get('border_height', 2)


# ---- engine files ----

def readJson(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def writeJson(path, data):
    """The engine's own style: two-space indent, non-ASCII escaped, trailing newline (byte-identical on vanilla files)."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(json.dumps(data, indent=2) + '\n')


def loadLayouts(engineRoot):
    return readJson(os.path.join(engineRoot, 'data', 'layouts', 'layouts.json'))


def mapJsonPath(engineRoot, mapName):
    return os.path.join(engineRoot, 'data', 'maps', mapName, 'map.json')


def findLayout(layouts, layoutId):
    for entry in layouts['layouts']:
        if entry.get('id') == layoutId:
            return entry
    raise MapFormatError(f'{layoutId} is not in data/layouts/layouts.json')


def readEngineMap(engineRoot, mapName, layouts=None):
    """One engine map (by folder name, e.g. Route101) -> a package map dict."""
    layouts = layouts or loadLayouts(engineRoot)
    header = readJson(mapJsonPath(engineRoot, mapName))
    layoutEntry = findLayout(layouts, header['layout'])
    width, height = layoutEntry['width'], layoutEntry['height']
    bw, bh = borderSize(layoutEntry)
    with open(os.path.join(engineRoot, layoutEntry['blockdata_filepath']), 'rb') as f:
        blocks = decodeBlocks(f.read(), width, height)
    with open(os.path.join(engineRoot, layoutEntry['border_filepath']), 'rb') as f:
        border = decodeBlocks(f.read(), bw, bh)
    return {
        'format': MAP_FORMAT,
        'map': header,
        'layout': {k: v for k, v in layoutEntry.items() if k not in LAYOUT_FILE_KEYS},
        'blocks': blocks,
        'border': border,
    }


def layoutDirFor(layoutName):
    """Folder for a new layout's files, following the engine's habit: Route101_Layout -> Route101."""
    return layoutName[:-len('_Layout')] if layoutName.endswith('_Layout') else layoutName


def validatePackageMap(pkgMap):
    if pkgMap.get('format') != MAP_FORMAT:
        raise MapFormatError(f'format is {pkgMap.get("format")!r}, expected {MAP_FORMAT!r}')
    for key in ('map', 'layout', 'blocks', 'border'):
        if key not in pkgMap:
            raise MapFormatError(f'missing "{key}"')
    if pkgMap['map'].get('layout') != pkgMap['layout'].get('id'):
        raise MapFormatError(f'map.layout {pkgMap["map"].get("layout")!r} does not match layout.id {pkgMap["layout"].get("id")!r}')
    for key in ('id', 'name', 'width', 'height', 'primary_tileset', 'secondary_tileset'):
        if key not in pkgMap['layout']:
            raise MapFormatError(f'layout is missing "{key}"')


def writeEngineMap(engineRoot, pkgMap, layouts, mapGroups, newMapGroup=None):
    """Write one package map into an engine checkout.

    Proven for maps the engine already has (X2). A brand-new map also needs its scripts.inc and a
    place in the build; that is X4/X5 work and untested here.

    layouts and mapGroups are the parsed layouts.json and map_groups.json; they are changed in place
    and the caller writes them once at the end. A map already in map_groups.json is replaced where
    it is; a new map is appended to newMapGroup. Returns the list of files written.
    """
    validatePackageMap(pkgMap)
    header, layoutIn = pkgMap['map'], pkgMap['layout']
    mapName = header['name']
    width, height = layoutIn['width'], layoutIn['height']
    bw, bh = borderSize(layoutIn)
    blockBytes = encodeBlocks(pkgMap['blocks'], width, height)
    borderBytes = encodeBlocks(pkgMap['border'], bw, bh)

    # layout entry: keep the existing file paths when replacing, else make new ones
    existing = next((e for e in layouts['layouts'] if e.get('id') == layoutIn['id']), None)
    if existing is not None:
        paths = {k: existing[k] for k in LAYOUT_FILE_KEYS}
    else:
        d = 'data/layouts/' + layoutDirFor(layoutIn['name'])
        paths = {'border_filepath': d + '/border.bin', 'blockdata_filepath': d + '/map.bin'}

    if existing is not None:  # keep the engine's key order so layouts.json stays byte-identical on a round trip
        entry = {k: (paths[k] if k in LAYOUT_FILE_KEYS else layoutIn[k]) for k in existing if k in layoutIn or k in paths}
        entry.update((k, v) for k, v in layoutIn.items() if k not in entry)
        layouts['layouts'][layouts['layouts'].index(existing)] = entry
    else:
        entry = {}
        for k, v in layoutIn.items():  # engine order: ..., border_filepath, blockdata_filepath, layout_version
            if k == 'layout_version':
                entry.update((pk, paths[pk]) for pk in LAYOUT_FILE_KEYS)
            entry[k] = v
        entry.update((pk, paths[pk]) for pk in LAYOUT_FILE_KEYS if pk not in entry)
        layouts['layouts'].append(entry)

    # map group
    inGroup = any(mapName in maps for g, maps in mapGroups.items() if g in mapGroups.get('group_order', []))
    if not inGroup:
        if not newMapGroup:
            raise MapFormatError(f'{mapName} is a new map; the package must name its map group')
        if newMapGroup not in mapGroups:
            mapGroups['group_order'].append(newMapGroup)
            mapGroups[newMapGroup] = []
        mapGroups[newMapGroup].append(mapName)

    written = []
    for rel, data in ((paths['blockdata_filepath'], blockBytes), (paths['border_filepath'], borderBytes)):
        full = os.path.join(engineRoot, rel)
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, 'wb') as f:
            f.write(data)
        written.append(rel)
    writeJson(mapJsonPath(engineRoot, mapName), header)
    written.append(f'data/maps/{mapName}/map.json')
    return written


def hideRepeatPopup(engineRoot):
    """Show the map name banner only when the name changes (docs/decisions/overworld.md, X4 › Banner fix): sets
    OW_HIDE_REPEAT_MAP_POPUP TRUE. A map's own show_map_name can't do this: the engine reads it on warps only,
    and always shows the banner when the player walks across a connection. Returns True if the file changed."""
    path = os.path.join(engineRoot, 'include', 'config', 'overworld.h')
    with open(path, encoding='utf-8') as f:
        text = f.read()
    new, n = re.subn(r'(#define OW_HIDE_REPEAT_MAP_POPUP\s+)FALSE\b', r'\1TRUE ', text)
    if n == 0:
        if re.search(r'#define OW_HIDE_REPEAT_MAP_POPUP\s+TRUE\b', text):
            return False
        raise MapFormatError('include/config/overworld.h: OW_HIDE_REPEAT_MAP_POPUP not found')
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(new)
    return True


def wireNewMaps(engineRoot, headers, scripts=None):
    """Give brand-new maps what the build needs beyond map.json (X4): an empty data/maps/<Name>/scripts.inc
    (the header points at <Name>_MapScripts) and its .include line in data/event_scripts.s, after the last
    map's outside an .if block. scripts: {map name: the text after its <Name>_MapScripts label} for a map with scripts of its own. Maps that already have a scripts.inc are left alone. Returns the files written."""
    eventScripts = os.path.join(engineRoot, 'data', 'event_scripts.s')
    with open(eventScripts, encoding='utf-8') as f:
        text = f.read()
    marker = '\t.include "data/maps/'
    # after the last map include outside any .if block (the FRLG maps sit inside .if IS_FRLG, which Emerald skips)
    depth, pos, insertAt = 0, 0, -1
    for line in text.splitlines(keepends=True):
        word = line.strip().split(' ')[0]
        if word in ('.if', '.ifdef', '.ifndef'):
            depth += 1
        elif word == '.endif':
            depth -= 1
        pos += len(line)
        if depth == 0 and line.startswith(marker):
            insertAt = pos
    if insertAt < 0:
        raise MapFormatError('data/event_scripts.s has no map scripts.inc includes outside an .if block to follow')
    lines, written = [], []
    for h in headers:
        name = h['name']
        if 'shared_scripts_map' in h:
            continue
        rel = f'data/maps/{name}/scripts.inc'
        full = os.path.join(engineRoot, rel)
        if os.path.exists(full):
            continue
        with open(full, 'w', encoding='utf-8', newline='\n') as f:
            f.write(f'{name}_MapScripts::\n' + (scripts or {}).get(name, '\t.byte 0\n'))
        written.append(rel)
        inc = f'{marker}{name}/scripts.inc"\n'
        if inc not in text:
            lines.append(inc)
    if lines:
        text = text[:insertAt] + ''.join(lines) + text[insertAt:]
        with open(eventScripts, 'w', encoding='utf-8', newline='\n') as f:
            f.write(text)
        written.append('data/event_scripts.s')
    return written
