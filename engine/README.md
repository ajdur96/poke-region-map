# Engine patch sets

Custom C for pokeemerald-expansion 1.17.2, kept as patches against the pinned commit (`79dd436`, EN-01) and applied by the build harness. The engine is never forked into this repo.

Each folder is one patch set:

- `files/`: new source files, copied into the engine tree as they are
- `metatiles.json` (`bridgeEnds`, `skyPillarRoof`): metatiles appended to a tileset by `enginePatches.py`
- `hooks.patch`: a `git diff` against the pinned commit for the engine files it changes

A package turns them on with `"enginePatches": ["<name>"]` (`tools/export/buildRom.py`). By hand: `python engine/enginePatches.py ENGINE <name>`.

| Set | Phase | What it does | Check |
|---|---|---|---|
| `bridgeEnds` | O8a Arlington's squares | Appends six metatiles (862 to 867) to the Rustboro tileset: the bank ends of Route 104's east-west planks and their shadow, assembled from 8×8 tiles vanilla already draws in the same palettes. No tiles, palettes or vanilla ids change. `tools/export/solvedRegion.py` turns it on for a region that draws them; an engine built once for `regionBlock` data needs it too | `tests/emu/regionWalkTest.py`, `tools/overworld/testSolverRules.py` |
| `skyPillarRoof` | O8a Arlington's squares | Appends four metatiles (715 to 718) to the Pacifidlog tileset: the far edge of Sky Pillar's roof, its bottom row turned upside down. No tiles, palettes or vanilla ids change. `tools/export/solvedRegion.py` turns it on for a region with a tower; an engine built once for `regionBlock` data needs it too | `tests/emu/regionWalkTest.py`, `tools/overworld/testSolverRules.py` |
| `regionBlock` | X7 delivery spike, X8 region data system | Reserves a 4 MB data block in ROM. `GetMapLayout` serves any layout the block holds, for the current map and for connected maps; `Overworld_GetMapHeaderByGroupAndId` serves its map headers, and with them events and scripts. Both also serve new maps, under numbers the build doesn't have; `gWildMonHeaders` is the block's wild tables when it has any; `GetTrainerStructFromId` serves its trainers. `gRegionMapEntries`, `gRegionMapInfos` and the Town Map's grid come from the block when it has a Town Map; the PokéNav's zoomed map then leaves out Hoenn's street maps and landmark names. `GetHealLocation` and the blackout's healer lookup ask the block first, which also decides where Fly lands. `include/regions.h`: Kanto map sections count as Kanto only in FireRed/LeafGreen builds, since any region may borrow Kanto names. `OW_HIDE_REPEAT_MAP_POPUP` is on, so the name banner opens only when the name changes, and `OW_TIME_OF_DAY_ENCOUNTERS`, for the Forge's tables. `tools/export/regionBlock.py` writes package maps into a built ROM, no recompiling. Tileset table generated from `src/data/tilesets/headers.h` (Emerald part) | `tests/emu/regionBlockTest.py`, `tests/emu/regionEventTest.py`, `tests/emu/regionNewMapTest.py`, `tests/emu/regionTownMapTest.py`, `tests/emu/regionFlyTest.py`, `tests/emu/regionEncounterTest.py` |
