# Handoff: the bare clearing, the tropical forests' restoration task (T1, 2026-12-31)

1. **Added**
    - `overworld/solver/groves.js`: `chooseGroves(solved, portions)` puts a clearing of 20 to 32 young trees on one map of every tropical forest portion. The game draws dirt over every tile that has no sapling yet. Petalburg and Rustboro tilesets only.
    - `engine/restorationTasks`: `Grove_*` in the C and the scripts, `drawSaplings.py` and `saplingTiles.json`. One new hook, `RestorationTask_TakeStep`, runs after every step of the player.
    - `tools/export/solvedRegion.py`: script and botanist of a map with a `grove`.
    - `tests/fixtures/playtest-package`: a new map north of the shrubland (0,1). `playtestTest.py --only grove` (`groveTest.py`).
2. **For Hub**
    - `VAR_TEMP_7` is 0xF8 on such a map, and metatiles `0x397` to `0x39A` are taken. Both task variables hold saplings.
3. **Checked:** made-up maps and a solved grassland (`testGroves.js`); played in the emulator with a save halfway; the playtest region's other tasks again on their new maps. Not tried: a tropical forest from a real region.
4. **Next:** built shorelines (MT3, built the same day), then the biomes that need a look of their own: deserts (T5) and polar and alpine ground (T6).
