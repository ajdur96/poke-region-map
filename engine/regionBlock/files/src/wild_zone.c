// Badge levels, habitat restoration and evolved wild Pokemon (poke-region-map C2). The numbers per zone come from the
// Forge (encounters/encounterGen.js, zone_progression) through tools/export/regionEncounters.py; the rules here are
// the same as its levelPlan, which the Forge's previews show.
#include "global.h"
#include "event_data.h"
#include "random.h"
#include "rtc.h"
#include "wild_encounter.h"
#include "wild_zone.h"
#include "constants/flags.h"
#include "constants/item.h"
#include "constants/vars.h"

#define CHAMPION_CAP 68
#define EVOLVE_RAMP  10 // levels from the first chance to evolve to a certain one

// The next gym's ace, by badges held; after the eighth, the Elite Four.
static const u8 sLevelCaps[NUM_BADGES + 1] = {15, 19, 24, 29, 31, 33, 42, 46, 58};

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

static bool32 IsRestored(const struct WildPokemonHeader *header)
{
    return FlagGet(FLAG_RESTORED_T1 + header->biome - 1) || (header->spot != 0 && FlagGet(FLAG_RESTORED_SPOT_1 + header->spot - 1));
}

bool32 WildZone_IsInUse(const struct WildPokemonHeader *header)
{
    return header->biome == 0 || IsRestored(header) == header->restored;
}

static const struct WildPokemonHeader *CurrentMapHeader(void)
{
    u32 id = GetCurrentMapWildMonHeaderId();

    return id == HEADER_NONE ? NULL : &gWildMonHeaders[id];
}

u32 WildZone_GetSpot(void)
{
    const struct WildPokemonHeader *header = CurrentMapHeader();

    return header == NULL ? 0 : header->spot;
}

bool32 WildZone_IsMapRestored(void)
{
    const struct WildPokemonHeader *header = CurrentMapHeader();

    return header != NULL && header->biome != 0 && IsRestored(header);
}

u32 WildZone_FinishSpot(void)
{
    const struct WildPokemonHeader *current = CurrentMapHeader(), *header;
    u8 counted[RESTORED_SPOTS_MAX + 1] = {0};
    u32 left = 0;

    if (current == NULL || current->biome == 0)
        return 0;
    if (current->spot != 0)
    {
        FlagSet(FLAG_RESTORED_SPOT_1 + current->spot - 1);
        for (header = gWildMonHeaders; header->mapGroup != MAP_GROUP(MAP_UNDEFINED); header++)
        {
            if (header->biome == current->biome && !counted[header->spot] && !IsRestored(header))
            {
                counted[header->spot] = TRUE;
                left++;
            }
        }
    }
    if (left == 0)
        FlagSet(FLAG_RESTORED_T1 + current->biome - 1);
    return left;
}

void WildZone_GetLevelRange(const struct WildZone *zone, u8 *min, u8 *max)
{
    u32 cap = FlagGet(FLAG_SYS_GAME_CLEAR) ? CHAMPION_CAP : sLevelCaps[CountBadges()];

    *min = zone->floor;
    *max = cap + zone->topOffset;
    if (*max < *min)
        *max = *min;
}

bool32 WildZone_IsSlotOpen(const struct WildPokemonInfo *info, u32 slot)
{
    return info->unlockBadges == NULL || info->unlockBadges[slot] <= CountBadges();
}

u8 WildZone_ChooseLevel(const struct WildPokemonInfo *info, u8 slot, enum WildPokemonArea area)
{
    struct WildPokemon mon;

    if (info->zone == NULL)
        return ChooseWildMonLevel(info->wildPokemon, slot, area);
    mon.species = info->wildPokemon[slot].species;
    WildZone_GetLevelRange(info->zone, &mon.minLevel, &mon.maxLevel);
    if (LURE_STEP_COUNT != 0)
        return mon.maxLevel + 1; // as ChooseWildMonLevel does, which would look through a whole table here
    return ChooseWildMonLevel(&mon, 0, area);
}

static u16 EvolveOnce(const struct WildZone *zone, u16 species, u32 level, enum TimeOfDay timeOfDay)
{
    const struct WildEvolution *evolutions = zone->evolutions;
    u32 i, total = 0, threshold = 0, roll;

    for (i = 0; i < zone->evolutionCount; i++)
    {
        if (evolutions[i].from == species)
        {
            total += evolutions[i].shares[timeOfDay];
            threshold = evolutions[i].level;
        }
    }
    if (total == 0 || level <= threshold || Random() % EVOLVE_RAMP >= level - threshold)
        return species;

    roll = Random() % total;
    for (i = 0; i < zone->evolutionCount; i++)
    {
        if (evolutions[i].from == species)
        {
            if (roll < evolutions[i].shares[timeOfDay])
                return evolutions[i].to;
            roll -= evolutions[i].shares[timeOfDay];
        }
    }
    return species;
}

u16 WildZone_Evolve(const struct WildZone *zone, u16 species, u32 level)
{
    enum TimeOfDay timeOfDay;
    u16 next;

    if (zone == NULL)
        return species;
    timeOfDay = GetTimeOfDay();
    while ((next = EvolveOnce(zone, species, level, timeOfDay)) != species)
        species = next;
    return species;
}

u16 WildZone_RollSpecies(const struct WildPokemonInfo *info, u8 slot, enum WildPokemonArea area)
{
    u16 species = info->wildPokemon[slot].species;

    if (info->zone == NULL)
        return species;
    return WildZone_Evolve(info->zone, species, WildZone_ChooseLevel(info, slot, area));
}

bool32 WildZone_CanMeet(const struct WildPokemonInfo *info, u16 species, u32 slots, enum TimeOfDay timeOfDay)
{
    const struct WildZone *zone = info->zone;
    u32 i;
    u8 min, max;

    // back along the species' line to the one the table lists
    while (TRUE)
    {
        for (i = 0; i < slots; i++)
        {
            if (info->wildPokemon[i].species == species && WildZone_IsSlotOpen(info, i))
                return TRUE;
        }
        if (zone == NULL)
            return FALSE;
        WildZone_GetLevelRange(zone, &min, &max);
        for (i = 0; i < zone->evolutionCount; i++)
        {
            if (zone->evolutions[i].to == species && zone->evolutions[i].shares[timeOfDay] != 0 && zone->evolutions[i].level < max)
                break;
        }
        if (i == zone->evolutionCount)
            return FALSE;
        species = zone->evolutions[i].from;
    }
}
