# Cycling Road handoff: from town to town over a river, 2026-12-30

1. **Phase:** Cycling Road deck, second piece (no phase ID yet). Branch `claude/project-thread-04hyj1`, Account A. PRs 72, 83 and 84 are merged.
2. **Done:** the deck runs over any row of squares from west to east, towns and rivers among them. `deck.js` finds shapes (`shapes`), `solver.js` lays each square round one (`longDeck`, `roundDeck`), `gates.js` follows the whole row and lets a way that needs Surf be short, `engine/cyclingRoad` has the deck over open water and both banks. Fixture `deckTowns`, package `tests/fixtures/deck-towns-package`, tests in `testDeck.js`.
3. **After a change to deck.js or its tiles, in this order:** `buildKantoSets.py ENGINE cyclingRoad`, `approveCyclingRoad.js`, `buildSolverRules.py ENGINE rustboro` into `rules-rustboro.json`, then both packages.
4. **Checked:** 50 of 50 seeds. The game test is in `export.yml` › `build-city-landmarks`: 386 of 386 steps.
5. **Decisions logged:** overworld.md › Cycling Road › From town to town over a river.
6. **For Hub:** the same phase as the first deck, in MASTER_PLAN §4 O.
7. **Question for the owner:** whether the deck over the river looks right.
8. **Next step:** read `cyclingRoad` from the Forge's export, and wind the way below on long stretches of open land.
