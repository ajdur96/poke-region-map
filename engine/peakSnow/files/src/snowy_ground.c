#include "global.h"
#include "event_object_movement.h"
#include "field_weather.h"
#include "palette.h"
#include "snowy_ground.h"
#include "sprite.h"
#include "tilesets.h"
#include "constants/field_effects.h"

#if !IS_FRLG
#include "data/snow_colours.h" // sSnowPalettes, sGreens and sSnow: made when a ROM is built (engine/enginePatches.py)

u32 SnowLevel(const struct MapLayout *layout)
{
    if (layout->primaryTileset == &gTileset_GeneralSnow1)
        return 1;
    if (layout->primaryTileset == &gTileset_GeneralSnow2)
        return 2;
    if (layout->primaryTileset == &gTileset_GeneralSnow3)
        return 3;
    return 0;
}

const struct Tileset *TilesetWithoutSnow(const struct Tileset *tileset)
{
    if (tileset == &gTileset_GeneralSnow1 || tileset == &gTileset_GeneralSnow2 || tileset == &gTileset_GeneralSnow3)
        return &gTileset_General;
    return tileset;
}

static void SnowOnColours(u32 level, u16 *colours, u32 count)
{
    for (u32 i = 0; i < count; i++)
    {
        for (u32 k = 0; k < ARRAY_COUNT(sGreens); k++)
        {
            if (colours[i] == sGreens[k])
            {
                colours[i] = sSnow[level - 1][k];
                break;
            }
        }
    }
}

// Trees and grass, and rock, get the artists' own palettes; in all others the greens of the ground turn to snow
void SnowOnTilesetPalettes(const struct MapLayout *layout, u32 firstSlot, u32 slots, bool32 skipFaded)
{
    u32 level = SnowLevel(layout);

    if (level == 0)
        return;
    for (u32 slot = firstSlot; slot < firstSlot + slots; slot++)
    {
        u16 *colours = &gPlttBufferUnfaded[BG_PLTT_ID(slot)];

        if (slot >= SNOW_FIRST_SLOT && slot < SNOW_FIRST_SLOT + ARRAY_COUNT(sSnowPalettes[0]))
            CpuCopy16(sSnowPalettes[level - 1][slot - SNOW_FIRST_SLOT], colours, PLTT_SIZE_4BPP);
        else
            SnowOnColours(level, colours, 16);
    }
    if (!skipFaded)
        CpuCopy16(&gPlttBufferUnfaded[BG_PLTT_ID(firstSlot)], &gPlttBufferFaded[BG_PLTT_ID(firstSlot)], slots*PLTT_SIZE_4BPP);
}

// The grass that parts round whoever walks through it. From its own colours every time: one of the thin snow's is another green
void SnowOnGrassEffect(u32 paletteSlot)
{
    u32 level = SnowLevel(gMapHeader.mapLayout);

    if (paletteSlot >= 16 || gMapHeader.mapLayout->primaryTileset == &gTileset_GeneralSnow)
        return;
    CpuCopy16(gSpritePalette_GeneralFieldEffect1.data, &gPlttBufferUnfaded[OBJ_PLTT_ID(paletteSlot)], PLTT_SIZE_4BPP);
    if (level != 0)
        SnowOnColours(level, &gPlttBufferUnfaded[OBJ_PLTT_ID(paletteSlot)], 16);
}

// On the way into a map with other snow, for grass that is on the screen already
void ReloadGrassEffect(void)
{
    u32 slot = IndexOfSpritePaletteTag(FLDEFF_PAL_TAG_GENERAL_1);

    if (slot >= 16)
        return;
    SnowOnGrassEffect(slot);
    UpdateSpritePaletteWithWeather(slot, FALSE);
}
#endif
