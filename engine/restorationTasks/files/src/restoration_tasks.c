// Depaving, the task that restores the urban biome (T7): the helper smashes the pavement of an abandoned parking lot and
// the player plants the soil underneath, one square of 4x4 tiles at a time, until all of it is grass and flowers. The
// squares are laid over the pavement of the map's layout from its top left corner, so a lot can have any shape up to 16
// squares and needs no script that names them. A map is a lot when it is drawn in the parking lot's tileset. It needs wild tables: its spot
// there (wild_zone.h) is what the lot restores and how a finished one is known. One lot is under way at a time.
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
#include "wild_zone.h"
#include "constants/flags.h"
#include "constants/metatile_labels.h"
#include "constants/restoration_tasks.h"
#include "constants/vars.h"
#include "data/restoration_helpers.h"

// The parking lot's tileset (metatiles.json): pavement, with its edges towards grass, then soil
#define PAVEMENT_FIRST NUM_METATILES_IN_PRIMARY
#define EDGE_FIRST     (PAVEMENT_FIRST + 8)
#define CORNER_FIRST   (EDGE_FIRST + 8) // grass at the north-west, north-east, south-east, south-west only
#define SOIL_FIRST     (CORNER_FIRST + 4) // three by three
#define METATILE_FLOWERS 0x004 // General

#define SQUARE_SIZE 4
#define MAX_SQUARES 16 // a bit each in two variables
enum { SQUARE_PAVED, SQUARE_SOIL, SQUARE_PLANTED };

#define NORTH (1 << 0)
#define EAST  (1 << 1)
#define SOUTH (1 << 2)
#define WEST  (1 << 3)

struct Lot
{
    s16 left, top, right, bottom; // of the pavement, in the layout
};

// The sides with grass of each edge tile, in the tileset's order
static const u8 sEdges[] = {NORTH, EAST, SOUTH, WEST, NORTH | WEST, NORTH | EAST, SOUTH | EAST, SOUTH | WEST};

// Where the flowers come up in a planted square, a row at a time; every other square has them mirrored
static const u8 sFlowers[SQUARE_SIZE] = {0b1001, 0b0010, 0b0110, 0b1000};

extern const struct Tileset gTileset_ParkingLot;
extern const u8 Depaving_EventScript_Pavement[];
extern const u8 Depaving_EventScript_Soil[];

static EWRAM_DATA bool8 sPickingHelper = FALSE; // the party screen is open to pick one

static bool32 IsParkingLot(void)
{
    return gMapHeader.mapLayout->secondaryTileset == &gTileset_ParkingLot;
}

// The lot of the current map is the one under way
static bool32 IsLotStarted(void)
{
    return VarGet(VAR_DEPAVING_STARTED) == WildZone_GetSpot() + 1;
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
    if (gMapHeader.mapLayout == NULL || !IsParkingLot() || !IsLotStarted() || WildZone_IsMapRestored())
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

// What the map's layout has at these coordinates, whatever has been smashed since
static u32 LayoutTile(s32 x, s32 y)
{
    const struct MapLayout *layout = gMapHeader.mapLayout;

    if (x < 0 || y < 0 || x >= layout->width || y >= layout->height)
        return METATILE_General_Grass;
    return layout->map[x + y * layout->width] & MAPGRID_METATILE_ID_MASK;
}

static bool32 IsPavement(s32 x, s32 y)
{
    u32 tile = LayoutTile(x, y);

    return tile >= PAVEMENT_FIRST && tile < SOIL_FIRST;
}

static struct Lot FindLot(void)
{
    s32 x, y;
    struct Lot lot = {gMapHeader.mapLayout->width, gMapHeader.mapLayout->height, -1, -1};

    for (y = 0; y < gMapHeader.mapLayout->height; y++)
    {
        for (x = 0; x < gMapHeader.mapLayout->width; x++)
        {
            if (IsPavement(x, y))
            {
                lot.left = min(lot.left, x);
                lot.top = min(lot.top, y);
                lot.right = max(lot.right, x);
                lot.bottom = max(lot.bottom, y);
            }
        }
    }
    return lot;
}

// The number of the square a piece of pavement belongs to, or -1
static s32 SquareAt(const struct Lot *lot, s32 x, s32 y)
{
    s32 square;

    if (!IsPavement(x, y))
        return -1;
    square = (y - lot->top) / SQUARE_SIZE * ((lot->right - lot->left) / SQUARE_SIZE + 1) + (x - lot->left) / SQUARE_SIZE;
    return square < MAX_SQUARES ? square : -1;
}

static u32 SquareState(s32 square)
{
    if (square >= 0 && WildZone_IsMapRestored())
        return SQUARE_PLANTED;
    if (square < 0 || !IsLotStarted())
        return SQUARE_PAVED;
    if ((VarGet(VAR_DEPAVING_PLANTED) >> square) & 1)
        return SQUARE_PLANTED;
    return (VarGet(VAR_DEPAVING_SMASHED) >> square) & 1 ? SQUARE_SOIL : SQUARE_PAVED;
}

static bool32 IsPlanted(const struct Lot *lot, s32 x, s32 y)
{
    return SquareState(SquareAt(lot, x, y)) == SQUARE_PLANTED;
}

// Pavement gets a curb towards the squares that are green by now, on top of the ones it was laid with
static u32 PavementTile(const struct Lot *lot, s32 x, s32 y)
{
    u32 i, tile = LayoutTile(x, y), laid = 0, sides;

    if (tile >= EDGE_FIRST && tile < CORNER_FIRST)
        laid = sEdges[tile - EDGE_FIRST];
    sides = laid;
    if (IsPlanted(lot, x, y - 1))
        sides |= NORTH;
    if (IsPlanted(lot, x + 1, y))
        sides |= EAST;
    if (IsPlanted(lot, x, y + 1))
        sides |= SOUTH;
    if (IsPlanted(lot, x - 1, y))
        sides |= WEST;
    if (sides != laid)
    {
        for (i = 0; i < ARRAY_COUNT(sEdges); i++)
        {
            if (sEdges[i] == sides)
                return EDGE_FIRST + i;
        }
    }
    else if (sides == 0)
    {
        if (IsPlanted(lot, x - 1, y - 1))
            return CORNER_FIRST;
        if (IsPlanted(lot, x + 1, y - 1))
            return CORNER_FIRST + 1;
        if (IsPlanted(lot, x + 1, y + 1))
            return CORNER_FIRST + 2;
        if (IsPlanted(lot, x - 1, y + 1))
            return CORNER_FIRST + 3;
    }
    return tile;
}

// Which third of the soil's three by three a place in a square takes: a side, the middle or the other side
static u32 SoilThird(s32 at, s32 last)
{
    if (at % SQUARE_SIZE == 0)
        return 0;
    return at % SQUARE_SIZE == SQUARE_SIZE - 1 || at == last ? 2 : 1;
}

// The whole lot as it stands. Returns the squares that are not planted, a bit each
static u32 DrawLot(void)
{
    s32 x, y;
    u32 left = 0;
    struct Lot lot = FindLot();

    for (y = lot.top; y <= lot.bottom; y++)
    {
        for (x = lot.left; x <= lot.right; x++)
        {
            s32 square = SquareAt(&lot, x, y);
            u32 tile, state = SquareState(square), row = (y - lot.top) % SQUARE_SIZE, column = (x - lot.left) % SQUARE_SIZE;

            if (square < 0)
                continue;
            if (state != SQUARE_PLANTED)
                left |= 1 << square;
            if (state == SQUARE_PAVED)
                tile = PavementTile(&lot, x, y);
            else if (state == SQUARE_SOIL)
                tile = SOIL_FIRST + SoilThird(y - lot.top, lot.bottom - lot.top) * 3 + SoilThird(x - lot.left, lot.right - lot.left);
            else
                tile = (sFlowers[row] >> (square % 2 ? column : SQUARE_SIZE - 1 - column)) & 1 ? METATILE_FLOWERS : METATILE_General_Grass;
            MapGridSetMetatileIdAt(x + MAP_OFFSET, y + MAP_OFFSET, tile);
        }
    }
    return left;
}

const u8 *Depaving_GetScriptAt(s32 x, s32 y)
{
    struct Lot lot;
    s32 square;

    if (!IsParkingLot())
        return NULL;
    lot = FindLot();
    square = SquareAt(&lot, x - MAP_OFFSET, y - MAP_OFFSET);
    if (square < 0 || SquareState(square) == SQUARE_PLANTED)
        return NULL;
    gSpecialVar_0x8008 = square;
    return SquareState(square) == SQUARE_SOIL ? Depaving_EventScript_Soil : Depaving_EventScript_Pavement;
}

// The scripts' own (data/scripts/restoration_tasks.inc)

void Depaving_DrawLot(void)
{
    DrawLot();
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

// Before ChoosePartyMon: its screen says who is able
void Depaving_StartPicking(void)
{
    sPickingHelper = TRUE;
}

bool32 RestorationTask_IsPickingHelper(void)
{
    return sPickingHelper;
}

bool32 RestorationTask_CanHelp(struct Pokemon *mon)
{
    return CheckPavementBreaker(mon) == HELPER_FITS;
}

// After ChoosePartyMon. VAR_RESULT: a HELPER_ value; one that fits is the helper, and the task is under way
void Depaving_PickHelper(void)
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
    gSpecialVar_Result = CheckPavementBreaker(mon);
    if (gSpecialVar_Result == HELPER_FITS)
    {
        SetPickedHelper(mon);
        if (!IsLotStarted())
        {
            VarSet(VAR_DEPAVING_STARTED, WildZone_GetSpot() + 1);
            VarSet(VAR_DEPAVING_SMASHED, 0);
            VarSet(VAR_DEPAVING_PLANTED, 0);
        }
        UpdateFollowingPokemon();
    }
}

// VAR_RESULT: a LOT_ value
void Depaving_GetLotState(void)
{
    if (WildZone_IsMapRestored())
        gSpecialVar_Result = LOT_DONE;
    else if (IsLotStarted())
        gSpecialVar_Result = LOT_STARTED;
    else
        gSpecialVar_Result = VarGet(VAR_DEPAVING_STARTED) ? LOT_BUSY_ELSEWHERE : LOT_NEW;
}

// The lot is planted: its part of the biome is restored, and the next lot can start. VAR_RESULT and STR_VAR_2: the lots left
void Depaving_FinishLot(void)
{
    gSpecialVar_Result = WildZone_FinishSpot();
    ConvertIntToDecimalStringN(gStringVar2, gSpecialVar_Result, STR_CONV_MODE_LEFT_ALIGN, 2);
    VarSet(VAR_DEPAVING_STARTED, 0);
}

// VAR_RESULT: whether the helper is here; its nickname in STR_VAR_1
void Depaving_FindHelper(void)
{
    struct Pokemon *mon = RestorationTask_GetHelper();

    gSpecialVar_Result = mon != NULL;
    if (mon != NULL)
        BufferNickname(mon);
}

// The end of a task, before its lot is finished: its helper may follow from now on. VAR_RESULT and STR_VAR_1 as above
void Depaving_RewardHelper(void)
{
    struct Pokemon *mon = RestorationTask_GetHelper();
    u32 yes = TRUE;

    Depaving_FindHelper();
    if (mon != NULL)
        SetMonData(mon, MON_DATA_MAY_FOLLOW, &yes);
    SetPickedHelper(NULL);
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
