#ifndef GUARD_RESTORATION_TASKS_H
#define GUARD_RESTORATION_TASKS_H

// The tasks that restore a biome (poke-region-map; docs/specs/restoration-tasks.md). The player picks a Pokemon that was
// caught in the biome and fits the task's role. It does the work, and from then on it may follow the player anywhere.

// The one picked for the task under way on this map, or NULL
struct Pokemon *RestorationTask_GetHelper(void);

// The Pokemon that follows the player now, or NULL: a task's helper, otherwise the first able one of the party if it has
// helped in a task before (MON_DATA_MAY_FOLLOW)
struct Pokemon *RestorationTask_GetFollower(void);

// T7, depaving: the script for what stands at these coordinates, or NULL
const u8 *Depaving_GetScriptAt(s32 x, s32 y);

#endif // GUARD_RESTORATION_TASKS_H
