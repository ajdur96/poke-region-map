#ifndef GUARD_REGION_BLOCK_H
#define GUARD_REGION_BLOCK_H

// Region data block (poke-region-map engine/regionBlock): a region served from a data block that is written
// into the built ROM afterwards (tools/export/regionBlock.py), so the engine is built once.

struct MapHeader;
struct MapLayout;
struct Trainer;
struct WildPokemonHeader;

// Each returns the block's version, or NULL when the block doesn't hold one.
const struct MapLayout *RegionBlock_GetMapLayout(u16 mapLayoutId);
const struct MapHeader *RegionBlock_GetMapHeader(u16 mapGroup, u16 mapNum);
const struct Trainer *RegionBlock_GetTrainer(u16 trainerId);

// The block's wild tables, or the compiled ones. Never NULL.
const struct WildPokemonHeader *RegionBlock_GetWildMonHeaders(void);

#endif // GUARD_REGION_BLOCK_H
