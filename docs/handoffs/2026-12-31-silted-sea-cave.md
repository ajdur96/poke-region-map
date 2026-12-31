# Handoff: the silted sea cave, the sea caves' restoration task (SM1, 2026-12-31)

1. **Added**
    - `overworld/solver/tides.js`: `chooseTides(solved)` finds a beach pool on one floor of each sea cave, lays a channel of shallow water to it from the foot of a wall, and places the plugs of sand and the old man.
    - `engine/restorationTasks`: the plug as an object of its own (`drawPlug.py`, `plugTiles.json`), the digging, the water that runs on, and the script. No metatiles: the Cave tileset is full, and it has sand and shallows already.
    - `tools/export/solvedRegion.py`: scripts and people of a floor with `tide`.
    - `tests/fixtures/playtest-package` has two maps more, east of the eastern town: one with the sewer, one with a bay and the sea cave. The third playthrough of `playtestTest.py` goes to both (`--only sewer`, `seaCaveTest.py`).
2. **For Hub**
    - `VAR_TEMP_2`, `3`, `4` and `6` are taken on such a floor, and `FLAG_TEMP_19` to `1D`. The Cycling Road and the job lot use the same vars on their own maps.
    - The channel goes along its first column, then along its last row, in `tides.js` and `restoration_tasks.c`: change both or neither.
    - A dungeon's first door in a town square may come out behind a ledge that only lets the player out (`townCave.js` is made for second doors). No plan puts one there today; the playtest region did until now.
3. **Checked:** 12 generated sea caves (`testTides.js`); one played in the emulator, with a plug dug out of turn. Arlington's sea cave has room; it was not played there.
4. **Next:** the shoreline (MT1, built the same day). Then every biome on Arlington's map has its task.
