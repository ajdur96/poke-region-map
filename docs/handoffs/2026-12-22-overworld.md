# Overworld handoff, 2026-12-22 (O7)

## 1. Phase, branch, PR, account
O7 In-game test. Branch `claude/project-thread-4ffzu3`, PR [O7], Account A.
- `tools/overworld/regionCheck.py`: finish, seam, tree and polish checks on an exported package, seen from inside each map. `porymapFlags.py`: the flags as a Porymap script (tried in Porymap 6.3.1).
- `overworld/solver/solver.js` `scenery`: outer edges and four-square corners solved against the border block; `border` in the 2×2 and 3×3 fixtures; `solvedRegion.py` exports it. The 3×3 package is regenerated.
- Paths turn and join: `roadPiece` in `solver.js` (owner ask, 2026-12-22); the O6 pair changes with it.
- `tests/emu/regionViewTest.py`: the game's screen against the checkers' model of it.
- Tests: `testSolver.js` passes; `testRegionCheck.py` 9 pass; region walk 394 of 394 steps; view test 4,742 of 4,742 tiles. Gallery not run: no legacy generator code changed.

## 2. Decisions logged
`docs/decisions/overworld.md` › O7 In-game test.

## 3. For Hub
- Border block for grassland regions is now `198 199 / 199 198`; each biome needs its own in O8a (coast: water).
- The corner patch needs ports 7 or more cells from a corner; the planner already keeps them there.
- `tests/emu/` and `tools/export/` belong to Build and Export; the changes there are for O7, one of them so the new maps test opens its gap through any depth of trees.
- The region data writer (X8) should be fed the regenerated package when it next uses this 3×3.

## 4. Questions for the owner
None. The owner approved the check-in on 2026-12-22 ("Merge when green").

## 5. Next step
O8a, starting with what Arlington's squares need first.

## 6. Sessions spent
O7: 1.
