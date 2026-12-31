"""The littered bank (engine/restorationTasks), played from start to end by playtestTest.py: the player hauls the trash off heap by heap and turns whoever is stranded under
it back into the water, and a Pokemon caught on the shore digs the buried ones out."""
from taskScene import WAYS

CLEAN = range(0x3B9, 0x3BC)     # engine/restorationTasks/shoreTiles.json


def clearAll(s, n, helper, slot=2):
    """The whole task, with the nth of the test build's Pokemon; slot: its place in the party."""
    walker, blocks = s.walker, s.file['blocks']
    asker, heaps = s.person('Shore_EventScript_Tuber'), [(p['x'], p['y']) for p in s.people if p['script'] == 'Shore_EventScript_Heap']
    assert all(any(blocks['elevation'][y + j][x + i] == 1 and not blocks['collision'][y + j][x + i] for i, j in WAYS.values()) for x, y in heaps), 'a heap away from the water'
    assert any(tile in CLEAN for row in blocks['metatile'] for tile in row), 'no litter'
    there = lambda k, value: f'flag|heap {k} is {"there" if value else "gone"}|{s.c["FLAG_TEMP_19"] + k}|{int(not value)}|-|300'      # noqa: E731
    actions = [*s.catch(n), *(there(k, True) for k in range(len(heaps))), *walker.goBeside(*heaps), 'shot|the trash|20', 'tap|A: something moves|A|200', 'shot|left alone|1', 'tap|read on|B|200',
               *walker.goBeside(asker), 'tap|A: will you help|A|300', *['tap|read on|B|300'] * 2, 'shot|the question|1', 'tap|yes|A|200', 'tap|who will help|A|300',
               *['tap|down the party|DOWN|20'] * slot, 'shot|the party|1', f'tap|{helper}|A|400', 'tap|the asker answers|-|120', 'shot|the task starts|1', *['tap|read on|B|300'] * 2]
    hauled = freed = 0
    for k, at in enumerate(heaps):
        last = k == len(heaps) - 1
        hauled |= 1 << k
        actions += [*walker.goBeside(at), f'tap|A on heap {k}|A|260', f'shot|heap {k} hauled off|1', s.var(f'heap {k} hauled off', 'VAR_UNUSED_0x40F9', hauled)]
        if k % 2:               # buried: the helper's turn
            actions += ['tap|read on|B|200']
            if k == 1:          # off and on, with only the mound left
                actions += [*s.save(), s.var('still hauled off', 'VAR_UNUSED_0x40F9', hauled), there(k, True), 'shot|after the save|1', *walker.goBeside(at)]
            actions += [s.follows(helper), f'tap|A: dig {k} out|A|60', f'shot|the helper digs {k}|1', 'tap|it is out|-|400', f'shot|{k} dug out|1']
        actions += [*([s.unrestored] if last else []), 'tap|over with it|B|22', f'shot|{k} turned over|1', 'tap|a jump|-|18', f'shot|{k} jumps|1', 'tap|gone|-|100']
        walker.people.discard(at)
        freed |= 1 << k
        if not last:
            actions += [s.var(f'{k} is free', 'VAR_UNUSED_0x40FA', freed), there(k, False), f'shot|{k} gone|1']
    return actions + ['tap|settle|-|200', *s.restored, 'shot|restored|1', *['tap|read on|B|300'] * 6, *s.save(), *(there(k, False) for k in range(len(heaps))), 'shot|clean after the save|1',
                      *walker.goBeside(asker), 'tap|A: happy|A|300', 'shot|the asker is happy|1', *['tap|read on|B|300'] * 3]
