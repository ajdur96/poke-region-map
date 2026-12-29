#ifndef GUARD_CONSTANTS_RESTORATION_TASKS_H
#define GUARD_CONSTANTS_RESTORATION_TASKS_H

// A biome's number in the wild tables and on a caught Pokemon: its place among the FLAG_RESTORED_ flags, from 1; 0 is none
#define BIOME_T7 (FLAG_RESTORED_T7 - FLAG_RESTORED_T1 + 1)

// Unused in the engine; don't give them to anything else
#define VAR_DEPAVING_STARTED VAR_UNUSED_0x40F8
#define VAR_DEPAVING_SMASHED VAR_UNUSED_0x40F9 // a bit for each patch
#define VAR_DEPAVING_PLANTED VAR_UNUSED_0x40FA

#endif // GUARD_CONSTANTS_RESTORATION_TASKS_H
