"""Quick start: a new game goes straight onto Route 101 with one Pokémon in the party.

For trying a build by hand (buildRom.py --quick-start) and for the emulator tests (tests/emu/). It
patches the engine's C after the package is applied, so the harness's next run resets it:
  - Birch's speech is skipped (the player keeps the default name and gender)
  - the truck and the house are skipped: the player starts on Route 101 at START, away from the
    Birch-rescue triggers
  - one Pokémon (STARTER at STARTER_LEVEL) is in the party and the Pokémon menu is on, so wild
    battles work
Because the player never sets the wall clock, the game's time of day is the cartridge clock's hour
(in mGBA: Tools > Game Overrides > Realtime clock).
"""
import os

START = (8, 3)  # a path tile on Route 101, away from the Birch-rescue triggers (y >= 13)
STARTER = 'SPECIES_MUDKIP'
STARTER_LEVEL = 10


class QuickStartError(Exception):
    pass


def patches(starter=STARTER, level=STARTER_LEVEL):
    """(file, exact text, replacement): each target must appear exactly once on the pinned engine."""
    return [
        ('src/main_menu.c',
         'static void Task_NewGameBirchSpeech_Init(u8 taskId)\n{\n',
         'static void Task_NewGameBirchSpeech_Init(u8 taskId)\n{\n'
         '    // quick start: skip the speech, straight into a new game\n'
         '    FreeAllWindowBuffers();\n    SetMainCallback2(CB2_NewGame);\n    DestroyTask(taskId);\n    return;\n'),
        ('src/new_game.c',
         'SetWarpDestination(MAP_GROUP(MAP_INSIDE_OF_TRUCK), MAP_NUM(MAP_INSIDE_OF_TRUCK), WARP_ID_NONE, -1, -1);',
         f'SetWarpDestination(MAP_GROUP(MAP_ROUTE101), MAP_NUM(MAP_ROUTE101), WARP_ID_NONE, {START[0]}, {START[1]}); // quick start'),
        ('src/overworld.c',
         '        gFieldCallback = ExecuteTruckSequence;',
         '        gFieldCallback = FieldCB_WarpExitFadeFromBlack; // quick start: no truck'),
        ('src/new_game.c',
         '#include "rtc.h"\n',
         '#include "rtc.h"\n#include "script_pokemon_util.h" // quick start\n'),
        ('src/new_game.c',
         '    ClearFollowerNPCData();\n}\n',
         '    ClearFollowerNPCData();\n'
         f'    ScriptGiveMon({starter}, {level}, ITEM_NONE); // quick start: one Pokemon in the party\n'
         '    FlagSet(FLAG_SYS_POKEMON_GET);\n}\n'),
    ]


def apply(engine, extra=(), starter=STARTER, level=STARTER_LEVEL, log=print):
    """Apply the quick-start patches (plus any extra (file, old, new) patches). Already-applied ones are skipped."""
    for rel, old, new in list(patches(starter, level)) + list(extra):
        path = os.path.join(engine, rel)
        with open(path, encoding='utf-8') as f:
            text = f.read()
        if new in text:
            continue
        if text.count(old) != 1:
            raise QuickStartError(f'{rel}: expected the patch target once, found {text.count(old)} '
                                  f'(engine not at the pinned commit?)')
        with open(path, 'w', encoding='utf-8', newline='\n') as f:
            f.write(text.replace(old, new))
        log(f'patched {rel}')
