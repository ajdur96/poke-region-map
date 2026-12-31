# Handoff: the mine full of scrap, the mines' restoration task (S2, 2026-12-31)

1. **Added**
    - `overworld/solver/scraps.js`: `chooseScraps(solved)` picks a room on one floor of each mine, clears its loose stones, and places the pit, three heaps, their litter and the Hiker. It checks that every place a heap can be shoved to has a way into the pit.
    - `engine/restorationTasks`: the litter and the pit (`drawScrap.py`, metatiles `0x3F5` to `0x3FE` of the Cave tileset, in the colours of `engine/caveTiles`' machines), the heap as an object of its own (`OBJ_EVENT_GFX_SCRAP_HEAP`, `enginePatches.addHeap`), the shove and the script.
    - `tools/export/solvedRegion.py`: scripts and people of a floor with `scrap`.
    - `tests/fixtures/playtest-package` has a mine beside the meadow. The second playthrough of `playtestTest.py` starts there (`scrapTest.py`).
2. **For Hub**
    - `VAR_TEMP_5` is taken on a floor with scrap, and `FLAG_TEMP_19` to `1E`, so such a floor keeps at most 8 breakable rocks.
    - The Cave tileset has no metatile left after `0x3FE`. A sea cave's task needs its room elsewhere.
3. **Checked:** eight generated mines (`testScraps.js`) and Arlington's have room. Arlington's was not played in the emulator.
4. **Next**, so that every biome on Arlington's map has its task: sewers (SF2, built the same day), sea caves (SM1), the shoreline (MT1).
