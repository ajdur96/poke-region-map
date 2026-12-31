# Handoff: the collapsed roost, the caves' restoration task (S1, 2026-12-31)

1. **Added**
    - `overworld/solver/roosts.js`: `chooseRoosts(solved)` picks a dead end on one floor of each cave, draws its way in and a patch of daylight, and places the Hiker and up to three flyers. Breakable rocks that shut the same dead end go, and boulders too where a cave has no other.
    - `engine/restorationTasks`: the rocks, the daylight (`drawRoost.py`, metatiles `0x3EE` to `0x3F4`) and the script. `enginePatches.layTiles` can now copy a metatile of the tileset it adds to (`copy`), so no pixel of the game is in this repo. The volcano copy shares the Cave tileset's 8x8 tiles and only gets the metatiles (`copies`).
    - `tools/export/solvedRegion.py`: scripts and people of a floor with `roost`.
    - `tests/fixtures/playtest-package` has a cave now, east of the meadow. `tests/emu/roostTest.py` holds the playthrough, and `playtestTest.py` runs it with the others in CI.
    - Test builds of the tasks have no random wild Pokemon any more, so the test walks through tall grass and caves.
2. **For Hub**
    - `VAR_TEMP_9` is taken on a floor with a roost, and `FLAG_TEMP_1C` to `1E` for its flyers, so such a floor keeps at most 11 breakable rocks (`ROCKS`).
    - Mines, sewers, sea caves and ice caves are other biomes and have none.
3. **Checked:** 57 generated caves and both of Arlington's have room; the volcano look too, 8 of 8, but it was not played in the emulator.
4. **Next:** more tasks (owner, 2026-12-31), in Claude's order: lakes, the coastal sea, then the job lot.
