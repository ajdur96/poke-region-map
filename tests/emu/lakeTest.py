"""The muddy lake and the bitten reef (engine/restorationTasks), played from start to end by playtestTest.py: a Pokemon caught at the lake carries the player out, and the ones that
stir up the mud are chased into the net, the ones that eat the reef off the coral. The way they swim off is worked out here once more, so the test also holds the game to its rule."""
import collections

from taskScene import WAYS

MURK, NET, CHASE = 0x3EE, 0x3F1, 3      # engine/restorationTasks/lakeTiles.json; src/restoration_tasks.c
CORAL = {*range(0x3B0, 0x3B7), *range(0x3A0, 0x3A7)}       # reefTiles.json, the second on the open sea
EDGE = 7, 5
RIGHT = {'UP': 'RIGHT', 'RIGHT': 'DOWN', 'DOWN': 'LEFT', 'LEFT': 'UP'}
BACK = {'UP': 'DOWN', 'DOWN': 'UP', 'LEFT': 'RIGHT', 'RIGHT': 'LEFT'}


def chase(at, way, swim, net, others=(), reach=CHASE):
    """Where one at a tile ends up when the player startles it, facing way."""
    def run(way, most=reach):
        (i, j), (x, y), last = WAYS[way], at, at
        for _ in range(most):
            if (x, y) in net or (x + i, y + j) not in swim:
                break
            x, y = x + i, y + j
            last = last if (x, y) in others else (x, y)
        return last
    far = lambda to: abs(to[0] - at[0]) + abs(to[1] - at[1])      # noqa: E731
    if far(run(way)):
        return run(way)
    i, j = WAYS[way]
    under = run(BACK[way], reach + 1)
    if far(under) > 1 and (at[0] - i, at[1] - j) not in net:
        return under
    return max(run(RIGHT[way]), run(BACK[RIGHT[way]]), key=far)


def dives(at, d, to):
    return (to[0] - at[0])*WAYS[d][0] + (to[1] - at[1])*WAYS[d][1] < 0


def way(at, swim, net, free, dive=False, reach=CHASE):
    """The side to come from next, on the shortest chase into the net; dive: to where it dives under the player, None if it never does."""
    came, queue = {at: None}, collections.deque([at])
    while queue:
        c = queue.popleft()
        if c in net and not dive:
            while came[c][0] != at:
                c = came[c][0]
            return came[c][1]
        for d, (i, j) in WAYS.items():
            to = chase(c, d, swim, net, (), reach)
            if dive and free(c[0] - i, c[1] - j) and dives(c, d, to):
                while came[c]:
                    c, d = came[c]
                return d
            if free(c[0] - i, c[1] - j) and to not in came and c not in net:
                came[to] = c, d
                queue.append(to)


def chaseAll(s, n, helper, slot=2, reef=False):
    """The whole task, with the nth of the test build's Pokemon; slot: its place in the party. reef: the one at sea."""
    walker, blocks, reach = s.walker, s.file['blocks'], 2 if reef else CHASE
    tiles, w, h = blocks['metatile'], len(blocks['metatile'][0]), len(blocks['metatile'])
    swim = {(x, y) for y in range(EDGE[1], h - EDGE[1]) for x in range(EDGE[0], w - EDGE[0]) if tiles[y][x] in (161, 368, *range(MURK, NET + 1), *CORAL) and not blocks['collision'][y][x]}
    net = {(x, y) for x, y in swim if (tiles[y][x] not in CORAL if reef else tiles[y][x] == NET)}
    fisher, stirrers = s.person('Reef_EventScript_Sailor' if reef else 'Lake_EventScript_Fisher'), [(p['x'], p['y']) for p in s.people if p['script'] == ('Reef_EventScript_Raider' if reef else 'Lake_EventScript_Stirrer')]
    water = set(net)                    # with the shallows along the shore, but no other lake
    for x, y in (queue := list(net)):
        for i, j in WAYS.values():
            to = x + i, y + j
            if to not in water and 0 <= to[0] < w and 0 <= to[1] < h and not blocks['collision'][to[1]][to[0]] and blocks['elevation'][to[1]][to[0]] == 1:
                water.add(to)
                queue.append(to)
    shown = lambda k, value: f'flag|stirrer {k} is {"there" if value else "gone"}|{s.c["FLAG_TEMP_1C"] + k}|{int(not value)}|-|300'      # noqa: E731
    built = lambda k, value: [f'flag|builder {k} is {"there" if value else "not there"}|{s.c["FLAG_TEMP_19"] + k}|{int(not value)}|-|300'] if reef else []      # noqa: E731
    actions = [*s.catch(n), *(shown(k, True) for k in range(len(stirrers))), *walker.goBeside(fisher), 'tap|A: will you help|A|300', *['tap|read on|B|300'] * 2, 'shot|the question|1', 'tap|yes|A|200',
               'tap|who will help|A|300', *['tap|down the party|DOWN|20'] * slot, 'shot|the party|1', f'tap|{helper}|A|400', 'tap|the fisher answers|-|120', 'shot|the task starts|1', *['tap|read on|B|300'] * 6,
               *walker.goBeside(*water), s.follows(helper), 'tap|A: ride out|A|120', 'shot|ride out|1', 'tap|yes|A|400', 'shot|on the water|1']
    i, j = WAYS[walker.way]
    walker.at, walker.on = (walker.at[0] + i, walker.at[1] + j), 1
    actions.append(f'at|on the water|{walker.at[0]}|{walker.at[1]}|{s.here[0]}|{s.here[1]}|300')
    settled = set()             # the builders of a reef
    done, dived, left = 0, False, dict(enumerate(stirrers))
    walker.people |= set(stirrers)
    while left:
        k = min(left, key=lambda k: abs(left[k][0] - walker.at[0]) + abs(left[k][1] - walker.at[1]))
        for turn in range(1, 20):
            at, others = left[k], {c for m, c in left.items() if m != k} | settled
            free = lambda x, y: (x, y) in water and (x, y) not in others      # noqa: E731
            d = not dived and not reef and way(at, swim, net, free, True) or way(at, swim, net, free, reach=reach)
            actions += walker.goBeside(at, way=d)
            to = chase(at, d, swim, net, others, reach)
            dived = dived or dives(at, d, to)
            if to in net and len(left) == 1:
                actions.append(s.unrestored)
            actions += [f'tap|chase {turn} after stirrer {k}|A|20', f'shot|stirrer {k} swims off|1', 'tap|it stops|-|130']
            walker.people.discard(at)
            if to in net:
                break
            walker.people.add(to)
            left[k] = to
        del left[k]
        if reef:
            settled.add(stirrers[k])
            walker.people.add(stirrers[k])
        done |= 1 << k
        actions += [s.var(f'stirrer {k} caught', 'VAR_UNUSED_0x40F9', done), f'shot|stirrer {k} in the net|1', *(['tap|read on|B|300'] * (4 if reef else 2) if left else []), *(built(k, True) if left else [])]
        if len(left) == len(stirrers) - 1:
            actions += [*s.save(), s.var('still caught', 'VAR_UNUSED_0x40F9', done), 'shot|after the save|1']
    shore = [(x + i, y + j) for x, y in water for i, j in WAYS.values() if 0 <= y + j < h and 0 <= x + i < w and not blocks['collision'][y + j][x + i] and blocks['elevation'][y + j][x + i] == 3 and (x + i, y + j) != fisher]
    assert dived or reef, 'none of them had to dive under the player'
    actions += [*['tap|read on|B|300'] * (3 if reef else 1), *s.restored, 'shot|restored|60', *['tap|read on|B|300'] * 7, 'shot|clear water|1', *walker.goBeside(*shore)]
    (i, j), walker.on = WAYS[walker.way], 3
    walker.at = walker.at[0] + i, walker.at[1] + j
    return actions + [f'step|ashore|{walker.way}|{walker.at[0]}|{walker.at[1]}', 'tap|settle|-|60', *walker.goBeside(fisher), 'tap|A: happy|A|300', 'shot|the fisher is happy|1', *['tap|read on|B|300'] * 3,
                      *s.save(), *(shown(k, False) for k in range(len(stirrers))), *(a for k in range(len(stirrers)) for a in built(k, True)), 'shot|the end|1']
