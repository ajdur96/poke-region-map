# Handoff: the drained marsh, the swamps' restoration task (TF1, 2026-12-31)

1. **Added**
    - `overworld/solver/marshes.js`: `chooseMarshes(solved, portions)` puts three plots (two where there is no room for three) of wet marsh on one map of every swamp portion, side by side or well apart. The game draws dirt and a ditch over every plot that is still dry, and finds the plots by their logs. Petalburg and Rustboro tilesets only.
    - `engine/restorationTasks`: `Marsh_*` in the C and the scripts, `drawDitch.py` and `ditchTiles.json`.
    - `tools/export/solvedRegion.py`: scripts and people of a map with a `marsh`.
    - `tests/fixtures/playtest-package`: a new map south of the shrubland (0,3). `playtestTest.py --only marsh` (`marshTest.py`).
2. **For Hub**
    - `VAR_TEMP_7` is 0xFA on such a map, `FLAG_TEMP_19` to `1B` are taken, metatiles `0x39B` to `0x39D`, and palette tag 0x1137.
3. **Checked:** made-up maps and a solved grassland (`testMarshes.js`); played in the emulator with a save in the middle, with the plots apart and side by side; the playtest region's other tasks again on their new maps. Not tried: a marsh from a real region.
4. **Next:** tidal marshes (MFT1), which end in the same tall grass.
