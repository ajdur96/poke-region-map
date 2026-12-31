#!/usr/bin/env python3
"""Meadow check (engine/restorationTasks): the task that restores the grassland, played from start to end on a solved map.

Usage (after tools/export/buildRom.py --quick-start has built tests/fixtures/meadow-package into ENGINE):
    python3 tests/emu/meadowTest.py ENGINE [--out DIR] [--timeout 200] [--package DIR --encounters wild_encounters.json]

1. Test build: depavingTest.py's, with a Tauros and a Ponyta to catch on the map with the meadow. A Machop that was not caught there is in the party too.
2. tools/export/regionWild.py and regionBlock.py give the package's maps their wild Pokemon.
3. Two playthroughs in headless mGBA (scriptDriver.c), one with each: the growth lets nobody through; the helper is picked, follows, and grazes or burns one
   patch after the other, wherever the player can get at the next; saved, switched off and on after the second, both are still done; only the last one
   restores the grassland's portion, and no other; the meadow can be walked on, and the picnicker is happy.
Exit code 0 when every step held.
"""
import os
import sys

from taskScene import REPO, Scene

PACKAGE = os.path.join(REPO, 'tests', 'fixtures', 'meadow-package')
MEADOW = 0x3E1, 0x3E2, 0x3E3
PATCH = 4


def sideAt(at, length):
    """As in src/restoration_tasks.c: SideSquareAt, and how many there are."""
    count = min(max((length + PATCH//2)//PATCH, 1), 4)
    return max(k for k in range(count) if k*length//count <= at), count


def clearAll(s, n, helper, burns, slot=2):
    """The whole task, with the nth of the test build's Pokemon; slot: its place in the party."""
    walker, tiles = s.walker, s.file['blocks']['metatile']
    cells = [(x, y) for y, row in enumerate(tiles) for x, t in enumerate(row) if t in MEADOW]
    left, top = min(x for x, _ in cells), min(y for _, y in cells)
    wide, high = max(x for x, _ in cells) - left + 1, max(y for _, y in cells) - top + 1
    patches = {}
    for x, y in cells:
        across, count = sideAt(x - left, wide)
        patches.setdefault(sideAt(y - top, high)[0]*count + across, []).append((x, y))
    walker.people |= set(cells)
    picnicker = s.person('Meadow_EventScript_Picnicker')
    actions = [*s.catch(n), *walker.goBeside(*cells), 'tap|A: too thick|A|300', 'shot|too thick|1', *['tap|close|B|200'] * 2,
               *walker.goBeside(picnicker), 'tap|A: will you help|A|300', *['tap|read on|B|300'] * 2, 'shot|the question|1', 'tap|yes|A|200', 'tap|who will help|A|300',
               *['tap|down the party|DOWN|20'] * slot, 'shot|the party|1', f'tap|{helper}|A|400', 'tap|the picnicker answers|-|120', 'shot|the task starts|1', *['tap|read on|B|300'] * 3]
    done = 0
    while patches:
        actions += [*walker.goBeside(*(c for p in patches.values() for c in p)), s.follows(helper)]
        way = {'UP': (0, -1), 'DOWN': (0, 1), 'LEFT': (-1, 0), 'RIGHT': (1, 0)}[walker.way]
        at = walker.at[0] + way[0], walker.at[1] + way[1]
        k = next(k for k, p in patches.items() if at in p)
        if len(patches) == 1:
            actions.append(s.unrestored)
        walker.people -= set(patches.pop(k))
        done |= 1 << k
        actions += [f'tap|A on patch {k}|A|90', f'shot|{"burning" if burns else "grazing"} {k}|1', s.var(f'patch {k} cleared', 'VAR_UNUSED_0x40F9', done), *([s.var(f'patch {k} burnt', 'VAR_UNUSED_0x40FA', done)] if burns and patches else []),
                    'tap|settle|-|160', f'shot|patch {k} done|1']
        if bin(done).count('1') == 2:
            actions += [*s.save(), s.var('still cleared', 'VAR_UNUSED_0x40F9', done), 'shot|after the save|1']
    middle = sorted(cells, key=lambda c: abs(c[0] - left - wide/2) + abs(c[1] - top - high/2))
    actions += [*s.restored, 'shot|restored|60', *['tap|read on|B|300'] * 6, *walker.goBeside(*middle[:4]), 'shot|in the meadow|20',
                *walker.goBeside(picnicker), 'tap|A: happy|A|300', 'shot|the picnicker is happy|1', *['tap|read on|B|300'] * 3, *s.save(), 'shot|the end|1']
    return actions


def playWith(s, n, helper, burns):
    s.newGame()
    return s.play(clearAll(s, n, helper, burns), helper)


def main():
    s = Scene(__doc__, PACKAGE, ['SPECIES_TAUROS', 'SPECIES_PONYTA'], 'meadow')
    sys.exit(0 if playWith(s, 1, 'Tauros', False) & playWith(s, 2, 'Ponyta', True) else 1)


if __name__ == '__main__':
    main()
