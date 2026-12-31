// The tasks that restore a biome, one spot at a time. A map has one task at most, and one is under way at a time.
//
// Hollow logs (T2), for temperate forests, the overgrown meadow (T4), for grasslands, the collapsed roost (S1), for caves, the muddy
// lake (F2), for lakes, the bitten reef (M1), for the coastal sea, the scrap (S2), for mines, the murk (SF2), for sewers, the silted channel (SM1), for sea caves, the littered bank (MT1), for shorelines, the river's floating trash (F1), the lost net (M2), for the open ocean, the lost traps (M3), for the deep sea floor, the buried seeds (T3), for shrublands, the drained marsh (TF1), for swamps and marshes, the bare mudflat (MFT1), for tidal marshes, and the bare clearing (T1), for tropical forests: at the end of the file.
//
// Depaving, for the urban biome (T7): the helper smashes the pavement of an abandoned parking lot and
// the player plants the soil underneath, one square of about 4x4 tiles at a time, until all of it is grass and flowers.
//
// A lot is a rectangle of a town whose layout holds the park it becomes. The map's load script sets VAR_LOT_CORNER and VAR_LOT_SIZE and
// calls Depaving_DrawLot, which paves the park over until the lot is done; the park itself is there from the next visit on. The
// map needs wild tables: its spot there (wild_zone.h) is what the lot restores and how a finished one is known, and a tileset
// that has the lot's metatiles (engine/enginePatches.py, addLots).
#include "global.h"
#include "battle.h"
#include "event_data.h"
#include "event_object_movement.h"
#include "field_camera.h"
#include "field_effect.h"
#include "field_effect_helpers.h"
#include "field_player_avatar.h"
#include "field_screen_effect.h"
#include "fieldmap.h"
#include "overworld.h"
#include "pokemon.h"
#include "pokemon_storage_system.h"
#include "random.h"
#include "restoration_tasks.h"
#include "script_movement.h"
#include "sound.h"
#include "script_pokemon_util.h"
#include "string_util.h"
#if __has_include("surf_mons.h")
#include "surf_mons.h" // engine/surfMons: not every region needs it
#endif
#include "wild_encounter.h"
#include "wild_zone.h"
#include "constants/event_object_movement.h"
#include "constants/event_objects.h"
#include "constants/field_effects.h"
#include "constants/flags.h"
#include "constants/items.h"
#include "constants/map_types.h"
#include "constants/metatile_labels.h"
#include "constants/restoration_tasks.h"
#include "constants/songs.h"
#include "constants/vars.h"
#include "data/restoration_helpers.h"

// The lot's metatiles (lotTiles.json), under the same numbers in every tileset that has them: pavement, with its edges towards grass, then soil
#define PAVEMENT_FIRST 0x3C0
#define EDGE_FIRST     (PAVEMENT_FIRST + 8)
#define CORNER_FIRST   (EDGE_FIRST + 8) // grass at the north-west, north-east, south-east, south-west only
#define SOIL_FIRST     (CORNER_FIRST + 4) // three by three
#define METATILE_FLOWERS 0x004 // General

#define SQUARE_SIZE 4 // more or less one: a side is shared out evenly
#define MAX_SIDE    4 // squares; the variables hold a bit for each of 16
#define GROUND (3 << MAPGRID_ELEVATION_SHIFT) // elevation 3, no collision
enum { SQUARE_PAVED, SQUARE_SOIL, SQUARE_PLANTED };

#define NORTH (1 << 0)
#define EAST  (1 << 1)
#define SOUTH (1 << 2)
#define WEST  (1 << 3)

struct Lot
{
    s16 left, top, width, height; // in the layout
};

// The sides with grass of each edge tile, in the tileset's order
static const u8 sEdges[] = {NORTH, EAST, SOUTH, WEST, NORTH | WEST, NORTH | EAST, SOUTH | EAST, SOUTH | WEST};

// Where the flowers come up in a planted square, a row at a time; every other square has them mirrored
static const u8 sFlowers[SQUARE_SIZE] = {0b1001, 0b0010, 0b0110, 0b1000};

// The pavement away from the curb, 8x4 tiles over and over, counted from PAVEMENT_FIRST: plain, cracked, the end of a line between
// two bays and the line, then a broken slab's four
static const u8 sPavement[SQUARE_SIZE][2 * SQUARE_SIZE] =
{
    {0, 2, 0, 2, 0, 2, 1, 2},
    {1, 3, 0, 3, 0, 3, 0, 3},
    {0, 0, 4, 5, 0, 0, 0, 1},
    {0, 1, 6, 7, 0, 0, 0, 0},
};

extern const u8 Depaving_EventScript_Pavement[];
extern const u8 Depaving_EventScript_Soil[];
extern const u8 HollowLogs_EventScript_Log[];
extern const u8 Meadow_EventScript_Growth[];
extern const u8 Roost_EventScript_Rocks[];
extern const u8 Lake_EventScript_Ride[];
extern const u8 Murk_EventScript_Murk[];
extern const u8 Ocean_EventScript_Net[];
extern const u8 SeaFloor_EventScript_AskHelper[];
extern const u8 Heath_EventScript_AskHelper[];
extern const u8 Heath_EventScript_BareGround[];
extern const u8 Grove_EventScript_AskHelper[];
extern const u8 Pools_EventScript_AskHelper[];
extern const u8 Nests_EventScript_AskHelper[];
extern const u8 Nests_EventScript_Found[];
extern const u8 Pools_EventScript_TideComesIn[];
extern const u8 Grove_EventScript_AllGrown[];

static EWRAM_DATA bool8 sPickingHelper = FALSE; // the party screen is open to pick one

static bool32 IsParkingLot(void)
{
    return VarGet(VAR_LOT_SIZE) != 0;
}

static bool32 IsJobLot(void)
{
    return VarGet(VAR_JOB_LOT) >= JOB_WAITING;
}

static bool32 HasLogs(void)
{
    return VarGet(VAR_LOG_COUNT) != 0;
}

static bool32 HasMeadow(void)
{
    return VarGet(VAR_MEADOW_SIZE) != 0;
}

static bool32 HasRoost(void)
{
    return VarGet(VAR_ROCK_COUNT) != 0;
}

static bool32 HasMuddyLake(void)
{
    return VarGet(VAR_STIRRER_COUNT) != 0;
}

static bool32 HasReef(void)
{
    return VarGet(VAR_RAIDER_COUNT) != 0 && VarGet(VAR_RAIDER_COUNT) < HOLD_HERE;
}

static bool32 HasScrap(void)
{
    return VarGet(VAR_HEAP_COUNT) != 0 && !IsParkingLot(); // the job lot has another use for it
}

static bool32 HasMurk(void)
{
    return VarGet(VAR_JUNK_COUNT) != 0 && !IsParkingLot(); // the same
}

static bool32 HasTide(void)
{
    return VarGet(VAR_TIDE_FROM) >= 1 << 8; // the Cycling Road has another use for it
}

static bool32 HasShore(void)
{
    return VarGet(VAR_SHORE) == SHORE_HERE;
}

static bool32 HasRiver(void)
{
    return VarGet(VAR_RIVER) == RIVER_HERE;
}

static bool32 HasOceanNet(void)
{
    return VarGet(VAR_OCEAN) == OCEAN_HERE;
}

static bool32 HasLostTraps(void)
{
    return VarGet(VAR_SEA_FLOOR) == SEA_FLOOR_HERE;
}

static bool32 HasHeath(void)
{
    return VarGet(VAR_HEATH) == HEATH_HERE;
}

static bool32 HasMarsh(void)
{
    return VarGet(VAR_MARSH) == MARSH_HERE;
}

static bool32 HasMudflat(void)
{
    return VarGet(VAR_FLAT) == FLAT_HERE;
}

static bool32 HasGrove(void)
{
    return VarGet(VAR_GROVE) == GROVE_HERE;
}

static bool32 HasPools(void)
{
    return VarGet(VAR_POOLS) == POOLS_HERE;
}

static bool32 HasDens(void)
{
    return VarGet(VAR_DENS) == DENS_HERE;
}

static bool32 HasNests(void)
{
    return VarGet(VAR_NESTS) == NESTS_HERE;
}

static bool32 HasHold(void)
{
    return VarGet(VAR_HOLD) == HOLD_HERE;
}

// The task of the current map is the one under way
static bool32 IsTaskStarted(void)
{
    if (IsJobLot())
        return VarGet(VAR_JOB_LOT) == JOB_STARTED;
    return VarGet(VAR_TASK_STARTED) == WildZone_GetSpot() + 1;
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

// For the task of the current map
static u32 CheckForTask(struct Pokemon *mon)
{
    if (HasLogs())
        return CheckHelper(mon, BIOME_T2, sLogCarvers, ARRAY_COUNT(sLogCarvers));
    if (HasRoost())
        return CheckHelper(mon, BIOME_S1, sEntranceSmashers, ARRAY_COUNT(sEntranceSmashers));
    if (HasShore())
        return CheckHelper(mon, BIOME_MT1, sBeachDiggers, ARRAY_COUNT(sBeachDiggers));
    if (HasRiver())
        return CheckHelper(mon, BIOME_F1, sRiverRides, ARRAY_COUNT(sRiverRides));
    if (HasOceanNet())
        return CheckHelper(mon, BIOME_M2, sOceanRides, ARRAY_COUNT(sOceanRides));
    if (HasLostTraps())
        return CheckHelper(mon, BIOME_M3, sDivePartners, ARRAY_COUNT(sDivePartners));
    if (HasHeath())
        return CheckHelper(mon, BIOME_T3, sSeedDiggers, ARRAY_COUNT(sSeedDiggers));
    if (HasMarsh())
        return CheckHelper(mon, BIOME_TF1, sLogPushers, ARRAY_COUNT(sLogPushers));
    if (HasMudflat())
        return CheckHelper(mon, BIOME_MFT1, sMarshWaterers, ARRAY_COUNT(sMarshWaterers));
    if (HasHold())
        return CheckHelper(mon, BIOME_M4, sWreckRides, ARRAY_COUNT(sWreckRides));
    if (HasNests())
        return CheckHelper(mon, BIOME_T6, sSnowTrackers, ARRAY_COUNT(sSnowTrackers));
    if (HasDens())
        return CheckHelper(mon, BIOME_T5, sBurrowDiggers, ARRAY_COUNT(sBurrowDiggers));
    if (HasPools())
        return CheckHelper(mon, BIOME_MT3, sRockStackers, ARRAY_COUNT(sRockStackers));
    if (HasGrove())
        return CheckHelper(mon, BIOME_T1, sSaplingPlanters, ARRAY_COUNT(sSaplingPlanters));
    if (HasTide())
        return CheckHelper(mon, BIOME_SM1, sPlugDiggers, ARRAY_COUNT(sPlugDiggers));
    if (HasMurk())
        return CheckHelper(mon, BIOME_SF2, sMurkCleaners, ARRAY_COUNT(sMurkCleaners));
    if (HasScrap())
        return CheckHelper(mon, BIOME_S2, sScrapHaulers, ARRAY_COUNT(sScrapHaulers));
    if (HasMuddyLake())
        return CheckHelper(mon, BIOME_F2, sLakeRides, ARRAY_COUNT(sLakeRides));
    if (HasReef())
        return CheckHelper(mon, BIOME_M1, sReefRides, ARRAY_COUNT(sReefRides));
    if (HasMeadow())
    {
        u32 grazer = CheckHelper(mon, BIOME_T4, sGrazers, ARRAY_COUNT(sGrazers));

        return grazer == HELPER_WRONG_KIND ? CheckHelper(mon, BIOME_T4, sBurnCrew, ARRAY_COUNT(sBurnCrew)) : grazer;
    }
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
    if (gMapHeader.mapLayout == NULL || !(IsParkingLot() || HasLogs() || HasMeadow() || HasRoost() || HasMuddyLake() || HasReef() || HasScrap() || HasMurk() || HasTide() || HasShore() || HasRiver() || HasOceanNet() || HasLostTraps() || HasHeath() || HasMarsh() || HasMudflat() || HasGrove() || HasPools() || HasDens() || HasNests() || HasHold()) || !IsTaskStarted() || WildZone_IsMapRestored())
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

static struct Lot UnpackLot(u32 corner, u32 size)
{
    struct Lot lot = {corner & 0xFF, corner >> 8, size & 0xFF, size >> 8};

    return lot;
}

static struct Lot GetLot(void)
{
    return UnpackLot(VarGet(VAR_LOT_CORNER), VarGet(VAR_LOT_SIZE));
}

static bool32 IsInLot(const struct Lot *lot, s32 x, s32 y)
{
    return x >= lot->left && y >= lot->top && x < lot->left + lot->width && y < lot->top + lot->height;
}

// How many squares a side of the lot is shared out over, which of them a tile is in, and where that one starts
static s32 SideSquares(s32 length)
{
    return min(max((length + SQUARE_SIZE / 2) / SQUARE_SIZE, 1), MAX_SIDE);
}

static s32 SideSquareStart(s32 square, s32 length)
{
    return square * length / SideSquares(length);
}

static s32 SideSquareAt(s32 at, s32 length)
{
    s32 square = 0;

    while (SideSquareStart(square + 1, length) <= at)
        square++;
    return square;
}

// The number of the square a tile of the lot belongs to, or -1
static s32 SquareAt(const struct Lot *lot, s32 x, s32 y)
{
    if (!IsInLot(lot, x, y))
        return -1;
    return SideSquareAt(y - lot->top, lot->height) * SideSquares(lot->width) + SideSquareAt(x - lot->left, lot->width);
}

static u32 SquareState(s32 square)
{
    if (IsJobLot() && square >= 0)
    {
        if ((VarGet(VAR_JOB_PLANTED) >> square) & 1)
            return SQUARE_PLANTED;
        return (VarGet(VAR_JOB_SMASHED) >> square) & 1 ? SQUARE_SOIL : SQUARE_PAVED;
    }
    if (square >= 0 && WildZone_IsMapRestored())
        return SQUARE_PLANTED;
    if (square < 0 || !IsTaskStarted())
        return SQUARE_PAVED;
    if ((VarGet(VAR_DEPAVING_PLANTED) >> square) & 1)
        return SQUARE_PLANTED;
    return (VarGet(VAR_DEPAVING_SMASHED) >> square) & 1 ? SQUARE_SOIL : SQUARE_PAVED;
}

static bool32 IsGreen(const struct Lot *lot, s32 x, s32 y)
{
    s32 square = SquareAt(lot, x, y);

    return square < 0 || SquareState(square) == SQUARE_PLANTED;
}

// Pavement has a curb towards everything that is green by now: the ground round the lot and the planted squares
static u32 PavementTile(const struct Lot *lot, s32 x, s32 y)
{
    u32 i, sides = 0;

    if (IsGreen(lot, x, y - 1))
        sides |= NORTH;
    if (IsGreen(lot, x + 1, y))
        sides |= EAST;
    if (IsGreen(lot, x, y + 1))
        sides |= SOUTH;
    if (IsGreen(lot, x - 1, y))
        sides |= WEST;
    for (i = 0; i < ARRAY_COUNT(sEdges); i++)
    {
        if (sEdges[i] == sides)
            return EDGE_FIRST + i;
    }
    if (IsGreen(lot, x - 1, y - 1))
        return CORNER_FIRST;
    if (IsGreen(lot, x + 1, y - 1))
        return CORNER_FIRST + 1;
    if (IsGreen(lot, x + 1, y + 1))
        return CORNER_FIRST + 2;
    if (IsGreen(lot, x - 1, y + 1))
        return CORNER_FIRST + 3;
    return PAVEMENT_FIRST + sPavement[(y - lot->top) % ARRAY_COUNT(sPavement)][(x - lot->left) % ARRAY_COUNT(sPavement[0])];
}

// Which third of the soil's three by three a place in a square takes: a side, the middle or the other side
static u32 SoilThird(s32 at, s32 length)
{
    s32 square = SideSquareAt(at, length);

    if (at == SideSquareStart(square, length))
        return 0;
    return at == SideSquareStart(square + 1, length) - 1 ? 2 : 1;
}

static u32 LotTile(const struct Lot *lot, s32 x, s32 y, u32 state)
{
    s32 across = x - lot->left, down = y - lot->top, column, row;

    if (state == SQUARE_PAVED)
        return PavementTile(lot, x, y);
    if (state == SQUARE_SOIL)
        return SOIL_FIRST + SoilThird(down, lot->height) * 3 + SoilThird(across, lot->width);
    column = SideSquareAt(across, lot->width);
    row = SideSquareAt(down, lot->height);
    across = (across - SideSquareStart(column, lot->width)) % SQUARE_SIZE;
    down = (down - SideSquareStart(row, lot->height)) % SQUARE_SIZE;
    if ((column + row) % 2 == 0)
        across = SQUARE_SIZE - 1 - across;
    return (sFlowers[down] >> across) & 1 ? METATILE_FLOWERS : METATILE_General_Grass;
}

// The whole lot as it stands, over the park in the layout. Returns the squares that are not planted, a bit each
static u32 DrawLot(void)
{
    s32 x, y;
    u32 left = 0;
    struct Lot lot = GetLot();

    for (y = lot.top; y < lot.top + lot.height; y++)
    {
        for (x = lot.left; x < lot.left + lot.width; x++)
        {
            s32 square = SquareAt(&lot, x, y);
            u32 state = SquareState(square);

            if (state != SQUARE_PLANTED)
                left |= 1 << square;
            // all of it can be walked on, whatever the park has here
            MapGridSetMetatileEntryAt(x + MAP_OFFSET, y + MAP_OFFSET, LotTile(&lot, x, y, state) | GROUND);
        }
    }
    return left;
}

static const u8 *GetLotScriptAt(s32 x, s32 y)
{
    struct Lot lot;
    s32 square;

    if (!IsParkingLot())
        return NULL;
    lot = GetLot();
    square = SquareAt(&lot, x - MAP_OFFSET, y - MAP_OFFSET);
    if (square < 0 || SquareState(square) == SQUARE_PLANTED)
        return NULL;
    gSpecialVar_0x8008 = square;
    return SquareState(square) == SQUARE_SOIL ? Depaving_EventScript_Soil : Depaving_EventScript_Pavement;
}

// The scripts' own (data/scripts/restoration_tasks.inc)

// When the map is loaded. A finished lot is the park of the layout once the player has been away: trees or a pond of it may stand
// where the player is now, also after saving there
void Depaving_DrawLot(void)
{
    if (!WildZone_IsMapRestored() || VarGet(VAR_LOT_JUST_DONE))
        DrawLot();
}

static void BufferNickname(struct Pokemon *mon)
{
    GetMonData(mon, MON_DATA_NICKNAME, gStringVar1);
    StringGet_Nickname(gStringVar1);
}

// VAR_RESULT: whether anyone in the party could be picked
void RestorationTask_CanAnyoneHelp(void)
{
    u32 i;

    gSpecialVar_Result = FALSE;
    for (i = 0; i < PARTY_SIZE; i++)
    {
        if (CheckForTask(&gParties[B_TRAINER_PLAYER][i]) == HELPER_FITS)
            gSpecialVar_Result = TRUE;
    }
}

// Before ChoosePartyMon: its screen says who is able
void RestorationTask_StartPicking(void)
{
    sPickingHelper = TRUE;
}

bool32 RestorationTask_IsPickingHelper(void)
{
    return sPickingHelper;
}

bool32 RestorationTask_CanHelp(struct Pokemon *mon)
{
    return CheckForTask(mon) == HELPER_FITS;
}

// After ChoosePartyMon. VAR_RESULT: a HELPER_ value; one that fits is the helper, and the task is under way
void RestorationTask_PickHelper(void)
{
    struct Pokemon *mon;

    sPickingHelper = FALSE;
    if (gSpecialVar_0x8004 >= PARTY_SIZE)
    {
        gSpecialVar_Result = HELPER_NOT_PICKED;
        return;
    }
    mon = &gParties[B_TRAINER_PLAYER][gSpecialVar_0x8004];
    BufferNickname(mon);
    gSpecialVar_Result = CheckForTask(mon);
    if (gSpecialVar_Result == HELPER_FITS)
    {
        SetPickedHelper(mon);
        if (!IsTaskStarted())
        {
            if (IsJobLot())
            {
                VarSet(VAR_JOB_LOT, JOB_STARTED);
            }
            else
            {
                VarSet(VAR_TASK_STARTED, WildZone_GetSpot() + 1);
                VarSet(VAR_DEPAVING_SMASHED, 0);
                VarSet(VAR_DEPAVING_PLANTED, 0);
            }
        }
        UpdateFollowingPokemon();
    }
}

// VAR_RESULT: a LOT_ value
void RestorationTask_GetState(void)
{
    if (WildZone_IsMapRestored())
        gSpecialVar_Result = TASK_DONE;
    else if (IsTaskStarted())
        gSpecialVar_Result = TASK_STARTED;
    else if (IsJobLot() && VarGet(VAR_TASK_STARTED) == 0 && VarGet(VAR_JOB_PLANTED) == 0xFFFF)
        gSpecialVar_Result = TASK_DONE;
    else
        gSpecialVar_Result = VarGet(VAR_TASK_STARTED) ? TASK_BUSY_ELSEWHERE : TASK_NEW;
}

// The lot is planted: its part of the biome is restored, and the next lot can start. VAR_RESULT and STR_VAR_2: the lots left
void RestorationTask_Finish(void)
{
    gSpecialVar_Result = WildZone_FinishSpot();
    ConvertIntToDecimalStringN(gStringVar2, gSpecialVar_Result, STR_CONV_MODE_LEFT_ALIGN, 2);
    VarSet(VAR_TASK_STARTED, 0);
    VarSet(VAR_LOT_JUST_DONE, TRUE);
}

// VAR_RESULT: whether the helper is here; its nickname in STR_VAR_1
void RestorationTask_FindHelper(void)
{
    struct Pokemon *mon = RestorationTask_GetHelper();

    gSpecialVar_Result = mon != NULL;
    if (mon != NULL)
        BufferNickname(mon);
}

// The end of a task, before its lot is finished: its helper may follow from now on. VAR_RESULT and STR_VAR_1 as above
void RestorationTask_RewardHelper(void)
{
    struct Pokemon *mon = RestorationTask_GetHelper();
    u32 yes = TRUE;

    RestorationTask_FindHelper();
    if (mon != NULL)
        SetMonData(mon, MON_DATA_MAY_FOLLOW, &yes);
    SetPickedHelper(NULL);
}

// VAR_RESULT: whether the helper stands beside the player, to change places with
void RestorationTask_IsHelperBeside(void)
{
    struct ObjectEvent *helper = GetFollowerObject(), *player = &gObjectEvents[gPlayerAvatar.objectEventId];

    gSpecialVar_Result = helper != NULL && !helper->invisible
                      && abs(helper->currentCoords.x - player->currentCoords.x) + abs(helper->currentCoords.y - player->currentCoords.y) == 1;
}

void Depaving_SmashSquare(void)
{
    u32 var = IsJobLot() ? VAR_JOB_SMASHED : VAR_DEPAVING_SMASHED;

    VarSet(var, VarGet(var) | (1 << gSpecialVar_0x8008));
    DrawLot();
    DrawWholeMapView();
}

// VAR_RESULT: the squares left to plant
void Depaving_PlantSquare(void)
{
    u32 var = IsJobLot() ? VAR_JOB_PLANTED : VAR_DEPAVING_PLANTED;

    VarSet(var, VarGet(var) | (1 << gSpecialVar_0x8008));
    gSpecialVar_Result = DrawLot();
    DrawWholeMapView();
}

// The job lot: the same work for pay, as often as the player likes, on a lot that has another shape every time
#define JOB_SMALLEST 6 // squares
#define JOB_LARGEST  9

static const struct {u16 item, share;} sJobPay[] = // what turns up in a city lot, in percent
{
    {ITEM_FRESH_WATER, 20}, {ITEM_SODA_POP, 15}, {ITEM_LEMONADE, 10}, // from the vending machine that stood here
    {ITEM_POKE_BALL, 15}, {ITEM_GREAT_BALL, 10},
    {ITEM_HARD_STONE, 10}, {ITEM_MIRACLE_SEED, 10}, {ITEM_METAL_COAT, 6}, {ITEM_IRON, 4},
};

// The squares next to one of the shape, a bit each
static u32 BesideShape(u32 shape)
{
    u32 column0 = 0x1111, column3 = 0x8888; // four by four

    return ((shape << MAX_SIDE) | (shape >> MAX_SIDE) | ((shape & ~column3) << 1) | ((shape & ~column0) >> 1)) & ~shape & 0xFFFF;
}

// The scripts' own

// A shape in one piece, all of it paved
void Job_NewShape(void)
{
    u32 squares = RandomUniform(RNG_NONE, JOB_SMALLEST, JOB_LARGEST), shape = 1 << (Random() % 16);

    while (--squares)
    {
        u32 beside = BesideShape(shape), square = Random() % 16;

        while (!((beside >> square) & 1))
            square = (square + 1) % 16;
        shape |= 1 << square;
    }
    VarSet(VAR_JOB_LOT, JOB_WAITING);
    VarSet(VAR_JOB_SMASHED, 0);
    VarSet(VAR_JOB_PLANTED, ~shape & 0xFFFF);
}

void Job_Redraw(void)
{
    DrawLot();
    DrawWholeMapView();
}

// VAR_RESULT: whether this is the job lot
void Job_IsHere(void)
{
    gSpecialVar_Result = IsJobLot();
}

// VAR_RESULT: whether the gardener of a finished town lot knows of one
void Job_IsThere(void)
{
    gSpecialVar_Result = VarGet(VAR_JOB_LOT) != 0 && !IsJobLot();
}

// From a town. The player comes back to a tile beside the gardener that can be walked on in the finished park
void Job_Go(void)
{
    const struct MapLayout *layout = gMapHeader.mapLayout;
    struct ObjectEvent *gardener = &gObjectEvents[gSelectedObjectEvent], *player = &gObjectEvents[gPlayerAvatar.objectEventId];
    s16 x = player->currentCoords.x, y = player->currentCoords.y;
    u32 direction, job = VarGet(VAR_JOB_LOT);

    for (direction = DIR_SOUTH; direction <= DIR_EAST; direction++)
    {
        s16 atX = gardener->currentCoords.x, atY = gardener->currentCoords.y;
        u32 block;

        MoveCoords(direction, &atX, &atY);
        block = layout->map[(atY - MAP_OFFSET) * layout->width + atX - MAP_OFFSET];
        if ((block & ~MAPGRID_METATILE_ID_MASK) == GROUND)
        {
            x = atX;
            y = atY;
            break;
        }
    }
    SetDynamicWarpWithCoords(0, gSaveBlock1Ptr->location.mapGroup, gSaveBlock1Ptr->location.mapNum, WARP_ID_NONE, x - MAP_OFFSET, y - MAP_OFFSET);
    SetWarpDestination(job >> 8, job & 0xFF, WARP_ID_NONE, JOB_LOT_X, JOB_LOT_Y);
    DoWarp();
    ResetInitialPlayerAvatarState();
}

void Job_Leave(void)
{
    SetWarpDestinationToDynamicWarp(0);
    DoWarp();
    ResetInitialPlayerAvatarState();
}

// The last square is planted. VAR_0x800A: the pay
void Job_Finish(void)
{
    u32 i, roll = Random() % 100;

    VarSet(VAR_JOB_LOT, JOB_WAITING);
    for (i = 0; i < ARRAY_COUNT(sJobPay) - 1 && roll >= sJobPay[i].share; i++)
        roll -= sJobPay[i].share;
    gSpecialVar_0x800A = sJobPay[i].item;
}

// VAR_RESULT: whether the helper may follow only from now on, its nickname in STR_VAR_1
void Job_RewardHelper(void)
{
    struct Pokemon *mon = RestorationTask_GetHelper();
    bool32 isFirst = mon != NULL && !GetMonData(mon, MON_DATA_MAY_FOLLOW);

    RestorationTask_RewardHelper();
    gSpecialVar_Result = isFirst;
}

// Hollow logs (T2): fallen logs of three tiles in a forest map. The layout holds them hollow, and the map's load script draws the closed
// ones over it until the helper has carved them. A newcomer lives in each hollow one, a Pokemon that restoration brings to this map.
#define LOG_FIRST  0x3DD // its left end; the middle and the right end follow
#define LOG_MIDDLE (LOG_FIRST + 1)
#define LOG_HOLLOW (LOG_FIRST + 3)
#define SOLID (1 << MAPGRID_COLLISION_SHIFT)

static bool32 IsCarved(u32 log)
{
    return WildZone_IsMapRestored() || (IsTaskStarted() && (VarGet(VAR_LOGS_CARVED) >> log) & 1);
}

// Where the middle of a log is in the layout; the logs are counted from the top, then from the left
static bool32 FindLog(u32 log, s32 *atX, s32 *atY)
{
    const struct MapLayout *layout = gMapHeader.mapLayout;
    s32 i;

    for (i = 0; i < layout->width * layout->height; i++)
    {
        if ((layout->map[i] & MAPGRID_METATILE_ID_MASK) == LOG_HOLLOW && log-- == 0)
        {
            *atX = i % layout->width;
            *atY = i / layout->width;
            return TRUE;
        }
    }
    return FALSE;
}

static u32 CountLogs(void)
{
    u32 count = 0;
    s32 x, y;

    while (count < MAX_LOGS && FindLog(count, &x, &y))
        count++;
    return count;
}

static const u8 *GetLogScriptAt(s32 x, s32 y)
{
    s32 logX, logY;
    u32 i, count = VarGet(VAR_LOG_COUNT);

    for (i = 0; i < count; i++)
    {
        if (FindLog(i, &logX, &logY) && y - MAP_OFFSET == logY && x - MAP_OFFSET >= logX - 1 && x - MAP_OFFSET <= logX + 1 && !IsCarved(i))
        {
            gSpecialVar_0x8008 = i;
            return HollowLogs_EventScript_Log;
        }
    }
    return NULL;
}

static const u8 *GetMeadowScriptAt(s32 x, s32 y);
static const u8 *GetRoostScriptAt(s32 x, s32 y);
static const u8 *GetRideScript(void);
static const u8 *GetMurkScriptAt(s32 x, s32 y);
static const u8 *GetNetScriptAt(s32 x, s32 y);
static const u8 *GetHeathScriptAt(s32 x, s32 y);

const u8 *RestorationTask_GetScriptAt(s32 x, s32 y)
{
    if (IsParkingLot())
        return GetLotScriptAt(x, y);
    if (HasMeadow())
        return GetMeadowScriptAt(x, y);
    if (HasRoost())
        return GetRoostScriptAt(x, y);
    if (HasHeath())
        return GetHeathScriptAt(x, y);
    if (HasMurk())
        return GetMurkScriptAt(x, y);
    if (HasOceanNet() && TestPlayerAvatarFlags(PLAYER_AVATAR_FLAG_SURFING))
        return GetNetScriptAt(x, y);
    if (HasMuddyLake() || HasReef() || HasRiver() || HasOceanNet() || HasHold())
        return GetRideScript();
    return HasLogs() ? GetLogScriptAt(x, y) : NULL;
}

static bool32 LivesHere(const struct WildPokemonHeader *header, u32 species)
{
    u32 time, slot;

    for (time = 0; time < TIMES_OF_DAY_COUNT; time++)
    {
        const struct WildPokemonInfo *land = header->encounterTypes[time].landMonsInfo;

        for (slot = 0; land != NULL && slot < NUM_LAND_MONS_ENCOUNTER_SLOTS; slot++)
        {
            if (land->wildPokemon[slot].species == species)
                return TRUE;
        }
    }
    return FALSE;
}

static bool32 IsInRole(u32 species, const u16 *role, u32 size)
{
    u32 i;

    for (i = 0; i < size && role[i] != species; i++)
        ;
    return i < size;
}

// Who moves in, from the map's wild tables: first the ones restoration adds that are in the role, then others in it, then anybody
// if strangers may. Fewer than count, and they start over. Returns how many different ones there are
static u32 ChooseNewcomers(u16 *chosen, u32 count, const u16 *role, u32 size, bool32 strangers)
{
    const struct WildPokemonHeader *header, *before = NULL, *after = NULL;
    u32 round, time, slot, i, found = 0;

    for (header = gWildMonHeaders; header->mapGroup != MAP_GROUP(MAP_UNDEFINED); header++)
    {
        if (header->mapGroup == gSaveBlock1Ptr->location.mapGroup && header->mapNum == gSaveBlock1Ptr->location.mapNum)
        {
            if (header->restored)
                after = header;
            else
                before = header;
        }
    }
    for (round = 0; round < (strangers ? 3 : 2) && after != NULL; round++)
    {
        for (time = 0; time < TIMES_OF_DAY_COUNT; time++)
        {
            const struct WildPokemonInfo *land = after->encounterTypes[time].landMonsInfo;

            for (slot = 0; land != NULL && slot < NUM_LAND_MONS_ENCOUNTER_SLOTS && found < count; slot++)
            {
                u32 species = land->wildPokemon[slot].species;

                if ((round < 2 && !IsInRole(species, role, size)) || (round == 0 && before != NULL && LivesHere(before, species)))
                    continue;
                for (i = 0; i < found && chosen[i] != species; i++)
                    ;
                if (i == found)
                    chosen[found++] = species;
            }
        }
    }
    for (i = found; i < count; i++)
        chosen[i] = found == 0 ? SPECIES_HOOTHOOT : chosen[i % found];
    return found;
}

// The scripts' own

// When the player comes to the map: who lives in the logs, and who has moved in already
void HollowLogs_SetNewcomers(void)
{
    u16 chosen[MAX_LOGS];
    u32 i, count = CountLogs();

    VarSet(VAR_LOG_COUNT, count);
    ChooseNewcomers(chosen, count, sNewcomers, ARRAY_COUNT(sNewcomers), TRUE);
    for (i = 0; i < count; i++)
    {
        VarSet(VAR_OBJ_GFX_ID_0 + i, OBJ_EVENT_MON + chosen[i]);
        if (IsCarved(i))
            FlagClear(FLAG_HIDE_NEWCOMER_1 + i);
        else
            FlagSet(FLAG_HIDE_NEWCOMER_1 + i);
    }
}

// When the map is loaded
void HollowLogs_DrawLogs(void)
{
    s32 x, y;
    u32 i, count = CountLogs();

    VarSet(VAR_LOG_COUNT, count);
    for (i = 0; i < count; i++)
    {
        if (FindLog(i, &x, &y))
            MapGridSetMetatileIdAt(x + MAP_OFFSET, y + MAP_OFFSET, (IsCarved(i) ? LOG_HOLLOW : LOG_MIDDLE) | SOLID);
    }
}

// VAR_0x8008: the log. VAR_RESULT: the logs left to carve; VAR_0x8009: its newcomer among the map's people, 0 for none
void HollowLogs_CarveLog(void)
{
    u32 i, log = gSpecialVar_0x8008, count = VarGet(VAR_LOG_COUNT);

    VarSet(VAR_LOGS_CARVED, VarGet(VAR_LOGS_CARVED) | (1 << log));
    HollowLogs_DrawLogs();
    DrawWholeMapView();
    FlagClear(FLAG_HIDE_NEWCOMER_1 + log);
    gSpecialVar_0x8009 = 0;
    for (i = 0; i < gMapHeader.events->objectEventCount; i++)
    {
        if (gSaveBlock1Ptr->objectEventTemplates[i].graphicsId == OBJ_EVENT_GFX_VAR_0 + log)
            gSpecialVar_0x8009 = gSaveBlock1Ptr->objectEventTemplates[i].localId;
    }
    gSpecialVar_Result = 0;
    for (i = 0; i < count; i++)
        gSpecialVar_Result += !IsCarved(i);
}

// VAR_0x8008: the log. VAR_0x800A and STR_VAR_2: the species in it
void HollowLogs_BufferNewcomer(void)
{
    gSpecialVar_0x800A = VarGet(VAR_OBJ_GFX_ID_0 + gSpecialVar_0x8008) - OBJ_EVENT_MON;
    StringCopy(gStringVar2, GetSpeciesName(gSpecialVar_0x800A));
}

// The same for the one the player talks to
#define MAX_NEWCOMERS (2 * MAX_RAIDERS) // the reef has the most
void HollowLogs_BufferSpokenTo(void)
{
    u32 i;

    gSpecialVar_0x8008 = 0;
    for (i = 0; i < gMapHeader.events->objectEventCount; i++)
    {
        const struct ObjectEventTemplate *person = &gSaveBlock1Ptr->objectEventTemplates[i];

        if (person->localId == gSpecialVar_LastTalked && person->graphicsId >= OBJ_EVENT_GFX_VAR_0 && person->graphicsId < OBJ_EVENT_GFX_VAR_0 + MAX_NEWCOMERS)
            gSpecialVar_0x8008 = person->graphicsId - OBJ_EVENT_GFX_VAR_0;
    }
    HollowLogs_BufferNewcomer();
}

// The overgrown meadow (T4): the layout holds the meadow, in metatiles of its own so that it can have any shape, and the map's load script
// draws dry growth over it. The box round it is shared out in patches like a lot. The helper grazes a patch down to the meadow, or burns
// it to ash, which turns green once the last patch is done.
#define MEADOW_FIRST 0x3E1 // meadowTiles.json: short grass, flowers, tall grass
#define MEADOW_COUNT 3
#define GROWTH_FIRST (MEADOW_FIRST + MEADOW_COUNT) // two to take turns, then two with more of it right above
#define FIRE_FIRST   (GROWTH_FIRST + 4) // the same
#define ASH_FIRST    (FIRE_FIRST + 4) // two to take turns
#define NO_PATCH (-1)

static struct Lot GetMeadow(void)
{
    return UnpackLot(VarGet(VAR_MEADOW_CORNER), VarGet(VAR_MEADOW_SIZE));
}

// The patch a tile of the layout belongs to, or NO_PATCH
static s32 PatchAt(const struct Lot *meadow, s32 x, s32 y)
{
    const struct MapLayout *layout = gMapHeader.mapLayout;

    if (!IsInLot(meadow, x, y) || (u32)(layout->map[y * layout->width + x] & MAPGRID_METATILE_ID_MASK) - MEADOW_FIRST >= MEADOW_COUNT)
        return NO_PATCH;
    return SquareAt(meadow, x, y);
}

static bool32 IsOvergrown(s32 patch)
{
    return patch != NO_PATCH && !WildZone_IsMapRestored() && !(IsTaskStarted() && (VarGet(VAR_GROWTH_CLEARED) >> patch) & 1);
}

static bool32 IsBurnt(s32 patch)
{
    return !WildZone_IsMapRestored() && IsTaskStarted() && (VarGet(VAR_GROWTH_BURNT) >> patch) & 1;
}

// The whole meadow as it stands, with one patch on fire or NO_PATCH. Returns the patches still overgrown, a bit each
static u32 DrawMeadow(s32 onFire)
{
    const struct MapLayout *layout = gMapHeader.mapLayout;
    struct Lot meadow = GetMeadow();
    u32 left = 0;
    s32 x, y;

    for (y = meadow.top; y < meadow.top + meadow.height; y++)
    {
        for (x = meadow.left; x < meadow.left + meadow.width; x++)
        {
            s32 patch = PatchAt(&meadow, x, y), above = PatchAt(&meadow, x, y - 1);
            u32 block, turn = (x * 7 + y * 3) % 5 % 2;

            if (patch == NO_PATCH)
                continue;
            if (IsOvergrown(patch))
            {
                left |= 1 << patch;
                if (IsOvergrown(above) && (above == onFire) == (patch == onFire))
                    turn += 2;
                block = ((patch == onFire ? FIRE_FIRST : GROWTH_FIRST) + turn) | SOLID;
            }
            else if (IsBurnt(patch))
            {
                block = (ASH_FIRST + turn) | GROUND;
            }
            else
            {
                block = layout->map[y * layout->width + x];
            }
            MapGridSetMetatileEntryAt(x + MAP_OFFSET, y + MAP_OFFSET, block);
        }
    }
    return left;
}

static const u8 *GetMeadowScriptAt(s32 x, s32 y)
{
    struct Lot meadow = GetMeadow();
    s32 patch = PatchAt(&meadow, x - MAP_OFFSET, y - MAP_OFFSET);

    if (!IsOvergrown(patch))
        return NULL;
    gSpecialVar_0x8008 = patch;
    return Meadow_EventScript_Growth;
}

// The scripts' own

void Meadow_DrawMeadow(void)
{
    DrawMeadow(NO_PATCH);
    DrawWholeMapView();
}

// When the map is loaded
void Meadow_OnLoad(void)
{
    DrawMeadow(NO_PATCH);
}

// VAR_RESULT: whether the helper burns the growth, rather than eat it. One that could do both burns it
void Meadow_DoesHelperBurn(void)
{
    struct Pokemon *mon = RestorationTask_GetHelper();

    gSpecialVar_Result = mon != NULL && CheckHelper(mon, BIOME_T4, sBurnCrew, ARRAY_COUNT(sBurnCrew)) == HELPER_FITS;
}

// VAR_0x8008: the patch
void Meadow_LightPatch(void)
{
    DrawMeadow(gSpecialVar_0x8008);
    DrawWholeMapView();
}

// VAR_0x8008: the patch; VAR_RESULT: whether it was burnt, then the patches left
void Meadow_ClearPatch(void)
{
    if (gSpecialVar_Result)
        VarSet(VAR_GROWTH_BURNT, VarGet(VAR_GROWTH_BURNT) | (1 << gSpecialVar_0x8008));
    VarSet(VAR_GROWTH_CLEARED, VarGet(VAR_GROWTH_CLEARED) | (1 << gSpecialVar_0x8008));
    gSpecialVar_Result = DrawMeadow(NO_PATCH);
    DrawWholeMapView();
}

// The collapsed roost (S1): a dead end of a cave where its flyers used to sleep. The layout holds it open, with daylight on the ground from
// a hole in the roof, and the map's load script draws the fallen rocks over the way in and takes the daylight away until the helper has
// smashed the last of them. Then the flyers come home. Each tile of rocks goes by itself.
#define ROOST_WAY_IN    0x3EE // roostTiles.json
#define ROOST_ROCKS     (ROOST_WAY_IN + 1)
#define ROOST_ROCKS_TOP (ROOST_WAY_IN + 2) // with more of them in front
#define ROOST_LIGHT     (ROOST_WAY_IN + 3) // two by two
#define LIGHT_COUNT 4

static u32 RoostTileAt(s32 x, s32 y)
{
    const struct MapLayout *layout = gMapHeader.mapLayout;

    if (x < 0 || y < 0 || x >= layout->width || y >= layout->height)
        return 0;
    return layout->map[y * layout->width + x] & MAPGRID_METATILE_ID_MASK;
}

// The number of the rocks on a tile of the layout, counted from the top, then from the left, or -1 where none fell
static s32 RocksAt(s32 x, s32 y)
{
    s32 i, before = 0, at = y * gMapHeader.mapLayout->width + x;

    if (RoostTileAt(x, y) != ROOST_WAY_IN)
        return -1;
    for (i = 0; i < at; i++)
        before += (gMapHeader.mapLayout->map[i] & MAPGRID_METATILE_ID_MASK) == ROOST_WAY_IN;
    return before;
}

static bool32 IsBlocked(s32 rocks)
{
    return rocks >= 0 && !WildZone_IsMapRestored() && !(IsTaskStarted() && (VarGet(VAR_ROCKS_SMASHED) >> rocks) & 1);
}

// The roost as it stands. Returns the rocks left, and in total how many there were
static u32 DrawRoost(u32 *total)
{
    const struct MapLayout *layout = gMapHeader.mapLayout;
    s32 x, y;
    u32 left = 0;

    *total = 0;
    for (y = 0; y < layout->height; y++)
    {
        for (x = 0; x < layout->width; x++)
        {
            u32 tile = RoostTileAt(x, y);

            if (tile == ROOST_WAY_IN)
            {
                (*total)++;
                if (IsBlocked(RocksAt(x, y)))
                {
                    left++;
                    MapGridSetMetatileEntryAt(x + MAP_OFFSET, y + MAP_OFFSET, (IsBlocked(RocksAt(x, y + 1)) ? ROOST_ROCKS_TOP : ROOST_ROCKS) | SOLID);
                }
                else
                {
                    MapGridSetMetatileEntryAt(x + MAP_OFFSET, y + MAP_OFFSET, ROOST_WAY_IN | GROUND);
                }
            }
            else if (tile - ROOST_LIGHT < LIGHT_COUNT)
            {
                MapGridSetMetatileEntryAt(x + MAP_OFFSET, y + MAP_OFFSET, (WildZone_IsMapRestored() ? tile : ROOST_WAY_IN) | GROUND);
            }
        }
    }
    return left;
}

static const u8 *GetRoostScriptAt(s32 x, s32 y)
{
    s32 rocks = RocksAt(x - MAP_OFFSET, y - MAP_OFFSET);

    if (!IsBlocked(rocks))
        return NULL;
    gSpecialVar_0x8008 = rocks;
    return Roost_EventScript_Rocks;
}

// The scripts' own

// When the player comes to the map: who sleeps in the roost, and whether they are home. A cave whose wild tables have no flyer stays without
void Roost_SetFlyers(void)
{
    u16 chosen[MAX_FLYERS];
    u32 i, found = ChooseNewcomers(chosen, MAX_FLYERS, sCaveFlyers, ARRAY_COUNT(sCaveFlyers), FALSE);

    for (i = 0; i < MAX_FLYERS; i++)
    {
        VarSet(VAR_OBJ_GFX_ID_0 + i, OBJ_EVENT_MON + chosen[i]);
        if (found != 0 && WildZone_IsMapRestored())
            FlagClear(FLAG_HIDE_NEWCOMER_1 + i);
        else
            FlagSet(FLAG_HIDE_NEWCOMER_1 + i);
    }
}

// When the map is loaded
void Roost_OnLoad(void)
{
    u32 total;

    DrawRoost(&total);
    VarSet(VAR_ROCK_COUNT, total);
}

// VAR_0x8008: the rocks. VAR_RESULT: how many are left
void Roost_SmashRocks(void)
{
    u32 total;

    VarSet(VAR_ROCKS_SMASHED, VarGet(VAR_ROCKS_SMASHED) | (1 << gSpecialVar_0x8008));
    gSpecialVar_Result = DrawRoost(&total);
    DrawWholeMapView();
}

// After the task is finished: the daylight, and the flyers under it. VAR_0x800A: the species of the first one
void Roost_ComeHome(void)
{
    u32 total;

    DrawRoost(&total);
    DrawWholeMapView();
    Roost_SetFlyers();
    TrySpawnObjectEvents(0, 0);
    gSpecialVar_0x800A = VarGet(VAR_OBJ_GFX_ID_0) - OBJ_EVENT_MON;
}

// The muddy lake (F2): a few Pokemon stir up the mud of a lake, each its own splotches of it. The layout holds clear water, with marks for where
// the splotches and the net go, and the map's load script draws those over it. The player rides the helper up to a stirrer, which swims
// straight away from them, and so into the net; its splotches go with it. overworld/solver/lakes.js plays the same chase, so that every
// place one can be chased to has a way into the net: keep the two alike.
#define STILL_WATER    161 // General's
#define MURK_MARK      0x3EE // lakeTiles.json: one for each stirrer
#define NET_MARK       (MURK_MARK + MAX_STIRRERS)
#define MURK_FIRST     (NET_MARK + 1) // all murk, four sides, four corners, then clear water at one corner only
#define NET_TILE       (MURK_FIRST + 13)
#define LAKE_EDGE_X 7 // the solver's: nobody swims where a neighbour map's edge is drawn
#define LAKE_EDGE_Y 5
#define CHASE 3 // tiles
#define CHASE_REEF 2 // a raider is slower to leave its meal
// Under water, in Emerald's own tileset and in engine/coralReef's
#define SEA_FLOOR_SAND 681
#define REEF_SAND      512
#define REEF_WEED      513

#define ON_WATER (1 << MAPGRID_ELEVATION_SHIFT)

// The bitten reef (M1): the layout holds a whole reef, and the map's load script draws broken coral in the gap round each raider. The player chases a
// raider off the coral the same way, and its gap grows over. A reef builder moves in where it was. overworld/solver/reefs.js
#define CORAL_FIRST  0x3B0 // reefTiles.json: four kinds
#define GAP_FIRST    (CORAL_FIRST + 4) // the same, one for each raider's gap
#define CORAL_COUNT  (4 + MAX_RAIDERS)
#define CORAL_BROKEN (GAP_FIRST + MAX_RAIDERS) // two to take turns

// The same coral, the mark for a net and the net itself (reefTiles.json) on General's dark open sea, where a map's water is that
#define OPEN_SEA       368
#define SEA_CORAL      0x3A0
#define SEA_SHIFT      (CORAL_FIRST - SEA_CORAL)
#define SEA_NET_MARK   (SEA_CORAL + CORAL_COUNT + 2)
#define SEA_NET_TILE   (SEA_NET_MARK + 1)

enum { CHASE_NOWHERE, CHASE_SWIMS, CHASE_DIVES }; // data/scripts/restoration_tasks.inc

static u32 LakeTileAt(s32 x, s32 y)
{
    const struct MapLayout *layout = gMapHeader.mapLayout;

    if (x < 0 || y < 0 || x >= layout->width || y >= layout->height)
        return 0;
    return layout->map[y * layout->width + x] & MAPGRID_METATILE_ID_MASK;
}

// The same, with the open sea's tiles counted as those of still water
static u32 WaterTileAt(s32 x, s32 y)
{
    u32 tile = LakeTileAt(x, y);

    if (tile == OPEN_SEA)
        return STILL_WATER;
    if (tile == SEA_NET_MARK)
        return NET_MARK;
    return tile >= SEA_CORAL && tile < SEA_NET_MARK ? tile + SEA_SHIFT : tile;
}

static bool32 IsCaught(u32 stirrer)
{
    return WildZone_IsMapRestored() || (IsTaskStarted() && (VarGet(VAR_STIRRERS_CAUGHT) >> stirrer) & 1);
}

static bool32 IsMurky(s32 x, s32 y)
{
    u32 stirrer = LakeTileAt(x, y) - MURK_MARK;

    return stirrer < MAX_STIRRERS && !IsCaught(stirrer);
}

// The tile of a splotch at a place: all inside, four sides, four corners, then outside at one corner only
static u32 SplotchTile(s32 x, s32 y, bool32 (*isInside)(s32, s32), u32 first)
{
    u32 i, sides = 0;

    if (!isInside(x, y - 1))
        sides |= NORTH;
    if (!isInside(x + 1, y))
        sides |= EAST;
    if (!isInside(x, y + 1))
        sides |= SOUTH;
    if (!isInside(x - 1, y))
        sides |= WEST;
    for (i = 0; i < ARRAY_COUNT(sEdges); i++)
    {
        if (sEdges[i] == sides)
            return first + 1 + i;
    }
    if (!isInside(x - 1, y - 1))
        return first + 9;
    if (!isInside(x + 1, y - 1))
        return first + 10;
    if (!isInside(x + 1, y + 1))
        return first + 11;
    if (!isInside(x - 1, y + 1))
        return first + 12;
    return first;
}

// The lake as it stands. Returns how many stirrers it has, caught or not
static u32 DrawLake(void)
{
    const struct MapLayout *layout = gMapHeader.mapLayout;
    s32 x, y;
    u32 count = 0;

    for (y = 0; y < layout->height; y++)
    {
        for (x = 0; x < layout->width; x++)
        {
            u32 tile = LakeTileAt(x, y);

            if (tile < MURK_MARK || tile > NET_MARK)
                continue;
            if (tile != NET_MARK)
                count = max(count, tile - MURK_MARK + 1);
            if (IsMurky(x, y))
                tile = SplotchTile(x, y, IsMurky, MURK_FIRST);
            else if (tile == NET_MARK && !WildZone_IsMapRestored())
                tile = NET_TILE;
            MapGridSetMetatileEntryAt(x + MAP_OFFSET, y + MAP_OFFSET, tile | ON_WATER);
        }
    }
    return count;
}

static const u8 *GetRideScript(void)
{
    if (TestPlayerAvatarFlags(PLAYER_AVATAR_FLAG_SURFING) || RestorationTask_GetHelper() == NULL || !IsPlayerFacingSurfableFishableWater())
        return NULL;
    return Lake_EventScript_Ride;
}

bool32 RestorationTask_IsChasing(void)
{
    if (HasLostTraps())
        return RestorationTask_GetHelper() != NULL;
    return (HasMuddyLake() || HasReef() || HasRiver() || HasOceanNet() || HasHold()) && TestPlayerAvatarFlags(PLAYER_AVATAR_FLAG_SURFING) && RestorationTask_GetHelper() != NULL;
}

// Whether a stirrer can swim on a tile, in the map grid's coordinates
static bool32 IsOpenWater(s32 x, s32 y)
{
    const struct MapLayout *layout = gMapHeader.mapLayout;
    u32 tile;

    x -= MAP_OFFSET;
    y -= MAP_OFFSET;
    if (x < LAKE_EDGE_X || y < LAKE_EDGE_Y || x >= layout->width - LAKE_EDGE_X || y >= layout->height - LAKE_EDGE_Y)
        return FALSE;
    tile = WaterTileAt(x, y);
    return (tile == STILL_WATER || (tile >= MURK_MARK && tile <= NET_MARK) || tile - CORAL_FIRST < CORAL_COUNT) && !MapGridGetCollisionAt(x + MAP_OFFSET, y + MAP_OFFSET);
}

// Where a chase ends: in the net, or where there is no coral
static bool32 IsNet(s32 x, s32 y)
{
    u32 tile = WaterTileAt(x - MAP_OFFSET, y - MAP_OFFSET);

    return HasReef() ? tile - CORAL_FIRST >= CORAL_COUNT : tile == NET_MARK;
}

static struct ObjectEvent *GetStirrer(void)
{
    return &gObjectEvents[GetObjectEventIdByLocalIdAndMap(gSpecialVar_LastTalked, gSaveBlock1Ptr->location.mapNum, gSaveBlock1Ptr->location.mapGroup)];
}

// How far one gets from a tile, up to most tiles or into the net. The player is no obstacle: it dives under them
static u32 SwimLength(const struct ObjectEvent *stirrer, u32 direction, u32 most)
{
    s16 x = stirrer->currentCoords.x, y = stirrer->currentCoords.y;
    u32 length = 0, last = 0;

    while (length < most && !IsNet(x, y))
    {
        u32 other;

        MoveCoords(direction, &x, &y);
        if (!IsOpenWater(x, y))
            break;
        length++;
        other = GetObjectEventIdByXY(x, y);
        if (other == OBJECT_EVENTS_COUNT || &gObjectEvents[other] == stirrer)
            last = length; // it passes under others, but stops beside them
    }
    return last;
}

static const u8 sSwims[][CHASE + 1] =
{
    [DIR_SOUTH] = {MOVEMENT_ACTION_WALK_FAST_DOWN, MOVEMENT_ACTION_WALK_FAST_DOWN, MOVEMENT_ACTION_WALK_FAST_DOWN, MOVEMENT_ACTION_STEP_END},
    [DIR_NORTH] = {MOVEMENT_ACTION_WALK_FAST_UP, MOVEMENT_ACTION_WALK_FAST_UP, MOVEMENT_ACTION_WALK_FAST_UP, MOVEMENT_ACTION_STEP_END},
    [DIR_WEST] = {MOVEMENT_ACTION_WALK_FAST_LEFT, MOVEMENT_ACTION_WALK_FAST_LEFT, MOVEMENT_ACTION_WALK_FAST_LEFT, MOVEMENT_ACTION_STEP_END},
    [DIR_EAST] = {MOVEMENT_ACTION_WALK_FAST_RIGHT, MOVEMENT_ACTION_WALK_FAST_RIGHT, MOVEMENT_ACTION_WALK_FAST_RIGHT, MOVEMENT_ACTION_STEP_END},
};

static const u8 sRightOf[] = {[DIR_SOUTH] = DIR_WEST, [DIR_NORTH] = DIR_EAST, [DIR_WEST] = DIR_NORTH, [DIR_EAST] = DIR_SOUTH};

// Who lives in the water of this map, before or after it is restored, and is in a role; otherwise the one that always is
static void ChooseSwimmers(u16 *chosen, u32 count, bool32 restored, const u16 *role, u32 size, u32 otherwise)
{
    const struct WildPokemonHeader *header, *lake = NULL;
    u32 time, slot, i, found = 0;

    for (header = gWildMonHeaders; header->mapGroup != MAP_GROUP(MAP_UNDEFINED); header++)
    {
        if (header->mapGroup == gSaveBlock1Ptr->location.mapGroup && header->mapNum == gSaveBlock1Ptr->location.mapNum && (lake == NULL || header->restored == restored))
            lake = header;
    }
    for (time = 0; time < TIMES_OF_DAY_COUNT && lake != NULL; time++)
    {
        const struct WildPokemonInfo *infos[] = {lake->encounterTypes[time].waterMonsInfo, lake->encounterTypes[time].fishingMonsInfo};
        static const u8 slots[] = {NUM_WATER_MONS_ENCOUNTER_SLOTS, NUM_FISHING_MONS_ENCOUNTER_SLOTS};
        u32 kind;

        for (kind = 0; kind < ARRAY_COUNT(infos); kind++)
        {
            for (slot = 0; infos[kind] != NULL && slot < slots[kind] && found < count; slot++)
            {
                u32 species = infos[kind]->wildPokemon[slot].species;

                if (!IsInRole(species, role, size))
                    continue;
                for (i = 0; i < found && chosen[i] != species; i++)
                    ;
                if (i == found)
                    chosen[found++] = species;
            }
        }
    }
    for (i = found; i < count; i++)
        chosen[i] = found == 0 ? otherwise : chosen[i % found];
}

// The scripts' own

// When the player comes to the map: who stirs up the mud, and who is still at it
void Lake_SetStirrers(void)
{
    u16 chosen[MAX_STIRRERS];
    u32 i;

    ChooseSwimmers(chosen, MAX_STIRRERS, FALSE, sMudStirrers, ARRAY_COUNT(sMudStirrers), SPECIES_BARBOACH);
    for (i = 0; i < MAX_STIRRERS; i++)
    {
        VarSet(VAR_OBJ_GFX_ID_0 + i, OBJ_EVENT_MON + chosen[i]);
        if (IsCaught(i))
            FlagSet(FLAG_HIDE_NEWCOMER_1 + i);
        else
            FlagClear(FLAG_HIDE_NEWCOMER_1 + i);
    }
}

// When the map is loaded
void Lake_OnLoad(void)
{
    VarSet(VAR_STIRRER_COUNT, DrawLake());
}

void Lake_Draw(void)
{
    DrawLake();
    DrawWholeMapView();
}

// VAR_RESULT: the place of the helper in the party, for the surf effect
void Lake_GetRide(void)
{
    gSpecialVar_Result = RestorationTask_GetHelper() - gParties[B_TRAINER_PLAYER];
}

// VAR_RESULT: whether the player rides the helper
void Lake_IsChasing(void)
{
    gSpecialVar_Result = RestorationTask_IsChasing();
}

// The one the player faces is startled. VAR_RESULT: a CHASE_ value; it swims by itself, and after a dive Lake_ComeUp is next.
// VAR_0x8009, VAR_0x800B: where it comes up
void Lake_Startle(void)
{
    struct ObjectEvent *stirrer = GetStirrer();
    u32 ahead = GetPlayerFacingDirection(), back = GetOppositeDirection(ahead), right = sRightOf[ahead], left = GetOppositeDirection(right);
    u32 most = HasReef() ? CHASE_REEF : CHASE, direction = ahead, length = SwimLength(stirrer, ahead, most);
    s16 x = stirrer->currentCoords.x, y = stirrer->currentCoords.y;

    if (length == 0)
    {
        MoveCoords(back, &x, &y);
        if (IsOpenWater(x, y) && !IsNet(x, y))
        {
            length = SwimLength(stirrer, back, most + 1);
            if (length > 1)
            {
                while (--length)
                    MoveCoords(back, &x, &y);
                gSpecialVar_0x8009 = x - MAP_OFFSET;
                gSpecialVar_0x800B = y - MAP_OFFSET;
                gSpecialVar_Result = CHASE_DIVES;
                return;
            }
        }
        direction = right;
        length = SwimLength(stirrer, right, most);
        if (SwimLength(stirrer, left, most) > length)
        {
            direction = left;
            length = SwimLength(stirrer, left, most);
        }
    }
    gSpecialVar_Result = length == 0 ? CHASE_NOWHERE : CHASE_SWIMS;
    if (length != 0)
        ScriptMovement_StartObjectMovementScript(gSpecialVar_LastTalked, gSaveBlock1Ptr->location.mapNum, gSaveBlock1Ptr->location.mapGroup, &sSwims[direction][CHASE - length]);
}

// VAR_0x8009, VAR_0x800B: where the one that dived comes up
void Lake_ComeUp(void)
{
    TryMoveObjectEventToMapCoords(gSpecialVar_LastTalked, gSaveBlock1Ptr->location.mapNum, gSaveBlock1Ptr->location.mapGroup, gSpecialVar_0x8009, gSpecialVar_0x800B);
}

// VAR_RESULT: whether the one that was chased is in the net. It counts as caught then
void Lake_IsInNet(void)
{
    struct ObjectEvent *stirrer = GetStirrer();

    gSpecialVar_Result = IsNet(stirrer->currentCoords.x, stirrer->currentCoords.y);
    if (gSpecialVar_Result)
        VarSet(VAR_STIRRERS_CAUGHT, VarGet(VAR_STIRRERS_CAUGHT) | (1 << gSpecialVar_0x8008));
}

// VAR_RESULT: how many are left
void Lake_CountStirrers(void)
{
    u32 i, count = VarGet(VAR_STIRRER_COUNT);

    gSpecialVar_Result = 0;
    for (i = 0; i < count; i++)
        gSpecialVar_Result += !IsCaught(i);
}

static bool32 IsRaiderGone(u32 raider)
{
    return WildZone_IsMapRestored() || (IsTaskStarted() && (VarGet(VAR_RAIDERS_GONE) >> raider) & 1);
}

// The reef as it stands. Returns how many raiders it has, gone or not
static u32 DrawReef(void)
{
    const struct MapLayout *layout = gMapHeader.mapLayout;
    s32 x, y;
    u32 count = 0;

    for (y = 0; y < layout->height; y++)
    {
        for (x = 0; x < layout->width; x++)
        {
            u32 own = LakeTileAt(x, y), tile = WaterTileAt(x, y), raider = tile - GAP_FIRST;

            if (raider >= MAX_RAIDERS)
                continue;
            count = max(count, raider + 1);
            if (!IsRaiderGone(raider))
                own += CORAL_BROKEN + (x + y) % 2 - tile;
            MapGridSetMetatileEntryAt(x + MAP_OFFSET, y + MAP_OFFSET, own | ON_WATER);
        }
    }
    return count;
}

// The scripts' own

// When the player comes to the map: who eats the coral, who builds it up again, and which of them are there
void Reef_SetPeople(void)
{
    u16 raiders[MAX_RAIDERS], builders[MAX_RAIDERS];
    u32 i;

    ChooseSwimmers(raiders, MAX_RAIDERS, FALSE, sReefRaiders, ARRAY_COUNT(sReefRaiders), SPECIES_TENTACOOL);
    ChooseSwimmers(builders, MAX_RAIDERS, TRUE, sReefBuilders, ARRAY_COUNT(sReefBuilders), SPECIES_CORSOLA);
    for (i = 0; i < MAX_RAIDERS; i++)
    {
        VarSet(VAR_OBJ_GFX_ID_0 + i, OBJ_EVENT_MON + raiders[i]);
        VarSet(VAR_OBJ_GFX_ID_0 + MAX_RAIDERS + i, OBJ_EVENT_MON + builders[i]);
        if (IsRaiderGone(i))
        {
            FlagSet(FLAG_HIDE_NEWCOMER_1 + i);
            FlagClear(FLAG_HIDE_BUILDER_1 + i);
        }
        else
        {
            FlagClear(FLAG_HIDE_NEWCOMER_1 + i);
            FlagSet(FLAG_HIDE_BUILDER_1 + i);
        }
    }
}

// When the map is loaded
void Reef_OnLoad(void)
{
    VarSet(VAR_RAIDER_COUNT, DrawReef());
}

// VAR_RESULT: whether the raider that was chased is off the coral. It counts as gone then
void Reef_IsOffCoral(void)
{
    struct ObjectEvent *raider = GetStirrer();

    gSpecialVar_Result = IsNet(raider->currentCoords.x, raider->currentCoords.y);
    if (gSpecialVar_Result)
        VarSet(VAR_RAIDERS_GONE, VarGet(VAR_RAIDERS_GONE) | (1 << gSpecialVar_0x8008));
}

// VAR_0x8008: the raider that is gone; its gap grows over, and the builder comes up. VAR_0x800A and STR_VAR_2: the builder's species
void Reef_FillGap(void)
{
    DrawReef();
    DrawWholeMapView();
    FlagClear(FLAG_HIDE_BUILDER_1 + gSpecialVar_0x8008);
    TrySpawnObjectEvents(0, 0);
    gSpecialVar_0x800A = VarGet(VAR_OBJ_GFX_ID_0 + MAX_RAIDERS + gSpecialVar_0x8008) - OBJ_EVENT_MON;
    StringCopy(gStringVar2, GetSpeciesName(gSpecialVar_0x800A));
}

// VAR_RESULT: how many are left
void Reef_CountRaiders(void)
{
    u32 i, count = VarGet(VAR_RAIDER_COUNT);

    gSpecialVar_Result = 0;
    for (i = 0; i < count; i++)
        gSpecialVar_Result += !IsRaiderGone(i);
}

// The scrap (S2): heaps of it lie about a room of a mine, with litter round each, and an iron pit. The layout holds clean ground, with marks for where the
// litter and the pit go, and the map's load script draws those over it. The helper shoves a heap straight away from the player, and so into the
// pit; its litter goes with it. A heap only stops on ground with ground all round, so the player can always get behind it: overworld/solver/scraps.js
// shoves them the same way and checks that every place has a way into the pit. Keep the two alike. With all of them in, the scrap eaters come.
#define MINE_FLOOR   795 // Cave's
#define LITTER_MARK  0x3F5 // scrapTiles.json: one for each heap
#define PIT_MARK     (LITTER_MARK + MAX_HEAPS)
#define LITTER_FIRST (PIT_MARK + 1) // three to take turns
#define PIT_EMPTY    (LITTER_FIRST + 3)
#define PIT_FULL     (PIT_EMPTY + 1) // two to take turns
#define PIT_SHARE    2 // tiles of the pit a heap fills
#define SHOVE        2 // tiles
#define SOLID_FLOOR  MAPGRID_IMPASSABLE

static bool32 IsGathered(u32 heap)
{
    return WildZone_IsMapRestored() || (IsTaskStarted() && (VarGet(VAR_HEAPS_GATHERED) >> heap) & 1);
}

// The mine as it stands, with the scrap of so many heaps in the pit. Returns how many heaps it has, gathered or not
static u32 DrawScrap(u32 inPit)
{
    const struct MapLayout *layout = gMapHeader.mapLayout;
    s32 x, y;
    u32 count = 0, pit = 0;

    for (y = 0; y < layout->height; y++)
    {
        for (x = 0; x < layout->width; x++)
        {
            u32 tile = LakeTileAt(x, y);

            if (tile < LITTER_MARK || tile > PIT_MARK)
                continue;
            if (tile == PIT_MARK)
            {
                if (!WildZone_IsMapRestored())
                    tile = (pit++ < inPit * PIT_SHARE ? PIT_FULL + (x + y) % 2 : PIT_EMPTY) | SOLID_FLOOR;
            }
            else
            {
                u32 heap = tile - LITTER_MARK;

                count = max(count, heap + 1);
                if (!IsGathered(heap))
                    tile = LITTER_FIRST + (x + y * 2) % 3;
            }
            MapGridSetMetatileEntryAt(x + MAP_OFFSET, y + MAP_OFFSET, tile | GROUND);
        }
    }
    return count;
}

static bool32 IsPit(s32 x, s32 y)
{
    return LakeTileAt(x - MAP_OFFSET, y - MAP_OFFSET) == PIT_MARK;
}

// Whether a heap can lie on a tile, in the map grid's coordinates
static bool32 CanHeapLie(s32 x, s32 y)
{
    const struct MapLayout *layout = gMapHeader.mapLayout;
    s32 i, j;

    x -= MAP_OFFSET;
    y -= MAP_OFFSET;
    if (x < 1 || y < 1 || x >= layout->width - 1 || y >= layout->height - 1)
        return FALSE;
    for (j = y - 1; j <= y + 1; j++)
    {
        for (i = x - 1; i <= x + 1; i++)
        {
            u32 block = layout->map[j * layout->width + i], tile = block & MAPGRID_METATILE_ID_MASK;

            if ((block & ~MAPGRID_METATILE_ID_MASK) != GROUND || (tile != MINE_FLOOR && (tile < LITTER_MARK || tile > PIT_MARK)))
                return FALSE;
        }
    }
    return TRUE;
}

static u32 CountGathered(void)
{
    u32 i, count = VarGet(VAR_HEAP_COUNT), gathered = 0;

    for (i = 0; i < count; i++)
        gathered += IsGathered(i);
    return gathered;
}

// The scripts' own

// When the player comes to the map: which heaps are left, who eats scrap, and whether they are there
void Scrap_SetPeople(void)
{
    u16 chosen[MAX_EATERS];
    u32 i;

    if (ChooseNewcomers(chosen, MAX_EATERS, sScrapEaters, ARRAY_COUNT(sScrapEaters), FALSE) == 0)
        chosen[0] = chosen[1] = chosen[2] = SPECIES_ARON;
    for (i = 0; i < MAX_EATERS; i++)
    {
        VarSet(VAR_OBJ_GFX_ID_0 + i, OBJ_EVENT_MON + chosen[i]);
        if (WildZone_IsMapRestored())
            FlagClear(FLAG_HIDE_BUILDER_1 + i);
        else
            FlagSet(FLAG_HIDE_BUILDER_1 + i);
    }
    for (i = 0; i < MAX_HEAPS; i++)
    {
        if (IsGathered(i))
            FlagSet(FLAG_HIDE_NEWCOMER_1 + i);
        else
            FlagClear(FLAG_HIDE_NEWCOMER_1 + i);
    }
}

// When the map is loaded
void Scrap_OnLoad(void)
{
    VarSet(VAR_HEAP_COUNT, DrawScrap(0));
    DrawScrap(CountGathered());
}

// VAR_0x8007: the heaps whose scrap is in the pit
void Scrap_Draw(void)
{
    DrawScrap(gSpecialVar_0x8007);
    DrawWholeMapView();
}

// VAR_0x800B: the way the player faced before the helper stepped up. It shoves the heap that way. VAR_RESULT: whether it moves, which it then does by itself
void Scrap_Shove(void)
{
    struct ObjectEvent *heap = GetStirrer();
    u32 direction = gSpecialVar_0x800B, length = 0;
    s16 x = heap->currentCoords.x, y = heap->currentCoords.y;

    while (length < SHOVE && !IsPit(x, y))
    {
        MoveCoords(direction, &x, &y);
        if (!(IsPit(x, y) || CanHeapLie(x, y)) || GetObjectEventIdByXY(x, y) != OBJECT_EVENTS_COUNT)
            break;
        length++;
    }
    gSpecialVar_Result = length != 0;
    if (length != 0)
        ScriptMovement_StartObjectMovementScript(gSpecialVar_LastTalked, gSaveBlock1Ptr->location.mapNum, gSaveBlock1Ptr->location.mapGroup, &sSwims[direction][CHASE - length]);
}

// VAR_RESULT: whether the heap that was shoved is in the pit. It counts as gathered then. VAR_0x8007: how many are
void Scrap_IsInPit(void)
{
    struct ObjectEvent *heap = GetStirrer();

    gSpecialVar_Result = IsPit(heap->currentCoords.x, heap->currentCoords.y);
    if (gSpecialVar_Result)
    {
        u32 number = GetObjectEventFlagIdByLocalIdAndMap(gSpecialVar_LastTalked, gSaveBlock1Ptr->location.mapNum, gSaveBlock1Ptr->location.mapGroup) - FLAG_HIDE_NEWCOMER_1;

        VarSet(VAR_HEAPS_GATHERED, VarGet(VAR_HEAPS_GATHERED) | (1 << number));
    }
    gSpecialVar_0x8007 = CountGathered();
}

// VAR_RESULT: how many are left
void Scrap_CountHeaps(void)
{
    gSpecialVar_Result = VarGet(VAR_HEAP_COUNT) - CountGathered();
}

// The scrap eaters come to the pit. VAR_0x800A and STR_VAR_2: the first one's species
void Scrap_EatersCome(void)
{
    u32 i;

    for (i = 0; i < MAX_EATERS; i++)
        FlagClear(FLAG_HIDE_BUILDER_1 + i);
    TrySpawnObjectEvents(0, 0);
    gSpecialVar_0x800A = VarGet(VAR_OBJ_GFX_ID_0) - OBJ_EVENT_MON;
    StringCopy(gStringVar2, GetSpeciesName(gSpecialVar_0x800A));
}

// The murk (SF2): a corridor of a sewer is full of it, with junk stuck in it. The layout holds the corridor dry, on ground of its own numbers, and the map's
// load script draws the murk over that. Each tile belongs to the nearest piece of junk (overworld/solver/drains.js has the same rule); the helper soaks up
// a piece's patch, and the player pulls the piece out.
#define DRAIN_MARK  0x3D0 // murkTiles.json: the ground, plain and in shadow
#define DRAIN_COUNT 4
#define SLUDGE_FIRST (DRAIN_MARK + DRAIN_COUNT)

static bool32 IsSoakedUp(u32 patch)
{
    return WildZone_IsMapRestored() || (IsTaskStarted() && (VarGet(VAR_MURK_SOAKED_UP) >> patch) & 1);
}

static bool32 IsPulledOut(u32 junk)
{
    return WildZone_IsMapRestored() || (IsTaskStarted() && (VarGet(VAR_JUNK_PULLED_OUT) >> junk) & 1);
}

static bool32 IsJunk(const struct ObjectEventTemplate *object)
{
    return object->graphicsId >= OBJ_EVENT_GFX_JUNK_TYRE && object->graphicsId <= OBJ_EVENT_GFX_JUNK_BOOT;
}

static u32 CountJunk(void)
{
    u32 i, count = 0;

    for (i = 0; i < gMapHeader.events->objectEventCount; i++)
        count += IsJunk(&gMapHeader.events->objectEvents[i]);
    return count;
}

// The patch a tile of the layout belongs to, or -1
static s32 SludgePatchAt(s32 x, s32 y)
{
    s32 nearest = -1, least = 0, junk = 0;
    u32 i;

    if (LakeTileAt(x, y) - DRAIN_MARK >= DRAIN_COUNT)
        return -1;
    for (i = 0; i < gMapHeader.events->objectEventCount; i++)
    {
        const struct ObjectEventTemplate *object = &gMapHeader.events->objectEvents[i];

        if (IsJunk(object))
        {
            s32 away = abs(object->x - x) + abs(object->y - y);

            if (nearest < 0 || away < least)
            {
                nearest = junk;
                least = away;
            }
            junk++;
        }
    }
    return nearest;
}

static bool32 IsSludge(s32 x, s32 y)
{
    s32 patch = SludgePatchAt(x, y);

    return patch >= 0 && !IsSoakedUp(patch);
}

// The same, or a wall it reaches up to
static bool32 IsSludgeOrWall(s32 x, s32 y)
{
    const struct MapLayout *layout = gMapHeader.mapLayout;

    if (x < 0 || y < 0 || x >= layout->width || y >= layout->height || layout->map[y * layout->width + x] & MAPGRID_COLLISION_MASK)
        return TRUE;
    return IsSludge(x, y);
}

static void DrawSludge(void)
{
    const struct MapLayout *layout = gMapHeader.mapLayout;
    s32 x, y;

    for (y = 0; y < layout->height; y++)
    {
        for (x = 0; x < layout->width; x++)
        {
            u32 tile = LakeTileAt(x, y);

            if (tile - DRAIN_MARK >= DRAIN_COUNT)
                continue;
            if (IsSludge(x, y))
                tile = SplotchTile(x, y, IsSludgeOrWall, SLUDGE_FIRST) | SOLID_FLOOR;
            MapGridSetMetatileEntryAt(x + MAP_OFFSET, y + MAP_OFFSET, tile | GROUND);
        }
    }
}

static const u8 *GetMurkScriptAt(s32 x, s32 y)
{
    if (!IsSludge(x - MAP_OFFSET, y - MAP_OFFSET))
        return NULL;
    gSpecialVar_0x8008 = SludgePatchAt(x - MAP_OFFSET, y - MAP_OFFSET);
    return Murk_EventScript_Murk;
}

// The scripts' own

// When the player comes to the map: the junk that is still there
void Murk_SetJunk(void)
{
    u32 i;

    for (i = 0; i < MAX_JUNK; i++)
    {
        if (IsPulledOut(i))
            FlagSet(FLAG_HIDE_JUNK_1 + i);
        else
            FlagClear(FLAG_HIDE_JUNK_1 + i);
    }
}

// When the map is loaded
void Murk_OnLoad(void)
{
    VarSet(VAR_JUNK_COUNT, CountJunk());
    DrawSludge();
}

// VAR_0x8008: the patch
void Murk_SoakUp(void)
{
    VarSet(VAR_MURK_SOAKED_UP, VarGet(VAR_MURK_SOAKED_UP) | (1 << gSpecialVar_0x8008));
    DrawSludge();
    DrawWholeMapView();
}

// The junk the player talks to is out. VAR_0x8009: which kind it is; VAR_RESULT: how many pieces are left
void Murk_PullOut(void)
{
    const struct ObjectEventTemplate *object = GetObjectEventTemplateByLocalIdAndMap(gSpecialVar_LastTalked, gSaveBlock1Ptr->location.mapNum, gSaveBlock1Ptr->location.mapGroup);
    u32 i, count = VarGet(VAR_JUNK_COUNT);

    gSpecialVar_0x8009 = object->graphicsId - OBJ_EVENT_GFX_JUNK_TYRE;
    VarSet(VAR_JUNK_PULLED_OUT, VarGet(VAR_JUNK_PULLED_OUT) | (1 << (object->flagId - FLAG_HIDE_JUNK_1)));
    gSpecialVar_Result = 0;
    for (i = 0; i < count; i++)
        gSpecialVar_Result += !IsPulledOut(i);
}

// The silted channel (SM1): the sea comes in at the foot of a wall and runs along a channel to a pool, or would, if sand didn't plug it. The layout holds channel
// and pool full, and the map's load script draws sand over all the water doesn't reach: it gets as far as the first plug that is left. The channel goes along
// its first column, then along its last row (overworld/solver/tides.js has the same rule).
#define DRY_SAND   673 // of the Cave tileset
#define WALL_W_WET 675 // a wall with water at its foot, and the same without
#define WALL_W     528
#define WALL_E_WET 677
#define WALL_E     530

static void TideTile(u32 step, s32 *x, s32 *y)
{
    s32 x0 = VarGet(VAR_TIDE_FROM) & 0xFF, y0 = VarGet(VAR_TIDE_FROM) >> 8, x1 = VarGet(VAR_TIDE_TO) & 0xFF, y1 = VarGet(VAR_TIDE_TO) >> 8;
    s32 down = abs(y1 - y0), along = max((s32)step - down, 0);

    *x = x1 < x0 ? x0 - along : x0 + along;
    *y = min((s32)step, down);
    *y = y1 < y0 ? y0 - *y : y0 + *y;
}

static u32 ChannelLength(void)
{
    u32 from = VarGet(VAR_TIDE_FROM), to = VarGet(VAR_TIDE_TO);

    return abs((s32)(to & 0xFF) - (s32)(from & 0xFF)) + abs((s32)(to >> 8) - (s32)(from >> 8)) + 1;
}

static bool32 IsDugOut(u32 plug)
{
    return WildZone_IsMapRestored() || (IsTaskStarted() && (VarGet(VAR_PLUGS_DUG_OUT) >> plug) & 1);
}

static const struct ObjectEventTemplate *GetPlugAt(s32 x, s32 y)
{
    u32 i;

    for (i = 0; i < gMapHeader.events->objectEventCount; i++)
    {
        const struct ObjectEventTemplate *object = &gMapHeader.events->objectEvents[i];

        if (object->graphicsId == OBJ_EVENT_GFX_SAND_PLUG && object->x == x && object->y == y)
            return object;
    }
    return NULL;
}

// How many steps the water has come: the tiles of the channel up to a plug, or those and the whole pool
static u32 GetTide(void)
{
    u32 step, length = ChannelLength(), size = VarGet(VAR_TIDE_SIZE);
    s32 x, y;

    for (step = 0; step < length; step++)
    {
        const struct ObjectEventTemplate *plug;

        TideTile(step, &x, &y);
        plug = GetPlugAt(x, y);
        if (plug != NULL && !IsDugOut(plug->flagId - FLAG_HIDE_PLUG_1))
            return step;
    }
    return length + (size & 0xFF) + (size >> 8);
}

static void DrawTideTile(s32 x, s32 y, bool32 isWet)
{
    const struct MapLayout *layout = gMapHeader.mapLayout;
    u32 tile;

    if (x < 0 || y < 0 || x >= layout->width || y >= layout->height)
        return;
    tile = layout->map[y * layout->width + x];
    if (!isWet)
    {
        if (!(tile & MAPGRID_COLLISION_MASK))
            tile = DRY_SAND | GROUND;
        else if ((tile & MAPGRID_METATILE_ID_MASK) == WALL_W_WET)
            tile = (tile & ~MAPGRID_METATILE_ID_MASK) | WALL_W;
        else if ((tile & MAPGRID_METATILE_ID_MASK) == WALL_E_WET)
            tile = (tile & ~MAPGRID_METATILE_ID_MASK) | WALL_E;
    }
    MapGridSetMetatileEntryAt(x + MAP_OFFSET, y + MAP_OFFSET, tile);
}

// The channel and the pool with the water that many steps in: it spreads over the pool from the channel's end
static void DrawTide(u32 tide)
{
    u32 step, length = ChannelLength(), toX = VarGet(VAR_TIDE_TO) & 0xFF, toY = VarGet(VAR_TIDE_TO) >> 8;
    s32 x, y, x0 = VarGet(VAR_TIDE_POOL) & 0xFF, y0 = VarGet(VAR_TIDE_POOL) >> 8, w = VarGet(VAR_TIDE_SIZE) & 0xFF, h = VarGet(VAR_TIDE_SIZE) >> 8;

    for (step = 0; step < length; step++)
    {
        TideTile(step, &x, &y);
        DrawTideTile(x, y, step < tide);
    }
    for (y = y0; y < y0 + h; y++)
    {
        for (x = x0; x < x0 + w; x++)
            DrawTideTile(x, y, length + abs(x - (s32)toX) + abs(y - (s32)toY) <= tide);
        // the walls it leans on
        if (LakeTileAt(x0 - 1, y) == WALL_E_WET)
            DrawTideTile(x0 - 1, y, length + abs(x0 - (s32)toX) + abs(y - (s32)toY) <= tide);
        if (LakeTileAt(x0 + w, y) == WALL_W_WET)
            DrawTideTile(x0 + w, y, length + abs(x0 + w - 1 - (s32)toX) + abs(y - (s32)toY) <= tide);
    }
}

// The scripts' own

// When the player comes to the map: the plugs that are still there
void Tide_SetPlugs(void)
{
    u32 i;

    for (i = 0; i < MAX_PLUGS; i++)
    {
        if (IsDugOut(i))
            FlagSet(FLAG_HIDE_PLUG_1 + i);
        else
            FlagClear(FLAG_HIDE_PLUG_1 + i);
    }
}

// When the map is loaded
void Tide_OnLoad(void)
{
    DrawTide(GetTide());
}

// The plug the player talks to is gone. VAR_0x8009: how far the water is
void Tide_DigOut(void)
{
    const struct ObjectEventTemplate *object = GetObjectEventTemplateByLocalIdAndMap(gSpecialVar_LastTalked, gSaveBlock1Ptr->location.mapNum, gSaveBlock1Ptr->location.mapGroup);

    gSpecialVar_0x8009 = GetTide();
    VarSet(VAR_PLUGS_DUG_OUT, VarGet(VAR_PLUGS_DUG_OUT) | (1 << (object->flagId - FLAG_HIDE_PLUG_1)));
}

// The water comes a step further. VAR_RESULT: whether it did
void Tide_Flow(void)
{
    gSpecialVar_Result = gSpecialVar_0x8009 < GetTide();
    if (!gSpecialVar_Result)
        return;
    DrawTide(++gSpecialVar_0x8009);
    DrawWholeMapView();
}

// VAR_RESULT: whether the water fills the pool
void Tide_IsIn(void)
{
    gSpecialVar_Result = GetTide() > ChannelLength();
}

// The littered bank (MT1): heaps of washed-up trash lie beside the water, with a shelled Pokemon stranded under each. The player hauls a heap off; the Pokemon
// under it lies on its back, or is buried, every second one, and the helper digs that out. Then it jumps back into the water. The layout holds clean grass of its
// own numbers, and the map's load script draws litter on what is nearest to a heap that is left (overworld/solver/shores.js has the same rule).
#define LITTER_MARK  0x3B9 // shoreTiles.json: clean grass by the kind of litter on it, then the same with the litter
#define LITTER_KINDS 3

static bool32 IsHauledOff(u32 heap)
{
    return WildZone_IsMapRestored() || (IsTaskStarted() && (VarGet(VAR_TRASH_HAULED) >> heap) & 1);
}

static bool32 IsFreed(u32 heap)
{
    return WildZone_IsMapRestored() || (IsTaskStarted() && (VarGet(VAR_STRANDED_FREED) >> heap) & 1);
}

static bool32 IsBuried(u32 heap)
{
    return heap % 2;
}

static void ChooseStranded(u16 *chosen)
{
    u32 i;

    ChooseSwimmers(chosen, SHORE_HEAPS, TRUE, sStranded, ARRAY_COUNT(sStranded), SPECIES_NONE);
    if (chosen[0] != SPECIES_NONE || ChooseNewcomers(chosen, SHORE_HEAPS, sStranded, ARRAY_COUNT(sStranded), FALSE) != 0)
        return;
    for (i = 0; i < SHORE_HEAPS; i++)
        chosen[i] = SPECIES_SHELLDER;
}

static void SetHeapGraphics(u32 heap)
{
    u16 stranded[SHORE_HEAPS];

    ChooseStranded(stranded);
    if (!IsHauledOff(heap))
        VarSet(VAR_OBJ_GFX_ID_0 + heap, OBJ_EVENT_GFX_TRASH_CRATE + heap % 3);
    else if (IsBuried(heap) && !IsFreed(heap))
        VarSet(VAR_OBJ_GFX_ID_0 + heap, OBJ_EVENT_GFX_SAND_PLUG);
    else
        VarSet(VAR_OBJ_GFX_ID_0 + heap, OBJ_EVENT_MON + stranded[heap]);
}

// The heap a tile of the layout belongs to, or -1
static s32 HeapOfLitterAt(s32 x, s32 y)
{
    s32 nearest = -1, least = 0;
    u32 i;

    if (LakeTileAt(x, y) - LITTER_MARK >= LITTER_KINDS)
        return -1;
    for (i = 0; i < gMapHeader.events->objectEventCount; i++)
    {
        const struct ObjectEventTemplate *object = &gMapHeader.events->objectEvents[i];
        s32 away = abs(object->x - x) + abs(object->y - y);

        if (object->flagId >= FLAG_HIDE_HEAP_1 && object->flagId < FLAG_HIDE_HEAP_1 + SHORE_HEAPS && (nearest < 0 || away < least))
        {
            nearest = object->flagId - FLAG_HIDE_HEAP_1;
            least = away;
        }
    }
    return nearest;
}

static void DrawLitter(void)
{
    const struct MapLayout *layout = gMapHeader.mapLayout;
    s32 x, y;

    for (y = 0; y < layout->height; y++)
    {
        for (x = 0; x < layout->width; x++)
        {
            s32 heap = HeapOfLitterAt(x, y);

            if (heap >= 0)
                MapGridSetMetatileEntryAt(x + MAP_OFFSET, y + MAP_OFFSET, (LakeTileAt(x, y) + (IsHauledOff(heap) ? 0 : LITTER_KINDS)) | GROUND);
        }
    }
}

static struct ObjectEvent *GetHeap(void)
{
    return &gObjectEvents[GetObjectEventIdByLocalIdAndMap(gSpecialVar_LastTalked, gSaveBlock1Ptr->location.mapNum, gSaveBlock1Ptr->location.mapGroup)];
}

static void TurnOnItsBack(bool32 onItsBack)
{
    struct Sprite *sprite = &gSprites[GetHeap()->spriteId];

    sprite->vFlip = onItsBack;
    sprite->y2 = onItsBack ? 6 : 0; // the empty rows over its head are under it now
    SetSpriteOamFlipBits(sprite, sprite->oam.matrixNum & ST_OAM_HFLIP ? TRUE : FALSE, FALSE);
}

// The object the player talks to again, as what it is now
static void ShowAgain(u32 heap)
{
    SetHeapGraphics(heap);
    RemoveObjectEventByLocalIdAndMap(gSpecialVar_LastTalked, gSaveBlock1Ptr->location.mapNum, gSaveBlock1Ptr->location.mapGroup);
    FlagClear(FLAG_HIDE_HEAP_1 + heap);
    TrySpawnObjectEvents(0, 0);
}

// Its name and its cry
static void MeetStranded(u32 heap)
{
    gSpecialVar_0x800A = VarGet(VAR_OBJ_GFX_ID_0 + heap) - OBJ_EVENT_MON;
    StringCopy(gStringVar2, GetSpeciesName(gSpecialVar_0x800A));
    TurnOnItsBack(TRUE);
}

// The scripts' own

// When the player comes to the map: what is left on the bank
void Shore_SetHeaps(void)
{
    u32 i;

    for (i = 0; i < SHORE_HEAPS; i++)
    {
        SetHeapGraphics(i);
        if (IsFreed(i))
            FlagSet(FLAG_HIDE_HEAP_1 + i);
        else
            FlagClear(FLAG_HIDE_HEAP_1 + i);
    }
}

// When the map is loaded
void Shore_OnLoad(void)
{
    VarSet(VAR_SHORE, SHORE_HERE);
    DrawLitter();
}

// VAR_0x8008: which heap the player talks to; VAR_RESULT: whether only what is buried under it is left
void Shore_GetHeap(void)
{
    gSpecialVar_0x8008 = GetObjectEventTemplateByLocalIdAndMap(gSpecialVar_LastTalked, gSaveBlock1Ptr->location.mapNum, gSaveBlock1Ptr->location.mapGroup)->flagId - FLAG_HIDE_HEAP_1;
    gSpecialVar_Result = IsHauledOff(gSpecialVar_0x8008);
}

// VAR_RESULT: whether the Pokemon under the trash is buried; if not, it lies there on its back
void Shore_HaulOff(void)
{
    VarSet(VAR_TRASH_HAULED, VarGet(VAR_TRASH_HAULED) | (1 << gSpecialVar_0x8008));
    ShowAgain(gSpecialVar_0x8008);
    DrawLitter();
    DrawWholeMapView();
    gSpecialVar_Result = IsBuried(gSpecialVar_0x8008);
    if (!gSpecialVar_Result)
        MeetStranded(gSpecialVar_0x8008);
}

void Shore_DigOut(void)
{
    VarSet(VAR_STRANDED_FREED, VarGet(VAR_STRANDED_FREED) | (1 << gSpecialVar_0x8008));
    ShowAgain(gSpecialVar_0x8008);
    MeetStranded(gSpecialVar_0x8008);
}

// It is on its feet again. VAR_RESULT: the way to the water beside it
void Shore_TurnOver(void)
{
    static const u8 directions[] = {DIR_NORTH, DIR_SOUTH, DIR_WEST, DIR_EAST};
    struct ObjectEvent *stranded = GetHeap();
    u32 i;

    TurnOnItsBack(FALSE);
    gSpecialVar_Result = DIR_SOUTH;
    for (i = 0; i < ARRAY_COUNT(directions); i++)
    {
        s16 x = stranded->currentCoords.x, y = stranded->currentCoords.y;

        MoveCoords(directions[i], &x, &y);
        if (MapGridGetElevationAt(x, y) == 1 && !MapGridGetCollisionAt(x, y))
            gSpecialVar_Result = directions[i];
    }
}

// VAR_RESULT: how many are left
void Shore_SetFree(void)
{
    u32 i;

    VarSet(VAR_STRANDED_FREED, VarGet(VAR_STRANDED_FREED) | (1 << gSpecialVar_0x8008));
    gSpecialVar_Result = 0;
    for (i = 0; i < SHORE_HEAPS; i++)
        gSpecialVar_Result += !IsFreed(i);
}

// The river full of trash (F1): pots, crates and boxes float in it, two to a pile. The player rides the helper out and fishes the piles out one by one. A Pokemon
// that lives off the trash hides in whichever is last, and fights for it; once it is beaten or caught the river is clean. If the player runs, it stays.
static bool32 IsFishedOut(u32 pile)
{
    return WildZone_IsMapRestored() || (IsTaskStarted() && (VarGet(VAR_PILES_CLEARED) >> pile) & 1);
}

static bool32 IsInPile(const struct ObjectEventTemplate *object, u32 pile)
{
    return object->flagId == FLAG_HIDE_PILE_1 + pile;
}

// How many are left
static u32 CountPiles(void)
{
    u32 i, left = 0;

    for (i = 0; i < gMapHeader.events->objectEventCount; i++)
    {
        u32 pile = gMapHeader.events->objectEvents[i].flagId - FLAG_HIDE_PILE_1;

        if (pile < RIVER_PILES && !IsFishedOut(pile))
            left |= 1 << pile;
    }
    for (i = 0; left != 0; left &= left - 1)
        i++;
    return i;
}

static void ShowPileAs(u32 pile, u32 graphicsId)
{
    VarSet(VAR_OBJ_GFX_ID_0 + pile, graphicsId);
}

static u32 TrashOfPile(u32 pile)
{
    return OBJ_EVENT_GFX_FLOATING_POT + pile % 3;
}

static void RemovePile(u32 pile)
{
    u32 i;

    for (i = 0; i < gMapHeader.events->objectEventCount; i++)
    {
        const struct ObjectEventTemplate *object = &gMapHeader.events->objectEvents[i];

        if (IsInPile(object, pile))
            RemoveObjectEventByLocalIdAndMap(object->localId, gSaveBlock1Ptr->location.mapNum, gSaveBlock1Ptr->location.mapGroup);
    }
    FlagSet(FLAG_HIDE_PILE_1 + pile);
}

// A pile's first object is another thing now
static void ChangePile(u32 pile, u32 graphicsId)
{
    u32 i;

    ShowPileAs(pile, graphicsId);
    for (i = 0; i < gMapHeader.events->objectEventCount; i++)
    {
        const struct ObjectEventTemplate *object = &gMapHeader.events->objectEvents[i];

        if (IsInPile(object, pile))
        {
            RemoveObjectEventByLocalIdAndMap(object->localId, gSaveBlock1Ptr->location.mapNum, gSaveBlock1Ptr->location.mapGroup);
            break;
        }
    }
    FlagClear(FLAG_HIDE_PILE_1 + pile);
    TrySpawnObjectEvents(0, 0);
}

static struct Pokemon *FindHelperEvenFainted(void)
{
    u32 i;

    for (i = 0; i < PARTY_SIZE; i++)
    {
        if (GetMonData(&gParties[B_TRAINER_PLAYER][i], MON_DATA_TASK_HELPER))
            return &gParties[B_TRAINER_PLAYER][i];
    }
    return NULL;
}

// The scripts' own

// When the player comes to the map: what still floats
void River_SetPiles(void)
{
    u32 i;

    for (i = 0; i < RIVER_PILES; i++)
    {
        ShowPileAs(i, TrashOfPile(i));
        if (IsFishedOut(i))
            FlagSet(FLAG_HIDE_PILE_1 + i);
        else
            FlagClear(FLAG_HIDE_PILE_1 + i);
    }
}

// When the map is loaded
void River_OnLoad(void)
{
    VarSet(VAR_RIVER, RIVER_HERE);
}

// VAR_0x8008: which pile the player is at; VAR_RESULT: whether it is the last one
void River_GetPile(void)
{
    gSpecialVar_0x8008 = GetObjectEventTemplateByLocalIdAndMap(gSpecialVar_LastTalked, gSaveBlock1Ptr->location.mapNum, gSaveBlock1Ptr->location.mapGroup)->flagId - FLAG_HIDE_PILE_1;
    gSpecialVar_Result = CountPiles() == 1;
}

// STR_VAR_2: how many piles are left
void River_FishOut(void)
{
    VarSet(VAR_PILES_CLEARED, VarGet(VAR_PILES_CLEARED) | (1 << gSpecialVar_0x8008));
    RemovePile(gSpecialVar_0x8008);
    ConvertIntToDecimalStringN(gStringVar2, CountPiles(), STR_CONV_MODE_LEFT_ALIGN, 1);
}

// Who hides in the last pile comes up: one that lives here and is in the role, before anybody else. VAR_0x800A and STR_VAR_2: its species. It is as strong as the helper
void River_Troublemaker(void)
{
    struct Pokemon *helper = RestorationTask_GetHelper();
    u16 chosen[1];

    ChooseSwimmers(chosen, 1, FALSE, sTroublemakers, ARRAY_COUNT(sTroublemakers), SPECIES_NONE);
    if (chosen[0] == SPECIES_NONE && ChooseNewcomers(chosen, 1, sTroublemakers, ARRAY_COUNT(sTroublemakers), FALSE) == 0)
        chosen[0] = SPECIES_GRIMER;
    gSpecialVar_0x800A = chosen[0];
    StringCopy(gStringVar2, GetSpeciesName(chosen[0]));
    ChangePile(gSpecialVar_0x8008, OBJ_EVENT_MON + chosen[0]);
    CreateScriptedWildMon(chosen[0], helper == NULL ? 5 : GetMonData(helper, MON_DATA_LEVEL), ITEM_NONE);
}

// VAR_RESULT: whether the river is rid of it. The helper stays up to carry the player back, even if it fainted
void River_AfterBattle(void)
{
    struct Pokemon *helper = FindHelperEvenFainted();
    u32 hp = 1;

    if (helper != NULL && GetMonData(helper, MON_DATA_HP) == 0)
        SetMonData(helper, MON_DATA_HP, &hp);
    gSpecialVar_Result = gBattleOutcome != B_OUTCOME_RAN;
    if (gSpecialVar_Result)
        River_FishOut();
    else
        ChangePile(gSpecialVar_0x8008, TrashOfPile(gSpecialVar_0x8008));
}

// The lost net (M2), for the open ocean: a big fishing net drifts about with a Pokemon caught in the middle. The player rides up to it, and the helper bites through
// it part by part: three by three of them, the middle one last. There may be no land about, so the player can change over to the helper on the water. The layout
// holds the lake's mark for clear water under a net, and the map's load script draws the net on what is left of it.
#define NET_SIDE 3
#define NET_MIDDLE (NET_SIDE * NET_SIDE / 2)

static bool32 IsCut(u32 part)
{
    return WildZone_IsMapRestored() || (IsTaskStarted() && (VarGet(VAR_NET_CUT) >> part) & 1);
}

// The box round the net, in tiles of the layout
static struct Lot GetNet(void)
{
    const struct MapLayout *layout = gMapHeader.mapLayout;
    s32 x, y, left = layout->width, top = layout->height, right = -1, bottom = -1;

    for (y = 0; y < layout->height; y++)
    {
        for (x = 0; x < layout->width; x++)
        {
            if (WaterTileAt(x, y) != NET_MARK)
                continue;
            left = min(left, x);
            top = min(top, y);
            right = max(right, x);
            bottom = max(bottom, y);
        }
    }
    return (struct Lot) {left, top, right - left + 1, bottom - top + 1};
}

// The part of the net a tile belongs to, or -1
static s32 NetPartAt(const struct Lot *net, s32 x, s32 y)
{
    if (WaterTileAt(x, y) != NET_MARK)
        return -1;
    return (y - net->top) * NET_SIDE / net->height * NET_SIDE + (x - net->left) * NET_SIDE / net->width;
}

static void DrawNet(void)
{
    struct Lot net = GetNet();
    s32 x, y;

    for (y = net.top; y < net.top + net.height; y++)
    {
        for (x = net.left; x < net.left + net.width; x++)
        {
            s32 part = NetPartAt(&net, x, y);
            u32 mark = LakeTileAt(x, y);

            if (part >= 0)
                MapGridSetMetatileEntryAt(x + MAP_OFFSET, y + MAP_OFFSET, IsCut(part) ? mark | ON_WATER : (mark == NET_MARK ? NET_TILE : SEA_NET_TILE) | ON_WATER | MAPGRID_IMPASSABLE);
        }
    }
}

static const u8 *GetNetScriptAt(s32 x, s32 y)
{
    struct Lot net = GetNet();
    s32 part = NetPartAt(&net, x - MAP_OFFSET, y - MAP_OFFSET);

    if (part < 0 || IsCut(part))
        return NULL;
    gSpecialVar_0x8008 = part;
    return Ocean_EventScript_Net;
}

static u32 ChooseTangled(void)
{
    u16 chosen[1];

    ChooseSwimmers(chosen, 1, TRUE, sTangledSwimmers, ARRAY_COUNT(sTangledSwimmers), SPECIES_MANTINE);
    return chosen[0];
}

// The scripts' own

// When the player comes to the map: who is caught in the net
void Ocean_SetTangled(void)
{
    VarSet(VAR_OBJ_GFX_ID_0, OBJ_EVENT_MON + ChooseTangled());
    if (IsCut(NET_MIDDLE))
        FlagSet(FLAG_HIDE_NEWCOMER_1);
    else
        FlagClear(FLAG_HIDE_NEWCOMER_1);
}

// When the map is loaded
void Ocean_OnLoad(void)
{
    VarSet(VAR_OCEAN, OCEAN_HERE);
    DrawNet();
}

// A player who is on the water already changes over to the helper
void Ocean_ChangeRide(void)
{
#if __has_include("surf_mons.h")
    struct ObjectEvent *player = &gObjectEvents[gPlayerAvatar.objectEventId];

    if (!RestorationTask_IsChasing())
        return;
    SetSurfMon(RestorationTask_GetHelper() - gParties[B_TRAINER_PLAYER]);
    DestroySprite(&gSprites[player->fieldEffectSpriteId]);
    FreeSurfMonGraphics();
    gFieldEffectArguments[0] = player->currentCoords.x;
    gFieldEffectArguments[1] = player->currentCoords.y;
    gFieldEffectArguments[2] = gPlayerAvatar.objectEventId;
    player->fieldEffectSpriteId = FieldEffectStart(FLDEFF_SURF_BLOB);
    SetSurfBlob_BobState(player->fieldEffectSpriteId, BOB_PLAYER_AND_MON);
#endif
}

// VAR_0x8008: the part of the net the player faces. VAR_RESULT: whether it is the middle one while others are left
void Ocean_IsTight(void)
{
    u32 i;

    gSpecialVar_Result = FALSE;
    for (i = 0; i < NET_SIDE * NET_SIDE; i++)
        gSpecialVar_Result |= gSpecialVar_0x8008 == NET_MIDDLE && i != NET_MIDDLE && !IsCut(i);
}

// VAR_RESULT: whether that was the last part; then VAR_0x800A and STR_VAR_2 are the species of who was in it, and VAR_LAST_TALKED is its object
void Ocean_CutNet(void)
{
    u32 i;

    VarSet(VAR_NET_CUT, VarGet(VAR_NET_CUT) | (1 << gSpecialVar_0x8008));
    DrawNet();
    DrawWholeMapView();
    gSpecialVar_Result = gSpecialVar_0x8008 == NET_MIDDLE;
    if (!gSpecialVar_Result)
        return;
    gSpecialVar_0x800A = VarGet(VAR_OBJ_GFX_ID_0) - OBJ_EVENT_MON;
    StringCopy(gStringVar2, GetSpeciesName(gSpecialVar_0x800A));
    for (i = 0; i < gMapHeader.events->objectEventCount; i++)
    {
        if (gMapHeader.events->objectEvents[i].flagId == FLAG_HIDE_NEWCOMER_1)
            gSpecialVar_LastTalked = gMapHeader.events->objectEvents[i].localId;
    }
}

// It swims off, away from the player
void Ocean_SwimOff(void)
{
    ScriptMovement_StartObjectMovementScript(gSpecialVar_LastTalked, gSaveBlock1Ptr->location.mapNum, gSaveBlock1Ptr->location.mapGroup, sSwims[GetPlayerFacingDirection()]);
}

// The lost traps (M3), for the deep sea floor: rusted traps lie about in the dark, each with a Pokemon stuck in it. Nobody lives down there to ask for help, so the
// first trap the player looks at starts the task. The helper swims along and tells where the next one is; each one it wrenches open leaves a clump of seaweed, and the
// mud settles a little. The layout holds the seaweed, and the map's load script draws bare sand round every trap that is still shut.
static bool32 IsOpened(u32 trap)
{
    return WildZone_IsMapRestored() || (IsTaskStarted() && (VarGet(VAR_TRAPS_OPENED) >> trap) & 1);
}

// The trap an object is part of, or MAX_TRAPS: each is two objects with one flag, the trap and who is in it
static u32 TrapOf(const struct ObjectEventTemplate *object)
{
    u32 trap = object->flagId - FLAG_HIDE_TRAP_1;

    return min(trap, MAX_TRAPS);
}

static bool32 IsShutTrap(const struct ObjectEventTemplate *object)
{
    return object->graphicsId == OBJ_EVENT_GFX_LOST_TRAP && TrapOf(object) < MAX_TRAPS && !IsOpened(TrapOf(object));
}

static u32 CountShutTraps(void)
{
    u32 i, left = 0;

    for (i = 0; i < gMapHeader.events->objectEventCount; i++)
        left += IsShutTrap(&gMapHeader.events->objectEvents[i]);
    return left;
}

// The dark sand of the tileset a clump of seaweed belongs to: Emerald's own sea floor, or the coral reef
static u32 SandUnder(u32 weed)
{
    return weed == REEF_WEED ? REEF_SAND : SEA_FLOOR_SAND;
}

static void DrawSeaweed(void)
{
    const struct MapLayout *layout = gMapHeader.mapLayout;
    u32 i;
    s32 x, y;

    for (i = 0; i < gMapHeader.events->objectEventCount; i++)
    {
        const struct ObjectEventTemplate *object = &gMapHeader.events->objectEvents[i];

        if (object->graphicsId != OBJ_EVENT_GFX_LOST_TRAP)
            continue;
        for (y = object->y - 1; y <= object->y + 1; y++)
        {
            for (x = object->x - 1; x <= object->x + 1; x++)
            {
                u32 weed = layout->map[x + layout->width * y] & MAPGRID_METATILE_ID_MASK;

                MapGridSetMetatileEntryAt(x + MAP_OFFSET, y + MAP_OFFSET, (IsShutTrap(object) ? SandUnder(weed) : weed) | GROUND);
            }
        }
    }
}

// A Pokemon that can dive keeps beside a diver, where the others stay in their balls
bool32 RestorationTask_SwimsAlong(void)
{
    struct Pokemon *mon;

    if (gMapHeader.mapType != MAP_TYPE_UNDERWATER)
        return FALSE;
    mon = RestorationTask_GetFollower();
    return mon != NULL && IsInRole(GetMonData(mon, MON_DATA_SPECIES), sDivePartners, ARRAY_COUNT(sDivePartners));
}

// STR_VAR_2: which way that is, on the map
static void BufferWay(s32 dx, s32 dy)
{
    static const u8 *const sWays[3][3] =
    {
        {COMPOUND_STRING("northwest"), COMPOUND_STRING("north"), COMPOUND_STRING("northeast")},
        {COMPOUND_STRING("west"), COMPOUND_STRING("right here"), COMPOUND_STRING("east")},
        {COMPOUND_STRING("southwest"), COMPOUND_STRING("south"), COMPOUND_STRING("southeast")},
    };
    // straight one way unless it is at least half as far the other way too
    s32 x = 2 * abs(dx) < abs(dy) || dx == 0 ? 0 : dx < 0 ? -1 : 1, y = 2 * abs(dy) < abs(dx) || dy == 0 ? 0 : dy < 0 ? -1 : 1;

    StringCopy(gStringVar2, sWays[y + 1][x + 1]);
}

// STR_VAR_2: which way the nearest of some objects of the map is from the player
static void PointToNearest(bool32 (*isLeft)(const struct ObjectEventTemplate *))
{
    const struct ObjectEvent *player = &gObjectEvents[gPlayerAvatar.objectEventId];
    s32 nearest = -1, x = 0, y = 0;
    u32 i;

    for (i = 0; i < gMapHeader.events->objectEventCount; i++)
    {
        const struct ObjectEventTemplate *object = &gMapHeader.events->objectEvents[i];
        s32 dx = object->x + MAP_OFFSET - player->currentCoords.x, dy = object->y + MAP_OFFSET - player->currentCoords.y;

        if (!isLeft(object) || (nearest >= 0 && dx * dx + dy * dy >= nearest))
            continue;
        nearest = dx * dx + dy * dy;
        x = dx;
        y = dy;
    }
    BufferWay(x, y);
}

const u8 *RestorationTask_GetFollowerScript(const u8 *script)
{
    if (!(HasLostTraps() || HasHeath() || HasGrove() || HasPools() || HasNests()) || RestorationTask_GetHelper() == NULL)
        return script;
    if (HasNests())
        return Nests_EventScript_AskHelper;
    if (HasGrove())
        return Grove_EventScript_AskHelper;
    if (HasPools())
        return Pools_EventScript_AskHelper;
    return HasHeath() ? Heath_EventScript_AskHelper : SeaFloor_EventScript_AskHelper;
}

// The scripts' own

// When the player comes to the map: who is in the traps, which are open, and how far one can see
void SeaFloor_SetTraps(void)
{
    u16 chosen[MAX_TRAPS];
    u32 i;

    ChooseSwimmers(chosen, MAX_TRAPS, FALSE, sTidePoolSettlers, ARRAY_COUNT(sTidePoolSettlers), SPECIES_STARYU);
    for (i = 0; i < MAX_TRAPS; i++)
    {
        VarSet(VAR_OBJ_GFX_ID_0 + i, OBJ_EVENT_MON + chosen[i]);
        if (IsOpened(i))
            FlagSet(FLAG_HIDE_TRAP_1 + i);
        else
            FlagClear(FLAG_HIDE_TRAP_1 + i);
    }
    SetFlashLevel(CountShutTraps());
}

// When the map is loaded
void SeaFloor_OnLoad(void)
{
    VarSet(VAR_SEA_FLOOR, SEA_FLOOR_HERE);
    DrawSeaweed();
}

// STR_VAR_2: which way the nearest shut trap is from the player
void SeaFloor_FeelAround(void)
{
    PointToNearest(IsShutTrap);
}

// The trap the player looks at comes open. VAR_0x800A and STR_VAR_2: the species of who was in it; VAR_LAST_TALKED is its object. VAR_RESULT: whether it was the last
void SeaFloor_OpenTrap(void)
{
    u32 i, trap = TrapOf(GetObjectEventTemplateByLocalIdAndMap(gSpecialVar_LastTalked, gSaveBlock1Ptr->location.mapNum, gSaveBlock1Ptr->location.mapGroup));

    VarSet(VAR_TRAPS_OPENED, VarGet(VAR_TRAPS_OPENED) | (1 << trap));
    gSpecialVar_0x800A = VarGet(VAR_OBJ_GFX_ID_0 + trap) - OBJ_EVENT_MON;
    StringCopy(gStringVar2, GetSpeciesName(gSpecialVar_0x800A));
    for (i = 0; i < gMapHeader.events->objectEventCount; i++)
    {
        const struct ObjectEventTemplate *object = &gMapHeader.events->objectEvents[i];

        if (TrapOf(object) != trap)
            continue;
        if (object->graphicsId == OBJ_EVENT_GFX_LOST_TRAP)
            RemoveObjectEventByLocalIdAndMap(object->localId, gSaveBlock1Ptr->location.mapNum, gSaveBlock1Ptr->location.mapGroup);
        else
            gSpecialVar_LastTalked = object->localId;
    }
    gSpecialVar_Result = CountShutTraps() == 0;
}

// Seaweed grows where the trap was
void SeaFloor_Grow(void)
{
    DrawSeaweed();
    DrawWholeMapView();
}

// The mud settles; the script waits for it
void SeaFloor_Settle(void)
{
    AnimateFlash(CountShutTraps());
}

// The same for the save, and for coming back from a battle or the bag
void SeaFloor_StaySettled(void)
{
    SetFlashLevel(CountShutTraps());
}

// The buried seeds (T3), for shrublands and rocky ground: a patch where nothing grows any more, and the seeds that used to blow there lie buried here and there on the
// map. The helper tells where the next mound is and digs it up, and each handful of seeds the player gets out of it plants one bed of the patch. The layout holds the
// flowering heath, and the map's load script draws the parking lot's soil over every bed that isn't planted yet.
#define HEATH_FIRST 0x39E
#define HEATH_COUNT 2

// The box round some metatiles of the layout
static struct Lot GetBoxOf(u32 first, u32 count)
{
    const struct MapLayout *layout = gMapHeader.mapLayout;
    s32 x, y, left = layout->width, top = layout->height, right = -1, bottom = -1;

    for (y = 0; y < layout->height; y++)
    {
        for (x = 0; x < layout->width; x++)
        {
            u32 tile = layout->map[x + layout->width * y] & MAPGRID_METATILE_ID_MASK;

            if (tile < first || tile >= first + count)
                continue;
            left = min(left, x);
            top = min(top, y);
            right = max(right, x);
            bottom = max(bottom, y);
        }
    }
    return (struct Lot) {left, top, right - left + 1, bottom - top + 1};
}

static struct Lot GetHeath(void)
{
    return GetBoxOf(HEATH_FIRST, HEATH_COUNT);
}

static bool32 IsBedPlanted(u32 bed)
{
    return WildZone_IsMapRestored() || (IsTaskStarted() && (VarGet(VAR_BEDS_PLANTED) >> bed) & 1);
}

static bool32 IsMoundDug(u32 mound)
{
    return WildZone_IsMapRestored() || (IsTaskStarted() && (VarGet(VAR_MOUNDS_DUG) >> mound) & 1);
}

static bool32 IsMound(const struct ObjectEventTemplate *object)
{
    return object->graphicsId == OBJ_EVENT_GFX_SEED_MOUND && !IsMoundDug(object->flagId - FLAG_HIDE_MOUND_1);
}

// Returns the beds that are still bare
static u32 DrawHeath(void)
{
    struct Lot heath = GetHeath();
    u32 bare = 0;
    s32 x, y;

    for (y = heath.top; y < heath.top + heath.height; y++)
    {
        for (x = heath.left; x < heath.left + heath.width; x++)
        {
            s32 bed = SquareAt(&heath, x, y);
            u32 tile = gMapHeader.mapLayout->map[x + gMapHeader.mapLayout->width * y] & MAPGRID_METATILE_ID_MASK;

            if (!IsBedPlanted(bed))
            {
                bare |= 1 << bed;
                tile = LotTile(&heath, x, y, SQUARE_SOIL);
            }
            MapGridSetMetatileEntryAt(x + MAP_OFFSET, y + MAP_OFFSET, tile | GROUND);
        }
    }
    return bare;
}

static const u8 *GetHeathScriptAt(s32 x, s32 y)
{
    struct Lot heath = GetHeath();
    s32 bed = SquareAt(&heath, x - MAP_OFFSET, y - MAP_OFFSET);

    if (bed < 0 || IsBedPlanted(bed))
        return NULL;
    gSpecialVar_0x8008 = bed;
    return Heath_EventScript_BareGround;
}

// The scripts' own

// When the player comes to the map: which mounds are left
void Heath_SetMounds(void)
{
    u32 i;

    for (i = 0; i < MAX_MOUNDS; i++)
    {
        if (IsMoundDug(i))
            FlagSet(FLAG_HIDE_MOUND_1 + i);
        else
            FlagClear(FLAG_HIDE_MOUND_1 + i);
    }
}

// When the map is loaded
void Heath_OnLoad(void)
{
    VarSet(VAR_HEATH, HEATH_HERE);
    DrawHeath();
}

// VAR_RESULT: whether any mound is left; STR_VAR_2: which way the nearest is from the player
void Heath_SniffAround(void)
{
    u32 i;

    gSpecialVar_Result = FALSE;
    for (i = 0; i < gMapHeader.events->objectEventCount; i++)
        gSpecialVar_Result |= IsMound(&gMapHeader.events->objectEvents[i]);
    PointToNearest(IsMound);
}

// The mound the player looks at is gone, and its seeds are the player's
void Heath_DigUp(void)
{
    const struct ObjectEventTemplate *mound = GetObjectEventTemplateByLocalIdAndMap(gSpecialVar_LastTalked, gSaveBlock1Ptr->location.mapNum, gSaveBlock1Ptr->location.mapGroup);

    VarSet(VAR_MOUNDS_DUG, VarGet(VAR_MOUNDS_DUG) | (1 << (mound->flagId - FLAG_HIDE_MOUND_1)));
}

// VAR_RESULT: the handfuls of seeds the player has
void Heath_CountSeeds(void)
{
    u32 i;

    gSpecialVar_Result = 0;
    for (i = 0; i < MAX_MOUNDS; i++)
        gSpecialVar_Result += IsTaskStarted() ? IsMoundDug(i) - IsBedPlanted(i) : 0;
}

// VAR_0x8008: the bed. VAR_RESULT: the beds that are left
void Heath_Plant(void)
{
    VarSet(VAR_BEDS_PLANTED, VarGet(VAR_BEDS_PLANTED) | (1 << gSpecialVar_0x8008));
    gSpecialVar_Result = DrawHeath();
    DrawWholeMapView();
}

// The drained marsh (TF1), for swamps and marshes: plots of it have dried out to bare dirt, each with a drainage ditch and a log above it. The helper rolls the log down
// into the ditch, and the water comes back. The mudflat of a tidal marsh (MFT1) is made of such plots too, with the hole of a muncher in each. The layout holds the wet marsh, tall grass round a pool, and the map's load script draws dirt over every plot that is
// still dry, with an edge on the grass round it. Keep the plots' shapes like the ones in overworld/solver/marshes.js.
#define DRY_DIRT    268 // General's, the middle of three by three with these round it
#define POOL_FIRST  200 // General's too
#define POOL_LAST   218
#define DITCH_FIRST 0x39B // the left end, the middle, the right end
#define DITCH_DOWN  2 // from the log
struct Plot {s8 left, up, right, down;}; // from the log, or the hole
static const struct Plot sDitchPlot = {-1, -1, 2, 4};
static const struct Plot sHolePlot = {-1, -2, 1, 2};

static bool32 IsPlugged(u32 plot)
{
    return WildZone_IsMapRestored() || (IsTaskStarted() && (VarGet(VAR_DITCHES_PLUGGED) >> plot) & 1);
}

static const struct Plot *GetPlotShape(void)
{
    return HasMudflat() ? &sHolePlot : &sDitchPlot;
}

static bool32 IsLog(const struct ObjectEventTemplate *object)
{
    if (HasMudflat())
        return object->graphicsId >= OBJ_EVENT_GFX_VAR_0 && object->graphicsId < OBJ_EVENT_GFX_VAR_0 + MAX_HOLES;
    return object->graphicsId == OBJ_EVENT_GFX_MARSH_LOG;
}

// The log of the dry plot a tile of the layout belongs to, or NULL
static const struct ObjectEventTemplate *GetDryPlot(s32 x, s32 y)
{
    const struct Plot *plot = GetPlotShape();
    u32 i;

    for (i = 0; i < gMapHeader.events->objectEventCount; i++)
    {
        const struct ObjectEventTemplate *log = &gMapHeader.events->objectEvents[i];

        if (IsLog(log) && !IsPlugged(log->flagId - FLAG_HIDE_LOG_1)
         && x >= log->x + plot->left && x <= log->x + plot->right && y >= log->y + plot->up && y <= log->y + plot->down)
            return log;
    }
    return NULL;
}

// General's dirt on the grass beside a dry plot: 0 where there is none. Plots lie side by side or well apart, so one side or one corner of a tile has it
static u32 DirtEdge(s32 x, s32 y)
{
    static const struct {s8 x, y; u16 tile;} sSides[] =
    {
        {0, 1, 260}, {0, -1, 276}, {1, 0, 267}, {-1, 0, 269},
        {1, 1, 259}, {-1, 1, 261}, {1, -1, 275}, {-1, -1, 277},
    };
    u32 i;

    for (i = 0; i < ARRAY_COUNT(sSides); i++)
    {
        if (GetDryPlot(x + sSides[i].x, y + sSides[i].y) != NULL)
            return sSides[i].tile;
    }
    return 0;
}

static void DrawMarsh(void)
{
    const struct Plot *plot = GetPlotShape();
    u32 i;
    s32 x, y;

    for (i = 0; i < gMapHeader.events->objectEventCount; i++)
    {
        const struct ObjectEventTemplate *log = &gMapHeader.events->objectEvents[i];

        if (!IsLog(log))
            continue;
        for (y = log->y + plot->up - 1; y <= log->y + plot->down + 1; y++)
        {
            for (x = log->x + plot->left - 1; x <= log->x + plot->right + 1; x++)
            {
                const struct ObjectEventTemplate *dry = GetDryPlot(x, y);
                u32 tile = gMapHeader.mapLayout->map[x + gMapHeader.mapLayout->width * y] & MAPGRID_METATILE_ID_MASK, edge = DirtEdge(x, y);

                if (dry != NULL && HasMarsh() && y == dry->y + DITCH_DOWN && abs(x - dry->x) <= 1)
                    tile = (DITCH_FIRST + 1 + x - dry->x) | MAPGRID_IMPASSABLE;
                else if (dry != NULL)
                    tile = DRY_DIRT;
                else if (edge != 0 && (tile < POOL_FIRST || tile > POOL_LAST)) // a pool has a bank of its own
                    tile = edge;
                MapGridSetMetatileEntryAt(x + MAP_OFFSET, y + MAP_OFFSET, tile | GROUND);
            }
        }
    }
}

// The scripts' own

// When the player comes to the map: which logs are left
void Marsh_SetLogs(void)
{
    u32 i;

    for (i = 0; i < MAX_PLOTS; i++)
    {
        if (IsPlugged(i))
            FlagSet(FLAG_HIDE_LOG_1 + i);
        else
            FlagClear(FLAG_HIDE_LOG_1 + i);
    }
}

// When the map is loaded
void Marsh_OnLoad(void)
{
    VarSet(VAR_MARSH, MARSH_HERE);
    DrawMarsh();
}

// The log the player looks at is in its ditch. VAR_RESULT: the plots that are still dry
void Marsh_Plug(void)
{
    const struct ObjectEventTemplate *log = GetObjectEventTemplateByLocalIdAndMap(gSpecialVar_LastTalked, gSaveBlock1Ptr->location.mapNum, gSaveBlock1Ptr->location.mapGroup);
    u32 i;

    VarSet(VAR_DITCHES_PLUGGED, VarGet(VAR_DITCHES_PLUGGED) | (1 << (log->flagId - FLAG_HIDE_LOG_1)));
    DrawMarsh();
    DrawWholeMapView();
    gSpecialVar_Result = 0;
    for (i = 0; i < gMapHeader.events->objectEventCount; i++)
    {
        log = &gMapHeader.events->objectEvents[i];
        gSpecialVar_Result += IsLog(log) && !IsPlugged(log->flagId - FLAG_HIDE_LOG_1);
    }
}

// The bare mudflat (MFT1), for tidal marshes and mangroves: munchers have eaten plots of the marsh bare and sit in holes in the mud. The helper hoses them out one by one,
// and the grass grows back over each plot. Whoever is in the last hole is the biggest, and fights; once it is beaten or caught the marsh is green. If the player runs, it goes
// back into its hole. A hole's object is the hole, and then who comes out of it, like the river's last pile.
static u32 CountHoles(void)
{
    u32 i, left = 0;

    for (i = 0; i < gMapHeader.events->objectEventCount; i++)
    {
        const struct ObjectEventTemplate *hole = &gMapHeader.events->objectEvents[i];

        left += IsLog(hole) && !IsPlugged(hole->flagId - FLAG_HIDE_PILE_1);
    }
    return left;
}

// The scripts' own

// When the player comes to the map: which holes are left
void Flat_SetHoles(void)
{
    u32 i;

    for (i = 0; i < MAX_HOLES; i++)
    {
        ShowPileAs(i, OBJ_EVENT_GFX_MARSH_HOLE);
        if (IsPlugged(i))
            FlagSet(FLAG_HIDE_PILE_1 + i);
        else
            FlagClear(FLAG_HIDE_PILE_1 + i);
    }
}

// When the map is loaded
void Flat_OnLoad(void)
{
    VarSet(VAR_FLAT, FLAT_HERE);
    DrawMarsh();
}

// Who is in the hole the player looks at comes out: one that lives here and is in the role, before anybody else. VAR_0x8008: the hole. VAR_0x800A and STR_VAR_2: the
// species. VAR_RESULT: whether it is the last one, which is ready to fight then, and a little stronger than the helper
void Flat_FlushOut(void)
{
    struct Pokemon *helper = RestorationTask_GetHelper();
    u16 chosen[MAX_HOLES];
    u32 i, level = helper == NULL ? 5 : GetMonData(helper, MON_DATA_LEVEL) + 2;

    gSpecialVar_0x8008 = GetObjectEventTemplateByLocalIdAndMap(gSpecialVar_LastTalked, gSaveBlock1Ptr->location.mapNum, gSaveBlock1Ptr->location.mapGroup)->flagId - FLAG_HIDE_PILE_1;
    ChooseSwimmers(chosen, MAX_HOLES, FALSE, sMarshMunchers, ARRAY_COUNT(sMarshMunchers), SPECIES_NONE);
    if (chosen[0] == SPECIES_NONE && ChooseNewcomers(chosen, MAX_HOLES, sMarshMunchers, ARRAY_COUNT(sMarshMunchers), FALSE) == 0)
    {
        for (i = 0; i < MAX_HOLES; i++)
            chosen[i] = SPECIES_KRABBY;
    }
    gSpecialVar_0x800A = chosen[gSpecialVar_0x8008];
    StringCopy(gStringVar2, GetSpeciesName(gSpecialVar_0x800A));
    ChangePile(gSpecialVar_0x8008, OBJ_EVENT_MON + gSpecialVar_0x800A);
    gSpecialVar_Result = CountHoles() == 1;
    if (gSpecialVar_Result)
        CreateScriptedWildMon(gSpecialVar_0x800A, min(level, MAX_LEVEL), ITEM_NONE);
}

// It is gone, and the grass is back over its plot
void Flat_TurnGreen(void)
{
    VarSet(VAR_HOLES_FLUSHED, VarGet(VAR_HOLES_FLUSHED) | (1 << gSpecialVar_0x8008));
    RemovePile(gSpecialVar_0x8008);
    DrawMarsh();
    DrawWholeMapView();
}

// VAR_RESULT: whether the marsh is rid of the biggest. The helper stays up for its thanks, even if it fainted
void Flat_AfterBattle(void)
{
    struct Pokemon *helper = FindHelperEvenFainted();
    u32 hp = 1;

    if (helper != NULL && GetMonData(helper, MON_DATA_HP) == 0)
        SetMonData(helper, MON_DATA_HP, &hp);
    gSpecialVar_Result = gBattleOutcome != B_OUTCOME_RAN;
    if (gSpecialVar_Result)
        Flat_TurnGreen();
    else
        ChangePile(gSpecialVar_0x8008, OBJ_EVENT_GFX_MARSH_HOLE);
}

// The bare clearing (T1), for tropical forests: a sapling comes up on every tile the helper steps on while it walks behind the player, so the player leads it all over the
// clearing. The layout holds the young trees on grass, and the map's load script draws the marsh's dirt over them until every tile has its sapling.
#define YOUNG_FIRST   0x399 // on grass
#define YOUNG_COUNT   2
#define SAPLING_FIRST 0x397 // the same on dirt
#define MAX_SAPLINGS  32

static struct Lot GetGrove(void)
{
    return GetBoxOf(YOUNG_FIRST, YOUNG_COUNT);
}

static bool32 HasSapling(u32 tile)
{
    return WildZone_IsMapRestored() || (IsTaskStarted() && (VarGet(tile < 16 ? VAR_SAPLINGS_1 : VAR_SAPLINGS_2) >> tile % 16) & 1);
}

static u32 CountBareTiles(const struct Lot *grove)
{
    u32 i, left = 0;

    for (i = 0; i < grove->width * grove->height && i < MAX_SAPLINGS; i++)
        left += !HasSapling(i);
    return left;
}

// What a tile in or beside the clearing looks like before it is all grown
static u32 GroveTile(const struct Lot *grove, s32 x, s32 y)
{
    static const u16 sDirt[3][3] = {{259, 260, 261}, {267, DRY_DIRT, 269}, {275, 276, 277}}; // General's
    s32 across = x < grove->left ? 0 : x < grove->left + grove->width ? 1 : 2, down = y < grove->top ? 0 : y < grove->top + grove->height ? 1 : 2;

    if (IsInLot(grove, x, y) && HasSapling((y - grove->top) * grove->width + x - grove->left))
        return SAPLING_FIRST + (gMapHeader.mapLayout->map[x + gMapHeader.mapLayout->width * y] & MAPGRID_METATILE_ID_MASK) - YOUNG_FIRST;
    return sDirt[down][across];
}

static void DrawGrove(void)
{
    struct Lot grove = GetGrove();
    s32 x, y;

    for (y = grove.top - 1; y <= grove.top + grove.height; y++)
    {
        for (x = grove.left - 1; x <= grove.left + grove.width; x++)
        {
            u32 tile = WildZone_IsMapRestored() ? gMapHeader.mapLayout->map[x + gMapHeader.mapLayout->width * y] & MAPGRID_METATILE_ID_MASK : GroveTile(&grove, x, y);

            MapGridSetMetatileEntryAt(x + MAP_OFFSET, y + MAP_OFFSET, tile | GROUND);
        }
    }
}

// The tide pools (MT3), for built-up shorelines: rings of rocks near the water, each with a rock missing that lies about. The helper shoves it into the gap. The first
// shove starts the tide's clock; when it comes in, closed rings hold water and somebody moves into each for good, and the rocks of the open ones roll back to where they
// lay. With the last gap shut it comes at once. The layout holds the finished pools, and the map's load script opens the rings and draws dry
// ground in them. overworld/solver/rings.js shoves the rocks the same way and checks that every place has a way into the gap. Keep the two alike.
#define RING_SIDE  4 // tiles
#define TIDE_STEPS 60
#define FULL       8 // bits up in VAR_RINGS_CLOSED
#define PLACED       4
static const struct {s8 x, y;} sRingGaps[MAX_RINGS] = {{1, 0}, {3, 1}, {0, 2}};

static bool32 IsRing(u32 ring, u32 how)
{
    return WildZone_IsMapRestored() || (IsTaskStarted() && (VarGet(VAR_RINGS_CLOSED) >> (ring + how)) & 1);
}

// The top left tile of a ring, in the layout's coordinates. FALSE: the map has no such ring
static bool32 GetRing(u32 ring, s32 *left, s32 *top)
{
    u32 i;

    for (i = 0; i < gMapHeader.events->objectEventCount; i++)
    {
        const struct ObjectEventTemplate *settler = &gMapHeader.events->objectEvents[i];

        if (settler->flagId == FLAG_HIDE_SETTLER_1 + ring)
        {
            *left = settler->x - 1;
            *top = settler->y - 1;
            return TRUE;
        }
    }
    return FALSE;
}

// The ring whose gap a tile is, still open; or MAX_RINGS. In the map grid's coordinates, like the ones below
static u32 GapAt(s32 x, s32 y)
{
    s32 left, top;
    u32 ring;

    for (ring = 0; ring < MAX_RINGS; ring++)
    {
        if (GetRing(ring, &left, &top) && !IsRing(ring, 0) && x - MAP_OFFSET == left + sRingGaps[ring].x && y - MAP_OFFSET == top + sRingGaps[ring].y)
            break;
    }
    return ring;
}

static bool32 IsInRing(s32 x, s32 y)
{
    s32 left, top;
    u32 ring;

    for (ring = 0; ring < MAX_RINGS; ring++)
    {
        if (GetRing(ring, &left, &top) && x - MAP_OFFSET >= left && x - MAP_OFFSET < left + RING_SIDE && y - MAP_OFFSET >= top && y - MAP_OFFSET < top + RING_SIDE)
            return TRUE;
    }
    return FALSE;
}

static bool32 CanStoneLie(s32 x, s32 y)
{
    const struct MapLayout *layout = gMapHeader.mapLayout;
    s32 i, j;

    if (IsInRing(x, y))
        return FALSE;
    for (j = y - 1; j <= y + 1; j++)
    {
        for (i = x - 1; i <= x + 1; i++)
        {
            if (i < MAP_OFFSET || j < MAP_OFFSET || i >= layout->width + MAP_OFFSET || j >= layout->height + MAP_OFFSET)
                return FALSE;
            if (!IsInRing(i, j) && (layout->map[(j - MAP_OFFSET) * layout->width + i - MAP_OFFSET] & ~MAPGRID_METATILE_ID_MASK) != GROUND)
                return FALSE;
        }
    }
    return TRUE;
}

static void DrawPools(void)
{
    s32 left, top, x, y;
    u32 ring;

    for (ring = 0; ring < MAX_RINGS; ring++)
    {
        if (!GetRing(ring, &left, &top))
            continue;
        for (y = 0; y < RING_SIDE; y++)
        {
            for (x = 0; x < RING_SIDE; x++)
            {
                u32 block = gMapHeader.mapLayout->map[(top + y) * gMapHeader.mapLayout->width + left + x];

                if (x == sRingGaps[ring].x && y == sRingGaps[ring].y && !IsRing(ring, 0))
                    block = METATILE_General_Grass | GROUND;
                else if (x % (RING_SIDE - 1) != 0 && y % (RING_SIDE - 1) != 0 && !IsRing(ring, FULL))
                    block = DRY_DIRT | GROUND;
                MapGridSetMetatileEntryAt(left + x + MAP_OFFSET, top + y + MAP_OFFSET, block);
            }
        }
    }
}

static u32 CountOpenRings(void)
{
    s32 left, top;
    u32 ring, open = 0;

    for (ring = 0; ring < MAX_RINGS; ring++)
        open += GetRing(ring, &left, &top) && !IsRing(ring, 0);
    return open;
}

// The rocks that aren't in a ring go back to where the map has them, but not onto somebody
static void RollStonesBack(void)
{
    u32 i;

    for (i = 0; i < gMapHeader.events->objectEventCount; i++)
    {
        const struct ObjectEventTemplate *stone = &gMapHeader.events->objectEvents[i];

        if (stone->flagId < FLAG_HIDE_STONE_1 || stone->flagId >= FLAG_HIDE_STONE_1 + MAX_RINGS || IsRing(stone->flagId - FLAG_HIDE_STONE_1, PLACED)
         || GetObjectEventIdByXY(stone->x + MAP_OFFSET, stone->y + MAP_OFFSET) != OBJECT_EVENTS_COUNT)
            continue;
        SetObjEventTemplateCoords(stone->localId, stone->x, stone->y);
        TryMoveObjectEventToMapCoords(stone->localId, gSaveBlock1Ptr->location.mapNum, gSaveBlock1Ptr->location.mapGroup, stone->x, stone->y);
    }
}

static const u8 *RunTide(void)
{
    u32 steps = VarGet(VAR_TIDE_CLOCK);

    if (!IsTaskStarted() || WildZone_IsMapRestored() || steps == 0)
        return NULL;
    if (steps >= TIDE_STEPS)
        return Pools_EventScript_TideComesIn;
    VarSet(VAR_TIDE_CLOCK, steps + 1);
    if (steps == TIDE_STEPS - 10) // a first wave
        PlaySE(SE_M_SURF);
    return NULL;
}

// The raided nests (T6), for snow: three nests on a rock lie empty, and three trails of footprints lead away from it, each to whoever raided one. The helper finds the prints within two
// tiles of itself, on the first trail that is left; at its end the intruder is found, and runs. With the last one gone the birds come back for good. The layout holds the rock;
// the trails are only in the objects of the map (overworld/solver/tracks.js).
#define SCENT 2 // tiles

static bool32 IsFollowed(u32 trail)
{
    return WildZone_IsMapRestored() || (IsTaskStarted() && (VarGet(VAR_TRAILS_FOLLOWED) >> trail) & 1);
}

static u32 GetNextTrail(void)
{
    u32 trail;

    for (trail = 0; trail < MAX_TRAILS && IsFollowed(trail); trail++)
        ;
    return trail;
}

// The corners of a trail in the map grid's coordinates, and how many it has: the last one is where the intruder hides
static u32 GetCorners(u32 trail, struct Coords16 *corners)
{
    u32 i, count = 0;

    for (i = 0; i < gMapHeader.events->objectEventCount && count < MAX_BENDS; i++)
    {
        const struct ObjectEventTemplate *corner = &gMapHeader.events->objectEvents[i];

        if (corner->flagId == FLAG_HIDE_CORNERS && corner->trainerRange_berryTreeId == trail)
        {
            corners[count].x = corner->x + MAP_OFFSET;
            corners[count++].y = corner->y + MAP_OFFSET;
        }
    }
    return count;
}

static s32 GetSpan(s32 x, s32 y, s32 toX, s32 toY)
{
    return max(abs(toX - x), abs(toY - y));
}

static void LeavePrint(s32 x, s32 y, u32 direction)
{
    gFieldEffectArguments[0] = x;
    gFieldEffectArguments[1] = y;
    gFieldEffectArguments[2] = 149; // under everybody
    gFieldEffectArguments[3] = 2;
    gFieldEffectArguments[4] = direction;
    FieldEffectStart(FLDEFF_SAND_FOOTPRINTS);
}

// The ones the helper finds from where it is
static void ShowPrints(const struct Coords16 *corners, u32 count)
{
    const struct ObjectEvent *helper = GetFollowerObject();
    u32 i;

    if (helper == NULL || helper->invisible)
        return;
    for (i = 0; i + 1 < count; i++)
    {
        s32 x = corners[i].x, y = corners[i].y;
        u32 direction = corners[i + 1].x != x ? (corners[i + 1].x > x ? DIR_EAST : DIR_WEST) : corners[i + 1].y > y ? DIR_SOUTH : DIR_NORTH;

        for (; x != corners[i + 1].x || y != corners[i + 1].y; x += gDirectionToVectors[direction].x, y += gDirectionToVectors[direction].y)
        {
            if (GetSpan(x, y, helper->currentCoords.x, helper->currentCoords.y) <= SCENT)
                LeavePrint(x, y, direction);
        }
    }
}

// After a step
static const u8 *FollowTrail(void)
{
    const struct ObjectEvent *player = &gObjectEvents[gPlayerAvatar.objectEventId];
    struct Coords16 corners[MAX_BENDS];
    u32 count;

    if (RestorationTask_GetHelper() == NULL)
        return NULL;
    count = GetCorners(GetNextTrail(), corners);
    if (count == 0)
        return NULL;
    ShowPrints(corners, count);
    if (GetSpan(corners[count - 1].x, corners[count - 1].y, player->currentCoords.x, player->currentCoords.y) <= SCENT
     && GetObjectEventIdByXY(corners[count - 1].x, corners[count - 1].y) == OBJECT_EVENTS_COUNT)
        return Nests_EventScript_Found;
    return NULL;
}

// What a step of the player does: the tide comes closer, the helper finds prints, or a sapling comes up under the helper. It is a step behind: it stands where the player was
const u8 *RestorationTask_TakeStep(void)
{
    struct ObjectEvent *helper = GetFollowerObject();
    struct Lot grove;
    s32 x, y, tile;

    if (HasPools())
        return RunTide();
    if (HasNests())
        return FollowTrail();
    if (!HasGrove() || RestorationTask_GetHelper() == NULL || helper == NULL || helper->invisible)
        return NULL;
    grove = GetGrove();
    x = helper->currentCoords.x - MAP_OFFSET;
    y = helper->currentCoords.y - MAP_OFFSET;
    if (!IsInLot(&grove, x, y))
        return NULL;
    tile = (y - grove.top) * grove.width + x - grove.left;
    if (tile >= MAX_SAPLINGS || HasSapling(tile))
        return NULL;
    VarSet(tile < 16 ? VAR_SAPLINGS_1 : VAR_SAPLINGS_2, VarGet(tile < 16 ? VAR_SAPLINGS_1 : VAR_SAPLINGS_2) | (1 << tile % 16));
    MapGridSetMetatileEntryAt(x + MAP_OFFSET, y + MAP_OFFSET, GroveTile(&grove, x, y) | GROUND);
    CurrentMapDrawMetatileAt(x + MAP_OFFSET, y + MAP_OFFSET);
    PlaySE(SE_M_ABSORB_2);
    return CountBareTiles(&grove) == 0 ? Grove_EventScript_AllGrown : NULL;
}

// The scripts' own

// When the map is loaded
void Grove_OnLoad(void)
{
    VarSet(VAR_GROVE, GROVE_HERE);
    DrawGrove();
}

// STR_VAR_2: how many tiles are still bare
void Grove_CountBare(void)
{
    struct Lot grove = GetGrove();

    ConvertIntToDecimalStringN(gStringVar2, CountBareTiles(&grove), STR_CONV_MODE_LEFT_ALIGN, 2);
}

// The young trees stand in grass from now on
void Grove_Grow(void)
{
    DrawGrove();
    DrawWholeMapView();
}

// When the player comes to the map: who moves into the pools, which rocks still lie about. The tide starts over
void Pools_SetPeople(void)
{
    u16 chosen[MAX_RINGS];
    u32 i;

    ChooseSwimmers(chosen, MAX_RINGS, FALSE, sTidePoolSettlers, ARRAY_COUNT(sTidePoolSettlers), SPECIES_STARYU);
    for (i = 0; i < MAX_RINGS; i++)
    {
        VarSet(VAR_OBJ_GFX_ID_0 + i, OBJ_EVENT_MON + chosen[i]);
        if (IsRing(i, FULL))
            FlagClear(FLAG_HIDE_SETTLER_1 + i);
        else
            FlagSet(FLAG_HIDE_SETTLER_1 + i);
        if (IsRing(i, PLACED))
            FlagSet(FLAG_HIDE_STONE_1 + i);
        else
            FlagClear(FLAG_HIDE_STONE_1 + i);
    }
    if (IsTaskStarted())
        VarSet(VAR_TIDE_CLOCK, 0);
}

// When the map is loaded
void Pools_OnLoad(void)
{
    VarSet(VAR_POOLS, POOLS_HERE);
    DrawPools();
}

// VAR_0x800B: the way the player faced before the helper stepped up. It shoves the rock that way. VAR_RESULT: whether it moves, which it then does by itself
void Pools_Shove(void)
{
    struct ObjectEvent *stone = GetStirrer();
    u32 direction = gSpecialVar_0x800B, length = 0;
    s16 x = stone->currentCoords.x, y = stone->currentCoords.y;

    while (length < SHOVE && GapAt(x, y) == MAX_RINGS)
    {
        MoveCoords(direction, &x, &y);
        if (!(GapAt(x, y) != MAX_RINGS || CanStoneLie(x, y)) || GetObjectEventIdByXY(x, y) != OBJECT_EVENTS_COUNT)
            break;
        length++;
    }
    gSpecialVar_Result = length != 0;
    if (length != 0)
    {
        if (VarGet(VAR_TIDE_CLOCK) == 0)
            VarSet(VAR_TIDE_CLOCK, 1);
        ScriptMovement_StartObjectMovementScript(gSpecialVar_LastTalked, gSaveBlock1Ptr->location.mapNum, gSaveBlock1Ptr->location.mapGroup, &sSwims[direction][CHASE - length]);
    }
}

// VAR_RESULT: whether the rock that was shoved is in a gap. The ring counts as closed then. VAR_0x8007: how many are still open
void Pools_IsClosed(void)
{
    struct ObjectEvent *stone = GetStirrer();
    u32 ring = GapAt(stone->currentCoords.x, stone->currentCoords.y);

    gSpecialVar_Result = ring != MAX_RINGS;
    if (gSpecialVar_Result)
    {
        u32 number = GetObjectEventFlagIdByLocalIdAndMap(gSpecialVar_LastTalked, gSaveBlock1Ptr->location.mapNum, gSaveBlock1Ptr->location.mapGroup) - FLAG_HIDE_STONE_1;

        VarSet(VAR_RINGS_CLOSED, VarGet(VAR_RINGS_CLOSED) | (1 << ring) | (1 << (number + PLACED)));
    }
    gSpecialVar_0x8007 = CountOpenRings();
}

void Pools_Draw(void)
{
    DrawPools();
    DrawWholeMapView();
}

// STR_VAR_2: how many steps are left before the tide comes. VAR_RESULT: whether it is on its way
void Pools_CheckTide(void)
{
    u32 steps = VarGet(VAR_TIDE_CLOCK);

    gSpecialVar_Result = steps != 0;
    ConvertIntToDecimalStringN(gStringVar2, TIDE_STEPS + 1 - steps, STR_CONV_MODE_LEFT_ALIGN, 2);
}

// The tide has been. VAR_0x8007: how many rings are still open. VAR_RESULT: how many have filled up now; VAR_0x800A and STR_VAR_2: the species in the first of them
void Pools_FillRings(void)
{
    s32 left, top;
    u32 ring;

    gSpecialVar_Result = 0;
    for (ring = 0; ring < MAX_RINGS; ring++)
    {
        if (!GetRing(ring, &left, &top) || !IsRing(ring, 0) || IsRing(ring, FULL))
            continue;
        if (gSpecialVar_Result++ == 0)
            gSpecialVar_0x800A = VarGet(VAR_OBJ_GFX_ID_0 + ring) - OBJ_EVENT_MON;
        VarSet(VAR_RINGS_CLOSED, VarGet(VAR_RINGS_CLOSED) | (1 << (ring + FULL)));
        FlagClear(FLAG_HIDE_SETTLER_1 + ring);
    }
    if (gSpecialVar_Result != 0)
        StringCopy(gStringVar2, GetSpeciesName(gSpecialVar_0x800A));
    VarSet(VAR_TIDE_CLOCK, 0);
    RollStonesBack();
    TrySpawnObjectEvents(0, 0);
    DrawPools();
    DrawWholeMapView();
    gSpecialVar_0x8007 = CountOpenRings();
}

// The burrows (T5), for deserts: a field of sand with scrapes in it. The player picks the ones the helper digs out, but nobody lives nearer than CROWD steps to the next burrow, so it won't
// dig there; a burrow can be filled in again. overworld/solver/dens.js makes sure that just one choice of four works, and so the burrows are always the same ones. Then
// somebody moves into each for good. All of it is objects; the layout holds the sand.
#define CROWD 5 // steps along the tiles, at least
#define SCRAPE_GFX (OBJ_EVENT_GFX_VAR_0 + MAX_BURROWS)

static bool32 IsBurrow(u32 scrape)
{
    if (WildZone_IsMapRestored())
        return scrape < MAX_BURROWS;
    return IsTaskStarted() && (VarGet(VAR_BURROWS_DUG) >> scrape) & 1;
}

static const struct ObjectEventTemplate *GetScrape(u32 scrape)
{
    u32 i;

    for (i = 0; i < gMapHeader.events->objectEventCount; i++)
    {
        if (gMapHeader.events->objectEvents[i].graphicsId == SCRAPE_GFX + scrape)
            return &gMapHeader.events->objectEvents[i];
    }
    return NULL;
}

// The one the player looks at
static u32 GetScrapeTalkedTo(void)
{
    return GetObjectEventTemplateByLocalIdAndMap(gSpecialVar_LastTalked, gSaveBlock1Ptr->location.mapNum, gSaveBlock1Ptr->location.mapGroup)->graphicsId - SCRAPE_GFX;
}

static void SetScrapeGraphics(u32 scrape)
{
    VarSet(VAR_OBJ_GFX_ID_0 + MAX_BURROWS + scrape, IsBurrow(scrape) ? OBJ_EVENT_GFX_SAND_BURROW : OBJ_EVENT_GFX_SAND_SCRAPE);
}

// The scripts' own

// When the player comes to the map: which scrapes are burrows, and who lives in them
void Dens_SetPeople(void)
{
    u16 chosen[MAX_BURROWS];
    u32 i;

    if (ChooseNewcomers(chosen, MAX_BURROWS, sBurrowNesters, ARRAY_COUNT(sBurrowNesters), FALSE) == 0)
    {
        for (i = 0; i < MAX_BURROWS; i++)
            chosen[i] = SPECIES_SPEAROW;
    }
    for (i = 0; i < MAX_BURROWS + MAX_DECOYS; i++)
        SetScrapeGraphics(i);
    for (i = 0; i < MAX_BURROWS; i++)
    {
        VarSet(VAR_OBJ_GFX_ID_0 + i, OBJ_EVENT_MON + chosen[i]);
        if (WildZone_IsMapRestored())
            FlagClear(FLAG_HIDE_NEWCOMER_1 + i);
        else
            FlagSet(FLAG_HIDE_NEWCOMER_1 + i);
    }
    for (i = 0; i < MAX_DECOYS; i++)
    {
        if (WildZone_IsMapRestored())
            FlagSet(FLAG_HIDE_DECOY_1 + i);
        else
            FlagClear(FLAG_HIDE_DECOY_1 + i);
    }
}

// When the map is loaded
void Dens_OnLoad(void)
{
    VarSet(VAR_DENS, DENS_HERE);
}

// VAR_RESULT: what the scrape the player looks at is (SCRAPE_*). VAR_0x8008: which one. STR_VAR_2: how many steps it is to the nearest burrow, where there is one
void Dens_LookAtScrape(void)
{
    u32 i, scrape = GetScrapeTalkedTo(), nearest = 0;
    const struct ObjectEventTemplate *here = GetScrape(scrape);

    for (i = 0; i < MAX_BURROWS + MAX_DECOYS; i++)
    {
        const struct ObjectEventTemplate *there = GetScrape(i);

        if (i != scrape && there != NULL && IsBurrow(i))
        {
            u32 steps = abs(there->x - here->x) + abs(there->y - here->y);

            if (nearest == 0 || steps < nearest)
                nearest = steps;
        }
    }
    gSpecialVar_0x8008 = scrape;
    gSpecialVar_Result = IsBurrow(scrape) ? SCRAPE_DUG : nearest != 0 && nearest < CROWD ? SCRAPE_CROWDED : SCRAPE_FREE;
    ConvertIntToDecimalStringN(gStringVar2, nearest, STR_CONV_MODE_LEFT_ALIGN, 1);
}

// VAR_0x8008: the scrape that is dug out, or filled in again. VAR_RESULT: how many burrows are still to be dug
void Dens_Dig(void)
{
    u32 i;

    VarSet(VAR_BURROWS_DUG, VarGet(VAR_BURROWS_DUG) ^ (1 << gSpecialVar_0x8008));
    SetScrapeGraphics(gSpecialVar_0x8008);
    RemoveObjectEventByLocalIdAndMap(gSpecialVar_LastTalked, gSaveBlock1Ptr->location.mapNum, gSaveBlock1Ptr->location.mapGroup);
    if (gSpecialVar_0x8008 >= MAX_BURROWS)
        FlagClear(FLAG_HIDE_DECOY_1 + gSpecialVar_0x8008 - MAX_BURROWS);
    TrySpawnObjectEvents(0, 0);
    gSpecialVar_Result = MAX_BURROWS;
    for (i = 0; i < MAX_BURROWS + MAX_DECOYS; i++)
        gSpecialVar_Result -= IsBurrow(i);
}

// Somebody comes to each burrow, below it or to one side of that where somebody stands. The other scrapes are smoothed over. VAR_0x800A and STR_VAR_2: the first one's species
void Dens_MoveIn(void)
{
    static const s8 sBeside[] = {0, -1, 1};
    u32 i, k;

    for (i = 0; i < gMapHeader.events->objectEventCount; i++)
    {
        const struct ObjectEventTemplate *object = &gMapHeader.events->objectEvents[i];

        if (object->flagId >= FLAG_HIDE_DECOY_1 && object->flagId < FLAG_HIDE_DECOY_1 + MAX_DECOYS)
            RemoveObjectEventByLocalIdAndMap(object->localId, gSaveBlock1Ptr->location.mapNum, gSaveBlock1Ptr->location.mapGroup);
    }
    for (i = 0; i < MAX_DECOYS; i++)
        FlagSet(FLAG_HIDE_DECOY_1 + i);
    for (i = 0; i < gMapHeader.events->objectEventCount; i++)
    {
        const struct ObjectEventTemplate *object = &gMapHeader.events->objectEvents[i];

        if (object->flagId < FLAG_HIDE_NEWCOMER_1 || object->flagId >= FLAG_HIDE_NEWCOMER_1 + MAX_BURROWS)
            continue;
        for (k = 0; k < ARRAY_COUNT(sBeside) - 1 && GetObjectEventIdByXY(object->x + sBeside[k] + MAP_OFFSET, object->y + MAP_OFFSET) != OBJECT_EVENTS_COUNT; k++)
            ;
        SetObjEventTemplateCoords(object->localId, object->x + sBeside[k], object->y);
        FlagClear(object->flagId);
    }
    TrySpawnObjectEvents(0, 0);
    gSpecialVar_0x800A = VarGet(VAR_OBJ_GFX_ID_0) - OBJ_EVENT_MON;
    StringCopy(gStringVar2, GetSpeciesName(gSpecialVar_0x800A));
}

// Who lives on the land of this map, before or after it is restored, and is in a role, or has wings where there is none; otherwise the one that always is
static void ChooseLocals(u16 *chosen, u32 count, bool32 restored, const u16 *role, u32 size, u32 otherwise)
{
    const struct WildPokemonHeader *header, *land = NULL;
    u32 time, slot, i, found = 0;

    for (header = gWildMonHeaders; header->mapGroup != MAP_GROUP(MAP_UNDEFINED); header++)
    {
        if (header->mapGroup == gSaveBlock1Ptr->location.mapGroup && header->mapNum == gSaveBlock1Ptr->location.mapNum && (land == NULL || header->restored == restored))
            land = header;
    }
    for (time = 0; time < TIMES_OF_DAY_COUNT && land != NULL; time++)
    {
        const struct WildPokemonInfo *info = land->encounterTypes[time].landMonsInfo;

        for (slot = 0; info != NULL && slot < NUM_LAND_MONS_ENCOUNTER_SLOTS && found < count; slot++)
        {
            u32 species = info->wildPokemon[slot].species;

            if (role != NULL ? !IsInRole(species, role, size) : GetSpeciesType(species, 0) != TYPE_FLYING && GetSpeciesType(species, 1) != TYPE_FLYING)
                continue;
            for (i = 0; i < found && chosen[i] != species; i++)
                ;
            if (i == found)
                chosen[found++] = species;
        }
    }
    for (i = found; i < count; i++)
        chosen[i] = found == 0 ? otherwise : chosen[i % found];
}

// The scripts' own

// When the player comes to the map: who raids the nests, whose they are, and whether these are back
void Nests_SetPeople(void)
{
    u16 intruders[MAX_TRAILS], birds[MAX_TRAILS];
    u32 i;

    ChooseLocals(intruders, MAX_TRAILS, FALSE, sIntruders, ARRAY_COUNT(sIntruders), SPECIES_ZIGZAGOON);
    ChooseLocals(birds, MAX_TRAILS, TRUE, NULL, 0, SPECIES_DELIBIRD);
    for (i = 0; i < MAX_TRAILS; i++)
    {
        VarSet(VAR_OBJ_GFX_ID_0 + i, OBJ_EVENT_MON + intruders[i]);
        VarSet(VAR_OBJ_GFX_ID_0 + MAX_TRAILS + i, OBJ_EVENT_MON + birds[i]);
        FlagSet(FLAG_HIDE_INTRUDER_1 + i);
        if (WildZone_IsMapRestored())
            FlagClear(FLAG_HIDE_BIRD_1 + i);
        else
            FlagSet(FLAG_HIDE_BIRD_1 + i);
    }
    FlagSet(FLAG_HIDE_CORNERS);
    VarSet(VAR_OBJ_GFX_ID_0 + 2 * MAX_TRAILS, WildZone_IsMapRestored() ? OBJ_EVENT_GFX_NEST_EGGS : OBJ_EVENT_GFX_NEST_EMPTY);
}

// When the map is loaded
void Nests_OnLoad(void)
{
    VarSet(VAR_NESTS, NESTS_HERE);
}

// The prints near the helper show again. STR_VAR_2: which way the trail is, or which way it goes on from here. VAR_RESULT: whether the player is on it
void Nests_SniffAbout(void)
{
    const struct ObjectEvent *player = &gObjectEvents[gPlayerAvatar.objectEventId];
    struct Coords16 corners[MAX_BENDS], at = {0, 0};
    u32 i, count = GetCorners(GetNextTrail(), corners), leg = 0;
    s32 nearest = -1;

    ShowPrints(corners, count);
    for (i = 0; i + 1 < count; i++)
    {
        s32 x = corners[i].x, y = corners[i].y;

        while (TRUE)
        {
            s32 span = GetSpan(x, y, player->currentCoords.x, player->currentCoords.y);

            if (nearest < 0 || span <= nearest) // the farther along the better
            {
                nearest = span;
                at.x = x;
                at.y = y;
                leg = i;
            }
            if (x == corners[i + 1].x && y == corners[i + 1].y)
                break;
            x += (corners[i + 1].x > x) - (corners[i + 1].x < x);
            y += (corners[i + 1].y > y) - (corners[i + 1].y < y);
        }
    }
    gSpecialVar_Result = nearest >= 0 && nearest <= SCENT;
    if (gSpecialVar_Result && at.x == corners[leg + 1].x && at.y == corners[leg + 1].y && leg + 2 < count)
        leg++;
    if (gSpecialVar_Result)
        BufferWay(corners[leg + 1].x - at.x, corners[leg + 1].y - at.y);
    else
        BufferWay(at.x - player->currentCoords.x, at.y - player->currentCoords.y);
}

// The intruder at the end of the trail jumps up. VAR_LAST_TALKED: its object. VAR_0x8008: the trail. VAR_0x800A and STR_VAR_2: the species
void Nests_FindIntruder(void)
{
    u32 i;

    gSpecialVar_0x8008 = GetNextTrail();
    FlagClear(FLAG_HIDE_INTRUDER_1 + gSpecialVar_0x8008);
    TrySpawnObjectEvents(0, 0);
    for (i = 0; i < gMapHeader.events->objectEventCount; i++)
    {
        if (gMapHeader.events->objectEvents[i].flagId == FLAG_HIDE_INTRUDER_1 + gSpecialVar_0x8008)
            gSpecialVar_LastTalked = gMapHeader.events->objectEvents[i].localId;
    }
    gSpecialVar_0x800A = VarGet(VAR_OBJ_GFX_ID_0 + gSpecialVar_0x8008) - OBJ_EVENT_MON;
    StringCopy(gStringVar2, GetSpeciesName(gSpecialVar_0x800A));
}

// It runs, whichever way it gets farthest from the player. Its trail counts as followed. VAR_RESULT: how many are left; VAR_0x8009: whether it had anywhere to run
void Nests_Flee(void)
{
    struct ObjectEvent *intruder = GetStirrer();
    const struct ObjectEvent *player = &gObjectEvents[gPlayerAvatar.objectEventId];
    u32 direction, best = DIR_SOUTH, length = 0, i;
    s32 farthest = 0;

    for (direction = DIR_SOUTH; direction <= DIR_EAST; direction++)
    {
        s16 x = intruder->currentCoords.x, y = intruder->currentCoords.y;
        s32 span;

        for (i = 0; i < CHASE; i++)
        {
            s16 nextX = x, nextY = y;

            MoveCoords(direction, &nextX, &nextY);
            if (MapGridGetCollisionAt(nextX, nextY) != 0 || MapGridGetElevationAt(nextX, nextY) != intruder->currentElevation || GetObjectEventIdByXY(nextX, nextY) != OBJECT_EVENTS_COUNT)
                break;
            x = nextX;
            y = nextY;
        }
        span = abs(x - player->currentCoords.x) + abs(y - player->currentCoords.y);
        if (i != 0 && span > farthest)
        {
            farthest = span;
            best = direction;
            length = i;
        }
    }
    gSpecialVar_0x8009 = length != 0;
    if (length != 0)
        ScriptMovement_StartObjectMovementScript(gSpecialVar_LastTalked, gSaveBlock1Ptr->location.mapNum, gSaveBlock1Ptr->location.mapGroup, &sSwims[best][CHASE - length]);
    VarSet(VAR_TRAILS_FOLLOWED, VarGet(VAR_TRAILS_FOLLOWED) | (1 << gSpecialVar_0x8008));
    gSpecialVar_Result = MAX_TRAILS - GetNextTrail();
}

// The birds are back on the rock. VAR_0x800A and STR_VAR_2: the first one's species
void Nests_Fill(void)
{
    u32 i;

    VarSet(VAR_OBJ_GFX_ID_0 + 2 * MAX_TRAILS, OBJ_EVENT_GFX_NEST_EGGS);
    for (i = 0; i < gMapHeader.events->objectEventCount; i++)
    {
        const struct ObjectEventTemplate *nest = &gMapHeader.events->objectEvents[i];

        if (nest->graphicsId == OBJ_EVENT_GFX_VAR_0 + 2 * MAX_TRAILS)
            RemoveObjectEventByLocalIdAndMap(nest->localId, gSaveBlock1Ptr->location.mapNum, gSaveBlock1Ptr->location.mapGroup);
    }
    for (i = 0; i < MAX_TRAILS; i++)
        FlagClear(FLAG_HIDE_BIRD_1 + i);
    TrySpawnObjectEvents(0, 0);
    gSpecialVar_0x800A = VarGet(VAR_OBJ_GFX_ID_0 + MAX_TRAILS) - OBJ_EVENT_MON;
    StringCopy(gStringVar2, GetSpeciesName(gSpecialVar_0x800A));
}

// The sunken hold: overworld/solver/holds.js has the same rooms and hatches
static const struct Coords8 sRooms[MAX_ROOMS] = {{1, 2}, {9, 2}, {17, 2}, {1, 8}, {9, 8}, {17, 8}};
static const u8 sHatchRooms[MAX_HATCHES][2] = {{0, 1}, {1, 2}, {3, 4}, {4, 5}, {0, 3}, {1, 4}, {2, 5}};

static bool32 IsHatchOpen(u32 hatch)
{
    return WildZone_IsMapRestored() || (VarGet(VAR_HATCHES_OPEN) & (1 << hatch));
}

// The rooms the sea is in, a bit each: the first, and what open hatches join to it
static u32 GetFloodedRooms(void)
{
    u32 i, before, flooded = 1;

    do
    {
        before = flooded;
        for (i = 0; i < MAX_HATCHES; i++)
        {
            u32 both = (1 << sHatchRooms[i][0]) | (1 << sHatchRooms[i][1]);

            if (IsHatchOpen(i) && (flooded & both))
                flooded |= both;
        }
    } while (flooded != before);
    return flooded;
}

static const struct ObjectEventTemplate *GetHatch(u32 hatch)
{
    u32 i;

    for (i = 0; i < gMapHeader.events->objectEventCount; i++)
    {
        if (gMapHeader.events->objectEvents[i].flagId == FLAG_HIDE_HATCH_1 + hatch)
            return &gMapHeader.events->objectEvents[i];
    }
    return NULL;
}

static void LetSeaIn(s32 x, s32 y, bool32 draw)
{
    MapGridSetMetatileEntryAt(x + MAP_OFFSET, y + MAP_OFFSET, SEA_IN_HOLD | ON_WATER);
    if (draw)
        CurrentMapDrawMetatileAt(x + MAP_OFFSET, y + MAP_OFFSET);
}

// The tiles of a room, the first one's dry end left out, that are so many steps from a tile; with ANY_STEPS all of them. Returns whether there are any further off
#define ANY_STEPS 0xFF
static bool32 FloodRoom(u32 room, s32 fromX, s32 fromY, u32 steps, bool32 draw)
{
    s32 x, y;
    bool32 more = FALSE;

    for (y = sRooms[room].y; y < sRooms[room].y + ROOM_HEIGHT; y++)
    {
        for (x = sRooms[room].x; x < sRooms[room].x + ROOM_WIDTH; x++)
        {
            u32 away = abs(x - fromX) + abs(y - fromY);

            if (steps == ANY_STEPS || away == steps)
                LetSeaIn(x, y, draw);
            else if (away > steps)
                more = TRUE;
        }
    }
    return more;
}

// The scripts' own

// When the player comes to the hold: which hatches are shut, and who has moved into the rooms with water
void Hold_SetPeople(void)
{
    u16 chosen[SETTLER_KINDS];
    u32 i, flooded = GetFloodedRooms();

    if (ChooseNewcomers(chosen, SETTLER_KINDS, sWreckSettlers, ARRAY_COUNT(sWreckSettlers), FALSE) == 0)
        ChooseSwimmers(chosen, SETTLER_KINDS, FALSE, sWreckSettlers, ARRAY_COUNT(sWreckSettlers), SPECIES_CORSOLA);
    for (i = 0; i < MAX_HATCHES; i++)
    {
        if (IsHatchOpen(i))
            FlagSet(FLAG_HIDE_HATCH_1 + i);
        else
            FlagClear(FLAG_HIDE_HATCH_1 + i);
    }
    for (i = 0; i < MAX_ROOMS - 1; i++)
    {
        VarSet(VAR_OBJ_GFX_ID_0 + i, OBJ_EVENT_MON + chosen[i % SETTLER_KINDS]);
        if (flooded & (2 << i))
            FlagClear(FLAG_HIDE_LODGER_1 + i);
        else
            FlagSet(FLAG_HIDE_LODGER_1 + i);
    }
}

// When the map is loaded
void Hold_OnLoad(void)
{
    u32 i, flooded = GetFloodedRooms();

    VarSet(VAR_HOLD, HOLD_HERE);
    for (i = 1; i < MAX_ROOMS; i++)
    {
        if (flooded & (1 << i))
            FloodRoom(i, 0, 0, ANY_STEPS, FALSE);
    }
    for (i = 0; i < MAX_HATCHES; i++)
    {
        const struct ObjectEventTemplate *hatch = GetHatch(i);

        if (hatch != NULL && IsHatchOpen(i))
            LetSeaIn(hatch->x, hatch->y, FALSE);
    }
}

// VAR_RESULT: whether the hatch the player looks at has its wheel on this side; its trainer range says on which it is. VAR_0x8008: which one
void Hold_LookAtHatch(void)
{
    const struct ObjectEvent *hatch = GetStirrer(), *player = &gObjectEvents[gPlayerAvatar.objectEventId];
    const struct ObjectEventTemplate *template = GetObjectEventTemplateByLocalIdAndMap(gSpecialVar_LastTalked, gSaveBlock1Ptr->location.mapNum, gSaveBlock1Ptr->location.mapGroup);
    bool32 before = player->currentCoords.x < hatch->currentCoords.x || player->currentCoords.y < hatch->currentCoords.y;

    gSpecialVar_0x8008 = template->flagId - FLAG_HIDE_HATCH_1;
    gSpecialVar_Result = template->trainerRange_berryTreeId == (before ? OPENS_FROM_ROOM_BEFORE : OPENS_FROM_ROOM_AFTER);
}

// The helper has turned the wheel of VAR_0x8008, and the hatch is gone. VAR_0x8009: the room the sea runs into, or 0 where it was in both
void Hold_Open(void)
{
    u32 room, was = GetFloodedRooms(), now;
    const struct ObjectEventTemplate *hatch = GetHatch(gSpecialVar_0x8008);

    VarSet(VAR_HATCHES_OPEN, VarGet(VAR_HATCHES_OPEN) | (1 << gSpecialVar_0x8008));
    now = GetFloodedRooms() & ~was;
    for (room = MAX_ROOMS - 1; room != 0 && !(now & (1 << room)); room--)
        ;
    LetSeaIn(hatch->x, hatch->y, TRUE);
    gSpecialVar_0x8009 = room;
    gSpecialVar_0x800B = 1;
}

// The sea runs one tile further into the room. VAR_RESULT: whether there is more of it
void Hold_Flood(void)
{
    const struct ObjectEventTemplate *hatch = GetHatch(gSpecialVar_0x8008);

    gSpecialVar_Result = FloodRoom(gSpecialVar_0x8009, hatch->x, hatch->y, gSpecialVar_0x800B++, TRUE);
}

// Somebody moves into the room. VAR_0x800A and STR_VAR_2: its species. VAR_RESULT: how many rooms are still dry
void Hold_MoveIn(void)
{
    u32 i, flooded = GetFloodedRooms();

    FlagClear(FLAG_HIDE_LODGER_1 + gSpecialVar_0x8009 - 1);
    TrySpawnObjectEvents(0, 0);
    gSpecialVar_0x800A = VarGet(VAR_OBJ_GFX_ID_0 + gSpecialVar_0x8009 - 1) - OBJ_EVENT_MON;
    StringCopy(gStringVar2, GetSpeciesName(gSpecialVar_0x800A));
    gSpecialVar_Result = 0;
    for (i = 0; i < MAX_ROOMS; i++)
        gSpecialVar_Result += !(flooded & (1 << i));
    ConvertIntToDecimalStringN(gStringVar3, gSpecialVar_Result, STR_CONV_MODE_LEFT_ALIGN, 1);
}

// The sea is on both sides of every hatch, and the ones still shut give way
void Hold_OpenAll(void)
{
    u32 i;

    for (i = 0; i < MAX_HATCHES; i++)
    {
        const struct ObjectEventTemplate *hatch = GetHatch(i);

        if (IsHatchOpen(i) || hatch == NULL)
            continue;
        RemoveObjectEventByLocalIdAndMap(hatch->localId, gSaveBlock1Ptr->location.mapNum, gSaveBlock1Ptr->location.mapGroup);
        FlagSet(FLAG_HIDE_HATCH_1 + i);
        LetSeaIn(hatch->x, hatch->y, TRUE);
    }
    VarSet(VAR_HATCHES_OPEN, (1 << MAX_HATCHES) - 1);
}
