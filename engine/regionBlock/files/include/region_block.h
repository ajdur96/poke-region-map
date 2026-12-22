#ifndef GUARD_REGION_BLOCK_H
#define GUARD_REGION_BLOCK_H

// Region data block (poke-region-map engine/regionBlock): a region served from a data block that is written
// into the built ROM afterwards (tools/export/regionBlock.py), so the engine is built once.

#include "heal_location.h"

struct MapHeader;
struct MapLayout;
struct RegionMapInfo;
struct RegionMapLocation;
struct Trainer;
struct WildPokemonHeader;

// Each returns the block's version, or NULL when the block doesn't hold one.
const struct MapLayout *RegionBlock_GetMapLayout(u16 mapLayoutId);
const struct MapHeader *RegionBlock_GetMapHeader(u16 mapGroup, u16 mapNum);
const struct Trainer *RegionBlock_GetTrainer(u16 trainerId);

// The block's wild tables, or the compiled ones. Never NULL.
const struct WildPokemonHeader *RegionBlock_GetWildMonHeaders(void);

// The Town Map: map section names and positions, and the pictures. The block's, or the compiled ones. Never NULL.
const struct RegionMapLocation *RegionBlock_GetRegionMapEntries(void);
const struct RegionMapInfo *RegionBlock_GetRegionMapInfos(void);
// Its grid of map sections, 28 to a row, or NULL when the block has no Town Map.
const mapsec_u8_t *RegionBlock_GetRegionMapLayout(void);

// Where the player heals, and where Fly lands in a town.
struct RegionBlockHealLocation
{
    struct HealLocation location;
    u16 healCenter[4];  // where a blackout ends with a healer: map group, map number, x, y
    u8 healerLocalId;   // LOCALID_NONE: a blackout ends at location, without the healer's cutscene
};
const struct RegionBlockHealLocation *RegionBlock_GetHealLocation(u32 healLocationId);

#endif // GUARD_REGION_BLOCK_H
