#ifndef GUARD_CONSTANTS_RESTORATION_TASKS_H
#define GUARD_CONSTANTS_RESTORATION_TASKS_H

// A biome's number in the wild tables and on a caught Pokemon: its place among the FLAG_RESTORED_ flags, from 1; 0 is none
#define BIOME_T1 (FLAG_RESTORED_T1 - FLAG_RESTORED_T1 + 1)
#define BIOME_T2 (FLAG_RESTORED_T2 - FLAG_RESTORED_T1 + 1)
#define BIOME_T3 (FLAG_RESTORED_T3 - FLAG_RESTORED_T1 + 1)
#define BIOME_T4 (FLAG_RESTORED_T4 - FLAG_RESTORED_T1 + 1)
#define BIOME_TF1 (FLAG_RESTORED_TF1 - FLAG_RESTORED_T1 + 1)
#define BIOME_F1 (FLAG_RESTORED_F1 - FLAG_RESTORED_T1 + 1)
#define BIOME_F2 (FLAG_RESTORED_F2 - FLAG_RESTORED_T1 + 1)
#define BIOME_M1 (FLAG_RESTORED_M1 - FLAG_RESTORED_T1 + 1)
#define BIOME_M4 (FLAG_RESTORED_M4 - FLAG_RESTORED_T1 + 1)
#define BIOME_M2 (FLAG_RESTORED_M2 - FLAG_RESTORED_T1 + 1)
#define BIOME_M3 (FLAG_RESTORED_M3 - FLAG_RESTORED_T1 + 1)
#define BIOME_S2 (FLAG_RESTORED_S2 - FLAG_RESTORED_T1 + 1)
#define BIOME_SF2 (FLAG_RESTORED_SF2 - FLAG_RESTORED_T1 + 1)
#define BIOME_SM1 (FLAG_RESTORED_SM1 - FLAG_RESTORED_T1 + 1)
#define BIOME_MT1 (FLAG_RESTORED_MT1 - FLAG_RESTORED_T1 + 1)
#define BIOME_T5 (FLAG_RESTORED_T5 - FLAG_RESTORED_T1 + 1)
#define BIOME_T6 (FLAG_RESTORED_T6 - FLAG_RESTORED_T1 + 1)
#define BIOME_MT3 (FLAG_RESTORED_MT3 - FLAG_RESTORED_T1 + 1)
#define BIOME_MFT1 (FLAG_RESTORED_MFT1 - FLAG_RESTORED_T1 + 1)
#define BIOME_S1 (FLAG_RESTORED_S1 - FLAG_RESTORED_T1 + 1)
#define BIOME_T7 (FLAG_RESTORED_T7 - FLAG_RESTORED_T1 + 1)

// Unused in the engine; don't give them to anything else
#define VAR_TASK_STARTED VAR_UNUSED_0x40F8 // 1 + the spot of the task under way; the next two are that task's
#define VAR_DEPAVING_SMASHED VAR_UNUSED_0x40F9 // a bit for each square
#define VAR_DEPAVING_PLANTED VAR_UNUSED_0x40FA
#define VAR_LOGS_CARVED      VAR_UNUSED_0x40F9 // a bit for each log
#define VAR_GROWTH_CLEARED   VAR_UNUSED_0x40F9 // a bit for each patch
#define VAR_GROWTH_BURNT     VAR_UNUSED_0x40FA // the ones of them that were burnt
#define VAR_STIRRERS_CAUGHT  VAR_UNUSED_0x40F9 // a bit for each of who stirs up the mud
#define VAR_RAIDERS_GONE     VAR_UNUSED_0x40F9 // a bit for each of who ate the coral
#define VAR_HEAPS_GATHERED   VAR_UNUSED_0x40F9 // a bit for each heap of scrap
#define VAR_MURK_SOAKED_UP   VAR_UNUSED_0x40F9 // a bit for each patch of murk
#define VAR_JUNK_PULLED_OUT  VAR_UNUSED_0x40FA // a bit for the junk in each
#define VAR_PLUGS_DUG_OUT    VAR_UNUSED_0x40F9 // a bit for each plug of sand
#define VAR_TRASH_HAULED     VAR_UNUSED_0x40F9 // a bit for each heap of trash
#define VAR_STRANDED_FREED   VAR_UNUSED_0x40FA // a bit for the Pokemon under each
#define VAR_PILES_CLEARED    VAR_UNUSED_0x40F9 // a bit for each pile of floating trash
#define VAR_NET_CUT          VAR_UNUSED_0x40F9 // a bit for each part of the net
#define VAR_TRAPS_OPENED     VAR_UNUSED_0x40F9 // a bit for each lost trap
#define VAR_MOUNDS_DUG       VAR_UNUSED_0x40F9 // a bit for each mound over buried seeds
#define VAR_BEDS_PLANTED     VAR_UNUSED_0x40FA // a bit for each bed of the bare ground
#define VAR_DITCHES_PLUGGED  VAR_UNUSED_0x40F9 // a bit for each drainage ditch
#define VAR_HOLES_FLUSHED    VAR_UNUSED_0x40F9 // a bit for each muncher's hole
#define VAR_SAPLINGS_1       VAR_UNUSED_0x40F9 // a bit for each tile of the clearing
#define VAR_SAPLINGS_2       VAR_UNUSED_0x40FA // from the seventeenth on
#define VAR_RINGS_CLOSED     VAR_UNUSED_0x40F9 // a bit for each ring that is closed, from the fifth on for each rock that is used, from the ninth on for each ring full of water
#define VAR_TIDE_CLOCK       VAR_UNUSED_0x40FA // the steps since the first rock was shoved, or 0
#define VAR_BURROWS_DUG      VAR_UNUSED_0x40F9 // a bit for each scrape in the sand
#define VAR_TRAILS_FOLLOWED  VAR_UNUSED_0x40F9 // a bit for each trail in the snow
#define VAR_HATCHES_OPEN     VAR_UNUSED_0x40F9 // a bit for each hatch of the hold
#define VAR_ROCKS_SMASHED    VAR_UNUSED_0x40F9 // a bit for each tile of fallen rocks

// Set by the load script of a map with a parking lot, before Depaving_DrawLot, in tiles of its layout; no other script of the map may use them
#define VAR_LOT_CORNER VAR_TEMP_C // left + top * 256
#define VAR_LOT_SIZE   VAR_TEMP_D // width + height * 256
#define VAR_LOT_JUST_DONE VAR_TEMP_E // the lot was finished on this visit

// The job lot: a parking lot on a map of its own that is paved over again in a new shape for every paid run. A town's load script sets VAR_JOB_LOT to that
// map, and the map's own to JOB_WAITING. All of it is gone when the player leaves, so it can't get in the way of a task
#define VAR_JOB_LOT     VAR_TEMP_6
#define VAR_JOB_SMASHED VAR_TEMP_5 // a bit for each square
#define VAR_JOB_PLANTED VAR_TEMP_0 // the same, and the squares outside the shape
#define JOB_WAITING 0xFFFE
#define JOB_STARTED 0xFFFF
#define JOB_LOT_X 11 // where the player comes in
#define JOB_LOT_Y 23

// The hollow logs' load script sets this to how many fallen logs the map has. Each has a newcomer, a person with OBJ_EVENT_GFX_VAR_0 on
// and the flags below, in the order of the logs: from the top, then from the left
#define VAR_LOG_COUNT VAR_TEMP_F
#define MAX_LOGS 4

// The load script of a map with an overgrown meadow sets these to the box round it, in tiles of its layout
#define VAR_MEADOW_CORNER VAR_TEMP_A // left + top * 256
#define VAR_MEADOW_SIZE   VAR_TEMP_B // width + height * 256
#define FLAG_HIDE_NEWCOMER_1 FLAG_TEMP_1C // to FLAG_TEMP_1F

// The collapsed roost's load script sets this to how many tiles the rocks fell on. The flyers are newcomers like the ones of the logs, but up to
// three, and all of them come once the last rock is gone
#define VAR_ROCK_COUNT VAR_TEMP_9
#define MAX_ROCKS  6
#define MAX_FLYERS 3

// The muddy lake's load script sets this to how many Pokemon stir up its mud. They are people like the newcomers, each gone once it is in the net
#define VAR_STIRRER_COUNT VAR_TEMP_8
#define MAX_STIRRERS 3

// The bitten reef's load script sets this to how many raiders it has. They are people like the newcomers; a reef builder comes up in each one's gap,
// a person with OBJ_EVENT_GFX_VAR_3 on and the flags below
#define VAR_RAIDER_COUNT VAR_TEMP_7
#define MAX_RAIDERS 3
#define FLAG_HIDE_BUILDER_1 FLAG_TEMP_19 // to FLAG_TEMP_1B

// The mine's load script sets this to how many heaps of scrap it has: objects with the flags of the newcomers, each gone once it is in the pit. The scrap
// eaters that come at the end are people with OBJ_EVENT_GFX_VAR_0 on and the flags of the reef's builders
#define VAR_HEAP_COUNT VAR_TEMP_5
#define MAX_HEAPS  3
#define MAX_EATERS 3

// The clogged sewer's load script sets this to how many pieces of junk are stuck in its murk: objects with the flags below, each gone once it is pulled out
#define VAR_JUNK_COUNT VAR_TEMP_0
#define MAX_JUNK 6
#define FLAG_HIDE_JUNK_1 FLAG_TEMP_19 // to FLAG_TEMP_1E

// The silted channel's load script sets these, x + y * 256: the tile the sea comes in at (never on the first row, so never under 256), the tile where the channel
// meets the pool, the pool's corner and its width + height * 256. Its plugs of sand are objects with the flags below
#define VAR_TIDE_FROM VAR_TEMP_2
#define VAR_TIDE_TO   VAR_TEMP_3
#define VAR_TIDE_POOL VAR_TEMP_4
#define VAR_TIDE_SIZE VAR_TEMP_6
#define MAX_PLUGS 5
#define FLAG_HIDE_PLUG_1 FLAG_TEMP_19 // to FLAG_TEMP_1D

// The littered bank's load script says so in the var that counts a reef's raiders. The heaps, and what is under them, are the objects with the flags below
#define VAR_SHORE  VAR_TEMP_7
#define SHORE_HERE 0xFF
#define SHORE_HEAPS 5
#define FLAG_HIDE_HEAP_1 FLAG_TEMP_19 // to FLAG_TEMP_1D

// The river's load script says so in the same var. A pile is two objects with one flag of the ones below; who hides in the last one shows in the place of its first
#define VAR_RIVER   VAR_TEMP_7
#define RIVER_HERE  0xFE
#define RIVER_PILES 6 // at most
#define FLAG_HIDE_PILE_1 FLAG_TEMP_19 // to FLAG_TEMP_1E

// The open ocean's load script says so in the same var. Who is caught in the net is a person with OBJ_EVENT_GFX_VAR_0 on and the first newcomer's flag
#define VAR_OCEAN   VAR_TEMP_7
#define OCEAN_HERE  0xFD

// The sea floor's load script says so in the same var. A lost trap is two objects with one flag of the ones below: the trap, and who is in it, a person with
// OBJ_EVENT_GFX_VAR_0 on
#define VAR_SEA_FLOOR  VAR_TEMP_7
#define SEA_FLOOR_HERE 0xFC
#define MAX_TRAPS 4
#define FLAG_HIDE_TRAP_1 FLAG_TEMP_19 // to FLAG_TEMP_1C

// The shrubland's load script says so in the same var. The mounds its seeds are buried under are objects with the flags below, as many as its bare ground has beds
#define VAR_HEATH  VAR_TEMP_7
#define HEATH_HERE 0xFB
#define MAX_MOUNDS 4
#define FLAG_HIDE_MOUND_1 FLAG_TEMP_19 // to FLAG_TEMP_1C

// The marsh's load script says so in the same var. Each dried-out plot has a log, an object with one of the flags below, in the order of the plots
#define VAR_MARSH  VAR_TEMP_7
#define MARSH_HERE 0xFA
#define MAX_PLOTS  3
#define FLAG_HIDE_LOG_1 FLAG_TEMP_19 // to FLAG_TEMP_1B

// The tidal mudflat's load script says so in the same var. Each bare plot has a hole, a person with OBJ_EVENT_GFX_VAR_0 on and one of the river piles' flags
#define VAR_FLAT  VAR_TEMP_7
#define FLAT_HERE 0xF9
#define MAX_HOLES 4 // to FLAG_TEMP_1C

// The bare clearing's load script says so in the same var
#define VAR_GROVE  VAR_TEMP_7
#define GROVE_HERE 0xF8

// The tide pools' load script says so in the same var. Each ring has a rock, an object with one of the first three flags, and who moves in, a person with
// OBJ_EVENT_GFX_VAR_0 on and one of the others, one tile in from the ring's top left corner
#define VAR_POOLS  VAR_TEMP_7
#define POOLS_HERE 0xF7
#define MAX_RINGS  3
#define FLAG_HIDE_STONE_1   FLAG_TEMP_19 // to FLAG_TEMP_1B
#define FLAG_HIDE_SETTLER_1 FLAG_TEMP_1C // to FLAG_TEMP_1E

// The desert's load script says so in the same var. Its scrapes are people with OBJ_EVENT_GFX_VAR_4 on, first the four that become burrows, then the decoys, which have the
// flags below. Who moves in are people with OBJ_EVENT_GFX_VAR_0 on and the newcomers' flags, in the order of the burrows
#define VAR_DENS  VAR_TEMP_7
#define DENS_HERE 0xF6
#define MAX_BURROWS 4
#define MAX_DECOYS  3
#define FLAG_HIDE_DECOY_1 FLAG_TEMP_19 // to FLAG_TEMP_1B
#define SCRAPE_FREE    0
#define SCRAPE_CROWDED 1 // too near a burrow
#define SCRAPE_DUG     2 // a burrow itself

// The raided nests' load script says so in the same var. At the end of each trail hides an intruder, a person with OBJ_EVENT_GFX_VAR_0 on and one of the first flags below.
// The birds are people with OBJ_EVENT_GFX_VAR_3 on and the next three, and the nests all have OBJ_EVENT_GFX_VAR_6. Nobody ever sees the objects with the last flag: they
// are the corners of the trails, from the nests on, and the number of the trail is in their trainer range
#define VAR_NESTS  VAR_TEMP_7
#define NESTS_HERE 0xF5
#define MAX_TRAILS 3
#define MAX_BENDS  8
#define FLAG_HIDE_INTRUDER_1 FLAG_TEMP_19 // to FLAG_TEMP_1B
#define FLAG_HIDE_BIRD_1     FLAG_TEMP_1C // to FLAG_TEMP_1E
#define FLAG_HIDE_CORNERS    FLAG_TEMP_1F

// The sunken hold's load script says so in the same var. Its hatches are objects with the first flags below, and with the side they open from in their trainer range: the
// room before them or the one after, reading like a page. Who moves into each room but the first are people with OBJ_EVENT_GFX_VAR_0 on and the other flags
#define VAR_HOLD  VAR_TEMP_7
#define HOLD_HERE 0xF4
#define MAX_ROOMS     6
#define MAX_HATCHES   7
#define SETTLER_KINDS 3
#define ROOM_WIDTH    7
#define ROOM_HEIGHT   5
#define SEA_IN_HOLD   368 // General's open sea
#define OPENS_FROM_ROOM_BEFORE 1
#define OPENS_FROM_ROOM_AFTER  2
#define FLAG_HIDE_HATCH_1  FLAG_TEMP_12 // to FLAG_TEMP_18
#define FLAG_HIDE_LODGER_1 FLAG_TEMP_19 // to FLAG_TEMP_1D

// Whether a Pokemon can help with a task
#define HELPER_FITS       0
#define HELPER_NOT_PICKED 1
#define HELPER_NOT_ABLE   2 // fainted, or an Egg
#define HELPER_WRONG_KIND 3 // not on the role's list
#define HELPER_NOT_LOCAL  4 // not caught in the biome

// A task, as whoever asks for help sees it
#define TASK_NEW            0
#define TASK_STARTED        1
#define TASK_BUSY_ELSEWHERE 2 // another task is under way
#define TASK_DONE           3

#endif // GUARD_CONSTANTS_RESTORATION_TASKS_H
