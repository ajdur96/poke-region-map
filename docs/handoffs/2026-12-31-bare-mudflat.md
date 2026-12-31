# Handoff: the bare mudflat, the tidal marshes' restoration task (MFT1, 2026-12-31)

1. **Added**
    - `overworld/solver/marshes.js`: `chooseFlats(solved, portions)`, the drained marsh's plots in a smaller shape, four or three of them, with a hole in the middle of each. Petalburg and Rustboro tilesets only.
    - `engine/restorationTasks`: `Flat_*` in the C and the scripts, on the marsh's drawing and the river's fight. `drawHole.py` and `holeTiles.json`.
    - `tools/export/solvedRegion.py`: scripts and people of a map with a `flat`.
    - `tests/fixtures/playtest-package`: a new map south of the drained marsh (0,4). `playtestTest.py --only flat` (`mudflatTest.py`).
2. **For Hub**
    - `VAR_TEMP_7` is 0xF9 on such a map, `FLAG_TEMP_19` to `1C` and `VAR_OBJ_GFX_ID_0` to `3` are taken, and palette tag 0x1138.
3. **Checked:** made-up maps (`testMarshes.js`); played in the emulator with a save in the middle, one escape from the last fight and one win; the playtest region's other tasks again on their new maps. Not tried: catching the biggest or losing to it, a tidal marsh from a real region.
4. **Next:** tropical forests (T1, built the same day), then the biomes that need a look of their own.
