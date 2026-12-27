// The Pokémon the player surfs on, drawn as itself instead of Emerald's one ride for all.
// The art and src/data/surf_mons.h are written by engine/surfMons/buildSurfSheets.py; a species without a
// row, or a screen without a free palette, keeps Emerald's ride.
#include "global.h"
#include "event_data.h"
#include "event_object_movement.h"
#include "field_effect_helpers.h"
#include "field_player_avatar.h"
#include "field_weather.h"
#include "palette.h"
#include "party_menu.h"
#include "pokemon.h"
#include "sprite.h"
#include "surf_mons.h"
#include "constants/event_objects.h"
#include "constants/moves.h"
#include "constants/species.h"
#include "constants/vars.h"

#define OBJ_EVENT_PAL_TAG_SURF_MON 0x1140
#define VAR_SURF_MON VAR_UNUSED_0x40F7 // the low half of the ride's personality

enum SurfMonAnims
{
    SURF_ANIMS_MIRRORED,        // two frames a direction, east is west mirrored
    SURF_ANIMS_OWN_EAST,        // two frames a direction, east drawn on its own
    SURF_ANIMS_SMOOTH_OWN_EAST, // four frames a direction, east drawn on its own
};

struct SurfMon
{
    u16 species;
    u8 anims;
    const u16 *palette;
    const u16 *shinyPalette;
    const struct SpriteTemplate *ride;      // drawn behind the player
    const struct SpriteTemplate *overlay;   // the part in front of the player, or NULL
};

#define TWO_FRAMES(name, a, flip) \
static const union AnimCmd name[] = { ANIMCMD_FRAME(a, 48, .hFlip = flip), ANIMCMD_FRAME(a + 1, 48, .hFlip = flip), ANIMCMD_JUMP(0) }
#define FOUR_FRAMES(name, a) \
static const union AnimCmd name[] = { ANIMCMD_FRAME(a, 24), ANIMCMD_FRAME(a + 1, 24), ANIMCMD_FRAME(a + 2, 24), ANIMCMD_FRAME(a + 3, 24), ANIMCMD_JUMP(0) }

TWO_FRAMES(sAnim_South, 0, FALSE);
TWO_FRAMES(sAnim_North, 2, FALSE);
TWO_FRAMES(sAnim_West, 4, FALSE);
TWO_FRAMES(sAnim_EastMirrored, 4, TRUE);
TWO_FRAMES(sAnim_EastOwn, 6, FALSE);
FOUR_FRAMES(sAnim_SmoothSouth, 0);
FOUR_FRAMES(sAnim_SmoothNorth, 4);
FOUR_FRAMES(sAnim_SmoothWest, 8);
FOUR_FRAMES(sAnim_SmoothEast, 12);

// In the order of Emerald's sAnimTable_SurfBlob, which UpdateSurfBlobFieldEffect picks from
static const union AnimCmd *const sSurfMonAnims[][4] =
{
    [SURF_ANIMS_MIRRORED]        = {sAnim_South, sAnim_North, sAnim_West, sAnim_EastMirrored},
    [SURF_ANIMS_OWN_EAST]        = {sAnim_South, sAnim_North, sAnim_West, sAnim_EastOwn},
    [SURF_ANIMS_SMOOTH_OWN_EAST] = {sAnim_SmoothSouth, sAnim_SmoothNorth, sAnim_SmoothWest, sAnim_SmoothEast},
};

#define SURF_TEMPLATE(name, size, animSet, cb)              \
static const struct SpriteTemplate name = {                 \
    .tileTag = TAG_NONE,                                    \
    .paletteTag = TAG_NONE,                                 \
    .oam = &gObjectEventBaseOam_##size##x##size,            \
    .anims = sSurfMonAnims[animSet],                        \
    .images = name##Pics,                                   \
    .callback = cb,                                         \
}

#include "data/surf_mons.h"

static EWRAM_DATA struct Sprite *sRide = NULL;
static EWRAM_DATA struct Sprite *sOverlay = NULL;

// Remembered by personality and in the save, so the ride stays the same when the party is reordered or the game is
// saved and loaded on the water
void SetSurfMon(u32 partyId)
{
    if (partyId < PARTY_SIZE)
        VarSet(VAR_SURF_MON, GetMonData(&gParties[B_TRAINER_PLAYER][partyId], MON_DATA_PERSONALITY) & 0xFFFF);
}

static struct Pokemon *GetSurfMon(void)
{
    u32 i;
    struct Pokemon *first = NULL;
    u32 personality = VarGet(VAR_SURF_MON);

    for (i = 0; i < PARTY_SIZE; i++)
    {
        struct Pokemon *mon = &gParties[B_TRAINER_PLAYER][i];
        enum Species species = GetMonData(mon, MON_DATA_SPECIES_OR_EGG);
        if (species == SPECIES_NONE || species == SPECIES_EGG)
            continue;
        if (personality != 0 && (GetMonData(mon, MON_DATA_PERSONALITY) & 0xFFFF) == personality)
            return mon;
        if (first == NULL && MonKnowsMove(mon, MOVE_SURF))
            first = mon;
    }
    return first;   // the ride has left the party
}

static const struct SurfMon *FindSurfMon(u32 species)
{
    u32 i;
    for (i = 0; i < ARRAY_COUNT(sSurfMons); i++)
    {
        if (sSurfMons[i].species == species)
            return &sSurfMons[i];
    }
    return NULL;
}

static u32 LoadSurfMonPalette(const u16 *palette)
{
    u32 paletteNum = IndexOfSpritePaletteTag(OBJ_EVENT_PAL_TAG_SURF_MON);
    if (paletteNum < 16)
        LoadPalette(palette, OBJ_PLTT_ID(paletteNum), PLTT_SIZE_4BPP);
    else
        paletteNum = LoadSpritePaletteWithTag(palette, OBJ_EVENT_PAL_TAG_SURF_MON);
    if (paletteNum < 16)
        UpdateSpritePaletteWithWeather(paletteNum, FALSE);
    return paletteNum;
}

// MAX_SPRITES when the player's Pokémon has no art of its own: the caller then draws Emerald's ride
u32 CreateSurfMonSprite(s16 x, s16 y, u32 objectEventId)
{
    u32 species, paletteNum, spriteId;
    const struct SurfMon *surfMon;
    struct Pokemon *mon;

    if (objectEventId != gPlayerAvatar.objectEventId)   // a partner following on the water
        return MAX_SPRITES;
    sRide = sOverlay = NULL;
    mon = GetSurfMon();
    if (mon == NULL)
        return MAX_SPRITES;
    species = GetMonData(mon, MON_DATA_SPECIES);
    surfMon = FindSurfMon(species);
    if (surfMon == NULL)
        surfMon = FindSurfMon(GET_BASE_SPECIES_ID(species));
    if (surfMon == NULL)
        return MAX_SPRITES;
    paletteNum = LoadSurfMonPalette(IsMonShiny(mon) ? surfMon->shinyPalette : surfMon->palette);
    if (paletteNum >= 16)
        return MAX_SPRITES;

    spriteId = CreateSpriteAtEnd(surfMon->ride, x, y, 150);
    if (spriteId == MAX_SPRITES)
        return MAX_SPRITES;
    sRide = &gSprites[spriteId];
    sRide->oam.paletteNum = paletteNum;

    if (surfMon->overlay != NULL)
    {
        u32 overlayId = CreateSpriteAtEnd(surfMon->overlay, x, y, 149);
        if (overlayId != MAX_SPRITES)
        {
            sOverlay = &gSprites[overlayId];
            sOverlay->oam.paletteNum = paletteNum;
            sOverlay->coordOffsetEnabled = TRUE;
        }
    }
    return spriteId;
}

// Called at the end of the ride's own callback, so both halves move in the same frame
void SyncSurfMonOverlay(struct Sprite *ride, struct Sprite *playerSprite)
{
    struct Sprite *overlay = sOverlay;

    if (overlay == NULL || ride != sRide)
        return;
    StartSpriteAnimIfDifferent(overlay, ride->animNum);
    overlay->x = ride->x;
    overlay->y = ride->y;
    overlay->x2 = ride->x2;
    overlay->y2 = ride->y2;
    overlay->invisible = ride->invisible;
    overlay->oam.priority = playerSprite->oam.priority;
    overlay->subpriority = playerSprite->subpriority != 0 ? playerSprite->subpriority - 1 : 0;
}

// The player is ashore again; the caller destroys the ride's sprite
void FreeSurfMonGraphics(void)
{
    if (sOverlay != NULL)
        DestroySprite(sOverlay);
    sRide = sOverlay = NULL;
    FreeSpritePaletteByTag(OBJ_EVENT_PAL_TAG_SURF_MON);
}
