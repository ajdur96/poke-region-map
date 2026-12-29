# Engine C handoff, 2026-12-29 (C2, the restoration switch)

1. **Phase** C2, habitat restoration in game (encounters › Stage 7). Branch `claude/project-thread-lqlft4`.
2. **Added:**
    - `encounters/restorationTables.js`: `gameFile()` makes the file for the game: the tables before, and under `restoration` each map's biome and the tables after. The Forge's ENCOUNTER TABLES button downloads it; `--game FILE` writes it from a zone export.
    - `tools/export/regionEncounters.py`: two entries per map in the region block, now format 8.
    - `engine/regionBlock`: `WildZone_IsInUse` picks the entry; `hooks.patch` calls it from `wild_encounter.c`, `match_call.c` and `pokedex_area_screen.c`, and names 25 flags in `constants/flags.h`.
    - Tests: `testWildZone.py`, `testRegionEvents.py`, `testRestorationTables.js`, and `tests/emu/regionEncounterTest.py`, which rolls two biomes in game with neither, one or the other restored.
    - The Forge (next PR, 2026-12-29): the Dex page has a switch per biome (`restoredBiomes`, `RestorationTables.mixed`) in place of the Region variety slider and the Habitats menu. Starters and the Safari Zone now avoid both sets of tables.
3. **How a task finishes:** `setflag FLAG_RESTORED_<biome code>`. Nothing else is needed; the save keeps it.
4. **For Hub:**
    - ROMs written before need a new engine build: the block format went from 7 to 8.
    - Table files exported before still work, as one set with badge unlocks. Export again to get both.
    - Flags `0x021` to `0x039` are taken.
    - `encounters.py` (X3, compiled tables) installs only the tables before.
5. **Questions for the owner:** none open.
6. **Not built:** counting the Dex per biome, showing who is a local, the professor's call, the tasks, the minigames, and the livestock map.
7. **Next step:** depaving (T7) as the first task, which ends by setting its flag.
