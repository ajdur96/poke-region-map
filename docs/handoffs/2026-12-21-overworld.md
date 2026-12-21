# Overworld handoff, 2026-12-21 (O6)

## 1. Phase, branch, PR, account
O6 Solver: one square and a neighbour. Branch `claude/project-thread-fty4ss`, draft PR 13 [O6], Account A.
- `tools/overworld/buildSolverRules.py` → `overworld/solver/rules-petalburg.json` (states, KB-legal pairs, stamps, micro-patterns, templates).
- `overworld/solver/makeFixture.js` → `fixtures/grassPair.json` (legacy planner intent: junction square + east neighbour).
- `overworld/solver/solver.js` (topology first, domains, WFC with backtracking, seam block, retry ladder), `gates.js` (technical + gameplay, independent of the rule set), `runPair.js`.
- `tools/overworld/renderSolverSheet.py`: review sheet in real art with corridor, opening, stamp and seam overlay.
- Tests: `node overworld/solver/testSolver.js` (16 pass, in CI); `testSolverRules.py` + KB + atlas tests with `ENGINE_DIR`: 26 pass. Gallery not run: no legacy generator code changed.

## 2. Decisions logged
`docs/decisions/overworld.md` › O6 Solver: JavaScript (owner, 2026-12-21); free states vs stamp-only states; cliff corners and stairs kept out of flat squares.

## 3. For Hub
- Results: fixture passes both hard gates with zero illegal pairs; 50 of 50 seeds pass, median 0.2 s per pair.
- Pair legality alone let General 2 (a pond bank) into open grass; open-field pairs now must occur in the grassland routes. Worth a look for every later biome.
- Connectivity is enforced by reserving the chiseled corridors before solving (fixed path, not a movable path constraint). Fine for O6; a movable constraint is an option if O8a needs it.
- Still open from O5: atlas has 31 features (one over 15 to 30); Python freshness tests (KB, atlas, solver rules) aren't in CI.

## 4. Questions for the owner
- After the road piece and the open-field pair rule (owner asks of 2026-12-21): merge O6 (owner check-in).

## 5. Next step
After the check-in: X4 (2×2 then 3×3 connected maps in game) using `blocks()` output, then O7.

## 6. Sessions spent
O6: 1.
