# Cycling Road handoff: the Forge's own pick, 2027-01-01

1. **Phase:** Cycling Road, seventh piece (no phase ID yet). Branch `claude/project-thread-04hyj1`, Account A. PRs 72, 83, 84, 85, 88, 90, 97 and 103 are merged.
2. **Done:** `overworld/solver/fromForge.js` reads a Forge export, `cyclingPlan.js` finds the longest stretch of its Cycling Road that fits, and the solver builds it with bends, trainers and a bike shop. The Forge's export carries each route's squares and the next best roads.
3. **Run it:** `node overworld/solver/fromForge.js regionMap.json /tmp/plan.json --near 1`, then `node overworld/solver/runPair.js /tmp/plan.json /tmp/solved.json`, then `python3 tools/export/solvedRegion.py /tmp/solved.json PACKAGE --name NAME` and `buildRom.py`.
4. **Exports from before this** have no route squares and are refused. Load them in the Forge and export again.
5. **Checked:** `testFromForge.js` (real exports in `tests/fixtures/forge/`), `testDeck.js`, and in `export.yml` the timed ride and the bike shop on `tests/fixtures/forge-road-package` (Denver's I-70, 11 squares).
6. **Decisions logged:** overworld.md › Cycling Road › From the Forge.
7. **Known limits:** whole regions often stop at a landmark or a gym without room, away from the road. No bends between the ends of a road from west to east.
8. **Next step, on the owner's go:** make whole regions solve in one go.
