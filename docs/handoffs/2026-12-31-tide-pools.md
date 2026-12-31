# Handoff: the tide pools, the built shorelines' restoration task (MT3, 2026-12-31)

1. **Added**
    - `overworld/solver/rings.js`: `chooseRings(solved, portions)` puts two or three rings of rocks near the water on one map of every built shoreline portion, with the rock each lacks a few tiles off. General's tiles only, so any secondary tileset will do.
    - `engine/restorationTasks`: `Pools_*` in the C and the scripts. No new tiles and no new hook: the tide's clock runs on `RestorationTask_TakeStep`.
    - `tools/export/solvedRegion.py`: script, woman, rocks and settlers of a map with `rings`.
    - `tests/fixtures/playtest-package`: the bay outside the sea cave (5,1) has the rings. `playtestTest.py --only pools` (`poolsTest.py`).
2. **Fixed on the way:** after the paid job lot was laid out anew the screen stayed dark until the next map. Fades with something drawn in between use `fadescreenswapbuffers` now.
3. **For Hub:** `VAR_TEMP_7` is 0xF7 on such a map. The second task variable is the tide's clock.
4. **Checked:** made-up maps and a solved river country (`testRings.js`); played in the emulator, one ring for the first tide and two for the second, with saves. The sewer, the clearing, and the first playthrough (with the job lot) again. Not tried: a built shoreline from a real region.
5. **Next:** the biomes that need a look of their own: deserts (T5) and polar and alpine ground (T6).
