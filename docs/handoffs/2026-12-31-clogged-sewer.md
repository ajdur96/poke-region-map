# Handoff: the clogged sewer, the sewers' restoration task (SF2, 2026-12-31)

1. **Added**
    - `overworld/solver/drains.js`: `chooseDrains(solved)` picks a flooded stretch of corridor on one floor of each sewer, lays it dry, and places the junk and the worker. The way on never leads through it.
    - `engine/restorationTasks`: the murk (`drawMurk.py`, metatiles `0x3D0` to `0x3E0` of the two sewer tilesets), three kinds of junk as objects of their own (`enginePatches.addObjects`, which also adds the mine's heap now), and the script.
    - The hideout look has palette 9 for the murk. The brick look has no palette free, so there it is drawn in the tileset's own greens (`"recolour"`).
    - `tools/export/solvedRegion.py`: scripts and people of a floor with `drain`.
    - `tests/fixtures/playtest-package` has a sewer east of the eastern town, and `playtestTest.py` a third playthrough, `--only sewer` (`sewerTest.py`).
2. **For Hub**
    - `VAR_TEMP_0` is taken on a floor with a drain, and `FLAG_TEMP_19` to `1E`.
    - The murk belongs to the nearest piece of junk in `drains.js`, `restoration_tasks.c` and `sewerTest.py`: change all or none.
    - The restored corridor is dry. Clear water in the whole sewer is an idea the owner has not said yes to.
3. **Checked:** ten generated sewers in both looks (`testDrains.js`), both looks played in the emulator. Arlington's sewer has room; it was not played there.
4. **Next:** sea caves (SM1, built the same day), then the shoreline (MT1).
