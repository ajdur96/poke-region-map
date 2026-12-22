#!/usr/bin/env python3
"""X8 new maps check: maps and layouts the build never had, written into a built ROM and walked, with no recompiling.

Usage (after tools/export/buildRom.py has built tests/fixtures/region-block-package into ENGINE):
    python3 tests/emu/regionNewMapTest.py ENGINE PACKAGE REGION_JSON [--out DIR] [--timeout 300] [--no-build]

PACKAGE is a region of new maps (tests/fixtures/grass3x3-package), REGION_JSON newMaps.json in
tests/fixtures/region-events: it joins Route 101's north edge to the region and puts a person in it.

1. Test build: walkTest's quick start patches, then make. Skipped with --no-build.
2. tools/export/regionBlock.py writes the nine maps into that ROM. The region's edge is all trees, so the
   test first opens a gap where REGION_JSON joins it to Route 101.
3. Two playthroughs in headless mGBA, from Route 101:
     tour  (regionWalkDriver.c) into the region, through every square and back to Route 101, each step checked
           against the package's own block data. No name banner may open: all these maps are "ROUTE 101".
     talk  (scriptDriver.c) into the region, and the new person speaks
Exit code 0 when both hold and the ROM changed only inside the block.
"""
import argparse
import json
import os
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(REPO, 'tools', 'export'))
import engineManifest  # noqa: E402
import mapFormat as mf  # noqa: E402
import regionBlock  # noqa: E402
import regionEvents  # noqa: E402
import regionWalkTest  # noqa: E402
import walkTest  # noqa: E402
from regionEventTest import FLAGS_OFFSET, STRING_VAR_4, read, steps  # noqa: E402

KEYS = {'U': 'UP', 'D': 'DOWN', 'L': 'LEFT', 'R': 'RIGHT'}
OPEN_GROUND = (0x001, 0, 3)  # metatile, collision, elevation the squares use for plain ground
TO_NORTH_EDGE = [('R', 9, 3), ('R', 10, 3), ('R', 11, 3), ('U', 11, 2), ('U', 11, 1), ('U', 11, 0)]


def compileDriver(name, out):
    driver = os.path.join(out, name)
    flags = subprocess.run(['pkg-config', '--cflags', '--libs', 'libmgba'], capture_output=True, text=True)
    libs = flags.stdout.split() if flags.returncode == 0 else ['-lmgba']
    r = subprocess.run(['cc', '-O1', '-o', driver, os.path.join(HERE, name + '.c'), *libs], capture_output=True, text=True)
    if r.returncode:
        walkTest.fail(f'{name}.c did not compile:\n' + r.stderr[-3000:])
    return driver


def openRegion(package, regionPath, out):
    """The package with a gap in its edge trees where the region file leads Route 101 north, written as map files in out.

    Returns the package, its maps by constant, the map entered, the entry cell there, and the files."""
    pkg, maps = regionWalkTest.loadRegion(package)
    route = next(m for m in mf.readJson(regionPath)['maps'] if m['map'] == 'Route101')
    north = next(c for c in route['connections'] if c['direction'] == 'up')
    blocks, height = maps[north['map']]['blocks'], maps[north['map']]['layout']['height']
    entry = TO_NORTH_EDGE[-1][1] - north['offset'], height - 1
    columns = range(entry[0] - 1, entry[0] + 3)
    top = height - 1  # the highest row of trees over the gap: open it, everything below, and the tree tops above it
    while top > 0 and any(blocks['collision'][top - 1][x] for x in columns):
        top -= 1
    for x in columns:
        for grid, value in zip(('metatile', 'collision', 'elevation'), OPEN_GROUND):
            for y in range(top - 1, height):
                blocks[grid][y][x] = value
    paths = []
    for m in maps.values():
        paths.append(os.path.join(out, m['map']['name'] + '.json'))
        mf.writeJson(paths[-1], m)
    return pkg, maps, north['map'], entry, paths


def tourOf(pkg, maps, entry, entryMap, blocked):
    """Moves from the entry cell through every square and back to the entry: [(key, (map id, x, y))]."""
    for x, y in blocked:
        maps[entryMap]['blocks']['collision'][y][x] = 1  # for the planner only; the ROM is written already
    kb = mf.readJson(os.path.join(REPO, 'overworld', 'metatileKb.json'))
    moves = regionWalkTest.plan(dict(pkg, quickStart={'map': entryMap, 'x': entry[0], 'y': entry[1]}), maps, kb)
    grid, owner = regionWalkTest.world(pkg, maps, kb)[:2]
    cells = {o: c for c, o in owner.items()}
    at = cells[moves[-1][1]]
    back, _, _ = regionWalkTest.bfs(grid, at, grid[at][1], {cells[entryMap, *entry]})
    if back is None:
        walkTest.fail('no walk back to the entry')
    for key in back:
        at = (at[0] + regionWalkTest.STEP[key][0], at[1] + regionWalkTest.STEP[key][1])
        moves.append((key, owner[at]))
    return moves


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('engine')
    ap.add_argument('package')
    ap.add_argument('region')
    ap.add_argument('--timeout', type=int, default=300)
    ap.add_argument('--out', default=None)
    ap.add_argument('--jobs', type=int, default=os.cpu_count() or 2)
    ap.add_argument('--no-build', action='store_true')
    a = ap.parse_args()
    engine = os.path.abspath(a.engine)
    out = os.path.abspath(a.out or os.path.join(engine, 'region-new-map-test'))
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out)
    if not a.no_build:
        walkTest.patchEngine(engine)
        r = subprocess.run(['make', f'-j{a.jobs}'], cwd=engine, capture_output=True, text=True)
        if r.returncode:
            walkTest.fail('test build failed:\n' + '\n'.join((r.stdout + r.stderr).splitlines()[-30:]))
    base, rom = os.path.join(engine, 'pokeemerald.gba'), os.path.join(out, 'newMaps.gba')

    pkg, maps, entryMap, entry, paths = openRegion(a.package, a.region, out)
    entered = next(m for m in mf.readJson(a.region)['maps'] if m['map'] == maps[entryMap]['map']['name'])
    info = regionBlock.writeRom(base, rom, paths, engine, a.region, engineManifest.make(engine))
    before, after = open(base, 'rb').read(), open(rom, 'rb').read()
    end = info['blockOffset'] + info['capacity']
    inside = len(before) == len(after) and before[:info['blockOffset']] == after[:info['blockOffset']] and before[end:] == after[end:]
    print(f'{len(info["newMaps"])} new maps, {info["used"]} of {info["capacity"]} block bytes, '
          f'{"nothing changed outside the block" if inside else "CHANGES OUTSIDE THE BLOCK"}')

    # the numbers regionBlock.py hands out, in the order the files are given
    numbers = dict(zip(maps, regionEvents.newMapNumbers(engine, len(maps))))
    routeId = numbers['MAP_ROUTE101'] = walkTest.mapId(engine, 'Route101')
    person = entered['object_events'][0]
    tour = ([(k, ('MAP_ROUTE101', x, y)) for k, x, y in TO_NORTH_EDGE] + [('U', (entryMap, *entry))]
            + tourOf(pkg, maps, entry, entryMap, [(person['x'], person['y'])])
            + [('D', ('MAP_ROUTE101', *TO_NORTH_EDGE[-1][1:]))])
    places = ['MAP_ROUTE101'] + [place[0] for _, place in tour]
    crossings = sum(p != q for p, q in zip(places, places[1:]))
    charmap = regionEvents.loadCharmap(engine)
    saveBlock, var4 = (f'0x{walkTest.symbolAddress(engine, s):08X}' for s in ('gSaveBlock1Ptr', STRING_VAR_4))
    talk = (steps(*[(KEYS[k], x, y) for k, x, y in TO_NORTH_EDGE])
            + [f'go|into the new map|UP|{entry[0]}|{entry[1]}|{numbers[entryMap][0]}|{numbers[entryMap][1]}|200']
            + steps(*[('UP', entry[0], y) for y in range(entry[1] - 1, person['y'] - 1, -1)], ('LEFT', entry[0], person['y']))
            + read('new person talks', var4, regionEvents.encodeText(person['script']['talk'], charmap, 'talk')))

    tourOut, talkOut = os.path.join(out, 'tour'), os.path.join(out, 'talk')
    os.makedirs(tourOut)
    os.makedirs(talkOut)
    with open(os.path.join(tourOut, 'steps.txt'), 'w') as f:
        for i, (key, (mapId, x, y)) in enumerate(tour):
            f.write(f'{i + 1:04d}_{mapId} {key} {numbers[mapId][0]} {numbers[mapId][1]} {x} {y}\n')
    with open(os.path.join(talkOut, 'actions.txt'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(talk) + '\n')
    start = [*map(str, routeId), *map(str, walkTest.START)]
    running = [
        subprocess.Popen([compileDriver('regionWalkDriver', out), rom, tourOut, saveBlock, *start, os.path.join(tourOut, 'steps.txt'),
                          *(f'0x{walkTest.symbolAddress(engine, s):08X}' for s in ('gTasks', 'Task_MapNamePopUpWindow'))]),
        subprocess.Popen([compileDriver('scriptDriver', out), rom, talkOut, saveBlock, str(FLAGS_OFFSET), *start,
                          os.path.join(talkOut, 'actions.txt')])]
    for process in running:
        try:
            process.wait(timeout=a.timeout)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()
            print(f'a driver was stopped after {a.timeout}s')
    os.remove(rom)

    def result(path):
        return json.load(open(path)) if os.path.exists(path) else {}
    walked, talked = result(os.path.join(tourOut, 'walkResult.json')), result(os.path.join(talkOut, 'scriptResult.json'))
    done, actions = walked.get('steps', []), talked.get('actions', [])
    for s in done:
        if not s['ok']:
            print(f'FAIL  {s["name"]}: expected {s["expected"]}, got {s["got"]}')
    if walked.get('error'):
        print('ERROR:', walked['error'])
    for act in actions:
        print(f'{"PASS" if act["ok"] else "FAIL"}  {act["name"]:<32} at {act["at"]}, {act["frames"]} frames')
    tourOk = bool(walked.get('ok')) and len(done) == len(tour) and walked.get('seamsCrossed') == crossings
    talkOk = bool(talked.get('ok')) and len(actions) == len(talk)
    print(f'tour: {sum(s["ok"] for s in done)} of {len(tour)} steps, {walked.get("seamsCrossed", 0)} of {crossings} crossings, '
          f'{len(set(places))} maps: {"passed" if tourOk else "FAILED"}')
    print(f'talk: {"passed" if talkOk else "FAILED"}')
    ok = inside and tourOk and talkOk
    print('region new map test', 'passed' if ok else 'FAILED')
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
