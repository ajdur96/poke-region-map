# Handoff: the bitten reef, the coastal sea's restoration task (M1, 2026-12-31)

1. **Added**
    - `overworld/solver/reefs.js`: `chooseReefs(solved, portions)` grows a reef near a shore on one map of each coastal sea portion, with three raiders in gaps of their own and the Sailor on land. It shares the water, the chase and its safety check with `lakes.js`.
    - `engine/restorationTasks`: the coral (`drawReef.py`, metatiles `0x3B0` to `0x3B8` in Petalburg and Rustboro, in the lake's palette), the gaps and the builders. The chase and the ride are the lake's.
    - `tools/export/solvedRegion.py`: scripts and people of a square with `reef`; the package then also gets `surfMons`.
    - `tests/fixtures/playtest-package` has a reef now, in the sea east of the cave. The second playthrough of `playtestTest.py` goes there after the lake.
2. **For Hub**
    - `VAR_TEMP_7` is taken on a reef's map, and `FLAG_TEMP_19` to `1E`, so such a map keeps at most 8 breakable rocks.
3. **Checked:** made-up coasts (`testReefs.js`) and all five of Arlington's coastal sea portions have room. Arlington's were not played in the emulator.
4. **Next:** the paid job lot.
