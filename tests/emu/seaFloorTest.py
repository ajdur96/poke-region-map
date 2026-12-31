"""The lost traps on the deep sea floor (engine/restorationTasks, M3), played in a region that has a dive spot: seaFloor.openAll is part of playtestTest.py."""
from taskScene import WAYS

TRAP, WEEDS = 'OBJ_EVENT_GFX_LOST_TRAP', {641: 681, 513: 512}         # seaweed, and the sand it grows on (src/restoration_tasks.c)


def dive(s):
    """Down through the dive spot of the map the player surfs on, by the player's own Dive."""
    walker, seabed = s.walker, next(e['map'] for e in s.file['map']['connections'] if e['direction'] == 'dive')
    door = next(q['landmark']['door'] for q in s.squares if q['map'] == s.file['map']['id'])
    (x0, y0), (x1, y1) = door, (door[0] + 1, door[1] + 1)        # the middle of the patch (overworld/solver/diveSpot.js)
    walker.people |= {(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)}
    actions = walker.goBeside(*[(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)])
    walker.people -= {(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)}
    i, j = WAYS[walker.way]
    x, y = walker.at[0] + i, walker.at[1] + j
    actions += [f'step|onto the deep water|{walker.way}|{x}|{y}', 'shot|over the deep water|1', 'tap|B: dive?|B|200', 'tap|yes|A|300', *['tap|used DIVE|A|100'] * 2]
    s.enter(seabed, (x, y))
    s.walker.on = 3
    return [*actions, f'at|on the sea floor|{x}|{y}|{s.here[0]}|{s.here[1]}|1200', 'tap|settle|-|100', 'shot|on the sea floor|1']


def openAll(s, n, helper, slot=2):
    """The whole task, with the nth of the test build's Pokemon; slot: its place in the party."""
    walker, tiles = s.walker, s.file['blocks']['metatile']
    traps = {int(p['flag'][-2:], 16) - 0x19: (p['x'], p['y']) for p in s.people if p['graphics_id'] == TRAP}
    assert len(traps) >= 3 and all(tiles[y + j][x + i] in WEEDS for x, y in traps.values() for i in (-1, 0, 1) for j in (-1, 0, 1)), traps
    there = lambda k, value: f'flag|trap {k} is {"shut" if value else "open"}|{s.c["FLAG_TEMP_19"] + k}|{int(not value)}|-|400'      # noqa: E731
    first = traps[0]
    actions = [*walker.goBeside(first), *s.catch(n), *[there(k, True) for k in traps], *walker.goBeside(first), 'shot|a trap in the dark|20',     # saved off the light sand, where B asks to surface
               'tap|A: a trap|A|300', 'shot|something is stuck|1', *['tap|read on|B|300'] * 2, 'shot|the question|1', 'tap|yes|A|200',
               'tap|who will help|A|300', *['tap|down the party|DOWN|20'] * slot, 'shot|the party|1', f'tap|{helper}|A|400', 'tap|it swims along|-|120', 'shot|the task starts|1', *['tap|read on|B|300'] * 3]
    done, left = 0, dict(traps)
    while left:
        actions += walker.goBeside(*left.values())
        i, j = WAYS[walker.way]
        k = next(k for k, at in left.items() if at == (walker.at[0] + i, walker.at[1] + j))
        if done:
            actions += [s.follows(helper), f'shot|beside trap {k}|1']
        left.pop(k)
        done |= 1 << k
        actions += [s.unrestored, f'tap|A on trap {k}|A|50', f'shot|trap {k} comes open|1', 'tap|free|-|150', f'shot|trap {k} is open|1', 'tap|read on|B|60', f'shot|it swims off {k}|1', there(k, False), 'tap|the mud settles|-|200', f'shot|seaweed {k}|1']
        if left:
            actions.append(s.var(f'trap {k} counts', 'VAR_UNUSED_0x40F9', done))
        walker.people -= {traps[k]}
        if len(left) == 2:      # round to the helper behind
            back = {'UP': 'DOWN', 'DOWN': 'UP', 'LEFT': 'RIGHT', 'RIGHT': 'LEFT'}[walker.way]
            actions += [f'tap|turn to the helper|{back}|18', 'shot|facing the helper|1', 'tap|A: where?|A|300', 'shot|it feels something|1', *['tap|read on|B|200'] * 2]
            walker.way = back
        if len(left) == 1:
            actions += [*s.save(), s.var('still open', 'VAR_UNUSED_0x40F9', done), *[there(k, k in left) for k in traps], 'shot|after the save|1']
    return actions + [*s.restored, 'shot|restored|60', *['tap|read on|B|300'] * 8, 'shot|the clear sea floor|1', *s.save(), *[there(k, False) for k in traps], 'shot|clear after the save|1']
