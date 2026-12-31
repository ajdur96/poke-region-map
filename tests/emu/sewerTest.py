"""The clogged sewer (engine/restorationTasks), played from start to end by playtestTest.py: a Pokemon caught in the sewer soaks up the murk, patch by patch, and the player
pulls out the junk that was stuck in it. Which patch a tile belongs to is worked out here once more, so the test also holds the game to its rule."""
from taskScene import WAYS

DRY = range(0x3D0, 0x3D4)       # engine/restorationTasks/murkTiles.json


def drainAll(s, n, helper, slot=2):
    """The whole task, with the nth of the test build's Pokemon; slot: its place in the party."""
    walker, tiles = s.walker, s.file['blocks']['metatile']
    worker, junk = s.person('Murk_EventScript_Worker'), [(p['x'], p['y']) for p in s.people if p['script'] == 'Murk_EventScript_Junk']
    patches = {}
    for y, row in enumerate(tiles):
        for x, tile in enumerate(row):
            if tile in DRY:
                patches.setdefault(min(range(len(junk)), key=lambda k: abs(junk[k][0] - x) + abs(junk[k][1] - y)), set()).add((x, y))
    walker.people |= {c for cells in patches.values() for c in cells}
    there = lambda k, value: f'flag|junk {k} is {"there" if value else "not there"}|{s.c["FLAG_TEMP_19"] + k}|{int(not value)}|-|300'      # noqa: E731
    actions = [*s.catch(n), *(there(k, True) for k in range(len(junk))), *walker.goBeside(*(c for cells in patches.values() for c in cells)), 'shot|the murk|20', 'tap|A: too deep|A|200',
               'shot|nobody to soak it up|1', 'tap|read on|B|200', *walker.goBeside(worker), 'tap|A: will you help|A|300', *['tap|read on|B|300'] * 2, 'shot|the question|1', 'tap|yes|A|200', 'tap|who will help|A|300',
               *['tap|down the party|DOWN|20'] * slot, 'shot|the party|1', f'tap|{helper}|A|400', 'tap|the worker answers|-|120', 'shot|the task starts|1', *['tap|read on|B|300'] * 2]
    soaked, pulled = 0, 0
    while patches:
        actions += [*walker.goBeside(*(c for cells in patches.values() for c in cells)), s.follows(helper)]
        i, j = WAYS[walker.way]
        k = next(k for k, cells in patches.items() if (walker.at[0] + i, walker.at[1] + j) in cells)
        cells = patches.pop(k)
        soaked |= 1 << k
        actions += [f'tap|A on the murk of junk {k}|A|60', f'shot|patch {k} goes|1', 'tap|the helper steps back|-|160', s.var(f'patch {k} soaked up', 'VAR_UNUSED_0x40F9', soaked), f'shot|patch {k} gone|1']
        if soaked & soaked - 1 == 0:        # after the first: the ground is dry for good, and the junk still there
            actions += [*s.save(), s.var('still soaked up', 'VAR_UNUSED_0x40F9', soaked), there(k, True), 'shot|after the save|1']
        walker.people -= cells - {junk[k]}
        actions += walker.goBeside(junk[k])
        if not patches:
            actions.append(s.unrestored)
        walker.people.discard(junk[k])
        pulled |= 1 << k
        actions += [f'tap|A on junk {k}|A|200', f'shot|junk {k} out|1', *([] if not patches else [s.var(f'junk {k} pulled out', 'VAR_UNUSED_0x40FA', pulled), there(k, False), 'tap|read on|B|200'])]
    actions += ['tap|read on|B|300', *s.restored, 'shot|restored|60', *['tap|read on|B|300'] * 6, *s.save(), *(there(k, False) for k in range(len(junk))), 'shot|dry after the save|1',
                *walker.goBeside(worker), 'tap|A: happy|A|300', 'shot|the worker is happy|1', *['tap|read on|B|300'] * 3]
    return actions
