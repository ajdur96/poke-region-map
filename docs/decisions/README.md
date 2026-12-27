# Decisions

This folder is the project's record of what was decided and why. The [master plan](../MASTER_PLAN.md) says what happens next and points here by ID.

## Files

The logs were copied here word for word on 2026-12-14. Nothing in them was edited.

| File | Covers | Copied from |
|---|---|---|
| [encounters.md](encounters.md) | Wild encounters: profiles, zones, the four questions, levels, export, validation | `claude/wild-encounters-decisions.md` |
| [habitat-crosswalk.md](habitat-crosswalk.md) | Habitat labels (Scarlet/Violet, FRLG) to land cover | `claude/habitat-landcover-crosswalk.md` |
| [overworld.md](overworld.md) | Overworld maps: decisions, prototypes, Emerald measurements, engine facts | Project doc (overworld log) |
| [overworld-architecture.md](overworld-architecture.md) | The approved overworld architecture (2026-12-05) | `claude/overworld-replan-2-solution.md` |
| [dungeons.md](dungeons.md) | Dungeon placement and encounters | `claude/dungeon-decisions.md` |
| [safari.md](safari.md) | Safari Zone | `claude/safari-zone-decisions.md` |
| [story.md](story.md) | Story, towns, gyms, HMs, missions, legendaries | Project doc (story log) |
| [mechanics.md](mechanics.md) | Engine features and extras | Project doc (mechanics log) |
| [carryover.md](carryover.md) | Save carryover and the three-region trilogy | Owner's write-up of 2026-12-20 (`claude/carryover-decisions.md`) and Hub review answers of 2026-12-21 |
| [../handoffs/2026-12-14-encounters.md](../handoffs/2026-12-14-encounters.md) | Encounters session handoff | `claude/encounters-handoff.md` |

Not in the repo yet: `overworld-replan-1-problem.md`, `overworld-composition-1-predicament.md`, `overworld-composition-2-solution.md`, `overworld-prior-art.md` and `overworld-detail-measurements.md` (its numbers are also in `docs/detail-report/`).

## How decisions are recorded

These rules write down what the logs already do, plus three additions (marked).

- **Status words:** Decided, Proposed, Open, Parked, Superseded.
- **"Why" lines** hold only reasons the owner gave.
- **Superseded in place** *(addition)*: a changed decision keeps its old line, marked "Superseded by" with the new ID or date. Nothing is deleted.
- **Headers stay true** *(addition)*: each log's "Last updated" line matches its newest entry.
- **Same commit** *(addition)*: a decision that changes code is logged in the commit that changes the code.
- **IDs:** the register below gives IDs to the decisions the plan depends on. New ones take the next number in their prefix.

## Register

Full wording and reasons are in the logs. This table only names each decision and points to it.

| ID | Decision | Date | Where |
|---|---|---|---|
| **PL-01** | v1 is both: one playable region first (v1a), then the public tool (v1b) | 2026-12-14 | Owner, planning session |
| **PL-02** | No target date; phases are sized in work sessions | 2026-12-14 | Owner, planning session |
| **PL-03** | The master plan and the decision record live in the repo | 2026-12-14 | Owner, planning session |
| **PL-04** | M1 First boot comes before any new ecological layer | 2026-12-15 | Owner, Hub kickoff |
| **PL-05** | The repo copies are the source of truth; Project docs point here | 2026-12-15 | Owner, Hub kickoff |
| **PL-06** | The working agreements in MASTER_PLAN §9, with multiple side phases allowed | 2026-12-15 | Owner, Hub kickoff |
| **PL-07** | Solver design: topology first (chiseled paths between seam openings, doors and landmarks), the real-road skeleton as a path sketch, backtracking WFC with a connectivity constraint, squares solved in overlapping blocks across seams. O6's starting design; O5x may propose changes through Hub | 2026-12-15 | Owner, Hub kickoff; MASTER_PLAN › O6; prior-art |
| **PL-08** | The engine is built once and each region is written into the ROM as data, in the browser. The build harness stays an internal tool, with no public "advanced" export | 2026-12-21 | Owner, Hub review; MASTER_PLAN › X8 |
| **PL-09** | Badge level widening, species unlocks and Safari stages run as runtime hooks over one exported table per zone | 2026-12-15 | Owner, Hub kickoff; MASTER_PLAN › C2; prior-art (Roguémon) |
| PL-10 | *Parked until D4:* whether dungeons get puzzle rooms | 2026-12-15 | Owner, Hub kickoff; MASTER_PLAN › D6 |
| **PL-11** | Reuse code only under a permissive licence (MIT, Apache-2.0, MPL-2.0) with its notice; unlicensed repos are read only unless the author agrees; GPL sources give ideas only | 2026-12-15 | Owner, Hub kickoff; prior-art |
| **PL-12** | One branch per session, merged to `main` when the tests pass | 2026-12-15 | Owner, sessions planning |
| **PL-13** | Eight specialised sessions; code sessions work in the repo, Hub and Story design run as Project chats | 2026-12-15 | Owner, sessions planning; docs/sessions/ |
| **PL-14** | Code licence: MIT. Data derived from Bulbapedia stays CC BY-NC-SA 2.5 (XW-02), named file by file in NOTICE | 2026-12-15 | Owner, Hub kickoff; F1 |
| **PL-15** | There are 16 towns, no more and no fewer | 2026-12-15 | Owner, Hub kickoff (conflict 1) |
| **PL-16** | Two accounts: one slot each (A critical path and Hub, B side); a draft PR titled with the phase ID is the claim; PR-only merges to `main` with CI required | 2026-12-15 | Owner, two-account thread |
| **PL-17** | Carryover is its own track (K) after v1a, parallel to v1b; the K1 save stamp is in v1a and M6 checks it; new milestones M8 Second region and M9 Trilogy | 2026-12-21 | Owner, carryover thread; MASTER_PLAN › K |
| **PL-18** | The data system is built from the start: Arlington (v1a) ships through it, not through a compile per region | 2026-12-21 | Owner, Hub review; MASTER_PLAN › X8 |
| **PL-19** | The player gets a finished ROM, made in the browser from their own Emerald, and shares a region file. No patch button for now | 2026-12-21 | Owner, Hub review; MASTER_PLAN › X6 |
| **PL-20** | The exporter takes 24 landmarks by borrowing unused Kanto map names (matches DU-03) | 2026-12-21 | Owner, Hub review (conflict 2); MASTER_PLAN › R1 |
| EN-01 | Engine pinned: pokeemerald-expansion 1.17.2, commit `79dd436` | 2026-11-24 | encounters › Architecture |
| EN-02 | Two pipelines: offline profile builder (Python), runtime generator (browser) | 2026-11-24 | encounters › Architecture |
| EN-03 | Explicit stored seed; a manifest records seed, model and data versions, parameters | 2026-11-24 | encounters › Architecture |
| EN-04 | Four questions per table; richness and abundance are separate | 2026-11-24 | encounters › Core architecture |
| EN-05 | Zones are region-map squares, each its own game map | 2026-11-24, 11-29 | encounters › Spatial units, slice scope |
| EN-06 | Families are placed by their basic stage, babies included | 2026-12-01 | encounters › Architecture (slice notes) |
| EN-07 | Four time-of-day periods; caves Night-only | 2026-11-29 | encounters › Scope |
| EN-08 | Regional dex holds 150 to 500 species | 2026-11-24 | encounters › Stage 8 |
| EN-09 | Badges widen level ranges; caps are Emerald's gym aces, 68 after Champion; zone danger | 2026-12-08, 12-09 | encounters › Stage 7 |
| EN-10 | Species unlock rarest last, in custom C with level scaling | 2026-11-24 | encounters › Stage 7 |
| EN-11 | CHELSA climate for zones and Pokémon; WorldClim not kept | 2026-12-08, 12-09 | encounters › Architecture (slice notes) |
| EN-12 | Starters: least represented type, a trio from families absent from the region | 2026-12-03 | encounters › Scope |
| EN-13 | Ship only derived summaries of restricted data; consult before any new data source | 2026-11-24, 12-14 | encounters › Licensing; handoff rules |
| EN-14 | Calibrate one value at a time; record each as sourced, proxy or gameplay-calibrated | 2026-11-24 | encounters › Stage 8 |
| EN-15 | Every ecological variable must earn its place | 2026-11-24 | encounters › Background |
| EN-16 | Vertical slice first (Arlington, end to end, before the ecological layers); narrowed to JSON export | 2026-11-24, 11-29 | encounters › Architecture |
| **EN-17** | Starters: "least represented type" counts families; each type that appears at any stage of a family counts once | 2026-12-18 | Owner, Hub check-in; encounters › Scope (Starters) |
| OA-01 | Five layers; zero illegal output; no repair passes | 2026-12-05 | overworld-architecture › Principle |
| OA-02 | Only neighbour pairs are strict; 2×2 and 3×3 windows are guidance | 2026-12-05 | overworld-architecture › Legality |
| OA-03 | Arrangements Emerald never shows need the owner's approval by eye | 2026-12-05 | overworld-architecture › Legality |
| OA-04 | Retry ladder ends in a plain interior; reject only when the plan is wrong | 2026-12-05 | overworld-architecture › Failure and retry |
| OA-05 | Order of work 1 to 9; owner check-in before the Feature Atlas, the solver and the in-game test | 2026-12-05 | overworld-architecture › Order of work |
| OA-06 | Legacy generator frozen at `9353055`, kept running until the new slice passes | 2026-12-05 | overworld-architecture › Rules |
| OW-01 | One map per region-map square, 36×36 metatiles | 2026-11-24, 11-26 | overworld › Decided |
| OW-02 | Vanilla tilesets (FRLG included); approved new art list; community GBA tiles with credit | 2026-11-24, 11-25 | overworld › Decided |
| OW-03 | Scale fixed per region | 2026-11-24 | overworld › Decided |
| OW-04 | The feel of the place matters more than the real geography | 2026-11-27 | overworld › Composition redesign |
| OW-05 | Path width 2 to 4 tiles | 2026-11-27 | overworld › Composition redesign |
| OW-06 | "No illegal tiles, period" is the only acceptable final output | 2026-12-04 | overworld › Step 7 |
| OW-07 | Runs in the browser inside the Forge, so people can do it themselves | 2026-11-24 | overworld › Decided |
| OW-08 | Landmarks: water shapes its square; peaks and ruins get an entrance; off-route ones get a dead-end route | 2026-12-05 | overworld › Replan step 2 |
| OW-09 | FRLG and Emerald seams: port common FRLG looks into Emerald-family secondaries; true FRLG squares join Emerald ones only through a gate, tunnel or cave warp | 2026-12-18 | overworld › Open items ruled |
| OW-10 | Biome → tileset table approved; forest and mangrove rows settled by an O4 measurement | 2026-12-18 | overworld › Open items ruled |
| OW-11 | Combo secondaries and the incompatible-look fallback approved; 15% minimum share is a placeholder | 2026-12-18 | overworld › Open items ruled |
| OW-12 | New art: Vanilla With Snow (snow), ghoulslash sideways stairs (side stairs), mud and Rock Climb walls drawn in house; community art used with credit in NOTICE, ask authors where terms aren't written | 2026-12-18 | overworld › Open items ruled |
| DU-01 | Three floors per dungeon; caves and indoor dungeons Night-only | 2026-12-09 | dungeons › Decided |
| DU-02 | Placement plan B: OSM point features plus terrain; at most routes × 1.5, capped at 24 | 2026-12-12 | dungeons › Placement |
| DU-03 | One landmark per route; dungeons, trailheads and lakes share 24 name slots | 2026-12-12, 12-13 | dungeons › Placement |
| DU-04 | Every dungeon has its own look; the number of caves is the number of distinct cave looks | 2026-12-12, 12-13 | dungeons › Placement |
| DU-05 | One cast per dungeon; the knob is floor overlap | 2026-12-13 | dungeons › Encounters |
| SA-01 | The player establishes the Safari Zone, in the start town | 2026-12-14 | safari › Concept |
| SA-02 | Equal swaps per area per stage; families per area is the knob | 2026-12-14 | safari › Concept |
| ST-01 | Simplified Emerald story; open world after the tutorial; badge gates only *(story depth superseded by ST-11)* | not dated | story › Concept |
| ST-02 | 12 to 24 towns, one gym each; the user picks the start town, which is the Surf gym town *(town range superseded by PL-15)* | not dated | story › Towns, Start town |
| ST-03 | Gyms by habitat; one-Pokémon gauntlet; the winning Pokémon gets the field move | not dated | story › Gyms and HMs |
| ST-04 | Final eight HMs and their single-use items | not dated | story › HM list |
| ST-05 | 17 missions; six-step template; Match Call; can't be failed | 2026-11-28, 11-29 | story › Field research |
| ST-06 | Aqua/Magma events folded into the missions | 2026-11-29 | story › Villain teams |
| ST-07 | The generator checks the region's data agrees with each mission's lesson | 2026-11-29 | story › Mission template |
| ST-08 | Every story event has a fallback location that works anywhere on Earth | not dated | story › Story event locations |
| ST-09 | Legendaries: Kyogre and Groudon keep their roles; Rayquaza and the other slots are drawn *(Sky Pillar dropped, ST-13)* | 2026-11-24 | story › Legendaries |
| ST-10 | Main goal is filling the Pokédex; no trading required | not dated | story › Main goal |
| **ST-11** | Region 1 keeps the Emerald cast's Aqua and Magma, Groudon and Kyogre; the plot is a new ecology plot the owner outlines | 2026-12-22 | Owner, story design; story › Concept |
| **ST-12** | Villain team pairs in fixed order: Aqua/Magma, Rocket/Plasma, Galactic/Flare; two parallel chains per region | 2026-12-22 | Owner, story design; story › Villain teams |
| **ST-13** | Story legendaries: Groudon/Kyogre, Reshiram/Zekrom, Xerneas/Yveltal; a drawn legendary at each finale's restored site; no Sky Pillar | 2026-12-22 | Owner, story design; story › Legendaries |
| **ST-14** | Trilogy cast: gym generation from the Pokédex selection; champion, Elite Four from any generation; professor from the starter selection; one person, one role, across the trilogy *(gym rosters fixed per generation, ST-20)* | 2026-12-22 | Owner, story design; story › Trilogy cast |
| **ST-15** | League opens after 8 badges and the finale; Arlington ships the tutorial, story missions and finale | 2026-12-22 | Owner, story design; story › Field research |
| **ST-16** | Start town: trigger tiles at every exit; Old Rod Surfer guaranteed; no release guard, floaties in water-only towns | 2026-12-22 | Owner, story design; story › Start town, Gyms |
| **ST-17** | Gym fallback tops up to 6 species from the nearest related habitat | 2026-12-22 | Owner, story design; story › Gyms |
| **ST-18** | Trade evolutions use the engine's items (Linking Cord, held items used directly) | 2026-12-22 | Owner, story design (conflict 8); story › Gyms |
| **ST-19** | Regions 2 and 3 open with a short welcome-back mission; the egg hatches at its end | 2026-12-22 | Owner, story design; story › Tutorial |
| **EN-18** | The player selects at least 3 generations | 2026-12-22 | Owner, story design; encounters › Species pool |
| **ST-20** | Gym leaders: one fixed roster of eight per generation, each mapped to a habitat (story › Gym leaders by generation); replaces drawing 8 by seed | 2026-12-22 | Owner, story design; story › Trilogy cast |
| ME-01 | Aim at middle school | not dated | mechanics › Target age |
| ME-02 | Custom Field Notes quest menu | 2026-11-27 | mechanics › Quest menu |
| ME-03 | Pokémon followers are earned rewards (custom C) | not dated | mechanics › Followers |
| **ME-04** | No Mega Evolutions or Gigantamax forms in version 1; Primal Groudon and Kyogre stay | 2026-12-27 | Owner; mechanics › Engine settings, ROM size budget |
| **CO-01** | A Champion save carries into the next region; three regions in all; no Pokémon carry over; the starter is an egg from the Hall of Fame team | 2026-12-20 | carryover › Concept, Decided |
| **CO-02** | The egg is chosen systematically and seeded | 2026-12-21 | carryover › Decided (Hub review) |
| **CO-03** | Compatibility is a save-format version that changes only with the save layout | 2026-12-21 | carryover › Decided (Hub review) |
| **CO-04** | A mission the region can't host moves to the Safari Zone or an indoor dungeon | 2026-12-21 | carryover › Decided (Hub review) |
| **CO-05** | Breeding desk unlocks sit in the last stretch of the regional Dex; final values Open | 2026-12-21 | carryover › Decided (Hub review) |
| XW-01 | Qualifier biomes use a soft multiply | 2026-11-24, 11-29 | habitat-crosswalk › Open questions 2 |
| XW-02 | Scarlet/Violet weights from Bulbapedia (CC BY-NC-SA 2.5); the tool stays non-commercial | 2026-11-24 | habitat-crosswalk › Open questions 6 |

## Conflicts and gaps

Found while building the plan. Each needs the owner's call before the phase that depends on it. Editing any log to fix one needs the owner's permission for that edit.

| # | Conflict or gap | Proposed resolution (Claude) | Blocks | Owner's call |
|---|---|---|---|---|
| 1 | **Town count.** ST-02 allows up to 24 towns. overworld › Decided accepts a cap of 16 "if necessary" and lists "town count above 16" as Open. The exporter stops above 16 town slots. | v1a caps at 16; R1 decides for v1b between borrowing Kanto sections and adding MAPSECs. | R1 | 2026-12-15: "just 16." Then: "let's just say that there is 16 towns. I don't want more or less." PL-15. |
| 2 | **Landmark slots.** DU-03 gives 24 landmark name slots (16 plus borrowed Kanto ones). The exporter has 16, and two of them are `MAPSEC_SAFARI_ZONE` and `MAPSEC_SKY_PILLAR`, which the Safari Zone and the Sky Pillar story site need for themselves. | R1 reserves the MAPSECs that story and features need, then adds Kanto borrowing to the exporter. | R1, X5 | 2026-12-15: "Safari zone will be located in a city, and I'm reconsidering borrowing so heavily from the emerald story so I'm not sure if sky pillar will exist or be central." R1 reserves no Sky Pillar MAPSEC until N1 decides. 2026-12-21: "4. A" (24 slots with borrowed Kanto names). PL-20. 2026-12-22: no Sky Pillar (ST-13). |
| 3 | **Climate.** encounters › Stage 2 still lists WorldClim variables as decided, and Data sources still lists WorldClim. EN-11 replaced it. | Mark both lines Superseded by EN-11. | none | 2026-12-15: approve. Marked in place. |
| 4 | **Starter lines.** encounters › Stage 3 hard filters and the slice roster still exclude the offered starter lines. Scope (2026-12-01) says they are no longer excluded, and EN-12 takes starters from absent families. | Mark the Stage 3 line Superseded. | none | 2026-12-15: approve. Marked in place. |
| 5 | **Overworld log status.** Corridor Option C (11-25) was replaced by OW-05; the 2×2 tree lattice (11-28) by 1×2 columns (12-05). Neither old line is marked. The header says 11-27 but entries run to 12-05. The Open list still has items the approved architecture replaced, such as the 80% off-path target (step 4 measured 88 to 89%) and the proto-1 and proto-2 reviews. | Mark the replaced lines, refresh the header and Open list. | none | 2026-12-15: approve. Marked in place. |
| 6 | **Crosswalk status.** It is titled DRAFT, yet all six owner questions are decided. encounters › Open still says it awaits review. | Approve it (weights stay placeholders to calibrate), or name what is still draft. | E2 | 2026-12-15: approve. Crosswalk approved; weights are placeholders for E2. |
| 7 | **Milestone order.** EN-16 put the ROM vertical slice before the ecological layers. The layers came first and no ROM has been built. | PL-04. | M1 | 2026-12-15: approved. PL-04. |
| 8 | **Trade evolutions.** ST-10 says no trading is required, but nothing decides how trade evolutions (Kadabra, Machoke, Graveler, Haunter and later ones) work for the player's own Pokémon. | Add to the C3 design questions. | C3 | 2026-12-15: approved. On C3's list. 2026-12-22: engine items (ST-18). |
| 9 | **Stale handoff rules.** `docs/handoffs/2026-12-14-encounters.md` says to log decisions in `claude/wild-encounters-decisions.md` and that pushing straight to `main` is fine. | Mark both lines superseded by PL-05 and PL-12. | E1 | 2026-12-15: approve. Marked in place. |
