#!/usr/bin/env python3
"""Hollow logs check (engine/restorationTasks): the task that restores the temperate forest, played from start to end on a solved map.

Usage (after tools/export/buildRom.py --quick-start has built tests/fixtures/hollow-logs-package into ENGINE):
    python3 tests/emu/hollowLogsTest.py ENGINE [--out DIR] [--timeout 200] [--package DIR --encounters wild_encounters.json]

1. Test build: depavingTest.py's, with a Scyther to catch on the map with the logs. A Machop that was not caught there is in the party too.
2. tools/export/regionWild.py and regionBlock.py give the package's maps their wild Pokemon.
3. One playthrough in headless mGBA (scriptDriver.c): the logs are closed and nobody lives in them; Scyther is picked and carves one after the
   other, and each time somebody moves in; saved, switched off and on after the second, two are hollow and two are closed; only the last one
   restores the forest's portion, and no other; the newcomers can be talked to.
Exit code 0 when every step held.
"""
import argparse
import collections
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
import regionWild  # noqa: E402
import walkTest  # noqa: E402
from depavingTest import ASK_VAR, OBJ_EVENT_MON, testBuild  # noqa: E402
from regionNewMapTest import compileDriver  # noqa: E402

PACKAGE = os.path.join(REPO, 'tests', 'fixtures', 'hollow-logs-package')
WAYS = {'UP': (0, -1), 'DOWN': (0, 1), 'LEFT': (-1, 0), 'RIGHT': (1, 0)}
TALL_GRASS = 13


class Walker:
    """Where the player is on the map, and the steps that get them somewhere, clear of tall grass and people."""
    def __init__(self, blocks, people, at):
        self.blocks, self.people, self.at, self.way = blocks, people, at, None

    def free(self, x, y):
        b = self.blocks
        return 0 <= y < len(b['metatile']) and 0 <= x < len(b['metatile'][0]) and (x, y) not in self.people \
            and b['collision'][y][x] == 0 and b['elevation'][y][x] == 3 and b['metatile'][y][x] != TALL_GRASS

    def goBeside(self, place):
        came, queue = {self.at: None}, collections.deque([self.at])
        while queue:
            at = queue.popleft()
            if abs(at[0] - place[0]) + abs(at[1] - place[1]) == 1:
                break
            for way, (i, j) in WAYS.items():
                to = at[0] + i, at[1] + j
                if to not in came and self.free(*to):
                    came[to] = at, way
                    queue.append(to)
        else:
            walkTest.fail(f'no way from {self.at} to {place} without tall grass')
        steps, end = [], at
        while came[at]:
            steps.append((came[at][1], *at))
            at = came[at][0]
        facing = next(way for way, (i, j) in WAYS.items() if (end[0] + i, end[1] + j) == place)
        turn = [f'tap|turn {facing}|{facing}|18'] if (steps[0][0] if steps else self.way) != facing else []
        self.at, self.way = end, facing
        return [f'step|{way.lower()}|{way}|{x}|{y}' for way, x, y in reversed(steps)] + turn


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('engine')
    ap.add_argument('--timeout', type=int, default=200)
    ap.add_argument('--out', default=None)
    ap.add_argument('--jobs', type=int, default=os.cpu_count() or 2)
    ap.add_argument('--package', default=PACKAGE)
    ap.add_argument('--encounters', default=None)
    a = ap.parse_args()
    engine, package = os.path.abspath(a.engine), os.path.abspath(a.package)
    out = os.path.abspath(a.out or os.path.join(engine, 'hollow-logs-test'))
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out)
    testBuild(engine, a.jobs, package, 'SPECIES_SCYTHER')
    manifest = engineManifest.make(engine)
    c = manifest['constants']
    maps, tables = regionWild.write(package, mf.readJson(a.encounters or os.path.join(package, 'wild_encounters.json')), os.path.join(out, 'region.json'))
    rom = os.path.join(out, 'hollowLogs.gba')
    regionBlock.writeRom(os.path.join(engine, 'pokeemerald.gba'), rom, [], engine, os.path.join(out, 'region.json'), manifest)

    start = mf.readJson(os.path.join(package, 'forge_package.json'))['quickStart']
    file = next(m for m in (mf.readJson(os.path.join(package, e['file'])) for e in mf.readJson(os.path.join(package, 'forge_package.json'))['maps']) if m['map']['id'] == start['map'])
    people = file['map']['object_events']
    spots = tables['restoration']['spots']
    spot = spots[next(forge for forge, solved in maps.items() if solved == start['map'])]
    catcher = next((p['x'], p['y']) for p in people if p['script'] == 'HollowLogs_EventScript_Catcher')
    logs = [(p['x'], p['y']) for p in people if p['script'] == 'HollowLogs_EventScript_Newcomer']
    here, saveBlock = walkTest.mapId(engine, file['map']['name']), walkTest.symbolAddress(engine, 'gSaveBlock1Ptr')
    vars_, flags = walkTest.saveOffset(engine, 'vars'), walkTest.saveOffset(engine, 'flags')
    main_, overworld = walkTest.symbolAddress(engine, 'gMain'), (walkTest.symbolAddress(engine, 'CB2_Overworld') | 1).to_bytes(4, 'little').hex()
    objects = walkTest.symbolAddress(engine, 'gObjectEvents')
    walker = Walker(file['blocks'], {(p['x'], p['y']) for p in people}, (start['x'], start['y']))

    def varAt(name):
        return vars_ + 2 * (c[name] - 0x4000)

    def save():
        x, y = walker.at
        walker.way = None       # after loading the player may face another way: turn again
        return ['tap|Start menu|START|40', *['tap|to SAVE|DOWN|12'] * 5, 'tap|SAVE|A|200', 'tap|yes|A|400', 'tap|over the old one|A|900', 'tap|on|A|120', 'reset|off and on',
                f'mem|back in the game|{main_ + 4}|0|{overworld}|A|5000', *['tap|settle|B|100'] * 3, f'at|where it was saved|{x}|{y}|{here[0]}|{here[1]}|3000', 'tap|settle|-|240']

    def hidden(log, value):
        return f'flag|log {log} is {"empty" if value else "lived in"}|{c["FLAG_TEMP_1C"] + log}|{value}|-|60'

    helper = (OBJ_EVENT_MON + c['SPECIES_SCYTHER']).to_bytes(2, 'little').hex()
    actions = [f'poke|ask for a catch|{varAt(ASK_VAR)}|1', *save(), *[hidden(i, 1) for i in range(len(logs))],
               *walker.goBeside(catcher), 'shot|the catcher|20', 'tap|A: will you help|A|300', *['tap|read on|B|300'] * 2, 'shot|the question|1', 'tap|yes|A|200', 'tap|who will help|A|300',
               *['tap|down the party|DOWN|20'] * 2, 'shot|the party|1', 'tap|Scyther|A|400', 'tap|the catcher answers|-|120', 'shot|the task starts|1', *['tap|read on|B|300'] * 3]
    carved = 0
    for i, log in enumerate(logs):
        actions += [*walker.goBeside(log), f'mem|Scyther follows|{objects}|576|{helper}|-|60']
        if i == len(logs) - 1:
            actions.append(f'flag|not restored yet|{c["FLAG_RESTORED_SPOT_1"] + spot - 1}|0|-|10')
        carved |= 1 << i
        actions += [f'tap|A on log {i}|A|60', f'via|log {i} carved|{saveBlock}|{varAt("VAR_UNUSED_0x40F9")}|{carved.to_bytes(2, "little").hex()}|-|400',
                    'tap|somebody moves in|-|200', hidden(i, 0), f'shot|in log {i}|1', 'tap|read on|A|200']
        if i == 1:
            actions += [*save(), hidden(0, 0), hidden(1, 0), *[hidden(k, 1) for k in range(2, len(logs))], 'shot|after the save|1']
    others = [n for n in set(spots.values()) if n != spot]
    actions += [f'flag|the portion is restored|{c["FLAG_RESTORED_SPOT_1"] + spot - 1}|1|-|300', *[f'flag|portion {n} is not|{c["FLAG_RESTORED_SPOT_1"] + n - 1}|0|-|10' for n in others],
                'shot|restored|60', *['tap|read on|B|300'] * 5, *walker.goBeside(logs[0]), 'tap|A: at home|A|200', 'shot|at home|1', *['tap|close|B|200'] * 2,
                *walker.goBeside(catcher), 'tap|A: happy|A|300', 'shot|the catcher is happy|1', *['tap|read on|B|300'] * 3, *save(), *[hidden(i, 0) for i in range(len(logs))], 'shot|the end|1']

    path = os.path.join(out, 'actions.txt')
    with open(path, 'w', encoding='utf-8') as f:
        f.write('\n'.join(actions) + '\n')
    try:
        subprocess.run([compileDriver('scriptDriver', out), rom, out, f'0x{saveBlock:08X}', str(flags), *map(str, here), str(start['x']), str(start['y']), path], timeout=a.timeout)
    except subprocess.TimeoutExpired:
        print(f'driver stopped after {a.timeout}s')
    try:
        with open(os.path.join(out, 'scriptResult.json'), encoding='utf-8') as f:
            result = json.load(f)
    except (OSError, ValueError):
        result = {}
    done = result.get('actions', [])
    for n, action in enumerate(done, 1):
        if not action['ok']:
            print(f'FAIL  {n} {action["name"]:<28} at {action["at"]}')
    ok = bool(result.get('ok')) and len(done) == len(actions)
    print(f'hollow logs test {"passed" if ok else "FAILED"}: {sum(d["ok"] for d in done)} of {len(actions)} actions')
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
