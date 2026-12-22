#!/usr/bin/env python3
"""X8 Town Map check: a Forge Town Map written into a built ROM, looked at in game, with no recompiling.

Usage (after tools/export/buildRom.py has built tests/fixtures/region-block-package into ENGINE):
    python3 tests/emu/regionTownMapTest.py ENGINE PACKAGE [--out DIR] [--timeout 120] [--no-build]

PACKAGE is a package with a "townMap" (tests/fixtures/encounter-slice-package).

1. Test build: walkTest's quick start patches, then make. Skipped with --no-build.
2. Every map section name and position in the build is compared with region_map_sections.json as regionTownMap.py
   encodes it, byte for byte.
3. regionBlock.py writes a ROM with the Town Map. Nothing outside the block may change.
4. In headless mGBA (townMapDriver.c), on that ROM:
     region map    townMapTest.py's checks: the picture pixel by pixel, names under the cursor, and the map
                   opened from inside a borrowed Kanto section
     Pokedex       Mudkip's area page draws the same picture, pixel by pixel
     zoomed map    a visited town and a route whose map sections have a street map and a landmark in Hoenn
                   show their own name and nothing else
   and on the ROM as built: Hoenn's name, street map and landmark are still there.
Exit code 0 when everything holds.
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(REPO, 'tools', 'export'))
import engineManifest  # noqa: E402
import mapFormat as mf  # noqa: E402
import regionBlock  # noqa: E402
import regionEvents  # noqa: E402
import regionTownMap  # noqa: E402
import townMapTest as tm  # noqa: E402
import walkTest  # noqa: E402
from regionEventTest import FLAGS_OFFSET  # noqa: E402

DEX_ROW = 6                       # Mudkip, the one Pokemon a quick start has seen, is Hoenn number 7
DEX_DOWN = 8                      # the area page draws the map this many pixels lower
DEX_COVERED = [(0, 0, 240, 24),   # page tabs
               (96, 144, 240, 160)]  # "AREA UNKNOWN" and the time of day
PANEL = (136, 52, 232, 136)       # the zoomed map's panel, below the name
TOWN, ROUTE = 'MAPSEC_LITTLEROOT_TOWN', 'MAPSEC_ROUTE_109'  # street map once visited; "SLATEPORT BEACH"


def compareCompiledSections(engine, rom, info, constants, charmap):
    """Map sections of the build that differ from the JSON as regionTownMap.py encodes it, and how many agree."""
    path = os.path.join(engine, 'src', 'data', 'region_map', 'region_map_sections.json')
    wrong, right = [], 0
    for s in mf.readJson(path)['map_sections']:
        entry = rom.read(info['mapSections'] + regionTownMap.SECTION_SIZE * constants[s['id']], regionTownMap.SECTION_SIZE)
        name = regionEvents.encodeLine(s.get('name', ''), charmap, s['id']) + regionEvents.TERMINATOR
        place = [s.get('x', 0), s.get('y', 0), s.get('width', 1), s.get('height', 1)]
        if list(entry[:4]) == place and rom.read(int.from_bytes(entry[4:], 'little'), len(name)) == name:
            right += 1
        else:
            wrong.append(s['id'])
    return wrong + ([] if right + len(wrong) == info['mapSectionsCount'] else ['count']), right


def compareDex(shot, want, square):
    """(pixels compared, pixels that differ) of the area page, leaving out the player's icon."""
    x0, y0 = square[0] * 8 + 4, square[1] * 8 + 4 + DEX_DOWN
    compared, wrong = 0, []
    for (x, y), colour in want.items():
        y += DEX_DOWN
        if colour is None or y >= tm.SCREEN_H or any(a <= x < c and b <= y < d for a, b, c, d in DEX_COVERED) \
                or (abs(x - x0) <= tm.CURSOR_PAD and abs(y - y0) <= tm.CURSOR_PAD):
            continue
        compared += 1
        i = (y * tm.SCREEN_W + x) * 3
        if tuple(v >> 3 for v in shot[i:i + 3]) != colour:
            wrong.append((x, y))
    return compared, wrong


def panelColours(folder):
    shot, (x0, y0, x1, y1) = tm.readPpm(os.path.join(folder, 'zoom.ppm')), PANEL
    return len({shot[(y * tm.SCREEN_W + x) * 3:][:3] for y in range(y0, y1) for x in range(x0, x1)})


def firstSquare(layout, section):
    return next((x, y) for y, row in enumerate(layout) for x, name in enumerate(row) if name == section)


def hoennLayout(engine):
    with open(os.path.join(engine, 'src', 'data', 'region_map', 'region_map_layout.h'), encoding='utf-8') as f:
        return [re.findall(r'MAPSEC_\w+', line) for line in f if 'MAPSEC_' in line]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('engine')
    ap.add_argument('package')
    ap.add_argument('--timeout', type=int, default=120, help='seconds before a driver is stopped')
    ap.add_argument('--out', default=None)
    ap.add_argument('--jobs', type=int, default=os.cpu_count() or 2)
    ap.add_argument('--no-build', action='store_true')
    a = ap.parse_args()
    engine, package = os.path.abspath(a.engine), os.path.abspath(a.package)
    out = os.path.abspath(a.out or os.path.join(engine, 'region-town-map-test'))
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out)
    if not a.no_build:
        walkTest.patchEngine(engine)
        r = subprocess.run(['make', f'-j{a.jobs}'], cwd=engine, capture_output=True, text=True)
        if r.returncode:
            walkTest.fail('test build failed:\n' + '\n'.join((r.stdout + r.stderr).splitlines()[-30:]))
    base, romPath = os.path.join(engine, 'pokeemerald.gba'), os.path.join(out, 'townMap.gba')
    townMap = os.path.join(package, mf.readJson(os.path.join(package, 'forge_package.json'))['townMap'])
    export = mf.readJson(os.path.join(townMap, 'region_export.json'))
    manifest, charmap = engineManifest.make(engine), regionEvents.loadCharmap(engine)
    constants = manifest['constants']

    with open(base, 'rb') as f:
        before = f.read()
    blockAt, _ = regionBlock.findBlock(before)
    wrong, right = compareCompiledSections(engine, regionEvents.Rom(before), regionBlock.compiledTables(before, blockAt),
                                           constants, charmap)
    checks = [(f'{right} compiled map sections encoded byte for byte, {len(wrong)} wrong {wrong[:10] or ""}', right and not wrong)]

    regionPath = os.path.join(out, 'region.json')
    mf.writeJson(regionPath, {'format': regionEvents.FORMAT, 'townMap': os.path.relpath(townMap, out)})
    info = regionBlock.writeRom(base, romPath, [], engine, regionPath, manifest)
    with open(romPath, 'rb') as f:
        after = f.read()
    end = blockAt + info['capacity']
    checks.append((f'Town Map written, {info["used"]} block bytes, nothing changed outside the block',
                   before[:blockAt] == after[:blockAt] and before[end:] == after[end:]))

    driver = tm.compileDriver(out)
    vanilla = hoennLayout(engine)
    visited = constants['FLAG_VISITED_LITTLEROOT_TOWN']
    visit = f'+{FLAGS_OFFSET + visited // 8:x}={1 << visited % 8}'

    def cursor(layout, section):
        x, y = firstSquare(layout, section)
        return f'{x + tm.GRID_X},{y + tm.GRID_Y}'

    def drive(name, rom, menuDowns, *extra):
        return pool.submit(tm.drive, driver, engine, rom, os.path.join(out, name), a.timeout, menuDowns, *extra)
    with ThreadPoolExecutor(a.jobs) as pool:
        maps = pool.submit(tm.openMaps, driver, engine, romPath, townMap, os.path.join(out, 'map'), a.timeout)
        dex = drive('dex', romPath, 0, f'dex={DEX_ROW}')
        zooms = {(kind, section): drive(f'{kind}-{section}', rom, tm.MENU_DOWNS, visit, cursor(layout, section), 'zoom')
                 for kind, rom, layout in (('forge', romPath, export['layout']), ('hoenn', base, vanilla))
                 for section in (TOWN, ROUTE)}
        mapChecks, mapOk = maps.result()
        checks += mapChecks
        checks.append(('every square of the region map check was reached', mapOk))

        opened = mf.readJson(os.path.join(out, 'map', 'townMapDriver.json'))['states'][0]
        result = dex.result()
        compared, wrong = compareDex(tm.readPpm(os.path.join(out, 'dex', 'dex.ppm')),
                                     tm.exportedScreen(os.path.join(townMap, 'graphics')), (opened['x'], opened['y']))
        checks.append((f'Pokedex area page: {compared - len(wrong)} of {compared} uncovered map pixels match the export'
                       + (f'; first differences at {wrong[:5]}' if wrong else ''),
                       result['ok'] and compared >= tm.MIN_COMPARED * tm.SCREEN_W * tm.SCREEN_H and not wrong))

        forgeNames = {s['id']: s['name'] for s in export['sections']}
        hoennNames = {TOWN: 'LITTLEROOT TOWN', ROUTE: 'ROUTE 109'}
        for (kind, section), future in zooms.items():
            state, want = future.result(), (forgeNames if kind == 'forge' else hoennNames)[section]
            got = tm.decodeName(state['states'][-1]['name']) if state['ok'] else state['error']
            colours = panelColours(os.path.join(out, f'{kind}-{section}')) if state['ok'] else 0
            extra = 'nothing else' if colours == 1 else 'more below the name'
            checks.append((f'{"written ROM" if kind == "forge" else "ROM as built"}, zoomed in on {section}: {got!r} and {extra}',
                           got == want and (colours == 1 if kind == 'forge' else colours > 1)))
    os.remove(romPath)

    ok = all(passed for _, passed in checks)
    for name, passed in checks:
        print(f'{"PASS" if passed else "FAIL"}  {name}')
    with open(os.path.join(out, 'regionTownMapResult.json'), 'w') as f:
        json.dump({'ok': ok, 'checks': [{'name': n, 'ok': bool(p)} for n, p in checks]}, f, indent=1)
    print('region town map test', 'passed' if ok else 'FAILED', f'(screenshots in {out})')
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
