# Handoff: the buried seeds, the shrublands' restoration task (T3, 2026-12-31)

1. **Added**
    - `overworld/solver/heaths.js`: `chooseHeaths(solved, portions)` puts a patch of flowering heath, two beds by two, on one map of every shrubland portion, with four seed mounds spread over that map. The game draws the parking lot's soil over every bed that isn't planted. Petalburg and Rustboro tilesets only.
    - `engine/restorationTasks`: `Heath_*` in the C and the scripts, `drawHeath.py` and `heathTiles.json`. The hint of the lost traps (which way the nearest one is) is shared now.
    - `tools/export/solvedRegion.py`: scripts and people of a map with a `heath`.
    - `tests/fixtures/playtest-package`: a new map west of the forest (0,2). Its forest has a way out to it, so all the region's maps were drawn anew. `playtestTest.py --only shrub` (`heathTest.py`).
2. **For Hub**
    - `VAR_TEMP_7` is 0xFB on such a map, `FLAG_TEMP_19` to `1C` are taken, metatiles `0x39E` and `0x39F`, and palette tag 0x1136.
3. **Checked:** made-up maps and a solved grassland (`testHeaths.js`), played in the emulator with a save in the middle, and the playtest region's other tasks again on their new maps. Not tried: a shrubland from a real region.
4. **Next:** the drained marsh (TF1, built the same day), then the land biomes that need a look of their own first.
