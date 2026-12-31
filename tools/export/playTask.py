#!/usr/bin/env python3
"""A game to try the restoration tasks in (docs/specs/restoration-tasks.md): builds a small region that has them all and gives it wild Pokemon.

    python3 tools/export/playTask.py [playtest|hollow-logs|meadow] [--engine DIR] [--out FILE.gba]

New Game starts in the forest with a Mudkip and 30 Master Balls. In the playtest region the fallen logs are on that map, the overgrown meadow is on
the next one to the south, the mine full of scrap is on that map too, the cave with the collapsed roost is east of the meadow, the muddy lake is south of it, the bitten reef is in the sea east of the cave, the town with the parking lot is north of the forest, the clogged sewer is one map east of the other town, the silted sea cave is by the bay east of that, the littered bank is on the map between the two towns, the river full of trash is north of the map with the sewer, the lost net is in the open ocean two maps east of the reef, and the lost traps are under the dark patch of water beside that net: press B on it to dive. The shrubland's bare ground is on the map west of the forest, the drained marsh is south of that, and the tidal marsh eaten bare is south of the drained one. The tropical forest with the bare clearing is north of the shrubland. The rings of rocks for the tide pools are on the bay, outside the sea cave. The desert's scrapes are in the sand outside the cave with the collapsed roost. The raided nests of the snow are on the map with the way into the sewer. The wreck with the sunken hold is one map south of the lost net: the hold is under its last deck.
Once that lot is a park, its gardener takes the player to the job lot, which pays for every run. The tall
grass of each and the cave's floor have Pokemon that can help there. The engine is cloned the first time, as buildRom.py does; --engine defaults to
buildRom.py's own copy. Needs what buildRom.py needs. The ROM is for you alone: it holds Nintendo's code and art.
"""
import argparse
import os
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import buildRom  # noqa: E402
import engineManifest  # noqa: E402
import mapFormat as mf  # noqa: E402
import quickStart  # noqa: E402
import regionBlock  # noqa: E402
import regionWild  # noqa: E402

TASKS = ['playtest', 'hollow-logs', 'meadow']       # tests/fixtures/<name>-package


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('task', nargs='?', choices=TASKS, default=TASKS[0])
    ap.add_argument('--engine', default=buildRom.DEFAULT_ENGINE)
    ap.add_argument('--out', default=None)
    ap.add_argument('--jobs', type=int, default=os.cpu_count() or 2)
    a = ap.parse_args()
    engine, out = os.path.abspath(a.engine), os.path.abspath(a.out or a.task + '.gba')
    package = os.path.join(REPO, 'tests', 'fixtures', a.task + '-package')
    with tempfile.TemporaryDirectory() as folder:
        if subprocess.run([sys.executable, os.path.join(HERE, 'buildRom.py'), package, '--engine', engine, '--quick-start', '--no-build',
                           '--report', os.path.join(folder, 'report.json')]).returncode:
            sys.exit(1)
        give = f'        ScriptGiveMon({quickStart.STARTER}, {quickStart.STARTER_LEVEL}, ITEM_NONE);\n'
        quickStart.apply(engine, [('src/new_game.c', give, give + '        AddBagItem(ITEM_MASTER_BALL, 30); // playTask\n'),
                                  ('src/new_game.c', '#include "constants/moves.h"\n', '#include "constants/moves.h"\n#include "item.h" // playTask\n')],
                         start=mf.readJson(os.path.join(package, 'forge_package.json'))['quickStart'])
        buildRom.build(engine, a.jobs, print)
        region = os.path.join(folder, 'region.json')
        regionWild.write(package, mf.readJson(os.path.join(package, 'wild_encounters.json')), region)
        regionBlock.writeRom(os.path.join(engine, 'pokeemerald.gba'), out, [], engine, region, engineManifest.make(engine))
    print(f'\nReady to play: {out}')


if __name__ == '__main__':
    main()
