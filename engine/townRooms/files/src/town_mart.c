// What the towns' Poké Marts sell (poke-region-map). The basics are the same in every town and each badge adds to them; nothing ever leaves.
// On top of them each town has a local shelf no other town of its region has, whose items come with the badges too, and some towns pay
// double for goods that are scarce there. Which town has which shelf: overworld/solver/martShelves.js.
#include "global.h"
#include "event_data.h"
#include "shop.h"
#include "string_util.h"
#include "town_mart.h"
#include "constants/flags.h"
#include "constants/items.h"

enum LocalSlot { SLOT_HELD, SLOT_FOOD, SLOT_BERRY, SLOT_BATTLE, SLOT_BALL, SLOT_TM, SLOT_EVOLUTION, SLOT_VITAMIN, SLOT_MINT, NUM_SLOTS };

// the badges a player needs for each kind of local item
static const u8 sSlotBadges[NUM_SLOTS] = {
    [SLOT_HELD] = 0, [SLOT_FOOD] = 0, [SLOT_BERRY] = 1, [SLOT_BATTLE] = 2, [SLOT_BALL] = 3, [SLOT_TM] = 4, [SLOT_EVOLUTION] = 5, [SLOT_VITAMIN] = 6, [SLOT_MINT] = 7,
};

struct BasicItem
{
    u16 item;
    u16 badges;
};

// balls, healing, cures, Repels; the local shelf comes after the balls
#define NUM_BASIC_BALLS 3
static const struct BasicItem sBasics[] = {
    {ITEM_POKE_BALL, 0}, {ITEM_GREAT_BALL, 2}, {ITEM_ULTRA_BALL, 5},
    {ITEM_POTION, 0}, {ITEM_SUPER_POTION, 1}, {ITEM_HYPER_POTION, 4}, {ITEM_MAX_POTION, 7}, {ITEM_FULL_RESTORE, 8}, {ITEM_REVIVE, 3},
    {ITEM_ANTIDOTE, 0}, {ITEM_PARALYZE_HEAL, 0}, {ITEM_AWAKENING, 0}, {ITEM_BURN_HEAL, 0}, {ITEM_ICE_HEAL, 0}, {ITEM_FULL_HEAL, 6},
    {ITEM_REPEL, 0}, {ITEM_SUPER_REPEL, 3}, {ITEM_MAX_REPEL, 6}, {ITEM_ESCAPE_ROPE, 0},
};

struct LocalShelf
{
    u16 items[NUM_SLOTS];   // ITEM_NONE where the town has nothing of that kind
    u16 buys[3];            // what it pays double for
    const u8 *buysName;     // as the clerk says it
};

static const u8 sText_Stardust[] = _("Stardust and Star Pieces");
static const u8 sText_RareBones[] = _("Rare Bones");
static const u8 sText_Mushrooms[] = _("mushrooms of any kind");
static const u8 sText_Pearls[] = _("Pearls of any kind");
static const u8 sText_Honey[] = _("Honey");
static const u8 sText_Nuggets[] = _("Nuggets of any size");

// In the order of SHELVES in martShelves.js and townRooms.py. The single-use field items go here once they exist.
static const struct LocalShelf sShelves[] = {
    { // shelf sea
        .items = {[SLOT_HELD] = ITEM_MYSTIC_WATER, [SLOT_BALL] = ITEM_DIVE_BALL, [SLOT_EVOLUTION] = ITEM_WATER_STONE, [SLOT_BERRY] = ITEM_PASSHO_BERRY, [SLOT_TM] = ITEM_TM_WATER_PULSE},
        .buys = {ITEM_STARDUST, ITEM_STAR_PIECE}, .buysName = sText_Stardust,
    },
    { // shelf beach
        .items = {[SLOT_HELD] = ITEM_SHELL_BELL, [SLOT_BALL] = ITEM_LOVE_BALL, [SLOT_EVOLUTION] = ITEM_PRISM_SCALE, [SLOT_FOOD] = ITEM_BIG_MALASADA, [SLOT_TM] = ITEM_TM_REST, [SLOT_MINT] = ITEM_RELAXED_MINT},
    },
    { // shelf lake
        .items = {[SLOT_HELD] = ITEM_DRAGON_FANG, [SLOT_BALL] = ITEM_LURE_BALL, [SLOT_EVOLUTION] = ITEM_DRAGON_SCALE, [SLOT_FOOD] = ITEM_FRESH_WATER, [SLOT_BERRY] = ITEM_HABAN_BERRY, [SLOT_TM] = ITEM_TM_DRAGON_CLAW, [SLOT_VITAMIN] = ITEM_HP_UP},
    },
    { // shelf riverbank
        .items = {[SLOT_HELD] = ITEM_DAMP_ROCK, [SLOT_BALL] = ITEM_NET_BALL, [SLOT_EVOLUTION] = ITEM_KINGS_ROCK, [SLOT_BERRY] = ITEM_WACAN_BERRY, [SLOT_TM] = ITEM_TM_RAIN_DANCE, [SLOT_VITAMIN] = ITEM_ZINC, [SLOT_BATTLE] = ITEM_X_SP_DEF},
    },
    { // shelf trees
        .items = {[SLOT_HELD] = ITEM_SILVER_POWDER, [SLOT_BALL] = ITEM_NEST_BALL, [SLOT_EVOLUTION] = ITEM_LEAF_STONE, [SLOT_FOOD] = ITEM_OLD_GATEAU, [SLOT_BERRY] = ITEM_TANGA_BERRY, [SLOT_TM] = ITEM_TM_GIGA_DRAIN},
    },
    { // shelf grass
        .items = {[SLOT_HELD] = ITEM_SILK_SCARF, [SLOT_BALL] = ITEM_FAST_BALL, [SLOT_EVOLUTION] = ITEM_SHINY_STONE, [SLOT_BERRY] = ITEM_CHILAN_BERRY, [SLOT_TM] = ITEM_TM_FACADE, [SLOT_VITAMIN] = ITEM_CARBOS, [SLOT_BATTLE] = ITEM_X_SPEED},
    },
    { // shelf crops
        .items = {[SLOT_HELD] = ITEM_MIRACLE_SEED, [SLOT_BALL] = ITEM_FRIEND_BALL, [SLOT_EVOLUTION] = ITEM_SUN_STONE, [SLOT_FOOD] = ITEM_MOOMOO_MILK, [SLOT_BERRY] = ITEM_RINDO_BERRY, [SLOT_TM] = ITEM_TM_SUNNY_DAY},
        .buys = {ITEM_RARE_BONE}, .buysName = sText_RareBones,
    },
    { // shelf dry
        .items = {[SLOT_HELD] = ITEM_SOFT_SAND, [SLOT_BALL] = ITEM_HEAVY_BALL, [SLOT_EVOLUTION] = ITEM_FIRE_STONE, [SLOT_FOOD] = ITEM_LAVA_COOKIE, [SLOT_BERRY] = ITEM_OCCA_BERRY, [SLOT_TM] = ITEM_TM_SANDSTORM},
    },
    { // shelf builtUp
        .items = {[SLOT_HELD] = ITEM_BLACK_GLASSES, [SLOT_BALL] = ITEM_LUXURY_BALL, [SLOT_EVOLUTION] = ITEM_UPGRADE, [SLOT_FOOD] = ITEM_LUMIOSE_GALETTE, [SLOT_TM] = ITEM_TM_THIEF, [SLOT_MINT] = ITEM_NAUGHTY_MINT},
        .buys = {ITEM_TINY_MUSHROOM, ITEM_BIG_MUSHROOM, ITEM_BALM_MUSHROOM}, .buysName = sText_Mushrooms,
    },
    { // shelf height
        .items = {[SLOT_HELD] = ITEM_SHARP_BEAK, [SLOT_BALL] = ITEM_MOON_BALL, [SLOT_EVOLUTION] = ITEM_MOON_STONE, [SLOT_BERRY] = ITEM_COBA_BERRY, [SLOT_TM] = ITEM_TM_AERIAL_ACE},
        .buys = {ITEM_PEARL, ITEM_BIG_PEARL, ITEM_PEARL_STRING}, .buysName = sText_Pearls,
    },
    { // shelf relief
        .items = {[SLOT_HELD] = ITEM_HARD_STONE, [SLOT_BALL] = ITEM_DUSK_BALL, [SLOT_EVOLUTION] = ITEM_DUSK_STONE, [SLOT_BERRY] = ITEM_CHARTI_BERRY, [SLOT_TM] = ITEM_TM_ROCK_TOMB, [SLOT_BATTLE] = ITEM_X_DEFENSE},
    },
    { // shelf flat
        .items = {[SLOT_HELD] = ITEM_MAGNET, [SLOT_BALL] = ITEM_QUICK_BALL, [SLOT_EVOLUTION] = ITEM_THUNDER_STONE, [SLOT_TM] = ITEM_TM_SHOCK_WAVE, [SLOT_VITAMIN] = ITEM_CALCIUM, [SLOT_BATTLE] = ITEM_X_SP_ATK},
    },
    { // shelf mixed
        .items = {[SLOT_HELD] = ITEM_SCOPE_LENS, [SLOT_BALL] = ITEM_REPEAT_BALL, [SLOT_EVOLUTION] = ITEM_LINKING_CORD, [SLOT_TM] = ITEM_TM_HIDDEN_POWER, [SLOT_VITAMIN] = ITEM_PROTEIN, [SLOT_BATTLE] = ITEM_X_ACCURACY, [SLOT_MINT] = ITEM_SERIOUS_MINT},
    },
    { // shelf cold
        .items = {[SLOT_HELD] = ITEM_NEVER_MELT_ICE, [SLOT_BALL] = ITEM_TIMER_BALL, [SLOT_EVOLUTION] = ITEM_ICE_STONE, [SLOT_FOOD] = ITEM_CASTELIACONE, [SLOT_BERRY] = ITEM_YACHE_BERRY, [SLOT_TM] = ITEM_TM_HAIL},
        .buys = {ITEM_HONEY}, .buysName = sText_Honey,
    },
    { // shelf junction
        .items = {[SLOT_HELD] = ITEM_QUICK_CLAW, [SLOT_BALL] = ITEM_LEVEL_BALL, [SLOT_EVOLUTION] = ITEM_METAL_COAT, [SLOT_VITAMIN] = ITEM_IRON, [SLOT_BATTLE] = ITEM_X_ATTACK, [SLOT_MINT] = ITEM_HASTY_MINT},
    },
    { // shelf remote
        .items = {[SLOT_HELD] = ITEM_SPELL_TAG, [SLOT_BALL] = ITEM_HEAL_BALL, [SLOT_EVOLUTION] = ITEM_DAWN_STONE, [SLOT_FOOD] = ITEM_REVIVAL_HERB, [SLOT_BERRY] = ITEM_KASIB_BERRY, [SLOT_MINT] = ITEM_QUIET_MINT},
        .buys = {ITEM_NUGGET, ITEM_BIG_NUGGET}, .buysName = sText_Nuggets,
    },
};

static EWRAM_DATA u16 sForSale[NUM_SLOTS + ARRAY_COUNT(sBasics) + 1] = {0};      // the shop reads its list as long as it is open
static EWRAM_DATA const struct LocalShelf *sOpenShelf = NULL;                       // the Mart the player deals with, NULL everywhere else

static const struct LocalShelf *ShelfHere(void)
{
    return &sShelves[gSpecialVar_0x8004 < ARRAY_COUNT(sShelves) ? gSpecialVar_0x8004 : 0];
}

static u32 CountBadges(void)
{
    u32 i, count = 0;

    for (i = 0; i < NUM_BADGES; i++)
    {
        if (FlagGet(FLAG_BADGE01_GET + i))
            count++;
    }
    return count;
}

// VAR_0x8004: the town's shelf. VAR_RESULT: does it pay double for something, then named in gStringVar1
void TownMart_Greet(void)
{
    const struct LocalShelf *shelf = ShelfHere();

    gSpecialVar_Result = shelf->buysName != NULL;
    if (shelf->buysName != NULL)
        StringCopy(gStringVar1, shelf->buysName);
}

static u32 AddBasics(u32 from, u32 to, u32 badges, u32 count)
{
    u32 i;

    for (i = from; i < to; i++)
    {
        if (badges >= sBasics[i].badges)
            sForSale[count++] = sBasics[i].item;
    }
    return count;
}

// VAR_0x8004: the town's shelf. A Poké Ball comes first, as in Emerald: a player who only presses A must not spend all the money on a held item
void TownMart_Open(void)
{
    u32 i, badges = CountBadges(), count = AddBasics(0, NUM_BASIC_BALLS, badges, 0);

    sOpenShelf = ShelfHere();
    for (i = 0; i < NUM_SLOTS; i++)
    {
        if (sOpenShelf->items[i] != ITEM_NONE && badges >= sSlotBadges[i])
            sForSale[count++] = sOpenShelf->items[i];
    }
    sForSale[AddBasics(NUM_BASIC_BALLS, ARRAY_COUNT(sBasics), badges, count)] = ITEM_NONE;
    CreatePokemartMenu(sForSale);
}

void TownMart_Close(void)
{
    sOpenShelf = NULL;
}

// How many times the usual price the player gets for an item
u32 TownMart_BuyerFactor(enum Item itemId)
{
    u32 i;

    if (sOpenShelf != NULL && itemId != ITEM_NONE)
    {
        for (i = 0; i < ARRAY_COUNT(sOpenShelf->buys); i++)
        {
            if (sOpenShelf->buys[i] == itemId)
                return 2;
        }
    }
    return 1;
}
