// X7 delivery spike: map layouts from a data block in ROM (poke-region-map engine/regionBlock).
//
// gRegionDataBlock is reserved space in ROM. The build leaves it empty (layout count 0); after the build,
// tools/export/regionBlock.py finds it by its magic and writes maps into it, with no recompiling.
// GetMapLayout (overworld.c) asks this file first, so any layout ID the block holds replaces the
// compiled layout of the same ID, for the current map and for connected maps (fieldmap.c).
//
// Block format, little-endian (keep in step with tools/export/regionBlock.py):
//   0x00  char magic[8]   "PRMBLK01"
//   0x08  u32  capacity   size of the whole block in bytes
//   0x0C  u16  version    REGION_BLOCK_VERSION once written; 0 = empty
//   0x0E  u16  count      number of layout entries
//   0x10  entries, 24 bytes each:
//         u16 layoutId, u16 width, u16 height, u8 borderWidth, u8 borderHeight,
//         u16 primaryTileset, u16 secondaryTileset   (indexes into sRegionBlockTilesets)
//         u32 blockOffset, u32 borderOffset          (from the start of the block, 4-aligned)
//         u8 isFrlg, u8 pad[3]
#include "global.h"
#include "fieldmap.h"
#include "region_block.h"

#define REGION_BLOCK_SIZE    0x10000
#define REGION_BLOCK_VERSION 1
#define REGION_BLOCK_HEADER  0x10
#define REGION_BLOCK_ENTRY   24
#define REGION_BLOCK_MAX_LAYOUTS 16

// Every tileset header in src/data/tilesets/headers.h, in file order (generated when the patch is applied).
#include "data/region_block_tilesets.h"

const u8 gRegionDataBlock[REGION_BLOCK_SIZE] __attribute__((aligned(4))) =
{
    'P', 'R', 'M', 'B', 'L', 'K', '0', '1',
    REGION_BLOCK_SIZE & 0xFF, (REGION_BLOCK_SIZE >> 8) & 0xFF, (REGION_BLOCK_SIZE >> 16) & 0xFF, (REGION_BLOCK_SIZE >> 24) & 0xFF,
};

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

static const u8 *BlockBase(void)
{
    const u8 *block = gRegionDataBlock;
    // The compiler can see the empty initializer above; hide it, or it folds every read to zero
    // and drops the hook. The bytes in ROM are rewritten after the build.
    asm("" : "+r"(block));
    return block;
}

const struct MapLayout *RegionBlock_GetMapLayout(u16 mapLayoutId)
{
    const u8 *block = BlockBase();
    u32 i, count;

    if (Read16(block + 0x0C) != REGION_BLOCK_VERSION)
        return NULL;
    count = Read16(block + 0x0E);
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
