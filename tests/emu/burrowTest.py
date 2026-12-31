"""The scrapes in the sand of a desert (engine/restorationTasks, T5), played in a region that has one: digAll is part of playtestTest.py."""
import itertools

CROWD = 5           # steps from one burrow to the next at least (overworld/solver/dens.js)


def digAll(s, n, helper, slot=2):
    """The whole task, with the nth of the test build's Pokemon; slot: its place in the party. First a decoy that is in the way, filled in again; a save in between."""
    walker, asker = s.walker, s.person('Dens_EventScript_Maniac')
    scrapes = {int(p['graphics_id'][-1], 16) - 4: (p['x'], p['y']) for p in s.people if p['script'] == 'Dens_EventScript_Scrape'}
    homes = [(p['x'], p['y']) for p in s.people if p['script'] == '0x0' and p['graphics_id'].startswith('OBJ_EVENT_GFX_VAR_')]
    far = lambda a, b: abs(scrapes[a][0] - scrapes[b][0]) + abs(scrapes[a][1] - scrapes[b][1])      # noqa: E731
    assert len(scrapes) == 7 and [set(c) for c in itertools.combinations(scrapes, 4) if all(far(a, b) >= CROWD for a, b in itertools.combinations(c, 2))] == [{0, 1, 2, 3}], scrapes
    walker.people -= set(homes)
    gfx = lambda k, what: s.var(f'scrape {k} is a {what}', f'VAR_OBJ_GFX_ID_{4 + k:X}', s.c['OBJ_EVENT_GFX_SAND_' + what.upper()])      # noqa: E731
    dug = lambda what, bits: s.var(what, 'VAR_UNUSED_0x40F9', bits)      # noqa: E731
    decoy = next(d for d in (4, 5, 6) if any(far(d, k) < CROWD for k in range(4)))
    crowded = next(k for k in range(4) if far(decoy, k) < CROWD)
    dig = lambda k: [*walker.goBeside(scrapes[k]), s.follows(helper), f'tap|A on scrape {k}|A|300', f'shot|after scrape {k}|1']      # noqa: E731
    actions = [*s.catch(n), *walker.goBeside(scrapes[0]), 'tap|A: a scrape|A|300', 'shot|a scrape|1', *['tap|read on|B|200'] * 2]
    actions += [*walker.goBeside(asker), 'tap|A: will you help|A|300', 'tap|read on|B|300', 'shot|the question|1', 'tap|yes|A|200', 'tap|who will dig|A|300', *['tap|down the party|DOWN|20'] * slot,
                'shot|the party|1', f'tap|{helper}|A|400', 'tap|he answers|-|120', 'shot|the task starts|1', *['tap|read on|B|300'] * 4]
    actions += [*dig(decoy), *['tap|read on|B|200'] * 2, dug('the decoy is a burrow', 1 << decoy), gfx(decoy, 'burrow'), *dig(crowded), 'shot|too near|1', *['tap|read on|B|200'] * 2, dug('no burrow so near', 1 << decoy),
                *walker.goBeside(scrapes[decoy]), 'tap|A on the burrow|A|300', 'shot|fill it in|1', 'tap|yes|A|300', 'tap|settle|B|100', dug('filled in again', 0), gfx(decoy, 'scrape')]
    bits = 0
    for k in range(4):
        actions += [s.unrestored, *dig(k)]
        bits |= 1 << k
        if k < 3:
            actions += [*['tap|read on|B|200'] * 2, dug(f'burrow {k} counts', bits), gfx(k, 'burrow')]
        if k == 1:
            actions += [*s.save(), dug('still dug', bits), 'shot|after the save|1']
    walker.people = {p for p in walker.people if p not in {scrapes[k] for k in (4, 5, 6)}} | set(homes)
    if walker.at in homes:                  # who lives there sits beside the player now
        walker.people |= {(walker.at[0] - 1, walker.at[1]), (walker.at[0] + 1, walker.at[1])}
    return actions + ['tap|all dug|-|200', 'tap|read on|B|500', 'shot|they move in|1', 'tap|read on|B|300', *s.restored, 'shot|restored|1', *['tap|read on|B|300'] * 8, 'shot|the burrows|1', *walker.goBeside(asker), 'tap|A: good spacing|A|300', 'shot|he is glad|1',
                      *['tap|read on|B|300'] * 2, *s.save(), *[gfx(k, 'burrow') for k in range(4)], *walker.goBeside(scrapes[0]), 'tap|A on a burrow|A|300', 'shot|somebody lives there|1', *['tap|read on|B|200'] * 2]
