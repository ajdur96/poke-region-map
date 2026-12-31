// The tasks that restore a biome, one spot at a time. A map has one task at most, and one is under way at a time.
//
// Hollow logs (T2), for temperate forests, the overgrown meadow (T4), for grasslands, and the collapsed roost (S1), for caves: at the end
// of the file.
//
// Depaving, for the urban biome (T7): the helper smashes the pavement of an abandoned parking lot and
// the player plants the soil underneath, one square of about 4x4 tiles at a time, until all of it is grass and flowers.
//
// A lot is a rectangle of a town whose layout holds the park it becomes. The map's load script sets VAR_LOT_CORNER and VAR_LOT_SIZE and
// calls Depaving_DrawLot, which paves the park over until the lot is done; the park itself is there from the next visit on. The
// map needs wild tables: its spot there (wild_zone.h) is what the lot restores and how a finished one is known, and a tileset
// that has the lot's metatiles (engine/enginePatches.py, addLots).
#include "global.h"
#include "event_data.h"
#include "event_object_movement.h"
#include "field_camera.h"
#include "field_player_avatar.h"
#include "fieldmap.h"
#include "pokemon.h"
#include "pokemon_storage_system.h"
#include "restoration_tasks.h"
#include "string_util.h"
#include "wild_encounter.h"
#include "wild_zone.h"
#include "constants/event_objects.h"
#include "constants/flags.h"
#include "constants/metatile_labels.h"
#include "constants/restoration_tasks.h"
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

static EWRAM_DATA bool8 sPickingHelper = FALSE; // the party screen is open to pick one

static bool32 IsParkingLot(void)
{
    return VarGet(VAR_LOT_SIZE) != 0;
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

// The task of the current map is the one under way
static bool32 IsTaskStarted(void)
{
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
    if (gMapHeader.mapLayout == NULL || !(IsParkingLot() || HasLogs() || HasMeadow() || HasRoost()) || !IsTaskStarted() || WildZone_IsMapRestored())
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
            VarSet(VAR_TASK_STARTED, WildZone_GetSpot() + 1);
            VarSet(VAR_DEPAVING_SMASHED, 0);
            VarSet(VAR_DEPAVING_PLANTED, 0);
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
    VarSet(VAR_DEPAVING_SMASHED, VarGet(VAR_DEPAVING_SMASHED) | (1 << gSpecialVar_0x8008));
    DrawLot();
    DrawWholeMapView();
}

// VAR_RESULT: the squares left to plant
void Depaving_PlantSquare(void)
{
    VarSet(VAR_DEPAVING_PLANTED, VarGet(VAR_DEPAVING_PLANTED) | (1 << gSpecialVar_0x8008));
    gSpecialVar_Result = DrawLot();
    DrawWholeMapView();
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

const u8 *RestorationTask_GetScriptAt(s32 x, s32 y)
{
    if (IsParkingLot())
        return GetLotScriptAt(x, y);
    if (HasMeadow())
        return GetMeadowScriptAt(x, y);
    if (HasRoost())
        return GetRoostScriptAt(x, y);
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
void HollowLogs_BufferSpokenTo(void)
{
    u32 i;

    gSpecialVar_0x8008 = 0;
    for (i = 0; i < gMapHeader.events->objectEventCount; i++)
    {
        const struct ObjectEventTemplate *person = &gSaveBlock1Ptr->objectEventTemplates[i];

        if (person->localId == gSpecialVar_LastTalked && person->graphicsId >= OBJ_EVENT_GFX_VAR_0 && person->graphicsId < OBJ_EVENT_GFX_VAR_0 + MAX_LOGS)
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
