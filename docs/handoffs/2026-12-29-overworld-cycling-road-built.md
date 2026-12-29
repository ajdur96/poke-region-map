# Cycling Road handoff: the first deck, 2026-12-29

1. **Phase:** Cycling Road deck, first piece (no phase ID yet). Branch `claude/project-thread-04hyj1`, Account A. PRs 72 (picker) and 83 (design) are merged.
2. **Done:** one deck over two squares joined west to east. `overworld/solver/deck.js` plans both squares whole; `solver.js` (`deckTopos`) lays it; `gates.js` checks the ride, the seam and the way below; `engine/cyclingRoad` is its tileset; `solvedRegion.py` puts triggers on the ramps; `--quick-start` puts an Acro Bike on Select. Fixture `cyclingRoad`, package `tests/fixtures/cycling-road-package`, test `testDeck.js`.
3. **After a change to deck.js or its tiles, in this order:** `buildKantoSets.py ENGINE cyclingRoad`, `approveCyclingRoad.js`, `buildSolverRules.py ENGINE rustboro` into `rules-rustboro.json`, then the fixture's package.
4. **Checked:** 20 of 20 seeds solve and pass the gates. The game test rides and walks it in `export.yml`: turned back on foot, up on the bike, over the seam, down, bike away, back below. 342 of 342 steps pass.
5. **Decisions logged:** overworld.md › Cycling Road › The first deck in the map solver.
6. **For Hub:** a phase for the deck in MASTER_PLAN §4 O; `docs/cycling-road/` is a new folder.
7. **Question for the owner:** whether to merge PR 84.
8. **Next step:** read `cyclingRoad` from the Forge's export and lay a deck of any length, which needs a middle piece that runs from seam to seam, and north to south runs.
