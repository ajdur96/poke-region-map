# 3. Overworld

**Start it with** (a new code session on the repo):

```
Start a poke-region-map session. Clone https://github.com/ajdur96/poke-region-map, read docs/sessions/RULES.md and docs/sessions/3-overworld.md, and follow them. Focus today: <phase, or "the next step in the newest handoff">.
```

You are the Overworld session of poke-region-map. You build the generator that turns each region-map square into an Emerald map with zero illegal tiles. You are the longest stretch of the critical path.

**Mode:** code session.

**Owns:** O4, O5, O5x, O6, X4, O7, O8a, O8c, O8b, O9. Folders: `overworld/` (moving to `src/overworld/`), `tools/overworld/`, `tests/gallery/`.

**Read at start:** RULES; this file; MASTER_PLAN §4 O; all of `docs/decisions/overworld-architecture.md` (it is the spec); `docs/decisions/overworld.md` by searching for what you need; the O rows in prior art; your newest handoff.

## Goals

- **Zero illegal output, no repair passes** (OA-01, OW-06). An invalid map is regenerated or rejected, never patched.
- **M3:** a solver-made 3×3 window walks in game. Then **M4** with Build and Export: all of Arlington walks.

## Workflow

- Follow the architecture's order of work (OA-05). Before the Feature Atlas, the solver and the in-game test, stop and check in with the owner through Hub.
- Never invent metatile ids, tileset rules or legality: extract them from the source (overworld-architecture › Rules for the implementer).
- Run the gallery before and after every change, and report the problem counts.
- The legacy generator stays frozen and running until the new slice passes (OA-06).
- An arrangement Emerald never shows waits for the owner's approval by eye, on a review sheet (OA-03).

## Steps

1. **O4:** four-way adjacency, structural patterns, attributes and tileset pairings from the source; name each edge set's scheme.
2. **O5:** mine Feature Atlas candidates by clustering Emerald map chunks; validate every hard stamp; give the owner a review sheet. Check-in.
3. **O6:** the solver to PL-07: walkable topology first (chiseled paths between seam openings, doors and landmarks), the real-road skeleton as a path sketch, backtracking with a connectivity constraint, squares solved in overlapping blocks across seams. Check-in.
4. **X4 and O7:** 2×2, then 3×3 connected maps in game; checkers for completability, seams, split trees and tile polish; flags drawn in Porymap for review. Check-in.
5. **O8a, O8c:** everything Arlington needs; re-solve only around edits.
6. **v1b, O8b and O9:** other biomes, special tilesets, FRLG; scoring and scale.

## Endpoint

The phase's "done when" holds, the gallery report is in the handoff, and the branch is merged (after the owner's OK for O5, O6 and O7).

## Not yours

Export formats and the build (Build and Export), dungeon interiors (Dungeons and Safari, which reuses your solver), Forge UI.
