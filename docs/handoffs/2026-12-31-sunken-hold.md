# Handoff: the sunken hold, the shipwreck restoration task (M4, 2026-12-31)

1. **Added**
    - `overworld/solver/holds.js`: `chooseHolds(solved)` puts stairs down on the last deck of every wreck and a hold under it, six rooms and seven hatches. It takes no portions: every wreck gets one. `wreck.js` is unchanged, so a wreck without a hold is drawn as before.
    - `engine/restorationTasks`: `Hold_*` in the C and the scripts, `drawHatch.py` and `hatchTiles.json` (one object, palette tag 0x113B). No new hook. The rooms are the same in `holds.js`, the C (`sRooms`, `sHatchRooms`) and `solvedRegion.py` (`ROOMS`): change them together.
    - `tools/export/solvedRegion.py`: script, sailor, hatches and settlers of a floor with `hold`. `regionWild.py`: the hold takes the last deck's wild Pokémon and restoration spot, because the Forge has no table for it.
    - `tests/fixtures/playtest-package`: a wreck on the sea south of the lost net (5,4). `playtestTest.py --only hold` (`holdTest.py`). The new square redraws every other map.
2. **For Hub:** `VAR_TEMP_7` is 0xF4 in a hold. It uses FLAG_TEMP_12 to 1D.
3. **Checked:** 30 made-up wrecks and all four holds (`testHolds.js`); played in the emulator from the first deck to the last hatch, with a save on the way; every other playthrough again on the redrawn maps. Not tried: a wreck from a real region.
4. **Next:** every biome a map can have has its task. Left: biomes no map is given yet (F3, SF1, FM1, MT2), a second way in for the player without a helper (professor's call), and the paid minigames of the other tasks.
