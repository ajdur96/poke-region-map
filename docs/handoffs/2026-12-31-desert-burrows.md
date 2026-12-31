# Handoff: the burrows, the deserts' restoration task (T5, 2026-12-31)

1. **Added**
    - `overworld/solver/dens.js`: `chooseDens(solved, portions)` puts a field of General's sand with seven scrapes on one map of every desert portion. Just one choice of four is five steps or more apart. Any secondary tileset will do.
    - `engine/restorationTasks`: `Dens_*` in the C and the scripts, `drawBurrow.py` and `burrowTiles.json` (two objects, palette tag 0x1139). No new hook, and nothing is drawn over the layout.
    - `tools/export/solvedRegion.py`: script, maniac, scrapes and nesters of a map with `dens`.
    - `tests/fixtures/playtest-package`: the map outside the cave (2,3) has the sand. `playtestTest.py --only dens` (`burrowTest.py`).
2. **For Hub:** `VAR_TEMP_7` is 0xF6 on such a map, and it uses eleven of the variable object graphics.
3. **Checked:** made-up maps and a solved grassland (`testDens.js`); played in the emulator with a wrong pick, a burrow filled in again and a save; the first playthrough, which crosses that map. Not tried: a desert from a real region, or one with a desert look.
4. **Next:** polar and alpine ground (T6, built the same day), then shipwrecks (M4), which need rooms that flood.
