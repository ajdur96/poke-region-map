# Overworld Maps — Approved Architecture (write-up 2 of 2)

_Approved by the owner 2026-12-05 ("Yes, merge and start step 1"). Merges Claude's proposal with an outside AI's "Definitive Architecture and Implementation Specification" and Claude's amendments to it._

## Principle

> Regional intent determines requirements. Feature composition determines structures. Metatile domains determine valid possibilities. The solver constructs the map. Independent validators determine acceptance.

**Zero illegal output, and no repair passes.** An invalid map is regenerated or rejected, never patched and never exported.

## The five layers

1. **Regional intent.** What belongs in each square.
   - **Kept as is:**
     - the mass plan and biome classes;
     - missions, square roles and the route skeleton;
     - seam bands and edge contracts;
     - relief levels (`plan.level`, `tileLevels`);
     - seeds.
   - **The 14-class grid** stays as planning guidance only, never as final geometry.
   - **A new read-only plan validator** checks, among other things:
     - towns have cleared footprints and building plots;
     - no unplanned sea in deserts;
     - rivers have coherent ends;
     - required paths reach their destinations;
     - no forest on a mandatory clearing.
   - Bad plans are rejected before any tiles are made.
2. **Feature composition.** Which structures exist and where. A **Feature Atlas** of Emerald structures, in three kinds:
   - **Hard stamps:** fixed and never altered — stairs, cliff corners, building footprints.
   - **Soft templates:** larger Emerald patches that guide the layout and weight choices, but can vary.
   - **Micro-patterns:** 2×2 and 3×3 arrangements that guide local looks.

   Each feature records:
   - its footprint;
   - what may surround it;
   - its ports;
   - its collision and elevation;
   - its real metatiles;
   - its source map.

   The atlas is not a library of whole copied routes.
3. **Metatile constraints.** Every map cell gets a **domain**: the set of real metatile ids allowed there. Domains come from:
   - the plan's hard rules;
   - feature footprints;
   - which tilesets the square may use;
   - adjacency;
   - collision and elevation;
   - fixed seams.

   **Metatile id, collision and elevation are separate data.** In Emerald, collision and elevation are stored per tile in each map, not in the metatile, so export must set them on purpose.
4. **Constraint solver.** A deterministic, weighted Wave Function Collapse–style solver:
   1. Place and lock the stamps and boundaries.
   2. Propagate the rules.
   3. Fill the most constrained cell first.
   4. Pick with Emerald-derived weights.
   5. Back up on a dead end.
   6. Finish only when every cell is legal.

   It realizes the map locally. It does **not** design the route network.
5. **Validation and export.** Three independent gates:
   - **technical legality** (hard);
   - **gameplay integrity:** reachability, stairs, crossings, entrances, warps, connections (hard);
   - **visual quality:** a score against comparable environments and square roles, with a pass mark.

## Legality: where the rules come from

| Source | Treatment |
|---|---|
| Engine and tileset data (valid ids, attributes, collision, elevation) | hard |
| Emerald's adjacency pairs and designated structural patterns (cliffs, stairs, tree columns, shores) | hard |
| Emerald frequencies and composition measurements | soft (weights, score) |

- Not every generated 3×3 needs to have appeared verbatim in Emerald.
- An arrangement Emerald never shows is **unapproved until the owner approves it** by eye, on a review sheet (Claude amendment).
- Matching attributes never prove that two tiles look right together.
- **Finding from step 1 (Dec 5):** judged against the other Emerald maps, a real Emerald route has:
  - a median **~4%** of neighbour pairs, **~12%** of 2×2 windows and **~38%** of 3×3 windows that no other map shares (this is a share of window positions).

  So **only pairs can be a strict rule.** 2×2 and 3×3 windows are guidance and score.
- **Sparse tilesets (Lavaridge, Mauville):** rules come from the real primary/secondary pairing. Then, in order:
  1. use General tiles where they genuinely fit;
  2. use owner-approved transitions;
  3. allow fewer kinds of features.

  **Legality is never weakened.**

## Gameplay and seams

- **Two linked models:**
  - **gameplay topology:** walkability, required paths, entrances, crossings, elevation changes;
  - **visual composition.**
- **Topology first.** Reachability is then verified on the real collision and elevation.
- **Seams are solved at the region level:**
  1. agree the edge contract;
  2. make a boundary pattern legal for both sides' tilesets and lock it;
  3. solve the interiors against it;
  4. validate both maps together.
- **Claude amendment, Emerald vs FRLG tilesets.** FRLG maps use a different primary tileset. The game draws a neighbour's edge with the current map's tiles. So an FRLG square and an Emerald square can't share a seam band. **Open:** either no direct FRLG–Emerald connections, or a buffer rule. **Decided 2026-12-18 (OW-09):** port common FRLG looks into Emerald-family secondaries; true FRLG squares join Emerald ones only through a gatehouse, tunnel or cave warp.

## Failure and retry

All legacy cleanup passes, greedy fallbacks and repair steps are deleted when the new pipeline replaces them. The deterministic retry ladder:

1. a new sub-seed;
2. drop optional decoration;
3. simplify optional relief;
4. a simpler interior composition;
5. **a plain interior** (grass, column trees, the path, the locked seams), built only from pieces checked once so it can always be drawn legally (Claude amendment: our approved flat step);
6. reject the square and report the conflicting rules. With step 5 in place, this should only happen when the plan itself is wrong.

Only soft preferences and optional features may relax. Legality, required connectivity and seam contracts never do.

**Claude amendment:** some legacy cleanup passes encode real Emerald facts. These move into the plan validator and the feature definitions instead of being lost:
- water at least 3 tiles across;
- trees as 1×2 columns on even rows, never the round 2×2 trees;
- stairs at most 3 wide;
- a rock edge between sand and grass;
- no trees touching water;
- ledges 1 tile thick, never facing north.

## Testing

- **A permanent gallery of about 12 fixed scenarios:**
  - grassland;
  - forest;
  - desert;
  - coast;
  - mountain;
  - river crossing;
  - town;
  - multi-level cliffs;
  - mixed biomes;
  - sparse tileset;
  - wild;
  - junction.

  Island and volcanic scenarios will come from real exported regions.
- **On every run:**
  - same fixtures;
  - before and after images;
  - problem overlays;
  - violations by map and tileset;
  - pair, 2×2 and 3×3 statistics;
  - feature and gameplay failures;
  - time and retries.
- The gallery guards against regressions. It is not an automatic judge of looks.

## Export (early)

- **Milestone A, one map.** Export a known-valid map and walk it. Check:
  - layout and block data;
  - metatile ids;
  - collision and elevation;
  - headers and map.json;
  - border blocks;
  - loading and movement.

  Start by round-tripping a vanilla route.
- **Milestone B, connected maps.** A 2×2 region, then a 3×3. Check:
  - connections and offsets;
  - seams;
  - tileset combinations;
  - borders and scenery;
  - buildings, objects, doors and warps;
  - walking between maps.
- **Later:** encounter tables (from the wild-encounters decisions) and the remaining map metadata.

## Keep, replace, add

| Component | Decision |
|---|---|
| Mass plan, missions, route skeleton, roles, seeds, relief planning | keep |
| Seam contracts | keep and strengthen |
| Template atlas | grows into the Feature Atlas |
| Emerald measurements, tile models, adjacency data | keep and strengthen |
| 14-class grid | planning guidance only |
| Greedy metatile placement, cleanup passes, opt-in reshape and solver | replace / delete |
| "Bare rocky ground" | replace with real validated features |
| Town squares as terrain | replace with town structures |
| Exporter, gallery, plan validator, feature provenance | add |

## Order of work

1. **Freeze and measure** — **done Dec 5** (see the decisions log). Legacy generator frozen at commit `9353055`.
2. **Validate regional intent:** the plan validator for biome, town, water, river and route rules.
3. **Prove export:** Milestone A.
4. **Metatile knowledge base:** four-way adjacency (west and north are the reverse of east and south), structural patterns, attributes, tileset pairings.
5. **Feature Atlas:** 15–30 grassland structures first; every hard stamp validated.
6. **Solver:** one grassland square and a connected neighbour; then replace steps 4–7.
7. **Test in the game:** all hard gates pass; export and walk the region.
8. **Expand:**
   - other biomes;
   - towns;
   - bridges;
   - caves;
   - borders;
   - special tilesets;
   - FRLG.
9. **Final scoring and scaling:** the visual score (step-8 judge), large seed tests, performance.

Claude checks in with the owner before each heavy stage: the Feature Atlas, the solver, and the in-game test.

## Rules for the implementer

- Keep the legacy generator running until the new slice passes its tests.
- Never invent metatile ids, tileset rules, data formats or legality. Extract them from the project data and the source.
- Report ambiguity, with a proposed resolution, instead of choosing silently.
- Excluded:
  - reintroducing cleanup passes;
  - greedy placement with illegal fallbacks;
  - inferring visual legality from attributes;
  - requiring every neighbourhood to be copied;
  - making every template immutable;
  - having the solver design routes;
  - weakening legality for sparse tilesets;
  - rebuilding all environments at once.

## Definition of done

A region is done when all of these hold:

- every metatile is valid for its tileset;
- all adjacency and structural rules pass, inside maps and across seams;
- features are structurally valid;
- every required destination is reachable;
- collision and elevation work;
- towns, buildings, bridges and caves work;
- the maps export into pokeemerald-expansion 1.17.2, load and play;
- the visual score meets the Emerald standard;
- generation is deterministic and within the browser budget.
