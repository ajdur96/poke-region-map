#!/usr/bin/env python3
"""The restoration tasks one after the other in one game (engine/restorationTasks), in the region of tools/export/playTask.py.

Usage (after tools/export/buildRom.py --quick-start has built tests/fixtures/playtest-package into ENGINE):
    python3 tests/emu/playtestTest.py ENGINE [--out DIR] [--timeout 300] [--only first|lake]

One playthrough in headless mGBA (scriptDriver.c), each task with a Pokemon caught where it is, saved on the way: the fallen logs of the forest, south to the
overgrown meadow, east into the cave with the collapsed roost, then back and north through the forest, whose logs are still lived in, to the parking lot in the town. Each restores its own portion only.
A second playthrough goes from the forest to the lake south of the meadow, and past the cave to the reef in the sea (lakeTest.py): the party of the first one is full.
Exit code 0 when every step held.
"""
import os
import sys

from hollowLogsTest import carveAll
from lakeTest import chaseAll
from meadowTest import MEADOW, clearAll, sideAt
from roostTest import smashAll
from taskScene import REPO, Scene

PACKAGE = os.path.join(REPO, 'tests', 'fixtures', 'playtest-package')


def depaveAll(s, n, slot):
    """The town's lot, with the nth of the test build's Pokemon, a Machop."""
    walker, gardener = s.walker, s.person('Depaving_EventScript_Gardener')
    corner, size = ([int(v) for v in line.split(', ')[1].replace(' * 256', '').split(' + ')] for line in s.file['scripts'].splitlines() if 'VAR_LOT_' in line)
    squares = {}
    for y in range(size[1]):
        for x in range(size[0]):
            across, count = sideAt(x, size[0])
            squares.setdefault(sideAt(y, size[1])[0]*count + across, []).append((corner[0] + x, corner[1] + y))
    blocks = s.file['blocks']
    for x, y in (c for cells in squares.values() for c in cells):       # paved over, whatever the park has there
        blocks['metatile'][y][x], blocks['collision'][y][x], blocks['elevation'][y][x] = 0x3C0, 0, 3
    actions = [*s.catch(n), *walker.goBeside(gardener), 'tap|A: will you help|A|300', *['tap|read on|B|300'] * 2, 'shot|the question|1', 'tap|yes|A|200', 'tap|who will help|A|300',
               *['tap|down the party|DOWN|20'] * slot, 'shot|the party|1', 'tap|Machop|A|400', 'tap|the gardener answers|-|120', 'shot|the task starts|1', *['tap|read on|B|300'] * 3]
    done = 0
    while squares:
        actions += [*walker.goBeside(*(c for cells in squares.values() for c in cells)), s.follows('Machop')]
        way = {'UP': (0, -1), 'DOWN': (0, 1), 'LEFT': (-1, 0), 'RIGHT': (1, 0)}[walker.way]
        at = walker.at[0] + way[0], walker.at[1] + way[1]
        k = next(k for k, cells in squares.items() if at in cells)
        if len(squares) == 1:
            actions.append(s.unrestored)
        del squares[k]
        done |= 1 << k
        actions += [f'tap|A on pavement {k}|A|4', s.var(f'square {k} smashed', 'VAR_UNUSED_0x40F9', done), 'tap|the helper steps back|-|160',
                    f'tap|A on soil {k}|A|4', s.var(f'square {k} planted', 'VAR_UNUSED_0x40FA', done), 'tap|settle|-|60', f'shot|square {k} done|1']
    return actions + [*s.restored, 'shot|restored|60', *['tap|read on|B|300'] * 6, 'shot|the lot is a meadow|20']


def playFirst(s):
    actions = carveAll(s, 1, 2)
    s.done.add(s.spot)
    actions += s.cross('down') + ['shot|the next map|60'] + clearAll(s, 2, 'Ponyta', True, 3)
    s.done.add(s.spot)
    actions += s.cross('right') + s.warp() + ['shot|the cave|60'] + smashAll(s, 3, 4)
    s.done.add(s.spot)
    actions += s.warp() + ['shot|out of the cave|60'] + s.cross('left')
    actions += s.cross('up') + ['shot|the forest again|60'] + s.cross('up') + ['shot|the town|60'] + depaveAll(s, 4, 5)
    return s.play(actions)


def growth(s):
    """The meadow, still overgrown."""
    return {(x, y) for y, row in enumerate(s.file['blocks']['metatile']) for x, tile in enumerate(row) if tile in MEADOW}


def playLake(s):
    s.done = set()
    s.newGame()
    actions = s.cross('down')
    s.walker.people |= growth(s)
    actions += s.cross('down') + ['shot|the lake|60']
    actions += chaseAll(s, 5, 'Psyduck')
    s.done.add(s.spot)
    actions += s.cross('up')
    s.walker.people |= growth(s)
    actions += s.cross('right') + s.cross('right') + ['shot|the sea|60']
    return s.play(actions + chaseAll(s, 6, 'Krabby', 3, True), 'lake')


def main():
    s = Scene(__doc__, PACKAGE, ['SPECIES_SCYTHER', 'SPECIES_PONYTA', 'SPECIES_GEODUDE', 'SPECIES_MACHOP', 'SPECIES_PSYDUCK', 'SPECIES_KRABBY'], 'playtest')
    ok = [play(s) for name, play in (('first', playFirst), ('lake', playLake)) if s.only in (None, name)]
    sys.exit(0 if all(ok) else 1)


if __name__ == '__main__':
    main()
