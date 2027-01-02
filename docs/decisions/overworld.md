# Overworld Maps — Decisions Log

_Last updated: 2026-12-30 (Cycling Road)_

A living record of how the explorable overworld maps (routes, towns, dungeons) are generated. "Why" lines record only reasons the project owner gave. Items marked **Proposed** or listed under **Open** are not final.

## Decided (2026-11-24)

- **Scale:** fixed per region.
- **Style:** stylized corridors. Maps need to capture the vibe and be recognizably similar to the real place, but don't need to be 100% faithful.
- **Where it runs:** in the browser, inside Region Map Forge (`ajdur96/poke-region-map`), so people can do it themselves.
- **Tilesets:** vanilla only. **FRLG tilesets count as vanilla ("totally fair game").**
- **New art approved (night):** side stairs, Rock Climb walls, wetland/mud, snowy trees. This relaxes "vanilla only" for this list.
- **Team Aqua's Asset Repo (owner, 2026-12-30):** "I'd like to give a blanket yes to anything in this repo that would be useful to us and have permission to use." So its art needs no approval piece by piece. Its terms are checked for each piece, a build downloads it, and `NOTICE` credits the artists. The first is the coral reef (dungeons › Dive spots).
- **Mud:** no running, but the player does not move very slowly (owner, 23:22: "maybe no running but not move very slowly"). Corrected from an earlier entry that read "move very slowly".
- **One map per region-map square** (approved, night).
- **Edge rule (approved, night):** within 7 metatiles of a connected edge, use only metatiles from the shared primary tileset (General). Biome-specific secondary tiles go in the square's interior.
- **Towns:** capping at 16 is acceptable if necessary.
- **Map corners:** the generator script must handle the diagonal corners where connected maps meet.
- **Side stairs:** if vanilla has none, add them (owner request).

## Decided (2026-11-25)

- **Square size: 32×32** (owner, after testing the prototype: "32x32 definitely seems better"). Was: test 24 vs 32.
- **New art source:** community GBA tiles (with credit).
- **Mud stops bikes.** Using `MB_NO_RUNNING` already does this: `GetBikeCollisionAt` treats running-disallowed tiles as impassable for bikes (verified in `src/bike.c`). No C change.
- **Generation pipeline (approved):** data-driven layout first (real data decides what goes where; a guaranteed path decides where the player walks) → cellular automata only as a smoothing and texture step (never touching the path, the edge band, water or other protected features) → reachability check and repair.
- **Corridor width adjusts by land cover:** forest narrow, grassland wide. Why: to make it more real.
- **Widths don't scale with square size** (9 am): fixed in tiles for both the 24 and 32 tests.
- **Keep OSM road geometry** (9 am) for ports and path following.
- **First test: a 3×3 grid** of squares (4 pm). Replaces the single-route vertical slice as the first step; it tests real seams and corners.
- **Seam strips and corner blocks (approved 5 pm):** the whole seam band matches across the edge. Each shared edge's band is generated as one 14-tile-wide strip (7 tiles on each side) at the region level, before the maps; each map copies its half. Corners are 14×14 blocks generated from the four surrounding squares. The strip blends the two sides' covers gradually (General tiles only), so rocks don't meet trees at a hard line, and multi-tile objects like trees are never cut by the seam. Why (owner): "what if one opening is bordered by rocks and one by trees?"
- **Palette recolors approved (8 pm):** recoloring vanilla town tilesets to fit a biome (e.g., Rustboro → sandy desert, Sootopolis → snow) is OK ("Palette change is great").
- **Corridor width: Option C (8 pm):** a walkable path (3–6 tiles) plus a verge that grows with openness (forest about 1, shrubland about 2, grassland about 3–4). See formula step 3. **Superseded by OW-05 (path width 2 to 4 tiles, 2026-11-27).**
- **Adopted from the outside overworld plan (4 pm, all "worth adopting" items):**
  - **Edge width = the narrower side:** edgeWidth = min(widthA, widthB), not the average.
  - **Junctions for 3+ ports:** connect ports through an interior junction, preferably a real OSM intersection; two ports get one path.
  - **Ports only where the region's routes say a connection exists,** not wherever an OSM road crosses an edge. At most one required port per shared edge for now.
  - **Walkable path vs corridor:** the walkable path is distinct from a cleared verge (about 1–2 tiles in dense vegetation, about 1 in open terrain) around it.
  - **Water is structural:** cellular automata never change it. Road–river crossings get explicit bridges, 3 metatiles wide, protected along with both approaches.
  - **Cellular automata rule (starting):** count the 8 neighbors; a wall cell opens if fewer than 4 neighbors are walls; an open cell becomes wall if 5 or more are; otherwise unchanged. 3 iterations, tuned in testing.
  - **Reachability:** 4-direction adjacency only. Flood-fill from required ports to every required destination (other ports, entrances, bridges, mandatory locations).
  - **Repair loop:** deterministic A* repair corridor at least 3 wide, frozen after carving; limited attempts, every repair logged; if repair keeps failing, use a simple guaranteed-connected fallback network rather than export a broken map.
  - **Region-wide checks:** every connection exists on both sides; both sides of a shared edge have identical port properties; the region's map graph is connected; no unintended connections. A seam mismatch is a validation failure, never silently fixed on one side.
  - **Hierarchical seeds:** region → square → edge (keyed by the sorted pair of square IDs) → layer → repair attempt; a seeded PRNG (e.g., Mulberry32); never `Math.random()` for generation decisions. Store the seed and algorithm version so old maps stay reproducible.
  - **No mandatory one-way ledges** in version 1.
  - **Test metrics:** seam failures, unreachable destinations, region graph failures, first-pass reachability, repair count, route deviation from OSM, generation time, visual variety.

## Decided (2026-11-26, 9 am)

- **Square size: 36×36** ("add a bit of size … and leave it at that"). Replaces 32×32.
- **Plenty of hidden-ness** in off-path content.
- **Confirmed (9:21 am):** walkability view = walk / wall / surf / ledge; size switch dropped (36×36 only); **every square that qualifies is wild**; **use NDVI** (MODIS 250 m via Planetary Computer, approved as a new data source); **field-move obstacles (Cut, Rock Smash, Strength, Rock Climb) gating hidden pockets — eventually**.
- Owner requests (confirmed above): a preview switch that shows tiles only by walkability (walk / wall / surf / ledge); organic (non-straight) square edges and corners; some **wild squares** with no defined or broad path ("they'll still have a path through, just not a defined or broad one"); a data-driven tall grass share (NDVI suggested).

## Decided (2026-11-25, 11 pm)

- **About 80% of the walkable area should be off the path.**
- **One-way ledges are allowed** (as long as there is always another way back; mandatory one-way ledges stay out).
- **Next build = relief + winding paths** (items 1–2 of the exploration plan below). Then off-path content, fine land cover, caves.

## Exploration plan (Claude, 10 pm; order approved for items 1–2)

1. Relief: terrace levels, cliffs, one-way ledges, side stairs. — **built in proto-2**
2. Winding main path through seeded waypoints drawn to interesting spots, stronger meander. — **built in proto-2**
3. Off-path content: side branches, loops, dead-end pockets, jungle thickets, tall grass, ponds, clearings.
4. Fine land cover: keep the 10 m WorldCover from forging (like roads).
5. Caves: shortcut caves, through-caves (route goes through when going over is too steep), dead-end caves.

## Owner feedback on the prototype (2026-11-25, 10 pm)

- "A promising start", pushed to `main` (commit 43644dc) and tested by the owner on GitHub Pages.
- Routes feel boring: "I want each route to feel like something vast, mysterious and in need of deep exploration, but so far they just look like paths. Things are too straight."
- Asked how routes will deviate where there is a cave.
- Salt Lake City test: Mt. Olympus came out all forest, not mountain.

## Owner ideas (to look at closer)

- Biomes without a vanilla look use the closest vanilla look; "we need to look closer":
  - Mangroves → Mossdeep trees
  - Snow → ice cave
  - Tundra → volcanic ash
- A wetland tileset like Sinnoh's (new art — approved).
- Hide the map name pop-up when entering a map with the same name as the one exited.
- **Incompatible special biomes in one square** (5 pm): does there need to be a rule that unlike biomes needing different special tilesets (jungle/desert, mangrove/tundra) can't share a square? Unlikely, but possible if squares cover a lot of ground.
- **Town tilesets matched to biomes** (5 pm): adjust the unique town tilesets to correspond to biomes, e.g., Rustboro as desert, Sootopolis as snow.
- **Pacifidlog rule and dense jungle stands approved (9 pm).** Confirmed by the owner: the player can walk through the single gaps between Emerald's jungle trees.
- **Pacifidlog-style towns** (8 pm): no real cities are like Pacifidlog, so use it either (a) when a town is on an island but the region's scale makes the island too tiny to hold a real city, or (b) for island cities in general. Not yet chosen. Follow-up (9 pm): asked for an option between (a) and (b); Oahu as Pacifidlog "would be appropriate on some constructed region, but obviously not all."
- **Dense jungle stands** (9 pm): in several places Emerald places jungle trees with only a single space between them, which "makes it very interesting" and gets dense forest across well. Not wanted for a whole map.

## Proposed (Claude) — not decided

- **Pop-up:** set `OW_HIDE_REPEAT_MAP_POPUP` to TRUE; give all squares of one route the same MAPSEC.
- **Mud implementation:** use the existing `MB_NO_RUNNING` behavior on the new mud metatiles (normal walking speed, running and bikes blocked). No C change. Wetland tall grass can use `MB_LONG_GRASS` (Route 120 style): encounters and no running.
- **Multiple looks per square — biome-combo secondaries (4 pm):** most looks (grass, tall grass, standard trees, water, rock, paths) come from the General primary, so they mix freely in any square. Only special looks need the one secondary. Build combo secondaries for looks that commonly sit side by side (e.g., wetland + forest, desert + rocky, snow + tundra, coast + mangrove). Each square picks the secondary covering the most of its land cover: argmax over secondaries T of Σ_c share_c × covers(T, c). Looks the chosen secondary lacks fall back to the nearest General look.
- **Incompatible special looks (5 pm): no ban; a fallback rule instead.** A special look only counts toward the secondary choice if it covers at least a minimum share of the square (starting value 15%, Claude's judgment). The losing look is drawn with its nearest General look (jungle → standard trees; desert → General sand; mangrove → standard trees + shallow water; tundra → plain grass and rock) and logged in the debug output.
- **Biome towns by palette (5 pm):** match each vanilla town tileset to the biome its art already suggests (Fallarbor → tundra/ash, Lavaridge → volcanic, Fortree → jungle, Mossdeep → tropical/mangrove, Slateport/Lilycove → coast, Pacifidlog → water village), and recolor palettes where the shapes fit but the colors don't (Rustboro's grey-beige stone → sandy desert; Sootopolis's white stone → snow). Palette swaps change only colors, so the tile budget is unaffected.

- **Pacifidlog rule between (a) and (b) (9 pm; approved):** (1) forced when the island is too small to fit a town footprint on land at the region's scale; (2) otherwise, at most one Pacifidlog-style town per region (Emerald has one), chosen by seeded weighted draw among the remaining island towns, weighted toward smaller and less built-up islands: weight = (1 − islandArea / largestIslandArea) × (1 − builtUpShare). Other island towns use a coastal town tileset. Oahu becomes Pacifidlog only when it is a speck at the region's scale, or when it is the least-city-like island town in the region.
- **Dense jungle stands (9 pm; approved):** an optional "thicket" pattern — jungle trees on a lattice with single walkable gaps — placed only in pockets off the corridor where forest is densest and humid. Starting rule: eligible where tree cover share ≥ 0.85 in a humid Köppen class; thicket chance = clamp((treeShare − 0.85) / 0.15, 0, 1); cap at about 20% of a square's interior. Thickets are optional for reachability (never required to cross a square). The owner confirmed the gaps are walkable in Emerald.

### Corridor formulas (Proposed, 2026-11-25)

N = metatiles per square side (24 or 32). Values marked "starting" are Claude's judgment, gameplay-calibrated, to tune in testing; not sourced.

1. **Ports (where the path crosses a square edge).** Computed once per shared edge, so both squares agree exactly.
   - If a real road crosses that edge (kept OSM geometry): port = the tile where it crosses.
   - Otherwise: port = N/2 + seeded, center-biased jitter.
   - Clamp so the full corridor fits: p ∈ [w_port/2 + 1, N − w_port/2 − 2].
   - Port width w_port = min(widthA, widthB) (adopted), held constant through the 7-tile edge band.
2. **Path skeleton (least-cost path from entry port to exit port, or through a junction for 3+ ports).**
   - cost(t) = c_cover(t) × (1 + k_slope · slope(t)) × (1 + m · noise(t)); real road tiles × 0.3; water impassable unless a bridge is generated; peaks impassable.
   - The path runs straight (perpendicular to the edge) for the 7 tiles of each edge band.
   - noise = seeded smooth noise so the path meanders instead of running laser-straight.
3. **Width along the path — Option C (decided 8 pm): path + verge.** **Superseded by OW-05.**
   - share_c(s) = share of cover class c within 3 tiles of path point s.
   - Path width: p_raw(s) = Σ_c share_c(s) × p_c; p(s) = clamp(round(p_raw), 3, 6).
   - Verge width (each side): v_raw(s) = Σ_c share_c(s) × v_c; v(s) = clamp(round(v_raw), 1, 4).
   - Both smoothed along the path (moving average over 7 tiles); not scaled by N (decided); held constant through the edge band.
   - Starting values (tiles; Claude's judgment, partly from the outside plan's path table; tune in testing):

| Cover | Path p_c | Verge v_c |
|---|---|---|
| Tree cover (forest) | 3 | 1 |
| Mangrove | 3 | 1 |
| Herbaceous wetland | 3 | 1 |
| Shrubland | 4 | 2 |
| Built-up | 4–5 | 1 |
| Snow | 4 | 2 |
| Moss and lichen (tundra) | 5 | 3 |
| Bare / desert | 5 | 3 |
| Cropland | 5 | 3 |
| Grassland | 6 | 4 |

   - The verge is the managed edge: tall grass, flowers, scattered trees; beyond it, open land stays walkable, while forest, rock and water stay walls.
   - Seam contract stores both: edge path width = min(pA, pB); edge verge = min(vA, vB).
4. **Corridor** = path (every tile within p(s)/2 of the skeleton) plus verge (the next v(s) tiles on each side).
5. **Outside the corridor:** filled by land cover (trees, rock, water, etc.), then cellular automata smoothing; inside: tall grass and details come later.

### Biome → tileset starting table

| Biome / cover | Source art | Notes |
|---|---|---|
| Temperate forest, grassland, cropland | General + Petalburg | Generic Hoenn route look |
| Dense humid / tropical forest (incl. bamboo) | Fortree | Jungle trees, long grass |
| Flower | Mauville or Ever Grande flowers | |
| Desert | Mauville | Deep sand (Route 111) |
| Rocky area, volcanic mountain | Lavaridge, Mauville rocks | |
| Tundra | Fallarbor ash ground and ash trees | Avoid the ash-grass metatile (its behavior) |
| Snow | FRLG Seafoam Islands + new snowy trees | Snowy ground, snowy rocks, icy water; port into an Emerald-family secondary; change behavior from cave to normal. Avoid the Shoal Cave ice tile (slippery) |
| Mangrove | Mossdeep round trees + shallow water | |
| Wetland / swamp | New Sinnoh-style art (mud) + Fortree puddles + General shallow water + long grass | |
| Beach | Slateport sand + General ocean | |
| Lake, river | General pond water | |
| Ocean, dive spots | General + Mossdeep deep water | |
| Town / city | Rustboro, Lilycove, Mauville, Slateport (by size) | FRLG city sets optional |
| Cave, cave water | Cave, Meteor Falls | |

## Prototype implementation (Claude, 2026-11-25, `ow-proto-1`) — choices made in code, for review

Code: `overworld/overworldGen.js` (generator, no DOM), `overworld/testOverworld.js` (Node tests), an **OVERWORLD 3×3** preview button in the Forge, and road geometry now kept in memory (`state.roadLines`; not saved with the region yet, so restored regions fall back to seeded ports). Not yet pushed to GitHub.

- **Seam strips and corners by construction:** base terrain is one region-level raster keyed by global tile position (padded 8 tiles past the window), so both sides of every seam and corner come from the same data and the same seed.
- **Order:** cellular automata smooth the base terrain *before* paths are carved (the outside plan smooths after); carved paths are never touched afterwards.
- **Unlinked edges** of active squares get a 2-tile wall line (trees, or rock in desert/tundra/snow), so nothing suggests a crossing where no connection exists.
- **Rivers** are 2-tile channels between neighbouring river sub-cells (L-shaped across diagonal steps). A river in a port's approach narrows that contract's path to the 3-wide bridge.
- **Lakes and sea are crossed by Surf**, not bridged or filled: paths may run over them (cost 2), and squares that are only joined across water are flagged "needs Surf".
- **Seeded ports slide along the edge** to keep their approach on dry land when they can; road ports stay at the real crossing.
- **Peaks** are a very costly mountain pass (cost 12), not a blocker, because the region map already routes some roads over peak squares.
- **Results so far:** synthetic test region passes all checks at 24 and 32; across 158 windows from random demo regions, every check passed with 0 repairs and 0 fallbacks; generation takes up to ~160 ms per 3×3 window in Chrome.
- Not in the prototype yet: dense jungle thickets, tall grass, biome secondaries/metatiles, towns' interiors, Pacifidlog rule, export to pokeemerald maps.

## Prototype 2 (`ow-proto-2`, commit 178a5b3, pushed 2026-11-25) — choices made in code, for review

- **Terrace step** = max(12 m, ¼ of the 75th-percentile elevation range inside a square), region-wide; levels are log-compressed (3·log2(1 + d/3), d in steps) so big mountains get a few tall terraces, not dozens. Smooth noise (±0.45 step) makes contours wander. Regions without elevation use pseudo-heights from the terrain classes.
- **Cliffs** on every level boundary (land only). **Ledges:** 1-level cliffs facing S/E/W, chosen per 8×8-tile chunk with 35% chance. **Extra stairs:** 5% of cliff tiles, so plateaus can be explored. Stairs facing E/W are side stairs. North-facing drops stay cliffs.
- **Trap rule:** reachability follows ledges one way; any ledge whose landing can't get back to the ports becomes stairs.
- **Waypoints:** 1–3 per leg (1 if a real road runs through the square), from 48 seeded candidates scored for water's edge, openness and high ground plus distance from the straight line; at least 6 tiles apart. Meander noise ×1.5 at a 4-tile scale; turn penalty 0.1; reused path tiles cost 3×.
- **Wall densities per class** (starting values): forest 0.70, mangrove 0.65, rocky 0.42, shrubland 0.22, wetland 0.15, snow/tundra 0.12, grassland/desert/built-up 0.10, cropland 0.04. Rocky ground is now open with outcrops instead of solid rock.
- **Results:** synthetic tests pass. Across 154 windows from random demo regions: every check passed, 0 repairs, 0 fallbacks, 0 traps; levels per map median 3.1 (range 1.7–5.3); **off-path share median 62% (lowest 38%)** — below the 80% target. The main reasons: the decided path widths (grassland path 6 + verge 4) and waypoint legs make wide trails, and glades/plateaus not joined to the path don't count yet. Off-path content (item 3) should raise it; narrower paths would too, but that changes a decided value.

## Owner observations on proto-3 (2026-11-26, noon)

- **Ledges** in the games don't wind much: right-angle turns at most, mostly straight, because you can't jump the corners.
- **Stairs** can't be diagonal from each other — the cliff needs room to turn — so at most a chess knight's move apart. Stairs only ever climb one level now; more interesting with variety that depends on the real terrain and land cover.
- **Map border:** each square has just one repeating border pattern, so a river, cliff or ledge that runs off the square (where there's no connected map) looks off. Asked for options.
- Engine fact (verified, 1.17.2): outside a map with no connection, the engine draws the layout's border block repeated (`border_width` × `border_height`, 2×2 on 778 layouts, 3×2 on 7) and treats it as impassable (`fieldmap.c`).

## Decided (2026-11-26, 1 pm)

- **Terrace blocks:** test both 4×4 and 3×3 tile blocks for rectilinear terraces (straight cliffs and ledges with right-angle turns).
- **Border:** B (border block matched to each square) + D (corner rule) everywhere, plus C (**scenery maps**) where a river or cliff crosses an unconnected edge. **Nothing in a scenery map may be walkable** — e.g., rocks in the water so it can't be surfed.
- **Ledge lengths:** any length of 3+ is possible (a ledge is a seeded segment of a straight run that never touches its ends).
- **Crossing kinds:** shape varies with the data (single ledge vs. tall cliff with a longer flight, from slope); look varies by palette (land cover). Biome-coloured stairs are copies of the stair tiles in the biome's secondary tileset, so General's palettes never change — fine **as long as stairs of different colours are never right next to each other**. Inside the seam band, stairs use the General (stone) look.
- **Sand slopes: dropped.** Deserts use ledges and stone stairs (like Route 111).
- Verified in the General tileset render: south-facing ledges, brown rocky cliff faces, grey stone stairs exist in vanilla; wooden/log and city stairs to audit in other tilesets.

## Owner observations on proto-4 (2026-11-26, 5 pm) and audit

- Some stairs descend right into the side of a cliff; some ledges sit side by side with cliffs ("which doesn't work"); asked whether some areas can't be entered because one-way ledges surround them.
- **Audit (Claude, 211 maps from demo regions, 4×4 blocks):** 98 of 775 stair flights (13%) end against a wall or cliff; 394 ledge tiles sit next to a plain cliff tile on the same line (every ledge was a segment of a cliff run, so both ends touched cliff); 69 walkable areas of 12+ tiles (2,458 tiles, ~1.4% of walkable ground) can't be entered from the route within their square.

- **Decided (5:34 pm): not every area needs to be enterable**, but an area the player can't enter **must not have ledges** on its edge — ledges would mislead the player into thinking it is enterable. **Also no ledges *within* unenterable areas** (owner, 5:51 pm). Fixes 1–3 and 5 built in proto-5 (one type per boundary; gaps on ledge lines, stairs only on cliffs; every flight needs ground at both ends, flights climb stacked cliffs on steep ground; 3+ flat tiles between parallel boundaries).

## Relief redesign — approved solution (2026-11-26, 11 pm; not built yet)

Merged from Claude's proposal and the outside review, with two changes (stairs, not cliffs, are kept out of the seam band; terrace count is a starting target, not a cap). Principle: **build a valid structure first, render tiles once, check, and regenerate — never patch.**

1. **Layers:** geographic inputs → terrain and topology (terraces, plateaus, route nodes, required connections) → relief objects (cliff lines, corners, stair flights, landings, ledges, exclusion zones) → rendered 36×36 map.
2. **Objects are the source of truth.** Every object has a structure ID and claims its tiles in a **reservation grid** (seam, cliff, corner, stair, landing, ledge, path, unenterable). Placement is all-or-nothing; later stages can't change committed objects; content (paths, grass, trees, ponds, pockets) only fills free space.
3. **Terraces:** cliffs come only from real elevation. Few, broad terraces (start at two levels per square, three in rugged ground — a target, not a cap). Plateaus too small or too narrow (width *and* depth, measured against the stair, landing and path footprints) merge into a neighbour **before** cliffs are drawn.
4. **Cliff lines:** chains of straight horizontal/vertical segments joined by explicit corner pieces; continuous by definition — the only openings are placed stair flights. Cliffs may run through the seam band; **stairs may not**; each port's approach stays on one level, and connected maps' ports share a level.
5. **Stair flights as prefabs:** one complete piece on a straight segment, away from corners; stairs on N/S faces, side stairs on E/W faces; set into the cliff with cliff on both flanks; both landings reserved as flat ground; exclusion zones compared footprint-to-footprint (knight's-move rule); one style per flight (stone, dirt, sand, snow by land cover), different styles never touching. Footprints come from real Emerald templates. **Multi-level flights only once the engine's behaviour is confirmed** (see the Emerald analysis: land is almost all one engine elevation, so tall flights look likely to be safe).
6. **Fewest stairs:** a plateau graph; the solver picks the minimum valid flights connecting required nodes (ports, junction, later items); a small budget of extra flights scored by what they add (viewpoint, item spot, loop, wild area). Plateaus are required, optional, or sealed; sealed ones carry no ledges.
7. **Routes as constraints:** ends and connections fixed; the planner may move a crossing, reshape a cliff, or simplify terrain rather than force a bad flight. Routes reach flights through their landings and never change relief objects.
8. **Ledges as their own layer:** straight runs with right-angle turns, corners not jumpable, on flat ground within one terrace, never on a cliff's line, never touching stairs or landings, never in or beside sealed ground, never the only way to a required place, no traps (directed-graph check). Density, lengths, directions and end caps come from the Emerald analysis.
9. **Checks are read-only** and report by structure ID (e.g., "STAIR_014: missing lower landing at (18, 27)"): cliff continuity, corners, stair placement/landings/flanks/orientation, no L-shapes or diagonal flights, stair colours, ledge rules, reachability both ways, no traps, seams, borders, scenery continuity, determinism. **Zero tolerance** — including zero flights without ground at an end.
10. **Retries:** attempt seed = H(square seed, algorithm version, attempt); separate random streams for terrain, stairs and ledges; 5–8 attempts with simpler relief each time (fewer terraces → merged plateaus → fewer optional stairs/ledges → essential crossings only → flat interior). Shared edge contracts never change on a retry; if even the flat fallback fails, report a hard failure instead of exporting.
11. **Build order:** object types + a renderer for hand-made layouts → one stair and one side stair prefab that provably can't be placed wrong → cliff planner → terrace planner → connectivity planner → ledge planner → integration and large seed tests compared with Emerald. Existing geography, routes, ports, scenery and content systems stay.

## Decided from the Emerald analysis (2026-11-26, 11:28 pm)

- **Ledge density follows Emerald by land cover:** open/grassy land ~5 ledge tiles per 100 walkable tiles, mountains similar, desert ~1, jungle ~0.3, none on water.
- **Ledge ends follow Emerald:** usually one end against a tree or rock, right-angle turns allowed (replaces "open at both ends").
- **Tall grass: raise the grassland maximum toward Emerald's 20–38%.**
- Stairs measured (see "Emerald stair analysis" below).

## Decided — stairs (2026-11-27, 7:54 am)

- **Density:** stairs may be more common than in Emerald (owner: "I would be ok if they are more common").
- **Flight width follows land cover.**
- **Side stairs follow the same rules as N/S stairs**, turned sideways.
- **Decided (8:10 am):** target **1 flight per 100 walkable tiles** ("let's see how that looks"). **Rugged terrain gets a higher cap: 12 flights per map for the first test** (8 is too low). **Depth usually 1, but 2 or 3 in mountainous and similar areas.** **1-wide jungle stairs count as hidden content if they aren't on the path.**
- **Decided (8:29 am):** deeper flights mean **thicker cliffs (2–3 tiles) in mountains**; mountains may get **extra elevation not from the contours** so they feel significantly more like mountains. **Mountainous/rugged = both** terrain class (hill, mountain, peak, rocky cover, plus volcanic, snow, tundra) **and** steep real elevation. **Caps: 8 flights on ordinary ground, 12 on mountain/rugged ground.** Owner: proceed with the rebuild.
- **Proposed (Claude), not decided:** width by land cover — forest/jungle/mangrove/wetland 1; grassland/cropland/shrubland/rocky/snow/tundra 2; desert/bare and built-up 3 (Emerald's 3-wide flights are on Route 111, desert). Depth = cliff thickness (usually 1). Density target 0.5–1.0 flights per 100 walkable tiles on maps with relief (Emerald peaks at 0.63), about 4–8 per 36×36 map, as required flights plus scored extras.

## Emerald cliff study (2026-11-27, Claude; Routes 111, 112, 114, 115, 120 rendered, grids read)

- **Two kinds of relief.** Lowland routes (e.g., 120) have little: a few long ridges and rock-rimmed lake basins on otherwise one level. Mountain routes (112, 114 south, 115 east) are dense stacks of **narrow terraces (shelves 2–4 tiles deep), many levels**, drawn like contour lines.
- **Most mountain shelves are not on the route.** Few stairs; many shelves are reached by one flight (dead ends with items, trainers, Rock Smash rocks) or not at all (scenery). Route 112's slope is crossed by the Acro Bike (Jagged Pass) and the cable car, not stairs.
- **Face height depends on facing and stays constant along a cliff.** South faces are the tall ones: 3 tiles on Route 112's main face (rows 41–43, the full length), 2–4 rows in the brown Fallarbor style; ~1–2 tiles in the grey mountain style. North edges are a 1-tile rim; east/west sides are 1-tile strips. Corners are their own metatiles.
- **Cliffs are collision, not elevation:** cliff tiles are elevation 0 with collision; the ground on both sides is usually elevation 3. Raised shelves sometimes use 4–5, joined by stairs (e.g., Route 115 (27–28, 12): elevation 3 north, 5 south — **a flight descending a north slope**).
- **Stairs on north faces exist** (Route 115). Correction to the stair analysis: metatile **232** (1-wide, 2-deep rock steps) is also a stair: 4 more flights (Routes 111 ×2, 115, 119), so **47 flights** in total.

## Emerald stair analysis (2026-11-26, Claude; Routes 101–134)

Script: `/home/claude/work/stair_flights.py`. Stair metatiles: General **175** (left / single) and **207** (right); both are walkable, normal behaviour. No secondary tileset adds route stairs.

- **43 flights on 9 of 34 routes** (104, 111, 112, 114, 115, 116, 119, 120, 121). The other 25 routes have none.
- **Density:** 0.1–0.6 flights per 100 walkable tiles on routes that have them (Route 116 highest at 0.63; Routes 114, 115, 119, 121 about 0.5).
- **Orientation:** all north–south. None east–west (no side stairs in vanilla).
- **Width:** 2 tiles in 31 flights, 1 tile in 10, 3 tiles in 2.
- **Depth:** 1 tile in 36 flights, 2 in 6, 3 in 1 (Route 112). Flights are short because cliffs are thin.
- **Flanks:** all 43 have a wall on both sides of every row. A stair never stands alone or at a cliff corner.
- **Landings:** almost always 2+ clear tiles straight out at both ends (top: 42 of 43; bottom: 41 of 43). Never ends into a wall.
- **Stacking:** 5 pairs (10 flights) climb two cliffs in a row with a 1–2 tile landing between. Every pair is aligned in the same columns, never offset.
- **Spacing:** nearest other flight median 8 tiles (minimum 2, which is the stacked pairs). Distance to map edge median 11, minimum 3.
- **Elevation:** 26 flights have elevation 3 on both ends (flush; the cliff is collision only). 17 join different land elevations (3↔4, 3↔5, 4↔5, 5↔7) without a transition tile.

## Emerald route analysis (2026-11-26, Claude; expansion 1.17.2, 34 vanilla routes Route101–134)

Script: `/home/claude/work/emerald_analysis.py` (reads each route's block data: collision, engine elevation, metatile behaviours).

- **Engine elevation:** land is almost all elevation 3 and water elevation 1. Only 7 of 34 routes use more land elevations (109, 110, 114, 115, 116, 119, 120 — mountain ledges, bridges, upper areas). **Cliffs in Emerald are mostly collision, not elevation**: the player stays at elevation 3 on both sides. Engine rule (verified): a tile at elevation 0 ("transition") or 15 ("multi-level") can be entered from any elevation; otherwise elevations must match.
- **Level transitions** (elevation-0 tiles joining two land elevations): 61, almost all 1–2 tiles (1×2 or 2×1), largest 6 tiles (Route 120, 1×6).
- **Ledges:** 112 runs on the 34 routes. Directions: south 59%, west 24%, east 17%, **north never**. Length median 4 (middle half 2–6), max 17; single-tile ledges are common (17 runs). **Ends:** usually against a wall at one end (wall at one or both ends in 86 of 112 runs); runs often continue around a right-angle turn (a different-direction ledge at the end in 57); open at both ends only 5 times. **Elevation:** take-off and landing at the same engine elevation in 75% of runs — ledges are independent of elevation, as the owner suggested.
- **Ledge density** (ledge tiles per 100 walkable tiles): open/grassy and mountain routes 3–11 (Route 101: 5.1, 102: 3.1, 112: 7.3, 113: 7.8, 115: 4.3, 116: 4.2, 118: 10.9, 123: 5.0); desert 1.2 (111); jungle routes ~0.2–0.5 (119, 120); built-up-ish and sea routes 0.
- **Tall grass** (% of walkable): grassy routes 16–38% (101: 38, 102: 28, 116: 22, 119: 29, 120: 19); mountain/desert 0–11; sea 0.
- Stairs: see "Emerald stair analysis" above.

## Owner feedback on proto-5 (2026-11-26, 9:50 pm)

- **Flights with no ground at an end must be zero.** Stairs may be removed to get there; multiple sets of stairs aren't needed as long as everything that needs to be reachable still is.
- From one test run: sideways stairs at the top of vertical stairs; stairs with no cliff or stairs beside them; a cliff corner replaced by stairs (corner stairs aren't possible); still mixed ledges/cliffs; gaps in cliffs with no stairs. "Overall it's quite messed up."
- Owner's idea: **decouple ledges from elevation — perhaps only cliffs should come from real elevation.**

- **Decided (10:11 pm):** add a few extra stairs where they add to exploration. Ledges: undecided — owner asked for a data-driven method (e.g., from Emerald's own maps). **Don't rebuild yet.**
- **Proposed redesign (Claude, 10 pm), not yet approved:** cliffs only from elevation, as chains of straight segments with corner pieces; stairs as placed pieces in the middle of straight segments (N/S stairs, E/W side stairs), set into the cliff, with ground at both ends by construction; fewest flights that connect what must be reachable (a terrace graph), plus a few extras for exploration; routes planned through the flights and approaching them straight; ledges as a separate layer of straight shortcuts on flat ground; every map checked against hard rules and regenerated with a new attempt seed if it fails, never patched.

- **Outside review of the redesign** (shared by the owner 2026-11-26, 10:48 pm, not yet reviewed by the owner): an object-first relief planner. Claude's reading — worth adopting: reservation grid + structure registry with atomic placement; plateau sizes derived from stair/landing/path footprints (width and depth, not area); route as a constraint the planner may adjust slightly; optional-stair scoring by what they add; fallback ladder that never changes shared edge contracts; validator reports by structure ID; separate random streams per feature; build order starting from object definitions + a rasterizer for hand-made layouts. Caution: multi-level stair flights only after verifying the engine's stair/elevation behavior. Conflict to resolve: "no elevation transitions inside the seam band" would cut cliffs at every seam — read it as no *stairs* in the band, with each port's approach on one level.

## Owner feedback on proto-6 and decisions (2026-11-27, 4:31–4:45 pm)

- Feedback: too many stairs go to the same place and don't unlock new areas; no stairs descend a hill's north slope; the preview doesn't show which way a slope faces; a cliff can be 2 tiles high in one place and 3 next to it ("which shouldn't be possible"); study how Emerald maps use cliffs and elevation.
- New requirement: **Rock Climb** is a feature, so some areas must be reachable only by Rock Climb.
- **Decided (4:45 pm):** run the Emerald cliff study first; **Rock Climb is for both optional pockets and shortcuts along the route**; **1 flight per 100 walkable tiles becomes a ceiling, not a target.**
- **Decided (5:01 pm):** **mountain mode may have narrow shelves (2–4 tiles)** — the 12-tile plateau minimum is dropped there; **a large share of mountain shelves may be unreachable scenery**, like Emerald. Face heights by facing (south 2, mountains 3, north rim and E/W sides 1, constant along a cliff): owner agrees in principle, asked for a clearer explanation.
- **Owner correction (5:05 pm):** east and west cliffs should match the south face's height — they are not sheer like a 1-tile strip implies. "Hills are more pyramid shaped, with wide bases on the south end and taper up near the north." Exact shape (constant side width vs. tapering toward the north) to confirm.
- **Decided (5:07 pm):** both hill shapes are acceptable and **both should appear in regions**: (A) straight sides as thick as the south face; (B) pyramid sides that step inward toward the north (wide base south, narrow top north).
- Claude's evaluation: cliff thickness must be one value per cliff (not per 12×12 cell); extra flights must open something new; plateaus get a role (required / optional / Rock Climb only / sealed).

## Decided (2026-11-27, 8:14 pm) — composition redesign

- **Prior art** researched (see `claude/overworld-prior-art.md`).
- **Templates come from Emerald's own maps, and from the other Gen 3 games' maps if possible.**
- **The feel of the place matters more than the real geography**, which should still be recognizable where possible.
- Owner asked for two separate write-ups: `claude/overworld-composition-1-predicament.md` (predicament and requirements) and `claude/overworld-composition-2-solution.md` (proposed solution).

- **Outside "Synthesized Design Specification" (8:36 pm):** reviewed by Claude; owner: "merge these into the plan" — merged into write-up 2 (region-wide mass plan, base mass + overlays, square roles, path-purpose rule, multi-size templates placed anchors first, trees as objects and anchored details, fidelity per feature, candidate scoring, guess-rate cutoff from vanilla, first-proof milestone; seam band stays exactly 7 tiles).
- **Decided (8:37 pm): path width 2–4 tiles** (narrower, Emerald-like), replacing Option C's 3–6 path + verge.

- **Decided (8:43 pm): the merged composition plan (write-up 2) is approved.** Cell size and mission beats still open; build starts after those (step 1: template extractor).

- **Decided (8:48 pm): 4×4 planning cells** (plus multi-cell template chunks). **Mission beats added:** Secret Base spots, berry patches, weather zones, field-move gates, cave/dungeon entrances, visible + hidden items, OSM landmarks as viewpoints, trainer sightlines and double-battle pairs. **Not added:** fishing spots, rest houses/NPC homes, gatehouses.

## Composition step 1 — template extractor (commit b209b63, 2026-11-27)

- **Owner: start step 1 after the cell-size and beat questions** (answered 8:48 pm).
- `tools/build_template_atlas.py` cuts Emerald's 34 routes into templates: 4×4 cells on the 2×2 lattice and 8×8, 12×8, 8×12, 12×12 chunks on the 4×4 lattice. Classes as the tile model, plus: **path vs sand/bare ground** (a path is a narrow strip bordered by green; broad areas, areas by water and walkable rock tops are sand/bare ground), **shallow water**, and **cliff facing** from neighbours (south face, north rim, east side, west side, corner). Blocks with man-made or off-colour pieces are rejected (they become anchored details later). Report and contact sheets in `docs/template-report/`; the atlas JSON (~3 MB) is a build output, not committed or live.
- **Results:** 4×4: 6,459 distinct templates from 23,637 blocks (7,225 rejected); 12×12: 1,089. Every needed 4×4 cell type has examples, but **exact grids rarely repeat** (86% occur once), so matching must use edge sockets and cell types, not exact grids. Thin spots: straight paths (6 N–S, 10 E–W), and forest and water interiors are single patterns (fine: they are fills).
- **Next:** owner review of the report; then FRLG (own classifier).

- **FireRed/LeafGreen added (2026-11-27, owner: "Yes firered and leaf green next"; commit 6bf01d1).** 44 FRLG outdoor maps: Routes 1–25 (21 north/south), Viridian Forest, and Sevii outdoor maps (Kindle Road, Treasure Beach, Cape Brink, Bond Bridge, Berry Forest, Resort Gorgeous, Water Labyrinth, Five Isle Meadow, Memorial Pillar, Outcast Island, Green Path, Water Path, Ruin Valley, Pattern Bush, Sevault Canyon, Tanoby Ruins). Own loader: 640-metatile primary (`general_frlg`), 7 primary palettes, 32-bit attributes with behaviour in bits 0–8 and FRLG behaviour numbers (sand behaviour gives sand directly). Same natural-pieces filter.
- **Results:** 4×4 templates 9,723 (Emerald only 5,922, FRLG only 3,264, both 537); 12×12 chunks 1,827. FRLG roughly triples straight path pieces (N–S 18, E–W 27) and adds 527 south-ledge and many cliff templates; its hills are the pyramid shape the owner described. Not yet found in FRLG: stairs (Emerald's stair IDs don't apply to FRLG's tileset; to identify later).

## Composition step 2 — region-wide mass plan (commit after 6bf01d1, 2026-11-28)

- **Owner: "Start it"** (8:46 am).
- `planMasses(inp)` in `overworld/overworldGen.js`: the whole region at 4×4-tile cells (9×9 per square; a 28×15 region is 252×135 cells). Per cell: a raw mass from the land-cover shares (meadow = grass, crop, shrub, wetland, built-up; forest = forest, mangrove; sand = desert, or a beach where water share > 0.2; rock = rocky, snow, 0.6 × tundra; water where water share > 0.5) with a little seeded noise for ties; rivers drawn as cell lines between river sub-cells; then 3 passes of majority smoothing (3×3, then 5×5; water and rivers fixed); fragments below a minimum size (8 cells; sand 5) merge into the neighbour they touch most. Relief mode per cell (lowland / foothills ≥ 0.3 / mountain ≥ 0.6 ruggedness) and biome (dominant cover) smoothed the same way. Always computed for the whole region, so it never depends on the window; deterministic from the seed.
- **Forge:** overworld view **"mass plan (step 2)"**: the 3×3 window as cells (map edges in red, the exact 7-tile seam band shaded when "band" is ticked, relief hatching, hover shows each cell's mass, its raw data pick and relief mode) and the whole region below with the window outlined; "mark guessed tiles" switches both to the raw data picks for comparison.
- **Results (demo region in Chrome):** 252×135 cells in ~260 ms (cached after the first draw); 96% of land cells keep the mass the data picked; masses continue across 95% of map-edge cells; patches: forest 11, meadow 15, rock 1, sand 5, water 7. The source data is coarse (4 sub-cells per square), so it is already smooth at this scale and smoothing changes little; the composing happens in steps 3–4.
- Seen: coastlines stair-step at the 4-tile cell size (it's a planning grid; shapes come from templates later); some river lines have small gaps where sub-cell centres don't line up.

## Composition step 3 — missions, square roles, route skeleton (2026-11-28)

- **Owner: "Start step 3 please"** (9:09 am).
- `planRoutes(inp, plan)` in `overworld/overworldGen.js`, on the step-2 mass plan, whole region, deterministic:
  - **Ports** per linked edge on the cell grid: where a real road crosses the edge, else a seeded cell, kept 2 cells off the corners (to reconcile with the tile-level edge contracts when the plan drives generation).
  - **Missions** per region route (Forge routes now pass id, name, squares and weather): trainers ≈ 1.2 per square; items and hidden items ≈ 0.5 each; berry patches (meadow routes, 1 per 4 squares); 1 viewpoint; detours/loops (1 per 3 squares); a Rock Climb reward (if hilly); field-move gates (1 per 3); a tall-grass hunting ground (meadow routes); hidden pockets (1 per 2); Secret Base spots (forest/rock routes, 1 per 3); a cave entrance (mountain routes); one crossing per river square; weather zone = the route's weather when not sunny/cloudy/shade. Beats spread over the route's squares by fit (e.g. hunting ground → meadow, cave → mountain), at most 7 per square; any that don't fit are reported.
  - **Square roles:** sea route (≥ 60% water), wild (no road, ≥ 60% forest/sand/rock land), junction (3+ ports), river crossing, climb (> half foothills/mountain), transition (ports on different masses), else traverse.
  - **Main path:** A* on the 9×9 cells (cost by mass: meadow 1, sand 1.2, forest 2.5, rock 4, water 10, river 3 where the route crosses; +1.5 on mountains; smooth meander noise); 2 ports → one path, 3+ → through a junction (cheapest open cell near the centre), 1 port → a dead end that always carries a reward item; wild squares get a faint trail, no spine.
  - **Beats in cells** by fit (trainers on or beside the path; berry patches beside it in meadow; items, pockets and gates 2–4 cells off; caves and Rock Climb on rock/mountain; viewpoints high), never next to another beat, trainers ≥ 3 cells apart. Trails lead from the path to beats; hidden items and hidden pockets get no trail; a loop rejoins the path further along.
  - **Path-purpose check:** every end of the path and trail network must be a port, the junction or a beat; reported if not.
  - **Off-path share (estimate from cells):** path tiles = path cells × width (meadow 3, forest 2, sand 4, rock 2) × 4; walkable per cell meadow/sand 16, forest 4, rock 6; water left out.
- **Forge:** overworld view **"route plan (step 3)"**: the window's cells with main path, trails, ports, junction, beat letters (dark = hidden), each square's role, weather and estimated off-path share; report lists roles, missions per route, dropped beats and any purpose issues.
- **Results (demo regions in Chrome):** 59–65 route squares per region; every path has a purpose; 280–330 beats placed, 9–23 not fitting (mostly on short or mountain-heavy routes); estimated off-path share median 91–95% (an estimate until templates fix real path widths and walkable ground).

- **Owner follow-ups (1:49 pm):**
  - **Rock Climb rewards per route:** 1 if hilly (> 40 foothill/mountain cells on the route), 2 if more than half its squares are mountain land (> half the square's cells), 3 if that and the route is 6+ squares (`ROUTE_PLAN.climb`). Tested on the demo region (14 routes): eight got 1, four got 2, two got 3; all 22 were placed. Every route in the demo counts as hilly (lowest share 31% of cells), so "hilly" may need a share threshold on flatter regions.
  - **Beats that don't fit are moved, not dropped:** to the next square along the same route with room (alternating forward and back), else the nearest square with room. Crossings stay put (they belong to a river square). Demo: 6 moved, 1 crossing dropped (was 9 dropped). The report line says how many moved; the dropped list stays short (owner: no need to expand it).

- **Owner decisions (2:48–2:53 pm), built:**
  - **Hilly = 25%+ of a route's cells are foothills or mountain** (`ROUTE_PLAN.climb.hillyShare`). Owner: keep watching it; adjust if flat regions look wrong. Demo routes run 31–100%, so the demo is unchanged.
  - **Towns get beats, from their own small mission:** hidden items 1 per town square, 1 item ball, 1 berry patch if the town's squares have > 20 meadow/forest cells, 1 field-move gate if the town covers 2+ squares. No Secret Bases (owner), and no trainers, Rock Climb, caves or hunting grounds. Placed on the town's **outer edge cells** (ring 3 of the 9×9; not the side facing another square of the same town; clear of where routes come in), hidden items preferring corners. Forge passes `towns` (id, name, squares); the route-plan view labels town squares and shows their beats. Demo: 15 towns, 46 town beats, none dropped.
  - **Wild squares:** no change to their beats (owner).

## Composition step 4 — large template fitting (2026-11-28)

- **Owner: "Moving the 29 beats is fine, go ahead with step 4"** (3:01 pm).
- **Runtime atlas:** `tools/build_runtime_atlas.py` → `overworld/templateAtlas.js` (~470 KB): 6,057 templates (4×4 3,278 · 8×8 968 · 12×8 688 · 8×12 675 · 12×12 448) with provenance (map, x,y, game). Left out for now: relief pieces (cliffs, stairs, ledges → step 6) and path tiles (the route skeleton lays its own path).
- **`fitTemplates(inp, plan, rp, atlas, {window})`**, per square, deterministic:
  1. **Large chunks first** (12×12, 12×8, 8×12, 8×8) at cell positions in seeded order, where the template's 4×4 blocks match the planned masses (12×12 may miss 1 block; water never swaps with land); scored by edge agreement with what's placed, how often the template occurs in the games, and reuse in the square.
  2. **4×4 fillers** for the rest, by edge agreement. A cell no template fits is filled by hand and counted (none so far).
  3. **Trees snapped to whole 2×2 objects** on the square's lattice (templates come from maps whose tree lattice can sit one tile over); other ground classes put on the same lattice, and scraps under 4 blocks merged into their surroundings (neighbouring templates disagree on exact edges, which read as speckle). Rivers untouched. **Superseded 2026-12-05 by whole 1×2 columns (step 7).**
  4. **Route skeleton on top:** path 2–4 tiles wide by mass, trails 2 wide (cleared ground), beat spaces cleared; clearing a tree clears the whole tree. Path over a river is counted as a future bridge; **sea routes are surfed**, not paved.
  5. **Beats the trails don't reach** (hidden items, pockets) get a 2-wide gap cut through trees; water and rock are not cut.
  6. **Measured on tiles:** whole trees, reachable ground, sealed-off ground, off-path share (reachable ground off the path), beats reachable, template reuse.
- **Fix found on the way:** wild squares with 1 or 3+ exits were getting a path spine; now trails only (as decided).
- **Forge:** view **"templates (step 4)"**, one block per tile; *mark guessed tiles* outlines the large templates and pales skeleton tiles; hover shows each tile's source template.
- **Results (Chrome):** whole region (75 squares) fitted in ~0.35–0.4 s; ~70–80% of ground from large chunks; no hand-filled cells; all trees whole; 1 beat unreachable region-wide; sealed-off ground 1–2%; measured off-path median 88–89%; most uses of one template in a square 3.
- **Known weak spots:** meadows can look stripy (rows of tall grass vs grass from the source maps) — tall-grass fields are step 5's job; desert/rock squares look bland until relief (step 6); FRLG/Emerald tilesets and the seam band are applied at tile drawing (step 7).

- **Owner feedback on step 4 (3:21 pm):** "These look pretty good! It will be easier to tell with real tile sets." Hold step 5 until the open questions are settled.
  - **Path ends at a wild square look strange:** a path must end at a building, cave or other landmark, not just stop where a wild square starts. (Design pending.)
  - **Cycling road (future):** open ramps at both ends, **no gatehouses** — an exception to the no-gatehouse rule not needed.

- **Owner decisions (3:30 pm), built:**
  - **Path ends at wild squares → option B, trailhead landmarks by environment.** Where a non-wild square's port faces a wild square, the path ends 2–3 cells in from that edge at a **trailhead landmark** (beat `trailhead landmark`, letter M): **cave mouth** on rock or mountain, **ruins** on sand, a **great tree** in forest, a **big rock with a sign** on meadow; a trail carries on from it to the wild square. Wild squares themselves still get trails only. Demo region (seed 1): 7 trailheads (6 cave mouths, 1 ruins); every path end still has a purpose. Test added.
  - **Real-tile preview now, before step 5:** Forge view **"templates, real tiles (step 4)"** draws the fitted templates with the learned tile model (General + Petalburg). Sand borrows path tiles and shallow water borrows water tiles (marked as guessed); demo window ~31% guessed. Per-biome tilesets, seam band and calibration stay in step 7; cliffs and stairs in step 6.
  - **Reading the real tiles:** Emerald's plain grass is the pale teal-green; the dark leafy tiles are tall grass; the bright dense texture is the tree wall. The preview shows how much tall grass the meadow templates bring — step 5 should place tall grass as deliberate fields.

## Composition step 5 — tall grass, trees and anchored details (2026-12-01)

- **Owner: "Start step 5"** (Dec 1, 7:13 am).
- **How much tall grass comes from the plan:** `planMasses` now stores `plan.grass` per cell = clamp((NDVI − 0.2)/0.5) × the land cover's grassMax (the old per-class table; NDVI guessed from land cover when the region has none). A square's target is the sum over its meadow cells; a tall-grass hunting ground guarantees a 14-block field.
- **Fields, not clumps:** template tall grass is turned back into grass and only kept as a *hint*. Then 1–3 compact fields (about 14 blocks each, at least 6, 2 blocks apart) grow on the 2×2 lattice from seeds beside the path or on the hint, on meadow only; the path runs through them as in Emerald. Measured: 31% of meadow ground vs 31% asked; region of 71 squares → 169 fields.
- **Trees:** already whole 2×2 objects (step 4); a great-tree landmark adds one.
- **Anchored details, each family with a budget per square:** flowers (≤ 8, ≤ 3 per anchor) at path bends and in clearings (open blocks with trees on 3+ sides); signs (≤ 3) at the junction, by each trailhead and where the route enters a town; small rocks (≤ 3, 6 tiles apart) where open ground meets rock, never in a gap that would close a way through. No anchor, no detail.
- **Trailhead landmark objects:** a 2×2 object on the nearest block beside the path end (never on the path or trail): cave mouth, ruins, big rock (+ sign), or a great tree. Cave mouth and ruins use placeholder General tiles until relief (step 6) and authored art.
- **No sprinkle:** in the real-tile view, the tile model's random flowers and odd ground tiles in the middle of open grass become plain grass; flowers only appear where anchored. (The old proto generator's sprinkle pass stays until that pipeline is retired.)
- **Checks:** tall grass in fields, details within budget, at most a few fields per square, trees whole and beats reachable. Remaining unreachable beats (2 in a region) sit on rock masses waiting for relief.
- **Speed:** whole region (71 squares) ≈ 0.9 s in Chrome.

- **Owner feedback on step 5 (Dec 3, 1:44 pm):**
  - Field sizes and detail budgets "aren't bad", but the owner wants them **determined systematically** (proposal: measure them from the vanilla Emerald + FRLG maps), and is open to **more distinctive details**.
  - The forge seed giving different regions on reload: **not a worry** for now.
  - **Known tile problems, to deal with later** (step 7, tile rendering and calibration): plenty of misplaced tiles: pond water mixed with sea water, different kinds of trees mixed, nonsensical cliffs and water edges, and other edge oddities.

## Detail measurements from the vanilla maps (2026-12-03)

- **Owner (2:12 pm):** write the offline script and report; include **all** distinctive details (tiles and objects) so it never has to run again; relief (step 6) waits until after this. The owner may make the generator changes himself.
- **`tools/measure_details.py`** (+ `tools/detail_families.json`): 59 route maps (25 Emerald, 34 FRLG). Report in `docs/detail-report/` and the project doc `claude/overworld-detail-measurements.md`.
  - Detail tiles found automatically: special behaviours (grouped by behaviour), stand-alone man-made pieces, and small non-base-texture tiles inside open ground; then labelled into families **once by eye** (flowers, flower bed, sign, fence, small round tree, leafy plant, grass tuft, mossy rock, weeds, wooden post, log steps/planks, stone steps, wooden bridge, cave mouth, gate, metal grate, soft soil, building piece; edge pieces excluded).
  - Object events from map.json (trainers, item balls, hidden items, signs, Cut trees, Rock Smash rocks, Strength boulders, berry trees, NPCs, Secret Base spots, caves, doors).
  - Anchors measured as lift vs an ordinary grass/sand tile (within 2 tiles).
- **Main findings vs what step 5 does now:**
  - Tall grass: vanilla fields are **smaller and more numerous**: median 22 tiles (≈ 5.5 blocks; middle half 14–35 tiles), ≈ 7 per 1,000 meadow tiles; share of meadow 22% overall (temperate 15%, forest 55%). Step 5 uses ~14-block fields, 1–3 per square.
  - Flowers (Emerald) anchor to **tree edges and map edges**, not path bends; FRLG flower beds anchor to buildings.
  - Signs are on 81% of maps, 2–5 per square, anchored at doors and path bends.
  - Trainers are far denser than our missions: median ~16 per 1,300 open tiles on maps that have them (our 1.2 per route square) — worth revisiting the mission counts.
- Caveats: FRLG maps are small, so per-area rates there run high; multi-tile objects count each tile's patch.

- **Owner decisions (Dec 4, 12:20 pm):**
  - The owner will make the first generator changes himself from written instructions: tall-grass field count and size from the measured rates; detail budgets drawn per square (chance + range) instead of fixed caps; flowers anchored to tree edges and the square edge instead of path bends.
  - **First new detail family: berry soil** (Emerald soft soil, General metatile 268; patches of 1–3 tiles, median 2; anchored to rock and tree edges, not beside the path). Drawn on the berry-patch beats.
  - **Trainer density:** leave the route mission counts as they are until trainers are actually built. **Count decided 2027-01-02: about 3 per route square (story › Trainers outside gyms).**

## Composition step 6 — relief in the composed maps (2026-12-04)

- **Owner: "go ahead with step 6!"** (12:41 pm).
- **Shelf levels in the plan** (`planMasses` → `plan.level`, per 4×4 cell, region-wide so a cliff crossing a square edge is one cliff; `RELIEF6`):
  - elevation decides *where* shelves go, never traces contours: local relief = elevation − the mean of land within 6 cells, in terrace steps;
  - **lowland** level 0, with an isolated hill (+1) only above 1.5 steps; **foothills** a few broad hills (+1 above 0.5 steps); **mountains** a base of 1 plus up to 2 stacked shelves;
  - shelves smaller than 10 / 8 / 4 cells (lowland / foothills / mountain) merge away; neighbouring cells stay within one level; rivers take the lowest level beside them; **towns are on one level**;
  - **level landings at route ports:** the cells within 2 of the edge, a row either side of the port, share the lower level.
- **Route skeleton:** A* pays 4 for every level change, so paths cross shelves rarely and squarely.
- **Fitter:** cliff faces on the upper side of every drop — 2 tiles deep facing south/east/west (3 at levels ≥ 3), a 1-tile rim facing north — read in global tile coordinates so neighbouring squares agree; shelf borders jittered on the 2×2 lattice by **erosion only** (bays, never one-block bumps); trees cut by a cliff go whole.
  - **Path over a cliff → stairs**; a trail too; trails up to a **Rock Climb reward → Rock Climb wall**; beat access cuts may cross cliffs the same way.
  - **Inside the 7-tile seam band no stairs:** the cliff is left with a **gap** (Emerald cliffs are collision, not elevation).
  - **Ledges:** up to 2 per square, 3–6 tiles, on flat open ground within 3 tiles of the path, never within 2 tiles of a cliff, stairs or another ledge, open at both ends; undone if anything becomes unreachable.
- **Views:** plain view draws higher shelves lighter and shows stairs, Rock Climb and ledges; the real-tile view draws them with real tiles.
- **Results (demo region, 69 squares, Chrome):** 5,146 cliff tiles, 40 flights of stairs (0.06 per 100 walkable tiles, well under the ceiling of 1), 18 Rock Climb tiles, 61 ledges, **no stairs in the seam band** (235 cliff tiles left as gaps there), all trees whole, 3 beats unreachable, 3% of walkable ground sealed off (scenery shelves). Tests: path + stairs one network per square, levels agree across edges, ledges seal nothing.
- **Not done yet:** pyramid-shaped hills (wider south bases), the stair-site plateau graph and stair prefabs with flanks from the proto generator, Rock Climb shortcuts (only rewards so far), ledge directions other than south.

- **Owner (Dec 4, 3:30 pm): pyramid hills, east/west ledges, then stairs** — built:
  - **Pyramid hills:** `tileLevels()` builds the region's tile levels once per plan; half the shelves (per same-level cell region, `straightShare` 0.5) are trimmed into pyramids, wide at the south and narrowing to the north by 1 tile each side per 2 rows (`pyramidSlope`); specks and lone scraps under 12 tiles join their surroundings.
  - **Ledges in three directions:** a ledge jumps *toward* the path — path to the south → a south ledge (row); to the east/west → an east/west ledge (column); no north ledges (Emerald has none). Same rules: 3–6 tiles, open at both ends, ≤ 2 per square, never sealing anything. Demo: 21 south, 15 east, 11 west.
  - **Stairs:** every flight a clean rectangle straight across its face, with open landings (trees cleared whole); flights off the path that open nothing go back to cliff (demo: 23–36 removed); extra 2-wide flights, south faces first, up onto unreached shelves of 60+ open tiles within the 1-per-100 ceiling, never in the seam band. Demo: ~0.06 flights per 100 walkable tiles.
  - **Towns flat as a whole town** (all its squares one level); where a route meets a town, only the route's side is levelled to the town.
  - Remaining: 8–11 unreachable beats per region, almost all on rock masses or across rivers (Rock Smash / Surf later); rock-mass templates still render as a maze of rock — a step-7 tile problem.

## Composition step 7 — tile rendering and guess rate, first pass (2026-12-04)

- **Owner: "Go ahead with step 7 now please"** (3:48 pm).
- **A tileset per square:** `tools/build_tile_model.py` now learns one model per Emerald tileset — Petalburg, Rustboro, Fortree, Mauville, Lavaridge, Fallarbor, Mossdeep — each from General tiles on every route plus its own tiles on its own routes (only the secondary tiles a model uses ship in its atlas; `tileModel.js` ≈ 1.7 MB). Each square picks by its main land cover: grass/crop/urban → Petalburg, forest → Rustboro, wetland/mangrove → Fortree, desert → Mauville, dry/tundra → Fallarbor, rocky/snow → Lavaridge, sea routes → Mossdeep.
- **Sea vs pond water:** the models split water into sea (ocean, deep, currents) and pond (pond, river, waterfall); `plan.waterKind` marks rivers and enclosed lakes as pond, water at the region's edge or over 600 cells as sea.
- **Seam band:** the 7-tile band is drawn with General tiles only (an allow-filter in `placeRealTiles`; tested).
- **No mixed kinds:** when the model only has a coarse context, it prefers metatiles the square already uses for that class (85%), so one map doesn't mix tree, water or rock styles.
- **Rock mazes gone:** template rock becomes bare rocky ground; the plan's shelves make the cliffs.
- **Guess-rate yardstick:** each model replays its own vanilla routes; share placed from a coarse context: Petalburg 1.3–3.8%, Rustboro 2.8–4.3%, Fortree 4.5–5.6%, Mauville 6.8–8.9%, Lavaridge 9.9%, Fallarbor 6.1–10.7%, Mossdeep 3.3–5.4% (in-sample, so a floor). **Provisional pass rule:** a square passes when its guessed share is at or below its tileset's highest vanilla route. Demo windows: 1–4%, within range. Report: `docs/tile-report/guess_rate.md`.
- **Not yet:** template metatiles as strong examples (the runtime atlas keeps classes only); FRLG tilesets; sand and shallow water still borrow path and pond tiles; cliff and shore edge oddities beyond what the model's contexts fix; snow has no Emerald tileset (Lavaridge stands in).

- **Owner (Dec 4, 8:46 pm): "on the map I still only ever see ones from the general tile set."** Three causes, fixed:
  1. Each tileset model learned General tiles from *every* route, so General choices swamped its own. Now each set learns only from its own routes, with the Petalburg model as fallback (models ≈ 0.9 MB; vanilla guess rates replayed with the same fallback).
  2. The no-sprinkle pass replaced odd tiles in open grass with General grass, erasing e.g. desert ground. It now uses the square's own most-used grass tile.
  3. The General-only seam band (7 tiles each side ≈ 63% of a square) applied on every edge. It now applies only on edges whose neighbouring square uses a **different** tileset (the game draws a neighbour's edge with the current map's tiles, so matching tilesets are safe).
  - Context: Emerald's own routes are mostly General tiles — secondary share per route: Petalburg 0–1%, Rustboro 0–11%, Fortree 10–15%, Mauville 2–25%, Lavaridge 55%, Fallarbor 37–100%, Mossdeep 3–64%. Ours after the fix (demo): Petalburg 0%, Rustboro 0.4%, Lavaridge 17%, Mauville 15%, Fallarbor 0.6%.

- **Owner (Dec 4, 9:04 pm): "Looks better. Let's move onto the next piece of step 7."** Built: **sand and shallow water as their own tile classes** — the tile models now learn sand (behaviours sand, deep sand, footprints) and shallow water separately instead of lumping them with path and pond; every tileset without them falls back to Petalburg's. Demo: desert squares now draw 92% Mauville tiles (Route 111 sand). Seen: desert squares are wide flat sand (relief and details are sparse there), and a square edge between grass and desert can be a straight line.

- **Owner (Dec 4, 9:07 pm): "Do 1 next please"** — template tiles as examples. Built:
  - `tools/build_runtime_atlas.py` now stores each Emerald template's **original metatiles** (read from its source map) and secondary tileset (`templateAtlas.js` ≈ 0.97 MB).
  - A tile keeps its template's own metatile when **it and all 8 neighbours still have the template's classes from the same placement** (the shape survived snapping, fields, relief and the path), and the metatile is General or from the square's own tileset; water is left to the model (sea vs pond).
  - The fitter now prefers templates whose trees already sit on our 2×2 lattice (+1.5) and that carry their own tiles (+0.5), so more shapes survive.
  - **Result (demo region):** median 4.5% of tiles drawn straight from templates — forest (Rustboro) 16%, desert (Mauville) 25%, grassland (Petalburg) 3%; guessed share unchanged (2–5%), trees all whole. Low on grassland because our own steps rebuild most of it (tall-grass fields, path, shelves); most remaining edge oddities sit on edges our steps draw (cliffs, path, field edges), which the model renders.

- **Decided (Dec 4, 9:34 pm): a learned "Gen 3 likeness" judge goes into step 8, if it proves reasonably better than the original plan** (hand-weighted scoring calibrated on Emerald). Planned use: as a judge, not a generator — a small model trained offline to tell vanilla Emerald/FRLG patches from ours, used to score candidate layouts and to flag patches that look wrong. Hard rules (paths, seams, stairs, reachability) stay as checks. Adoption test (Claude's proposal): it must rank held-out vanilla patches above ours more reliably than the hand-weighted score, and its picks must look better in the gallery.

- **Owner (Dec 4, 9:35 pm): "Edge cleanup next please!"** Built:
  - **Yardstick:** every 2×2 arrangement of tile classes on Emerald's 34 routes (1,080 kinds, water kinds merged) is stored with the tile models; a 2×2 spot in our maps that Emerald never shows is an **odd edge**. Before: 1.16% of 2×2 spots on a demo region; the top offenders were trees on bare ground, ledges against the path or tall grass, stairs without cliff flanks or ending into rock, tall grass at the water's edge, shallow water against grass.
  - **Targeted fixes:** template rock outside sand masses becomes **bare rocky ground** (drawn as Emerald's dirt, not sand); tall grass never touches water; ledges never touch the path, tall grass or stairs; stairs run right through their cliff, take the path's whole width, and get cliff flanks (side stairs flanked above and below); shallow water gets a sand fringe.
  - **Generic repair:** any never-seen 2×2 spot left gets one unprotected ground tile (grass, tall grass, sand, bare ground) changed to the class that makes the most spots around it ordinary; undone if anything becomes unreachable.
  - **Result (same demo region):** odd 2×2 spots 0.55% after the targeted fixes → **0.40%** with the repair (124 tiles changed); trees whole, same beats reachable. Test region: 0.27%. Most of what is left is stairs geometry (stairs beside grass or path at a cliff's end) — the stair prefabs from the proto would fix those.

- **Owner idea (Dec 4, 10:38 pm), "Go ahead with all of that" (10:40 pm): adjacency rules — only legal tiles, with counts.** Built:
  - **Rules:** from all **93 outdoor Emerald maps** (routes, towns, outdoor areas), which metatile Emerald puts east of and below each metatile, **with counts**. General–General pairs come from every map; pairs with a tileset's own tiles only from that tileset's maps. Every outdoor metatile's class is stored too (for look-ahead). Stored with the tile models (`tileModel.js` ≈ 1.1 MB).
  - **Measured first:** today's placement put **10.2%** of neighbour pairs (demo region; 6.7% on the test region) in arrangements Emerald never shows — worst were sand on sand, tall grass over grass, tall grass on tall grass, tree on tree (wrong tile variants next to each other).
  - **Placement:** a metatile may go only where it is legal next to the placed tiles west and north, **and** something of the right class can still legally follow it to the east (also fitting under the tile to the north-east) and south; a run of one class must be able to end in what comes after it (e.g. a tall-grass variant that Emerald only ever continues with itself can't start a field with grass below). Candidates are weighted by the counts. If nothing fits: try other choices for the tile to the west (one-step backtracking), then relax the look-ahead, and only then fall back to the old pick, which is logged.
  - **Result:** demo region **10.2% → 3.0%** illegal pairs (259 backtracks; ~2 s for the whole region, ~0.3 s per window); test region 6.7% → 1.3%. Guessed share unchanged. Test caps illegal pairs at 3%; the Forge reports the share per window.
  - **What's left:** mostly shapes our maps make that Emerald never had (deep-sand stripes, cliff pieces, pond edges); and long horizontal side stairs where a path crosses an east/west cliff face (Emerald has no side stairs) look odd.

- **Owner (Dec 4, 11:07 pm): side-stair crossings first; and "no illegal tiles, period … is the only acceptable final output."**
  - **Side crossings built:** where a path or trail crosses an east/west cliff face, the flight becomes a **gap** in the cliff (Emerald has no side stairs; cliffs are collision). Each spot is recorded (`sideStairSpots`) so side-stair art (approved new art, 2026-11-24) can replace the gap later. The route A* pays twice as much for crossing an east/west face, so paths prefer north/south crossings.
  - **Zero illegal pairs — what was tried (test region, illegal neighbour pairs):** old placement 6.68% → greedy legal placement (default) 1.46% → a full **constraint solver** per map (arc consistency, propagation, back-up, min-conflicts repair) 1.48% with each tile kept to its own class → **0.53%** if tiles may borrow a metatile from another class that walks the same way. Borrowing changed ~10–13% of tiles to odd-looking variants (grey/blue bands, pale blocks in Fallarbor/Mauville squares), so the solver is **opt-in** for now; greedy legal stays the default.
  - **Finding:** what's left is not a search problem — the *layouts* (classes per tile) contain shapes Emerald never tiles (pond and river edges, tall-grass runs, cliff pieces, deep-sand stripes). No metatile choice can make them legal.
  - **Proposed path to zero (Claude), awaiting the owner:** (1) a tileability check right after composition: run the solver to find the impossible spots and **reshape the layout there** (replace the local patch with a small real Emerald patch whose edges match), so collision and looks change together; repeat until none; (2) then the strict solver, own class only → zero inside squares; (3) solve each seam band jointly with its neighbour → zero across edges; (4) make zero a hard check that blocks export.

- **Owner (Dec 4, 11:17 pm): "Go ahead" (path to zero).** Built as experiments (opt-in), findings:
  - **Untileable spots found:** the solver's arc-consistency pass now has a find-only mode. On the test region, **105 tiles** in 8 squares can't take any legal metatile. They are mostly **pond and river edges** (straight grass–water edges, 1–2-tile channels, trees right against water) and a few ledge/path corners.
  - **Reshaping the layout there:** first by 3×3 shapes (a 13,405-shape vocabulary from Emerald's outdoor maps) — little effect (the shapes are ones Emerald shows; the trouble is at tile level); then by **local solves** (try each class on unprotected tiles next to each spot, keep what a 9×9 solve says works) → 105 → **39** untileable tiles, but ~1 s per square, so it's opt-in.
  - **Even on a tileable layout the solver's search still dead-ends** (it leaves wildcards): own-class solver after reshaping 1.18% illegal pairs (greedy default 1.33–1.55%).
  - A commit briefly broke the build (a comment swallowed a line); fixed minutes later (`defd247`).
  - **Claude's read:** two concrete causes remain — (1) water shapes Emerald never draws (narrow channels, straight shores against trees), best fixed where rivers and ponds are *made* (minimum width, a grass/sand shore ring), not by reshaping afterwards; (2) the search needs a stronger strategy (fewest-options-first order with restarts, as Wave Function Collapse does) instead of reading order.

- **Owner (Dec 5, 7:34–8:12 am): shape rules, measured from Emerald's 50 outdoor maps (runs of each tile kind across and down):** pond/river water is almost never 1–2 tiles wide east–west (1%/0% of runs); stairs are never 4+ wide (mostly 1–2, depth mostly 1); ledges are always 1 tile thick. **Correction:** Emerald's standard route trees are **1 tile wide × 2 tall** (canopy over trunk), stacking down in forests — not 2×2; the round trees the owner circled are a separate 2×2 kind that shouldn't be mixed in. Owner: "fold in the tree corrections with all the others." Built:
  - **Trees:** whole 1×2 columns on even rows (replacing the 2×2 lattice everywhere: snapping, clearing, cliffs, the whole-tree check); Emerald's round 2×2 tree metatiles (General 468–471, 476–477, 484–487, 492–493, 498–501, identified by eye) are never drawn.
  - **Water:** at least 3 tiles across in both directions (widened into the land beside it); no tree touching water, also diagonally (cleared, leaving a shore); a 2-tile sand shore by shallow water; pond tiles touching the path become a grass shore (rivers the path crosses stay).
  - **Stairs:** at most 3 wide (extra columns go back to cliff).
  - **Result (test region):** untileable tiles 105 → 79 (water-edge spots mostly gone; what's left: 1-tile sand strips by shallow water, west-facing ledges beside grass, path corners); illegal pairs with the default placement 1.35%. Forests now draw as uniform column trees.

## Shape rules round 2 (2026-12-05)
- **Finding:** in Emerald's outdoor maps, sand never sits beside grass (0 east–west contacts in 93 maps); grass sits above or below sand only a few dozen times. Beaches are walled from grass by a rock edge, with water on the other side (W → Q → D → C → G).
- **Rule added:** grass, tall grass and whole trees beside or above sand become rock. Grass below sand stays. The whole change is undone if anything becomes unreachable.
- **Result (test region):** untileable spots 79 → 59; greedy illegal pairs 1.35% → 1.19%.
- **Tried and dropped (made things worse):** ledge end caps (a rock at one end), a 2-wide sand widening, moving the sand ring after the edge repair, filling sand corners.
- **Remaining:** pond corners, path/water by the seam band, a few sand/rock corners, protected tiles (path, ledges).

## Replan (2026-12-05)

- **Owner (9:01 am), on screenshots full of problems:** "are we sure the illegal tiles are really that low?" No. The 1.19% came from the small synthetic test region. The check passes any pair Emerald used even once, and most visible problems are layout, not tile choice.
- **Owner (10:19 am):** "we are starting to fall into the trap of small patches." Asked for two write-ups: `claude/overworld-replan-1-problem.md` and `claude/overworld-replan-2-solution.md`.
- **Owner (11:08 am):** shared an outside AI's "Definitive Architecture and Implementation Specification." Claude's review: adopt it, with five amendments:
  1. a guaranteed plain-interior fallback before rejecting a square;
  2. the owner approves unseen arrangements by eye;
  3. the Emerald facts inside legacy cleanup passes move into the plan validator and feature definitions;
  4. FRLG and Emerald squares can't share a seam band (open: no direct connections, or a buffer) **(decided 2026-12-18: OW-09)**;
  5. "four directions" adds nothing.
- **Decided (11:20 am): "Yes, merge and start step 1."** The merged spec is now write-up 2, the approved architecture.

### Replan step 1 — freeze and measure (built 2026-12-05, commit 543f5ce)

- **Freeze:** the legacy generator stays at commit `9353055` (local tag `ow-legacy-freeze`; pushing tags is blocked here). No new cleanup passes.
- **Read-only audits** (`overworld/validate.js`):
  - **Real metatiles:** every pair, every 2×2 window and every 3×3 window, with windows across seams read the way the game draws them. A neighbour's secondary tile seen through another tileset is flagged as wrong art.
  - **Layout:** cliff stubs, stairs to nowhere, scraps, water specks, towns without a town layout, sea in desert squares.
  - **Patterns:** `tools/build_pattern_model.py` → `overworld/patternModel.js`, every 2×2/3×3 metatile window on Emerald's 93 outdoor maps, per tileset (~0.6 MB).
- **Forge:** a **mark problems** toggle in the real-tile view. Red = a pair Emerald never draws (strict); pink = only a 2×2/3×3 window (guide); yellow = layout. The report shows all numbers by tileset.
- **Gallery** (`tools/gallery.py`):
  - 12 fixed scenarios from 5 saved demo regions (`docs/gallery/fixtures/`; the demo's region maker now takes a seed);
  - images, `report.md` and `report.json`, plus a side-by-side compare page;
  - two runs gave identical numbers and images;
  - real regions exported from the Forge can be dropped in as fixtures.
- **Tests:** the audit is clean on a piece of Route 101, catches a wrong metatile and checks seams; the layout audit finds a cliff stub and stairs to nowhere.
- **Baseline (legacy generator, 12 scenarios):**
  - tiles in a problem spot: 19–50%;
  - strict pairs: 1.3–6.4%;
  - 2×2: 5–18%;
  - 3×3: 21–53%;
  - layout issues in every scenario: cliff stubs and grass scraps everywhere, stairs to nowhere in most, every town without a layout, sea inside two desert-side squares.
- **Finding that sets the legality rule:** a real Emerald route, judged against the other Emerald maps, has a median ~4% of pairs, ~12% of 2×2 and ~38% of 3×3 windows (by position) that no other map shares. So **pairs are the only window rule that can be strict;** 2×2 and 3×3 are guidance. Our pair rate is in the same range as real routes, which is why the pair number never matched what the owner sees: the visible problems are layout and composition.

### Replan step 2 — validate regional intent (built 2026-12-05, commit f0d40d9)

- **Owner: "Go ahead"** (12:06 pm).
- **Plan check** (`auditPlan` in `overworld/validate.js`). Read-only; runs on the region plan and route plan before any tiles. **Hard rules:**
  - **town-footprint:** each town square's central 5×5 cells are buildable (meadow or sand, no water or river). 5×5 cells = 20×20 tiles, the size of Emerald's smallest towns: Littleroot, Oldale, Dewford, Lavaridge, Fallarbor, Verdanturf.
  - **town-level:** a town is on one level.
  - **river-ends:** every river piece reaches water or the region's edge. The report says how far short it stops.
  - **route-connected:** in each square the path and trails join every port and the junction; across every link both sides have the port at the same place and on the same level.
  - **clearing:** beats and junctions not on water or a river (crossings excepted).
  - **purpose:** the planner's own "path end with no purpose" issues.

  **Warnings:**
  - **sea-in-desert:** a coastal desert; check the look;
  - **surf-crossing:** a route enters a land square over water;
  - **dropped:** beats the planner couldn't place.
- **In the Forge:** a summary in the route-plan and real-tile views; with **mark problems** on, plan issues are outlined in the route-plan view. The gallery reports the plan check per fixture (`--plans-only` runs just that).
- **Plan fixes the check found (at the source, in the planners):**
  - **Landmarks were treated as towns.** Peaks, lakes and ruins became town maps, cleared and flattened. Now only towns and cities become town maps.
  - A town square's central 5×5 cells are open ground (forest and rock there become meadow).
  - Viewpoints, and the reward item at a dead end, always stand on land.
  - Rivers stay whole: diagonal steps between river sub-cells are joined, and rivers at the region's edge run out to it.
- **Result (5 demo fixtures):** hard plan problems **10–18 per region → 1–2.** What's left is towns with water or a river in their core. Tests: the test region's plan passes; forest in a town core, a stray river piece and a broken path are each caught.
- **Tile-level numbers barely moved**, as expected: those problems are the solver's job (steps 4–6).
- **Open (owner):**
  1. Water or a river inside a town's core: allow it (coastal and river towns, like Petalburg's pond or Slateport's shore) or require the town to be moved?
  2. Landmark squares that no route passes through now get no map. Should a landmark square be a route or wild square built around the landmark (a peak as a climb, a lake as a lake)?
  3. Coastal deserts: kept as a warning, not a hard error.
- **Owner (12:35 pm):**
  1. **Allow water and rivers in town cores.**
  2. Landmarks: asked for more explanation (still open).
  3. **Coastal deserts are fine** ("happen plenty in reality"). The warning is removed. Finding: Emerald's desert sand (Mauville tileset) never touches water anywhere, so the solver must draw a desert's shore with General beach sand. Commit `ba9d096`: all 5 demo fixtures now pass the plan check.
- **Decided (1:09 pm, "All sounds good") — landmarks in the overworld:**
  - **Lakes, rivers and coasts → feature:** the landmark shapes its square (a lake becomes a lake).
  - **Peaks and ruins → feature plus entrance:** the mountain looks like a mountain and has a cave, path or gate into the landmark's own map (built later with caves and dungeons), like Meteor Falls or Mt. Chimney.
  - **Off-route landmarks** get a short dead-end route from the nearest route so they can be visited.
  - Not built yet.

## Owner feedback on the real-tile preview (2026-11-27, 5:50 pm)

- "There is so much randomness here, it looks wild. There are so many things wrong I can't pick just a few."
- Claude's evaluation: the generator builds maps tile by tile from noisy data plus rules, which guarantees the maps are playable but not that they are composed. Proposed: a composition-first redesign on a 2-tile grid, with a few deliberate features per map. Awaiting the owner's answer.

## Real-tile preview (commit ad083bd, pushed 2026-11-27)

- **Decided (5:37 pm):** bundle the tile graphics into the Forge; start with the most general look (General + Petalburg); fix the border-over-cliff bug as part of this build.
- **How it works:** `tools/build_tile_model.py` reads pokeemerald-expansion and gives every tile on the 34 vanilla routes a class from its behaviour, collision and colour (grass, path/sand, tall grass, tree, cliff/rock, water, stairs, ledge S/E/W). It then counts which real metatile Emerald uses for each class, given which of the 8 neighbours share the class and the metatiles already placed to the west and north. Fallbacks: drop the north, then the west, then both, then the shape. Off-colour pieces (roofs, signs, pavement, water-edge rock) are kept out of each class's pool. Output: `overworld/tileModel.js` (atlas of General + Petalburg metatiles as a data URL + the counts, ~355 KB), loaded by the Forge and inlined in the demo.
- **Round-trip check:** rebuilding Route 104 and 116 from their classes alone reproduces trees, path edges and ponds closely (buildings and docks don't, as expected).
- **Forge:** the overworld preview's view now defaults to **real tiles** (terrain and walkability views kept); "mark guessed tiles" tints tiles whose context Emerald never shows; the key reports the guessed share (median ~6% per window). The art is Nintendo/Game Freak's, from the decomp.
- **Fix:** the wavy tree border on unlinked edges and the corner tips no longer overwrite cliffs, so cliffs run to the map edge.
- **Seen in renders, not yet fixed:** scattered single tree tiles (Emerald trees are 2×2 objects); wide sandy paths; wide east/west cliff sides read as flat rock tops; the preview tiles each square separately, so edge pieces can differ across a seam.

## Owner feedback on proto-7 (2026-11-27, 5:34 pm)

- "Overall things seem to look much better."
- Cliffs that should run to the map edge are cut off by the tree border of an unlinked edge.
- A cliff appears to just end (east/west side band ending in a block of corner pieces).
- The preview is still hard to read: **render with something closer to the real tiles.**

## Prototype 7 (`ow-proto-7`, commit f62de2e, pushed 2026-11-27) — choices made in code, for review

- **Owner: "Build it"** (5:07 pm), after deciding both hill shapes. Claude's unanswered proposal for which hills get which shape (ridges straight, compact hills pyramid, steepness from slope) was **not** used: shapes are mixed by a smooth seeded mask (50/50, 24-tile scale) — simpler; to revisit.
- **Bug fixed (introduced in proto-6):** the sampler's hill line broke an if/else, so sea and mountain cells took their land-cover class. Proto-6's calibration was distorted by it (sea-floor depths made all land look high, flattening levels).
- **Levels:** per-tile height = log-compressed elevation (compress 1.5, step = ¼→⅓ of the 75th-percentile range: divisor 3) + mountain boost (2.5 levels × ruggedness) + on rugged ground a finer shelf octave (2 levels, 14-tile scale). Straight-sided hills take levels per 4×4 block; pyramid hills per tile. Closing + opening: radius 4 tiles in lowland, 2 in mountains (shelves ≥ 5 tiles).
- **Face heights:** south faces and east/west sides 2 tiles, or 3 for the region's mountain levels (levels ≥ the median level of rugged land, region-wide), north rims 1. A tile is cliff when lower land lies within that box; height depends only on the high side's level, so it is constant along a cliff.
- **Stairs:** required crossings as before; **extras only if they open a new plateau** (one end reachable, the other not, ≥ 8 tiles); no loops; 1 per 100 walkable tiles is a ceiling (8, or 12 rugged).
- **Rock Climb walls** (new tile; expansion's Rock Climb rides straight across climbable tiles, diagonally on E/W): same prefab geometry on south/north faces, ≤ 2 wide; up to 2 per square opening reward shelves (≥ 8 tiles) that nothing else reaches, plus a 50% chance of 1 shortcut between reachable shelves 2+ flights apart. Never required for the route.
- **Approaches:** overlapping approach rectangles near a corner are levelled together (a second port could re-level the first's approach).
- **Retries (7):** full ×2, fewer extras, essential only, simplified interior relief (radius 2, 4, 7 — levels more than 3 tiles inside the seam band only), then **flat interior with a lead-in at each port** (the approved flat step, now possible: the band and a 3-tile ring keep their levels).
- **Preview:** cliffs shaded by facing (south faces lit at the top, shadowed at the foot; east/west sides darken toward the drop; north rims thin with a dark north line); higher terraces lighter; Rock Climb walls drawn in their own colour.
- **Results (Chrome, 83 demo windows / 328 maps):** 0 hard failures; 12 maps needed a retry; levels per map median 3 lowland, 4 mountain; flights per map median 2; 34 Rock Climb walls; off-path share 66%; up to ~460 ms per window.
- **Known weak spots:** mountains still read as walls and contour lines more than Emerald's tidy stacked shelves; east/west sides 3 tiles wide make vertical bands; pyramid sides follow noisy contours, not clean 45° or 1-in-2 steps.

## Prototype 6 (`ow-proto-6`, commit fbe8221, pushed 2026-11-27) — the relief rebuild; choices made in code, for review

- **Levels:** per B×B block from real elevation (log-compressed as before) **plus a mountain boost of up to 2.5 levels** on rugged ground (added after compression, smooth noise at a 10-tile scale). Then a grey-scale closing and opening (3×3 blocks) removes valleys and plateaus narrower than 3 blocks (12 tiles at B = 4) before any cliff is drawn.
- **Rugged** = max(rocky + snow + tundra cover + hill terrain share, slope ÷ 0.30 grade over ~4 tiles), threshold 0.4. The Forge has no volcanic class. Slopes use land-only elevation (sea-floor depths ignored).
- **Cliffs:** a land tile is cliff when lower land is within its thickness (1, or 2–3 on rugged ground per 12×12-tile cell), so cliffs are continuous by construction; tiles with lower land in two directions (or only diagonally) are corner pieces.
- **Approaches:** ports slide to an approach with no cliff; if none exists, the approach rectangle (both sides, path + verge + 3, 11 tiles deep) takes its most common level region-wide.
- **Stairs:** prefabs only — straight, on a straight face, flanked by straight cliff for every row, full cliff depth (max 6), 2 landing tiles at both ends, interior only, at least 4 tiles from any other flight (falls back to the 1-tile knight's-move minimum only for a required crossing). Width by land cover, narrower if the full width doesn't fit. Plateau graph: BFS joins the ports' and junction's plateaus with the fewest flights; extras scored (new plateau 2–3, link 1, loop 0.8, −2 if a plateau has < 12 tiles, −0.4 per flight within 5 tiles) up to 1 per 100 walkable tiles, cap 8 / 12. Junctions on a cliff or water move to the nearest ground.
- **Ledges:** S/W/E 59/24/17%, 3+ tiles (most 3–6, up to 12), one end against trees/rock (85%), 40% of south runs turn a corner into a W/E run; never on the route or within a tile of a cliff, stairs or landing; kept only if the top is reachable, required places stay reachable both ways and nothing traps. Density by land cover per 100 walkable tiles: grassland/cropland/rocky 5, shrubland 4, snow/tundra 3, desert 1.2, wetland 1, forest 0.4, mangrove 0.3, built-up 0.
- **Checks (read-only, by ID):** stray stairs, stair type vs face, in seam band, blocked landing, open flank, flights touching, gaps between levels (any two walkable neighbours on different levels not joined along a flight), ledges beside cliffs/stairs or across levels, route reachable both ways, traps. **Retries:** 6 attempts (full ×2, fewer extras/ledges ×2, essential crossings only ×2); a square failing all 6 is a hard failure. The flat-interior step is not built (it can't keep cliffs continuous through the seam band).
- **Results:** synthetic tests all pass. Chrome, 51 demo windows / 192 maps: **0 hard failures, 0 retries**; levels per map median 2.3 (rugged maps mostly 2–3); **flights per map with relief median 3 (0.27 per 100 walkable tiles)** — the 4-tile spacing and the few straight sites on 1–2 cliff lines keep it under the 1-per-100 target; ledges 1.7 per 100 (Emerald grassland ~5); off-path share median 68%; up to ~330 ms per window.

## Prototype 5 (`ow-proto-5`, pushed 2026-11-26) — choices made in code, for review

- **Spacing:** a terrace step narrower than ceil(5/B) blocks between a lower and a higher neighbour drops to the lower level (two cliffs merge into one taller face).
- **Run types:** a whole straight run is ledge (not north-facing, 1-level drop, 3+ tiles, chance by land cover as before) or cliff. Ledge runs of 6+ tiles get a 1–2-tile walk-around gap (60%). Corner tiles between ledge runs become **ledge corners** (can't be jumped); a corner between a ledge run and a cliff run becomes a **boulder**; any ledge end that would still touch a cliff on its line becomes a boulder.
- **Stairs:** only on cliff runs; each column of a flight walks down and up through every cliff tile facing the same way (tall faces, stacked terraces, up to 6 each way) and needs ground at both ends (trees there are cleared); up to 4 positions tried. Route crossings use the same rule. A last check after all content clears covered landings or turns dead flights back to cliff.
- **Trap fix** now opens a walk-around gap in the ledge instead of stairs.
- **Unreachable ground:** after reachability, any connected ledge line with a top the player can't reach (around or inside unenterable ground) becomes cliff; stairs with no reachable end too.
- **Results (Chrome, 148 demo windows, both block sizes):** every check passes, 0 repairs; ledges beside cliffs: 0 (was 394 tiles); stair flights without ground at an end: 1 (was 98 of 775); unenterable areas remain (allowed) but carry no ledges.

## Prototype 4 (`ow-proto-4`, commit 396529a, pushed 2026-11-26) — choices made in code, for review

- **Rectilinear terraces:** one level per B×B block (B = 4 or 3, preview toggle; aligned to global tiles), log-compressed elevation + small noise, one smoothing pass (a block that differs from 3+ of its 4 neighbours joins them). Cliffs on every level boundary; drops of 2+ levels make a 2-tile-thick face.
- **Straight runs:** edge tiles with exactly one lower neighbour, same facing, same drop, side by side. Run ends and tiles with two lower neighbours are **corners**.
- **Ledges:** facing S/E/W, 1-level drops, runs of 5+ tiles; a seeded segment of 3+ tiles that never touches the run's ends. Chance by high-side land cover: grassland/cropland 0.55, desert 0.45, shrubland 0.4, snow/tundra 0.35, wetland 0.3, forest 0.25, built-up/mangrove 0.2, rocky 0.15.
- **Stairs:** per run, chance by land cover (built-up 0.5, rocky 0.35, forest/mangrove 0.3, others 0.2), 1–2 wide (2 on runs of 8+), through both rows of a tall face, away from run ends and ledges; rejected if diagonal to another run's stairs. Routes cut **one straight flight only where their centre line crosses a cliff** (stamps never turn cliffs into stairs, so stairs never run along a cliff); paths avoid corners (+25 cost); ports slide off corners and off cliffs running along the approach (a rare leftover is levelled so the seam stays open).
- **Knight's-move rule:** after carving, an off-route stair tile touching another flight diagonally goes back to cliff (on-route pairs are joined into one flight). Result across 154 demo windows: 5 diagonal clashes left in ~600 maps (from 504 before the fixes).
- **Stair looks:** one style per connected flight (stone / dirt / sand / snow by land cover majority); any flight touching the seam band is stone.
- **Borders (B):** per square — water if > 50% water, rock if > 40% of land is rocky/desert/snow/tundra, else trees; used for the wavy 2–5-tile border on unconnected edges; **river tiles under that border become rocks**.
- **Corners (D):** every corner tip (radius ~3–4.5 tiles) is filled with one filler chosen from the four squares around the corner.
- **Scenery maps (C):** where a river (1+ tile) or cliff (2+ tiles) crosses an unconnected edge into an empty square, that square is generated as a look-only map with every tile blocked and connected one way (from the active map); not counted in the two-way connection check. Demo windows average ~2.8 scenery maps each.
- **Results:** all 154 demo windows pass every check (0 repairs, 0 fallbacks, 0 traps); up to ~350 ms per window; off-path share median ~71%.

## Prototype 3 (`ow-proto-3`, commit 50ff344, pushed 2026-11-26) — choices made in code, for review

- **NDVI source:** MODIS Vegetation Indices 16-day 250 m (`modis-13Q1-061`, asset `250m_16_days_NDVI`, int16, scale 0.0001) via the Planetary Computer STAC search + data API; one mid-summer composite (Jul 1–Aug 15, 2024 north; Jan 1–Feb 15, 2024 south), one item per MODIS tile; stored per sub-cell (0 = none, else 1 + NDVI×254) and saved with the region. Untested against the live service from Claude's workspace (blocked there); falls back to a per-class estimate.
- **Tall grass:** share = clamp((NDVI − 0.2)/0.5, 0, 1) × class maximum (grassland 0.5, wetland 0.6, shrubland 0.35, cropland 0.3, tundra 0.25, built-up 0.1, desert 0.05, snow 0; also forest 0.15, mangrove 0.1, rocky 0.1 — Claude's values for classes not in the proposal); placed in clumps on open ground and verges, never on the route; wetland gets long grass (no running).
- **Wild squares:** no real road in the square, not a town, ≥ 60% natural cover (forest, wetland, desert, snow, mangrove, tundra, rocky). The route is a 2-wide unmarked natural trail (verge 1), 2–3 waypoints, stronger meander; an edge between two wild squares gets a 2-wide trail contract.
- **Organic edges:** unlinked edges get a wavy 2–5-tile border; round path stamps; ragged verges (±~1 tile); seam approaches keep a straight, exact path with ragged verges; one smoothing pass on the verge's outer edge.
- **Off-path content:** hidden single-tile gaps (50%) and 2-wide side trails to unreached ground (until 80% or 8 spurs); one loop (50%, 70% in wild squares); 1–3 dead-end pockets (+1 in wild squares) carved inside thick walls; ponds in wetland/open land; jungle thickets (2×2 trees, single gaps, period 3) where forest/mangrove ≥ 85% in a humid Köppen class (Af, Am, As, Aw, Cfa, Cfb, Cwa), capped at 20% of the interior.
- **Walkability view:** walk / wall / surf / ledge, with ledge arrows.
- **Results (Chrome, demo regions):** all 83 windows pass every check (0 repairs, 0 fallbacks, 0 traps); up to ~200 ms per window; levels per map median 3.3; tall grass median 15% of reachable ground (land cover estimate — the demo has no NDVI); **off-path share median 70–72%, 7% of windows at ≥ 80%.**
- **Why still under 80%:** the route itself is about 28% of walkable ground (median 232 route tiles of 821 walkable). Tests: capping paths at 4 wide → median 74%; at 3 wide → 77% (44% of windows ≥ 80%); more spurs/pockets or lighter forest changed nothing (there's little unreached ground left to join). The remaining levers are route length (fewer waypoints) and path width — both are owner decisions.

## Square size vs off-path share (measured 2026-11-26, proto-2, 62 windows from 5 random demo regions)

| Square size | Median off-path share | Windows at ≥ 80% | Slowest 3×3 window |
|---|---|---|---|
| 32×32 | 65% | 2% | 146 ms |
| 40×40 | 71% | 8% | 185 ms |
| 48×48 | 76% | 18% | 315 ms |
| 64×64 | 80% | 52% | 625 ms |

Size alone would need about 64×64 (4× the area of 32×32, about 2–3× Emerald's spacing). Off-path content is the cheaper lever.

Preview legibility (2026-11-26, commit 6df4b29): tile glyphs (ledge lip + arrow, striped stairs, cliff top edge, bridge planks) and hover/tap tile descriptions.

## Forge facts relevant to map generation (from the repo, commit 467bf0c)

- Region grid: 28×15 squares; each square has 4×4 terrain sub-cells (112×60 sub-grid).
- Per sub-cell: terrain class (sea, land, hill, mountain, peak), elevation (Terrarium), land cover class (majority ESA WorldCover, adjusted by Köppen), climate, river flag. Shoreline at 224×120 px.
- Roads: fetched from OSM with full geometry (`out geom`; motorway/trunk/primary only, fewer classes for big regions), then reduced to square-to-square steps. The geometry itself isn't kept (to change: keep it).
- Routes: A* paths over squares (4-neighbour steps).
- Export today: region map picture + MAPSEC names/positions only. Fly destinations and maps still point at Hoenn maps.
- Emerald MAPSEC slots reused: 16 towns, 34 routes, 16 landmarks.

## Engine facts (verified in pokeemerald-expansion 1.17.2, commit 79dd436)

- MAPSEC IDs are one byte (`mapsec_u8_t` = u8); 209 sections are defined in `src/data/region_map/region_map_sections.json`, including ~100 Kanto/Sevii sections that Emerald's region map doesn't use. A Pokémon's met location is also one byte.
- Map size limit: (width + 15) × (height + 14) ≤ 10,240 metatiles (`MAX_MAP_DATA_SIZE`, `MAP_OFFSET` 7).
- Map group and map number are each one byte (`LoadMapFromCameraTransition(u8 mapGroup, u8 mapNum)`): at most 255 groups × 255 maps.
- Block data: 16 bits per metatile — metatile ID bits 0–9, collision bits 10–11, elevation bits 12–15.
- Each layout has one primary and one secondary tileset (e.g., Route 113 = General + Fallarbor; Route 130 = General + Cave).
- Emerald-family budgets: 1,024 metatiles, 1,024 tiles, 13 palettes in total; the primary takes 512 / 512 / 6, leaving a secondary 512 metatiles, 512 tiles and 7 palettes (`include/fieldmap.h`). Vanilla town secondaries are nearly full in tiles (Mauville 512, Mossdeep 512, Rustboro 512); a nature-only one is small (Petalburg 160 tiles, 144 metatiles).
- Layouts are either Emerald family (primary 512 metatiles, 6 palettes) or FRLG family (`isFrlg`; primary 640 metatiles, 7 palettes). FRLG metatile attributes are 32-bit with their own behavior numbers.
- Connected maps are copied into the current map's buffer by metatile ID (`FillConnection`) and drawn with the current map's tilesets.
- 935 maps in 75 groups (includes the FRLG maps now in expansion).
- Vanilla routes, metatiles per region-map square along the route's length: ~20–33 (Route 101: 20; Route 110: 33.3; Route 111: 23.3). Across the route: 20–40.
- `MB_NO_RUNNING` exists; `IsRunningDisallowed` returns TRUE for it, `MB_LONG_GRASS`, hot springs and Pacifidlog logs. Bikes treat these tiles as impassable (`GetBikeCollisionAt`) and can't be mounted on them (`IsBikingDisallowedByPlayer`).
- `OW_HIDE_REPEAT_MAP_POPUP` (config/overworld.h, default FALSE): when TRUE, the pop-up is skipped if the new map has the same MAPSEC as the last.
- Side stairs: behaviors `MB_SIDEWAYS_STAIRS_*` and movement code exist (`GetSidewaysStairsCollision`), but no vanilla tileset uses them.
- Rock Climb: `OW_ROCK_CLIMB_FIELD_MOVE` (default FALSE) and `MB_ROCK_CLIMB` exist; no vanilla tileset uses the behavior.
- Slow walking: `PlayerWalkSlow` exists (marked UNUSED; also used for DexNav creeping while surfing); `SLOW_MOVEMENT_ON_STAIRS` (default FALSE) slows stairs like FRLG.
- Behavior inventory: ash grass (Fallarbor, Lavaridge: 1 metatile each); ice (Cave: 1; Seafoam has ice, thin ice, cracked ice); deep sand (Mauville: 24); puddles (General: 9, Fortree: 13); no mud or marsh behavior.
- Town tileset looks (rendered 2026-11-25): Rustboro = grey-beige stone buildings, tan pavement; Sootopolis = white/cream stone buildings and white rocks around water; Pacifidlog = log rafts on water.

## References

- **"Cartographer" region generator** (PokéCommunity thread 429142, reviewed 2026-11-25): generates a fictional island region for RPG Maker XP / Pokémon Essentials (not GBA). Alpha v1.3 (2023-09-20). No source code shared. Its known issues are test cases for our generator: areas unreachable without manually added stairs; cliffs two tiles high blocking a map's connecting side; tile errors on pond/puddle outlines; unconnected map edges missing a buffer.
- **Outside "Overworld Map Generation Plan"** (shared by the owner 2026-11-25, not yet reviewed by the owner): source of the adopted items above. Not adopted: its 8-tile seam band (the engine's `MAP_OFFSET` is 7), its 28×28 test size, and its one-archetype-per-square classification with user override.

## Open items ruled (2026-12-18)

Owner's picks on decision cards, 2026-12-18. No reasons were given, so there are no "Why" lines.

- **Decided: FRLG and Emerald seams (OW-09).** Port the FRLG looks used often into Emerald-family secondaries, so those squares share the General primary and keep open seams. Anything left as a true FRLG square joins Emerald squares only through a gatehouse, tunnel or cave warp. Closes the open line in overworld-architecture › Gameplay and seams.
- **Decided: biome → tileset table approved (OW-10)**, except two rows. Step 7 (2026-12-04) draws forest with Rustboro (table: Petalburg) and mangrove with Fortree (table: Mossdeep). For those two, O4 measures which secondary the vanilla routes with that cover use, and the owner picks from the numbers.
- **Decided: biome-combo secondaries and the incompatible-look fallback rule approved (OW-11).** The 15% minimum share is a placeholder to calibrate (EN-14). Combo secondaries are built only when a region needs one.
- **Decided: new art sources (OW-12).**
  - **Snow and snowy ground:** "Vanilla With Snow" by Ryu, Archie and Pawkkie (Team Aqua's Asset Repo, The Great Tileset Exchange); credit required.
  - **Side stairs:** ghoulslash's `sideways_stairs` branch for pokeemerald, art credited to Spherical Ice / Pokémon Gaia. No terms are written, so ask the author. Not yet checked: whether expansion 1.17.2 already has it.
  - **Mud / swamp and Rock Climb walls:** no GBA resource found; drawn for the project.
  - Rule: community art is used with credit, each piece logged in NOTICE with author, link and terms; where an author's terms aren't written down, ask the author.

## O4 metatile knowledge base (measured 2026-12-20, engine 79dd436)

Built in `tools/overworld/` (PR 11, Account A); output `overworld/metatileKb.json`. Measurements, not rulings.

- **Source:** 227 maps drawn with the General primary (`layouts.json`), plus 67 vanilla connections read the way the game draws them (a neighbour's secondary ids show the current map's art, so across different secondaries only General pairs count).
- **Adjacency:** east and south pairs with counts, keyed by tileset context (`general` when both ids are General, else the secondary). West and north are the reverse (OA-05 step 4). Seam pairs are kept apart from in-map pairs.
- **Cells:** each metatile's vanilla collision and elevation, counted, since they live in the map and not the metatile.
- **Rigid pieces:** a metatile whose every neighbour on one side (seen at least 4 times) is one fixed partner, and that partner's facing side the same, is linked; linked groups with consistent offsets are pieces. 27 General pieces (houses, Center, Mart, Secret Base tree, berry soil); forest trees are not rigid pieces.
- **Edge sets and schemes (method in `tools/overworld/edgeSets.py`):** fills are plain (one id, all 8 neighbours equal, 20+ times) or periodic (a 2×2 tiling; Emerald's forest is `468-469-476-477`). Each tile between two fills gets the fill at each corner; a set is named from its core tiles.
  - **16-tile:** 12 sets, among them sand path on grass (`1|289`), light grass on grass (`1|473`), shallow water on sand (`292|414`), Mauville deep sand (`289|593`). No vanilla set needs all 8 neighbours, so **no 47-tile set was found**.
  - **Rule-based:** shores on deep water (`292|368`, `368|414`, Mossdeep, Pacifidlog currents) and cave walls, because elevation or collision steps across them; forest on grass, because the forest edge has no corner tiles (tree pieces sit on the grass).
  - Review sheet: `tools/overworld/edgeSetSheet.py`.
- **Side stairs (OW-12 check):** expansion 1.17.2 already has the movement code and 6 `MB_SIDEWAYS_STAIRS_*` behaviours (see Engine facts); no metatile in any vanilla tileset uses them. Only art is needed, not ghoulslash's branch.
- **Forest and mangrove rows (OW-10 numbers, `overworld/forestSecondaries.json`):** route trees are General art almost everywhere (own tree art: Petalburg 0%, Rustboro 0.5%, Fortree 4.5%, Mossdeep 100% but only 0.3% of route trees). Tree share of tiles: Petalburg 38.8%, Rustboro 29.9%, Fortree 31.4%. Trees beside water ("wet trees", the nearest thing to mangrove the classifier sees) are mostly Mauville (Route 110, 55%). No vanilla route shows a mangrove.
- **Decided 2026-12-20: forest = Petalburg, mangrove = Mossdeep (OW-10 rows)**, the table as written. Owner's pick on a decision card; no reason given.

## O5 Feature Atlas: grassland (built 2026-12-21, engine 79dd436)

Built in `tools/overworld/` (PR 12, Account A); output `overworld/featureAtlas.json`. Method in the docstrings of `mineFeatureCandidates.py` and `buildFeatureAtlas.py`.

- **Grassland routes (owner, 2026-12-21): 101, 102, 116, 117, 121, 123.** Chosen from land cover shares per route (`measureRouteCover.py` → `overworld/routeCover.json`). 113 dropped: its grass is volcanic ash (`MB_ASHGRASS`, classed man-made). 120 left out: Fortree's rainforest set. 116 kept for its cliffs and stairs.
- **Building footprints wait for O8a towns (owner, 2026-12-21).** Rigid pieces made mostly of man-made cells are left out of the candidates.
- **Mining (stage 1, `overworld/featureCandidates.json`):** hard stamps anchored on cliff corners, boulders, stair flights, ledge run ends and small man-made groups, cut with a one-tile margin; structure cells keep exact metatile, collision and elevation, the margin records the surrounding class. O4 rigid pieces found in these routes join them. Soft templates: 8×8 and 12×12 class grids on a 4-tile lattice, fills and towny chunks left out, clustered by density leaders (cells differing ≤ 30%, at least 2 members from 2 maps, near repeats within 35% dropped). 2,200 distinct 2×2 micro-patterns, all kept as weights. 33 hard stamps and 18 templates went on the review sheet.
- **Picks (owner, 2026-12-21): "Adjusted 30" plus H31, so 31 features:** 22 hard stamps (H1 to H13 without H14, H15, H20, H21, H25, H26, H28, H30, H31, H32) and 9 soft templates (T2, T4, T7 to T13). The owner circled 32; Claude proposed adding the plain cliff ends (H4, H5) and side ledge ends (H9, H12) and cutting near repeats (H14, H16, H23, T1, T3, T15); the owner took that set and added H31, the only flight up a two-row cliff. One over the plan's 15 to 30.
- **Hard stamp validation, all 22 pass:** every source matches the stamp exactly; every cell's collision and elevation occurs on that metatile in vanilla; every pair inside the footprint and every neighbour seen around it is attested in the O4 adjacency (each source checked in its own secondary); every open side of every edge cell has at least one attested neighbour (`borderDomains`, the solver's starting domains); stairs open onto walkable ground above and below; each ledge stamp has a usable jump. Vanilla lets a ledge cell sit against a tree, so the jump check asks for one usable cell, not all.
- **Tileset needs:** H6, H7 and H31 use Lilycove art; every other feature is General only and works with any secondary.

## O6 Solver: one square and a neighbour (built 2026-12-21, engine 79dd436)

Built in `overworld/solver/` and `tools/overworld/` (PR 13, Account A); method in `solver.js`, `gates.js` and `buildSolverRules.py` docstrings.

- **Language: JavaScript (owner, 2026-12-21)**, so the Forge can run the same solver for O8c and v1b. Extraction stays in Python.
- **Rule set (`rules-petalburg.json`):** 231 states from the six O5 grassland routes drawn with General or Petalburg ids, 6,052 KB-attested pairs. 74 are **free** (short grass, tall grass, trees, path at each class's most common collision and elevation); ledges, rock, stairs, man-made, water and sand enter only inside atlas hard stamps.
- **Fixture:** legacy `planMasses` + `planRoutes` on a 3×3 all-grassland region (seed 777, 36×36 squares): A = junction (W, E, N), B = its east neighbour (W, S).
- **Topology first:** path (3 wide) and trail (2 wide) corridors chiseled along the plan's coarse sketch; corridor cells keep only walkable field-level states, which is the connectivity constraint. The border ring outside ports keeps only non-walkable states (seam contract).
- **Stamps:** 3 to 5 placeable stamps per square at seeded spots off the corridors, kept only if the domains stay arc consistent. Cliff corners, stairs and ledges are left out of flat squares (they belong to relief, O8a; lone ledges looked wrong on the first sheet).
- **Open-field pairs must occur in the grassland routes (owner spotted it, 2026-12-21):** the owner saw a brown "hill top" line above a secret base tree. It was General 2, the south bank of a pond: vanilla grassland routes put it only under pond water (161, 184, 186, 204), but the KB also attests it under grass elsewhere, so pair legality alone let it into an open field. Between two free states the solver now uses only pairs the six routes show (757 of 3,260 east, 691 of 2,792 south); pairs touching a stamp keep KB legality. The technical gate still checks the full KB.
- **Road piece (owner, 2026-12-21: "add the dedicated road piece"):** the dirt path edge set (General fills 1 and 289, 16-tile scheme in O4) has the 4 straight edges and 4 outer corners only, so every vanilla dirt patch is a rectangle (**wrong, corrected 2026-12-22:** › O7, Paths turn and join). The road is straight rectangles along the plan's path, colinear links merged, a vertical run stopped one grass tile short of a horizontal one at bends and junctions, each cell locked to its tile by its four corners. Port stubs run off the map edge, so the road continues across the seam. A closed side keeps one grass tile from the border trees, and openings are the road plus one grass tile each side. Path art (both path edge sets, 289 and Route 101's 473) appears nowhere else.
- **Weights (soft):** state counts, pair counts, 2×2 micro-pattern counts, overlapping jittered template votes (stride 5, ×1.8 per vote, so the 8-tile lattice doesn't show); the path corridor is solved first.
- **Seam:** six columns each side solved as one block first, then locked; both interiors solve against it; openings must agree or the pair is rejected before any tile is picked.
- **Results (after the road piece):** fixture passes technical (5,076 pairs, zero illegal) and gameplay gates; 50 of 50 seeds pass (45 on the first rung), median 0.2 s per pair in Node; 94% of 2×2 windows also occur in the grassland routes.
- **Look tuning (owner: "We can tune a bit", 2026-12-21), light pass:** ledges out of flat squares, softer template votes, path art kept to the corridor. Then the road piece (below). Still showing: tree styles (column and round) can mix between squares, metatile 69 (a white fence the route classifier calls T) can line an edge. Visual scoring is O9.

## X4 Connected maps (built 2026-12-21, engine 79dd436)

Built in `overworld/solver/`, `tools/export/solvedRegion.py` and `tests/emu/regionWalk*` (Account A); method in their docstrings.

- **Regions, not pairs:** `solveRegion` takes any rectangle of squares with east (E) and south (S) seams; `solvePair` is now its smallest case. Fixtures `grass2x2` and `grass3x3` come from the legacy planner with every square on the one route (3×3: a comb), every side-by-side pair seam-joined, closed where no route crosses.
- **Seam lines (Claude, from testing):** solving each seam, or each four-way corner, as its own block failed: Emerald's trees are two tiles tall, so a tree column's pattern runs the whole length of a seam, and a block that can't see the far end locks a cell that end can't follow. Every seam on one boundary is now one block the whole length of the region (east–west lines first, then north–south lines, whose crossings are already locked), with 8 cells of context each side that are solved but not locked (`SEAM_MARGIN`; 4 failed on the 3×3, 6 passed slower, 8 fastest).
- **Topology fixes found by the 3×3:** an opening is walkable across its whole width (a grass cell of an opening could be a tree); a road run is closed one tile short of a seam unless the neighbour runs it off the same edge cells (a run open on one side left dirt edge tiles facing grass); a road rectangle clipped thinner than 3 tiles stays grass (edge tiles back to back, no fill, never drawn in vanilla).
- **Gates on the region grid:** squares placed by region position; S seams checked like E seams; the gameplay gate now checks every port, seam ports included, so a closed region (no free edge) can't pass with nothing checked.
- **O6 pair changed:** the margin and the fixes above give the O6 fixture different (still passing) maps than the owner's review sheet; nothing in O6's rules changed.
- **Results:** 2×2: 20 of 20 seeds pass, median 1.3 s; 3×3: 19 of 20 (one reject, a dead end in an interior on every rung; rejected, not repaired), median 4.5 s in Node.
- **Export:** one new map per square, `<Name>_<x>_<y>` in its own map group, General + Petalburg, Route 101's tree border, a connection across every seam (offset 0), no events; new maps get an empty `scripts.inc` and their line in `data/event_scripts.s`. **Placeholders (Claude) until X5:** MAPSEC_ROUTE_101 with the name pop-up off, Route 101's music, sunny, map type ROUTE; no wild encounters on the new maps.
- **Banner fix (2026-12-22):** the ROUTE 101 banner opened at every seam. A map's `show_map_name` only counts on warps; crossing a connection always opens the banner. `buildRom.py` now sets `OW_HIDE_REPEAT_MAP_POPUP` TRUE for packages with new maps, the owner's idea and the switch proposed for it above (› Owner ideas, › Proposed), and the walk fails if a crossing opens it.
- **In game (CI):** the quick start drops the player on the 3×3's centre square (the package's `quickStart`); a tour planned on the package's own collision visits all nine squares (388 steps, 16 seam crossings) and every step must land on its planned map and tile; each crossing saves a screenshot.

## O7 In-game test (built 2026-12-22, engine 79dd436)

Built in `tools/overworld/regionCheck.py`, `porymapFlags.py`, `tests/emu/regionViewTest.py` and `overworld/solver/` (PR [O7]); method in their docstrings.

- **Checkers read the package, from inside each map:** the engine draws the current map, a strip of each connected map, and the 2×2 border block everywhere else, so the square diagonally across a four-square corner shows as border until the player crosses. The gates lay squares side by side and can't see that.
- **Found on the X4 3×3:** finishable (16 of 16 openings, 9 of 9 squares, no one-way traps); no tree cut inside a square or across a seam; **23 places on screen where a tree is cut against the border block**, 11 along the outer edge and 12 at corners.
- **Vanilla does it too:** the same check on 57 Emerald outdoor maps, counting every walkable tile as reachable, finds 33 cuts against the border (Routes 117, 118 and 121 among them). Ours is held to zero.
- **Fix, solver side (Claude; approved by the owner at the check-in, 2026-12-22):** a region fixture names its border block (`border`). Outer edge cells keep only states that legally meet it, and each square holds the border's own trees in a 6×6 patch at every four-square corner, so all four squares show the same trees. Nothing is repaired afterwards. Border: `198 199 / 199 198`, the column trees of Routes 119, 120 and 123, in place of Route 101's round trees. The O6 pair has no border and is unchanged.
- **Paths turn and join (owner, 2026-12-22: "They never turn, they are just straight horizontal or straight vertical. The intersection looks odd."):** O6 read the missing inner-corner tile as "every dirt patch is a rectangle", which is wrong. Vanilla (Route 117) puts plain dirt in the crook of a turn and cuts turns into steps; every pair this needs occurs in the six grassland routes. The road is now one joined set of cells, with each tile read off its four neighbours, turns stepped one or two tiles deep, and paths along a square's outer cells kept 2 tiles in so they reach the seam. The O6 pair's maps change with it. The tile beside a road wins over the corner patch.
- **Results:** 23 cuts to 0; 20 of 20 seeds solve on the 3×3 (was 19) and 20 of 20 on the 2×2; all 20 3×3 regions pass every checker. Forest is thicker around corners, and the player reaches 6,792 cells, was 7,265.
- **In game:** the 394-step tour passes; 31 pictures at the spots that show the most past each corner match the checkers' model, 4,742 of 4,742 tiles.
- **Flags left for a person:** signs with nothing to read (11; X5 or story gives them text), walkable pockets the player sees and never reaches (3), two stretches where the whole screen is bare grass. Scoring looks is O9.

## O8a Everything Arlington's squares need (started 2026-12-22, engine 79dd436)

Built in `overworld/solver/` (`water.js`, `plan.js`, `solver.js`) and `tools/overworld/buildSolverRules.py`; method in their docstrings. Order: forest, rivers and bridges first, then towns, borders and scenery, landmarks.

### Forest, rivers and bridges (built 2026-12-22)

- **Water:** rivers and lakes are General pond water (`161`), laid on the region grid before the solver runs, each bank tile read off its neighbours the way Petalburg City and Routes 102, 104 and 120 draw them. Banks vary by one tile where that stays legal; never on a square's edge or beside a crossing.
- **Bridges:** Route 104's wooden bridge (Rustboro secondary), two tiles wide, on both axes. A square with a bridge uses Rustboro; the others stay Petalburg (OW-10). A neighbour that would draw planks over the seam uses Rustboro too, and the gate rejects a secondary tile in a strip another tileset draws.
- **Crossings (Claude):** the kept planner draws paths over river cells without saying how they cross. `plan.js` re-routes each square so water is only crossed straight, bank to bank, at most 8 tiles; ports in or behind water slide along the edge to dry ground (proto-1's rule). A plan that can't be joined this way is refused.
- **Forest:** where the plan's mass is forest, trees are weighted up and templates and stamps stay out. Weights are starting values (Claude).
- **Approved by the owner on review sheets, 2026-12-22 (OA-03): `overworld/approvedPairs.json`,** neighbour pairs vanilla never shows. (1) The bridge on plain water; Route 104's rippled water exists only in Rustboro, so a neighbouring square would show garbage. (2) East-west planks landing on a bank, with end tiles of our own (next point). (3) A tree crown or column tree on a west bank; vanilla has them on east banks. The technical gate counts every use.
- **East-west bridge ends (owner, 2026-12-22):** the first version joined vanilla planks straight to the bank. The owner saw that the shadow stopped short and the bank edge was missing. Vanilla has no tile for it: Route 104's east-west planks only ever join its north-south part, and the one low bridge with real east-west ends, on Route 119, lands on cliffs. The owner chose six added metatiles (862 to 867, `engine/bridgeEnds`) over rivers that step sideways. They are assembled from Emerald's own 8×8 tiles and palettes, appended after Rustboro's 350, so no vanilla id moves. `metatileKb.json` stays vanilla; `gates.js` `withAdded` and `addedMetatiles.py` join them at load.
- **Results:** fixture `woods3x3` (forest, meadow, a river from pond to lake, three bridges) passes both gates (every pair vanilla or approved), about 2 s; 18 of 18 seeds solve; `regionCheck.py` finds no fails (27 pockets of ground seen and never reached, flagged for a person).
- **In game:** the tour of `woods3x3` passes, 355 of 355 steps, 14 seam crossings, all three bridges walked; 26 pictures match the checkers' model, 3,976 of 3,976 tiles. Surfing the river isn't tested.
- **Reachable ground (owner, 2026-12-22, on the first woods region):** "maybe we should have a rule where a certain percentage of a square must be navigable", and of closed-off grass, "I'd rather have more of that be reachable." The top right square let the player onto 10% of its land.
  - **Measured on Emerald, on foot:** its grassland and forest routes (101 to 121 and 123, without the sea routes) reach 20 to 64% of their land; 36% in Petalburg Woods. Every tile of tall grass on them is reachable, and 89 to 100% of all walkable ground.
  - **Rule:** `open.js` plans each square's walkable ground before the solver picks a tile. Clearings grow out from the paths to 42% of a forest square's land and 60% of a meadow's, with clumps of trees left standing; what doesn't touch them must block. The gate rejects a square under 36% or with tall grass out of reach. Shares are Claude's starting values.
  - **Result:** every square reaches at least 46% over 18 seeds, all tall grass included. What stays cut off is grass along a river's far bank with no bridge or opening to it.
- **Not yet:** sea coast, bridges longer than 8 tiles, relief.

### Real streams in the Forge (built 2026-12-24)

- **Owner:** "I DO think it would be worth adding narrower streams though I think." Arlington's saved region held only the Potomac and its lakes, mostly wider than the 8 tiles a bridge spans, so it had no bridge.
- **Source:** OpenStreetMap rivers and named streams, asked for on frames under 60 km wide (`src/forge/waterways.js`). They replace the bundled Natural Earth rivers. Left out: canals, ditches, unnamed streams, and beds that are dry part of the year. A named waterway must run 3 squares inside the frame (the rule the bundled rivers already had). Which ones count is Claude's choice.
- **Buried stretches stay (Claude):** a stream in a culvert is drawn as open water, so it isn't cut into pieces. Arlington's Long Branch has 3.6 squares of culvert.
- **Width:** one plan cell, 4 tiles, from the planner as it was.
- **Arlington, same towns and routes:** streams reach 30 of its squares. In 9 of them the water divides the square's openings: 6 get a bridge (4 east-west, 2 north-south) and 3 find no straight crossing. Before: no bridges.
- **Route names** pick the streams up through the rules already there, such as "Four Mile Run Crossing".

### Towns (built 2026-12-22)

- **Model (Claude): Petalburg City.** `town.js` lays streets and buildings before the solver runs. Dirt streets three tiles wide with square corners; the main street joins the square's openings, and every other street runs from a building's door to a street already there, straight or with one corner. So a street ends at a door or leaves the square (the plan row's rule).
- **Buildings:** Emerald's own, cut whole from vanilla maps: Petalburg's gym, house and Pokémon Center, Slateport's Mart. All are General tiles, so they fit any Emerald-family secondary. Bigger towns' tilesets (Rustboro, Lilycove, Mauville, Slateport) come later.
- **Rules:** a ring of open ground around each building, no tall grass in town. The gym, Pokémon Center and Mart must fit, and at least one house; else the square is refused.
- **Dirt up to the doors (owner, 2026-12-22):** "as often as emerald does." Petalburg City, the model, has dirt at 5 of its 6 doors, so one house in six keeps a tile of grass. Emerald's other dirt-street towns do it less (Oldale 2 of 4, Lavaridge 2 of 5). Which stretch of street may touch which building is read off vanilla's own pairs, so this adds none of ours.
- **Approved by the owner from a picture, 2026-12-22 (OA-03):** the gym's roof and side walls beside plain grass (`gym-on-grass` in `approvedPairs.json`); vanilla gyms stand between hedges or other tiles.
- **Results:** fixture `town3x3` passes both gates and walks in game, 377 of 377 steps, 16 seam crossings, 4,736 of 4,736 tiles in 31 pictures. 199 of 200 seeded town plans lay out.
- **Not yet:** houses and gyms don't open (the Pokémon Center and Mart do, below), town signs, people, water in town, floating towns.

### Cities of several squares (built 2026-12-24)

- **The owner approved the plan (2026-12-24, "Sounds great! Go ahead"):** a city is one place with one gym, one Pokémon Center and one Mart; each square is a district from its real land cover; streets carry through from square to square; the layout comes first with Petalburg's pieces, the bigger cities' own tilesets second.
- **One canvas (owner, 2026-12-24, on the first version, planned square by square):** "you can tell that they are segmented into squares, can we make them look more integrated? It looks a little too spread out in places", and a park needs "something so that it still looks like part of the town and not a sparse route square." So `cityLay.js` lays the whole city on one canvas (streets, parks, buildings, gardens, flowers), scores 100 layouts, and only then cuts the best one into squares. No building stands across the line between two squares, since a map holds a building whole, and a street that would land just under that line moves to where houses fit above it.
- **Who gets what (`cityPlan.js`):** one Center, one Mart and at most one gym for the whole city, near its middle, which the built-up squares pull towards themselves. A house that finds no place is left out.
- **Few houses (owner, 2026-12-24):** "wayy too many houses to realistically create the interior for." A town of two squares has 3, a city of four has 4, one of six 5. Emerald's own cities have 2 (Mauville, Slateport) to 5 (Lilycove), and most of its plain houses share two rooms. The space goes to one-off places instead: a big office, towers nobody enters and a fountain.
- **A tight core, wild round it (owner, 2026-12-24, on the first few-houses version):** "too sparse! The right amount of houses but we need to fill in that space with other things." Then: "have the buildings more clustered and outside that cluster gets something that looks wild, we have encounters for urban anyhow that will need a real overworld location." So buildings stand within 12 tiles of another, layouts whose buildings are far from their own middle lose, and a square of the city may have no building at all. Further than 5 tiles from the buildings and streets lies the ground for those encounters; since 2026-12-25 it is parkland (next point). No tall grass within 4 tiles of a building. This follows the rule that town grass appears only in parks and green space (`encounters.md`).
- **Parks, not wilderness (owner, 2026-12-25):** tall grass in towns and cities "should look much more uniform in blocks rows and columns rather than random and wild. It would make it look more like a cultivated park and less like wilderness." And on crossing paths, a centerpiece, rows of trees and a hedge or fence: "add these to the grass change focusing on not letting grass spaces look too similar too each other." So `cityParks.js` holds 28 parks drawn whole, two to a square at most, and a region uses each one once before any comes back (`fx.parks` names those of cities solved apart). Open ground beside them has tall grass in blocks, in one of eight patterns, another for each square. Fenced gardens by the streets have six fillings. Lone flowers, boulders and signposts stay out of a city's squares. A park's path runs on to a street when the ground between is free. Routes stay wild. All tiles are General's and every pair is Emerald's own, so nothing new to approve (`testParks.js`). The drawings, the patterns and two to a square are Claude's choices. In game, with the parks: Rosslyn, Arlington, D.C., Crystal City and Seven Corners, 6,859 of 6,859 steps and 32,497 of 32,497 tiles on screen as expected.
- **The core filled as Emerald fills its towns (`cityFill.js`):** in ten of Emerald's towns and cities the widest empty patch is mostly 3 to 5 tiles. The widest patch gets the largest piece that fits, of another kind than those near it: a pond, round trees, a fenced garden or yard, a flower bed.
- **A look of its own (owner, same message: "the monotony of it all, all being the same thing over and over"):** a city with a gym is paved (`cityPaint.js`) with Rustboro's paving, stone streets, lamps, buildings and fountain, and no two of its houses look alike. Its roads turn back to dirt where the paving ends. Towns keep Petalburg's look. The paving's edge needs neighbours that Rustboro's own map never shows (`paved-city` in `approvedPairs.json`; the owner approved the pictures, 2026-12-25).
- **Districts:** the most built-up square is downtown. A square with at least half its land under trees and less than half built up is a park. The rest are homes.
- **Parks:** a pond, a path loop round it, and Emerald's own post fence with gates to the streets above and below. There are no gates in the sides, because Emerald has no end piece for one on open grass. Streets run along the sides that face the city.
- **The same street furniture everywhere:** fenced flower gardens (one place in six), flower beds by the streets and flowers beside houses. Emerald's towns set flowers side by side and its routes don't, so regions with a city allow that pair (`withBeds`).
- **No grove in the middle:** where four squares of one city meet, the square diagonally across is connected as well, as for wet corners, so the border trees don't show. Woods and rock between two streets give way to open ground.
- **Checks:** `testCity.js`, fixture `cities`. Arlington's Rosslyn (2 squares) and Arlington (4), with the routes round them, pass both gates and were walked in game: 4,538 of 4,538 steps, 112 of 112 seams, 17,523 of 17,523 tiles on screen as expected, the fountain's two frames included. The region checker has no failures.
- **Lilycove's look for cities of more than four squares (owner, 2026-12-25, for Washington, D.C.: Lilycove over Slateport):** tan streets on grass, the museum on its terrace, department store, contest hall, motel and harbour terminal, two blocks without a door, and five houses in three shapes (`COAST_PIECES` in `buildSolverRules.py`, `coastKit` in `solver.js`). Two square-cornered pools lie near the museum, for the National Mall (Claude's idea). The store has the roof its tileset holds and Emerald's map cuts off; the blocks are put together from the front of the Safari Zone's gate.
- **Another tileset inside a city:** Lilycove's tiles keep 9 tiles off the city's outer edge, because the game draws a neighbouring map with the current map's tiles. The streets turn to dirt there. The pairs Emerald never shows are `lilycove-city` in `approvedPairs.json` (approved by the owner, 2026-12-25).
- **A way on between all squares:** a compact core can leave a city's outer squares cut off from each other, so the layout opens a clearing five tiles wide where no street crosses a seam.
- **Checks for it:** `testCapital.js`, fixture `capital`. D.C. with the routes round it walked in game: 2,122 of 2,122 steps, 59 of 59 seams, 10,476 of 10,476 tiles on screen as expected. The region checker has no failures.
- **Slateport's look for towns of more than two squares (owner, 2026-12-25, for Crystal City: "Slateport's look" over the plain town):** pale streets, purple houses among the red ones, the Battle Tent, the museum and the market (`MARKET_PIECES`). The market is a plaza off the main street: its floor is street, and its stalls stand on it. The pairs Emerald never shows are `slateport-town` in `approvedPairs.json` (approved by the owner, 2026-12-25). Slateport's tiles may stand right up to an edge with no square behind it, so a town one square high has room for two streets.
- **A park's way out** stays inside its own square. A way over the line between two squares could be shut again, because that line only opens where it is wide.
- **Checks for it:** `testMarketTown.js`, fixture `marketTown`. In game: Crystal City 431 of 431 steps and 3,054 of 3,054 tiles on screen, the balloons' four frames included; Seven Corners (2 squares, plain) 1,427 of 1,427 steps and 6,109 of 6,109 tiles.
- **All of Arlington in one go (2026-12-26):** 138 squares to play and 142 of scenery, with its cities, landmarks and hills. It took four fixes (Claude): a causeway keeps out of a square's corners, a road that comes in along the line where a city's own tiles begin stays dirt until it is past it, a town whose ways in all lie along its top may run a street back up beside a house, and every garden is checked against its fence.
- **More maps than a group holds:** a map group has room for 255 maps, and the player can only enter the first 127 (the save keeps the number in a signed byte). `solvedRegion.py` goes on into a second group, `gMapGroup_<name>2`, with the maps to enter first.
- **Not yet:** rooms behind the doors other than the Center's and the Mart's, and the encounter tables of a city's wild ground. The solver takes `plan.cities`, and since 2027-01-01 `overworld/solver/fromForge.js` makes that plan from the Forge's export.

### Pokémon Centers and Marts (built 2026-12-31)

**Decided (owner, 2026-12-31):** "Let's open poke-centers and marts."

**How it works** (Claude's design, `tools/export/townRooms.py`, for every town and city that `solvedRegion.py` exports):

- **Rooms:** Emerald's own, its nurse, clerk and people included. All towns share Emerald's three layouts, so a town adds only its map headers and people. Five casts of people take turns; only those are used whose words name no place.
- **Center:** the nurse heals, and entering it makes it the place where a blackout ends and Teleport leads. Each town takes one of Emerald's heal locations, 16 in all (PL-15). Upstairs are the Wireless Club's counters, without the Mystery Gift man, whose save space is freed (Claude's choice, agreed by the owner 2027-01-01).
- **Mart:** see *What the Marts sell* below (until 2027-01-02 every Mart had the same list, with Claude's steps).

**Checked** in the game (`tests/emu/townRoomsTest.py`), in a small town and in a paved city: a hurt Pokémon healed, up and down the escalator, a Poké Ball bought with no badge and a Great Ball with two. The blackout point was read from the save; no blackout was played.

**Not yet:** Fly's flags, which wait for the towns' own map names (X5).

### What the Marts sell (built 2027-01-02)

**Decided (owner, 2027-01-01 and 2027-01-02):**

- "Every badge should add something to every mart, and every towns mart should be different." Shared basics plus a local shelf in each town (picked on a card).
- "Nothing (like potion) should ever leave the store."
- The basics, by badges (approved on a card): 0 Poké Ball, Potion, Antidote, Paralyze Heal, Awakening, Burn Heal, Ice Heal, Repel, Escape Rope; 1 Super Potion; 2 Great Ball; 3 Revive, Super Repel; 4 Hyper Potion; 5 Ultra Ball; 6 Full Heal, Max Repel; 7 Max Potion; 8 Full Restore.
- The local shelves below, drafted by Claude and approved as a whole ("Sounds good, start building"), with their badges: held item and food 0, berry 1, battle item 2, ball 3, TM 4, evolution item 5, vitamin 6, mint 7. Not every town has every kind.
- Some towns buy goods that are scarce there ("I like the local buyer") for double the usual price.
- The Escape Rope is no Key Item; it costs $1,000. The Love, Lure, Fast, Friend, Heavy, Moon and Level Balls cost $1,000 like the other special balls (the engine has them at $0). The King's Rock, Metal Coat and the like are used from the Bag as a stone is (ST-18), and still work by trade.
- "The department store will sell pretty much everything." Not built.

| Shelf: the town with the most | Held item | Ball | Evolution item | Also |
|---|---|---|---|---|
| `sea` | Mystic Water | Dive | Water Stone | Passho Berry, TM Water Pulse; buys Stardust, Star Pieces |
| `beach` | Shell Bell | Love | Prism Scale | Big Malasada, TM Rest, Relaxed Mint |
| `lake` water | Dragon Fang | Lure | Dragon Scale | Fresh Water, Haban Berry, TM Dragon Claw, HP Up |
| `riverbank` | Damp Rock | Net | King's Rock | Wacan Berry, TM Rain Dance, Zinc, X Sp. Def |
| `trees` | Silver Powder | Nest | Leaf Stone | Old Gateau, Tanga Berry, TM Giga Drain |
| `grass` | Silk Scarf | Fast | Shiny Stone | Chilan Berry, TM Facade, Carbos, X Speed |
| `crops` | Miracle Seed | Friend | Sun Stone | Moomoo Milk, Rindo Berry, TM Sunny Day; buys Rare Bones |
| `dry`: shrub and bare ground | Soft Sand | Heavy | Fire Stone | Lava Cookie, Occa Berry, TM Sandstorm |
| `builtUp` land | Black Glasses | Luxury | Upgrade | Lumiose Galette, TM Thief, Naughty Mint; buys mushrooms |
| `height` | Sharp Beak | Moon | Moon Stone | Coba Berry, TM Aerial Ace; buys Pearls |
| `relief` | Hard Stone | Dusk | Dusk Stone | Charti Berry, TM Rock Tomb, X Defense |
| `flat` land | Magnet | Quick | Thunder Stone | TM Shock Wave, Calcium, X Sp. Atk |
| `mixed` land cover | Scope Lens | Repeat | Linking Cord | TM Hidden Power, Protein, X Accuracy, Serious Mint |
| `cold` | Never-Melt Ice | Timer | Ice Stone | Casteliacone, Yache Berry, TM Hail; buys Honey |
| `junction`: routes meeting | Quick Claw | Level | Metal Coat | Iron, X Attack, Hasty Mint |
| `remote`: distance from other towns | Spell Tag | Heal | Dawn Stone | Revival Herb, Kasib Berry, Quiet Mint; buys Nuggets |

**How it works:** `engine/townRooms/files/src/town_mart.c` holds the lists. `overworld/solver/martShelves.js` measures each town's land from the Forge's export, scores it against the other towns of the region in standard deviations, and matches all towns at once, no shelf twice, for the best sum (Hungarian method).

**Not decided, built by Claude:**

- The order on the list: balls, the local shelf, then healing, cures and Repels. With the local shelf on top, a player who only pressed A spent all $3,000 on a Mystic Water.
- The clerk's greeting says what the town pays double for.
- "Cold" is the lowest yearly mean temperature. "Mixed" is Shannon's index over the land cover classes.
- A region of 16 towns hands out all 16 shelves, so an inland one still has a `sea` and a `beach` shelf somewhere.
- A region solved without a Forge export says nothing of its land: its towns take the shelves in the order above.

**Checked** in the game: the whole list with 0, 2 and 8 badges, and a ball bought with 0 and with 2 (`tests/emu/townRoomsTest.py`). By hand, in a build with the items added to the Bag: Stardust sold for $3,000 instead of $1,500, and a King's Rock used from the Bag evolved a Poliwhirl. Only the `sea` shelf was opened in the game.

**Not yet:** the single-use field items, each with its place on a shelf (`sea` air canister, `beach` pool floaty, `trees` hedge trimmer, `dry` pick axe, `height` hang glider, `relief` rope, `flat` big fan, `junction` pry bar), and the pool floaty where ST-16 wants it, in the start town and in towns reached only by water. The items don't exist in the game yet.

### Emerald's other places (talked through 2026-12-31; nothing built)

**Decided (owner, 2026-12-31):**

- **In:** the Game Corner; the Department Store, in the largest city.
- **Out:** the Weather Institute, the museum and the shipyard.
- **Kept for now:** the team hideouts and the Space Center. The Cable Car is to be considered further.
- **Contests and the Battle Frontier:** skipped if that saves enough ROM space, or kept if they find a purpose.
- **Without a Cycling Road, the bike shop** goes to the second biggest city.
- **The Day Care** (2027-01-01) is "actually IN the smallest town (how you measure it) that has no north neighbor squares, that way it can have the fence and look expansive like in emerald. Or as long as it doesn't have neighbors in SOME direction and has that fence." "Players can breed from the start." On which side (2027-01-02): "a free north east or west side should count." Built, see below.

**The professor's lab (owner, 2027-01-01; nothing built):** the lab is the hub for learning the real science, story.md › The professor's lab. It stands in "a town adjacent to the start town that has nothing else noteworthy there". Noteworthy (2027-01-02): "Add department store to the list of gyms, bike shop, and day care." Fossils are revived in its geology room, so there is no lab of their own. The owner asked for a look that changes, and that the rooms' subjects "can be different for each region"; which look is open.

**Open:** where fossils are found; the lab's look; the hot spring and the herb shop.

### The Day Care (built 2027-01-02)

The owner's ruling is above; everything here is how Claude built it, not decided by the owner.

- **Which town (`overworld/solver/dayCare.js`):** of the towns of one square with no square to their north, west or east, the one with the least built-up land; where the Forge's export doesn't know, the first. The Forge knows no population for most small towns. If it has no room on any free side, the next one has it. Never the bike shop's town (a map has room for one tileset beside General), nor one with a dungeon's door or the Cycling Road.
- **Which side:** north first, as in Emerald, then west, then east. The south doesn't count: the owner named three sides, and the fence and the house's door face south. To the west and east it fits fewer towns (17 and 15 of 40 test plans, 34 to the north), most often for want of room between a street and the woods round the yard. Where no small town has room the region has no Day Care, and the solver's log says so.
- **The yard:** house, pond, flowers, sign, fence and the gap in it from Route 117. To the north 16 by 6 tiles cut whole and hung from the map's top edge; to the west and east 18 by 6, the same columns with the pond closed at its top and a few flowers and tufts of tall grass left out where trees stand against them. The fence always faces south and runs into woods at both ends. Those woods also keep the player from where the yard would be seen to end; a gate checks that, and that nobody gets past the man at the gap.
- **Inside (`tools/export/townRooms.py`):** Emerald's room, couple, prices and words, open from the start. Two Pokémon left there stand in the yard. With an Egg the man waits outside the fence, as on Route 117.
- **Checked:** in the game (`tests/emu/dayCareTest.py`) a Pikachu and a Ditto are left there and seen in the yard, and the Egg is taken. The test writes the Egg in rather than walking for it.
- **Later:** the breeding desk comes here, carryover.md.

### Dirt up to the bridges (built 2026-12-22)

- **Owner:** "we might want the dirt to go right up to the bridges." Then, on the picture: "It can be a variety, dirt can go up to the bridge or not." So half of the roads' bridges, picked by the seed, have dirt up to the planks, narrowed to their width; the others, and trails' bridges, stay on grass. Emerald never does this; its 10 pairs are `dirt-to-bridge` in `approvedPairs.json`. The half is Claude's starting value.

### Rivers that leave the region (built 2026-12-22)

- **Scenery maps (border option C, decided 2026-11-26):** where a river reaches a free edge, `sceneryMaps.js` puts a look-only strip behind it, 10 tiles deep (the engine draws 7 or 8). The river runs straight on; everything more than 5 tiles from it is the border block's own trees, so the strip ends without a mark. One-way connection, General tiles only.
- **Can't be entered:** every tile has collision, water included, the way Mt. Pyre's summit blocks its pond water. So no rocks are needed in the river; a surfing player stops at the edge.
- **Bridges to a cut-off bank (Claude):** when a river leaves a square's paths on banks with under 75% of its land, `plan.js` runs a trail over it to the far bank. Without this the reachable share fails.
- **Refused, not patched:** a river that leaves within 5 tiles of a square's corner.
- **Results:** fixture `rivers3x3` (one river north to east, one west to south) passes both gates. In game 674 of 674 steps, 22 seam crossings, every bridge walked.
- **Not yet:** surfing up to the edge in the emulator, cliffs that leave the region (they come with relief). The region data system refuses one-way connections (`regionEvents.py`), so whole-region packaging (X5) has to allow these.

### Regions of any shape (built 2026-12-22)

- **Shape:** real regions are squares strung along routes. A boundary with gaps now gives one seam block for each run of joined squares; where three squares meet round a missing one, all three hold the border's trees at that corner, as four do. Water at a missing square carries on from the square looking at it.
- **Retries touch only what failed:** each square stands on its own rung of the ladder and each seam block has its own sub-seed. Before, one stubborn square in 89 made all of them start over, and the region was refused.
- **Tried on the real Arlington (owner's export, 28×15, 0.53 km per square; not in the repo):** the 89 squares without water, 11 of them towns, solve in about 16 s and pass both gates. `regionCheck.py`: 64,357 cells reached, 0 fails. In game: 4,298 of 4,298 steps, 121 seam crossings, every square entered.

### Dirt from town to town, wide water and sea routes (built 2026-12-22)

- **Owner, on the whole-region picture:** "the paths look a little funny when they go nowhere. I think we need a rule that paths must connect at least 2 towns or landmarks."
- **Dirt rule:** a route's dirt runs its whole length, from one town or landmark to the next, or the route is a grass trail. A route gets dirt when 25% or more of it follows real roads (`ROAD_SHARE`, Claude's starting value; 9 of Arlington's 23 routes). Towards a grass trail a town's street ends at its last door or side street.
- **`fromPlan.js`** makes the whole plan into the solver's input. It tidies the coarse water before any tile is chosen: no two bodies touch only at a corner, openings get dry ground, and where no bridge fits the way surfs straight over (see below). An opening that can't be joined is now an error; it used to be left out silently.
- **Ways that need Surf** (the owner, 2026-12-23: "I think it is fine if a way forward requires surf. That applies to caves and also outdoors."). Where a square's water is too wide for a bridge, its route ends at one bank and goes on at the other, straight across; the water stays as the map has it. Before, a strip of it was filled in. Only where no straight way exists does water still give way. The square carries `swim`, its openings by what joins them on foot, and the gates, the region checker and the walk in the emulator allow Surf there and beyond it, nowhere else. In Arlington two squares need it, (10, 1) and (18, 3). Fixture `wideRiver`.
- **Wet corners:** the engine draws the border block diagonally past a square's corner, which would put trees in the water. Squares that meet at a wet corner get a second connection, moved a whole map sideways; the engine fills the corner from it and nobody can cross it.
- **Past the edge:** a missing square the player sees water in is solved like any other, from the plan's own water, and every tile blocks. This does what the scenery strips do, corners included; the strips stay for `rivers3x3`.
- **Banks on an edge:** where water ends exactly on a square's edge there is no blocking bank tile, so one side may be walkable. The tile across still blocks.
- **Sea routes:** a boundary between two sea route squares is crossed by surfing. The gate and `regionCheck.py` follow the engine's rule: on and off the water only from ground at elevation 3. The quick start's Pokémon now knows Surf, for the emulator tests.
- **Arlington, all 123 squares:** both gates pass, `regionCheck.py` 0 fails, 7,617 of 7,617 steps and 210 seam crossings in game (121 squares on foot; the other two are sea squares).
- **Left for Arlington:** landmarks (22, none a peak; built the same day, below). A map group holds at most 127 maps the player can enter (the save keeps the number in a signed byte), so interiors need a second group.

### Landmarks (built 2026-12-22)

- **Owner, on the entrance sheet:** a look for each kind. Ruins and graveyards: Route 120's rock mound with standing stones. Cave, sea cave, mine, sewer, landfill: a plain mound with a sign. Woods: the woods gate of Route 104. Power plant and mansion: Route 119's big building.
- **Owner, on more kinds:** "Mirage tower the only desert ruins. Tower is sky pillar. Let's add as many of those looks into the forge as we can, they don't necessarily need to show up in Arlington now."
- **Looks** are in `overworld/landmarks.json`; every pair of tiles in the first nine, the grass around included, occurs in Emerald. Two arrangements are new: the big building's cliff is shortened so it ends in grass, and graveyards have Mt. Pyre's gravestones round a mound of General cliff (Claude's change, shown to the owner).
- **Tilesets:** a look may need another secondary than the bridges' Rustboro. Its square then uses that one, and its tiles keep 8 tiles off every edge, because the engine draws a neighbour's edge with the tileset of the map the player is in. A square can't hold a bridge and such a look.
- **Approved by the owner from a picture, 2026-12-22 (OA-03), pairs in `approvedPairs.json`:** the Trick House (museums), a lava cave of Lavaridge's red rock, a second cave look of Fallarbor's brown rock, and Sky Pillar on sand as the tower (monuments, lighthouses, lookouts). Sky Pillar runs off the top of its vanilla map, so its far roof edge is the tower's own bottom row turned upside down (`engine/skyPillarRoof`, metatiles 715 to 718). Its door is the shut one, which Emerald opens by script. Fixture: `moreLandmarks`.
- **Several looks for a kind** take turns within a region, so a region's second cave is the brown one (Claude's choice).
- **Placement (`landmark.js`):** the look goes where the planned route already leaves room; if nowhere does, the route is planned again round it. A trail two tiles wide leads to the door. The gate refuses a door nobody can walk up to.
- **Trailheads** get a stand of round trees or a standing rock, with a sign. **Lakes** are the water itself (OW-08).
- **Not yet:** interiors (the doors lead nowhere).

### Sea, water edges, more looks and elevation (built 2026-12-22 to 23)

- **Open sea:** ocean tiles with their own shores carry the shipwreck, the ice cave and the dive spot. Routes over open water get a shipwreck and a dive spot in turn (Claude's choice).
- **Water at the region's edge:** the owner asked for a way to keep the player from surfing off the map, "a rock or something". A line of Emerald's sea rocks closes lakes and sea; loose boulders in a zigzag close rivers. The owner's rules: a rock stands all in water or all on land, some rocks are merged for variety, water must be able to pass a river's rocks, and the player can't go round them. A boulder that touches the bank stands in front of it, with the bank, not water, showing behind (owner, 2026-12-23). The owner on long rows of stones (2026-12-24): they "don't look natural or like anything in the game"; "smaller blockages on both the water and the land" are wanted instead, and the player should "walk on the other side until they reach or almost reach the end of the map". So the line stands only where the water itself leaves the map, two tiles in at a bank and five at most in the middle of wide water, from bank to bank; the last land with scenery water past it is closed by trees; and a bank of 24 tiles or more that the player can surf to is opened up like the rest of its square.
- **No invisible walls** (owner, 2026-12-24: "I want nowhere for the player to be able to run into an invisible wall", and a blockage "in the real map or the scenery map" is fine either way): a blocked tile that looks open is one that Emerald leaves open at least half the times it shows it. Land beside water nobody may surf on is closed off by trees; right under a bank stands a tree whose crown is blocked, as Emerald has it 30 times in 71; where the player still gets to such water, a boulder stands in it. The rock line has no gaps. The ground between the walls of a pit lies at another height, so the drop itself stops the player. The solver's gate and `regionCheck.py` each refuse a region with an invisible wall, wherever the player gets to on foot or by Surf.
- **Four looks for ruins, in turn** (owner, 2026-12-24, picked all four): FireRed's Tanoby chamber, Route 120's standing stones, an old fort of General cliff with FireRed's stone door, and the chamber at the end of an avenue of stones.
- **Looks by kind, picked by the owner:** sewer, the Aqua Hideout arch in a mound; landfill, a fenced yard with Slateport's shipyard as a warehouse or with a stone door; mansion, Lilycove's museum, Devon or FireRed's Pokémon Mansion; power plant, FireRed's. The FireRed ones are cut from the engine at build time (`engine/kantoLandmarks`), so no pixels are in this repository.
- **Elevation:** the owner asked for "at least a minimum change in elevation for every region generated". `relief.js` places rock terraces with stairs, one or two levels, and one-way ledges, all in Emerald's own tile arrangements, highest real ground first.
- **Mountain ranges** (owner, 2026-12-23: "do mounds, hills, terraces and mountains connect over squares well yet?"): `range.js` draws the rock of the whole region at once, up to six levels, so a terrace runs on over a seam or a corner of four squares, using only pairs Emerald has. Rocky squares put it where they would have closed woods; nobody climbs it. **Claude's values, open to change:** the steepest 38% of squares are rocky where two or more touch, plus every dry square between a mountain cave and its door in town; rocky squares are open on 42% of their land, and a mountain has at least 40 tiles.
- **Hills over an edge** (same question): one rising square in five gives its place to a hill that runs on into the next square, and the player walks over the top from map to map; over an east edge both halves have stairs, over a south edge the stairs stand in front. Emerald's cliffs run on over 16 of the 51 edges between its routes, towns and Safari Zone maps, with raised ground walked across at 3. The share and the sizes are Claude's values. A hill's foot is open across the edge too; it stands only where the two squares are already joined on foot, so it opens no new way through the region. `relief.js` `crossHills`; the gate and `regionCheck.py` hold both sides to match, and `regionWalkTest.py` walks over each top and back.
- **Mountains past the region's edge** (owner, 2026-12-23: "the whole mound doesn't need to be within the map, that's why we have the scenery squares"): every rocky square is ringed by look-only squares where the region ends, joined past the corners too, and the range runs on into them for up to 14 tiles (the screen shows 8), with woods between the mountains here and there. Nobody can enter them. Hills with stairs stay inside: running one off the edge would leave an invisible wall on its top. Where rock leaves a spot no tile fits, the range is drawn again and keeps off it.
- **Narrow streams give way sideways** (Claude, 2026-12-24, for the Forge's real streams): where no bridge or landmark would fit, a stream bends inside its square (`streams.js`); where it crosses the square's edge stays the real place. A stream that would part a town's openings runs under the town. Wide water never moves. A map has room for one tileset beside General, so by a bridge a trail's marker takes round trees, and by any other landmark's look the player surfs.
- **Raised bridges (owner, 2026-12-24: "Yes to both" on the rule and the look):** `gorge.js` carries a way over its stream from hill to hill, on Route 120's bridge, two walls up; whoever surfs passes under it. The terrain decides where: a rocky square whose road or trail crosses water. Land cover can only rule one out, where more than half of the square is built up (Claude's number), and habitat only dresses it. The bridge runs west to east, as all of Emerald's do; a stream in such a square is laid straight down the middle for it, and one with no room for both hills keeps its flat bridge. Dirt stops short of a hill where there is no room for it round to the stairs. The pairs Emerald never shows are `bridge-raised` in `approvedPairs.json`.
- **Starting values (Claude's, measured on Emerald's 17 land routes, 42 square-sized pieces):** 38% of squares get a hill (16 of 42 have stairs) and 50% get ledges (21 of 42). The gate refuses a region where fewer than 20% of the squares that could rise do, a hill nobody can climb, and a ledge with no way back.
- **Caves that go up or down (owner, 2026-12-23):** caves on the region's highest real ground go up as mountains, the rest go down, and "any caves that are actually named after real life mountains or hills should be mountains". Which way a cave goes is worked out in the Forge (`dungeons.md`); the solver draws the look.
- **Mountain (`mountain.js`):** with nothing mapped to its north it runs off the top of the region. Elsewhere it stands whole in its square, three to six terraces of General cliff, tall enough that its top is out of the frame from the door. Nobody climbs it from outside. **Down:** a pit, the mound and the brown mound in turn.
- **Volcano:** the same whole mountain in Mt. Chimney's red rock with a crater of lava on its top terrace, for every lava cave. Its pairs that Emerald never shows are `volcano` in `approvedPairs.json`. **Mines** always get a pit.
- **Pits (`pit.js`), redrawn 2026-12-23:** the owner on the first drawing: "On the sides they look one level deep but at the north they look 3 levels deep. Also when there is a bend on the north end it doesn't seem to bend at all levels." Now two or three holes lie inside each other, so every side goes down the same number of steps and every bend is in every wall. Corners and south rims are the Safari Zone's sunken grass; only the wall round the doorway's arch is a new arrangement (OA-03). Owner, from the picture: three levels where the square has room, two where it is tight.

### Sheer cliffs (built 2026-12-29)

- **Where (owner, 2026-12-29: "Only on the steepest real ground"):** a square whose steepest 2% of land is at least 20 degrees and that is among the steepest 5% of the region's squares (`src/forge/sheerGround.js`; the numbers are Claude's), where that land doesn't mostly look north. In Arlington that is (10, 1) Potomac River Walk and (11, 1) Georgetown Reservoir; the owner picked those two over turning north facing bluffs round.
- **Look (owner approved the drawing 2026-12-29):** after Route 47 of HeartGold and SoulSilver. A wall that stands straight up, three tiles tall, a walkway two tiles deep, a second wall, and ground on top. The cliff's top row, ground and north rim are Emerald's; plain wall, holds, walkway and waterline are drawn for this project in Emerald's cliff colours (`engine/sheerCliffs`, "as many official tiles as much as we can"). The set also has Emerald's cave mouth on the plain wall, not placed yet: no cave leads out there.
- **Rules (owner):** no stairs, only Rock Climb. They face east, west or south, never north. A square with one has no other cliffs, and no regular hill or mountain range stands in the eight squares round it; one-way ledges are fine.
- **Nobody needs it (Claude, within the owner's rules):** no way leads over a cliff. Its top holds an item, and the gates check that walkway and top are out of reach without Rock Climb and in reach with it. The square's trails go round the cliff, and by Surf over the water beside it (`sheer.js`). In water the wall stands without a bank.
- **From the Forge (2026-12-29):** EXPORT JSON measures every route and town square on 30 m elevation and writes `steepest` (degrees), `facingNorth` (share) and `sheer` (the squares) into `squareLand`; `squareLand.js` reads them back as `plan.sheer`. The top class of natural breaks, used at first, gave way to the steepest 5%: with 123 squares measured instead of 126, (11, 1) dropped out of the class at 22.4 degrees. The 5% also keeps cliffs few in the mountains, where each one clears the hills from nine squares.

## Cycling Road (2026-12-27; the road is picked in the Forge; the deck is designed 2026-12-29, its first piece built the same day; town to town over a river, trainers and the timed ride, open land and roads from north to south built 2026-12-30, the bike shop 2026-12-31, the Forge's own pick, corners and swings from west to east 2027-01-01)

**Decided (owner):**

- **Where:** "Straightest and most highly trafficked road."
- **Score:** "the score is all road class and lane count, but must meet a minimum number of straight squares." Straightness is a pass or fail test, not part of the score.
- **Build:** "Raised deck over a normal route" (picked from options). Bikes ride above and walkers explore below, as on Emerald's Route 110.
- **Ends:** open ramps at both ends and no gatehouses (step 4 feedback, 2026-11-28).

**Proposed by Claude, accepted by the owner ("Sounds great"), built in `src/forge/cyclingRoad.js`:** the minimum, class before lanes, the tie rule and no Cycling Road where nothing qualifies. The other lines are Claude's.

- **The minimum is 3 straight squares,** along one real road that routes follow. Route 110 is 100 tiles long, about 3 of our 36-tile squares.
- **Order of the score:** OpenStreetMap's road class first (motorway, trunk, primary), then lanes within a class. Lanes count both directions: OpenStreetMap tags one carriageway of a motorway, so its number is doubled. A run counts by the middle value of its ways, so a short stretch of turn lanes doesn't count for the whole road.
- **Where class and lanes come from:** routes are laid on the bundled Natural Earth roads, which have no lanes. Once the map is up, the Forge asks OpenStreetMap for the tags and middle point of every numbered main road, without shapes, and matches them by road number and square. The route network never changes for it. If OpenStreetMap doesn't answer, the bundled class alone ranks the roads and the info box says so.
- **Ties:** the longer straight run, then the region's seed.
- **Direction:** not scored, so an east to west road can win. Route 110's deck runs north to south; an east to west deck has all its art in Emerald (checked 2026-12-29: Route 110's deck has stretches both ways).
- **No road meets the minimum:** no Cycling Road, and the Forge says so.
- **Towns (owner, 2026-12-29):** "the bike route should be free to start, end, and simply pass through cities and towns." So a run is a straight line over the whole route network, from one route through a town into the next. Before that it stayed on one route, clear of towns. A road that never leaves its town doesn't count.
- **No longest length (owner, 2026-12-29):** "there shouldn't be" a limit to how long it can be. The picker has none: a run goes on until the road leaves the routes, or meets a landmark or the map's edge. Until 2027-01-01 it also ended where the road turns; see Round corners.
- **Clear ground:** no square of the run holds a landmark. Water squares count since 2026-12-29 (owner: "Yes, if both ends are on land", picked from options); water at either end of a run is cut off. Before that no square could be water.
- **Checked with towns and water (2026-12-29, Chrome, real elevation, bundled roads, no lanes):** Arlington I-95 (6 squares, 1 of them water, by way of Alexandria and Temple Hills), ahead of SR-28 (6); Wasatch I-15 (5, by way of Elwood and Willard); Cascade I-5 (4, by way of Portland); San Francisco I-680 (5, by way of Concord); Tampa Bay I-4 (5); Hampton Roads I-264 (3). Live lanes can change them.
- **In the Forge:** a pink line marks the squares on the map (the Cycling Road tick box hides it), its routes' boxes and the region box name the winner, and the export carries it as `cyclingRoad`, with every route it lies on. A region saved before this has no road classes, so it must be forged again.
- **One per region** (Claude's choice at first, not asked at the time; decided by the owner, 2027-01-02: "Keep one cycling road").

**Checked (2026-12-27), in Chrome with the bundled roads only, so by class without lanes:** Arlington SR-28 (4 squares, north to south), ahead of I-97, I-495 and I-95; Wasatch I-15 (3); Cascade SR-16 (3, east to west). All three winners are motorways, so live lanes can change them. **Live (owner's Arlington, 2026-12-29):** I-66, 6 lanes, with OpenStreetMap's classes and lanes.

**What is there and what isn't:** the raised bridges (`gorge.js`) stay inside one square and span at most 8 tiles of water. A deck across several squares is new. Route 110 is drawn with the Mauville secondary, so the deck's squares would share it, since a neighbour's edge is drawn with the tileset of the map the player is in.

### The first deck in the map solver (built 2026-12-29)

The owner's go: "Add that, and I think we can start building", for one deck across two squares, ridden in the game. [The solved pair](../cycling-road/first-built-deck.png), and [the ride in the game](../cycling-road/ride-in-the-game.png). The rest is Claude's.

- **Shape (`overworld/solver/deck.js`):** three straight runs and two bends, west to east, with a ramp down to the south at each end. It lies over the seam in its middle run. Where runs, bends and ramps lie is drawn from the seed, 972 ways.
- **Tiles (`engine/cyclingRoad`, 124 metatiles):** every pixel is Emerald's, put together by `buildKantoSets.py`. They keep 8 tiles off the pair's outer edges, so neighbours may have another tileset. The pairs are written by `approveCyclingRoad.js`.
- **Passing under:** between the posts of the straight runs. Not under the bends, whose sides are railed, and not at the seam, where trees stand against the deck on both sides.
- **Trees under the deck (owner, 2026-12-29: "It should be able to pass above trees"):** the first version ended the trees at the seam in trunks just above the rail, because the only trees allowed there were ones Emerald puts above grass, so the row looked broken. Now their tops run right up to the rail, and the sliver above the rail shows treetops too.
- **The way below:** trees at the seam and south of both ends of the deck send it round the north, under the deck, along its south side, and under it again. Clumps of trees are added first where they make the way longer, then anywhere, as long as nothing is cut off and no way is one tile wide.
- **The gates (`gates.js`):** the deck is ridden from ramp to ramp, runs on over the seam and is left nowhere but at the ramps, and the way below is at least 1.5 times the ride in steps. The plan asks itself for 1.65, since a few trees can give way to the tiles.
- **Bikes only:** triggers on both ramps turn walkers back and say why. On a bike they set `FLAG_SYS_CYCLING_ROAD`, so it can't be put away up there; on the ground at the foot it is cleared (`solvedRegion.py`). A trigger must change its own variable: one that changes nothing runs again every frame, and the bike stood still on the ramp's first tile until it did.
- **The top of a ramp:** its tile lies under the rider. The ramp has no height of its own, so whoever comes up still counts as standing on the ground, and the first deck tile covered their head (the owner saw it in the picture of the ride).
- **Checked in the game (2026-12-29):** turned back on foot, up on the bike, over the seam, down, bike away, and back underneath, 342 of 342 steps.
- **Not built then:** a road that runs north to south, more than two squares, towns, water and road blocks below, trainers, the timed ride, the bike shop, and reading `cyclingRoad` from the Forge's export.

### From town to town over a river (built 2026-12-30)

The owner chose "Build it" for three squares: a town, a river and a town, as in [the drawing](../cycling-road/deck-town-river-town.png). [The solved squares](../cycling-road/built-deck-towns.png). The rest is Claude's. The owner approved the look with the merge (2026-12-30).

- **Length:** any row of squares from west to east. One bend stands in the first square and one in the last, each with its ramp close by, and one straight run lies over everything between. Two squares of open land keep the first deck's own plan.
- **Order of work (`solver.js`, `longDeck`):** the water comes first, then the deck, then the houses. The deck keeps a tile of grass between itself and every main street, and the towns lay their side streets and houses round it and its shadow. Of up to 8 shapes that fit, it takes the first that leaves the towns all their buildings, or else the one that leaves them most.
- **Over a river (31 more metatiles, 6 more 8x8 tiles):** the banks under the deck run straight, no post stands on a bank, and the run stays 6 rows clear of the rocks that end a river. General's banks hold no grass, so they need no shaded copy; only a bank behind a rail or a girder needed new 8x8 tiles, in one palette with the colours of both.
- **Heights over water:** whoever surfs passes under the floor. Over a bank the floor is the deck's alone, because at both heights a walker would go from the grass straight onto the water.
- **The way below:** where only Surf gets across, the 1.5 rule doesn't hold. Claude proposed that and the owner answered with "Build it". In the fixture the ride is 115 steps and the way below 103. A town's own ground isn't made to wind.
- **Checked:** 50 of 50 seeds solve and pass the gates, and all of them keep all six buildings. [In the game](../cycling-road/ride-and-surf-in-the-game.png): over the river by Surf, turned back on foot, up on the bike, over all three squares, down, and back under the deck by Surf, 386 of 386 steps.
- **Not built:** a deck over the sea or over water at a seam, over cities and landmarks, more bends on a longer road, three or more squares of open land (their way below doesn't wind yet, so the gate would refuse them), north to south.

### Long stretches of open land (built 2026-12-30)

**Decided (owner, in words 2026-12-30):** "Start it", to a road over three or more open squares in a row, with winding ground below.

**Proposed by Claude, accepted by the owner on the merge card (2026-12-30):** towns stay easy to walk, and only the open land winds. So the way below has to be 1.5 times the ride on open squares, and only as long as the ride in towns. A crossing that needs Surf stays exempt.

**How it works:**

- **Rows of trees, four tiles wide,** run from one edge of the square under the deck to near the other edge (`wind` in `deck.js`). Each leaves a gap of 4 to 6 tiles at one end, so whoever walks goes round it, north or south of the road. The planner adds the row that lengthens the way most, until the way is long enough. Clumps of trees then fill the rest, as over two squares.
- **The middle run** lies in rows 10 to 21 of its squares, so there is room for a way round on both sides. No post comes down in a row of trees.
- **Side roads** from the north or south keep their openings. Their dirt road stops in the grass before the deck, as the owner decided for the road at the ramps.
- **Any mix of squares works:** open land, towns and rivers. Each stretch of open land winds by itself, and one beside a town winds a little more, because the bends of the deck are longer than the town's street.
- **Drawn anew:** a region with a Cycling Road that fails a check is drawn again from another seed, twice at most (`runPair.js`). The solver sometimes opens a tree that no tile fits, and that can cut the way below short.

**Checked:** 107 of 110 maps at the first try, over seven layouts from two to six squares, and the other three on a second drawing. Four open squares: ride 150 steps, walk 284. Town, two open squares, town: ride 149, walk 223. [Four squares](../cycling-road/built-four-open-squares.png), [between two towns](../cycling-road/built-town-open-open-town.png), [in the game](../cycling-road/open-land-in-the-game.png), where the walk test matched 970 of 970 steps.

**Limits:** the ways between squares have to leave the deck room. Where one opening lies in the north of its seam, the next in the middle and another in the south, no straight middle run fits, and the solver says so. That matters once the map builder reads the Forge's own pick.

### From north to south (built 2026-12-30)

**Decided (owner, picked from a card 2026-12-30):** "North to south roads" as the next piece. On the first pictures, which had one straight stretch from end to end: "the north south aren't quite windy enough yet" (owner, in words 2026-12-30). Claude read that as the raised road itself.

**How it works** (Claude's design after Route 110):

- **The shape:** straight stretches down the squares, and swings of 8 to 18 tiles to the side between them, with the four bends the deck already had (`shapesDown` in `deck.js`). Each square between the two ends gets one swing or two, as many as leave the way below long enough. A town in the middle gets none. The ramps come down from a run to the side in the first square and in the last.
- **Passing beneath:** walkers cross under the straight stretches and the swings, between the posts, but not under the bends. A pair of posts stands every 12 rows or a little more. None stands on a bank, or with its top or foot in a row of trees.
- **Open land:** the rows of trees run from under the deck to the edge, so the way below winds as it does under a road from west to east, at least 1.5 times the ride.
- **Rivers:** a straight stretch crosses a river that runs from west to east at each bank, and a swing may lie over the open water between them. The river's shade, its banks and the bends over water are new tiles, cut from Emerald's own. Swings, ramps and posts keep off the banks.
- **Towns:** the ramp stands close to the way on to the next square, so the rest of the town is free for houses. In a town with one way in, the street runs on past the ramp to reach them.
- **Trainers** look north or south there, one to a square, and change lanes from one to the next. The timed ride, the score and the prizes are the same.

**Checked:** 22 of 22 maps over two layouts of four squares, and 12 of 12 over three, five and seven open squares. Four open squares: ride 161 steps, walk 257. Town, river, open land, town: ride 145, the way below 157 by Surf. In the game the walk test matched 609 of 609 steps, and the timed ride 190 of 190 actions. [Over a river](../cycling-road/north-south-river.png), [over open land](../cycling-road/north-south-open.png), [in the game](../cycling-road/north-south-in-the-game.png).

**Limits:** a town at either end needs its way on in the west or the east part of its edge. With the street in the middle, neither side has room for the run and its ramp. Open land is freer, but a way that changes sides near the middle of the map leaves no room either. The solver says so in both cases. A river that runs from north to south can't lie under the road.

### Trainers and the timed ride (built 2026-12-30)

**Decided (owner, picked from options 2026-12-30):** "Trainers and the timed ride" come next, and a good ride earns "A score and one-time prizes": Emerald's score out of 10, the best time, and a prize for the first good score and for the first perfect one. Later that day, on seeing two prizes: "Let's add more prizes".

**Decided (owner, picked from options 2026-12-30):** "Beat every trainer first". The timekeepers turn everyone away until all the trainers on the road are beaten, so no battle can stop a timed ride. This replaced a clock that paused during battles, which Claude had recommended.

**Proposed by Claude, told to the owner before the build:**

- **Asking for a ride:** a timekeeper on a bike stands in the grass beside each ramp. Only who has beaten the trainers and asks is timed, from the first tile of that ramp to the foot of the other. Coming back down the same ramp ends it without a result.
- **Target times grow with the road.** Route 110 is 115 steps from end to end, and there the times are Emerald's: 5 points up to 10 seconds, 4 up to 15, 3 up to 20, 2 up to 40, 1 below 60. A road twice as long gives twice the time. The points for bumps are Emerald's too.
- **Trainers:** at most one to a square, on a straight stretch, away from bends and ramps. Each stands in one of the two lanes and looks 3 tiles along it, so whoever takes the other lane gets past without a battle, and they change lanes from one to the next. Once beaten they stay where they are, so a timed ride still steers round them.

**Claude's, not ruled on:**

- **Prizes:** one for every score from 5 to 10, each once: 3 X Speed, a Salac Berry, a Quick Claw, a Carbos, a Power Anklet and a Choice Scarf. All of them are about Speed. A ride brings the prizes of the lower scores too, if they are still to be had. A full bag loses nothing: the next ride that good brings it.
- **Who they are:** Emerald's own five trainers of the Cycling Road, with the Pokémon they have there and new lines. A road over more than five squares has five.

**How it works:**

- **The clock (`engine/cyclingRoad`, `src/cycling_road.c`)** counts the frames in which the player is free to move. Text and menus lock the player, so they cost no time. Emerald's own clock counts everything, and the engine forgets Emerald's ride on every new map, so ours keeps its own time and bumps over the seams.
- **Saving on the road** ends a ride under way once the game is loaded again. Fainting or leaving the road ends it too. (Claude's rules, not told at the time; the owner agreed on 2027-01-01.) The fastest ride is saved, in Emerald's own variables.
- **Where people stand:** `deck.js` places the trainers with the deck (`riders`) and the timekeepers on the solved ground (`host`), where they block nobody's way. `gates.js` rides the whole road past the trainers unseen, and refuses a map where that can't be done.
- **Checked:** 48 of 48 seeds on both fixtures. In 17 of the 48 rows of towns the first square has no straight stretch long enough for a trainer. [In the game](../cycling-road/timed-ride-in-the-game.png) (`tests/emu/cyclingRoadTest.py`): turned away, a battle, turned away again while others are unbeaten, then timed, turned back, 9 points and the first five prizes, a perfect score (the test sets the clock) and the last prize, and no prize twice. On the Acro Bike the whole road took 11.8 seconds without a bump, 9 points.
- **Not built:** trainers of our own beyond Emerald's five, levels that fit when the player gets there.

### The bike shop (built 2026-12-31)

**Decided (owner):** "Bike shop near the Cycling Road" (picked from options 2026-12-29): free, in the town closest to a ramp, or in the largest city where a region has no Cycling Road. Picked as the next piece from a card, 2026-12-31. **Changed (owner, 2027-01-01):** "let's move bike shop to second biggest city if no cycling road", because the biggest gets the Department Store.

**How it works** (Claude's design, `overworld/solver/bikeShop.js`):

- **Which town:** distance to a ramp counts in squares. Of two towns as close, the larger one has it. Without a Cycling Road, cities come before towns, then the one with more squares, and the second in that order has the shop. Where there is only one town, that one has it.
- **The building:** a small town gets Mauville's own shop in place of one of its houses. It keeps 9 tiles off the square's edges, as every tileset of its own does. A city uses one of the houses it already has, because its tileset leaves no room for Mauville's. So does a town where the shop finds no place.
- **The sign:** Emerald's signpost and its text stand by the door, on plain ground where nobody has to pass.
- **Inside:** Emerald's room, with Rydel, the helper and both handbooks. The player picks a Mach Bike or an Acro Bike and can swap later. Littleroot and Hoenn are gone from the text (`engine/bikeShop`).
- **The first door in a town that opens.** The Pokémon Center and the Mart followed the same day; the houses still don't.
- **Only on request:** a plan or fixture has a shop when it says `bikeShop`.

**Checked:** 10 of 10 small towns on two layouts got Mauville's shop. Three cities, one in each city look, got a house and a sign. [In the game](../cycling-road/bike-shop-in-the-game.png) (`tests/emu/bikeShopTest.py`) the sign was read, the Mach Bike taken and the shop left again, in [the town by the river](../cycling-road/bike-shop-town.png) and in a paved city.

**Approved by the owner (2026-12-31, "Merge it"):** Mauville's shop on plain grass with a dirt street in front (`bike-shop` in `approvedPairs.json`), which Emerald never shows.

### From the Forge (built 2027-01-01)

**Decided (owner):** "Read the Forge's real pick" (from a card, 2027-01-01): the solver builds the road the Forge export chose, bike shop included, instead of test maps.

**How it works** (Claude's design):

- **The export** now says which squares every route runs through, and after the picked road the next four in the Forge's order (`cyclingRoad.next`). An older export is refused with the advice to load it in the Forge and export it again.
- **Reading it (`overworld/solver/fromForge.js`):** land, towns, routes, landmarks and sea become the plan `fromPlan.js` takes. `--near N` keeps only the squares within N of the road, for a quick look.
- **Fitting the road (`cyclingPlan.js`):** the Forge doesn't know about streets and rivers inside a square. So the deck alone is tried on the solver's own ground: the whole road first, then ever shorter stretches down to 3 squares, each with the way below on one side or the other. Where no stretch fits, the next road has its turn. The solver's notes say what was built.
- **Bends at the ends come before houses, and length comes before bends.** With land above and below its squares, the deck used to keep 8 rows off both edges, and a bend needs every row that leaves. Now it keeps 4 rows off a neighbour that is drawn with General's tiles only, because such a neighbour can share the deck's tileset. Where towns still leave no room, the road goes straight down its ramp.
- **Trainers:** Emerald has five. A road with room for more has them spread over its length. An end in a crowded town may have none.
- **The bike shop:** where Mauville's building finds no place in a town on the road, one of the houses is the shop.
- **Dirt** below the deck comes from next door or not at all, so no loose patch is left at a map's edge.

**Checked:** the real Forge page made 11 regions, with real elevation and water and the bundled roads (OpenStreetMap's lanes can't be reached from the cloud box). The country round each road was solved with all gates passed.

| Region | Road | Squares built | Bends |
| --- | --- | --- | --- |
| Arlington | I-95 | 6 of 6 | none, towns in the way |
| Denver | I-70 | 11 of 11 | 2, and swings since Swings from west to east |
| Chicago | I-88 | 7 of 7 | 1 |
| San Francisco | I-680 | 5 of 5 | swings, north to south |
| Tampa Bay | I-4 | 5 of 5 | 2 |
| Atlanta | I-285 | 4 of 5 | 2 |
| Cascade | I-5, its second stretch | 4 of 4 | 2 |
| Wasatch | I-15 | 4 of 5 | none, towns in the way |
| Boston | I-90 | 3 of 4 | 1 |
| Phoenix | SR-202 | 3 of 3 | swings, north to south |
| Hampton Roads | I-264 | 3 of 3 | none, a town in the way |

In the game: [Denver's 11 squares](../cycling-road/from-the-forge-denver.png) were walked, ridden and timed, and a bike taken in the shop. So were [Arlington's 6](../cycling-road/from-the-forge-arlington.png).

**Not yet:**

- **Whole regions in one go.** Phoenix solved whole (71 squares). Arlington (94) and Wasatch (87) stopped at squares away from the road: landmarks without room and, in Wasatch, a gym.

### Round corners (built 2027-01-01)

**Decided (owner):** "Why are we keeping cycling roads as straight paths through the squares? Should we have them able to turn?" and, from a card, "Yes, after 3 straight squares": a road still qualifies by 3 straight squares, then follows its real highway round corners as far as it goes.

**How it works** (Claude's design):

- **In the Forge (`src/forge/cyclingRoad.js`):** a straight run that is long enough goes on from both its ends along the same road. It takes the longest way, and of two as long the one with fewer corners. It never comes back beside itself, and it doesn't go on along a lower class, because the score counts a road by its lowest. All its squares count for the length, which only breaks ties.
- **The corner** is one of Route 110's four bends, so no new tile was needed. From the bend the deck leaves over the square's upper or lower edge.
- **In legs (`deck.js`, `solver.js`):** the road is laid leg by leg, as the straight roads were. A corner's square belongs to the leg from west to east. Each leg goes on in the column where the one before it left off. Where the next leg has no room from there, the leg before it is laid another way, four times at most.
- **The way below** comes in outside a corner and goes out inside it, so it has to cross under the deck. Rows of trees run beneath the corner's way out, too. The rule of 1.5 times the ride holds for the whole road, so a short leg may be made up for by another.
- **In a town** the deck turns as well. The street stays on one side of it.
- **Stretches:** where not all of a road fits, a shorter stretch of it still needs 3 straight squares.

**Checked:** 17 of 17 seeds on ten open squares with all four kinds of corner (fixture `deckCorners`), [ride 391 steps, walk 669](../cycling-road/corners-all-four.png). Four roads of real regions, one of them drawn a second time: [Denver's I-70 west of the city](../cycling-road/corners-denver.png) (8 squares, 4 corners, a town in one of them), Arlington's I-97 (5 of 6 squares) and I-495 (5), and I-84 in the Cascade region (5). In the game both the ten squares and Denver's eight were walked, ridden and timed, and every step matched.

**Not yet:** a corner over water.

### Swings from west to east (built 2027-01-01)

**Decided (owner):** "Denver are Arlington look far too straight." So a road from west to east swings between its ends as one from north to south does.

**How it works** (Claude's design):

- **Where:** in squares of open land, once or twice in each. Over a town or a river the road stays straight, because nobody walks under a bend and houses need the room. It is back in its own row when it goes in.
- **How far:** 9 to 18 rows up or down. The shapes with the most bends are tried first, and one is taken only if the way below still winds to 1.5 times the ride. Otherwise the next has its turn, and last a road without swings.
- **Rows of trees** stand right beside a bend or well off it, and never under its curves, for which Emerald has no tile. Where one row alone makes the way below no longer, two in turn are tried, with their gaps at opposite ends.
- **Posts:** a bend of fewer than 12 rows had its own pair of posts on the floor of the road below it. Such a bend now has none. The tileset is the same. Two pairs of its tiles are new.

**Checked:** 25 of 25 seeds on the fixtures `deckRoute`, `deckMixed` and `deckCorners`. Seven roads of real regions: [Denver's I-70](../cycling-road/swings-denver.png) has 12 bends instead of 2 (ride 517 steps, walk 881), and [Arlington's I-95](../cycling-road/swings-arlington.png) swings on both sides of the river, where it had no bend. So do I-70 west of Denver and Arlington's I-495, which also turn corners. I-84 and I-5 in the Cascade region and Arlington's I-97 stay without swings: none fits there, or the way below would be too short. In the game Denver's eleven squares and the ten with four corners were walked, ridden and timed, and every step matched.

### Forks (built 2027-01-01)

**Decided (owner):** "Could we make it so the deck branches then comes back together?", without "such a long straight section". "Trainers on both forks, more on the shorter one though." Trees: "Can we get more creative with the tree clump shapes", and no "tree tops with no trees north of it".

**Not decided, built by Claude:**

- **Where:** a road from west to east parts in two once at most, over open land, and both ways are back together two or three squares later. Each way has at least two bends. Roads from north to south get no fork yet.
- **How long a road it takes:** about five open squares in a row. On four the way below never came to 1.5 times the ride, so such a road keeps its swings.
- **Trainers:** two on the shorter way, one on the longer, and none else in the squares of the fork. A Cycling Road still has five at most. All of them have to be beaten before the first timed ride, so both ways are ridden at least once. The timed ride itself may take either.
- **Choice of shape:** first the ones with the most bends and no stretch of more than 40 tiles without one, where there is a choice. Then roads without a fork, as before.
- **Trees:** twelve shapes (crescents, hooks, rings, diagonals and others), turned and mirrored, and small bumps along the edges of trees. They stand below every Cycling Road. None stands right under the deck unless the trees go on north of it.
- **Tiles:** nine more, all pieces of Route 110's deck in other shade or with other posts.

**Checked:** 20 of 20 seeds on the fixtures `deckFork` (six open squares), `deckRoute`, `deckMixed` and `deckCorners`, and seven roads of real regions. Only [Denver's I-70](../cycling-road/forks-denver.png) is long enough for a fork: ride 520 steps, walk 882. In the game it was walked, ridden past the trainers on both ways, and timed.

### The raised deck (designed 2026-12-29)

**Decided (owner):**

- **Who rides:** "Bikes only" (picked from options). Walkers are turned back on the ramps, and the bike can't be put away on the deck.
- **What is on it:** "Trainers and a timed ride" (picked from options).
- **The bike:** "Bike shop near the Cycling Road" (picked from options). It is free, in the town closest to a ramp, or in the second largest city where a region has no Cycling Road (the largest until 2027-01-01).
- **Shape:** "some bends like route 110".
- **Height:** higher than Emerald's. Why: "so that the player and large follow pokemon don't look strange going under."
- **Sandy path:** it needs new tiles or "a rule so that no path like that goes under".

**Proposed by Claude, accepted by the owner from the pictures ("this looks good!"):** [the deck with bends](../cycling-road/deck-with-bends.png) and [the two heights](../cycling-road/deck-low-and-high.png).

- **Two tiles higher than Emerald's.** The girder is followed by three shaded rows instead of one, and each ramp is two tiles longer. A Steelix (a 64x64 sprite) then fits whole below the girder; at Emerald's height little more than its tail shows.
- **The path rule:** a dirt path stops in the grass before the deck's shadow and starts again on the far side. Walkers cross on the grass, and no shaded dirt tiles are drawn.
- **Bends:** Route 110's own four corners. The walkway is 2 tiles wide going east or west and 3 going north or south.
- **Ramps** come down to the south, as both do on Route 110. The deck turns if the road runs another way.

**How it is drawn** (metatiles of the Mauville secondary, unless they are below 512):

- **On grass:** Route 110's corners stand over water. Put the grass tiles 2 and 3 in place of the water tiles 454 and 455, and the shaded grass tiles 402 and 386 in place of the shaded water 456 and 457.
- **East to west, top to bottom:** rail 754, walkway 762 and 770, rail 778, girder 786 with a post (781) every 6 tiles, then shaded grass 28.
- **North to south:** 741, 766, 742, with a post on both sides (816, 824, 832, 840 and 817, 825, 833, 841).
- **Corners, copied from Route 110's layout (rows, columns):** east to south 76 to 82, 24 to 30; north to east 74 to 80, 13 to 19; east to north 28 to 33, 25 to 31; south to east 29 to 34, 8 to 14.
- **New metatiles:** only the longer posts. They use Emerald's own 8x8 tiles: 709 and 710 for the middle, 725 and 726 for the foot, 723 and 724 for posts seen from the side.

**Over water (2026-12-29).** The owner asked for "small streams, bays, rivers, etc". Which squares it may cross is under Clear ground above. Below a deck over water squares the route is surfed.

Proposed by Claude; the river is approved as built (2026-12-30), the stream and the bay aren't built: [the deck over a stream, a river and a bay](../cycling-road/deck-over-water.png).

- **Art:** Emerald's own water, banks and posts. Shaded river water is tile 270, the dark edge of Emerald's ponds; shaded sea is 456 and 457. The sample needs about 32 metatiles beyond the dry deck's, and 9 of them need new 8x8 tiles where a bank meets a post or the girder. A bank's grass in the shade needs new 8x8 tiles too.
- **Shores:** plain ones, as on Route 110's islets: grass 1 beside the water, 2 south of it, 176 to 194 for rivers, 376, 377 and 392 to 410 for the sea. Route 110's white wall is "fine if we want it sometimes" (owner). 376 and 377 go only beside the top row of the land where the shore steps out; one tile higher they leave "a brown bar that mysteriously juts out into the water" (owner, on the first drafts).
- **Shadow:** one shape for the whole deck, in place of a strip per part (the owner: "Some of the shadows don't look right"). It is the deck's floor moved up to 3 tiles east and 5 south, less down a ramp. It holds over grass too, so it replaces the shading in the deck with bends.
- **Posts** may stand in water, as on Route 110, 6 tiles apart. A surfer passes between them.
- **Rivers below the deck:** walkers need a low bridge, but the wooden bridge is in Rustboro and the deck in Mauville, and a square holds one secondary. Proposal: a combined tileset with the planks added to the deck's (OW-11 allows combined secondaries). Whether they fit isn't checked.

**The way below (2026-12-29).** The owner: "ideally the cycling road should be easier to traverse than the path below it", by "water, road blocks, or windy rough areas". Proposed by Claude, accepted by the owner ("Add that"):

- **Winding, rough ground under the whole deck:** the path goes the long way round between trees, ledges, hills and tall grass.
- **Water only where it is real.** The way below gets no bridge there: it goes round, or over by Surf.
- **Road blocks only on shortcuts** (Cut, Rock Smash, Strength). Nobody needs one to get through.
- **On foot all the way,** except where the road crosses all-water squares.
- **Gate:** the shortest way below is at least 1.5 times as long as the deck. The number is a starting guess, to tune by eye.

**For the build, from the engine's code:** `FLAG_SYS_CYCLING_ROAD` keeps the player on the bike. The timed ride's code is there, but Emerald starts it in the gatehouses, so ours starts and ends on the ramps.

**Checked:** pictures only, not in the game. Walking under the deck, and riding across the edge between two maps on it, still need a test. Follower Pokémon are off in the engine; the owner said "no need to test followers right now".

**Towns the deck runs through:** a town square has a secondary of its own, and the deck needs Mauville's. Such a town needs a combined tileset, or Mauville's look. How the deck and its ramps fit between the houses isn't designed.

**Open (for the build):** nothing left of this list; where the trainers stand and what the timed ride gives are under Trainers and the timed ride above.

## Open

- Town count above 16: add MAPSECs, reuse unused Kanto sections, or cap at 16. **Decided 2026-12-15: 16 towns (PL-15).**
- Approve the biome → tileset table. **Decided 2026-12-18 (OW-10); forest and mangrove rows measured in O4.** Rows decided 2026-12-20: forest Petalburg, mangrove Mossdeep (› O4 metatile knowledge base).
- Which community GBA tile packs to use, and their credit terms. **Decided 2026-12-18 (OW-12).**
- Biome-combo secondaries and the incompatible-look fallback rule: approve. **Decided 2026-12-18 (OW-11); 15% is a placeholder.**
- Review the prototype implementation choices above (proto-1 and proto-2). **Superseded by the approved architecture (2026-12-05).**
- 80% off-path target: off-path content alone doesn't reach it (median ~71%). Options: narrower paths in open land, fewer waypoints, or count wild squares' unmarked trails as off-path. **Superseded: step 4 measured 88 to 89% off path; the approved architecture replaced the target.**
- Verify NDVI loads on the live site (Salt Lake / Arlington).
- ROM size budget: needs a real build to measure. **Measured 2026-12-27 (mechanics › ROM size budget).**
