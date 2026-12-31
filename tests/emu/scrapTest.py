"""The mine full of scrap (engine/restorationTasks), played from start to end by playtestTest.py: a Pokemon caught in the mine shoves the heaps into the pit, one shove at a
time, and scrap eaters come and clean it out. How far a heap slides is worked out here once more, so the test also holds the game to its rule."""
import collections

from taskScene import WAYS

FLOOR, MARKS, PIT, SHOVE = 795, range(0x3F5, 0x3F9), 0x3F8, 2      # engine/restorationTasks/scrapTiles.json; src/restoration_tasks.c


def shove(at, way, lie, pit, others=()):
    """Where a heap ends up when the helper shoves it, the player facing way."""
    i, j = WAYS[way]
    for _ in range(SHOVE):
        to = at[0] + i, at[1] + j
        if at in pit or to not in lie | pit or to in others:
            break
        at = to
    return at


def plan(at, lie, pit, others, free):
    """The sides to shove it from, on the shortest way into the pit."""
    came, queue = {at: None}, collections.deque([at])
    while queue:
        c = queue.popleft()
        if c in pit:
            ways = []
            while came[c]:
                c, way = came[c]
                ways.append(way)
            return ways[::-1]
        for way, (i, j) in WAYS.items():
            to = shove(c, way, lie, pit, others)
            if to not in came and free(c[0] - i, c[1] - j):
                came[to] = c, way
                queue.append(to)


def gatherAll(s, n, helper, slot=2):
    """The whole task, with the nth of the test build's Pokemon; slot: its place in the party."""
    walker, blocks = s.walker, s.file['blocks']
    walker.climbs = True
    tiles, w, h = blocks['metatile'], len(blocks['metatile'][0]), len(blocks['metatile'])
    ground = {(x, y) for y in range(h) for x in range(w) if (tiles[y][x] == FLOOR or tiles[y][x] in MARKS) and not blocks['collision'][y][x] and blocks['elevation'][y][x] == 3}
    pit = {(x, y) for x, y in ground if tiles[y][x] == PIT}
    lie = {(x, y) for x, y in ground if all((x + i, y + j) in ground for i in (-1, 0, 1) for j in (-1, 0, 1))} - pit
    for x, y in pit:            # the layout holds the ground under it
        blocks['collision'][y][x] = 1
    miner, heaps = s.person('Scrap_EventScript_Miner'), [(p['x'], p['y']) for p in s.people if p['script'] == 'Scrap_EventScript_Heap']
    eaters = [(p['x'], p['y']) for p in s.people if p['script'] == 'HollowLogs_EventScript_Newcomer']
    there = lambda what, flag, k, value: f'flag|{what} {k} is {"there" if value else "not there"}|{s.c[flag] + k}|{int(not value)}|-|300'      # noqa: E731
    actions = [*s.catch(n), *(there('heap', 'FLAG_TEMP_1C', k, True) for k in range(3)), *(there('eater', 'FLAG_TEMP_19', k, False) for k in range(3)), *walker.goBeside(heaps[0]), 'shot|the heap|20', 'tap|A: too heavy|A|200',
               'shot|nobody to shove it|1', *['tap|read on|B|200'] * 2, *walker.goBeside(miner), 'tap|A: will you help|A|300', *['tap|read on|B|300'] * 4, 'shot|the question|1', 'tap|yes|A|200', 'tap|who will help|A|300',
               *['tap|down the party|DOWN|20'] * slot, 'shot|the party|1', f'tap|{helper}|A|400', 'tap|the miner answers|-|120', 'shot|the task starts|1', *['tap|read on|B|300'] * 5]
    lies = {c for c in heaps[1:]}        # out and in again: a heap that was shoved is back where it lay, or the rest wouldn't work
    way = next(way for way, (i, j) in WAYS.items() if shove(heaps[0], way, lie, pit, lies) not in pit | {heaps[0]} and walker.free(heaps[0][0] - i, heaps[0][1] - j))
    actions += [*walker.goBeside(heaps[0], way=way), 'tap|a shove for nothing|A|60', 'tap|it stops|-|160', 'shot|it lies elsewhere|1']
    walker.people = walker.people - {heaps[0]} | {shove(heaps[0], way, lie, pit, lies)}
    floor = s.file['map']['id']
    actions += s.warp()
    actions += [*s.warp(next(n for n, w in enumerate(s.file['map']['warp_events']) if w['dest_map'] == floor)), 'shot|it is back|1']
    walker = s.walker
    walker.climbs = True
    done, left, stuck = 0, dict(enumerate(heaps)), False
    while left:
        for k in sorted(left, key=lambda k: abs(left[k][0] - walker.at[0]) + abs(left[k][1] - walker.at[1])):     # the nearest that another one isn't in the way of
            others = {c for m, c in left.items() if m != k}
            ways = plan(left[k], lie, pit, others, lambda x, y, own=left[k]: (x, y) == own or walker.free(x, y))
            if ways:
                break
        if not stuck:           # once where it can't go: against the edge of its room
            for way, (i, j) in WAYS.items():
                at = left[k]
                if shove(at, way, lie, pit, others) == at and walker.free(at[0] - i, at[1] - j):
                    actions += [*walker.goBeside(at, way=way), f'tap|A on heap {k}, no room|A|300', 'shot|no room|1', *['tap|read on|B|300'] * 2]
                    stuck = True
                    break
        for turn, way in enumerate(ways, 1):
            at = left[k]
            actions += [*walker.goBeside(at, way=way), s.follows(helper)]
            to = shove(at, way, lie, pit, others)
            if to in pit and len(left) == 1:
                actions.append(s.unrestored)
            actions += [f'tap|shove {turn} of heap {k}|A|60', f'shot|heap {k} slides|1', 'tap|it stops|-|160']
            walker.people.discard(at)
            left[k] = to
            if to not in pit:
                walker.people.add(to)
        del left[k]
        done |= 1 << k
        actions += [s.var(f'heap {k} gathered', 'VAR_UNUSED_0x40F9', done), 'tap|settle|-|100', f'shot|heap {k} in the pit|1', *(['tap|read on|B|300'] * 2 if left else [])]
        if len(left) == 2:
            actions += [*s.save(), s.var('still gathered', 'VAR_UNUSED_0x40F9', done), there('heap', 'FLAG_TEMP_1C', k, False), 'shot|after the save|1']
    for x, y in pit:
        blocks['collision'][y][x] = 0
    actions += [*['tap|read on|B|300'] * 3, 'shot|the eaters come|1', 'tap|read on|B|100', 'shot|they eat|1', *s.restored, 'shot|restored|60', *['tap|read on|B|300'] * 6, *(there('eater', 'FLAG_TEMP_19', k, True) for k in range(3)),
                *walker.goBeside(*eaters), 'shot|the eaters|20', 'tap|A: at home|A|200', 'shot|at home|1', *['tap|close|B|200'] * 2, *s.save(), *(there('eater', 'FLAG_TEMP_19', k, True) for k in range(3)),
                *(there('heap', 'FLAG_TEMP_1C', k, False) for k in range(3)), 'shot|clean after the save|1', *walker.goBeside(miner), 'tap|A: happy|A|300', 'shot|the miner is happy|1', *['tap|read on|B|300'] * 4]
    return actions
