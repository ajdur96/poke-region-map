#!/usr/bin/env python3
"""A game to try depaving in (docs/specs/restoration-tasks.md, T7): builds tests/fixtures/parking-lot-package and gives its lot wild Pokemon.

    python3 tools/export/playDepaving.py [--engine DIR] [--out depaving.gba]

New Game starts on the parking lot with a Mudkip and 30 Master Balls. The weeds at the south end have wild city Pokemon, some of
which can smash pavement. The gap in the trees at the north end leads to Oldale Town and back. The engine is cloned the
first time, as buildRom.py does; --engine defaults to buildRom.py's own copy. Needs what buildRom.py needs. The ROM is for you alone: it holds Nintendo's code and art.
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

PACKAGE = os.path.join(REPO, 'tests', 'fixtures', 'parking-lot-package')
OLDALE_SOUTH = 19, range(4, 16)      # the row and columns that lead out of Oldale Town to the south


def writeRegion(engine, folder, out):
    """The built ROM with the lot's wild Pokemon, before and after restoration, and Oldale Town's south edge leading back to the lot."""
    oldale = mf.readJson(os.path.join(engine, 'data', 'maps', 'OldaleTown', 'map.json'))
    row, columns = OLDALE_SOUTH
    back = [{'type': 'trigger', 'x': x, 'y': row, 'elevation': 3, 'var': 'VAR_TEMP_0', 'var_value': '0', 'script': 'ParkingLot_EventScript_FromOldale'} for x in columns]
    region = os.path.join(folder, 'region.json')
    mf.writeJson(region, {'format': 'poke-region-map-region/1', 'maps': [{'map': 'OldaleTown', 'coord_events': oldale['coord_events'] + back}],
                          'encounters': {'tables': os.path.join(PACKAGE, 'wild_encounters.json')}})
    regionBlock.writeRom(os.path.join(engine, 'pokeemerald.gba'), out, [], engine, region, engineManifest.make(engine))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--engine', default=buildRom.DEFAULT_ENGINE)
    ap.add_argument('--out', default='depaving.gba')
    ap.add_argument('--jobs', type=int, default=os.cpu_count() or 2)
    a = ap.parse_args()
    engine, out = os.path.abspath(a.engine), os.path.abspath(a.out)
    with tempfile.TemporaryDirectory() as folder:
        if subprocess.run([sys.executable, os.path.join(HERE, 'buildRom.py'), PACKAGE, '--engine', engine, '--quick-start', '--no-build',
                           '--report', os.path.join(folder, 'report.json')]).returncode:
            sys.exit(1)
        give = f'        ScriptGiveMon({quickStart.STARTER}, {quickStart.STARTER_LEVEL}, ITEM_NONE);\n'
        quickStart.apply(engine, [('src/new_game.c', give, give + '        AddBagItem(ITEM_MASTER_BALL, 30); // playDepaving\n'),
                                  ('src/new_game.c', '#include "constants/moves.h"\n', '#include "constants/moves.h"\n#include "item.h" // playDepaving\n')],
                         start=mf.readJson(os.path.join(PACKAGE, 'forge_package.json'))['quickStart'])
        buildRom.build(engine, a.jobs, print)
        writeRegion(engine, folder, out)
    print(f'\nReady to play: {out}')


if __name__ == '__main__':
    main()
