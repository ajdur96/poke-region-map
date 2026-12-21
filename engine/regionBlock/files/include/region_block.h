#ifndef GUARD_REGION_BLOCK_H
#define GUARD_REGION_BLOCK_H

// X7 delivery spike (poke-region-map engine/regionBlock): map layouts served from a data block that is
// written into the built ROM afterwards (tools/export/regionBlock.py), so the engine is built once.

// Returns the block's layout for this layout ID, or NULL when the block doesn't hold one.
const struct MapLayout *RegionBlock_GetMapLayout(u16 mapLayoutId);

#endif // GUARD_REGION_BLOCK_H
