# O6 Solver: one square and a neighbour (plan, awaiting owner go)

Built to PL-07 and overworld-architecture layers 4 and 5. Inputs: `overworld/metatileKb.json` (O4), `overworld/featureAtlas.json` (O5). No metatile ids, rules or legality invented.

## Proposed scope
1. **Fixture.** One grassland square (36x36 metatiles, the legacy `N`) plus its east neighbour, with regional intent taken from the kept legacy planner (`planMasses`, `planRoutes`): seam openings, road sketch, relief level. Tilesets: General + Petalburg.
2. **Domains.** Every cell starts as the attested ids for its tileset pair; seam bands and the plan's hard rules narrow them.
3. **Topology first.** Chiseled walkable paths between seam openings along the road sketch, reserved before any tile is picked.
4. **Stamps.** Hard stamps placed and locked; their `borderDomains` seed the cells around them.
5. **Solve.** Deterministic weighted WFC: propagate pair rules, most-constrained cell first, weights from O5 micro-patterns and templates, backtracking on dead ends, a connectivity constraint that keeps the reserved paths walkable.
6. **Neighbour.** Seam band agreed and locked first, both interiors solved against it, both maps validated together.
7. **Retry ladder.** New sub-seed, drop decoration, simplify relief, simpler composition, plain interior, then reject with the conflicting rules.
8. **Gates.** Technical (zero unattested pairs, valid ids, vanilla collision and elevation per metatile) and gameplay (reachability on real collision and elevation between all openings) are hard; visual stats (pair, 2x2, 3x3 share) reported only.
9. **Output.** Real-tile review sheet of both squares, gallery entries (grassland, junction), Node tests in CI, decision log, handoff.

## Not in O6
Export into the ROM and in-game walking (X4, O7), towns, forest, rivers, other biomes (O8a).
