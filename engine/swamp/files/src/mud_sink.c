// Mud the player sinks into (the swamp's tiles with MB_NO_RUNNING), after the look of Sinnoh's Great Marsh: a rim of mud drawn over the legs, moved along by the engine's own hot spring effect
// (event_object_movement.c, field_effect_helpers.c). The rim is this project's drawing, in the mud's own colours, taken from the swamp tileset's palette.
#include "global.h"
#include "event_object_movement.h"
#include "field_effect.h"
#include "field_effect_helpers.h"
#include "field_weather.h"
#include "mud_sink.h"
#include "sprite.h"

#define PAL_TAG_MUD     0x10F7
#define MUD_PALETTE     8           // of the swamp tileset: the third of its own

extern const struct OamData gObjectEventBaseOam_16x16;
extern const u16 gTilesetPalettes_Swamp[][16];

// sixteen by sixteen; a digit is a colour: 6 the mud, 7 its shade, 5 light
static const u32 sMudRim[] =
{
    0x00000000, 0x00000000, 0x00000000, 0x00000000, 0x00000000, 0x00000000, 0x00000000, 0x00000000,
    0x00000000, 0x00000000, 0x00000000, 0x00000000, 0x00000000, 0x00000000, 0x00000000, 0x00000000,
    0x00000000, 0x00007700, 0x77776670, 0x66666657, 0x66665567, 0x55556667, 0x66666670, 0x66677700,
    0x00000000, 0x00770000, 0x07667777, 0x75666666, 0x76556666, 0x76665555, 0x07666666, 0x00777666,
};

static const struct SpriteFrameImage sPicTable_MudRim[] =
{
    obj_frame_tiles(sMudRim),
};

static const union AnimCmd sAnim_MudRim[] =
{
    ANIMCMD_FRAME(0, 4),
    ANIMCMD_END,
};

static const union AnimCmd *const sAnimTable_MudRim[] =
{
    sAnim_MudRim,
};

static const struct SpriteTemplate sSpriteTemplate_MudRim =
{
    .tileTag = TAG_NONE,
    .paletteTag = PAL_TAG_MUD,
    .oam = &gObjectEventBaseOam_16x16,
    .anims = sAnimTable_MudRim,
    .images = sPicTable_MudRim,
    .callback = UpdateHotSpringsWaterFieldEffect,
};

const struct SpriteTemplate *LoadMudRim(void)
{
    struct SpritePalette palette = {gTilesetPalettes_Swamp[MUD_PALETTE], PAL_TAG_MUD};

    FieldEffect_LoadFadedPalette(&palette, COLOR_MAP_CONTRAST);
    return &sSpriteTemplate_MudRim;
}
