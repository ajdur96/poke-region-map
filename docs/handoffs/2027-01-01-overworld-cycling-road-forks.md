# Cycling Road handoff: forks, 2027-01-01

1. **Phase:** Cycling Road, ninth piece (no phase ID yet). Branch `claude/project-thread-04hyj1`, Account A. Comes after PR 106.
2. **Done:** a long enough road from west to east parts in two and comes together again, with trainers on both ways. The trees below every Cycling Road have livelier shapes, and the deck cuts off no treetop.
3. **Where:** `deck.js`: `forks` in `build`, `forkAt`, `rowsOf` and `snakes` (the shapes), `riders` (the trainers), `CLUMP` and `clumps` (the trees). `solver.js`: `deckOf`, `roundDeck`, and `turnedDeck` (one fork for each road). A square's deck now has a list, `riders`, where it had one `rider`; those on a fork have `fork: true`. `deck.seam` has four rows where both ways go over it.
4. **Checked:** `testDeck.js` (fixture `deckFork`), and in `export.yml` the walk and the timed ride on `tests/fixtures/forge-road-package` (Denver, with the fork). After a change to `deck.js` the packages are made again in the order of the north to south handoff.
5. **Decisions logged:** overworld.md › Cycling Road › Forks.
6. **Known limits:** no fork from north to south, and none on fewer than about five open squares in a row.
7. **Next step, on the owner's go:** make whole regions solve in one go.
