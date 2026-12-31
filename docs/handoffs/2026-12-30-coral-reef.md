# Coral reef sea floors handoff, 2026-12-30

## 1. What changed
- Half the dive spots' sea floors are a coral reef: `engine/coralReef`, from Team Aqua's Asset Repo, downloaded when a ROM is built. `seabed.js` draws it with the same generator as Emerald's sea floor and then puts whole corals, kelp and sponges on bare sand and rock, each clear of its neighbours, so nothing is ever shut off.
- That repo's tilesets have three layers of tiles a metatile, the engine two. `aquaTileset.py` drops the layer that is empty; `testAquaTilesets.py` checks that no pixel is lost. The same `twoLayers` serves the next ones: Sewer (127 of 128 metatiles leave a layer empty), Shady Forest (139 of 186).
- Tiles beside each other: `buildCaveRules.py` `reefPairs` works them out from the shape of the ground, apart from the generator. After a change to it, copy `rules-cave.json`'s reef pairs into `approvedPairs.json`; the test says when they differ.
- `tests/fixtures/open-sea-package` now has a reef under the cove at (6, 3), dived and swum in the emulator.

## 2. For Hub
- **New decision (owner):** a blanket yes to anything useful in Team Aqua's Asset Repo that we have permission to use (overworld › Tilesets). It widens "vanilla only" and needs a register row.
- **Claude's choices, open to change:** half the dive spots; not under sea caves; the colours.

## 3. Next
- The sewer and the shady forest, then snowy routes (OW-12).
- The coral reef restoration task (M1) could use these corals.
