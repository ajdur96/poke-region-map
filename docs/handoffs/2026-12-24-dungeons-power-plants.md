# Dungeon interiors handoff, 2026-12-24 (power plants in two looks, towers, shipwrecks)

## 1. Phase, branch, PR, account
D4. Branch `claude/project-thread-w87sit`, after the mansions. Account A.
- Power plants: `overworld/solver/halls.js` (FireRed's look), `mauville.js` (Emerald's New Mauville, `engine/newMauville`), `switches.js` (the puzzle, shared with the mansions), `engine/statueSwitches` (the switch itself, moved out of `engine/mansionHalls`; a set asks for it with `needs` in its `metatiles.json`).
- Swamp: `engine/swamp/files/src/mud_sink.c`, the player sinks into mud.
- Towers: `pillar.js`. Shipwrecks: `wreck.js`; `doors` are warps between two parts of one map, `locked` doors have a message.
- `gates.js` knows floor buttons, cracked ground, doors within a floor, and no longer walks round a floor's edge into the next row. `regionWalkTest.py` walks all of it.

## 2. Decisions logged
dungeons › Power plants, Towers, Shipwrecks, Swamps (mud).

## 3. For Hub
Nothing new.

## 4. Questions for the owner
By eye, in `overworld/approvedPairs.json`: `new-mauville`, `power-plant-bars`, `tower`, `sky-pillar-door-open`, `shipwreck`.

## 5. Next step
Dive spots: some come up in a hidden chamber with a reward, some on ground outdoors that nobody can reach otherwise (owner, 2026-12-24). Then the trick house, and the landfill once its look is picked.

## 6. Sessions spent
1.
