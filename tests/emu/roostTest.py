#!/usr/bin/env python3
"""Collapsed roost check (engine/restorationTasks): the task that restores a cave, played from start to end on a solved floor.

Usage (after tools/export/buildRom.py --quick-start has built the package into ENGINE; its quick start has to be the floor with the roost):
    python3 tests/emu/roostTest.py ENGINE --package DIR --encounters wild_encounters.json [--out DIR] [--timeout 200]

1. Test build: depavingTest.py's, with a Geodude to catch in the cave. A Machop that was not caught there is in the party too.
2. One playthrough in headless mGBA (scriptDriver.c): the rocks shut the roost and no flyer is home; Geodude is picked and smashes them one by
   one; saved, switched off and on after the first, it stays gone; only the last one restores the cave, and no other spot, and the flyers come
   home; the player walks in under the light and talks to one; after a save they are still there and the way is still open.
playtestTest.py plays the same in the region of tools/export/playTask.py, which is what CI runs. Exit code 0 when every step held.
"""
import sys

from taskScene import WAYS, Scene

WAY_IN = 0x3EE                  # engine/restorationTasks/roostTiles.json


def smashAll(s, n=1, slot=2):
    """The whole task. n: which of the test build's Pokemon Geodude is; slot: its place in the party."""
    walker, c, blocks = s.walker, s.c, s.file['blocks']
    hiker = s.person('Roost_EventScript_Hiker')
    flyers = [(p['x'], p['y']) for p in s.people if p['script'] == 'HollowLogs_EventScript_Newcomer']
    fall = [(x, y) for y, row in enumerate(blocks['metatile']) for x, tile in enumerate(row) if tile == WAY_IN]
    for x, y in fall:           # the layout holds the way open
        blocks['collision'][y][x] = 1

    def home(value):
        return [f'flag|flyer {i} is {"home" if value else "not home"}|{c["FLAG_TEMP_1C"] + i}|{int(not value)}|-|60' for i in range(len(flyers))]

    actions = [*s.catch(n), *home(False), *walker.goBeside(*fall), 'shot|the fall|20', 'tap|A: a draft|A|200', 'shot|nobody to smash it|1', *['tap|read on|B|200'] * 2,
               *walker.goBeside(hiker), 'tap|A: will you help|A|300', *['tap|read on|B|300'] * 3, 'shot|the question|1', 'tap|yes|A|200', 'tap|who will help|A|300',
               *['tap|down the party|DOWN|20'] * slot, 'shot|the party|1', 'tap|Geodude|A|400', 'tap|the hiker answers|-|120', 'shot|the task starts|1', *['tap|read on|B|300'] * 3]
    smashed, left = 0, set(fall)
    while left:
        actions += [*walker.goBeside(*left), s.follows('Geodude')]
        i, j = WAYS[walker.way]
        at = walker.at[0] + i, walker.at[1] + j
        if len(left) == 1:
            actions.append(s.unrestored)
        left.remove(at)
        smashed |= 1 << fall.index(at)
        blocks['collision'][at[1]][at[0]] = 0
        actions += [f'tap|A on rocks {fall.index(at)}|A|4', s.var(f'rocks {fall.index(at)} smashed', 'VAR_UNUSED_0x40F9', smashed), 'tap|the helper steps back|-|200', f'shot|rocks {fall.index(at)} gone|1']
        if len(left) == len(fall) - 1 and left:
            actions += [*s.save(), s.var('still gone', 'VAR_UNUSED_0x40F9', smashed), 'shot|after the save|1']
    actions += [*s.restored, 'shot|restored|60', *['tap|read on|B|300'] * 6, *home(True), *walker.goBeside(*flyers), 'shot|the flyers|20', 'tap|A: at home|A|200', 'shot|at home|1', *['tap|close|B|200'] * 2,
                *s.save(), *home(True), 'shot|home after the save|1', *walker.goBeside(hiker), 'tap|A: happy|A|300', 'shot|the hiker is happy|1', *['tap|read on|B|300'] * 3]
    return actions


def main():
    s = Scene(__doc__, None, ['SPECIES_GEODUDE'], 'roost')
    sys.exit(0 if s.play(smashAll(s)) else 1)


if __name__ == '__main__':
    main()
