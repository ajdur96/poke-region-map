# Pokémon Region Forge: Master Plan

_Draft by Claude, 2026-12-14, updated 2026-12-15 with prior art, for the owner's review. Decisions are cited by ID from the [decision register](decisions/README.md); the logs in `docs/decisions/` hold the full wording and reasons. Other projects and techniques are cited by name from [prior art](prior-art.md)._

## 1. Vision and v1

Pick a real place on Earth and get a pokeemerald-expansion ROM hack region built from it: routes on real roads, real place names, and wild Pokémon chosen from real environmental data. The game teaches ecology, geography and local history to kids, aimed at middle school, and should still be fun for adults (story › Audience, ME-01).

**v1 has two gates (PL-01).**

- **v1a, a playable region.** *Proposed:* Arlington (the slice region in EN-16), playable from a new game to Champion: the tutorial, eight habitat gyms, the missions that carry the story (ST-06), calibrated wild encounters, and the dungeons the region gets. It is built by the same pipeline the public tool uses. Changes go through the Forge's editor, never into the ROM by hand, so v1a also proves the tool. Which missions are required to reach the League is still open (story › Open), so N1 settles the v1a mission list.
- **v1b, the public tool.** *Proposed:* anyone forges any region in the browser (OW-07) and downloads a package that builds a ROM on a clean checkout of the pinned engine (EN-01). It is validated on the encounters test areas (Arlington, Salt Lake, Amazon, Sahara, Scottish Highlands, Hawaii, Antarctica, plus the synthetic cases), with licences and credits in order.
- **Carryover trilogy (PL-17, Decided 2026-12-21).** A Champion save carries into a second and third region (decisions/carryover.md). It is its own track after v1a, parallel to v1b, and does not gate v1b. Only the save stamp (K1) is part of v1a, so Arlington saves can carry forward.
- **Not in v1** *(Proposed)*: the long-run subjects (story › Ideas being workshopped, "NOT version 1.0"), seasons (parked), and the undecided gimmicks such as Mega, Z-Moves and Dynamax (mechanics › Open).

## 2. Principles

1. **Playable spine first.** A phase earns its place by moving a region closer to booting and playing (EN-16, PL-04).
2. **The feel of the place over the real geography** (OW-04).
3. **Every variable earns its place** (EN-15). New layers come only when validation shows a need (handoff, game plan item 6).
4. **Zero illegal output, no repair passes.** Invalid output is regenerated or rejected (OA-01, OW-06).
5. **Deterministic and reproducible.** The same seed, model and data versions always rebuild the same region (EN-03).
6. **Derived data only,** and a new data source only after the owner approves it (EN-13, XW-02).
7. **Numbers guide, the owner's eye decides** (OA-03).
8. **Report ambiguity with a proposal; never choose silently** (overworld-architecture › Rules for the implementer).
9. **Borrow proven techniques before inventing new ones,** and reuse code only where its licence allows (PL-11, [prior art](prior-art.md)).

## 3. Code structure

**Why it has to change.** The Forge is one 4,944-line page: about 210 functions in one script, with a global `state` touched on 413 lines. The demo is built by string edits to that page (`tools/build_demo.py`). The overworld's `generate()` runs about 1,150 lines. Two sessions push to `main`, and a commit has already broken the build (a comment swallowed a line; fixed in `defd247`, overworld log).

**Target layout.** Live URLs stay where they are (`regionMapForge.html`, `starters/`, `pyramid/`).

```
regionMapForge.html     page shell: markup and CSS only
demo/index.html         the same modules with an offline config
src/
  core/                 rng streams, store (state + undo), events, geo maths, schema ids
  forge/                framing, fetchers, terrain, towns, routes, landmarks, naming, editor, io
  render/               town map styles, themes, animation, posters
  overworld/            plan/ (masses, routes, levels, validator), atlas/, solver/, audit/, legacy/ (frozen)
  carryover/            save reader, bake step for the next region (docs/specs/save-carryover.md)
  progression/          gating graph (badges, HMs, story events) and the completability checker
  encounters/           zones, fit, select, slots, levels, dungeons, safari
  export/pokeemerald/   region map, MAPSECs, wild encounters, layouts, map.json, connections, manifest, budgets
  ui/                   tabs: map, overworld, dex, sources
data/                   runtime bundles as JSON, plus manifest.json (inputs, versions, licences)
engine/                 custom C and patches the harness applies to the pinned engine
tools/                  Python by pipeline: region/, profiles/, zones/, overworld/, export/
tests/                  node:test files, fixtures/, gallery/, emu/ (headless mGBA walks)
docs/                   MASTER_PLAN.md, prior-art.md, decisions/, handoffs/, sessions/, story/, methodology/, reports
starters/, pyramid/     companion apps, unchanged inside
```

**Rules**

- **Pure core.** Nothing in `src/` touches the DOM except `render/` and `ui/`, so every generator runs in Node and in CI.
- **Stage contracts.** Each stage reads and writes versioned JSON: region → plan → maps → tables → export package. The zones export (`regionMapForge-zones/1`) already works this way.
- **ES modules, no build step.** GitHub Pages serves them as they are, and Node 22 runs the same files with the built-in `node --test`.
- **One section, one folder.** A session works inside its section's folder; changes to `core/` go in their own commit.
- **Size triggers.** A file over about 800 lines or a function over about 150 gets split the next time it is touched.
- **Generated data loads with its tab,** not as JavaScript globals at page load.
- **camelCase everywhere,** Python tools included.

**Migration: strangle, never rewrite.**

1. Turn the code that is already pure (`encounters/`, `overworld/`) into ES modules, with its tests under `node --test` (F2).
2. **Extract what you touch.** A session that edits part of `regionMapForge.html` first moves that part into `src/` with a test, in a commit that changes no behaviour, then makes its change (F3).
3. Once fetchers and rendering are modules, the demo becomes an entry point and `build_demo.py` retires (F5).

The gallery and the tests guard every move.

## 4. Sections and phases

**Sizes** are relative: S ≈ 2 work sessions, M ≈ 5, L ≈ 10, XL ≈ 20. They are T-shirt sizes, not estimates, and get replaced by measured counts as phases finish. Phases marked **v1b** start after v1a.

### F. Foundation
_Now: F1 done 2026-12-15 (CI runs every Node test, MIT LICENSE, NOTICE, README fixed); the `ow-legacy-freeze` tag is pushed from the owner's machine; next is X1._

| Phase | Size | Needs | Done when |
|---|---|---|---|
| F1 Docs, CI, licence | S | none | CI runs every Node test on each push; LICENSE and NOTICE in place; README fixed (§7) |
| F2 ES modules for the pure code | M | F1 | `encounters/` and `overworld/` load as modules in the browser and Node; tests under `node --test` |
| F3 Split the Forge (rolling) | L | F2 | `regionMapForge.html` is a shell; done piece by piece beside other phases |
| F4 Lazy data, payload budget (v1b) | M | F3, v1a | bundles load per tab; the Map tab's first load stays under an agreed size |
| F5 Demo as an entry point | S | F3 | the demo runs on `src/` with an offline config |

### X. ROM export and build
_Now: X1, X2, X3 merged Dec 18 (harness, Route 101 round trip walked, Forge encounter tables in the ROM with time of day checked in CI); Dec 21: a Forge Town Map in the ROM, opened from the PokéNav and compared with the export in CI, the last M1 box; X4 built (PR 14, Account A, Dec 21): a solver-made 3×3 region exports as nine connected maps, walked across all 16 seam crossings in CI; X7 delivery spike built Dec 21: one build, then Route 101 written into the ROM's data block with no recompiling, walked in CI; PL-08 decided Dec 21: engine built once, regions written in as data (X8); X8 built Dec 22: scripts, events and warps, headers, connections, new maps and layouts, wild tables, the Town Map, Fly and heal locations written into a built ROM and played in CI; next, X5 once O8a is done._

| Phase | Size | Needs | Done when |
|---|---|---|---|
| X1 Build harness | M | F1 | one script checks out the pinned engine, applies a Forge package, builds and reports; a budget checker covers MAPSECs, map groups and numbers, map data size and tileset limits (overworld › Engine facts); CI builds a ROM from a committed fixture package and a headless emulator boots it and walks scripted steps |
| X2 Prove map export (overworld step 3, Milestone A) | M | X1 | a vanilla route round-trips through our exporter and walks in game: block data (metatile, collision, elevation), headers, map.json, border |
| X3 Encounter slice | S | X1 | the apply script installs `wild_encounters.json` with per-table rates and the manifest (EN-03); time-of-day encounters switched on and seen in game |
| X4 Connected maps (Milestone B) | M | X2, O6 | generated 2×2, then 3×3 maps connect, seams draw right, the player walks across |
| X7 Delivery spike | S | X2 | one map loads from a data block through engine hooks in a harness-built ROM; the result settles PL-08 at the Hub review right after X7 |
| X8 Region data system | L | X7 | the engine loads a region from the data block with no recompiling, in this order: scripts first (one sign, one trainer), then events and warps, headers, connections, new maps and layouts, wild tables (PL-09), Town Map, Fly and heal locations; each step checked in the emulator in CI |
| X5 Whole-region package | L | O8a, R1, X8 | every square written into the ROM as data (PL-08, PL-18), with connections, warps, heal locations, Fly, MAPSECs and the Pokédex area map |
| X6 Public package (v1b) | M | X5, F4 | in the browser, the player loads their own Emerald and gets a finished ROM, with clear errors; the engine reaches the page as a BPS patch (the ROM is past the 16 MB IPS limit); a region file carries the Forge and engine versions, warns when they differ, and is tested to make the same ROM again (PL-19) |

**Draws on:** Roguémon's engine glue (X2, X4, X5, X7); PokéBacon's headless mGBA driver and capacity review (X1), decomp reader (X2) and WebAssembly build (X6); Porygion (X5).

**Decisions needed:** none open (PL-08 decided 2026-12-21).

### O. Overworld (order of work: OA-05)
_Now: O4, O5, O6 and X4 merged; O7 built (checkers, Porymap flags, edges and corners solved against the border block): the 3×3 passes every checker and walks in game; the owner approved it at the check-in (PR 30); O8a started Dec 22: forest, rivers and bridges built (PR 33), walked in game; towns built with streets that end at doors, walked in game; rivers run on past the region's edge; cities of several squares planned as one place (`cityPlan.js`, Dec 24), their own tilesets next; sheer cliffs that only Rock Climb gets up, on the steepest real ground, built Dec 29 and climbed in game._

| Phase | Size | Needs | Done when |
|---|---|---|---|
| O4 Metatile knowledge base | M | X2 | four-way adjacency, structural patterns, attributes and tileset pairings extracted from the source, none invented; each edge set named by its scheme (16-tile, 47-tile or rule-based); which secondary vanilla routes use for forest and for mangrove (OW-10); whether the engine already has sideways stairs (OW-12) |
| O5 Feature Atlas: grassland | L | O4 | 15 to 30 grassland structures, every hard stamp validated; candidates mined by clustering Emerald map chunks, then chosen by the owner; owner check-in |
| O5x Solver spike, optional | S | O4 | one hard piece (feature placement in a square) written for an answer set solver in the browser; kept only if it beats hand-written code |
| O6 Solver: one square and a neighbour | L | O5 | built to PL-07; all hard gates pass with zero illegal pairs; owner check-in |
| O7 In-game test | M | O6, X4 | a solver-made 3×3 window walks in game; checkers cover completability, seams, split trees and tile polish; flags shown in Porymap for review; owner check-in |
| O8a Expand for v1a | XL | O7 | everything Arlington's squares need: forest, rivers and bridges, towns (street rules: square corners, every street ends at a door), borders and scenery, landmarks (OW-08) |
| O8c Re-solve around edits | M | O6 | an edit in the Forge re-solves only the cells around it, and the result passes every gate |
| O8b Expand for v1b | XL | v1a | other biomes, special tilesets, FRLG |
| O9 Scoring and scale (v1b) | L | O8b | the visual judge (overworld › Step 7, Dec 4), large seed tests, the browser time budget |

**Draws on:** DeBroglie, modifying in blocks, N-WFC, POMS, chiseled paths and path-sketch WFC (O6); hierarchical Markov chains and Roguémon's stamps (O5); tileset classification (O4); Roguémon's checkers, PokéBacon's region checks and Porymap scripting (O7); Editable WFC (O8c); Overwander's town rules (O8a).

**Decisions needed:** the forest and mangrove rows of the biome to tileset table, from O4's measurement (OW-10). Settled: solver design (PL-07), town count (PL-15), FRLG and Emerald seams (OW-09), the tileset table (OW-10), combo secondaries (OW-11), new art sources (OW-12).

### E. Wild encounters
_Now: E1 harness built (`encounters/validate.js`, PR 3, Account B); Cascade and synthetic baselines done; Arlington, Salt Lake, Bitterroot wait on the owner's exports. E2 calibration next._

| Phase | Size | Needs | Done when |
|---|---|---|---|
| E1 Validation harness | M | none | a script over exported zone files reports the handoff's metrics for Arlington, Salt Lake, Cascade, Bitterroot and the synthetic cases |
| E2 Calibration | L | E1 | every placeholder settled one at a time and tagged (EN-14); watch items closed |
| E3 Extra layers, only if E2 shows a need | M | E2 | salinity, edge and interior, connectivity, each justified by a harness result |
| E4 Encounter rate, Q4 (v1b) | S | E2, v1a | per-table rates from vegetation and the Sparse to Frequent slider |

**Decisions needed:** the crosswalk's status (conflict 6).

### D. Dungeons
_Now: placement plan B and dungeon encounters built. Floors behind doors (D4): caves, sea caves and mines merged; ice caves, volcanoes, deep forests, ruins, cemeteries, sewers, power plants, swamps, mansions, towers, shipwrecks, dive spots, trick houses and landfills built 2026-12-24, walked in game, the ruins in the games' own three looks, the power plants in two, with buttons and bars; every kind has its floors now. Victory Road and the League designed 2026-12-27 (dungeons › Victory Road and the League), not built._

| Phase | Size | Needs | Done when |
|---|---|---|---|
| D1 Cave looks | S | none | contact sheet rendered; the looks table confirmed, which sets the cave count (DU-04) |
| D2 Reviews and a real-region test | S | E1 | Gen 6 to 9 cave organism tags and Gen 5 to 9 object rows reviewed; placement checked on owner regions |
| D3 Calibration | M | D2 | gates, λ, darkness, depth danger and overlap tuned with the E1 harness |
| D4 Dungeon maps | L | O8a | interiors for Arlington's dungeons, built in ordered steps through the same solver and gates; multi-floor ways in and out on separate ladders |
| D5 Plan C, sewer and landfill (v1b) | M | v1a | story ladders, legendary sites and the special kinds |
| D6 Puzzle rooms (v1b, if PL-10 says yes) | M | D4, v1a | rooms built solution first from mechanics Emerald already has (Strength, Rock Smash, cracked floor, thin ice, rotating gates, barriers), kept only when a state search finds no stuck state |

**Draws on:** PMDO's step list and dungeon-mystery (D4); Roguémon's dungeon kinds and rooms cut from Hoenn maps (D4); Overwander's puzzle generator, stuck search and puzzle survey (D6).

**Decisions needed:** whether dungeons get puzzle rooms (PL-10).

### S. Safari Zone
_Now: areas, pools and stages built; no tables per stage yet._

| Phase | Size | Needs | Done when |
|---|---|---|---|
| S1 Concept questions | S | none | the starters, home region and area count questions settled (safari › Open) |
| S2 Tables per area and stage | M | S1, E2 | encounter tables generated for every area and stage |
| S3 Safari maps | M | O8a, C5 | areas built as maps; tables swap by stage in game |

### R. Forge core
_Now: region map, editor and Town Map export are mature. R1 done Dec 22 (PR 20): 24 landmark names, nine borrowed from Kanto, checked in game; 16 towns in every region, short ones filled by moving, borrowing names, then floating; cities of 1, 2, 3, 4 or 6 squares by footprint and population done Dec 24 (PR 47), their ROM maps are section O's; next is F2._

| Phase | Size | Needs | Done when |
|---|---|---|---|
| R1 Slot budgets | S | none | the exporter takes 24 landmarks with borrowed Kanto names, leaving `MAPSEC_SAFARI_ZONE` for the Safari Zone (PL-20); a borrowed name is checked on the in-game Town Map; the Forge makes exactly 16 towns (PL-15), with the owner deciding what fills a region that comes up short; routes stay within 34 slots; every demo seed 1 to 12 exports |
| R2 Game layout inputs | S | N1 | start town (the Surf gym town), random gym towns and the Safari site set in the Forge |
| R3 Input hardening (v1b) | M | v1a | *Proposed:* land cover read as raw classes rather than by colour, water from geometry rather than map tile colours, and the OpenStreetMap tile policy checked; same data sources |

**Draws on:** Arnis's per-element OSM processing (R3).

### C. Custom C and engine config
_Now: C1 done (PR 49); C2 done (PR 54), its badge unlocks replaced by habitat restoration (encounters › Stage 7; every map's before and after tables are in the game, switched a portion at a time by one flag per task spot; the 25 restoration tasks that set those flags are designed in `docs/specs/restoration-tasks.md`; the first, depaving, plays from start to end on a test map, not yet placed in a region); C3 to C5 not started; the designs live in the story, mechanics and encounters logs. Engine C is on X8 (section X): scripts, events, warps, headers, connections, new maps and layouts, wild tables, the Town Map, Fly and heal locations all load from data._

| Phase | Size | Needs | Done when |
|---|---|---|---|
| C1 Config pass | S | X1 | Rock Climb, the repeat pop-up, mud as `MB_NO_RUNNING` and the `FREE_*` choices set (mechanics › Open) |
| C2 Levels, unlocks, evolution roll | L | X3 | EN-09 and EN-10 and the evolution roll working in game, as one work item, through runtime hooks over one static table per zone (PL-09) |
| C3 Gyms and HMs | L | C1, N1 | habitat gyms, the one-Pokémon gauntlet, the field move for the winner, single-use HM items, HM compatibility, trade evolutions (conflict 8) |
| C4 Missions engine | L | C1, N1 | Field Notes, Match Call delivery, the objective library, the follower NPC; finishing a mission or Field Notes entry sets its carryover bit (K2) |
| C5 Rewards and guards | M | C3 | earned Pokémon followers, soft-lock guards backed by N7's checker, Safari stage swaps through the same hooks as C2 |

**Draws on:** Roguémon's wild-table hooks (C2, C5).

### N. Story and missions
_Now: N1 part 1 decided 2026-12-22 (ST-11 to ST-19, EN-18); gym leaders for all nine generations decided (ST-20); the event list waits on the owner's region 1 outline; no code._

| Phase | Size | Needs | Done when |
|---|---|---|---|
| N1 v1a design decisions | M | none | the story › Open items v1a needs: realignment, start-town exits, a Surf-capable Pokémon before the first gym, soft-lock guard, gym fallback trigger, the v1a mission list |
| N7 Progression graph | M | R2, N1 | the gating graph (badges, HMs, story events) is generated before the maps; a checker proves every place opens in badge order with no soft-lock, on the graph now and on real maps from M4, across many seeds |
| N2 Story locations in the Forge | M | N7, D2 | ladders run on real features; every event placed or given its fallback (ST-08) |
| N3 Write the v1a missions | L | N1 | a sheet per mission (objectives, both dialogue layers, Birch's check, real-data check, fallback) that needs no map; the owner decides who writes the dialogue |
| N4 Tutorial and first mission in game | L | N3, C4, O8a | both playable in Arlington |
| N5 The other v1a missions in game | L | N4 | every mission on the v1a list playable |
| N6 Local history text | M | N2 | the Wikidata template for signs, as templates with slots for region facts |

**Draws on:** cyclic generation and constraint graph grammars, Roguémon's `check_seeds.py` and Overwander's stuck search (N7); Roguémon's text engine (N6).

### P. Data pipelines and reviews
_Now: builders work; several runs happen only on the owner's machine._

| Phase | Size | Needs | Done when |
|---|---|---|---|
| P1 Rebuild and provenance | M | F2 | one command rebuilds every runtime bundle; `data/manifest.json` lists inputs, versions, licences and which runs are the owner's |
| P2 Owner review queue (rolling) | M | none | low-confidence habitats, the Gen 6 to 9 tag sheet, the medium-confidence contradictions (Dec 10), form habitats, the crosswalk |
| P3 Form spawns | S | P2 | Scarlet/Violet spawns refine the 15 forms that have them |

### A. Companion apps and release
| Phase | Size | Needs | Done when |
|---|---|---|---|
| A1 Starter questions | S | E2 | the homogeneity measure settled (families vs species decided: EN-17) |
| A2 Pyramid and Safari | S | S2 | Safari families in the pyramid; Safari settings in share links |
| A3 Methodology and credits | M | E2 | the Sources tab write-up; credits for every data source, all art and every borrowed technique |
| A4 Release checks (v1b) | M | X6, R3, O9 | licences, tile policy, load time on a phone, docs |

### K. Carryover (PL-17)
_Now: decisions logged (CO-01 to CO-05) and the spec written (docs/specs/save-carryover.md); no code._

K1 is part of v1a. K3 to K6 run in the side slot after v1a, parallel to v1b.

| Phase | Size | Needs | Done when |
|---|---|---|---|
| K1 Save stamp | S | C1, X1 | `CarryoverSave` is in SaveBlock3, New Game writes it, and the generated layout manifest and its CI guard exist |
| K2 Registries | S | N1, N3 | missions, Field Notes, professors and teams have stable IDs; finishing a mission sets its bit (through C4) |
| K3 Save reader | M | K1, F2 | the JavaScript reader passes the synthetic saves and one real CI save |
| K4 Bake the next region | M | K3, X5, E2 | frame overlap check (`frameBounds()` pulled out of the map view), generation lock, soft bias, carried missions with the Safari Zone or dungeon fallback, the egg, and the new blob |
| K5 Regions 2 and 3 content | L | K4, N5 | new professors and teams, region 2 and 3 openings, the egg hatching after the tutorial, the badge trophy case and the lifetime Dex screen |
| K6 Breeding desk | M | K5, S3 | last-stretch unlocks and ambassador animals in the Safari Zone |

## 5. Roadmap

The axis counts work sessions from the start. Bars only run side by side if parallel sessions do, and **the owner's review time is the real limit**, so read the chart for order, not for dates. The red bars are the critical path.

```mermaid
gantt
    title Roadmap in work sessions (sizes S 2, M 5, L 10, XL 20)
    dateFormat YYYY-MM-DD
    axisFormat %j
    %% Dummy start: 2000-01-01 is session 1. Only lengths and order mean anything.
    section Foundation
    F1 Docs, CI, licence             :crit, f1, 2000-01-01, 2d
    F2 ES modules                    :f2, after f1, 5d
    F3 Split the Forge (rolling)     :f3, after f2, 10d
    F5 Demo entry point              :f5, after f3, 2d
    section Overworld
    O4 Metatile knowledge base       :crit, o4, after x2, 5d
    O5 Feature Atlas grassland       :crit, o5, after o4, 10d
    O5x Solver spike (optional)      :o5x, after o4, 2d
    O6 Solver first squares          :crit, o6, after o5, 10d
    X4 Connected maps                :crit, x4, after x2 o6, 5d
    O7 In-game test                  :crit, o7, after o6 x4, 5d
    O8a Expand for v1a               :crit, o8a, after o7, 20d
    O8c Re-solve around edits        :o8c, after o6, 5d
    section ROM export
    X1 Build harness                 :crit, x1, after f1, 5d
    X2 Prove map export              :crit, x2, after x1, 5d
    X3 Encounter slice               :x3, after x1, 2d
    X7 Delivery spike                :x7, after x2, 2d
    X8 Region data system            :x8, after x7, 10d
    X5 Whole-region package          :x5, after o8a r1 x8, 10d
    section Encounters
    E1 Validation harness            :e1, 2000-01-01, 5d
    E2 Calibration                   :e2, after e1, 10d
    E3 Extra layers if needed        :e3, after e2, 5d
    section Dungeons
    D1 Cave looks                    :d1, 2000-01-01, 2d
    D2 Reviews and real regions      :d2, after e1, 2d
    D3 Calibration                   :d3, after d2, 5d
    D4 Dungeon maps                  :d4, after o8a, 10d
    section Custom C
    C1 Config pass                   :c1, after x1, 2d
    C2 Levels and unlocks            :c2, after x3, 10d
    C3 Gyms and HMs                  :c3, after c1 n1, 10d
    C4 Missions engine               :c4, after c1 n1, 10d
    C5 Rewards and guards            :c5, after c3, 5d
    section Safari
    S1 Concept questions             :s1, 2000-01-01, 2d
    S2 Tables per stage              :s2, after s1 e2, 5d
    S3 Safari maps                   :s3, after o8a c5, 5d
    section Forge core
    R1 Slot budgets                  :r1, 2000-01-01, 2d
    R2 Game layout inputs            :r2, after n1, 2d
    section Story
    N1 v1a design decisions          :n1, 2000-01-01, 5d
    N7 Progression graph             :n7, after r2 n1, 5d
    N2 Story locations               :n2, after n7 d2, 5d
    N3 Write the missions            :n3, after n1, 10d
    N4 Tutorial and first mission    :crit, n4, after n3 c4 o8a, 10d
    N5 Other v1a missions            :crit, n5, after n4, 10d
    N6 Local history text            :n6, after n2, 5d
    section Data and apps
    P1 Rebuild and provenance        :p1, after f2, 5d
    P2 Owner review queue            :p2, 2000-01-01, 5d
    P3 Form spawns                   :p3, after p2, 2d
    A1 Starter questions             :a1, after e2, 2d
    A2 Pyramid and Safari            :a2, after s2, 2d
    A3 Methodology and credits       :a3, after e2, 5d
    section Carryover
    K1 Save stamp                    :crit, k1, after c1 x1, 2d
    K2 Registries                    :k2, after n1 n3, 2d
    K3 Save reader                   :k3, after k1 f2, 5d
    K4 Bake the next region          :k4, after k3 x5 e2, 5d
    K5 Regions 2 and 3 content       :k5, after k4 n5, 10d
    K6 Breeding desk                 :k6, after k5 s3, 5d
    section Milestones
    M0 Foundation                    :milestone, m0, after f2 x1, 0d
    M1 First boot                    :crit, milestone, m1, after x2 x3, 0d
    M2 Encounters calibrated         :milestone, m2, after e2, 0d
    M3 Generated maps walk           :crit, milestone, m3, after o7, 0d
    M4 Arlington walkable            :milestone, m4, after x5 d4, 0d
    M5 Systems ready                 :milestone, m5, after c2 c4 c5, 0d
    M6 v1a playable Arlington        :crit, milestone, m6, after n5 m4 s3 e2 n6 o8c n7 k1, 0d
    section v1b
    O8b Expand for v1b               :crit, o8b, after m6, 20d
    O9 Scoring and scale             :crit, o9, after o8b, 10d
    F4 Lazy data                     :f4, after f3 m6, 5d
    R3 Input hardening               :r3, after m6, 5d
    D5 Plan C and special kinds      :d5, after m6, 5d
    D6 Puzzle rooms if chosen        :d6, after d4 m6, 5d
    E4 Encounter rate                :e4, after e2 m6, 2d
    X6 Public package                :x6, after x5 f4, 5d
    A4 Release checks                :crit, a4, after x6 r3 o9, 5d
    M7 v1b public tool               :crit, milestone, m7, after a4, 0d
    M8 Second region                 :milestone, m8, after k5, 0d
    M9 Trilogy                       :milestone, m9, after k6, 0d
```

**Start here.** **F1** first: it is two sessions, and everything after it leans on CI. **E1** can run beside it from day one (the validation harness the encounters session was about to build), and **X1**, the build harness that leads to M1, follows F1. N1, D1, S1, R1 and P2 are mostly owner decisions and reviews that can fill gaps between sessions.

## 6. Milestones

| Milestone | Gate |
|---|---|
| **M0 Foundation** | CI is green on every push; decisions live in the repo; the build harness runs |
| **M1 First boot** | Oak's Parcel: a harness-built ROM boots; a round-tripped vanilla route walks; the Forge's Town Map and encounter tables show in game at the right time of day; the budget report is clean; CI repeats the boot and walk in a headless emulator |
| **M2 Encounters calibrated** | harness metrics in agreed ranges on the owner's regions and the synthetic cases; every placeholder tagged |
| **M3 Generated maps walk** | a solver-made 3×3 window with zero illegal pairs, walked in game |
| **M4 Arlington walkable** | every square and the dungeons it needs, connected, with Fly and heal locations |
| **M5 Systems ready** | levels, unlocks, gyms and the missions engine working on test maps |
| **M6 v1a: playable Arlington** | the progression checker passes; new game to Champion with no blockers, played through by the owner; an Arlington save holds a valid carryover stamp, checked by the reader in CI |
| **M7 v1b: public tool** | the test areas forge and build from a clean checkout; credits complete; usable on a phone |
| **M8 Second region** | an Arlington Champion save forges a region 2 ROM that doesn't overlap, with the egg, the carried missions and the lifetime Dex, played through the tutorial |
| **M9 Trilogy** | region 3 plays to Champion and the breeding desk is open |

## 7. Fix now

1. **Make the repo the record.** Review and push this folder (PL-05). Point the Claude Project docs and the handoff rule "every decision goes in `claude/wild-encounters-decisions.md`" to `docs/decisions/`. **Done 2026-12-15 (PL-05).**
2. **Resolve the eight conflicts** in [the register](decisions/README.md#conflicts-and-gaps). Most are one-line marks in a log, each needing your permission. **Done 2026-12-15 (Hub kickoff).**
3. **Add CI** that runs every Node test on each push (GitHub Actions, free for public repos).
4. **Add LICENSE and NOTICE:** your choice of code licence; the CC BY-NC-SA notice for the Bulbapedia-derived data, which keeps the tool non-commercial (XW-02); credit for the Nintendo and Game Freak art taken from the decomp; data credits.
5. **Fix the README:** its Status says the next step is the export, which exists; the overworld row still says abstract tile classes, though real tiles have drawn since Nov 27; `pyramid/README.md` links the old repo URL.
6. **Push the legacy tag.** `ow-legacy-freeze` exists only locally (overworld › Replan step 1). **Owner allowed 2026-12-15: F1 tags `9353055` and pushes it.**
7. **Count sessions per phase** from now on, so the Gantt sizes become real numbers.
8. **Ask before borrowing code.** Roguémon and PokéBacon have no licence. If you want their code rather than their ideas, ask the authors (Roguémon's Discord, PokéBacon's issues) and note the answer in [prior art](prior-art.md).

## 8. Pitfalls

Each of these has already happened once in the logs. The guards are the Repels.

| Pitfall | Seen in | Guard |
|---|---|---|
| **Realism ahead of the spine** | EN-16 put the ROM slice first; the layers came first and no ROM has been built | PL-04 and the milestone gates |
| **Small patches** | named by the owner on Dec 5 (overworld › Replan) | OA-01: regenerate, never patch |
| **Metrics that disagree with the eye** | 1.19% illegal pairs from a small synthetic region while screenshots were full of problems (Dec 5) | judge on real fixtures and by eye; in-sample yardsticks are floors |
| **Tuning on fictional regions** | the demo has fictional elevation and no CHELSA (handoff › Gotchas) | calibrate on the owner's exports |
| **Several knobs at once** | | EN-14: one value, same seed |
| **Engine facts assumed, not tested** | MAPSEC sharing, map budgets and ROM size still marked "verify" | M1 and the budget checker |
| **Parallel sessions in one file** | two sessions push to `main`; a swallowed line broke the build (fixed in `defd247`) | §3 folders, CI, branches (§9) |
| **Superseded decisions left unmarked** | conflicts 3 to 5 | supersede in place |
| **Silent choices** | | report ambiguity with a proposal |
| **Licence creep** | | EN-13 |
| **Owner review as the hidden bottleneck** | many items marked "owner to review" | WIP limit, one queue (P2) |
| **Borrowing everything at once** | five projects and a dozen techniques on the prior-art list | each enters through one phase, and a spike decides when it's unproven (O5x, X7) |
| **Licence contamination** | GPL code (dungeon-mystery, PokeWorldGen-Qt) and unlicensed repos on the list | PL-11 |

## 9. Working agreements (PL-06, Decided 2026-12-15)

- **Starting a session:** follow [docs/sessions/RULES.md](sessions/RULES.md) and the session's own file; one phase per chat.
- **WIP limit:** one critical-path phase at a time; multiple side phases allowed; reviews wait in the P2 queue.
- **Sessions:** eight specialised sessions, each with its prompt in [docs/sessions/](sessions/README.md) (PL-13).
- **Branches:** one short-lived branch per session, merged to `main` when the tests pass and CI is green (PL-12).
- **A phase is done when** its "done when" holds, its tests exist, its decisions are logged, this plan's status line is updated and its session count is recorded.
- **Test layers:** unit tests, the overworld gallery, the encounters harness, the plan validator, the progression checker, the CI ROM build with a headless emulator walk, Porymap overlays for review, and the owner's playtest.
- **Borrowing:** PL-11; every borrowed idea or file is listed in [prior art](prior-art.md).
- **Calibration:** EN-14, with a before and after table in the section's log.
- **Decisions:** the conventions in [decisions/README.md](decisions/README.md).
- **Handoffs:** `docs/handoffs/YYYY-MM-DD-<session>.md` at the end of every chat (RULES › Handoff).
- **Check-ins:** before heavy overworld stages (OA-05) and before any new data source (EN-13).
