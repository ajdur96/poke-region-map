#!/usr/bin/env python3
"""X8 scripts check: a sign and a trainer written into a built ROM as data, with no recompiling.

Usage (after tools/export/buildRom.py has built tests/fixtures/region-block-package into ENGINE):
    python3 tests/emu/regionScriptTest.py ENGINE SCRIPTS_JSON [--out DIR] [--timeout 300]

SCRIPTS_JSON is tests/fixtures/region-scripts/route101Scripts.json.

1. Test build: walkTest's quick start patches, then make (nothing to do after regionBlockTest.py).
2. Two ROMs from it by tools/export/regionBlock.py alone:
     compiled  empty block: Route 101's sign shows its compiled text, and the youngster lets the player by
     written   the sign shows the text from SCRIPTS_JSON; the youngster sees the player, walks up, says the
               intro, and battles under the file's name with the file's Pokemon; losing sets the trainer flag;
               spoken to again, they say the "after" text instead of battling
3. Both run in headless mGBA (scriptDriver.c), which reads the texts, the opponent and the flag from memory.
   The ROMs must differ only inside the block.
Writes regionScriptResult.json in --out; exit code 0 when everything holds.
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
import regionBlock  # noqa: E402
import regionScripts  # noqa: E402
import walkTest  # noqa: E402

FLAGS_OFFSET = 0x1270        # SaveBlock1.flags (include/global.h)
REPEL_STEPS_OFFSET = 0x139C + 2 * 0x21  # SaveBlock1.vars, VAR_REPEL_STEP_COUNT
TRAINER_FLAGS_START = 0x500  # include/constants/flags.h
BATTLE_MON_SIZE = 140        # struct BattlePokemon; species is its first field
STRING_VAR_4, BATTLE_TEXT, BATTLE_TEXT_SIZE = 'gStringVar4', 'gDisplayedStringBattle', 425


def steps(*moves):
    """(key, x, y) -> driver lines."""
    return [f'step|{k.lower()} to {x},{y}|{k}|{x}|{y}' for k, x, y in moves]


# Route 101's grass is on the way to the youngster: with Repel on, its Lv 2-3 Pokemon can't interrupt a Lv 10 Mudkip
REPEL = [f'poke|Repel on|{REPEL_STEPS_OFFSET}|250']
TO_SIGN = steps(('DOWN', 8, 4), ('DOWN', 8, 5), ('DOWN', 8, 7), ('DOWN', 8, 8),  # over the ledge
                ('LEFT', 7, 8), ('LEFT', 6, 8), ('LEFT', 5, 8), ('DOWN', 5, 8))  # the sign at 5,9 blocks
TO_TRAINER = steps(*[('RIGHT', x, 8) for x in range(6, 11)], ('DOWN', 10, 9), ('DOWN', 10, 10),
                   *[('RIGHT', x, 10) for x in range(11, 17)])  # 16,10 is two tiles below the youngster at 16,8


def readSign(boxes, address, text):
    lines = ['tap|press A at the sign|A|4', f'mem|sign text|{address}|0|{text.hex()}|-|300']
    return lines + [f'tap|close box {i + 1}|A|200' for i in range(boxes)]


def compiledText(engine, label, charmap):
    """A text from Route 101's scripts.inc, encoded."""
    source = open(os.path.join(engine, 'data', 'maps', 'Route101', 'scripts.inc'), encoding='utf-8').read()
    m = re.search(rf'^{label}:\n((?:\t\.string ".*"\n)+)', source, re.M)
    text = ''.join(re.findall(r'"(.*)"', m.group(1))).rstrip('$').replace('\\n', '\n')
    return regionScripts.encodeText(text, charmap, label)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('engine')
    ap.add_argument('scripts')
    ap.add_argument('--timeout', type=int, default=300)
    ap.add_argument('--out', default=None)
    ap.add_argument('--jobs', type=int, default=os.cpu_count() or 2)
    a = ap.parse_args()
    engine = os.path.abspath(a.engine)
    out = os.path.abspath(a.out or os.path.join(engine, 'region-script-test'))
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out)

    walkTest.patchEngine(engine)
    r = subprocess.run(['make', f'-j{a.jobs}'], cwd=engine, capture_output=True, text=True)
    if r.returncode:
        walkTest.fail('test build failed:\n' + '\n'.join((r.stdout + r.stderr).splitlines()[-30:]))
    base = os.path.join(engine, 'pokeemerald.gba')

    driver = os.path.join(out, 'scriptDriver')
    flags = subprocess.run(['pkg-config', '--cflags', '--libs', 'libmgba'], capture_output=True, text=True)
    libs = flags.stdout.split() if flags.returncode == 0 else ['-lmgba']
    r = subprocess.run(['cc', '-O1', '-o', driver, os.path.join(HERE, 'scriptDriver.c'), *libs], capture_output=True, text=True)
    if r.returncode:
        walkTest.fail('scriptDriver.c did not compile:\n' + r.stderr[-3000:])

    def address(name, offset=0):
        return f'0x{walkTest.symbolAddress(engine, name) + offset:08X}'

    spec = json.load(open(a.scripts, encoding='utf-8'))
    charmap = regionScripts.loadCharmap(engine)
    sign, person = spec['maps'][0]['signs'][0], spec['maps'][0]['trainers'][0]
    trainer = next(t for t in spec['trainers'] if t['id'] == person['trainer'])
    flag = TRAINER_FLAGS_START + regionScripts.trainerIds(engine)[person['trainer']]
    species = regionScripts.engineSpecies(engine)[trainer['party'][0]['species']]

    def text(s):
        return regionScripts.encodeText(s, charmap, 'test')

    var4, battleText = address(STRING_VAR_4), address(BATTLE_TEXT)
    cases = {
        'compiled': (None, REPEL + TO_SIGN + readSign(1, var4, compiledText(engine, 'Route101_Text_RouteSign', charmap)) + TO_TRAINER
                     + steps(('DOWN', 16, 11)) + [f'flag|no battle|{flag}|0|-|1']),
        'written': (a.scripts, REPEL + TO_SIGN + readSign(sign['text'].count('\n\n') + 1, var4, text(sign['text']))
                    + [f'flag|not beaten yet|{flag}|0|-|1'] + TO_TRAINER + [
                        f'mem|trainer walks up and speaks|{var4}|0|{text(person["intro"]).hex()}|-|600',
                        f'mem|trainer name in battle|{battleText}|{BATTLE_TEXT_SIZE}|'
                        f'{regionScripts.encodeLine(trainer["name"], charmap, "name").hex()}|A|3000',
                        f'mem|opponent species|{address("gBattleMons", BATTLE_MON_SIZE)}|0|{species.to_bytes(2, "little").hex()}|A|3000',
                        # the quick start's Mudkip lists Growl first; pick Rock Throw, and the cursor stays there
                        'tap|wait for the battle menu|B|600', 'tap|choose Battle|A|40',
                        'tap|move cursor down|DOWN|10', 'tap|move cursor right|RIGHT|10', 'tap|use Rock Throw|A|10',
                        # the battle engine may add its own ending after the text
                        f'mem|defeat text|{battleText}|{BATTLE_TEXT_SIZE}|{text(person["defeat"])[:-1].hex()}|A|9000',
                        f'flag|trainer flag set|{flag}|1|A|1200',
                        f'mem|after text when spoken to|{var4}|0|{text(person["after"]).hex()}|A|1800',
                    ]),
    }

    baseBytes = open(base, 'rb').read()
    blockAt, capacity = regionBlock.findBlock(baseBytes)
    result, running = {'cases': [], 'ok': True}, []
    for name, (scripts, actions) in cases.items():
        caseOut = os.path.join(out, name)
        os.makedirs(caseOut)
        rom, actionsPath = os.path.join(out, f'{name}.gba'), os.path.join(caseOut, 'actions.txt')
        info = regionBlock.writeRom(base, rom, [], engine, scripts)
        open(actionsPath, 'w', encoding='utf-8').write('\n'.join(actions) + '\n')
        cmd = [driver, rom, caseOut, address('gSaveBlock1Ptr'), str(FLAGS_OFFSET), *map(str, walkTest.mapId(engine, 'Route101')),
               *map(str, walkTest.START), actionsPath]
        running.append((name, info, rom, caseOut, len(actions), subprocess.Popen(cmd)))
    for name, info, rom, caseOut, wanted, process in running:
        try:
            process.wait(timeout=a.timeout)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()
            print(f'{name}: driver stopped after {a.timeout}s')
        try:
            played = json.load(open(os.path.join(caseOut, 'scriptResult.json')))
        except (OSError, ValueError):
            played = {'ok': False, 'booted': False, 'actions': []}
        romBytes, end = open(rom, 'rb').read(), blockAt + capacity
        outside = len(romBytes) != len(baseBytes) or romBytes[:blockAt] != baseBytes[:blockAt] or romBytes[end:] != baseBytes[end:]
        ok = bool(played['ok']) and len(played['actions']) == wanted and not outside
        result['cases'].append({'name': name, 'ok': ok, 'blockUsed': info['used'], 'changedBytes': info['changedBytes'],
                                'changedOutsideBlock': outside, **{k: played[k] for k in ('booted', 'actions')}})
        result['ok'] = result['ok'] and ok
        os.remove(rom)
        print(f'== {name}: {info["used"]} block bytes, {info["changedBytes"]} bytes changed, '
              f'{"CHANGES OUTSIDE THE BLOCK" if outside else "none outside the block"}')
        for act in played['actions']:
            print(f'{"PASS" if act["ok"] else "FAIL"}  {act["name"]:<32} at {act["at"]}, {act["frames"]} frames')
        print(f'{name}: {"passed" if ok else "FAILED"} ({len(played["actions"])} of {wanted} actions ran)')
    json.dump(result, open(os.path.join(out, 'regionScriptResult.json'), 'w'), indent=2)
    print('region script test', 'passed' if result['ok'] else 'FAILED')
    sys.exit(0 if result['ok'] else 1)


if __name__ == '__main__':
    main()
