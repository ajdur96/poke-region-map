# Cycling Road deck handoff, 2026-12-29

1. **Phase:** Cycling Road deck, design (no phase ID yet). Branch `claude/project-thread-04hyj1`, Account A. PR 72 (the road is picked in the Forge) is merged. This one adds the deck's design and its pictures in `docs/cycling-road/`, and lets the picker cross water squares when both ends are on land and run through towns (`src/forge/cyclingRoad.js`).
2. **Decisions logged:** overworld.md › Cycling Road › The raised deck: bikes only, trainers and a timed ride, the bike shop, bends, the height, the path rule, water squares and towns.
3. **For Hub:** new register rows for those decisions; a phase for the deck in MASTER_PLAN §4 O; `docs/cycling-road/` is a new folder.
4. **Questions for the owner:** whether the deck over water looks right.
5. **Next step:** design how the deck passes through a town (tileset, houses, ramps), then build the deck in the map solver, which doesn't read `cyclingRoad` yet. Start with one deck across two squares and ride over the edge between them in the game, because no check has covered that.
6. **Sessions so far:** 1.
