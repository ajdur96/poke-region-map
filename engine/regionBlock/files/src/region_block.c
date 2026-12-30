// Region data block in ROM (poke-region-map engine/regionBlock; X7, X8).
//
// gRegionDataBlock is reserved space in ROM. The build leaves it empty (version 0); after the build,
// tools/export/regionBlock.py finds it by its magic and writes a region into it, with no recompiling.
// These hooks ask this file first, and fall back to the compiled data when the block has no answer:
//   GetMapLayout (overworld.c)                         layouts, for the current map and connected maps
//   Overworld_GetMapHeaderByGroupAndId (overworld.c)   map headers, and through them events and scripts
//   GetTrainerStructFromId (data.h)                    trainers and their parties
//   gWildMonHeaders (wild_encounter.h)                 wild encounters: all tables of the game, not only changed ones
//   gRegionMapEntries, gRegionMapInfos (region_map.h)  names and positions of map sections; Town Map and Pokedex
//                                                      area pictures
//   GetMapSecIdAt (region_map.c)                       the Town Map's grid
//   GetHealLocation, GetHealNpcLocalId and SetWhiteoutRespawnWarpAndHealerNPC (heal_location.c)
//                                                      where Fly lands and a blackout ends
// With a Town Map in the block, the PokeNav's zoomed map leaves out Hoenn's landmark names and street maps
// (landmark.c, pokenav_region_map.c).
//
// The block's ROM address never moves once the engine is built, so layouts, map headers, events, scripts, texts
// and trainers are written as the engine's own structs and script bytecode with absolute pointers. Nothing is
// unpacked or relocated at run time, and nothing takes RAM. The writer needs some tables from the build: the
// compiled maps, trainers, wild tables, map sections and region map pictures (it copies those, then changes them)
// and the tilesets a layout can point to, so the block's header points at them.
//
// A map or layout with a number the build doesn't have is a new one; only the block knows it.
//
// Block format, little-endian (keep in step with tools/export/regionBlock.py):
//   struct RegionBlockHeader (below), 0x60 bytes, then everything it points to, in any order:
//   four tables of struct RegionBlockEntry, each sorted by id, and what their entries point to
//         layouts    id = layout ID                     -> struct MapLayout
//         maps       id = map group << 8 | map number   -> struct MapHeader
//         trainers   id = trainer ID                    -> struct Trainer
//         heal locations  id = HEAL_LOCATION_*          -> struct RegionBlockHealLocation
//   one array of struct WildPokemonHeader, closed by MAP_UNDEFINED as the engine's own is; the tables of a map with
//   badge levels point at its struct WildZone and, if it has them, at their slots' unlock badges (wild_zone.c). A map in
//   a biome has two entries, before and after its restoration
//   and one struct RegionBlockTownMap, whose arrays are as long as the engine's own
#include "global.h"
#include "battle.h"
#include "battle_setup.h"
#include "data.h"
#include "fieldmap.h"
#include "region_block.h"
#include "region_map.h"
#include "wild_encounter.h"
#include "wild_zone.h"
#include "constants/event_bg.h"
#include "constants/event_objects.h"
#include "constants/flags.h"
#include "constants/map_scripts.h"
#include "constants/region_map_sections.h"
#include "constants/script_commands.h"

// A 36x36 map takes about 2.7 KB, so this holds over a thousand squares. The build without it ends near 25.6 MB of 32.
#define REGION_BLOCK_SIZE    0x400000
#define REGION_BLOCK_VERSION 9
#define REGION_BLOCK_HEADER  0x60

// Every tileset header in src/data/tilesets/headers.h, in file order (generated when the patch is applied).
#include "data/region_block_tilesets.h"

extern const struct MapHeader *const *const gMapGroups[];

struct RegionBlockHeader
{
    /*0x00*/ u8 magic[8];        // "PRMBLK01"
    /*0x08*/ u32 capacity;       // size of the whole block in bytes
    /*0x0C*/ u16 version;        // REGION_BLOCK_VERSION once written; 0 = empty
    /*0x0E*/ u16 layoutCount;
    /*0x10*/ u16 mapCount;
    /*0x12*/ u16 trainerCount;
    /*0x14*/ u32 layoutsOffset;  // from the start of the block, as the next two
    /*0x18*/ u32 mapsOffset;
    /*0x1C*/ u32 trainersOffset;
    // Set by the build and kept by the writer:
    /*0x20*/ const struct MapHeader *const *const *mapGroups;
    /*0x24*/ const struct Trainer *trainers;
    /*0x28*/ const struct Tileset *const *tilesets; // sRegionBlockTilesets
    /*0x2C*/ u16 trainersCount;
    /*0x2E*/ u16 tilesetsCount;
    /*0x30*/ u16 engineVersion;  // the format this engine reads (REGION_BLOCK_VERSION)
    /*0x32*/ u16 healLocationCount; // set by the writer
    /*0x34*/ const struct WildPokemonHeader *wildHeaders;
    /*0x38*/ u32 wildHeadersOffset; // set by the writer, from the start of the block; 0 = use the compiled tables
    /*0x3C*/ u32 townMapOffset;     // the same, to struct RegionBlockTownMap
    // Set by the build:
    /*0x40*/ const struct RegionMapLocation *mapSections;
    /*0x44*/ const struct RegionMapInfo *regionMaps;
    /*0x48*/ u16 mapSectionsCount;
    /*0x4A*/ u16 regionMapsCount;
    /*0x4C*/ u32 healLocationsOffset; // set by the writer
    /*0x50*/ u32 unused[4];
};

struct RegionBlockTownMap
{
    const struct RegionMapLocation *mapSections; // by MAPSEC_*
    const struct RegionMapInfo *regionMaps;      // by REGION_MAP_*
    const mapsec_u8_t *layout;                   // 15 rows of 28
};

struct RegionBlockEntry
{
    u16 id;
    u16 unused;
    const void *data;
};

struct RegionDataBlock
{
    struct RegionBlockHeader header;
    u8 data[REGION_BLOCK_SIZE - REGION_BLOCK_HEADER];
};

const struct RegionDataBlock gRegionDataBlock __attribute__((aligned(4))) =
{
    .header =
    {
        .magic = {'P', 'R', 'M', 'B', 'L', 'K', '0', '1'},
        .capacity = REGION_BLOCK_SIZE,
        .mapGroups = gMapGroups,
        .trainers = &gTrainers[DIFFICULTY_NORMAL][0],
        .tilesets = sRegionBlockTilesets,
        .trainersCount = TRAINERS_COUNT,
        .tilesetsCount = ARRAY_COUNT(sRegionBlockTilesets),
        .engineVersion = REGION_BLOCK_VERSION,
        .wildHeaders = gCompiledWildMonHeaders,
        .mapSections = gCompiledRegionMapEntries,
        .regionMaps = gCompiledRegionMapInfos,
        .mapSectionsCount = MAPSEC_NONE,
        .regionMapsCount = REGION_MAP_SEVII67 + 1,
    },
};

// The struct layouts tools/export/regionBlock.py, regionEvents.py, regionEncounters.py, regionTownMap.py and regionHealing.py write. An engine update that moves a field stops the
// build here instead of shipping a writer that puts bytes in the wrong place.
#define CHECK_OFFSET(type, field, offset) _Static_assert(offsetof(type, field) == (offset), #type "." #field " moved: update regionEvents.py")
#define CHECK_VALUE(expr, value) _Static_assert((expr) == (value), #expr " changed: update regionEvents.py")
CHECK_VALUE(sizeof(struct RegionBlockHeader), REGION_BLOCK_HEADER);
CHECK_VALUE(sizeof(struct RegionDataBlock), REGION_BLOCK_SIZE);
CHECK_VALUE(sizeof(struct RegionBlockEntry), 8);
CHECK_VALUE(sizeof(struct MapLayout), 28);
CHECK_OFFSET(struct MapLayout, border, 8);
CHECK_OFFSET(struct MapLayout, map, 12);
CHECK_OFFSET(struct MapLayout, primaryTileset, 16);
CHECK_OFFSET(struct MapLayout, secondaryTileset, 20);
CHECK_OFFSET(struct MapLayout, isFrlg, 24);
CHECK_OFFSET(struct MapLayout, borderWidth, 25);
CHECK_OFFSET(struct MapLayout, borderHeight, 26);
CHECK_VALUE(sizeof(struct MapHeader), 28);
CHECK_OFFSET(struct MapHeader, events, 4);
CHECK_OFFSET(struct MapHeader, connections, 12);
CHECK_OFFSET(struct MapHeader, music, 16);
CHECK_OFFSET(struct MapHeader, mapLayoutId, 18);
CHECK_OFFSET(struct MapHeader, regionMapSectionId, 20);
CHECK_OFFSET(struct MapHeader, weather, 21);
CHECK_OFFSET(struct MapHeader, mapType, 22);
CHECK_OFFSET(struct MapHeader, floorNumber, 23);
CHECK_OFFSET(struct MapHeader, nightMusic, 24);
CHECK_OFFSET(struct MapHeader, battleType, 27);
CHECK_VALUE(sizeof(struct MapConnections), 8);
CHECK_VALUE(sizeof(struct MapConnection), 12);
CHECK_OFFSET(struct MapConnection, offset, 4);
CHECK_OFFSET(struct MapConnection, mapGroup, 8);
CHECK_OFFSET(struct MapConnection, mapNum, 9);
CHECK_VALUE(CONNECTION_SOUTH, 1);
CHECK_VALUE(CONNECTION_EMERGE, 6);
CHECK_VALUE(sizeof(struct MapEvents), 20);
CHECK_OFFSET(struct MapEvents, objectEvents, 4);
CHECK_OFFSET(struct MapEvents, warps, 8);
CHECK_OFFSET(struct MapEvents, coordEvents, 12);
CHECK_OFFSET(struct MapEvents, bgEvents, 16);
CHECK_VALUE(sizeof(struct ObjectEventTemplate), 24);
CHECK_OFFSET(struct ObjectEventTemplate, kind, 3);
CHECK_OFFSET(struct ObjectEventTemplate, movementType, 9);
CHECK_OFFSET(struct ObjectEventTemplate, trainerType, 12);
CHECK_OFFSET(struct ObjectEventTemplate, trainerRange_berryTreeId, 14);
CHECK_OFFSET(struct ObjectEventTemplate, script, 16);
CHECK_OFFSET(struct ObjectEventTemplate, flagId, 20);
CHECK_VALUE(OBJECT_EVENT_TEMPLATES_COUNT, 64);
CHECK_VALUE(sizeof(struct WarpEvent), 8);
CHECK_OFFSET(struct WarpEvent, warpId, 5);
CHECK_OFFSET(struct WarpEvent, mapGroup, 7);
CHECK_VALUE(sizeof(struct CoordEvent), 16);
CHECK_OFFSET(struct CoordEvent, trigger, 6);
CHECK_OFFSET(struct CoordEvent, index, 8);
CHECK_OFFSET(struct CoordEvent, script, 12);
CHECK_VALUE(sizeof(struct BgEvent), 12);
CHECK_OFFSET(struct BgEvent, kind, 5);
CHECK_OFFSET(struct BgEvent, bgUnion, 8);
CHECK_VALUE(sizeof(struct Trainer), 52);
CHECK_OFFSET(struct Trainer, party, 8);
CHECK_OFFSET(struct Trainer, trainerName, 33);
CHECK_OFFSET(struct Trainer, poolSize, 44);
CHECK_OFFSET(struct Trainer, overrideTrainer, 48);
CHECK_VALUE(TRAINER_NAME_LENGTH, 10);
CHECK_VALUE(sizeof(struct TrainerMon), 36);
CHECK_OFFSET(struct TrainerMon, species, 20);
CHECK_OFFSET(struct TrainerMon, lvl, 26);
CHECK_OFFSET(struct TrainerMon, friendship, 28);
CHECK_OFFSET(struct TrainerMon, tags, 32);
CHECK_VALUE(TRAINER_MON_RANDOM_GENDER, 3);
CHECK_VALUE(POKEBALL_COUNT, 28);
CHECK_VALUE(MAX_DYNAMAX_LEVEL, 10);
CHECK_VALUE(sizeof(struct WildPokemon), 4);
CHECK_OFFSET(struct WildPokemon, species, 2);
CHECK_VALUE(sizeof(struct WildPokemonInfo), 16);
CHECK_OFFSET(struct WildPokemonInfo, wildPokemon, 4);
CHECK_OFFSET(struct WildPokemonInfo, zone, 8);
CHECK_OFFSET(struct WildPokemonInfo, unlockBadges, 12);
CHECK_VALUE(sizeof(struct WildZone), 8);
CHECK_OFFSET(struct WildZone, topOffset, 1);
CHECK_OFFSET(struct WildZone, evolutionCount, 2);
CHECK_OFFSET(struct WildZone, evolutions, 4);
CHECK_VALUE(sizeof(struct WildEvolution), 12);
CHECK_OFFSET(struct WildEvolution, level, 4);
CHECK_OFFSET(struct WildEvolution, shares, 5);
CHECK_VALUE(sizeof(struct WildEncounterTypes), 20);
CHECK_OFFSET(struct WildEncounterTypes, waterMonsInfo, 4);
CHECK_OFFSET(struct WildEncounterTypes, rockSmashMonsInfo, 8);
CHECK_OFFSET(struct WildEncounterTypes, fishingMonsInfo, 12);
CHECK_VALUE(sizeof(struct WildPokemonHeader), 84);
CHECK_OFFSET(struct WildPokemonHeader, biome, 2);
CHECK_OFFSET(struct WildPokemonHeader, encounterTypes, 4);
CHECK_VALUE(FLAG_RESTORED_SM1 - FLAG_RESTORED_T1, 24); // the 25 biomes, one after another
CHECK_VALUE(RESTORED_SPOTS_MAX, 93); // a spot has the seven bits above WildPokemonHeader.restored
CHECK_VALUE(TIME_MORNING, 0);
CHECK_VALUE(TIME_NIGHT, 3);
CHECK_VALUE(MAP_GROUP(MAP_UNDEFINED), 0xFF);
CHECK_VALUE(OW_TIME_OF_DAY_ENCOUNTERS, TRUE);
CHECK_VALUE(sizeof(struct RegionBlockTownMap), 12);
CHECK_VALUE(sizeof(struct RegionMapLocation), 8);
CHECK_OFFSET(struct RegionMapLocation, name, 4);
CHECK_VALUE(sizeof(mapsec_u8_t), 1);
CHECK_VALUE(sizeof(struct RegionBlockHealLocation), 20);
CHECK_OFFSET(struct RegionBlockHealLocation, healerLocalId, 16);
CHECK_OFFSET(struct RegionBlockHealLocation, healCenter, 8);
CHECK_OFFSET(struct HealLocation, x, 2);
CHECK_VALUE(LOCALID_NONE, 0);
CHECK_VALUE(sizeof(struct RegionMapInfo), 28);
CHECK_OFFSET(struct RegionMapInfo, dexMapGfx, 4);
CHECK_OFFSET(struct RegionMapInfo, dexMapPalette, 8);
CHECK_OFFSET(struct RegionMapInfo, regionMapTilemap, 12);
CHECK_OFFSET(struct RegionMapInfo, regionMapGfx, 16);
CHECK_OFFSET(struct RegionMapInfo, regionMapPalette, 20);
CHECK_OFFSET(struct RegionMapInfo, dexMapPaletteSize, 24);
CHECK_VALUE(REGION_MAP_HOENN, 0);
CHECK_VALUE(MAP_NAME_LENGTH, 16);
CHECK_VALUE(SCR_OP_END, 0x02);
CHECK_VALUE(SCR_OP_GOTO, 0x05);
CHECK_VALUE(SCR_OP_SETFLAG, 0x29);
CHECK_VALUE(SCR_OP_SETRESPAWN, 0x9F);
CHECK_VALUE(MAP_SCRIPT_ON_TRANSITION, 3);
CHECK_VALUE(SCR_OP_CALL_STD, 0x09);
CHECK_VALUE(SCR_OP_LOAD_WORD, 0x0F);
CHECK_VALUE(SCR_OP_TRAINERBATTLE, 0x5C);
CHECK_VALUE(sizeof(TrainerBattleParameter), 40);
CHECK_VALUE(SCR_OP_SETVAR, 0x16);
CHECK_VALUE(SCR_OP_LOCKALL, 0x69);
CHECK_VALUE(SCR_OP_RELEASEALL, 0x6B);
CHECK_VALUE(BG_EVENT_HIDDEN_ITEM, 7);
CHECK_VALUE(BG_EVENT_SECRET_BASE, 8);
CHECK_VALUE(OBJ_KIND_CLONE, 255);

// The block, or NULL while it is empty.
static const struct RegionBlockHeader *GetBlock(void)
{
    const struct RegionBlockHeader *block = &gRegionDataBlock.header;
    // The compiler can see the empty initializer above; hide it, or it folds every read to zero
    // and drops the hooks. The bytes in ROM are rewritten after the build.
    asm("" : "+r"(block));
    if (block->version != REGION_BLOCK_VERSION)
        return NULL;
    return block;
}

static const void *FindEntry(const struct RegionBlockHeader *block, u32 offset, u32 count, u32 id)
{
    const struct RegionBlockEntry *entries = (const struct RegionBlockEntry *)((const u8 *)block + offset);
    u32 low = 0, high = count;

    while (low < high)
    {
        u32 mid = (low + high) / 2;

        if (entries[mid].id == id)
            return entries[mid].data;
        if (entries[mid].id < id)
            low = mid + 1;
        else
            high = mid;
    }
    return NULL;
}

const struct MapLayout *RegionBlock_GetMapLayout(u16 mapLayoutId)
{
    const struct RegionBlockHeader *block = GetBlock();

    return block == NULL ? NULL : FindEntry(block, block->layoutsOffset, block->layoutCount, mapLayoutId);
}

const struct MapHeader *RegionBlock_GetMapHeader(u16 mapGroup, u16 mapNum)
{
    const struct RegionBlockHeader *block = GetBlock();

    // Callers pass s8 fields, so "no map" arrives as 0xFFFF; it must not match a real map's low byte.
    if (block == NULL || mapGroup > 0xFF || mapNum > 0xFF)
        return NULL;
    return FindEntry(block, block->mapsOffset, block->mapCount, mapGroup << 8 | mapNum);
}

const struct Trainer *RegionBlock_GetTrainer(u16 trainerId)
{
    const struct RegionBlockHeader *block = GetBlock();

    return block == NULL ? NULL : FindEntry(block, block->trainersOffset, block->trainerCount, trainerId);
}

const struct WildPokemonHeader *RegionBlock_GetWildMonHeaders(void)
{
    const struct RegionBlockHeader *block = GetBlock();

    if (block == NULL || block->wildHeadersOffset == 0)
        return gCompiledWildMonHeaders;
    return (const struct WildPokemonHeader *)((const u8 *)block + block->wildHeadersOffset);
}

static const struct RegionBlockTownMap *GetTownMap(void)
{
    const struct RegionBlockHeader *block = GetBlock();

    if (block == NULL || block->townMapOffset == 0)
        return NULL;
    return (const struct RegionBlockTownMap *)((const u8 *)block + block->townMapOffset);
}

const struct RegionMapLocation *RegionBlock_GetRegionMapEntries(void)
{
    const struct RegionBlockTownMap *townMap = GetTownMap();

    return townMap == NULL ? gCompiledRegionMapEntries : townMap->mapSections;
}

const struct RegionMapInfo *RegionBlock_GetRegionMapInfos(void)
{
    const struct RegionBlockTownMap *townMap = GetTownMap();

    return townMap == NULL ? gCompiledRegionMapInfos : townMap->regionMaps;
}

const mapsec_u8_t *RegionBlock_GetRegionMapLayout(void)
{
    const struct RegionBlockTownMap *townMap = GetTownMap();

    return townMap == NULL ? NULL : townMap->layout;
}

const struct RegionBlockHealLocation *RegionBlock_GetHealLocation(u32 healLocationId)
{
    const struct RegionBlockHeader *block = GetBlock();

    return block == NULL ? NULL : FindEntry(block, block->healLocationsOffset, block->healLocationCount, healLocationId);
}
