# Dungeon interiors handoff, 2026-12-24 (mansion)

## 1. Phase, branch, PR, account
D4. Branch `claude/project-thread-w87sit`, after the swamps. Account A.
- `overworld/solver/mansion.js`: the floors, on the wall plan of `halls.js` (`plan`), and the puzzle, solved on rooms and barriers as a graph.
- `engine/mansionHalls`: FireRed's tiles and the statue switches.
- `gates.js` (`switched`) and `tests/emu/regionWalkTest.py` (`switchedWalk`) know barriers.

## 2. Decisions logged
dungeons › Mansions.

## 3. For Hub
`FLAG_UNUSED_0x020` is taken: `FLAG_STATUE_SWITCH`.

## 4. Questions for the owner
The mansion's look, by eye (set `mansion` in `overworld/approvedPairs.json`).

## 5. Next step
Trick house, then shipwreck, dive spot and tower after the owner's word on the sketches; the landfill once its look is picked. The same switches can open New Mauville's barriers (`sSwitchTiles` in `statue_switches.c`).

## 6. Sessions spent
1.
