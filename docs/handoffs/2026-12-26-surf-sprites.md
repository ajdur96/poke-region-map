# Surf sprites handoff, 2026-12-26

## 1. What was built
A surf sprite per Pokémon. Engine patch set `surfMons` (`engine/README.md`), on in `region-block-package`.

## 2. Space, measured
An engine with every set Arlington draws, `regionBlock` (its 4 MB block included), `projectConfig` and `surfMons` with the art uses 32,541,496 of 33,554,432 bytes: 1,012,936 left. `surfMons` is about 1.5 MB of that, art 0.8 and stand-ins 0.7.

## 3. For Hub
- Register: `VAR_UNUSED_0x40F7` is taken (`VAR_SURF_MON`).
- ROM space is short: about 1 MB is left for everything still to come.
- The regions `solvedRegion.py` compiles don't list `surfMons`, as with `projectConfig`.

## 4. Questions for the owner
- The drawn art has no stated licence. Settle permission before a ROM built with it is shared.
