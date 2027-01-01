# Cycling Road handoff: round corners and swings, 2027-01-01

1. **Phase:** Cycling Road, eighth piece (no phase ID yet). Branch `claude/project-thread-04hyj1`, Account A. Comes after PR 104.
2. **Done:** a road with 3 straight squares follows its real highway on round corners, in the Forge's pick, in the map solver and in the game. Without a Cycling Road the bike shop now stands in the second largest city. A road from west to east swings between its ends over open land.
3. **Where:** `src/forge/cyclingRoad.js` (the pick), `deck.js` (`turns`, `through`, `roadsOf`), `turnedDeck` in `solver.js`, `waysRound` in `cyclingPlan.js`, `snakes` in `deck.js` (the swings), `gates.js`, `bikeShop.js`. In a fixture a corner's square has `deck:true` and `turn`, the side it leaves by.
4. **Checked:** `testCyclingRoad.js`, `testDeck.js`, `testFromForge.js`, `testBikeShop.js`, and in `export.yml` the walk and the timed ride on `tests/fixtures/deck-corners-package`. After a change to `deck.js` the packages are made again in the order of the north to south handoff, with `deck-corners` and `forge-road` (Denver, `--near 1`) as well.
5. **Decisions logged:** overworld.md › Cycling Road › Round corners, › Swings from west to east, and › The bike shop.
6. **Known limits:** no corner over water. A region exported before this keeps its straight road until it is exported again.
7. **Next step, on the owner's go:** make whole regions solve in one go.
