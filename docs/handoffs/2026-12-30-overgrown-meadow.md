# Handoff: the overgrown meadow, the grassland's restoration task (T4, 2026-12-30)

1. **Added**
    - `overworld/solver/meadows.js`: `chooseMeadows(solved, portions)` draws a meadow on one map of each grassland portion, on open grass. Everything else stays within reach while it is overgrown, and it keeps out of sight of the next map.
    - `engine/restorationTasks`: the growth, fire and ash (`drawMeadow.py`, metatiles `0x3E1` to `0x3ED`) and the script. The layout holds the meadow in metatiles of its own, so it can have any shape, and the game draws the growth over it.
    - `tools/export/solvedRegion.py`: the load script and the Picnicker of a square with `meadow`.
    - Tests: `testMeadows.js`, `tests/emu/meadowTest.py` with `tests/fixtures/meadow-package`. `tests/emu/taskScene.py` is what it shares with the logs' test. To play all tasks in one region: `python3 tools/export/playTask.py`; `tests/emu/playtestTest.py` plays them in a row.
    - Fixed on the way: A pressed right after picking a helper, before any step, walked the player two tiles forward. Fallen logs now keep out of sight of the next map.
2. **For Hub**
    - `VAR_TEMP_A` and `VAR_TEMP_B` are taken on a map with a meadow. The task shares `VAR_UNUSED_0x40F8` to `0x40FA` with the others.
    - No free palette is needed, only about 32 tiles, so other tilesets can have it too: add them to `FOLDERS` in `drawMeadow.py` and to `SETS` in `meadows.js`. Mauville and Slateport have no room.
3. **Checked:** all 11 grassland portions of Arlington have room, and one was played from start to end, grazed and burnt.
4. **Next (owner, 2026-12-31):** more tasks, then the job lot.
