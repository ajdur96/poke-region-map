#!/usr/bin/env python3
"""The restoration tasks one after the other in one game (engine/restorationTasks), in the region of tools/export/playTask.py.

Usage (after tools/export/buildRom.py --quick-start has built tests/fixtures/playtest-package into ENGINE):
    python3 tests/emu/playtestTest.py ENGINE [--out DIR] [--timeout 300] [--only first|lake|sewer|shore|river|ocean|deep|shrub|marsh|flat|grove|pools|dens|nests|hold]

One playthrough in headless mGBA (scriptDriver.c), each task with a Pokemon caught where it is, saved on the way: the fallen logs of the forest, south to the
overgrown meadow, east into the cave with the collapsed roost, then back and north through the forest, whose logs are still lived in, to the parking lot in the town, and on to a paid run at the job lot. Each restores its own portion only.
A second playthrough goes from the forest into the mine beside the meadow (scrapTest.py), to the lake south of there, and past the cave to the reef in the sea (lakeTest.py): the party of the first one is full.
A third goes from the forest through both towns to the sewer east of them (sewerTest.py), and on to the sea cave by the bay (seaCaveTest.py).
A fourth goes to the littered bank between the towns (shoreTest.py).
A fifth goes through both towns and past the sewer's door to the river north of there (riverTest.py).
A sixth surfs past the reef to the open ocean (oceanTest.py).
A seventh goes the same way and dives there, to the lost traps on the sea floor (seaFloorTest.py).
An eighth goes west from the forest to the shrubland's buried seeds (heathTest.py).
A ninth goes on south from there to the drained marsh (marshTest.py).
A tenth goes one map further, to the tidal marsh eaten bare (mudflatTest.py).
A twelfth goes to the rings of rocks on the bay with the sea cave (poolsTest.py).
A thirteenth goes to the scrapes in the sand outside the cave (burrowTest.py).
A fourteenth goes to the raided nests by the way into the sewer (nestsTest.py).
A fifteenth goes down into the sunken hold of the wreck south of the lost net (holdTest.py).
An eleventh goes north from the shrubland to the bare clearing in the tropical forest (groveTest.py).
Exit code 0 when every step held.
"""
import os
import sys

import burrowTest
import groveTest
import heathTest
import holdTest
import marshTest
import poolsTest
import mudflatTest
import nestsTest
import oceanTest
import riverTest
import seaFloorTest
import shoreTest
from hollowLogsTest import carveAll
from lakeTest import chaseAll
from meadowTest import MEADOW, clearAll, sideAt
from roostTest import smashAll
from scrapTest import gatherAll
from seaCaveTest import digAll
from sewerTest import drainAll
from taskScene import REPO, WAYS, Scene, Walker, walkTest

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
    actions += s.cross('right') + s.warp(warpTo(s, '2_3_1F')) + ['shot|the cave|60'] + smashAll(s, 3, 4)
    s.done.add(s.spot)
    actions += s.warp() + ['shot|out of the cave|60'] + s.cross('left')
    actions += s.cross('up') + ['shot|the forest again|60'] + s.cross('up') + ['shot|the town|60']
    actions += depaveAll(s, 4, 5) + workJob(s, 5)
    return s.play(actions)


def growth(s):
    """The meadow, still overgrown."""
    return {(x, y) for y, row in enumerate(s.file['blocks']['metatile']) for x, tile in enumerate(row) if tile in MEADOW}


def warpTo(s, name):
    """Which of the map's doors leads to a floor."""
    return next(n for n, w in enumerate(s.file['map']['warp_events']) if s.files[w['dest_map']]['map']['name'].endswith(name))


def playLake(s):
    s.done = set()
    s.newGame()
    actions = s.cross('down')
    s.walker.people |= growth(s)
    actions += s.warp(warpTo(s, '1_3_1F')) + ['shot|the mine|60'] + gatherAll(s, 7, 'Aron')
    s.done.add(s.spot)
    actions += s.warp()
    s.walker.people |= growth(s)
    actions += s.cross('down') + ['shot|the lake|60']
    actions += chaseAll(s, 5, 'Psyduck', 3)
    s.done.add(s.spot)
    actions += s.cross('up')
    s.walker.people |= growth(s)
    actions += s.cross('right') + s.cross('right') + ['shot|the sea|60']
    return s.play(actions + chaseAll(s, 6, 'Krabby', 4, True), 'lake')


def playSewer(s):
    s.done = set()
    s.newGame()
    actions = s.cross('up') + s.cross('right') + s.cross('right') + s.cross('right') + ['shot|the way into the sewer|60'] + s.warp(warpTo(s, '4_1_1F')) + ['shot|the sewer|60']
    actions += drainAll(s, 8, 'Grimer')
    s.done.add(s.spot)
    actions += s.warp() + s.cross('right') + ['shot|the bay|60'] + s.warp(warpTo(s, '5_1_1F')) + ['shot|the sea cave|60']
    return s.play(actions + digAll(s, 6, 'Krabby', 3), 'sewer')


def playShore(s):
    s.done = set()
    s.newGame()
    actions = s.cross('up') + s.cross('right') + ['shot|the bank|60']
    return s.play(actions + shoreTest.clearAll(s, 9, 'Sandshrew'), 'shore')


def playRiver(s):
    s.done = set()
    s.newGame()
    actions = s.cross('up') + s.cross('right') + s.cross('right') + s.cross('right') + s.cross('up') + ['shot|the river|60']
    return s.play(actions + riverTest.fishAll(s, 10, 'Buizel'), 'river')


def toOcean(s):
    s.done = set()
    s.newGame()
    actions = s.cross('down')
    s.walker.people |= growth(s)
    actions += s.cross('right') + s.cross('right') + oceanTest.setOut(s) + s.cross('right') + s.cross('right') + ['shot|the open ocean|60']
    return actions


def playOcean(s):
    actions = toOcean(s)
    return s.play(actions + oceanTest.cutAll(s, 11, 'Wailmer'), 'ocean')


def playDeep(s):
    actions = toOcean(s)
    actions += seaFloorTest.dive(s)
    return s.play(actions + seaFloorTest.openAll(s, 12, 'Horsea'), 'deep')


def playShrub(s):
    s.done = set()
    s.newGame()
    actions = s.cross('left') + ['shot|the shrubland|60']
    return s.play(actions + heathTest.digAll(s, 9, 'Sandshrew'), 'shrub')


def playMarsh(s):
    s.done = set()
    s.newGame()
    actions = s.cross('left') + s.cross('down') + ['shot|the marsh|60']
    return s.play(actions + marshTest.plugAll(s, 5, 'Psyduck'), 'marsh')


def playFlat(s):
    s.done = set()
    s.newGame()
    actions = s.cross('left') + s.cross('down')
    s.walker.people |= marshTest.ditches(s)
    actions += s.cross('down') + ['shot|the mudflat|60']
    return s.play(actions + mudflatTest.flushAll(s, 6, 'Krabby'), 'flat')


def playGrove(s):
    s.done = set()
    s.newGame()
    actions = s.cross('left') + s.cross('up') + ['shot|the tropical forest|60']
    return s.play(actions + groveTest.plantAll(s, 13, 'Oddish'), 'grove')


def playPools(s):
    s.done = set()
    s.newGame()
    actions = s.cross('up') + s.cross('right') + s.cross('right') + s.cross('right') + s.cross('right') + ['shot|the built-up shore|60']
    return s.play(actions + poolsTest.closeAll(s, 4, 'Machop'), 'pools')


def playDens(s):
    s.done = set()
    s.newGame()
    actions = s.cross('down')
    s.walker.people |= growth(s)
    actions += s.cross('right') + ['shot|the desert|60']
    return s.play(actions + burrowTest.digAll(s, 9, 'Sandshrew'), 'dens')


def playNests(s):
    s.done = set()
    s.newGame()
    actions = s.cross('up') + s.cross('right') + s.cross('right') + s.cross('right') + ['shot|the raided nests|60']
    return s.play(actions + nestsTest.trackAll(s, 14, 'Swinub'), 'nests')


def playHold(s):
    actions = toOcean(s) + s.cross('down') + ['shot|the wreck|60']
    actions += holdTest.goDown(s)
    return s.play(actions + holdTest.floodAll(s, 15, 'Tentacool'), 'hold')


JOB = 0b0000_0110_0111_0010         # the shape the test lays: six squares of the four by four, a bit each from the top left


def workJob(s, slot):
    """From the finished town lot to the job lot and back: one paid run, and the next one is offered in another shape."""
    town, name = s.file['map']['id'], next(m for m in s.files if m.endswith('_JOBLOT'))
    gardener, home = s.person('Depaving_EventScript_Gardener'), s.here
    actions = [*s.walker.goBeside(gardener), 'tap|A: it blooms|A|300', *['tap|read on|B|300'] * 3, 'shot|come along|1', 'tap|yes|A|500']
    s.file = s.files[name]
    s.people, s.here = s.file['map']['object_events'], walkTest.mapId(s.engine, s.file['map']['name'])
    s.walker = Walker(s.file['blocks'], {(p['x'], p['y']) for p in s.people}, (11, 23))
    walker, foreman = s.walker, s.person('Job_EventScript_Foreman')
    actions += [f'at|at the job lot|11|23|{s.here[0]}|{s.here[1]}|600', 'tap|settle|-|60', 'shot|the job lot|1', f'poke|lay a shape the test knows|{s.varAt("VAR_TEMP_0")}|{~JOB & 0xFFFF}', *s.save(), 'shot|the shape|1',
                *walker.goBeside(foreman), 'tap|A: a job|A|300', 'tap|read on|B|300', 'shot|the offer|1', 'tap|yes|A|300', 'tap|who will help|A|300', *['tap|down the party|DOWN|20'] * slot, 'tap|Machop|A|400',
                'tap|the foreman answers|-|120', *['tap|read on|B|300'] * 3]
    left, smashed = {(k % 4, k // 4): [(3 + k % 4*4 + i, 4 + k // 4*4 + j) for j in range(4) for i in range(4)] for k in range(16) if JOB >> k & 1}, 0
    while left:
        actions += [*walker.goBeside(*(c for cells in left.values() for c in cells)), s.follows('Machop')]
        i, j = WAYS[walker.way]
        at = next(k for k, cells in left.items() if (walker.at[0] + i, walker.at[1] + j) in cells)
        del left[at]
        k = at[1]*4 + at[0]
        smashed |= 1 << k
        actions += [f'tap|A on pavement {k}|A|4', s.var(f'square {k} smashed', 'VAR_TEMP_5', smashed), 'tap|the helper steps back|-|160', f'tap|A on soil {k}|A|4',
                    s.var(f'square {k} planted', 'VAR_TEMP_0', ~JOB & 0xFFFF | smashed), 'tap|settle|-|60', f'shot|square {k} done|1']
    actions += [s.var('the run is over', 'VAR_TEMP_6', 0xFFFE), 'tap|settle|-|200', 'shot|planted|1', 'tap|read on|B|300', 'shot|the pay|1', *['tap|read on|B|300'] * 3, *walker.goBeside(foreman), 'tap|A: another one|A|300',
                'tap|read on|B|300', 'shot|another one|1', 'tap|yes|A|300', s.var('all paved again', 'VAR_TEMP_5', 0), 'shot|a new shape|60', 'tap|who will help|A|300', 'tap|nobody|B|400', *['tap|read on|B|300'] * 3]
    walker.people |= {(x, y) for y in range(4, 20) for x in range(3, 19)}
    out = [(p['x'], p['y']) for p in s.file['map']['coord_events']]
    actions += walker.goBeside(*out)
    s.file, s.here = s.files[town], home
    x, y = next((gardener[0] + i, gardener[1] + j) for i, j in ((0, 1), (0, -1), (-1, 0), (1, 0)) if s.file['blocks']['collision'][gardener[1] + j][gardener[0] + i] == 0 and s.file['blocks']['elevation'][gardener[1] + j][gardener[0] + i] == 3)
    return actions + [f'go|back to the town|{walker.way}|{x}|{y}|{home[0]}|{home[1]}|600', 'tap|settle|-|60', 'shot|the park|1']


def main():
    s = Scene(__doc__, PACKAGE, ['SPECIES_SCYTHER', 'SPECIES_PONYTA', 'SPECIES_GEODUDE', 'SPECIES_MACHOP', 'SPECIES_PSYDUCK', 'SPECIES_KRABBY', 'SPECIES_ARON', 'SPECIES_GRIMER', 'SPECIES_SANDSHREW', 'SPECIES_BUIZEL', 'SPECIES_WAILMER', 'SPECIES_HORSEA', 'SPECIES_ODDISH', 'SPECIES_SWINUB', 'SPECIES_TENTACOOL'], 'playtest')
    ok = [play(s) for name, play in (('first', playFirst), ('lake', playLake), ('sewer', playSewer), ('shore', playShore), ('river', playRiver), ('ocean', playOcean), ('deep', playDeep), ('shrub', playShrub), ('marsh', playMarsh), ('flat', playFlat), ('grove', playGrove), ('pools', playPools), ('dens', playDens), ('nests', playNests), ('hold', playHold)) if s.only in (None, name)]
    sys.exit(0 if all(ok) else 1)


if __name__ == '__main__':
    main()
