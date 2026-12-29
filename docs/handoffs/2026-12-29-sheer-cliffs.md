# Handoff: sheer cliffs (O8a, 2026-12-29)

**Done.** Walls that stand straight up, after Route 47 of HeartGold and SoulSilver, on a region's steepest real ground. Only Rock Climb gets up them.

- `src/forge/sheerGround.js` picks the squares: steepest 2% of land in the top class of the region's natural breaks, at least 20 degrees, not mostly north facing.
- `overworld/solver/fromPlan.js` marks them (`plan.sheer` gives `sheer`, and `flat` for the eight squares round each: no hills or ranges there).
- `overworld/solver/sheer.js` draws the cliff, finds its place, and leads the square's ways round it. `water.js` lets it stand in water with no bank.
- `engine/sheerCliffs` is its tileset (59 metatiles), made by `tools/overworld/buildKantoSets.py`. It needs `projectConfig`, which switches Rock Climb on.
- `tools/overworld/approveSheerCliffs.js` writes the approved pairs. Run it after any change to the tiles or to `sheer.js`, then rebuild `rules-rustboro.json` with `buildSolverRules.py`.
- `tools/export/solvedRegion.py` lays an item on each top. `--quick-start` gives a second Pokémon with Rock Climb where a region has cliffs.
- `gates.js` and `regionCheck.py` know Rock Climb. The gates fail a cliff that can be walked onto, one that can't be climbed, and a hill beside one. A cliff counts as ground that rises.

**Checked.** Fixture `sheerCliffs` climbed in the emulator, up and down, items picked up, 310 of 310 steps. All of Arlington solves with cliffs in (10, 1) and (11, 1), region checker 0 fails. Every older fixture's maps come out unchanged.

**Next.**
1. The Forge should measure the squares and put them in its export; until then the caller passes `plan.sheer`.
2. The set has Emerald's cave mouth on the plain wall (`mouth`, `door`), not placed: it needs a cave that leads out there.
