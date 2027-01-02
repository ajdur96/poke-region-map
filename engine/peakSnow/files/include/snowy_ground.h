#ifndef GUARD_SNOWY_GROUND_H
#define GUARD_SNOWY_GROUND_H

// Snow on routes and towns (poke-region-map). A map is snowy by its primary tileset: General itself, with colours that
// this file changes as they are loaded. Level 3 is deep snow; 1 and 2 are the thinner snow of the maps on the way to it.
u32 SnowLevel(const struct MapLayout *layout);
const struct Tileset *TilesetWithoutSnow(const struct Tileset *tileset);
void SnowOnTilesetPalettes(const struct MapLayout *layout, u32 firstSlot, u32 slots, bool32 skipFaded);
void SnowOnGrassEffect(u32 paletteSlot);
void ReloadGrassEffect(void);

#endif // GUARD_SNOWY_GROUND_H
