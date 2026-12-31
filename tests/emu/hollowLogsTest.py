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
import os
import sys

from taskScene import REPO, Scene

PACKAGE = os.path.join(REPO, 'tests', 'fixtures', 'hollow-logs-package')


def carveAll(s, n=1, slot=2):
    """The whole task. n: which of the test build's Pokemon Scyther is; slot: its place in the party."""
    walker, save, c = s.walker, s.save, s.c
    catcher = s.person('HollowLogs_EventScript_Catcher')
    logs = [(p['x'], p['y']) for p in s.people if p['script'] == 'HollowLogs_EventScript_Newcomer']

    def hidden(log, value):
        return f'flag|log {log} is {"empty" if value else "lived in"}|{c["FLAG_TEMP_1C"] + log}|{value}|-|60'

    actions = [*s.catch(n), *[hidden(i, 1) for i in range(len(logs))],
               *walker.goBeside(catcher), 'shot|the catcher|20', 'tap|A: will you help|A|300', *['tap|read on|B|300'] * 2, 'shot|the question|1', 'tap|yes|A|200', 'tap|who will help|A|300',
               *['tap|down the party|DOWN|20'] * slot, 'shot|the party|1', 'tap|Scyther|A|400', 'tap|the catcher answers|-|120', 'shot|the task starts|1', *['tap|read on|B|300'] * 3]
    carved = 0
    for i, log in enumerate(logs):
        actions += [*walker.goBeside(log), s.follows('Scyther')]
        if i == len(logs) - 1:
            actions.append(s.unrestored)
        carved |= 1 << i
        actions += [f'tap|A on log {i}|A|60', s.var(f'log {i} carved', 'VAR_UNUSED_0x40F9', carved),
                    'tap|somebody moves in|-|200', hidden(i, 0), f'shot|in log {i}|1', 'tap|read on|A|200']
        if i == 1:
            actions += [*save(), hidden(0, 0), hidden(1, 0), *[hidden(k, 1) for k in range(2, len(logs))], 'shot|after the save|1']
    actions += [*s.restored,
                'shot|restored|60', *['tap|read on|B|300'] * 5, *walker.goBeside(logs[0]), 'tap|A: at home|A|200', 'shot|at home|1', *['tap|close|B|200'] * 2,
                *walker.goBeside(catcher), 'tap|A: happy|A|300', 'shot|the catcher is happy|1', *['tap|read on|B|300'] * 3, *save(), *[hidden(i, 0) for i in range(len(logs))], 'shot|the end|1']

    return actions


def main():
    s = Scene(__doc__, PACKAGE, ['SPECIES_SCYTHER'], 'hollow logs')
    sys.exit(0 if s.play(carveAll(s)) else 1)


if __name__ == '__main__':
    main()
