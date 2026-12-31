"""The bare clearing of a tropical forest (engine/restorationTasks, T1), played in a region that has one: plantAll is part of playtestTest.py."""
from taskScene import WAYS

YOUNG = (0x399, 0x39A)           # the young trees (overworld/solver/groves.js)


def plantAll(s, n, helper, slot=2):
    """The whole task, with the nth of the test build's Pokemon; slot: its place in the party. Up and down the clearing, a save halfway."""
    walker, asker = s.walker, s.person('Grove_EventScript_Botanist')
    cells = [(x, y) for y, row in enumerate(s.file['blocks']['metatile']) for x, tile in enumerate(row) if tile in YOUNG]
    left, top, w, h = cells[0][0], cells[0][1], cells[-1][0] - cells[0][0] + 1, cells[-1][1] - cells[0][1] + 1
    assert len(cells) == w*h <= 32, cells
    grown = set()

    def grows(at):
        grown.add((at[1] - top)*w + at[0] - left)
        return s.var(f'{len(grown)} saplings', 'VAR_UNUSED_0x40F9', sum(1 << k for k in grown if k < 16)) if (at[1] - top)*w + at[0] - left < 16 else \
            s.var(f'{len(grown)} saplings', 'VAR_UNUSED_0x40FA', sum(1 << k - 16 for k in grown if k > 15))

    def step(way):
        """One step on; the helper goes where the player was."""
        was, (i, j) = walker.at, WAYS[way]
        walker.at, walker.way = (was[0] + i, was[1] + j), way
        return [f'step|{way.lower()}|{way}|{walker.at[0]}|{walker.at[1]}']
    actions = [*s.catch(n), *walker.goBeside(asker), 'tap|A: will you help|A|300', *['tap|read on|B|300'] * 2, 'shot|the question|1']
    actions += ['tap|yes|A|200', 'tap|who will walk|A|300', *['tap|down the party|DOWN|20'] * slot, 'shot|the party|1', f'tap|{helper}|A|400', 'tap|he answers|-|120', 'shot|the task starts|1', *['tap|read on|B|300'] * 4]
    outside = (left - 1, top)                       # in from the west, on the first row
    walker.people |= set(cells)
    steps = walker.goBeside((left, top), way='RIGHT')
    walker.people -= set(cells)
    assert walker.at == outside
    actions += steps
    path = [('RIGHT' if y % 2 == 0 else 'LEFT', 'DOWN')[k // (w - 1)] for y in range(h) for k in range(w)]        # along each row, then down
    actions += [*step('RIGHT'), s.follows(helper)]
    for k, way in enumerate(path):
        at = walker.at
        last = k == len(path) - 1
        if last:
            actions += [s.unrestored, 'shot|the last bare spot|1']
        actions += step(way)
        if last:
            break
        actions += [grows(at)] if k < 3 or k % 6 == 0 else grows(at) and []
        if k == w + 1:
            actions += ['tap|settle|-|30', 'shot|saplings|1', f'tap|turn to the helper|{dict(UP="DOWN", DOWN="UP", LEFT="RIGHT", RIGHT="LEFT")[way]}|18', 'tap|A: how many|A|300', 'shot|bare spots left|1', *['tap|read on|B|200'] * 2]
        if k == len(path)//2:
            actions += [*s.save(), 'shot|after the save|1']
    return actions + [*s.restored, 'tap|all grown|-|200', 'shot|restored|1', *['tap|read on|B|300'] * 8, 'shot|young trees|1', *walker.goBeside(asker), 'tap|A: giants|A|300', 'shot|he is glad|1', *['tap|read on|B|300'] * 2, *s.save(), 'shot|the young trees after the save|1']
