# Handoff: the river full of trash, the rivers' restoration task (F1, 2026-12-31)

1. **Added**
    - `overworld/solver/rivers.js`: `chooseRivers(solved, portions)` places four to six piles of two pieces on the water of one map in each portion and the Camper who asks. With all of them afloat the player still gets everywhere on the water.
    - `engine/restorationTasks`: `River_*` in the C and the scripts, and `riverTiles.json`. `enginePatches.py` (`afloat`) cuts the three sprites from Slateport's tileset while it patches.
    - `tools/export/solvedRegion.py`: scripts and people of a square with `river`.
    - `tests/fixtures/playtest-package`: a river map (4,0) north of the sewer's. Its neighbours were solved again with it, so every map of the package changed. `playtestTest.py` has a fifth playthrough, `--only river` (`riverTest.py`).
2. **For Hub**
    - `VAR_TEMP_7` is 0xFE on such a map (a shore's is 0xFF, a reef's its raiders), and `FLAG_TEMP_19` to `1E` and `VAR_OBJ_GFX_ID_0` to `5` are taken.
    - A task can end in a wild battle now: `River_Troublemaker` sets it up, `River_AfterBattle` reads how it went.
3. **Checked:** four made-up rivers (`testRivers.js`), one played in the emulator with a save in the middle, one escape from the fight and one win. Not tried: catching the Troublemaker, losing to it, and a river solved from a real region.
4. **Next:** the biomes neither Arlington nor the playtest region has.
