#!/usr/bin/env python3
"""Surf sprites check (engine/surfMons): the Pokémon you surf on is drawn as itself, and stays itself.

Usage (after tools/export/buildRom.py has built tests/fixtures/region-block-package into ENGINE):
    python3 tests/emu/surfMonTest.py ENGINE [--out DIR] [--timeout 300]

1. Test build: walkTest's quick start, moved to an islet of Mossdeep City (vanilla maps: open water, wild Pokémon,
   the edge to Route 124 and a dive spot within ten steps), with a level 100 Mudkip that knows Surf, Dive and Fly
   and a Lapras that knows Surf.
2. In headless mGBA (scriptDriver.c), each case from the start, always riding the Mudkip:
     edge     onto the next map and back, then ashore: nothing is left behind
     save     Lapras moved to the front of the party, saved, switched off and on: still the Mudkip
     battle   a wild battle on the water, run from
     dive     under water and up again
     fly      away from the water: nothing is left behind
The ride is read from memory: which template its sprite was made from. Works with or without the drawn art
(buildRom.py --surf-art none). Exit code 0 when every case held.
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
import quickStart  # noqa: E402
import regionEvents  # noqa: E402
import walkTest  # noqa: E402
from regionNewMapTest import compileDriver  # noqa: E402

START, WATER, EDGE = (1, 27), (0, 27), (79, 67)     # the shallows of Mossdeep's islet, the water beside it, and Route 124's first tile past the edge
DIVE_SPOT = (71, 66)                                # on Route 124
LANDING = (28, 17)                                  # Mossdeep's heal location
TEMPLATE = 0x14                                     # struct Sprite: template
NICKNAME = 8                                        # struct BoxPokemon: nickname
REPEL_STEPS = 250
MOVES = 'MOVE_DIVE', 'MOVE_FLY', 'MOVE_ROCK_SMASH', 'MOVE_SURF'
LOAD = '    gFieldCallback2 = NULL;\n    DoMapLoadLoop(&gMain.state);\n    SetFieldVBlankCallback();\n    SetMainCallback1(CB1_Overworld);\n    SetMainCallback2(CB2_Overworld);\n#if OW_USE_FAKE_RTC'
ODDS = 'static bool8 EncounterOddsCheck(u16 encounterRate)\n{\n'


def testBuild(engine, jobs):
    marker = '// surfMonTest'
    newGame = os.path.join(engine, 'src', 'new_game.c')
    if marker not in open(newGame, encoding='utf-8').read():
        x, y = quickStart.START
        give = f'        ScriptGiveMon({quickStart.STARTER}, {quickStart.STARTER_LEVEL}, ITEM_NONE);\n'
        walkTest.patchEngine(engine)
        walkTest.quickStart.apply(engine, [
            ('src/new_game.c', f'MAP_NUM({quickStart.START_MAP}), WARP_ID_NONE, {x}, {y});',
             f'MAP_NUM({quickStart.START_MAP}), WARP_ID_NONE, {x}, {y}); {marker}\n'
             f'    SetWarpDestination(MAP_GROUP(MAP_MOSSDEEP_CITY), MAP_NUM(MAP_MOSSDEEP_CITY), WARP_ID_NONE, {START[0]}, {START[1]});'),
            ('src/new_game.c', give, give.replace(f', {quickStart.STARTER_LEVEL},', ', 100,') + '        ScriptGiveMon(SPECIES_LAPRAS, 100, ITEM_NONE);\n'
             '        SetMonMoveSlot(&gParties[B_TRAINER_PLAYER][1], MOVE_SURF, 0);\n'),
            # after what the other tests on this build give the starter
            ('src/overworld.c', LOAD, ''.join(f'    SetMonMoveSlot(&gParties[B_TRAINER_PLAYER][0], {move}, {slot}); // surfMonTest\n' for slot, move in enumerate(MOVES))
             + '    FlagSet(FLAG_BADGE06_GET); // surfMonTest\n' + LOAD),
            # a wild Pokemon at the first step that may meet one, so the battle doesn't wait on luck
            ('src/wild_encounter.c', ODDS, ODDS + '    return TRUE; // surfMonTest\n')])
    r = subprocess.run(['make', f'-j{jobs}'], cwd=engine, capture_output=True, text=True)
    if r.returncode:
        walkTest.fail('test build failed:\n' + '\n'.join((r.stdout + r.stderr).splitlines()[-30:]))


def pointer(address):
    return address.to_bytes(4, 'little').hex()


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('engine')
    ap.add_argument('--timeout', type=int, default=300)
    ap.add_argument('--out', default=None)
    ap.add_argument('--jobs', type=int, default=os.cpu_count() or 2)
    a = ap.parse_args()
    engine = os.path.abspath(a.engine)
    out = os.path.abspath(a.out or os.path.join(engine, 'surf-mon-test'))
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out)
    testBuild(engine, a.jobs)

    symbols = {name: int(at, 16) for at, name in re.findall(r'^([0-9a-f]+) \w (\w+)$', subprocess.run(
        ['arm-none-eabi-nm', os.path.join(engine, 'pokeemerald.elf')], capture_output=True, text=True, check=True).stdout, re.M)}
    constants, charmap = engineManifest.make(engine)['constants'], regionEvents.loadCharmap(engine)
    city, route = walkTest.mapId(engine, 'MossdeepCity'), walkTest.mapId(engine, 'Route124')
    under = walkTest.mapId(engine, 'Underwater_Route124')
    repel = walkTest.saveOffset(engine, 'vars') + 2 * (constants['VAR_REPEL_STEP_COUNT'] - 0x4000)
    # the party is asked for by the first bytes of its first Pokemon's nickname
    lapras = regionEvents.encodeText('Lapras', charmap, 'name')[:6].hex()

    def riding(name='the Mudkip', key='-', frames=600):
        return [f'via|riding {name}|{symbols["sRide"]}|{TEMPLATE}|{pointer(symbols["sRide_Mudkip"])}|{key}|{frames}',
                f'via|its front too|{symbols["sOverlay"]}|{TEMPLATE}|{pointer(symbols["sOverlay_Mudkip"])}|-|10']

    def screen(name, callback, key='-', frames=1500):
        return f'mem|{name}|{symbols["gMain"] + 4}|0|{pointer(symbols[callback] | 1)}|{key}|{frames}'
    gone = [f'mem|no ride left|{symbols["sRide"]}|0|00000000|-|60', f'mem|no front left|{symbols["sOverlay"]}|0|00000000|-|60']
    noWild = f'poke|repel|{repel}|{REPEL_STEPS}'
    onto = [f'step|face the water|LEFT|{START[0]}|{START[1]}', f'ride|onto the water|A|{WATER[0]}|{WATER[1]}|1500', 'tap|settle|-|60', *riding()]
    over = f'go|over the edge|LEFT|{EDGE[0]}|{EDGE[1]}|{route[0]}|{route[1]}|200'
    party = ['tap|Start menu|START|40', 'tap|to POKEMON|DOWN|12', 'tap|party|A|200', 'tap|the Mudkip|A|40']
    cases = {
        'edge': [noWild, *onto, over, *riding(), f'go|back over it|RIGHT|{WATER[0]}|{WATER[1]}|{city[0]}|{city[1]}|200', *riding(),
                 f'step|ashore|RIGHT|{START[0]}|{START[1]}', 'tap|settle|-|60', *gone],
        'save': [noWild, *onto, *party, *['tap|up to SWITCH|UP|12'] * 3, 'tap|SWITCH|A|40', 'tap|to Lapras|DOWN|20', 'tap|switched|A|120',
                 f'mem|Lapras leads|{symbols["gParties"] + NICKNAME}|0|{lapras}|-|60', screen('back on the water', 'CB2_Overworld', 'B'),
                 'tap|close the menu|B|60', 'tap|close the menu|B|60', *riding(),
                 # the cursor is still on POKEMON; BAG, POKENAV, PLAYER, SAVE
                 'tap|Start menu|START|40', *['tap|to SAVE|DOWN|12'] * 4, 'shot|the menu|5', 'tap|SAVE|A|200', 'tap|yes|A|900', 'shot|saved|5', 'tap|on|A|120', 'reset|off and on', screen('back in the game', 'CB2_Overworld', 'A', 5000), 'tap|settle|-|200',
                 f'at|where it was saved|{WATER[0]}|{WATER[1]}|{city[0]}|{city[1]}|600',
                 f'mem|Lapras still leads|{symbols["gParties"] + NICKNAME}|0|{lapras}|-|60', *riding()],
        'battle': [*onto, over, screen('a wild Pokemon', 'BattleMainCB2', 'LEFT', 9000), 'tap|the battle opens|-|900', 'tap|on|B|600', 'tap|on|B|600', 'shot|the battle|5',
                   'tap|to POKEMON|DOWN|20', 'tap|to RUN|RIGHT|20', 'tap|RUN|A|200', screen('back on the water', 'CB2_Overworld', 'B', 3000), 'tap|settle|-|120', *riding()],
        'dive': [noWild, *onto, over, *[f'step|along {x}|LEFT|{x}|{EDGE[1]}' for x in range(EDGE[0] - 1, DIVE_SPOT[0] - 1, -1)],
                 f'step|onto the dive spot|UP|{DIVE_SPOT[0]}|{DIVE_SPOT[1]}',
                 'tap|dive?|A|200', 'tap|read|A|200', 'tap|yes|A|200', 'tap|read|A|60', f'at|under water|{DIVE_SPOT[0]}|{DIVE_SPOT[1]}|{under[0]}|{under[1]}|1500',
                 'tap|settle|-|200', 'shot|under water|5', 'tap|surface?|B|200', 'tap|read|A|200', 'tap|yes|A|200', 'tap|read|A|60',
                 f'at|up again|{DIVE_SPOT[0]}|{DIVE_SPOT[1]}|{route[0]}|{route[1]}|1500', 'tap|settle|-|200', *riding()],
        'fly': [noWild, f'setflag|Mossdeep is known|{constants["FLAG_VISITED_MOSSDEEP_CITY"]}', *onto, *party, *['tap|to FLY|DOWN|12'] * 2, 'shot|the moves|5', 'tap|FLY|A|300',
                'shot|the Fly map|10', 'tap|fly|A|60', f'at|landed|{LANDING[0]}|{LANDING[1]}|{city[0]}|{city[1]}|2000', 'tap|land|-|400', *gone]}

    driver, running, results, ok = compileDriver('scriptDriver', out), [], {}, True
    for name, actions in cases.items():
        caseOut = os.path.join(out, name)
        os.makedirs(caseOut)
        actionsPath = os.path.join(caseOut, 'actions.txt')
        with open(actionsPath, 'w', encoding='utf-8') as f:
            f.write('\n'.join(actions) + '\n')
        running.append((name, caseOut, len(actions), subprocess.Popen(
            [driver, os.path.join(engine, 'pokeemerald.gba'), caseOut, f'0x{symbols["gSaveBlock1Ptr"]:08X}',
             str(walkTest.saveOffset(engine, 'flags')), *map(str, city), *map(str, START), actionsPath])))
    for name, caseOut, wanted, process in running:
        try:
            process.wait(timeout=a.timeout)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()
            print(f'{name}: driver stopped after {a.timeout}s')
        path = os.path.join(caseOut, 'scriptResult.json')
        result = {}
        if os.path.exists(path) and process.returncode in (0, 1):
            with open(path, encoding='utf-8') as f:
                result = json.load(f)
        done = result.get('actions', [])
        for n, action in enumerate(done, 1):
            if not action['ok']:
                print(f'FAIL  {name}: {n} {action["name"]:<28} at {action["at"]}')
        passed = bool(result.get('ok')) and len(done) == wanted
        print(f'{name}: {"passed" if passed else "FAILED"} ({sum(d["ok"] for d in done)} of {wanted} actions)')
        ok, results[name] = ok and passed, result
    with open(os.path.join(out, 'surfMonResult.json'), 'w', encoding='utf-8') as f:
        json.dump({'ok': ok, 'cases': results}, f, indent=1)
    print('surf sprites test', 'passed' if ok else 'FAILED')
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
