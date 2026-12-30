# Engine C handoff, 2026-12-29 (C2, restoring a biome in portions)

1. **Phase** C2, habitat restoration in game (encounters › Stage 7). Branch `claude/project-thread-lqlft4`.
2. **Added:**
    - `encounters/restorationSpots.js`: `choose()` places the task spots of every biome and says which maps each restores. The rate is `FAMILIES`.
    - `encounters/restorationTables.js`: `build()` returns `spots`, `gameFile()` writes `restoration.spots`, and `mixed()` takes spot numbers beside biome codes.
    - `tools/export/regionEncounters.py`: a spot number per map in the region block, now format 9.
    - `engine/regionBlock`: `WildZone_IsMapRestored`, `WildZone_GetSpot` and `WildZone_FinishSpot`, which returns the spots left in the biome and sets the biome's flag at the last.
    - `engine/restorationTasks`: a parking lot is known by its spot. The gardener says how many lots are left, or that another is under way.
    - Tests: random mixes of finished spots in `testRestorationTables.js`, `testSpots` in `testWildZone.py`, `testRegionEvents.py`, and `depavingTest.py`, where finishing one of two lots restores only its own maps.
3. **How a task finishes:** its C calls `WildZone_FinishSpot`. `setflag FLAG_RESTORED_<biome code>` still restores a whole biome.
4. **For Hub:**
    - ROMs written before need a new engine build: the block format went from 8 to 9.
    - Table files exported before still work, and restore a biome whole. Export again to get spots.
    - Flags `0x493` to `0x4EF` are taken, 93 spots at most.
5. **Questions for the owner:** should each region set its own rate instead of 1 spot per 10 families? Asked on a card.
6. **Not built:** the scenery of any spot but the test lot, a switch per spot in the Forge, and the lasting changes of the other tasks.
7. **Next step:** a parking lot in each of Arlington's 16 towns, then the job lot.
