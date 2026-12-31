"""The rings of rocks of a built-up shoreline (engine/restorationTasks, MT3), played in a region that has one: closeAll is part of playtestTest.py."""
import collections

from taskScene import WAYS

SIDE, SHOVE, TIDE, GAPS = 4, 2, 60, [(1, 0), (3, 1), (0, 2)]        # overworld/solver/rings.js; the steps a tide takes (src/restoration_tasks.c)
STONE, SETTLER = 'OBJ_EVENT_GFX_PUSHABLE_BOULDER', 'OBJ_EVENT_GFX_VAR_'


def closeAll(s, n, helper, slot=2):
    """The whole task, with the nth of the test build's Pokemon; slot: its place in the party. One ring for the first tide, the others for the next."""
    walker, asker, b = s.walker, s.person('Pools_EventScript_Woman'), s.file['blocks']
    number = lambda p, first: int(p['flag'][-2:], 16) - first      # noqa: E731
    homes = {number(p, 0x19): (p['x'], p['y']) for p in s.people if p['graphics_id'] == STONE}
    rings = {number(p, 0x1C): (p['x'] - 1, p['y'] - 1) for p in s.people if p['graphics_id'].startswith(SETTLER)}
    gaps = {k: (x + GAPS[k][0], y + GAPS[k][1]) for k, (x, y) in rings.items()}
    inRing = {(x + i, y + j) for x, y in rings.values() for i in range(SIDE) for j in range(SIDE)}
    assert len(homes) == len(rings) >= 2 and all(b['metatile'][y][x] == 224 for x, y in gaps.values()), (homes, rings)
    walker.people -= {(x + 1, y + 1) for x, y in rings.values()}

    def lies(at):
        return at not in inRing and all((x, y) in inRing or (b['collision'][y][x] == 0 and b['elevation'][y][x] == 3) for x in range(at[0] - 1, at[0] + 2) for y in range(at[1] - 1, at[1] + 2))

    def shoved(at, way, goal):
        (i, j), k = WAYS[way], 0
        if (at[0] - i, at[1] - j) in inRing | {asker}:
            return at
        while k < SHOVE and at != goal and ((at[0] + i, at[1] + j) == goal or lies((at[0] + i, at[1] + j))) and (at[0] + i, at[1] + j) not in others:
            at, k = (at[0] + i, at[1] + j), k + 1
        return at

    def route(k):
        """The shortest way to shove the kth rock into its gap."""
        came, queue = {homes[k]: []}, collections.deque([homes[k]])
        while gaps[k] not in came:
            at = queue.popleft()
            for way in WAYS:
                to = shoved(at, way, gaps[k])
                if to not in came:
                    came[to] = [*came[at], way]
                    queue.append(to)
        return came[gaps[k]]
    clock, closed, full, others = [0], 0, 0, {asker}

    def shoves(k, ways):
        """These shoves of the kth rock, from where it lies at low tide."""
        at, actions = homes[k], []
        for way in ways:
            steps = walker.goBeside(at, way=way)
            clock[0] += sum(a.startswith('step') for a in steps) if clock[0] else 0
            clock[0] = clock[0] or 1
            assert clock[0] < TIDE, 'the tide would come in between'
            walker.people.discard(at)
            at = shoved(at, way, gaps[k])
            walker.people.add(at)
            actions += [*steps, s.follows(helper), f'tap|A: shove rock {k} {way.lower()}|A|40', f'shot|rock {k} goes {way.lower()}|1', 'tap|it lies still|-|100']
        return actions
    actions = [*s.catch(n), *walker.goBeside(homes[0]), 'tap|A: a big rock|A|300', 'shot|a big rock|1', *['tap|read on|B|200'] * 2]
    actions += [*walker.goBeside(asker), 'tap|A: will you help|A|300', *['tap|read on|B|300'] * 2, 'shot|the question|1', 'tap|yes|A|200', 'tap|who will shove|A|300', *['tap|down the party|DOWN|20'] * slot,
                'shot|the party|1', f'tap|{helper}|A|400', 'tap|she answers|-|120', 'shot|the task starts|1', *['tap|read on|B|300'] * 5]
    # one ring, and one shove at the next: the tide takes that one back
    actions += [*shoves(0, route(0)), 'tap|it fits|-|60', 'shot|one ring closed|1', *['tap|read on|B|200'] * 3, s.var('a ring and a rock count', 'VAR_UNUSED_0x40F9', 0b10001)]
    actions += [*shoves(1, route(1)[:1]), 'shot|the next one|1', s.var('the tide is on its way', 'VAR_UNUSED_0x40FA', clock[0])]
    off = lambda at: all(abs(at[0] - x) + abs(at[1] - y) > 1 for x, y in homes.values())      # nobody in the way of a rock that rolls back    # noqa: E731
    spot = next((x, y) for x in range(5, 30) for y in range(5, 30) if walker.free(x, y) and walker.free(x + 1, y) and off((x, y)) and off((x + 1, y)) and 4 < abs(x - walker.at[0]) + abs(y - walker.at[1]) < 9)
    steps = walker.goBeside(spot, way='LEFT')
    clock[0] += sum(a.startswith('step') for a in steps)
    actions += steps
    way = 'LEFT'
    back = {'UP': 'DOWN', 'DOWN': 'UP', 'LEFT': 'RIGHT', 'RIGHT': 'LEFT'}
    while clock[0] < TIDE + 1:
        walker.at = tuple(a + d for a, d in zip(walker.at, WAYS[way]))
        walker.way = way
        actions += [f'step|{way.lower()}|{way}|{walker.at[0]}|{walker.at[1]}', *(['tap|turn|-|2'] if clock[0] % 8 == 0 else [])]
        clock[0], way = clock[0] + 1, back[way]
    clock[0] = 0
    walker.people = {p for p in walker.people if p not in {homes[1], *gaps.values()} and p not in {shoved(homes[1], w, gaps[1]) for w in WAYS}} | {homes[1], homes[2] if 2 in homes else homes[1], gaps[0]}
    actions += ['tap|the tide|-|60', 'shot|the tide comes|1', 'tap|read on|B|500', 'shot|somebody moves in|1', *['tap|read on|B|300'] * 4, 'shot|the first pool|1', s.var('the first ring is full', 'VAR_UNUSED_0x40F9', 0b100010001), s.unrestored, *s.save(), 'shot|after the save|1',
                f'flag|the settler shows|{s.c["FLAG_TEMP_1C"]}|0|-|10']
    for k in sorted(homes)[1:]:
        actions += [*shoves(k, route(k)), 'tap|it fits|-|60', f'shot|ring {k} closed|1']
        if k != max(homes):
            actions += ['tap|read on|B|200'] * 3
    return actions + ['tap|the tide|B|500', 'shot|the last ones move in|1', 'tap|read on|B|300', *s.restored, 'shot|restored|1', *['tap|read on|B|300'] * 8, 'shot|the pools|1', *walker.goBeside(asker), 'tap|A: they look back|A|300', 'shot|she is glad|1',
                      *['tap|read on|B|300'] * 2, *s.save(), 'shot|the pools after the save|1', *walker.goBeside(gaps[0]), 'shot|the first pool after all|1']
