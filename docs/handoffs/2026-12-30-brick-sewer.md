# Brick sewers handoff, 2026-12-30

## 1. What changed
- Sewers have a second look: Team Aqua's brick with green water (`engine/brickSewer`), taking turns with Aqua Hideout's. The maze is the same (`overworld/solver/sewer.js`); `paintBrick` draws it and puts lamps, pipes, drains and trash along the walls.
- `engine/aquaTileset.py` now makes any tileset of that repo from its `metatiles.json` ("source", "anim", "tint", and "drawn" for a tile of our own). The coral reef uses it too; `buildReef.py` is gone.
- Tiles beside each other: `buildCaveRules.py` `brickPairs`, written apart from the generator. After a change, copy its pairs into `approvedPairs.json`; `testAquaTilesets.py` says when they differ.
- `tests/fixtures/city-landmarks-package`: its sewer is brick now, so the walk in `export.yml` covers brick. No package walks Aqua Hideout's look any more; `testSewer.js` still checks its floors, which are unchanged.

## 2. For Hub
- **Claude's choices, open to change:** the looks take turns; how often each thing stands along a wall (`brickTiles`).

## 3. Next
- The repo has these tiles with clear water: a restored sewer could switch to it.
- The shady forest, then snowy routes (OW-12).
