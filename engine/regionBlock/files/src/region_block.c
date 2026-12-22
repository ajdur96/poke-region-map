// Region data block in ROM (poke-region-map engine/regionBlock; X7, X8).
//
// gRegionDataBlock is reserved space in ROM. The build leaves it empty (version 0); after the build,
// tools/export/regionBlock.py finds it by its magic and writes a region into it, with no recompiling.
// Three hooks ask this file first, and fall back to the compiled data when the block has no answer:
//   GetMapLayout (overworld.c)                         layouts, for the current map and connected maps
//   Overworld_GetMapHeaderByGroupAndId (overworld.c)   map headers, and through them events and scripts
//   GetTrainerStructFromId (data.h)                    trainers and their parties
//
// The block's ROM address never moves once the engine is built, so map headers, events, scripts, texts and
// trainers are written as the engine's own structs and script bytecode with absolute pointers. Nothing is
// unpacked or relocated at run time. The writer needs two compiled tables as its starting point (it copies a
// map's compiled header and events, then changes them), so the block's header points at them.
//
// Block format, little-endian (keep in step with tools/export/regionBlock.py):
//   struct RegionBlockHeader (below), 0x30 bytes, then
//   layout entries at 0x30, 24 bytes each:
//         u16 layoutId, u16 width, u16 height, u8 borderWidth, u8 borderHeight,
//         u16 primaryTileset, u16 secondaryTileset   (indexes into sRegionBlockTilesets)
//         u32 blockOffset, u32 borderOffset          (from the start of the block, 4-aligned)
//         u8 isFrlg, u8 pad[3]
//   struct RegionBlockMap entries at mapsOffset
//   struct RegionBlockTrainer entries at trainersOffset
//   everything those point to
#include "global.h"
#include "battle.h"
#include "battle_setup.h"
#include "data.h"
#include "fieldmap.h"
#include "region_block.h"
#include "constants/event_bg.h"
#include "constants/event_objects.h"
#include "constants/script_commands.h"

#define REGION_BLOCK_SIZE    0x10000
#define REGION_BLOCK_VERSION 2
#define REGION_BLOCK_HEADER  0x30
#define REGION_BLOCK_ENTRY   24
#define REGION_BLOCK_MAX_LAYOUTS 16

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
    /*0x14*/ u32 mapsOffset;     // from the start of the block
    /*0x18*/ u32 trainersOffset; // from the start of the block
    // Set by the build and kept by the writer:
    /*0x1C*/ const struct MapHeader *const *const *mapGroups;
    /*0x20*/ const struct Trainer *trainers;
    /*0x24*/ u16 trainersCount;
    /*0x26*/ u16 engineVersion;  // the format this engine reads (REGION_BLOCK_VERSION)
    /*0x28*/ u8 unused[8];
};

struct RegionBlockMap
{
    u8 mapGroup;
    u8 mapNum;
    u16 unused;
    const struct MapHeader *header;
};

struct RegionBlockTrainer
{
    u16 trainerId;
    u16 unused;
    const struct Trainer *trainer;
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
        .trainersCount = TRAINERS_COUNT,
        .engineVersion = REGION_BLOCK_VERSION,
    },
};

// The struct layouts tools/export/regionEvents.py writes. An engine update that moves a field stops the
// build here instead of shipping a writer that puts bytes in the wrong place.
#define CHECK_OFFSET(type, field, offset) _Static_assert(offsetof(type, field) == (offset), #type "." #field " moved: update regionEvents.py")
#define CHECK_VALUE(expr, value) _Static_assert((expr) == (value), #expr " changed: update regionEvents.py")
CHECK_VALUE(sizeof(struct RegionBlockHeader), REGION_BLOCK_HEADER);
CHECK_VALUE(sizeof(struct RegionDataBlock), REGION_BLOCK_SIZE);
CHECK_VALUE(sizeof(struct RegionBlockMap), 8);
CHECK_VALUE(sizeof(struct RegionBlockTrainer), 8);
CHECK_VALUE(sizeof(struct MapHeader), 28);
CHECK_OFFSET(struct MapHeader, events, 4);
CHECK_OFFSET(struct MapHeader, connections, 12);
CHECK_OFFSET(struct MapHeader, music, 16);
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
CHECK_VALUE(SCR_OP_END, 0x02);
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

// Filled from the block on every lookup, so nothing depends on EWRAM being cleared at boot or after a
// soft reset; entry i always fills slot i, so a pointer handed out stays valid.
static EWRAM_DATA struct MapLayout sBlockLayouts[REGION_BLOCK_MAX_LAYOUTS] = {0};

static inline u16 Read16(const u8 *p)
{
    return p[0] | (p[1] << 8);
}

static inline u32 Read32(const u8 *p)
{
    return p[0] | (p[1] << 8) | (p[2] << 16) | (p[3] << 24);
}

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

const struct MapLayout *RegionBlock_GetMapLayout(u16 mapLayoutId)
{
    const struct RegionBlockHeader *header = GetBlock();
    const u8 *block = (const u8 *)header;
    u32 i, count;

    if (header == NULL)
        return NULL;
    count = header->layoutCount;
    if (count > REGION_BLOCK_MAX_LAYOUTS)
        count = REGION_BLOCK_MAX_LAYOUTS;
    for (i = 0; i < count; i++)
    {
        const u8 *e = block + REGION_BLOCK_HEADER + i * REGION_BLOCK_ENTRY;
        u16 primary = Read16(e + 8), secondary = Read16(e + 10);
        struct MapLayout *layout = &sBlockLayouts[i];

        if (Read16(e) != mapLayoutId)
            continue;
        if (primary >= ARRAY_COUNT(sRegionBlockTilesets) || secondary >= ARRAY_COUNT(sRegionBlockTilesets))
            return NULL;
        layout->width = Read16(e + 2);
        layout->height = Read16(e + 4);
        layout->borderWidth = e[6];
        layout->borderHeight = e[7];
        layout->primaryTileset = sRegionBlockTilesets[primary];
        layout->secondaryTileset = sRegionBlockTilesets[secondary];
        layout->map = (const u16 *)(block + Read32(e + 12));
        layout->border = (const u16 *)(block + Read32(e + 16));
        layout->isFrlg = e[20];
        return layout;
    }
    return NULL;
}

const struct MapHeader *RegionBlock_GetMapHeader(u16 mapGroup, u16 mapNum)
{
    const struct RegionBlockHeader *block = GetBlock();
    const struct RegionBlockMap *maps;
    u32 i;

    if (block == NULL)
        return NULL;
    maps = (const struct RegionBlockMap *)((const u8 *)block + block->mapsOffset);
    for (i = 0; i < block->mapCount; i++)
    {
        if (maps[i].mapGroup == mapGroup && maps[i].mapNum == mapNum)
            return maps[i].header;
    }
    return NULL;
}

const struct Trainer *RegionBlock_GetTrainer(u16 trainerId)
{
    const struct RegionBlockHeader *block = GetBlock();
    const struct RegionBlockTrainer *trainers;
    u32 low, high;

    if (block == NULL)
        return NULL;
    // Sorted by trainerId: battles look trainers up often, and a region can hold hundreds.
    trainers = (const struct RegionBlockTrainer *)((const u8 *)block + block->trainersOffset);
    low = 0;
    high = block->trainerCount;
    while (low < high)
    {
        u32 mid = (low + high) / 2;

        if (trainers[mid].trainerId == trainerId)
            return trainers[mid].trainer;
        if (trainers[mid].trainerId < trainerId)
            low = mid + 1;
        else
            high = mid;
    }
    return NULL;
}
