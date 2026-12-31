#!/usr/bin/env python3
"""Depaving check (engine/restorationTasks): the task that restores the urban biome, played from start to end.

Usage (after tools/export/buildRom.py --quick-start has built tests/fixtures/parking-lot-package into ENGINE):
    python3 tests/emu/depavingTest.py ENGINE [--out DIR] [--timeout 300]

1. Test build: a new game also has a Machop that was not caught in any biome. Once the test asks for it, the player
   catches one on the lot the next time the saved game is loaded (the engine's own wild Pokemon and catching code, without the battle).
2. tools/export/playDepaving.py's writeRegion gives the lot its wild Pokemon and joins it to Oldale Town.
3. One playthrough in headless mGBA (scriptDriver.c):
     the first Machop doesn't count: the gardener says so and the pavement won't budge
     with the other in the party the gardener lets the player pick; Mudkip and the first Machop are turned down, each with the reason
     the one caught on the lot starts the task and follows the player
     it smashes a square of pavement and the player plants the soil; saved, switched off and on, both are still done
     the other eight, walking over pavement, soil and grass, and only the last restores the lot's maps; the region's other spot stays as it was
     saved and loaded once more, the gardener is happy
     nobody follows with Mudkip first in the party; with the helper first it does, on the lot and in Oldale Town
Exit code 0 when every step held.
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(REPO, 'tools', 'export'))
import engineManifest  # noqa: E402
import mapFormat as mf  # noqa: E402
import playDepaving  # noqa: E402
import quickStart  # noqa: E402
import regionEvents  # noqa: E402
import walkTest  # noqa: E402
from regionEventTest import STRING_VAR_4, steps  # noqa: E402
from regionNewMapTest import compileDriver  # noqa: E402

ASK_VAR = 'VAR_UNUSED_0x40FF'           # the test's own: 1 asks for the catch
START = 9, 12
SQUARES = 9
OBJ_EVENT_MON = 1 << 14             # include/constants/event_objects.h
MARKER = '// depavingTest'
CONTINUE = '    gExitStairsMovementDisabled = TRUE;\n    InitMatchCallCounters();\n'      # in CB2_ContinueSavedGame
ON_SCRIPT = os.path.join('data', 'scripts', 'restoration_tasks.inc')


def testBuild(engine, jobs, package=playDepaving.PACKAGE, caught=('SPECIES_MACHOP',)):
    """Also for taskScene.py. No wild Pokemon turns up by itself. caught: who the player catches when the test asks for number 1, 2, ..."""
    give = f'        ScriptGiveMon({quickStart.STARTER}, {quickStart.STARTER_LEVEL}, ITEM_NONE);\n'
    if MARKER not in open(os.path.join(engine, 'src', 'new_game.c'), encoding='utf-8').read():
        walkTest.quickStart.apply(engine, [
            ('src/new_game.c', give, give + '        ScriptGiveMon(SPECIES_MACHOP, 20, ITEM_NONE); // depavingTest\n'),
            ('src/overworld.c', CONTINUE, f'    {{\n        static const u16 sCaught[] = {{ {", ".join(caught)} }}; // depavingTest\n        u32 ask = VarGet({ASK_VAR});\n\n'
             f'        if (ask != 0 && ask <= ARRAY_COUNT(sCaught))\n        {{\n            VarSet({ASK_VAR}, 0);\n'
             '            do\n                CreateWildMon(sCaught[ask - 1], 20);\n            while (GetMonGender(&gParties[B_TRAINER_OPPONENT_A][0]) == MON_FEMALE);\n'
             '            GiveCapturedMonToPlayer(&gParties[B_TRAINER_OPPONENT_A][0]);\n        }\n    }\n' + CONTINUE),
            ('src/overworld.c', '#include "wild_encounter.h"\n', '#include "wild_encounter.h"\n#include "pokemon.h" // depavingTest\n'),
            ('src/wild_encounter.c', '    if (sWildEncountersDisabled == TRUE)\n        return FALSE;\n\n    headerId = GetCurrentMapWildMonHeaderId();\n    if (headerId == HEADER_NONE)\n    {\n        if (gMapHeader.mapLayoutId == LAYOUT_BATTLE_FRONTIER',
             '    return FALSE; // depavingTest: nobody jumps at the player on the way\n    headerId = GetCurrentMapWildMonHeaderId();\n    if (headerId == HEADER_NONE)\n    {\n        if (gMapHeader.mapLayoutId == LAYOUT_BATTLE_FRONTIER')],
            start=mf.readJson(os.path.join(package, 'forge_package.json'))['quickStart'])
    r = subprocess.run(['make', f'-j{jobs}'], cwd=engine, capture_output=True, text=True)
    if r.returncode:
        walkTest.fail('test build failed:\n' + '\n'.join((r.stdout + r.stderr).splitlines()[-30:]))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('engine')
    ap.add_argument('--timeout', type=int, default=300)
    ap.add_argument('--out', default=None)
    ap.add_argument('--jobs', type=int, default=os.cpu_count() or 2)
    a = ap.parse_args()
    engine = os.path.abspath(a.engine)
    out = os.path.abspath(a.out or os.path.join(engine, 'depaving-test'))
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out)
    testBuild(engine, a.jobs)
    manifest = engineManifest.make(engine)
    constants, charmap = manifest['constants'], regionEvents.loadCharmap(engine)

    rom = os.path.join(out, 'depaving.gba')
    playDepaving.writeRegion(engine, out, rom)

    lot, saveBlock = walkTest.mapId(engine, 'ParkingLot'), walkTest.symbolAddress(engine, 'gSaveBlock1Ptr')
    oldale = walkTest.mapId(engine, 'OldaleTown')
    vars_, flags = walkTest.saveOffset(engine, 'vars'), walkTest.saveOffset(engine, 'flags')
    textAt, objects = walkTest.symbolAddress(engine, STRING_VAR_4), walkTest.symbolAddress(engine, 'gObjectEvents')
    source = open(os.path.join(engine, ON_SCRIPT), encoding='utf-8').read()

    def varAt(name):
        return vars_ + 2 * (constants[name] - 0x4000)

    def says(what, label, boxes):
        """Press A, expect the script's text with the helper's name in it, read it to the end."""
        text = ''.join(re.findall(r'"(.*)"', re.search(rf'^{label}:\n((?:\t\.string ".*"\n)+)', source, re.M).group(1))).rstrip('$')
        text = text.replace('{STR_VAR_1}', 'Machop').replace('\\n', '\n').replace('\\p', '\f').replace('\\l', '\v')
        first = re.split('[\f\v]', text)[0]
        return [f'tap|A: {what}|A|4', f'mem|{what}|{textAt}|0|{regionEvents.encodeText(first, charmap, label).removesuffix(bytes([255])).hex()}|-|300',
                *[f'tap|read on {i}|B|300' for i in range(boxes)]]      # B, so one press too many does nothing

    main, overworld = walkTest.symbolAddress(engine, 'gMain'), (walkTest.symbolAddress(engine, 'CB2_Overworld') | 1).to_bytes(4, 'little').hex()
    smashed = planted = 0

    def bits(name, value):
        return f'via|{name}|{saveBlock}|{varAt("VAR_UNUSED_0x40F9" if "smashed" in name else "VAR_UNUSED_0x40FA")}|{value.to_bytes(2, "little").hex()}|-|400'

    def smash(n):
        """Facing square n: the helper steps up, smashes it and steps back."""
        nonlocal smashed
        smashed |= 1 << n
        return [f'tap|A on pavement {n}|A|4', bits(f'square {n} smashed', smashed), 'tap|the helper steps back|-|160']

    def plant(n):
        nonlocal planted
        planted |= 1 << n
        return [f'tap|A on soil {n}|A|4', bits(f'square {n} planted', planted), 'tap|settle|-|60']

    def square(n):
        return smash(n) + plant(n)

    def turn(way):
        """A short press turns the player on the spot."""
        return [f'tap|turn {way}|{way}|18']

    def save(x, y):
        """Start menu, SAVE, off and on."""
        return ['tap|Start menu|START|40', *['tap|to SAVE|DOWN|12'] * toSave, 'tap|SAVE|A|200', 'tap|yes|A|400', 'tap|over the old one|A|900', 'tap|on|A|120', 'reset|off and on',
                f'mem|back in the game|{main + 4}|0|{overworld}|A|5000', *['tap|settle|B|100'] * 3, f'at|where it was saved|{x}|{y}|{lot[0]}|{lot[1]}|3000', 'tap|settle|-|240']
    toSave = 5                          # POKEDEX, POKEMON, BAG, POKENAV, PLAYER, SAVE
    follower = (OBJ_EVENT_MON + constants['SPECIES_MACHOP']).to_bytes(2, 'little').hex()
    def pick(slot):
        """From 'Which Pokemon will help you?' through the party screen, back to what the gardener says."""
        return ['tap|who will help|A|300', *['tap|down the party|DOWN|20'] * slot, f'shot|the party, {slot}|1', 'tap|this one|A|400', 'tap|the gardener answers|-|120']

    actions = [
        *steps(('UP', 9, 11), ('UP', 9, 10), ('UP', 9, 9), ('RIGHT', 9, 9)),
        *says('no helper from the city', 'Depaving_Text_NoHelper', 6),
        *steps(('LEFT', 8, 9)), *turn('DOWN'), *says('it won\'t budge', 'Depaving_Text_WontBudge', 2),
        f'poke|ask for a catch|{varAt(ASK_VAR)}|1', *save(8, 9),
        *steps(('RIGHT', 9, 9), ('RIGHT', 9, 9)), 'tap|A: will you help|A|300', *['tap|read on|B|300'] * 2, 'shot|the question|1', 'tap|yes|A|200', *pick(0), 'shot|not Mudkip|1',
        'tap|read on|B|300', *pick(1), 'shot|not the other Machop|1', 'tap|read on|B|300', *pick(2), 'shot|the task starts|1', *['tap|read on|B|300'] * 2,
        *steps(('LEFT', 8, 9)), f'mem|the Machop follows|{objects}|576|{follower}|-|60', 'shot|the helper|40', *turn('DOWN'),
        'tap|A|A|50', 'shot|smashing|1', *smash(4)[1:], 'shot|soil|1', *plant(4), 'shot|planted|1', *save(8, 9),
        bits('still smashed', 1 << 4), bits('still planted', 1 << 4), 'shot|after the save|1']
    unrestored = f'flag|not restored yet|{constants["FLAG_RESTORED_SPOT_1"]}|0|-|10'
    actions += [
        *turn('LEFT'), *square(3),
        *steps(('UP', 8, 8), ('UP', 8, 7)), *square(1),
        *steps(('LEFT', 7, 7)), *turn('UP'), *square(0), 'shot|four done|1',
        *steps(('DOWN', 7, 8), ('DOWN', 7, 9), ('DOWN', 7, 10)), *square(6),
        *steps(('RIGHT', 8, 10)), *turn('DOWN'), *square(7),
        *steps(('RIGHT', 9, 10), ('RIGHT', 10, 10), ('RIGHT', 11, 10)), *square(5),
        *steps(('DOWN', 11, 11)), *turn('RIGHT'), *smash(8), *steps(('RIGHT', 12, 11)), 'shot|on the soil|1', *plant(8), unrestored, 'shot|one to go|1',
        *steps(*[('UP', 12, y) for y in range(10, 6, -1)]), *square(2)[:-1],
        f'flag|the lot\'s maps are restored|{constants["FLAG_RESTORED_SPOT_1"]}|1|-|300', f'flag|the other spot is not|{constants["FLAG_RESTORED_SPOT_1"] + 1}|0|-|10', f'flag|nor the whole biome|{constants["FLAG_RESTORED_T7"]}|0|-|10',
        'shot|restored|120', 'tap|read|A|300', 'shot|lots left|1', 'tap|read|A|400', 'shot|it may follow|1', 'tap|read|A|200', 'shot|how|1', *['tap|close|B|150'] * 2,
        *save(12, 7), 'shot|the meadow|1',
        *steps(('LEFT', 11, 7), ('DOWN', 11, 8), ('DOWN', 11, 9), ('LEFT', 11, 9)), *says('the gardener is happy', 'Depaving_Text_Done', 4),
        # the helper to the front of the party: POKEMON is the second entry of the menu
        *steps(('UP', 11, 8), ('UP', 11, 7), ('LEFT', 10, 7)), 'shot|nobody follows Mudkip|1',
        'tap|Start menu|START|40', 'tap|to POKEMON|DOWN|12', 'tap|party|A|200', *['tap|down the party|DOWN|20'] * 2, 'tap|the helper|A|40', 'shot|its menu|1', 'tap|to SWITCH|DOWN|12', 'tap|SWITCH|A|40',
        *['tap|up the party|UP|20'] * 2, 'tap|switched|A|120', 'shot|the party|1', *['tap|back out|B|150'] * 3, *steps(*[('UP', 10, y) for y in range(6, 0, -1)]),
        f'mem|the helper follows|{objects}|576|{follower}|-|60', 'shot|the helper follows|30', f'go|to Oldale Town|UP|9|18|{oldale[0]}|{oldale[1]}|400', 'tap|settle|-|200', 'step|north|UP|9|17', 'step|north|UP|9|16',
        f'mem|it follows in town too|{objects}|576|{follower}|-|60', 'shot|in Oldale Town|30', f'go|back to the lot|DOWN|9|1|{lot[0]}|{lot[1]}|400']
    assert smashed == planted == (1 << SQUARES) - 1

    path = os.path.join(out, 'actions.txt')
    with open(path, 'w', encoding='utf-8') as f:
        f.write('\n'.join(actions) + '\n')
    try:
        subprocess.run([compileDriver('scriptDriver', out), rom, out, f'0x{saveBlock:08X}', str(flags), *map(str, lot), *map(str, START), path], timeout=a.timeout)
    except subprocess.TimeoutExpired:
        print(f'driver stopped after {a.timeout}s')
    try:
        with open(os.path.join(out, 'scriptResult.json'), encoding='utf-8') as f:
            result = json.load(f)
    except (OSError, ValueError):
        result = {}
    done = result.get('actions', [])
    for n, action in enumerate(done, 1):
        if not action['ok']:
            print(f'FAIL  {n} {action["name"]:<28} at {action["at"]}')
    ok = bool(result.get('ok')) and len(done) == len(actions)
    print(f'depaving test {"passed" if ok else "FAILED"}: {sum(d["ok"] for d in done)} of {len(actions)} actions')
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
