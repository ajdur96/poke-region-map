"""The tidal marsh eaten bare (engine/restorationTasks, MFT1), played in a region that has one: flushAll is part of playtestTest.py."""
from riverTest import HP, LEVEL, SPEED
from taskScene import walkTest

TALL = 13            # General's tall grass, all over the finished plots


def flushAll(s, n, helper, slot=2, who='Krabby'):
    """The whole task, with the nth of the test build's Pokemon; slot: its place in the party. who: sits in the last hole. The player runs from it once, then beats it."""
    walker, asker, blocks = s.walker, s.person('Flat_EventScript_Watcher'), s.file['blocks']
    holes = {int(p['flag'][-2:], 16) - 0x19: (p['x'], p['y']) for p in s.people if p['script'] == 'Flat_EventScript_Hole'}
    assert len(holes) >= 3 and all(blocks['metatile'][y + j][x + i] == TALL for x, y in holes.values() for i in (-1, 0, 1) for j in range(-2, 3)), holes
    there = lambda k, value: f'flag|hole {k} is {"there" if value else "gone"}|{s.c["FLAG_TEMP_19"] + k}|{int(not value)}|-|400'      # noqa: E731
    enemy = walkTest.symbolAddress(s.engine, 'gParties') + 6*100        # after the player's six
    actions = [*s.catch(n), *[there(k, True) for k in holes], *walker.goBeside(holes[0]), 'tap|A: a hole|A|300', 'shot|a hole|1', *['tap|read on|B|200'] * 2,
               *walker.goBeside(asker), 'tap|A: will you help|A|300', *['tap|read on|B|300'] * 2, 'shot|the question|1', 'tap|yes|A|200', 'tap|who will hose|A|300', *['tap|down the party|DOWN|20'] * slot, 'shot|the party|1',
               f'tap|{helper}|A|400', 'tap|she answers|-|120', 'shot|the task starts|1', *['tap|read on|B|300'] * 4]
    done, left = 0, dict(holes)
    while len(left) > 1:
        actions += walker.goBeside(*left.values())
        i, j = {'UP': (0, -1), 'DOWN': (0, 1), 'LEFT': (-1, 0), 'RIGHT': (1, 0)}[walker.way]
        k = next(k for k, at in left.items() if at == (walker.at[0] + i, walker.at[1] + j))
        walker.people -= {left.pop(k)}
        done |= 1 << k
        actions += [s.follows(helper), f'shot|beside hole {k}|1', f'tap|A on hole {k}|A|30', f'shot|the hose {k}|1', 'tap|out it comes|-|300', f'shot|out of hole {k}|1', *['tap|read on|B|200'] * 2, there(k, False),
                    s.var(f'hole {k} counts', 'VAR_UNUSED_0x40F9', done), f'shot|green {k}|1']
        if len(left) == 2:
            actions += [*s.save(), s.var('still gone', 'VAR_UNUSED_0x40F9', done), *[there(k, k in left) for k in holes], 'shot|after the save|1']
    (k, last), = left.items()

    def meet(*weak):
        """Up to the fight, with these of its numbers brought down to 1."""
        return ['tap|A on the last hole|A|300', 'shot|the biggest|1', *(f'write|weaker {at:#x}|{enemy + at:#x}|{"01" if at == LEVEL else "0100"}' for at in weak), 'tap|its cry|-|200', 'tap|into the fight|B|900',
                f'mem|it is {who}|{walkTest.symbolAddress(s.engine, "gBattleMons"):#x}|400|{s.c["SPECIES_" + who.upper()].to_bytes(2, "little").hex()}|-|60', 'shot|the fight|1']
    back = f'mem|back on the mudflat|{s.main + 4}|0|{s.overworld}|'
    actions += [*walker.goBeside(last), s.unrestored, *meet(SPEED), 'tap|on|B|500', 'tap|to RUN|DOWN|20', 'tap|to RUN|RIGHT|20', 'tap|RUN|A|60', back + 'B|1500', 'tap|settle|-|200', 'shot|back into its hole|1',
                *['tap|read on|B|200'] * 2, there(k, True), s.var('its hole is still there', 'VAR_UNUSED_0x40F9', done), s.unrestored,
                *meet(LEVEL, HP, SPEED), back + 'A|4000', *s.restored, 'tap|settle|-|200', 'shot|restored|1', *['tap|read on|B|300'] * 7, there(k, False), 'shot|a green marsh|1']
    walker.people -= {last}
    return actions + [*walker.goBeside(asker), 'tap|A: thanks|A|300', 'shot|she is glad|1', *['tap|read on|B|300'] * 2, *s.save(), *[there(k, False) for k in holes], 'shot|green after the save|1']
