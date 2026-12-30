#ifndef GUARD_WILD_ZONE_H
#define GUARD_WILD_ZONE_H

// Badge levels, habitat restoration and evolved wild Pokemon (poke-region-map C2; EN-09, PL-09; encounters, Stage 7).
// A wild table with a zone (WildPokemonInfo.zone, only in the region block) goes by these rules. One without, such as
// every compiled table, plays as the engine's own.

#include "wild_encounter.h"

// One evolution a zone's wild Pokemon can have: past level, the chance rises by a tenth a level.
struct WildEvolution
{
    u16 from;
    u16 to;
    u8 level;
    u8 shares[TIMES_OF_DAY_COUNT]; // weight among the branches of the same Pokemon, by time of day; 0 = not then
};

struct WildZone
{
    u8 floor;      // lowest level, whatever the badges
    s8 topOffset;  // highest level, from the badge cap
    u16 evolutionCount;
    const struct WildEvolution *evolutions;
};

// Whether a map's entry in the wild tables is the one to use now. A map in a biome has one for before and one for after the
// map is restored, and goes by the second from the next encounter on. A biome is restored in portions: every map has the number
// of the spot whose task restores it (encounters/restorationSpots.js), with a flag for each, from FLAG_RESTORED_SPOT_1. The last
// spot of a biome sets the biome's own flag too, FLAG_RESTORED_T2 for example (the code of its IUCN GET biome). A script can also
// set that one by itself, which restores all of the biome.
bool32 WildZone_IsInUse(const struct WildPokemonHeader *header);

// The current map: the number of its spot, 0 without one; whether it is restored.
u32 WildZone_GetSpot(void);
bool32 WildZone_IsMapRestored(void);
// The task of the current map's spot is done. Returns how many spots of the biome are left; at 0 the biome is restored.
u32 WildZone_FinishSpot(void);

void WildZone_GetLevelRange(const struct WildZone *zone, u8 *min, u8 *max);
bool32 WildZone_IsSlotOpen(const struct WildPokemonInfo *info, u32 slot);
u8 WildZone_ChooseLevel(const struct WildPokemonInfo *info, u8 slot, enum WildPokemonArea area);
u16 WildZone_Evolve(const struct WildZone *zone, u16 species, u32 level);
// The species an encounter in this slot would show, for a map's rumours.
u16 WildZone_RollSpecies(const struct WildPokemonInfo *info, u8 slot, enum WildPokemonArea area);
// Whether a table can give the species now, evolved or not, at the time of day the table is for.
bool32 WildZone_CanMeet(const struct WildPokemonInfo *info, u16 species, u32 slots, enum TimeOfDay timeOfDay);

#endif // GUARD_WILD_ZONE_H
