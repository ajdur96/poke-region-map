"""Quick start: a new game goes straight onto Route 101 (or a package's own start map) with one Pokémon in the party.

For trying a build by hand (buildRom.py --quick-start) and for the emulator tests (tests/emu/). It
patches the engine's C after the package is applied, so the harness's next run resets it:
  - Birch's speech is skipped (the player keeps the default name and gender)
  - the truck and the house are skipped: the player starts on Route 101 at START, away from the
    Birch-rescue triggers
  - the player is named PLAYER (boy); one Pokémon (STARTER at STARTER_LEVEL) is in the party
  - the party's Pokémon knows Strength, Rock Smash and Surf in its last three move slots and the player has the badges for them, so
    sea routes and the caves' puzzles can be tried. Where the start says "climb" (a region with sheer cliffs), a second Pokémon knows Rock Climb;
    where it says "bike" (the Cycling Road), the bag holds an Acro Bike, on the Select button;
    where it says "breed" (the Day Care), a Pikachu and a Ditto come along to be left there, and a Zigzagoon, for the lady keeps nobody down to one
  - the PokéNav is in the Start menu, so the region map (the Forge's Town Map) can be looked at
  - the opening story is marked done (Birch rescued, starter, Pokédex, running shoes), so Route 101's
    and Littleroot's intro triggers stay quiet. Later story (rival, Route 103) is untouched; the
    Pokédex shows only what you have seen. This is a test sandbox, not a consistent save
Because the player never sets the wall clock, the game's time of day is the cartridge clock's hour
(in mGBA: Tools > Game Overrides > Realtime clock).
"""
import os

START_MAP = 'MAP_ROUTE101'
START = (8, 3)  # a path tile on Route 101, away from the Birch-rescue triggers (y >= 13)
STARTER = 'SPECIES_MUDKIP'
STARTER_LEVEL = 10


# What moving in, the Route 101 rescue, Birch's lab and Mom's running shoes leave behind (data/maps/*/scripts.inc on
# the pinned engine), so no opening-story trigger fires on Route 101 or in Littleroot.
STORY_FLAGS = ['FLAG_SYS_POKEMON_GET', 'FLAG_SYS_POKEDEX_GET', 'FLAG_SYS_B_DASH', 'FLAG_RESCUED_BIRCH',
               'FLAG_HIDE_ROUTE_101_BIRCH_ZIGZAGOON_BATTLE', 'FLAG_HIDE_ROUTE_101_BIRCH_STARTERS_BAG',
               'FLAG_HIDE_ROUTE_101_BIRCH', 'FLAG_HIDE_ROUTE_101_ZIGZAGOON',
               'FLAG_HIDE_LITTLEROOT_TOWN_BRENDANS_HOUSE_TRUCK', 'FLAG_HIDE_LITTLEROOT_TOWN_MAYS_HOUSE_TRUCK',
               # the houses after moving in, for a boy: no movers, the player's mom only in his house (Brendan's),
               # the rival's mom only in hers (May's), May out on Route 103
               'FLAG_HIDE_LITTLEROOT_TOWN_PLAYERS_HOUSE_VIGOROTH_1', 'FLAG_HIDE_LITTLEROOT_TOWN_PLAYERS_HOUSE_VIGOROTH_2',
               'FLAG_HIDE_LITTLEROOT_TOWN_PLAYERS_BEDROOM_MOM', 'FLAG_HIDE_PLAYERS_HOUSE_DAD',
               'FLAG_HIDE_LITTLEROOT_TOWN_BRENDANS_HOUSE_RIVAL_MOM', 'FLAG_HIDE_LITTLEROOT_TOWN_BRENDANS_HOUSE_RIVAL_SIBLING',
               'FLAG_HIDE_LITTLEROOT_TOWN_BRENDANS_HOUSE_BRENDAN', 'FLAG_HIDE_LITTLEROOT_TOWN_BRENDANS_HOUSE_RIVAL_BEDROOM',
               'FLAG_HIDE_LITTLEROOT_TOWN_MAYS_HOUSE_MOM', 'FLAG_HIDE_LITTLEROOT_TOWN_MAYS_HOUSE_MAY',
               'FLAG_HIDE_LITTLEROOT_TOWN_MAYS_HOUSE_RIVAL_BEDROOM', 'FLAG_MET_RIVAL_MOM',
               # not opening story: the PokéNav (Devon's gift in Rustboro), so the region map can be opened
               'FLAG_SYS_POKENAV_GET']
STORY_VARS = [('VAR_ROUTE101_STATE', 3), ('VAR_BIRCH_LAB_STATE', 5), ('VAR_LITTLEROOT_INTRO_STATE', 7),
              ('VAR_LITTLEROOT_TOWN_STATE', 4), ('VAR_LITTLEROOT_RIVAL_STATE', 4),
              ('VAR_LITTLEROOT_HOUSES_STATE_MAY', 2), ('VAR_LITTLEROOT_HOUSES_STATE_BRENDAN', 2)]


class QuickStartError(Exception):
    pass

FIELD_MOVES = [('MOVE_DIVE', 4, 'FLAG_BADGE07_GET'), ('MOVE_STRENGTH', 3, 'FLAG_BADGE04_GET'), ('MOVE_ROCK_SMASH', 2, 'FLAG_BADGE03_GET'), ('MOVE_SURF', 1, 'FLAG_BADGE05_GET')]      # move, slot from the last, badge


def patches(starter=STARTER, level=STARTER_LEVEL, start=None):
    """(file, exact text, replacement): each target must appear exactly once on the pinned engine.
    start: {"map": "MAP_...", "x": .., "y": .., "climb": true where Rock Climb is needed, "bike": true where a bike is, "breed": true where a Day Care is}, default Route 101 at START (a package's "quickStart", X4)."""
    start = start or {'map': START_MAP, 'x': START[0], 'y': START[1]}
    m, sx, sy = start['map'], int(start['x']), int(start['y'])
    if not m.startswith('MAP_') or not m[4:].replace('_', '').isalnum():
        raise QuickStartError(f'quick start map {m!r} is not a MAP_ constant')
    return [
        ('src/main_menu.c',
         'static void Task_NewGameBirchSpeech_Init(u8 taskId)\n{\n',
         'static void Task_NewGameBirchSpeech_Init(u8 taskId)\n{\n'
         '    // quick start: skip the speech, straight into a new game\n'
         '    FreeAllWindowBuffers();\n    SetMainCallback2(CB2_NewGame);\n    DestroyTask(taskId);\n    return;\n'),
        ('src/new_game.c',
         'SetWarpDestination(MAP_GROUP(MAP_INSIDE_OF_TRUCK), MAP_NUM(MAP_INSIDE_OF_TRUCK), WARP_ID_NONE, -1, -1);',
         f'SetWarpDestination(MAP_GROUP({m}), MAP_NUM({m}), WARP_ID_NONE, {sx}, {sy}); // quick start'),
        ('src/overworld.c',
         '        gFieldCallback = ExecuteTruckSequence;',
         '        gFieldCallback = FieldCB_WarpExitFadeFromBlack; // quick start: no truck'),
        ('src/new_game.c',
         '#include "rtc.h"\n',
         '#include "rtc.h"\n#include "script_pokemon_util.h" // quick start\n#include "constants/moves.h"\n'),
        ('src/new_game.c',
         '    ClearFollowerNPCData();\n}\n',
         '    ClearFollowerNPCData();\n'
         '    { // quick start: named player, one Pokemon, the opening story marked done\n'
         '        static const u8 sQuickStartName[] = _("PLAYER");\n'
         '        StringCopy(gSaveBlock2Ptr->playerName, sQuickStartName);\n'
         '        gSaveBlock2Ptr->playerGender = MALE;\n'
         f'        ScriptGiveMon({starter}, {level}, ITEM_NONE);\n'
         + ''.join(f'        SetMonMoveSlot(&gParties[B_TRAINER_PLAYER][0], {move}, MAX_MON_MOVES - {slot});\n        FlagSet({badge});\n' for move, slot, badge in FIELD_MOVES)
         + (f'        ScriptGiveMon({starter}, {level}, ITEM_NONE);\n        SetMonMoveSlot(&gParties[B_TRAINER_PLAYER][1], MOVE_ROCK_CLIMB, 0);\n' if start.get('climb') else '')
         + (''.join(f'        ScriptGiveMon({s}, {level}, ITEM_NONE);\n' for s in ('SPECIES_PIKACHU', 'SPECIES_DITTO', 'SPECIES_ZIGZAGOON')) if start.get('breed') else '')
         + ('        AddBagItem(ITEM_ACRO_BIKE, 1);\n        gSaveBlock1Ptr->registeredItem = ITEM_ACRO_BIKE;\n' if start.get('bike') else '')
         + ''.join(f'        FlagSet({f});\n' for f in STORY_FLAGS)
         + ''.join(f'        VarSet({v}, {n});\n' for v, n in STORY_VARS)
         + '    }\n}\n'),
    ]


def apply(engine, extra=(), starter=STARTER, level=STARTER_LEVEL, start=None, log=print):
    """Apply the quick-start patches (plus any extra (file, old, new) patches). Already-applied ones are skipped."""
    for rel, old, new in list(patches(starter, level, start)) + list(extra):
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
