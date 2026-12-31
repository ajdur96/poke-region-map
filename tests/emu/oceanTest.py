"""The lost net in the open ocean (engine/restorationTasks), played from start to end by playtestTest.py: the player comes on Surf, changes over to a Pokemon caught out there,
and has it bite through the net part by part; the middle one, with somebody caught in it, only goes last."""
from taskScene import WAYS

NETS, SIDE = (0x3F1, 0x3A9), 3            # engine/restorationTasks/lakeTiles.json, and reefTiles.json on the open sea; src/restoration_tasks.c


def setOut(s):
    """Onto the water by the player's own Surf, wherever the map has some."""
    blocks, walker = s.file['blocks'], s.walker
    actions = [*walker.goBeside(*[(x, y) for y, row in enumerate(blocks['elevation']) for x, e in enumerate(row) if e == 1 and not blocks['collision'][y][x]]), 'tap|A: deep blue water|A|300', 'tap|surf?|A|200', 'tap|yes|A|400']
    i, j = WAYS[walker.way]
    walker.at, walker.on = (walker.at[0] + i, walker.at[1] + j), 1
    return [*actions, f'at|on the water|{walker.at[0]}|{walker.at[1]}|{s.here[0]}|{s.here[1]}|300']


def cutAll(s, n, helper, slot=2):
    """The whole task, with the nth of the test build's Pokemon; slot: its place in the party."""
    walker, tiles = s.walker, s.file['blocks']['metatile']
    net = [(x, y) for y, row in enumerate(tiles) for x, tile in enumerate(row) if tile in NETS]
    (left, top), (right, bottom) = net[0], net[-1]
    parts = {}
    for x, y in net:
        parts.setdefault((y - top)*SIDE//(bottom - top + 1)*SIDE + (x - left)*SIDE//(right - left + 1), []).append((x, y))
    swimmer, middle = s.person('Ocean_EventScript_Swimmer'), SIDE*SIDE//2
    assert len(parts) == SIDE*SIDE and len(net) == (right - left + 1)*(bottom - top + 1), parts
    walker.people |= set(net)
    there = lambda value: f'flag|who is caught is {"there" if value else "gone"}|{s.c["FLAG_TEMP_1C"]}|{int(not value)}|-|300'      # noqa: E731
    at = lambda: (walker.at[0] + WAYS[walker.way][0], walker.at[1] + WAYS[walker.way][1])       # noqa: E731
    actions = [*s.catch(n), there(True), *walker.goBeside(*net), 'shot|the net|20', 'tap|A: a net|A|200', 'shot|nobody to cut it|1', *['tap|read on|B|200'] * 2,
               *walker.goBeside(swimmer), 'tap|A: will you help|A|300', *['tap|read on|B|300'] * 2, 'shot|the question|1', 'tap|yes|A|200', 'tap|who will help|A|300',
               *['tap|down the party|DOWN|20'] * slot, 'shot|the party|1', f'tap|{helper}|A|400', 'tap|the swimmer answers|-|120', 'shot|the task starts|1', *['tap|read on|B|300'] * 3, 'shot|on the helper|1']
    done, tried, sides = 0, False, dict(parts)
    core = sides.pop(middle)
    while sides:
        actions += walker.goBeside(*(c for p in sides.values() for c in p))
        k = next(k for k, p in sides.items() if at() in p)
        walker.people -= set(sides.pop(k))
        done |= 1 << k
        actions += [f'tap|A on part {k}|A|120', s.var(f'part {k} is cut', 'VAR_UNUSED_0x40F9', done), f'shot|part {k} is cut|1']
        if not tried and k % 2:         # beside the middle
            tried = True
            actions += [*walker.goBeside(*core), 'tap|A on the middle|A|200', 'shot|too tight|1', *['tap|read on|B|200'] * 2, s.var('the middle holds', 'VAR_UNUSED_0x40F9', done)]
        if len(sides) == 4:
            actions += [*s.save(), s.var('still cut', 'VAR_UNUSED_0x40F9', done), there(True), 'shot|after the save|1']
    actions += [*walker.goBeside(*core), s.unrestored, 'shot|the last part|1', 'tap|A on the middle|A|160', 'shot|free|1', 'tap|read on|B|30', 'shot|it swims off|1', 'tap|it is gone|-|200', *s.restored, 'shot|restored|60', *['tap|read on|B|300'] * 7,
                there(False), 'shot|clear water|1']
    walker.people -= set(core)
    return actions + [*walker.goBeside(swimmer), 'tap|A: happy|A|300', 'shot|the swimmer is happy|1', *['tap|read on|B|300'] * 3, *s.save(), there(False), 'shot|clear after the save|1']
