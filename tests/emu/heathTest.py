"""The buried seeds of a shrubland (engine/restorationTasks, T3), played in a region that has them: digAll is part of playtestTest.py."""
from meadowTest import sideAt
from taskScene import WAYS

MOUND, HEATH = 'OBJ_EVENT_GFX_SEED_MOUND', (0x39E, 0x39F)


def digAll(s, n, helper, slot=2):
    """The whole task, with the nth of the test build's Pokemon; slot: its place in the party. The first seeds are planted at once, the others together."""
    walker, asker = s.walker, s.person('Heath_EventScript_OldWoman')
    mounds = {int(p['flag'][-2:], 16) - 0x19: (p['x'], p['y']) for p in s.people if p['graphics_id'] == MOUND}
    cells = [(x, y) for y, row in enumerate(s.file['blocks']['metatile']) for x, tile in enumerate(row) if tile in HEATH]
    left, top, w, h = cells[0][0], cells[0][1], cells[-1][0] - cells[0][0] + 1, cells[-1][1] - cells[0][1] + 1
    beds = {}
    for x, y in cells:
        across, count = sideAt(x - left, w)
        beds.setdefault(sideAt(y - top, h)[0]*count + across, []).append((x, y))
    assert len(mounds) == len(beds) == 4 and len(cells) == w*h, (mounds, beds)
    there = lambda k, value: f'flag|mound {k} is {"there" if value else "dug up"}|{s.c["FLAG_TEMP_19"] + k}|{int(not value)}|-|400'      # noqa: E731
    dug = planted = 0

    def plant():
        nonlocal planted
        steps = walker.goBeside(*(c for bed in beds.values() for c in bed))
        i, j = WAYS[walker.way]
        k = next(k for k, bed in beds.items() if (walker.at[0] + i, walker.at[1] + j) in bed)
        del beds[k]
        planted |= 1 << k
        steps += [s.unrestored, f'tap|A on bed {k}|A|60', f'shot|bed {k} planted|1']
        return steps + ([s.var(f'bed {k} counts', 'VAR_UNUSED_0x40FA', planted)] if beds else [])

    actions = [*s.catch(n), *[there(k, True) for k in mounds], *walker.goBeside(cells[0]), 'tap|A: bare ground|A|300', 'shot|bare ground|1', *['tap|read on|B|200'] * 2,
               *walker.goBeside(asker), 'tap|A: will you help|A|300', *['tap|read on|B|300'] * 2, 'shot|the question|1', 'tap|yes|A|200', 'tap|who will dig|A|300', *['tap|down the party|DOWN|20'] * slot, 'shot|the party|1',
               f'tap|{helper}|A|400', 'tap|she answers|-|120', 'shot|the task starts|1', *['tap|read on|B|300'] * 7]
    left = dict(mounds)
    while left:
        actions += walker.goBeside(*left.values())
        i, j = WAYS[walker.way]
        k = next(k for k, at in left.items() if at == (walker.at[0] + i, walker.at[1] + j))
        left.pop(k)
        dug |= 1 << k
        actions += [s.follows(helper), f'shot|beside mound {k}|1', f'tap|A on mound {k}|A|30', f'shot|digging {k}|1', 'tap|dug|-|150', f'shot|seeds {k}|1', *['tap|read on|B|200'] * 2, there(k, False), s.var(f'mound {k} counts', 'VAR_UNUSED_0x40F9', dug)]
        walker.people -= {mounds[k]}
        if len(left) == 3:
            back = {'UP': 'DOWN', 'DOWN': 'UP', 'LEFT': 'RIGHT', 'RIGHT': 'LEFT'}[walker.way]
            actions += [f'tap|turn to the helper|{back}|18', 'tap|A: where?|A|300', 'shot|it smells seeds|1', *['tap|read on|B|200'] * 2]
            walker.way = back
            actions += [*plant(), 'tap|A: no seeds left|A|300', 'shot|no seeds left|1', *['tap|read on|B|200'] * 2]
        if len(left) == 1:
            actions += [*s.save(), s.var('still dug', 'VAR_UNUSED_0x40F9', dug), s.var('still planted', 'VAR_UNUSED_0x40FA', planted), *[there(k, k in left) for k in mounds], 'shot|after the save|1']
    while beds:
        actions += plant()
    return actions + [*s.restored, 'tap|it blooms|-|200', 'shot|restored|1', *['tap|read on|B|300'] * 8, *walker.goBeside(asker), 'tap|A: look at it|A|300', 'shot|she is glad|1', *['tap|read on|B|300'] * 2, *s.save(), *[there(k, False) for k in mounds], 'shot|the heath after the save|1']
