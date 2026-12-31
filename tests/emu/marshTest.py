"""The drained marsh (engine/restorationTasks, TF1), played in a region that has one: plugAll is part of playtestTest.py."""
LOG, DOWN = 'OBJ_EVENT_GFX_MARSH_LOG', 2            # how far a log rolls (overworld/solver/marshes.js)


def ditches(s):
    """Where the marsh the player is on still has its ditches."""
    return {(p['x'] + i, p['y'] + DOWN) for p in s.people if p['graphics_id'] == LOG for i in (-1, 0, 1)}


def plugAll(s, n, helper, slot=2):
    """The whole task, with the nth of the test build's Pokemon; slot: its place in the party."""
    walker, asker, blocks = s.walker, s.person('Marsh_EventScript_Boy'), s.file['blocks']
    logs = {int(p['flag'][-2:], 16) - 0x19: (p['x'], p['y']) for p in s.people if p['graphics_id'] == LOG}
    ditch = lambda k: [(logs[k][0] + i, logs[k][1] + DOWN) for i in (-1, 0, 1)]      # noqa: E731
    assert len(logs) >= 2 and all(200 <= blocks['metatile'][y][x] <= 218 for k in logs for x, y in ditch(k)), logs
    there = lambda k, value: f'flag|log {k} is {"there" if value else "in the ditch"}|{s.c["FLAG_TEMP_19"] + k}|{int(not value)}|-|400'      # noqa: E731
    walker.people |= ditches(s)
    first = logs[0]
    actions = [*s.catch(n), *[there(k, True) for k in logs], *walker.goBeside(first), 'tap|A: a big log|A|300', 'shot|a big log|1', *['tap|read on|B|200'] * 2,
               *walker.goBeside(asker), 'tap|A: will you help|A|300', *['tap|read on|B|300'] * 3, 'shot|the question|1']
    actions += ['tap|yes|A|200', 'tap|who will push|A|300', *['tap|down the party|DOWN|20'] * slot, 'shot|the party|1', f'tap|{helper}|A|400', 'tap|he answers|-|120', 'shot|the task starts|1', *['tap|read on|B|300'] * 5]
    done, left = 0, dict(logs)
    side = walker.goBeside(first, way='RIGHT')        # from the wrong side nothing happens
    actions += [*side, s.follows(helper), 'tap|A from the side|A|300', 'shot|the wrong side|1', *['tap|read on|B|200'] * 3, there(0, True)]
    while left:
        actions += walker.goBeside(*left.values(), way='DOWN')
        k = next(k for k, at in left.items() if at == (walker.at[0], walker.at[1] + 1))
        left.pop(k)
        done |= 1 << k
        actions += [s.follows(helper), s.unrestored, f'shot|above log {k}|1', f'tap|A on log {k}|A|24', f'shot|it rolls {k}|1', 'tap|the water comes|-|360', f'shot|wet again {k}|1']
        walker.people -= {logs[k], *(at for at in ditch(k))}
        if left:
            actions += [*['tap|read on|B|200'] * 2, there(k, False), s.var(f'ditch {k} counts', 'VAR_UNUSED_0x40F9', done)]
        if len(left) == 1:
            actions += [*s.save(), s.var('still plugged', 'VAR_UNUSED_0x40F9', done), *[there(k, k in left) for k in logs], 'shot|after the save|1']
    return actions + [*s.restored, 'shot|restored|1', *['tap|read on|B|300'] * 8, *walker.goBeside(ditch(0)[1]), *walker.goBeside(asker), 'tap|A: splash|A|300', 'shot|he is glad|1', *['tap|read on|B|300'] * 2, *s.save(), *[there(k, False) for k in logs], 'shot|the marsh after the save|1']
