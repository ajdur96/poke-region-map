"""What the playthroughs of the restoration tasks on solved maps share (hollowLogsTest.py, meadowTest.py): the test build, the region with its wild
Pokemon, walking about, saving and running the actions."""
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

WAYS = {'UP': (0, -1), 'DOWN': (0, 1), 'LEFT': (-1, 0), 'RIGHT': (1, 0)}
TALL_GRASS = 13, 0x3E3         # General, and a meadow's


class Walker:
    """Where the player is on the map, and the steps that get them somewhere, clear of tall grass and people."""
    def __init__(self, blocks, people, at):
        self.blocks, self.people, self.at, self.way = blocks, people, at, None

    def free(self, x, y):
        b = self.blocks
        return 0 <= y < len(b['metatile']) and 0 <= x < len(b['metatile'][0]) and (x, y) not in self.people \
            and b['collision'][y][x] == 0 and b['elevation'][y][x] == 3 and b['metatile'][y][x] not in TALL_GRASS

    def goBeside(self, *places):
        """To the nearest of them, facing it."""
        came, queue = {self.at: None}, collections.deque([self.at])
        while queue:
            at = queue.popleft()
            place = next((p for p in places if abs(at[0] - p[0]) + abs(at[1] - p[1]) == 1), None)
            if place:
                break
            for way, (i, j) in WAYS.items():
                to = at[0] + i, at[1] + j
                if to not in came and self.free(*to):
                    came[to] = at, way
                    queue.append(to)
        else:
            walkTest.fail(f'no way from {self.at} to {places[0]} without tall grass')
        steps, end = [], at
        while came[at]:
            steps.append((came[at][1], *at))
            at = came[at][0]
        facing = next(way for way, (i, j) in WAYS.items() if (end[0] + i, end[1] + j) == place)
        turn = [f'tap|turn {facing}|{facing}|18'] if (steps[0][0] if steps else self.way) != facing else []
        self.at, self.way = end, facing
        return [f'step|{way.lower()}|{way}|{x}|{y}' for way, x, y in reversed(steps)] + turn


class Scene:
    """The start map of a package, ready to be played: its wild tables are in, and the player can catch the Pokemon in caught there."""
    def __init__(self, doc, package, caught, name):
        ap = argparse.ArgumentParser(description=doc, formatter_class=argparse.RawDescriptionHelpFormatter)
        ap.add_argument('engine')
        ap.add_argument('--timeout', type=int, default=200)
        ap.add_argument('--out', default=None)
        ap.add_argument('--jobs', type=int, default=os.cpu_count() or 2)
        ap.add_argument('--package', default=package)
        ap.add_argument('--encounters', default=None)
        a = ap.parse_args()
        self.name, self.timeout, self.engine, package = name, a.timeout, os.path.abspath(a.engine), os.path.abspath(a.package)
        engine = self.engine
        self.out = out = os.path.abspath(a.out or os.path.join(engine, name.replace(' ', '-') + '-test'))
        shutil.rmtree(out, ignore_errors=True)
        os.makedirs(out)
        testBuild(engine, a.jobs, package, caught)
        manifest = engineManifest.make(engine)
        self.c = c = manifest['constants']
        maps, tables = regionWild.write(package, mf.readJson(a.encounters or os.path.join(package, 'wild_encounters.json')), os.path.join(out, 'region.json'))
        self.rom = os.path.join(out, 'region.gba')
        regionBlock.writeRom(os.path.join(engine, 'pokeemerald.gba'), self.rom, [], engine, os.path.join(out, 'region.json'), manifest)

        forge = mf.readJson(os.path.join(package, 'forge_package.json'))
        self.start = start = forge['quickStart']
        self.files = {m['map']['id']: m for m in (mf.readJson(os.path.join(package, e['file'])) for e in forge['maps'])}
        self.spots, self.maps = tables['restoration']['spots'], maps
        self.saveBlock = walkTest.symbolAddress(engine, 'gSaveBlock1Ptr')
        self.vars, self.flags = walkTest.saveOffset(engine, 'vars'), walkTest.saveOffset(engine, 'flags')
        self.done = set()       # the spots of tasks done before the one the player is at
        self.main, self.overworld = walkTest.symbolAddress(engine, 'gMain'), (walkTest.symbolAddress(engine, 'CB2_Overworld') | 1).to_bytes(4, 'little').hex()
        self.newGame()

    def newGame(self):
        self.enter(self.start['map'], (self.start['x'], self.start['y']))
        self.first = self.here

    def enter(self, name, at):
        """The player is on this map now: self.file, people, walker and what its restoration looks like."""
        self.file = self.files[name]
        self.people = self.file['map']['object_events']
        self.here = walkTest.mapId(self.engine, self.file['map']['name'])
        self.walker = Walker(self.file['blocks'], {(p['x'], p['y']) for p in self.people}, at)
        spot, flag = self.spots[next(forge for forge, solved in self.maps.items() if solved == name)], self.c['FLAG_RESTORED_SPOT_1'] - 1
        self.unrestored = f'flag|not restored yet|{flag + spot}|0|-|10'
        self.restored = [f'flag|the portion is restored|{flag + spot}|1|-|300', *[f'flag|portion {n} is not|{flag + n}|0|-|10' for n in sorted(set(self.spots.values()) - {spot} - self.done)]]
        self.spot = spot

    def cross(self, direction):
        """Off the map's edge onto the one there, where no tall grass is in the way."""
        way = {'up': 'UP', 'down': 'DOWN'}[direction]
        name = next(e['map'] for e in self.file['map']['connections'] if e['direction'] == direction and e['offset'] == 0)
        there, here = self.files[name], self.file['blocks']
        last, first = len(here['metatile']) - 1, len(there['blocks']['metatile']) - 1
        fromY, toY = (0, first) if way == 'UP' else (last, 0)
        beyond = Walker(there['blocks'], set(), None)
        outside = [(x, fromY + WAYS[way][1]) for x in range(len(here['metatile'][0])) if self.walker.free(x, fromY) and beyond.free(x, toY)]
        steps = self.walker.goBeside(*outside)
        x = self.walker.at[0]
        self.enter(name, (x, toY))
        return [*steps, f'go|to {name}|{way}|{x}|{toY}|{self.here[0]}|{self.here[1]}|400']

    def person(self, script):
        return next((p['x'], p['y']) for p in self.people if p['script'] == script)

    def varAt(self, name):
        return self.vars + 2 * (self.c[name] - 0x4000)

    def var(self, what, name, value):
        return f'via|{what}|{self.saveBlock}|{self.varAt(name)}|{value.to_bytes(2, "little").hex()}|-|400'

    def follows(self, species):
        return f'mem|{species} follows|{walkTest.symbolAddress(self.engine, "gObjectEvents")}|576|{(OBJ_EVENT_MON + self.c["SPECIES_" + species.upper()]).to_bytes(2, "little").hex()}|-|60'

    def catch(self, n=1):
        """The nth of caught joins the party while the game is off."""
        return [f'poke|ask for catch {n}|{self.varAt(ASK_VAR)}|{n}', *self.save()]

    def save(self):
        x, y = self.walker.at
        self.walker.way = None       # after loading the player may face another way: turn again
        return ['tap|Start menu|START|40', *['tap|to SAVE|DOWN|12'] * 5, 'tap|SAVE|A|200', 'tap|yes|A|400', 'tap|over the old one|A|900', 'tap|on|A|120', 'reset|off and on',
                f'mem|back in the game|{self.main + 4}|0|{self.overworld}|A|5000', *['tap|settle|B|100'] * 3, f'at|where it was saved|{x}|{y}|{self.here[0]}|{self.here[1]}|3000', 'tap|settle|-|240']

    def play(self, actions, folder=''):
        """From a new game; whether every step held."""
        out = os.path.join(self.out, folder)
        os.makedirs(out, exist_ok=True)
        path = os.path.join(out, 'actions.txt')
        with open(path, 'w', encoding='utf-8') as f:
            f.write('\n'.join(actions) + '\n')
        try:
            subprocess.run([compileDriver('scriptDriver', out), self.rom, out, f'0x{self.saveBlock:08X}', str(self.flags), *map(str, self.first), str(self.start['x']), str(self.start['y']), path], timeout=self.timeout)
        except subprocess.TimeoutExpired:
            print(f'driver stopped after {self.timeout}s')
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
        print(f'{self.name} test{folder and ", " + folder} {"passed" if ok else "FAILED"}: {sum(d["ok"] for d in done)} of {len(actions)} actions')
        return ok
