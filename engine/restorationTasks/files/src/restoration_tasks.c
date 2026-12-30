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
#include "pokemon_storage_system.h"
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

static bool32 IsAble(struct Pokemon *mon)
{
    u32 species = GetMonData(mon, MON_DATA_SPECIES_OR_EGG);

    return species != SPECIES_NONE && species != SPECIES_EGG && GetMonData(mon, MON_DATA_HP) != 0;
}

// Whether a Pokemon can take on a role: HELPER_FITS, or why it can't
static u32 CheckHelper(struct Pokemon *mon, u32 biome, const u16 *role, u32 count)
{
    u32 k, species = GetMonData(mon, MON_DATA_SPECIES_OR_EGG);

    if (!IsAble(mon))
        return HELPER_NOT_ABLE;
    for (k = 0; k < count && role[k] != species; k++)
        ;
    if (k == count)
        return HELPER_WRONG_KIND;
    return GetMonData(mon, MON_DATA_BIOME_CAUGHT) == biome ? HELPER_FITS : HELPER_NOT_LOCAL;
}

static u32 CheckPavementBreaker(struct Pokemon *mon)
{
    return CheckHelper(mon, BIOME_T7, sPavementBreakers, ARRAY_COUNT(sPavementBreakers));
}

static struct Pokemon *FindPickedHelper(void)
{
    u32 i;

    for (i = 0; i < PARTY_SIZE; i++)
    {
        struct Pokemon *mon = &gParties[B_TRAINER_PLAYER][i];

        if (IsAble(mon) && GetMonData(mon, MON_DATA_TASK_HELPER))
            return mon;
    }
    return NULL;
}

// One helper at a time, also counting the ones put away in a box
static void SetPickedHelper(struct Pokemon *picked)
{
    u32 i, box, no = FALSE, yes = TRUE;

    for (i = 0; i < PARTY_SIZE; i++)
        SetMonData(&gParties[B_TRAINER_PLAYER][i], MON_DATA_TASK_HELPER, &no);
    for (box = 0; box < TOTAL_BOXES_COUNT; box++)
    {
        for (i = 0; i < IN_BOX_COUNT; i++)
        {
            if (GetBoxMonDataAt(box, i, MON_DATA_TASK_HELPER))
                SetBoxMonDataAt(box, i, MON_DATA_TASK_HELPER, &no);
        }
    }
    if (picked != NULL)
        SetMonData(picked, MON_DATA_TASK_HELPER, &yes);
}

struct Pokemon *RestorationTask_GetHelper(void)
{
    if (gMapHeader.mapLayout == NULL || !IsParkingLot() || !VarGet(VAR_DEPAVING_STARTED) || FlagGet(FLAG_RESTORED_T7))
        return NULL;
    return FindPickedHelper();
}

struct Pokemon *RestorationTask_GetFollower(void)
{
    struct Pokemon *mon = GetFirstLiveMon(); // the helper, where there is one

    if (mon == NULL || mon == RestorationTask_GetHelper() || GetMonData(mon, MON_DATA_MAY_FOLLOW))
        return mon;
    return NULL;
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

static void BufferNickname(struct Pokemon *mon)
{
    GetMonData(mon, MON_DATA_NICKNAME, gStringVar1);
    StringGet_Nickname(gStringVar1);
}

// VAR_RESULT: whether anyone in the party could be picked
void Depaving_CanAnyoneHelp(void)
{
    u32 i;

    gSpecialVar_Result = FALSE;
    for (i = 0; i < PARTY_SIZE; i++)
    {
        if (CheckPavementBreaker(&gParties[B_TRAINER_PLAYER][i]) == HELPER_FITS)
            gSpecialVar_Result = TRUE;
    }
}

// After ChoosePartyMon. VAR_RESULT: a HELPER_ value; one that fits is the helper, and the task is under way
void Depaving_PickHelper(void)
{
    struct Pokemon *mon;

    if (gSpecialVar_0x8004 >= PARTY_SIZE)
    {
        gSpecialVar_Result = HELPER_NOT_PICKED;
        return;
    }
    mon = &gParties[B_TRAINER_PLAYER][gSpecialVar_0x8004];
    BufferNickname(mon);
    gSpecialVar_Result = CheckPavementBreaker(mon);
    if (gSpecialVar_Result == HELPER_FITS)
    {
        SetPickedHelper(mon);
        VarSet(VAR_DEPAVING_STARTED, 1);
        UpdateFollowingPokemon();
    }
}

// VAR_RESULT: whether the helper is here; its nickname in STR_VAR_1
void Depaving_FindHelper(void)
{
    struct Pokemon *mon = RestorationTask_GetHelper();

    gSpecialVar_Result = mon != NULL;
    if (mon != NULL)
        BufferNickname(mon);
}

// The end of a task, before its flag is set: its helper may follow from now on. VAR_RESULT and STR_VAR_1 as above
void Depaving_RewardHelper(void)
{
    struct Pokemon *mon = RestorationTask_GetHelper();
    u32 yes = TRUE;

    Depaving_FindHelper();
    if (mon != NULL)
        SetMonData(mon, MON_DATA_MAY_FOLLOW, &yes);
    SetPickedHelper(NULL);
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
