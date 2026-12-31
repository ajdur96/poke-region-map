"""The sunken hold of a wreck (engine/restorationTasks), played from start to end by playtestTest.py: down through the decks, then the player rides a Pokemon caught in the wreck
from hatch to hatch, tries one that only opens from the other side, and lets the sea into one room after the other."""
import copy

from regionWalkTest import doorWalk
from taskScene import WAYS, walkTest

KEYS = {'U': 'UP', 'D': 'DOWN', 'L': 'LEFT', 'R': 'RIGHT'}
ROOMS = [(1 + 8*(r % 3), 2 + 6*(r//3)) for r in range(6)]                       # overworld/solver/holds.js
BETWEEN = [(0, 1), (1, 2), (3, 4), (4, 5), (0, 3), (1, 4), (2, 5)]


def goDown(s):
    """Off the water, up the stairs in at the wreck's door and down to the hold."""
    walker, square = s.walker, next(q for q in s.squares if q['map'] == s.file['map']['id'])
    x, y = square['landmark']['door']                    # its stairs: stood on, then walked up
    actions = walker.goBeside((x, y))
    inside = square['landmark']['floors'][0]
    actions += [f'step|out of the water|{walker.way}|{x}|{y}', 'tap|settle|-|100']
    s.enter(inside['map'], tuple(inside['ways']['out']))
    actions += [f'go|into the wreck|UP|{s.walker.at[0]}|{s.walker.at[1]}|{s.here[0]}|{s.here[1]}|600', 'tap|settle|-|60', 'shot|the first deck|60']
    floors = square['landmark']['floors']
    for k, floor in enumerate(floors[:-1]):
        blocks = s.file['blocks']
        grid = {(x, y): (not c and (x, y) not in {tuple(w) for name, w in floor['ways'].items() if name != 'on'}, blocks['elevation'][y][x]) for y, row in enumerate(blocks['collision']) for x, c in enumerate(row)}
        was = None
        for key, (x, y), through in doorWalk(floor, grid, s.walker.at, tuple(floor['ways']['on'])):
            way = KEYS[key]         # through a door with a tap: held any longer, the key takes the player one tile further
            actions += [*([f'tap|turn {way}|{way}|18'] if way != was else []), f'tap|a door|{way}|240', f'at|behind the door|{x}|{y}|{s.here[0]}|{s.here[1]}|300'] if through else [f'step|{way.lower()}|{way}|{x}|{y}']
            was = None if through else way
        below = floors[k + 1]
        s.enter(below['map'], tuple(below['ways']['back']))
        x, y = s.walker.at
        actions += [f'go|down the stairs|RIGHT|{x}|{y}|{s.here[0]}|{s.here[1]}|600', 'tap|settle|-|60', f'shot|the {below["name"]}|60']
    return actions


def floodAll(s, n, helper, slot=2):
    """The whole task, with the nth of the test build's Pokemon; slot: its place in the party."""
    walker = s.walker
    walker.blocks = blocks = copy.deepcopy(walker.blocks)
    sailor = s.person('Hold_EventScript_Sailor')
    hatches = {int(p['flag'][-2:], 16) - 0x12: ((p['x'], p['y']), int(p['trainer_sight_or_berry_tree_id'])) for p in s.people if p['script'] == 'Hold_EventScript_Hatch'}
    walker.people = {sailor, *(at for at, _ in hatches.values()), *((x + 3, y + 2) for x, y in ROOMS[1:])}
    gone = lambda k, value: f'flag|hatch {k} is {"open" if value else "shut"}|{s.c["FLAG_TEMP_12"] + k}|{int(value)}|-|300'      # noqa: E731
    settled = lambda r, value: f'flag|room {r} is {"lived in" if value else "empty"}|{s.c["FLAG_TEMP_19"] + r - 1}|{int(not value)}|-|300'      # noqa: E731
    water = [(x, y) for y, row in enumerate(blocks['elevation']) for x, e in enumerate(row) if e == 1]
    actions = [*s.catch(n), *(gone(k, False) for k in hatches), *(settled(r, False) for r in range(1, 6)), *walker.goBeside(sailor), 'shot|the sailor|20', 'tap|A: will you help|A|300', *['tap|read on|B|300'] * 3, 'shot|the question|1', 'tap|yes|A|200',
               'tap|who will help|A|300', *['tap|down the party|DOWN|20'] * slot, 'shot|the party|1', f'tap|{helper}|A|400', 'tap|the sailor answers|-|120', 'shot|the task starts|1', *['tap|read on|B|300'] * 4,
               *walker.goBeside(*water), s.follows(helper), 'tap|A: ride out|A|120', 'tap|yes|A|400']
    i, j = WAYS[walker.way]
    walker.at, walker.on = (walker.at[0] + i, walker.at[1] + j), 1
    actions += [f'at|on the water|{walker.at[0]}|{walker.at[1]}|{s.here[0]}|{s.here[1]}|300', 'shot|on the helper|1']

    def fill(at):
        blocks['elevation'][at[1]][at[0]] = 1

    def turn(k, side):
        """Up to a hatch from the room on this side."""
        return walker.goBeside(hatches[k][0], way=('DOWN' if k > 3 else 'RIGHT') if side == 1 else 'UP' if k > 3 else 'LEFT')
    wet, done, tried = {0}, 0, False
    while len(wet) < 6:
        for k, (at, opens) in hatches.items():
            here = next((side for side in (1, 2) if BETWEEN[k][side - 1] in wet and BETWEEN[k][2 - side] not in wet), None)
            if here is None:
                continue
            if here != opens:
                if not tried:
                    tried = True
                    actions += [*turn(k, here), f'tap|A on hatch {k}|A|200', 'shot|no wheel on this side|1', *['tap|read on|B|200'] * 2, gone(k, False), s.var('nothing opened', 'VAR_UNUSED_0x40F9', done)]
                continue
            room = BETWEEN[k][2 - here]
            actions += [*turn(k, here), f'shot|at hatch {k}|1', f'tap|A on hatch {k}|A|200', f'shot|hatch {k} opens|1']
            if len(wet) == 5:
                actions += [s.unrestored]
            actions += ['tap|read on|B|50', f'shot|the sea runs into room {room}|1', 'tap|it runs in|-|300', f'shot|room {room} is full|1', settled(room, True), gone(k, True)]
            done |= 1 << k
            wet.add(room)
            fill(at)
            walker.people.discard(at)
            x, y = ROOMS[room]
            for c in ((x + a, y + b) for a in range(7) for b in range(5)):
                fill(c)
            if len(wet) < 6:
                actions += [*['tap|read on|B|200'] * 2, s.var(f'hatch {k} counts', 'VAR_UNUSED_0x40F9', done)]
            if len(wet) == 4:
                actions += [*s.save(), s.var('still open', 'VAR_UNUSED_0x40F9', done), *(gone(m, bool(done >> m & 1)) for m in hatches), *(settled(r, r in wet) for r in range(1, 6)), 'shot|after the save|1']
            break
        else:
            walkTest.fail('no hatch opens from the rooms with water')
    actions += [*['tap|read on|B|300'] * 2, *s.restored, 'shot|restored|1', *['tap|read on|B|300'] * 7, *(gone(k, True) for k in hatches), 'shot|all of it full|1']
    for at, _ in hatches.values():
        fill(at)
        walker.people.discard(at)
    shut = next(k for k in hatches if not done >> k & 1)                 # through one that gave way
    x, y = hatches[shut][0]
    actions += walker.goBeside((x, y), way='UP' if shut > 3 else 'LEFT')
    i, j = WAYS[walker.way]
    walker.at = x, y
    actions += [f'step|through hatch {shut}|{walker.way}|{x}|{y}', 'shot|through a hatch that gave way|20']
    actions += walker.goBeside(*[(3, y) for y in range(3, 7)], way='LEFT')
    walker.at, walker.on = (walker.at[0] - 1, walker.at[1]), 3
    actions += [f'step|ashore|LEFT|{walker.at[0]}|{walker.at[1]}', 'tap|settle|-|100', *s.save(), *(gone(k, True) for k in hatches), *(settled(r, True) for r in range(1, 6)), 'shot|full after the save|1',
                *walker.goBeside(sailor), 'tap|A: happy|A|300', 'shot|the sailor is happy|1', *['tap|read on|B|300'] * 3]
    return actions
