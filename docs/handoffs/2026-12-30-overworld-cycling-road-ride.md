# Cycling Road handoff: trainers and the timed ride, 2026-12-30

1. **Phase:** Cycling Road, third piece (no phase ID yet). Branch `claude/project-thread-04hyj1`, Account A. PRs 72, 83, 84 and 85 are merged.
2. **Done:** `deck.js` places a trainer in most squares (`riders`) and a timekeeper by each ramp (`host`), `gates.js` checks both, `solvedRegion.py` writes their scripts (`deckScripts`), `engine/cyclingRoad` keeps the clock and has the score and prizes. Nobody is timed until every trainer on the road is beaten (owner).
3. **After a change to deck.js:** as in the handoff of the town to town deck. Then both packages again: `runPair.js FIXTURE OUT`, `solvedRegion.py OUT PACKAGE --name NAME`.
4. **Checked:** `testDeck.js`, 48 of 48 seeds, and in `export.yml` › `build-city-landmarks` the walk (`regionWalkTest.py`) and the ride (`cyclingRoadTest.py`).
5. **The game can be built in a cloud session:** `bash tools/export/ciToolchain.sh` installs the compiler and the emulator in seconds, a first build takes about 5 minutes on 4 cores, and each game test about 15 seconds. Never run two builds in one engine folder at once: it leaves broken object files.
6. **Decisions logged:** overworld.md › Cycling Road › Trainers and the timed ride.
7. **For Hub:** the flags `FLAG_UNUSED_0x1E2` and `0x1E3` are taken (the two prizes). `restorationTasks/hooks.patch` doesn't apply once every other patch set is in, with or without this change: they add tilesets at the same line of `graphics.h`. No region needs both yet.
8. **Question for the owner:** whether the prizes fit (Carbos for 8 points, Choice Scarf for 10).
9. **Next step:** long stretches of open land, or the bike shop.
