#!/usr/bin/env python3
"""Forge Town Map in game (the last M1 box): is the region map the game draws the one the Forge exported?

Usage (after tools/export/buildRom.py has built a package with a "townMap" into ENGINE):
    python3 tests/emu/townMapTest.py ENGINE PACKAGE [--timeout 120] [--out DIR]

1. Test build: tools/export/quickStart.py's patches (New Game starts on Route 101 with the PokeNav), then
   an incremental make. The harness's next run resets ENGINE.
2. townMapDriver.c boots it in headless libmgba and opens the region map from the PokeNav. It then moves
   the map cursor to one town, one route, one landmark and one landmark with a borrowed Kanto name (PL-20)
   of the export. A screenshot is saved each time.
3. Checks:
   - the picture: every map pixel on screen that no panel, header or cursor covers equals the export's
     map.png + map.bin + map.pal (at the GBA's 5 bits per channel)
   - Route 101, where the player stands, shows the Forge's name for that map section
   - at each cursor square the game reads the map section and the name the Forge put there
4. A second run stands the player in the borrowed section (gMapHeader's section byte is changed in RAM) and
   opens the map again: it must still be the Forge's map, not FireRed's Kanto, with the landmark's name.
5. Writes the screenshots, also as PNG, and townMapResult.json to --out; exit code 0 when all pass.

Needs what walkTest.py needs.
"""
import argparse
import json
import os
import shutil
import struct
import subprocess
import sys
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import walkTest  # noqa: E402

MENU_DOWNS = 3                  # Start menu: Pokedex, Pokemon, Bag, PokeNav
GRID_X, GRID_Y = 1, 2           # the 28x15 grid starts at this tile of the picture (MAPCURSOR_X_MIN / Y_MIN)
SCREEN_W, SCREEN_H = 240, 160
# Screen areas other layers cover on the zoomed-out PokeNav map, as (x0, y0, x1, y1)
COVERED = [(128, 0, 240, 24),    # title, top right
           (128, 120, 240, 144),  # name window, bottom right
           (0, 144, 240, 160)]    # help bar
CURSOR_PAD = 12                 # the cursor and the player icon are drawn around their square's centre
PAL_START = 112                 # region_map.c loads map.pal at BG palette 7
MIN_COMPARED = 0.5              # of the screen
HEADER_SECTION = 0x14           # struct MapHeader's regionMapSectionId (include/global.fieldmap.h)


def readPpm(path):
    data = open(path, 'rb').read()
    head, size, depth, pixels = data.split(b'\n', 3)
    if head != b'P6' or size != b'%d %d' % (SCREEN_W, SCREEN_H) or depth != b'255':
        walkTest.fail(f'{path}: not a {SCREEN_W}x{SCREEN_H} PPM')
    return pixels


def writePng(path, w, h, rgb):
    chunk = lambda kind, body: struct.pack('>I', len(body)) + kind + body + struct.pack('>I', zlib.crc32(kind + body))  # noqa: E731
    rows = b''.join(b'\0' + rgb[y * w * 3:(y + 1) * w * 3] for y in range(h))
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0))
                + chunk(b'IDAT', zlib.compress(rows)) + chunk(b'IEND', b''))


def readIndexedPng(path):
    """(width, height, pixel indices) of the Forge's map.png: 8-bit indexed, every row filter 0."""
    data, pos, idat, size = open(path, 'rb').read(), 8, b'', None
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
        walkTest.fail(f'{path}: not an 8-bit indexed PNG')
    (w, h), raw = size, zlib.decompress(idat)
    if any(raw[y * (w + 1)] for y in range(h)):
        walkTest.fail(f'{path}: uses PNG row filters; the Forge writes none')
    return w, h, b''.join(raw[y * (w + 1) + 1:(y + 1) * (w + 1)] for y in range(h))


def exportedScreen(graphics):
    """The export's top left 240x160 as {(x, y): (r, g, b)} in 5-bit channels, from the three files the ROM is built from."""
    w, _, sheet = readIndexedPng(os.path.join(graphics, 'map.png'))
    tilemap = open(os.path.join(graphics, 'map.bin'), 'rb').read()
    pal = [tuple(int(v) >> 3 for v in line.split())
           for line in open(os.path.join(graphics, 'map.pal'), encoding='utf-8').read().splitlines()[3:]]
    out = {}
    for y in range(SCREEN_H):
        for x in range(SCREEN_W):
            tile = tilemap[(y // 8) * 64 + x // 8]
            index = sheet[(tile // (w // 8) * 8 + y % 8) * w + tile % (w // 8) * 8 + x % 8]
            out[x, y] = pal[index - PAL_START] if index >= PAL_START else None  # None: the backdrop shows
    return out


def comparePicture(shot, want, squares):
    """(pixels compared, pixels that differ), leaving out COVERED and a pad around the cursor squares."""
    def hidden(x, y):
        return any(x0 <= x < x1 and y0 <= y < y1 for x0, y0, x1, y1 in COVERED) or \
            any(abs(x - (cx * 8 + 4)) <= CURSOR_PAD and abs(y - (cy * 8 + 4)) <= CURSOR_PAD for cx, cy in squares)
    compared, wrong = 0, []
    for (x, y), colour in want.items():
        if colour is None or hidden(x, y):
            continue
        compared += 1
        i = (y * SCREEN_W + x) * 3
        if tuple(v >> 3 for v in shot[i:i + 3]) != colour:
            wrong.append((x, y))
    return compared, wrong


def decodeName(codes):
    """Game text -> str, for the characters the Forge's emName allows (engine charmap.txt)."""
    marks = {0x00: ' ', 0xAD: '.', 0xAE: '-', 0xB4: "'"}
    out = ''
    for c in codes:
        if c == 0xFF:
            break
        out += marks.get(c) or (chr(c - 0xBB + 65) if 0xBB <= c <= 0xD4 else chr(c - 0xA1 + 48) if 0xA1 <= c <= 0xAA else '?')
    return out.rstrip()


def sectionIds(engine):
    """Section ID -> number: the enum follows the JSON's order."""
    path = os.path.join(engine, 'src', 'data', 'region_map', 'region_map_sections.json')
    return {s['id']: i for i, s in enumerate(json.load(open(path, encoding='utf-8'))['map_sections'])}


def borrowedSections(ids):
    return {i for i, n in ids.items() if ids['MAPSEC_PALLET_TOWN'] <= n < ids['MAPSEC_SPECIAL_AREA']}


def cursorTargets(export, borrowed):
    """One square each for a town, a route, a landmark and a borrowed landmark: the first section of each the layout shows."""
    out = []
    for kind, sections in (('town', export['sections']), ('route', export['sections']), ('landmark', export['sections']),
                           ('landmark', [s for s in export['sections'] if s['id'] in borrowed])):
        for s in sections:
            if kind == 'route' and s['id'] == 'MAPSEC_ROUTE_101':
                continue  # already checked when the map opens
            cells = [(x, y) for y, row in enumerate(export['layout']) for x, sec in enumerate(row) if sec == s['id']]
            if s['kind'] == kind and cells:
                out.append((s, cells[0]))
                break
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('engine')
    ap.add_argument('package')
    ap.add_argument('--timeout', type=int, default=120, help='seconds before the driver is stopped')
    ap.add_argument('--out', default=None, help='folder for the screenshots and townMapResult.json')
    ap.add_argument('--jobs', type=int, default=os.cpu_count() or 2)
    a = ap.parse_args()
    engine, packageDir = os.path.abspath(a.engine), os.path.abspath(a.package)
    out = os.path.abspath(a.out or os.path.join(engine, 'town-map-test'))
    pkg = json.load(open(os.path.join(packageDir, 'forge_package.json'), encoding='utf-8'))
    if not pkg.get('townMap'):
        walkTest.fail(f'{packageDir} has no "townMap"')
    townMap = os.path.join(packageDir, pkg['townMap'])
    export = json.load(open(os.path.join(townMap, 'region_export.json'), encoding='utf-8'))

    walkTest.patchEngine(engine)
    r = subprocess.run(['make', f'-j{a.jobs}'], cwd=engine, capture_output=True, text=True)
    if r.returncode:
        walkTest.fail('test build failed:\n' + '\n'.join((r.stdout + r.stderr).splitlines()[-30:]))

    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out)
    driver = os.path.join(out, 'townMapDriver')
    flags = subprocess.run(['pkg-config', '--cflags', '--libs', 'libmgba'], capture_output=True, text=True)
    libs = flags.stdout.split() if flags.returncode == 0 else ['-lmgba']
    r = subprocess.run(['cc', '-O1', '-o', driver, os.path.join(HERE, 'townMapDriver.c'), *libs], capture_output=True, text=True)
    if r.returncode:
        walkTest.fail('townMapDriver.c did not compile:\n' + r.stderr[-3000:])

    ids = sectionIds(engine)
    borrowed = borrowedSections(ids)
    targets = cursorTargets(export, borrowed)
    graphics = os.path.join(townMap, 'graphics')

    def run(folder, *extra):
        """Drive the ROM once; screenshots and townMapDriver.json go to folder. Returns the driver's result."""
        os.makedirs(folder, exist_ok=True)
        cmd = [driver, os.path.join(engine, 'pokeemerald.gba'), folder, f'0x{walkTest.symbolAddress(engine, "gSaveBlock1Ptr"):08X}',
               *map(str, walkTest.mapId(engine, 'Route101')), *map(str, walkTest.START),
               f'0x{walkTest.symbolAddress(engine, "sRegionMap"):08X}', str(MENU_DOWNS), *extra]
        print('running:', ' '.join(cmd), flush=True)
        try:
            subprocess.run(cmd, timeout=a.timeout)
        except subprocess.TimeoutExpired:
            print(f'driver stopped after {a.timeout}s')
        for f in sorted(os.listdir(folder)):
            if f.endswith('.ppm'):
                writePng(os.path.join(folder, f[:-4] + '.png'), SCREEN_W, SCREEN_H, readPpm(os.path.join(folder, f)))
        try:
            return json.load(open(os.path.join(folder, 'townMapDriver.json')))
        except (OSError, ValueError):
            walkTest.fail('the driver never finished')

    def pictureCheck(folder, state, label):
        compared, wrong = comparePicture(readPpm(os.path.join(folder, state['shot'])), exportedScreen(graphics), [(state['x'], state['y'])])
        return (f'{label}: {compared - len(wrong)} of {compared} uncovered map pixels match the export'
                + (f'; first differences at {wrong[:5]}' if wrong else ''), compared >= MIN_COMPARED * SCREEN_W * SCREEN_H and not wrong)

    result = run(out, *(f'{x + GRID_X},{y + GRID_Y}' for _, (x, y) in targets))
    states, checks = result['states'], [('the region map opens and the cursor moves'
                                         + (f': {result["error"]}' if result['error'] else ''), result['ok'])]
    if states:
        checks.append(pictureCheck(out, states[0], 'picture'))
        route101 = next(s['name'] for s in export['sections'] if s['id'] == 'MAPSEC_ROUTE_101')
        got = decodeName(states[0]['name'])
        checks.append((f'player on Route 101: the map says {got!r}, the Forge named it {route101!r}', got == route101))
    for (section, (x, y)), state in zip(targets, states[1:]):
        got = decodeName(state['name'])
        checks.append((f'{section["kind"]} {section["id"]} at grid {x},{y}: the map says {got!r}, the Forge put {section["name"]!r} there',
                       got == section['name'] and (state['x'], state['y']) == (x + GRID_X, y + GRID_Y)))
    kanto = next(((s, sq) for s, sq in targets if s['id'] in borrowed), None)
    if kanto:
        section, (x, y) = kanto
        folder = os.path.join(out, 'insideBorrowed')
        inside = run(folder, f'@{walkTest.symbolAddress(engine, "gMapHeader") + HEADER_SECTION:x}={ids[section["id"]]}')
        if inside['states']:
            state = inside['states'][0]
            got = decodeName(state['name'])
            checks.append(pictureCheck(folder, state, f'player inside {section["id"]}, picture'))
            checks.append((f'player inside {section["id"]}: the map says {got!r} at grid {state["x"] - GRID_X},{state["y"] - GRID_Y}, '
                           f'the Forge put {section["name"]!r} at {x},{y}',
                           got == section['name'] and (state['x'], state['y']) == (x + GRID_X, y + GRID_Y)))
        else:
            checks.append((f'player inside {section["id"]}: {inside["error"]}', False))
    allOk = len(states) == len(targets) + 1 and all(ok for _, ok in checks)
    for name, ok in checks:
        print(f'{"PASS" if ok else "FAIL"}  {name}')
    json.dump({'ok': allOk, 'region': export['regionName'], 'checks': [{'name': n, 'ok': bool(ok)} for n, ok in checks]},
              open(os.path.join(out, 'townMapResult.json'), 'w'), indent=1)
    print('town map test', 'passed' if allOk else 'FAILED', f'(screenshots in {out})')
    sys.exit(0 if allOk else 1)


if __name__ == '__main__':
    main()
