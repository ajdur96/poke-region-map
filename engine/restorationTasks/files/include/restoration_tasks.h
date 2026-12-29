#ifndef GUARD_RESTORATION_TASKS_H
#define GUARD_RESTORATION_TASKS_H

// The tasks that restore a biome (poke-region-map; docs/specs/restoration-tasks.md). A Pokemon caught in the biome that
// fits the task's role does the work: it is the only one that ever follows the player, and only on the task's map.

// The Pokemon that follows the player here, or NULL: nothing follows anywhere but on the map of a task under way
struct Pokemon *RestorationTask_GetFollower(void);

// T7, depaving: the script for what stands at these coordinates, or NULL
const u8 *Depaving_GetScriptAt(s32 x, s32 y);

#endif // GUARD_RESTORATION_TASKS_H
