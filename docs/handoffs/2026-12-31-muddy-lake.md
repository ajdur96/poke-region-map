# Handoff: the muddy lake, the lakes' restoration task (F2, 2026-12-31)

1. **Added**
    - `overworld/solver/lakes.js`: `chooseLakes(solved, portions)` puts a net, three stirrers with their splotches and the Fisherman on one map of each lake portion, and marks them in its blocks. It plays every chase through and keeps only starts from which nobody can get stuck.
    - `engine/restorationTasks`: the splotches and the net (`drawLake.py`, metatiles `0x3EE` to `0x3FF` in Petalburg, Rustboro and Fortree), the ride and the chase. `enginePatches.layTiles` can now copy a metatile of General, and `addScenery` can bring a palette of its own (`palettes`, `colours`).
    - `tools/export/solvedRegion.py`: scripts and people of a square with `lake`; the package then also gets `surfMons`, so the helper is drawn as itself.
    - `tests/fixtures/playtest-package` has a lake now, south of the meadow. `tests/emu/lakeTest.py` holds the playthrough, a second one in `playtestTest.py`, because the first one's party is full. `--only first` or `--only lake` runs one.
2. **For Hub**
    - `VAR_TEMP_8` is taken on a lake's map, and `FLAG_TEMP_1C` to `1E` for its stirrers. Palette 7 of Petalburg and Fortree and 6 of Rustboro are taken.
    - `tools/export/playTask.py` downloads Team Aqua's surf art now, so it needs Pillow and git.
3. **Checked:** made-up lakes (`testLakes.js`) and all three of Arlington's lake portions have room. Arlington's were not played in the emulator.
4. **Next**, in Claude's order: the coastal sea (M1), then the job lot.
