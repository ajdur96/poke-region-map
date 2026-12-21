# Engine patch sets

Custom C for pokeemerald-expansion 1.17.2, kept as patches against the pinned commit (`79dd436`, EN-01) and applied by the build harness. The engine is never forked into this repo.

Each folder is one patch set:

- `files/`: new source files, copied into the engine tree as they are
- `hooks.patch`: a `git diff` against the pinned commit for the engine files it changes

A package turns them on with `"enginePatches": ["<name>"]` (`tools/export/buildRom.py`). By hand: `python engine/enginePatches.py ENGINE <name>`.

| Set | Phase | What it does | Check |
|---|---|---|---|
| `regionBlock` | X7 delivery spike | Reserves a 64 KB data block in ROM. `GetMapLayout` serves any layout the block holds, for the current map and for connected maps. `tools/export/regionBlock.py` writes package maps into a built ROM, no recompiling. Tileset table generated from `src/data/tilesets/headers.h` (Emerald part) | `tests/emu/regionBlockTest.py` |
