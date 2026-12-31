# Handoff: the littered bank, the shorelines' restoration task (MT1, 2026-12-31)

1. **Added**
    - `overworld/solver/shores.js`: `chooseShores(solved, portions)` places five heaps right beside the water of one map in each portion, marks the grass round them for litter, and places the child who asks. No heap cuts anything off.
    - `engine/restorationTasks`: litter and three heaps (`drawShore.py`, `shoreTiles.json`), who is stranded, the hauling, digging and turning over, and the script.
    - `tools/export/solvedRegion.py`: scripts and people of a square with `shore`.
    - `tests/fixtures/playtest-package`: the bank is on the map between the two towns. `playtestTest.py` has a fourth playthrough, `--only shore` (`shoreTest.py`).
2. **For Hub**
    - `VAR_TEMP_7` is 0xFF on such a map (it counts raiders on a reef's), and `FLAG_TEMP_19` to `1D` and `VAR_OBJ_GFX_ID_0` to `4` are taken.
    - Petalburg and Rustboro have one metatile left between the reef's and the lot's: `0x3BF`.
    - Litter belongs to the nearest heap, in `shores.js` and `restoration_tasks.c`: change both or neither.
3. **Checked:** four made-up shores (`testShores.js`), one played in the emulator with a save in the middle. The same day the newer tasks were played on Arlington's own maps (its mine, sewer, sea cave, 2 caves, 3 lakes, 5 reefs and the shore): 14 of 14 passed.
4. **Mine:** heaps can jam against each other in a few places (133 of the 16,262 ways they can lie in Arlington's mine). Leaving the floor puts loose heaps back, the miner now says so, and `scrapTest.py` walks out and in once to hold the game to it.
5. **Next:** every biome on Arlington's map has its task. Rivers (F1) were built the same day; the biomes Arlington lacks come after that.
