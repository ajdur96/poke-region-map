"""The raided nests in the snow (engine/restorationTasks, T6), played in a region that has them: trackAll is part of playtestTest.py."""
from taskScene import WAYS

SCENT = 2           # tiles from the end of a trail at which its intruder jumps up (src/restoration_tasks.c)


def along(corners):
    """Every tile of a trail, in order (overworld/solver/tracks.js)."""
    on = [corners[0]]
    for x, y in corners[1:]:
        while on[-1] != (x, y):
            i, j = on[-1]
            on.append((i + (x > i) - (x < i), j + (y > j) - (y < j)))
    return on


def trackAll(s, n, helper, slot=2):
    """The whole task, with the nth of the test build's Pokemon; slot: its place in the party. Along every trail, with a save after the first."""
    walker, asker = s.walker, s.person('Nests_EventScript_Ranger')
    corners = [p for p in s.people if p['flag'] == 'FLAG_TEMP_1F']
    trails = [along([(p['x'], p['y']) for p in corners if p['trainer_sight_or_berry_tree_id'] == str(k)]) for k in range(3)]
    nest = s.person('Nests_EventScript_Nest')
    assert all(len(t) > 12 for t in trails), trails
    walker.people -= {tuple(at) for t in trails for at in t}
    followed = lambda what, bits: s.var(what, 'VAR_UNUSED_0x40F9', bits)      # noqa: E731
    sniff = lambda what: [f'tap|turn to the helper|{dict(UP="DOWN", DOWN="UP", LEFT="RIGHT", RIGHT="LEFT")[walker.way]}|18', 'tap|A: which way|A|300', f'shot|{what}|1', *['tap|read on|B|200'] * 2]      # noqa: E731

    def go(to):
        """Onto a tile."""
        steps = walker.goBeside(to)
        i, j = WAYS[walker.way]
        walker.at = walker.at[0] + i, walker.at[1] + j
        assert walker.at == tuple(to)
        return [*[a for a in steps if not a.startswith('tap')], f'step|{walker.way.lower()}|{walker.way}|{walker.at[0]}|{walker.at[1]}']
    actions = [*s.catch(n), *walker.goBeside(asker), 'tap|A: will you help|A|300', 'tap|read on|B|300', 'shot|the question|1', 'tap|yes|A|200', 'tap|who will track|A|300', *['tap|down the party|DOWN|20'] * slot,
               'shot|the party|1', f'tap|{helper}|A|400', 'tap|he answers|-|120', 'shot|the task starts|1', *['tap|read on|B|300'] * 6]
    bits = 0
    for k, trail in enumerate(trails):
        end = trail[-1]
        if k == 1:
            walker.way = walker.way or 'DOWN'
            actions += [*go((walker.at[0] + 1, walker.at[1]) if walker.free(walker.at[0] + 1, walker.at[1]) else (walker.at[0] - 1, walker.at[1])), *sniff('off the trail')]
        actions += [*go(trail[0]), s.follows(helper)]
        for i, at in enumerate(trail[1:], 1):
            actions += go(at)
            if i == 5:
                actions += ['shot|prints ahead|1', *sniff('on the trail')]
            if max(abs(at[0] - end[0]), abs(at[1] - end[1])) <= SCENT:
                break
        bits |= 1 << k
        actions += [s.unrestored, 'tap|there|-|200', f'shot|intruder {k}|1', 'tap|read on|B|200', 'tap|it runs|-|120', f'shot|it is gone {k}|1']
        if k < 2:
            actions += [*['tap|read on|B|200'] * 2, followed(f'trail {k} counts', bits)]
        if k == 0:
            actions += [*s.save(), followed('still counts', bits), 'shot|after the save|1']
    actions += ['tap|wings|B|500', 'shot|the birds are back|1', 'tap|read on|B|300', *s.restored, 'shot|restored|1', *['tap|read on|B|300'] * 8, *walker.goBeside(asker), 'tap|A: hot chocolate|A|300', 'shot|he is glad|1', *['tap|read on|B|300'] * 2]
    return actions + [*s.save(), *go((nest[0] + 1, nest[1] + 3)), 'tap|settle|-|60', 'shot|the nests|1']
