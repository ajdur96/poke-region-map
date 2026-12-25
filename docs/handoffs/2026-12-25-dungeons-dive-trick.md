# Dungeon interiors handoff, 2026-12-25 (dive spots, trick houses, landfills)

## 1. Phase, branch, PR, account
D4. Branch `claude/project-thread-w87sit`, after the power plants, towers and shipwrecks. Account A.
- Dive spots: `overworld/solver/diveSpot.js`; coves `tools/overworld/drawCoves.py`. The exporter joins the maps (`diveMaps`), the walk is `under` in `regionWalkTest.py`.
- Trick houses: `overworld/solver/trick.js`; scripts from `trickScripts` in `tools/export/solvedRegion.py`; the walk is `trickTour`.
- Landfills: `overworld/solver/dump.js`; tiles `engine/landfill`, from `buildKantoSets.py`.
- Rewards are item balls with Hoenn's own item flags, twenty a region (`REWARD_FLAGS`).

## 2. Decisions logged
dungeons › Dive spots, Trick houses, Landfills.

## 3. For Hub
Trainers for the trick houses belong to the trainer work.

## 4. Questions for the owner
By eye, in `overworld/approvedPairs.json`: `trick-house`, `landfill`; whether a landfill is a pit or a waste hall. The rewards in `overworld/dungeonStyles.json`.

## 5. Next step
The owner's settings sheet gets the new settings.

## 6. Sessions spent
1.
