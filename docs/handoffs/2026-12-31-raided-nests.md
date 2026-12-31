# Handoff: the raided nests, the polar and alpine restoration task (T6, 2026-12-31)

1. **Added**
    - `overworld/solver/tracks.js`: `chooseTracks(solved, portions)` puts a rock with three nests and three trails on one map of every polar or alpine portion. Any secondary tileset will do.
    - `engine/restorationTasks`: `Nests_*` in the C and the scripts, `drawNest.py` and `nestTiles.json` (two objects, palette tag 0x113A). No new hook: the prints come up on `RestorationTask_TakeStep`, as the game's own footprints.
    - `tools/export/solvedRegion.py`: script, black belt, nests, birds and intruders of a map with `tracks`, and twelve objects nobody sees that hold the corners of the trails.
    - `tests/fixtures/playtest-package`: the map with the way into the sewer (4,1) has the nests. `playtestTest.py --only nests` (`nestsTest.py`).
2. **For Hub:** `VAR_TEMP_7` is 0xF5 on such a map.
3. **Checked:** made-up maps and a solved grassland (`testTracks.js`); played in the emulator with a save after the first trail; the sewer's playthrough, which crosses that map. Not tried: snow from a real region, or a map with the snowy look (PR 101), where the prints stay brown.
4. **Next:** shipwrecks (M4), which need rooms that flood. After that every biome a map can have has its task.
