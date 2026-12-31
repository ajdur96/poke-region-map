# Cycling Road handoff: roads from north to south, 2026-12-30

1. **Phase:** Cycling Road, fifth piece (no phase ID yet). Branch `claude/project-thread-04hyj1`, Account A. PRs 72, 83, 84, 85, 88 and 90 are merged.
2. **Done:** a deck runs from north to south, swinging from side to side, over open land, towns and a river from west to east. Squares say so with `deck:'down'`. `deck.js` has the shape (`shapesDown`, `build` with `down`), `solver.js` lays it out (`laidOut`, `longDeck`), `gates.js` checks its seams. Fixtures `deckSouth` and `deckRiverSouth`, package `tests/fixtures/deck-south-package`.
3. **After a change to deck.js or its tiles, in this order:** `buildKantoSets.py ENGINE cyclingRoad`, `approveCyclingRoad.js`, `buildSolverRules.py ENGINE rustboro`, then the four packages (`cycling-road`, `deck-towns`, `deck-route`, and `deck-south` from the fixture `deckRiverSouth`) with `runPair.js` and `solvedRegion.py`.
4. **Checked:** `testDeck.js`, 22 of 22 maps of four squares and 12 of 12 of three to seven, and in `export.yml` › `build-city-landmarks` the walk over all four packages and the timed ride in both directions.
5. **Decisions logged:** overworld.md › Cycling Road › From north to south.
6. **Known limits:** a town at an end needs its way on in the west or the east part of its edge. A river that runs from north to south can't lie under the road.
7. **Names kept:** in the export a ramp's `end` is still W for the first and E for the last, from north to south too.
8. **Next step, on the owner's go:** read `cyclingRoad` from the Forge's export.
