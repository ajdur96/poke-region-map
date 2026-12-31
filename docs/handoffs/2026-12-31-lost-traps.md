# Handoff: the lost traps, the deep sea floor's restoration task (M3, 2026-12-31)

1. **Added**
    - `overworld/solver/lostTraps.js`: `chooseTraps(solved, portions, rules)` puts three or four traps on the sea floor under a deep sea dive spot, the first near the way down, and draws the seaweed that grows there afterwards. Works on Emerald's sea floor and on the coral reef.
    - `engine/restorationTasks`: `SeaFloor_*` in the C and the scripts, `drawTrap.py` and `trapTiles.json` (the first 32x32 object `addObjects` makes). Two hooks: a follower that can Dive shows under water (`RestorationTask_SwimsAlong`), and A on the helper gives the hint.
    - `tools/export/solvedRegion.py`: scripts and objects of a sea floor with `traps`. `tools/export/regionWild.py`: the Forge's floors of a dive spot go to the sea floor and the hidden rooms; before, a region with one was refused.
    - `tests/fixtures/playtest-package`: a dive spot beside the lost net (5,3). `playtestTest.py --only deep` (`seaFloorTest.py`).
2. **Fixed on the way**
    - The bitten reef (M1) and the lost net (M2) only found room on General's light water (161), but the solver draws a region's open sea with the dark one (368). Both now have tiles for it: `0x3A0` to `0x3AA` in Petalburg and Rustboro (`reefTiles.json`), and the playtest region's sea is drawn dark, so both are played there. Arlington's sea is the light one and keeps its tiles.
3. **For Hub**
    - `VAR_TEMP_7` is 0xFC on such a sea floor, `FLAG_TEMP_19` to `1C` and `VAR_OBJ_GFX_ID_0` to `3` are taken, and palette tag 0x1135.
4. **Checked:** 48 made-up sea floors (`testLostTraps.js`); both looks played in the emulator with a save in the middle. Not tried: a dive spot that leads to a hidden chamber, a sea floor from a real region.
5. **Next:** shrublands (T3, built the same day), then the land biomes that need a look of their own first.
