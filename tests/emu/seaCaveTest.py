"""The silted sea cave (engine/restorationTasks), played from start to end by playtestTest.py: a Pokemon caught in the cave digs the plugs of sand out of the tide channel,
one of them out of turn, and the sea runs on to the next plug, and into the pool at the end. Where the water is comes from the game's own map, so the test sees what the
player sees."""
from taskScene import walkTest

DRY, MAP_OFFSET = 673, 7        # src/restoration_tasks.c; the map in memory has a border of so many tiles


def digAll(s, n, helper, slot=2):
    """The whole task, with the nth of the test build's Pokemon; slot: its place in the party."""
    walker, blocks = s.walker, s.file['blocks']
    old, plugs = s.person('Tide_EventScript_OldMan'), [(p['x'], p['y']) for p in s.people if p['script'] == 'Tide_EventScript_Plug']
    value = lambda name: [int(v) for v in next(line for line in s.file['scripts'].splitlines() if name in line).split(', ')[1].replace(' * 256', '').split(' + ')]      # noqa: E731
    (x0, y0), (x1, y1), (poolX, poolY), (w, h) = (value(name) for name in ('VAR_TIDE_FROM', 'VAR_TIDE_TO', 'VAR_TIDE_POOL', 'VAR_TIDE_SIZE'))
    way = [(x0, y) for y in range(y0, y1, 1 if y1 > y0 else -1)] + [(x, y1) for x in range(x0, x1, 1 if x1 > x0 else -1)] + [(x1, y1)]
    middle, grid = (poolX + w // 2, poolY + h // 2), walkTest.symbolAddress(s.engine, 'sBackupMapData')
    wide = len(blocks['metatile'][0]) + 2 * MAP_OFFSET + 1

    def tile(what, at, wet):
        x, y = at
        value = (blocks['metatile'][y][x] | blocks['collision'][y][x] << 10 | blocks['elevation'][y][x] << 12) if wet else DRY | 3 << 12
        return f'mem|{what} is {"wet" if wet else "dry"}|{grid + 2 * ((y + MAP_OFFSET) * wide + x + MAP_OFFSET)}|0|{value.to_bytes(2, "little").hex()}|-|300'

    def tide(left):
        """The water stands at the first plug that is left."""
        reach = min((way.index(p) for p in left), default=len(way))
        return [tile(f'channel {k}', at, k < reach) for k, at in enumerate(way) if k in (0, reach - 1, reach)] + [tile('the pool', middle, not left)]
    there = lambda k, value: f'flag|plug {k} is {"there" if value else "not there"}|{s.c["FLAG_TEMP_19"] + k}|{int(not value)}|-|300'      # noqa: E731
    actions = [*s.catch(n), *(there(k, True) for k in range(len(plugs))), *tide(plugs), *walker.goBeside(plugs[0]), 'shot|the plug|20', 'tap|A: packed tight|A|200', 'shot|nobody to dig it out|1', 'tap|read on|B|200',
               *walker.goBeside(old), 'tap|A: will you help|A|300', *['tap|read on|B|300'] * 2, 'shot|the question|1', 'tap|yes|A|200', 'tap|who will help|A|300',
               *['tap|down the party|DOWN|20'] * slot, 'shot|the party|1', f'tap|{helper}|A|400', 'tap|the old man answers|-|120', 'shot|the task starts|1', *['tap|read on|B|300'] * 2]
    left, done = dict(enumerate(plugs)), 0
    for turn, k in enumerate([0, 2, 1, *range(3, len(plugs))]):     # the third before the second: the water waits, then runs past both
        at = left.pop(k)
        actions += [*walker.goBeside(at), s.follows(helper)]
        if not left:
            actions.append(s.unrestored)
        done |= 1 << k
        actions += [f'tap|A on plug {k}|A|60', f'shot|plug {k} goes|1', 'tap|the water runs on|-|260', f'shot|plug {k} gone|1', *tide(left.values())]
        walker.people.discard(at)
        if left:
            actions += [s.var(f'plug {k} dug out', 'VAR_UNUSED_0x40F9', done), there(k, False)]
        if turn == 1:
            actions += [*s.save(), s.var('still dug out', 'VAR_UNUSED_0x40F9', done), *tide(left.values()), 'shot|after the save|1']
    actions += [*s.restored, 'shot|the tide is in|1', *['tap|read on|B|300'] * 6, *s.save(), *tide([]), *(there(k, False) for k in range(len(plugs))), 'shot|still in after the save|1',
                *walker.goBeside(*((x, y) for y in range(poolY, poolY + h) for x in range(poolX, poolX + w) if blocks['elevation'][y][x] == 1)), 'shot|the pool|20', *walker.goBeside(old), 'tap|A: happy|A|300', 'shot|the old man is happy|1', *['tap|read on|B|300'] * 3]
    return actions
