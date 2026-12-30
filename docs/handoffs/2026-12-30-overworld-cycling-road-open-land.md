# Cycling Road handoff: long stretches of open land, 2026-12-30

1. **Phase:** Cycling Road, fourth piece (no phase ID yet). Branch `claude/project-thread-04hyj1`, Account A. PRs 72, 83, 84, 85 and 88 are merged.
2. **Done:** the deck runs over any number of open squares, alone or mixed with towns and rivers, and the way below winds. `deck.js` plans the ground (`wind`, `wooded`), `solver.js` lays each open square (`overLand`), `gates.js` asks for 1.5 times the ride on open land only, `runPair.js` draws a failed Cycling Road region anew. Fixtures `deckRoute` and `deckMixed`, package `tests/fixtures/deck-route-package`.
3. **After a change to deck.js or its tiles, in this order:** `buildKantoSets.py ENGINE cyclingRoad`, `approveCyclingRoad.js`, `buildSolverRules.py ENGINE rustboro`, then the three packages (`cycling-road`, `deck-towns`, `deck-route`) with `runPair.js` and `solvedRegion.py`.
4. **Checked:** `testDeck.js`, 107 of 110 maps at the first try and the rest on a second drawing, and in `export.yml` › `build-city-landmarks` the walk over all three packages and the timed ride.
5. **Decisions logged:** overworld.md › Cycling Road › Long stretches of open land.
6. **Known limit, older than this work:** a dirt road that leaves the region at its south edge, with no square beyond, has no tiles that close it. It fails without a deck too. No planned region has one.
7. **Question for the owner:** whether towns may stay easy to walk while the open land winds.
8. **Next step:** read `cyclingRoad` from the Forge's export. The ways between its squares have to leave the deck room.
