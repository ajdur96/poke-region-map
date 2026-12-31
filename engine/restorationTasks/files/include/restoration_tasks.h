#ifndef GUARD_RESTORATION_TASKS_H
#define GUARD_RESTORATION_TASKS_H

// The tasks that restore a biome (poke-region-map; docs/specs/restoration-tasks.md). The player picks a Pokemon that was
// caught in the biome and fits the task's role. It does the work, and from then on it may follow the player anywhere.

// The one picked for the task under way on this map, or NULL
struct Pokemon *RestorationTask_GetHelper(void);

// The Pokemon that follows the player now, or NULL: a task's helper, otherwise the first able one of the party if it has
// helped in a task before (MON_DATA_MAY_FOLLOW)
struct Pokemon *RestorationTask_GetFollower(void);

// Whether the party screen is open to pick a helper, and whether a Pokemon could be picked: ABLE! or NOT ABLE! there
bool32 RestorationTask_IsPickingHelper(void);
bool32 RestorationTask_CanHelp(struct Pokemon *mon);

// The script for a task's own ground at these coordinates, or NULL
const u8 *RestorationTask_GetScriptAt(s32 x, s32 y);

// Whether the player rides the helper after the ones who muddy a lake or eat a reef: nobody else in the water gets in the way
bool32 RestorationTask_IsChasing(void);

// Whether the Pokemon that follows the player does so under water too, and what it says there: script, unless a task has something else
bool32 RestorationTask_SwimsAlong(void);
const u8 *RestorationTask_GetFollowerScript(const u8 *script);

// After every step of the player: what the helper leaves behind. Returns the script that follows from it, or NULL
const u8 *RestorationTask_TakeStep(void);

#endif // GUARD_RESTORATION_TASKS_H
