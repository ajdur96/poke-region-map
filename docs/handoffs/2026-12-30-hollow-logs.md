# Handoff: hollow logs, the forest's restoration task (T2, 2026-12-30)

1. **Added**
    - `overworld/solver/logs.js`: `chooseLogs(solved, portions)` puts four fallen logs on one map of each forest portion. A portion is a T2 spot of `encounters/restorationSpots.js`. Every place on the map stays within reach.
    - `engine/restorationTasks`: the logs' script and metatiles `0x3DD` to `0x3E0`. The layout holds hollow logs, and the game closes the ones that aren't carved yet. The helper functions are shared with depaving now (`RestorationTask_…`).
    - `tools/export/solvedRegion.py`: the scripts, the Bug Catcher and the newcomers of a square with `logs`.
    - Tests: `testLogs.js`, `tests/emu/hollowLogsTest.py` with `tests/fixtures/hollow-logs-package`. To play it: `python3 tools/export/playTask.py`.
2. **For Hub**
    - `VAR_TEMP_F` and `FLAG_TEMP_1C` to `FLAG_TEMP_1F` are taken on a map with logs, and so are `VAR_OBJ_GFX_ID_0` to `VAR_OBJ_GFX_ID_3`.
    - One task is under way at a time, over all biomes: they share `VAR_UNUSED_0x40F8` to `0x40FA`.
    - `drawParkingLot.py` needs a clean engine: a patched one gives it the colours of its own palette.
3. **Checked:** in Arlington all 14 forest portions have four logs, and one was played from start to end.
4. **Not built:** the logs in tilesets other than Petalburg and Rustboro. A portion with only such maps would be named by `chooseLogs()`; none of Arlington's is.
5. **Next (owner, 2026-12-30):** grassland (T4), then the job lot.
