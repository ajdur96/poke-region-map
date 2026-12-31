"""The river full of trash (engine/restorationTasks), played from start to end by playtestTest.py: the player rides a Pokemon caught by the river, fishes the piles out one by
one, and fights whoever hides in the last one: runs from it once, which leaves it there, and then beats it."""
from taskScene import WAYS, Walker, walkTest

LEVEL, HP, SPEED = 0x54, 0x56, 0x5E       # struct Pokemon


def fishAll(s, n, helper, slot=2, who='Grimer'):
    """The whole task, with the nth of the test build's Pokemon; slot: its place in the party. who: hides in the last pile."""
    walker, blocks = s.walker, s.file['blocks']
    camper, piles = s.person('River_EventScript_Camper'), {}
    for p in s.people:
        if p['script'] == 'River_EventScript_Pile':
            piles.setdefault(int(p['flag'][-2:], 16) - 0x19, []).append((p['x'], p['y']))
            assert blocks['elevation'][p['y']][p['x']] == 1 and not blocks['collision'][p['y']][p['x']], 'trash on dry land'
    assert all(len(p) == 2 for p in piles.values()) and len(piles) >= 4, piles
    trash = {c for p in piles.values() for c in p}
    water = [(x, y) for y, row in enumerate(blocks['elevation']) for x, e in enumerate(row) if e == 1 and not blocks['collision'][y][x] and (x, y) not in trash]
    there = lambda k, value: f'flag|pile {k} is {"there" if value else "gone"}|{s.c["FLAG_TEMP_19"] + k}|{int(not value)}|-|300'      # noqa: E731
    enemy = walkTest.symbolAddress(s.engine, 'gParties') + 6*100        # after the player's six
    actions = [*s.catch(n), *(there(k, True) for k in piles), *walker.goBeside(camper), 'shot|the camper|20', 'tap|A: will you help|A|300', *['tap|read on|B|300'] * 2, 'shot|the question|1', 'tap|yes|A|200',
               'tap|who will help|A|300', *['tap|down the party|DOWN|20'] * slot, 'shot|the party|1', f'tap|{helper}|A|400', 'tap|the camper answers|-|120', 'shot|the task starts|1', *['tap|read on|B|300'] * 3,
               *walker.goBeside(*water), s.follows(helper), 'tap|A: ride out|A|120', 'tap|yes|A|400', 'shot|on the water|1']
    i, j = WAYS[walker.way]
    walker.at, walker.on = (walker.at[0] + i, walker.at[1] + j), 1
    actions.append(f'at|on the water|{walker.at[0]}|{walker.at[1]}|{s.here[0]}|{s.here[1]}|300')
    walker.people |= trash
    done, left, land = 0, dict(piles), Walker(blocks, {camper}, None)
    while len(left) > 1:
        actions += walker.goBeside(*(c for p in left.values() for c in p))
        i, j = WAYS[walker.way]
        k = next(k for k, p in left.items() if (walker.at[0] + i, walker.at[1] + j) in p)
        walker.people -= set(left.pop(k))
        done |= 1 << k
        actions += ['shot|at a pile|1', f'tap|A on pile {k}|A|200', s.var(f'pile {k} fished out', 'VAR_UNUSED_0x40F9', done), there(k, False), f'shot|pile {k} fished out|1', 'tap|read on|B|200']
        if len(left) == 3:
            actions += [*s.save(), s.var('still fished out', 'VAR_UNUSED_0x40F9', done), there(k, False), 'shot|after the save|1']
    (k, last), = left.items()

    def meet(*weak):
        """Up to the fight, with these of its numbers brought down to 1: its level too when it is beaten, or the winner stops to learn a move."""
        return ['tap|A on the last pile|A|300', 'shot|something growls|1', 'tap|read on|B|120', 'shot|it comes up|1', *(f'write|weaker {at:#x}|{enemy + at:#x}|{"01" if at == LEVEL else "0100"}' for at in weak), 'tap|its cry|-|200', 'shot|it is angry|1', 'tap|into the fight|B|900',
                f'mem|it is {who}|{walkTest.symbolAddress(s.engine, "gBattleMons"):#x}|400|{s.c["SPECIES_" + who.upper()].to_bytes(2, "little").hex()}|-|60', 'shot|the fight|1']
    back = f'mem|back on the river|{s.main + 4}|0|{s.overworld}|'
    actions += [*walker.goBeside(*last), s.unrestored, *meet(SPEED), 'tap|on|B|500', 'tap|to RUN|DOWN|20', 'tap|to RUN|RIGHT|20', 'shot|run|1', 'tap|RUN|A|60', back + 'B|1500', 'tap|settle|-|200', 'shot|it goes back to its trash|1',
                *['tap|read on|B|200'] * 2, there(k, True), s.var('its pile is still there', 'VAR_UNUSED_0x40F9', done), s.unrestored,
                *meet(LEVEL, HP, SPEED), back + 'A|4000', *s.restored, 'tap|settle|-|200', 'shot|restored|1', *['tap|read on|B|300'] * 7, there(k, False), 'shot|clean water|1']
    walker.people -= set(last)
    bank = [next((camper[0] + i, camper[1] + j) for i, j in WAYS.values() if land.free(camper[0] + i, camper[1] + j))]     # the camper's side
    for x, y in bank:
        bank += [c for i, j in WAYS.values() if land.free(*(c := (x + i, y + j))) and c not in bank]
    dry = [c for c in bank if any((c[0] + i, c[1] + j) in water for i, j in WAYS.values())]
    actions += [*walker.goBeside(*dry)]
    i, j = WAYS[walker.way]
    walker.at, walker.on = (walker.at[0] + i, walker.at[1] + j), 3
    actions += [f'step|ashore|{walker.way}|{walker.at[0]}|{walker.at[1]}', 'tap|settle|-|100', *s.save(), *(there(k, False) for k in piles), 'shot|clean after the save|1', *walker.goBeside(camper), 'tap|A: happy|A|300', 'shot|the camper is happy|1', *['tap|read on|B|300'] * 3]
    return actions
