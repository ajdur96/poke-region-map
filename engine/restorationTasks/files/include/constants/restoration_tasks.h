#ifndef GUARD_CONSTANTS_RESTORATION_TASKS_H
#define GUARD_CONSTANTS_RESTORATION_TASKS_H

// A biome's number in the wild tables and on a caught Pokemon: its place among the FLAG_RESTORED_ flags, from 1; 0 is none
#define BIOME_T7 (FLAG_RESTORED_T7 - FLAG_RESTORED_T1 + 1)

// Unused in the engine; don't give them to anything else
#define VAR_DEPAVING_STARTED VAR_UNUSED_0x40F8 // 1 + the spot of the lot under way
#define VAR_DEPAVING_SMASHED VAR_UNUSED_0x40F9 // a bit for each square
#define VAR_DEPAVING_PLANTED VAR_UNUSED_0x40FA

// Whether a Pokemon can help with a task
#define HELPER_FITS       0
#define HELPER_NOT_PICKED 1
#define HELPER_NOT_ABLE   2 // fainted, or an Egg
#define HELPER_WRONG_KIND 3 // not on the role's list
#define HELPER_NOT_LOCAL  4 // not caught in the biome

// A parking lot, as its gardener sees it
#define LOT_NEW            0
#define LOT_STARTED        1
#define LOT_BUSY_ELSEWHERE 2 // another lot is under way
#define LOT_DONE           3

#endif // GUARD_CONSTANTS_RESTORATION_TASKS_H
