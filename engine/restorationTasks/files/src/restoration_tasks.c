// Depaving, the task that restores the urban biome (T7): the helper smashes the cracked pavement of an abandoned parking
// lot and the player plants the soil underneath. The tileset holds a 2x2 patch three times in the same order: cracked,
// bare soil, planted. The patches of a map are numbered as they are met from the top left, so a lot needs no script that
// names them. A region has one lot; a map is one when it is drawn in the parking lot's tileset.
#include "global.h"
#include "event_data.h"
#include "event_object_movement.h"
#include "field_camera.h"
#include "fieldmap.h"
#include "pokemon.h"
#include "restoration_tasks.h"
#include "string_util.h"
#include "tilesets.h"
#include "constants/flags.h"
#include "constants/restoration_tasks.h"
#include "constants/vars.h"
#include "data/restoration_helpers.h"

#define PATCH_FIRST NUM_METATILES_IN_PRIMARY // cracked: north-west, north-east, south-west, south-east; then soil, then planted
#define PATCH_TILES 4
enum { PATCH_CRACKED, PATCH_SOIL, PATCH_PLANTED, PATCH_STATES };
#define MAX_PATCHES 16 // a bit each in two variables

extern const struct Tileset gTileset_ParkingLot;
extern const u8 Depaving_EventScript_Pavement[];
extern const u8 Depaving_EventScript_Soil[];

static bool32 IsParkingLot(void)
{
    return gMapHeader.mapLayout->secondaryTileset == &gTileset_ParkingLot;
}

// The first Pokemon of the party that can do a role's work: able to battle, and caught in the biome
static struct Pokemon *FindHelper(u32 biome, const u16 *role, u32 count)
{
    u32 i, k;

    for (i = 0; i < PARTY_SIZE; i++)
    {
        struct Pokemon *mon = &gParties[B_TRAINER_PLAYER][i];
        u32 species = GetMonData(mon, MON_DATA_SPECIES_OR_EGG);

        if (species == SPECIES_NONE || species == SPECIES_EGG || GetMonData(mon, MON_DATA_HP) == 0
         || GetMonData(mon, MON_DATA_BIOME_CAUGHT) != biome)
            continue;
        for (k = 0; k < count; k++)
        {
            if (role[k] == species)
                return mon;
        }
    }
    return NULL;
}

static struct Pokemon *FindPavementBreaker(void)
{
    return FindHelper(BIOME_T7, sPavementBreakers, ARRAY_COUNT(sPavementBreakers));
}

struct Pokemon *RestorationTask_GetFollower(void)
{
    if (gMapHeader.mapLayout == NULL || !IsParkingLot() || !VarGet(VAR_DEPAVING_STARTED) || FlagGet(FLAG_RESTORED_T7))
        return NULL;
    return FindPavementBreaker();
}

// The patch a metatile belongs to: its number, or -1
static s32 PatchAt(s32 x, s32 y)
{
    s32 cx, cy, patch = 0;
    u32 tile = MapGridGetMetatileIdAt(x, y) - PATCH_FIRST;

    if (!IsParkingLot() || tile >= PATCH_TILES * PATCH_STATES)
        return -1;
    x -= tile % 2;
    y -= tile % PATCH_TILES / 2;
    for (cy = MAP_OFFSET; cy <= y; cy++)
    {
        for (cx = MAP_OFFSET; cx < gMapHeader.mapLayout->width + MAP_OFFSET; cx++)
        {
            if (cy == y && cx == x)
                return patch < MAX_PATCHES ? patch : -1;
            tile = MapGridGetMetatileIdAt(cx, cy) - PATCH_FIRST;
            if (tile < PATCH_TILES * PATCH_STATES && tile % PATCH_TILES == 0)
                patch++;
        }
    }
    return -1;
}

static u32 PatchState(u32 patch)
{
    if ((VarGet(VAR_DEPAVING_PLANTED) >> patch) & 1)
        return PATCH_PLANTED;
    return (VarGet(VAR_DEPAVING_SMASHED) >> patch) & 1 ? PATCH_SOIL : PATCH_CRACKED;
}

// Every patch as it stands: solid until it is planted. Counts the ones that are not
static u32 DrawPatches(void)
{
    s32 x, y;
    u32 i, patch = 0, left = 0;

    for (y = MAP_OFFSET; y < gMapHeader.mapLayout->height + MAP_OFFSET; y++)
    {
        for (x = MAP_OFFSET; x < gMapHeader.mapLayout->width + MAP_OFFSET; x++)
        {
            u32 tile = MapGridGetMetatileIdAt(x, y) - PATCH_FIRST;

            if (tile < PATCH_TILES * PATCH_STATES && tile % PATCH_TILES == 0 && patch < MAX_PATCHES)
            {
                u32 state = PatchState(patch++);

                left += state != PATCH_PLANTED;
                for (i = 0; i < PATCH_TILES; i++)
                    MapGridSetMetatileIdAt(x + i % 2, y + i / 2, (PATCH_FIRST + state * PATCH_TILES + i) | (state == PATCH_PLANTED ? 0 : MAPGRID_IMPASSABLE));
            }
        }
    }
    return left;
}

const u8 *Depaving_GetScriptAt(s32 x, s32 y)
{
    s32 patch = PatchAt(x, y);

    if (patch < 0 || PatchState(patch) == PATCH_PLANTED)
        return NULL;
    gSpecialVar_0x8008 = patch;
    return PatchState(patch) == PATCH_SOIL ? Depaving_EventScript_Soil : Depaving_EventScript_Pavement;
}

// The scripts' own (data/scripts/restoration_tasks.inc)

void Depaving_DrawPatches(void)
{
    DrawPatches();
}

// VAR_RESULT: whether a Pokemon in the party can help; its nickname in STR_VAR_1
void Depaving_FindHelper(void)
{
    struct Pokemon *mon = FindPavementBreaker();

    gSpecialVar_Result = mon != NULL;
    if (mon != NULL)
    {
        GetMonData(mon, MON_DATA_NICKNAME, gStringVar1);
        StringGet_Nickname(gStringVar1);
    }
}

void Depaving_Start(void)
{
    VarSet(VAR_DEPAVING_STARTED, 1);
    UpdateFollowingPokemon();
}

void Depaving_SmashPatch(void)
{
    VarSet(VAR_DEPAVING_SMASHED, VarGet(VAR_DEPAVING_SMASHED) | (1 << gSpecialVar_0x8008));
    DrawPatches();
    DrawWholeMapView();
}

// VAR_RESULT: patches left to plant
void Depaving_PlantPatch(void)
{
    VarSet(VAR_DEPAVING_PLANTED, VarGet(VAR_DEPAVING_PLANTED) | (1 << gSpecialVar_0x8008));
    gSpecialVar_Result = DrawPatches();
    DrawWholeMapView();
}
