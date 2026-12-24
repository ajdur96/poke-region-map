# Dungeons — Decisions Log

_Last updated: 2026-12-23_

A living record of how dungeons (caves, ruins, wrecks, built interiors, deep forests) are placed and populated. "Why" lines record only reasons the project owner gave. Items marked **Proposed** or listed under **Open** are not final. Related: wild encounters log (caves, point features), story log (location ladders), overworld log (cave-entrance beats, trailhead landmarks, landmarks with entrances).

## Decided (2026-12-09)

- **Count scales with the region:** at least **one dungeon per route** (not per square), at most **one per square**, and an **overall maximum for the region**.
- **Minimum set:** every story location, several caves, and as many region-specific dungeons as the real data supports.
- **Time of day:** indoor built dungeons are **Night-only**, like caves.
- **Floors:** every dungeon has **3 floors** (entrance, transition, deep).
- **Looks, not tilesets:** the goal is the number of distinct-looking caves; looks within one tileset count separately (e.g., FRLG Navel Rock's silver base and gold summit), then each look is matched to a kind of cave.
- **No new art needed for:** outdoor cemetery (Mt. Pyre indoors is enough), crater (Meteor Falls), quarry (a cave set).
- **Gaps to fill:** **swamp** (long grass + puddles + custom mud tiles where the player can't run — mud already approved in the overworld log) and **sewer/landfill**.
- Dungeon placement and tilesets: parked 2026-12-09; **unparked 2026-12-10 (owner: "We can unpark anything we need to now")**.

## Placement — decided (2026-12-12/13)

- **Plan B first:** detectors with real OpenStreetMap point features, terrain filling the gaps (owner: "Let's start with B"). Plan C (story ladders → legendary sites → optional dungeons → Sky Pillar) builds on it later; plan D (hand placement) remains an option.
- **Regional maximum:** number of routes × 1.5, capped at 24 (16 spare landmark map-name slots plus borrowed unused Kanto ones).
- **Towns: anything goes** — any dungeon type may sit in a town square. Why: canon towns have caves, abandoned mansions and cemeteries in them.
- **Names:** OpenStreetMap sites keep their real names; terrain-only sites take the nearest real feature's name **plus the type** (e.g. "Mt. Rogers Cave").
- **Blue landmarks = dungeons and trailheads (owner, 2026-12-12):** every blue landmark is either a dungeon or the significant trail marker that leads from a route into wild squares. **Exception: lakes.**
- **Peaks become caves. Parks** either become deep forests, give a name to something else, or are not landmarks.
- **Repeats: every kind may repeat up to its number of distinct looks** (owner, 2026-12-12). Sewer and landfill are different kinds.
- **Cave cap = the looks rule (owner, 2026-12-13):** caves get no separate cap; like every dungeon, each must have a unique look. So the number of caves is set by how many distinct cave looks the contact sheet confirms.
- **Wrecks are not held to the looks rule (owner, 2026-12-21):** they may repeat with the one Abandoned Ship look. Why: "that gives more texture to water routes and keeps land from being too crowded by trying to cram all the landmarks on."
  - Built the same day (Claude's starting values): a route that is at least half open water gets its landmark on the water. A real OpenStreetMap wreck comes first, else a stand-in named after the nearest real place. Stand-ins never go off the routes. Since 2026-12-23 stand-ins take turns: a wreck, then a dive spot (Claude's choice; the look is Route 134's). Wrecks still use the 24 landmark names.
- **More kinds (owner, 2026-12-22):** "Mirage tower the only desert ruins. Tower is sky pillar. Let's add as many of those looks into the forge as we can, they don't necessarily need to show up in Arlington now."
  - Built the same day (Claude's starting values): **tower** from named monuments, obelisks, lighthouses and observation towers; **trick house** from named museums. One look each, so at most one of each per region. They score below a real dungeon (0.8 and 0.6 against 1.0). Encounters use the sacred and base archetypes.
  - Ruins in a desert (Köppen BW and at least 40% bare ground) carry `entrance: 'desert-ruins'`, the Mirage Tower on the overworld.
  - **Dive spots** wait for open sea tiles on the overworld.
- **Off-route dungeons get a short dead-end route.**
- Owner did **not** pick "one dungeon counts for every route touching its square".
- **Routes with no good fit (owner, 2026-12-12):** "It doesn't need to be its best fit, just do something that the region doesn't already have."
- **Cave-mouth and ruins trailheads become dungeons (owner, 2026-12-12).**
- **Trailheads and lakes count against the 24 landmark name slots (owner, 2026-12-12).**
- **No more than one landmark per route (owner, 2026-12-13).** The route's one landmark is its dungeon, placed at the route's trailhead when it has one (other trailheads keep their overworld marker, no map landmark); lakes only off routes; extras only off-route on their own dead-end routes (owner: "let's try that for now and see how it goes").
- **The landmarks checkbox only hides them (owner, 2026-12-13):** landmarks always exist; unticking hides them on the map, they stay in the region, its encounters and its export.

## Plan B — built (2026-12-12, commits 8004bca, da7b84f)

- `encounters/dungeonPlace.js` (pure; Node tests `encounters/testDungeons.js`) + Forge wiring in `regionMapForge.html`; demo rebuilt.
- **Features:** a new Overpass query on every forge (25 s deadline, optional): cave entrances; volcanoes and glaciers (named); quarries (named), adits, mineshafts, historic mines; ruins / archaeological sites / castles / forts / manors (named); wrecks; cemeteries and grave yards (named); abandoned buildings (named); power plants (named); wastewater plants; landfills. Existing landmark data also feeds in (peaks → caves, caves, ruins, volcanoes, glaciers, parks → deep forest when ≥ 50% tree cover). A cave feature becomes a sea cave on the coast or an ice cave in snow / polar climate.
- **Terrain detectors (Claude's starting formulas):** cave from relief and bare rock; sea cave on coastal squares with relief or bare ground; ice cave from snow/ice (or polar climate) with relief; deep forest at ≥ 55% tree cover and ≤ 15% built-up; swamp at ≥ 12% wetland + mangrove. Real features score 1.0 (peaks 0.7–1.0, parks 0.75–0.85), terrain at most ~0.9.
- **Placement:** routes with a good fit (≥ 0.35) first, most constrained first; then routes with no good fit get something the region doesn't have yet (flagged "weak fit"). Then extras up to the cap by score × variety (new kind ×1.25, each repeat ×0.8; off-route ×0.85, within 3 squares of a route); ≤ 1 per square; each kind limited by its free looks; no two cave-type dungeons next to each other; a terrain cave never crowds out a real one next to it; peaks and parks may open in a neighbouring square (×0.9); trailhead squares +0.15.
- **Landmark slots:** dungeons, trailheads and lakes share 24; the dungeon cap is min(routes × 1.5, 24 − lakes − half the expected trailheads).
- **Trailheads:** where a route's path steps into a wild square, unless a dungeon stands there or next door. Cave-mouth or ruins trailheads are placed as dungeons when a look is free; otherwise a great tree or a big rock with a sign. Named "<nearest real feature> Trailhead".
- **Looks table (provisional, to confirm with the contact sheet):** cave 10, sea cave 3, ice cave 2, volcanic 2, mine 3 (shared with cave), ruins 4, deep forest 4, swamp 1, cemetery 2, mansion 1, power plant 2, sewer 1, landfill 1, wreck 1.
- **Lakes:** up to max(1, towns ÷ 6) notable lakes stay as landmarks.
- Not tested against live OpenStreetMap from Claude's workspace.

## Dungeon encounters — decided (2026-12-09 to 13)

- **Directions adopted:** (1) surface blend by floor, but only cave-plausible Pokémon in the upper floors ("Ursaring yes, Butterfree no"); (2) borrow from real game dungeons (PokeAPI) — "a must"; (3) real cave-dwelling animals, consistent with the outdoor system; (4) object mapping for built dungeons.
- **Rejected:** hand-picked signature species per dungeon type ("hard no"). **No wildcard slots** for now. **No hard rule for dungeon-exclusive species.**
- **Dungeon affinity as a habitat label, gated by floor** — agreed. **Weighted blend** of evidence.
- **Scope:** all generations. **Object map review (owner, 2026-12-12): Castform and Gligar removed.**
- **Display (owner, 2026-12-12):** each floor's tables in the inspector, dungeon species in the regional dex, dungeons in the spawn info, each floor its own map in the export.
- **Cave identity (owner, 2026-12-13):** caves are too uniform across a region; floors should overlap more so a cave feels like one unified place — "cave identity is just as important as variety between floors." Owner hesitates to fix a number of families per dungeon and asked how to choose it dynamically (Claude's proposal below).
- **Cave specialists (troglobites) are cave-only (owner, 2026-12-13: "Apply").** Built.
- **Cave-animal tags for Gen 6–9 now (owner, 2026-12-13).** Built.
- **One cast per dungeon with a dynamic size (owner, 2026-12-13: build it):** the knob is how much neighbouring floors overlap (starting at 0.5), not a number of families. Built.
- **Pyramid area list (owner, 2026-12-13):** a dropdown in the Forge's pyramid panel to pick any area (whole-area mode) or square (square mode); each dungeon is an area and each floor a square. Built.

## Dungeon encounters — built (2026-12-12, commit d9f752d; 2026-12-13, commit 1141239)

- **Floors as zones:** `DungeonPlace.dungeonZones()` turns each dungeon into three encounter zones on its square's profile: caves, mines, ruins, sewers, landfills and wrecks 1F/B1F/B2F; other buildings 1F/2F/3F; forests and swamps Edge/Interior/Heart. Map constants follow the floor name (e.g. `MAP_MT_ROGERS_CAVE_B1F`).
- **Methods:** walking everywhere; Rock Smash underground; Surf and fishing in sea caves, swamps, sewers, wrecks, and caves/forests on squares with > 10% water.
- **Fit (encounterGen.js `dungeonFit`, Claude's starting values):** λ · surface fit + (1 − λ) · dungeon affinity, λ underground 0.5/0.2/0, built 0.3/0.1/0, open (forest, swamp) 0.7/0.5/0.3.
- **Gates:** underground floors admit a family by cave dependence (entrance ≥ trogloxene, transition ≥ troglophile, deep = troglobite) or by cave affinity ≥ 0.4 / 0.5 / 0.6; built dungeons need affinity ≥ 0.05 / 0.15 / 0.25; open ones 0 / 0.05 / 0.1. No producers below an underground entrance.
- **Cave dependence:** any class needs **two** canon underground places (one put Oddish and Budew at cave entrances); a well-known cave user among a family's organisms can raise the class (below). Now: none 319, trogloxene 55, troglophile 41, troglobite 8 (Aron, Carbink, Deino, Drilbur, Tynamo, Unown, Whismur, Woobat).
- **Cave specialists only in caves:** families of class troglobite get no outdoor tables (`caveOnly` in `generate`); tested.
- **Climate:** entrance floors use the square's climate; deeper floors of caves and buildings are sheltered — yearly mean temperature only.
- **Richness:** darkness adds to the richness pressure per floor down (underground 0.15, built 0.08, open 0.05).
- **Time:** caves and buildings Night-only, exported as the Night table under all four time labels; forests and swamps keep all four times.
- **Repeats:** dungeons keep their own tally (one appearance per dungeon); no penalty against outdoor maps.
- **Levels:** each floor down adds 0.1 to the danger score (placeholder).
- **Data:** `tools/profiles/build_dungeon_runtime.py` → `encounters/dungeonData.js`. Tests: `encounters/testDungeonEncounters.js`.
- **Forge:** dungeon floors join the zones; tapping a dungeon shows each floor's tables with level ranges; spawn info lists dungeons; dungeon species count in the regional dex, pyramid, starter rule and Safari exclusion.
- **Demo check (5 fictional regions, terrain only, no CHELSA):** 51–60 dungeon floors; families 164–174 → 204–221 (+40–50 found only in dungeons); species per floor median 6–7 (2–13). Cave tables look much alike across caves.

## Cave identity, one landmark per route, pyramid list — built (2026-12-13, commit acc85e6)

- **One cast per dungeon** (`castFor` in encounterGen.js): each floor's species count from the richness rule (pressures + darkness); cast = 1F's count + (1 − overlap) × the deeper floors' counts, capped by the families eligible anywhere in the dungeon; picked once (best fit on any floor × repeat × apex boost, niche-redundancy penalty); floors draw only from the cast.
- **Depth as a gradient:** fit × max(0.3, 1 − 0.7·|canon depth − floor depth|); occasional cave visitors ×1 / 0.75 / 0.5 by floor, cave specialists ×0.8 / 1 / 1.2. **Gates only at the extremes:** entrance and middle floor need any cave use or cave affinity ≥ 0.4; the deepest floor needs troglophile or better, or affinity ≥ 0.5.
- **Dungeon repeat penalty ×2** (the slider value squared) across dungeons.
- **Demo check (5 fictional regions):** neighbouring floors share a median 0.58–0.71 of their species (Jaccard); casts median 7–8 families; every cave's B1F table distinct (was nearly identical across caves).
- **One landmark per route:** the route's dungeon goes only on squares no other route uses (town squares belong to their town, so a dungeon there isn't counted against routes), at the route's trailhead first; a route running entirely on shared squares gets none (noted); extras only off-route (1–3 squares away); lakes on route squares step aside; trailhead markers only on routes with no landmark; town-to-town routes are laid before spurs, and a spur pays heavily to pass another landmark. Demo check: 0 routes with more than one landmark in 5 regions; every route has its landmark.
- **Landmarks checkbox:** "Show landmarks (hiding keeps them)" — placement no longer depends on it.
- **Pyramid list:** the area dropdown now shows in the Forge, grouped Towns / Routes / Dungeons; a pick there stays until the map selection moves.

## Cave organism tags — built (2026-12-13, commit 1141239)

- `data/profiles/dungeon_src/cave_organisms.tsv`: Claude's tags for the real organisms behind Gen 6–9 Pokémon (251 organisms reviewed; 23 with cave use): class, `use` (0–1), land or sea caves, confidence, reason. E.g. olm troglobite 1.0 (Dreepy, but its link is only 0.2), leaf-nosed bats / microbats / long-eared bats trogloxene 0.7–0.8 (Noibat, Noivern), brown bear 0.4 (Ursaluna), New World porcupines 0.4, giant panda 0.3, flashlight fishes 0.4 sea cave (Wishiwashi), moray eels, lobster, octopuses. **Owner to review.**
- Read as the **organism source** of cave, ice, volcanic, mine and sea-cave affinity: value = use × the Pokémon's link confidence (best link); weight 0.25; counted only for families with a Gen 6–9 member (so untagged generations aren't pulled down). A well-known cave user (tag confidence ≥ 0.6, link ≥ 0.4) can raise a family's cave-dependence class (only Wishiwashi changed).
- **Finding:** the tags barely change Gen 6–9 coverage (families with any type ≥ 0.3: Gen 6 5/31, 7 9/34, 8 7/37, 9 2/40) — few Gen 6–9 Pokémon are based on cave animals. The real Gen 9 gap is that PokeAPI has no Scarlet/Violet encounters.

## Canon dungeon evidence — built (2026-12-09, commit fd06057; fix f9ddd48)

- `tools/profiles/build_dungeon_areas.py --pokeapi-csv DIR` → `data/profiles/dungeon_areas_v1.tsv`. Every PokeAPI location area with wild encounters (1,434 areas, 627 places; no Paldea or Hisui) sorted by hand into an archetype. Swarm, Poké Radar, GBA-slot and HGSS radio encounters dropped.
- Guidance Chamber and Trial Chamber are caves; Let's Go and Sword/Shield count; archetype review done (owner, 2026-12-10). Industrial-site grounds moved to outdoor (Claude, f9ddd48).

## Dungeon affinity v1 — built (all generations, 65f1077; class rule d9f752d; organisms 1141239)

- `tools/profiles/build_dungeon_affinity.py --pokeapi-csv DIR [--max-dex 1025]` → `data/profiles/dungeon_affinity_v1.json`. **423 families**, keyed by basic stage.
- **Blend** = Σ w·value over applicable sources ÷ Σ w; starting weights canon 0.45, habitat 0.25, Pokédex 0.15, object 0.15, organism 0.25.
- **Object map:** `data/profiles/dungeon_src/object_map.tsv` — Gen 1–4 rows owner-reviewed; **Gen 5–9 rows (28) owner to review.**

## Caves that go up or down (owner, 2026-12-23)

- **Up:** a cave with a real mountain's or hill's name ("any caves that are actually named after real life mountains or hills should be mountains"), wherever it stands; then any cave on the region's highest real ground. Floors 1F, 2F, 3F.
- **Down:** every other cave. Floors 1F, B1F, B2F.
- **Volcanoes always go up** (owner, 2026-12-23): a mountain of Mt. Chimney's red rock with a crater of lava.
- **Mines are always pits** and go down, whatever their name (owner: "I think mines should always be pits").
- **Claude's choices, open to change:** a real mountain or hill is a landmark of kind mountain, hill, peak, summit, massif or volcano; sea caves go up only by name.
- **"Highest" is set by the terrain** (the owner asked how to "systematically choose a percentage rather than just a fifth"): natural breaks (Jenks) on the land squares' mean elevation, with the fewest classes that reach a goodness of variance fit of 0.9; the top class goes up. Arlington: 3 classes, from 83 m, 28% of its land. Demo regions: 4 classes, 8 to 17%.
- `caveGoes` in `encounters/dungeonPlace.js`; kept with the dungeon as `goes`. Regions saved earlier get it when they are opened.

## Cave floors (D4, built 2026-12-23)

- The owner asked for the floors behind the landmark doors next. **Caves, sea caves and mines** have them; the other doors still lead nowhere.
- Every cave gets three floors, named as its encounter tables: 1F, 2F, 3F (and an open peak) going up; 1F, B1F, B2F going down. The door opens on the first floor's gap of light; the ladder on lies far from the way in, the last floor has a far end for what will wait there.
- **The owner asked for vast floors, a style of its own for each kind, and settings to adjust.** `overworld/dungeonStyles.json` holds them, with a line on what each one does: floor sizes, rooms, passages, loops, terraces, bridges, beaches, lakes, alcoves, walls the water leans on, rocks, machines, gems, steps between ladders, wall height. The values are Claude's starting guesses. Floors now have about 500 to 1,500 tiles to walk on; Victory Road's have 680, 443 and 360.
- Rooms and passages are carved from rock, with terraces a level up that stairs lead to. A draw that needs a neighbour pair Emerald's caves don't show, or the owner didn't approve, is thrown away.
- **Water to surf on** (the owner, 2026-12-23: the sea cave "should have some surfable water, and other cave types should probably have a chance of water too. Ice cave for sure, probably most others other than volcano"). Built for the three kinds: big pools with deep water at a sea cave's beaches (Shoal Cave at high tide), and a chance of a lake per floor in all three. Some lakes hide an alcove only a surfing player reaches (Claude's addition). The owner, same day: "I think it is fine if a way forward requires surf. That applies to caves and also outdoors." So `surfWays` is the chance that a floor's way on lies in such an alcove; first floors stay at 0 (Claude's choice). Outdoors: see overworld.md, Ways that need Surf. **The edge between shallow and deep water** is square in Emerald; the owner asked for "the connecting tiles that they need" and chose wavy sides and rounded corners with a line of foam, drawn for this project (`engine/caveTiles`, 966 to 973; set `pool-edges`). The mine's lakes use Scorched Slab's water edges in the mine's rock (958 to 965). Ice cave water and the volcano's lava come with their floors.
- **Beaches, pools and lakes lean on any wall, on several or on none** (the owner, 2026-12-23: "It really could be attached to any wall or multiple or none, not just the south."). `wallsTouched` holds the weights of none, one, two that meet, and three. Sand on open floor steps in or out on every row, the way Shoal Cave's does. A lake away from walls is Victory Road's water; its alcove is an island, which `surfWays` may use too. Emerald has a tile for every side; 34 neighbour pairs it never needed are ours, waiting for the owner's OK by eye (sets `pool-sides`, `lake-shores`; `mine-shores` is the lakes' set in the mine's rock, with one tile of its own, 974). Sea cave floors grew to 70 by 58, 66 by 56 and 58 by 52 to hold them.
- **Settings the owner finds matter most** (2026-12-23): floor size, roughness, room height, passage width, loops, ladder steps, bridges, lakes, sand strips and rocks; gems and machines for mines only. Also theirs: up to 6 bridges, and outer walls much higher than three. `wallHeight` takes the place of `deepWalls`; 5 steps fit today's floor sizes, 8 want about 84 by 80, and 6 bridges want that size too.
- **Ledges in caves** (owner, 2026-12-23: "So far the caves have no ledges, we should add those. Regular caves should have plenty."): up to 8, 8 and 6 on a plain cave's floors and 3, 3 and 2 on a sea cave's (`ledges`, starting values). They are jumped to the south, west or east; about four in ten run from wall to wall and make a passage one way, the rest stand in the open or turn a corner. `cave.js` keeps a ledge only if every place can still be reached from every other, and the gate checks the same on its own. Emerald's maps only use the west-facing ends, so the east-facing ones and ends in open floor are approved pairs (`ledge-ends`, approved by the owner the same day). Mines have none, by the owner's choice.
- **Caves full of variety** (owner, 2026-12-24: "huge variety. Lots of things should feel possible. Lot's of nooks and crannies. strength and rock smash puzzles should porbably appear. Maybe a chance of fog on the deep floor."). Every floor of one cave takes a different character (`moods`): few large rooms, many small ones, long low galleries, lakes, terraces and bridges, or a mix. Up to 6 nooks a floor at the end of narrow passages; up to two dead ends shut off by breakable rocks and one by boulders (`puzzles.js`). Every boulder puzzle is played through before it is kept: at least three pushes, more than one direction or boulder, and no state from which the player can't get back out. A third of caves have fog on the floor furthest in. **The way on never needs Rock Smash or Strength** (Claude's choice), and the gate checks it with every rock and boulder standing. Floors grew to 72 by 56, 68 by 54 and 60 by 48 to hold it all. The numbers are Claude's.
- **Sea caves** (owner, 2026-12-24: "Fog should on the deepest floor here. Also the deepest floor should have a dive spot. Sand and shallow water should be common."): fog always on the last floor, up to 3, 3 and 2 beaches, half of them shallow water only, and up to 9 loose strips of sand a floor. The dive spot isn't built yet: what lies below is the owner's to choose.
- **Mines are pits on every floor** (owner, 2026-12-24: "Lots of broken rock, gems in the walls, and machines. Large square rooms with narrow passages. Lots of broken rocks on the ground. Lots of rock smash rocks. It should feel like a pit, and the player should descend stairs on the floors so that they can get to the next sets of ladders."). The player comes in on high ground against the outer rock and takes stairs down; the way on is always below. Rooms of 11 to 14 by 9 to 11 tiles, 12 or more breakable rocks lying about (15 is the most a floor can hold: Emerald's flags that clear on entry). Floors 74 by 58, 72 by 58 and 64 by 50.
- **Second ways out** (owner, 2026-12-23: which ones "should have multiple entrances/exits?"; approved the rules below, then "Probably not ALL caves should get 2 entrances, but we can make the ratio similar to emerald and firered"). Caves, ice caves, volcanoes and deep forests may have two; every other dungeon has one. Counted in both games, 10 of 18 natural caves and 3 of 4 forests can be walked through, so a region gets those shares, longest detours first. The first door stays where the Forge puts it. The second goes to the square within 4 of it with the longest detour (squares walked over squares straight across), if that is at least 2: it is a short cut, never the only way. The 4 and the 2 are Claude's starting values, as is asking for 60% dry land there. It leaves from the last indoor floor, so the whole dungeon is crossed. **Inside and outside agree** (owner, same day: "the lateral movement (north, south, east, or west) is consistent with the direction of where they pop out later"): on every floor the way from arriving to leaving points within 45 degrees of the line between the two doors outdoors, so all the floors together do too; the gate checks it. The 45 is Claude's. `overworld/solver/exits.js`. Until forests have floors, their second door leads nowhere, like their first.
- **Second doors in towns** (owner, 2026-12-23: "only in towns that are already in mountainy areas (so they have a natural place for the cave), or are tucked away by surf, cut, or rock smash (only one that they either needed to traverse the cave OR to get into the other end), or blocked by a ledge so they can exit into the town but can't go back in"). A town counts as mountainy when the real land of its square and those round it is steeper than round most squares, by the share that gets hills (38%); its door stands in a mountain of its own. In other towns the cave mouth is shut in by trees behind a ledge, one way out. Doors behind Surf, Cut or Rock Smash come once floors ask for the same move. At most one per town; forests don't end in towns (both Claude's choice). `overworld/solver/townCave.js`; the gate checks that a one-way door can't be walked into.
- **Tucked-away doors** (the same rule: "tucked away by surf, cut, or rock smash (only one that they either needed to traverse the cave OR to get into the other end)"). Built 2026-12-24: the clump of trees round the cave mouth has one breakable rock in its only gap, or a pond across its front. The cave behind it asks for the same move on one floor: rocks right across the way on, or the way on over a lake. So whoever comes through can always go on, and the door works both ways. A town without mountains takes a ledge, a rock or a pond, by its place. A tree to Cut waits until something at a cave's other end asks for Cut. Only Emerald's own tile pairs. Fixture `tucked` has one of each.
- **Mountains round a town's cave door** (owner, 2026-12-23: "A mountainy town shouldn't have just the one mountain, it looks out of place. The whole area between the two entrances should seem mountainous, or rocky and terraced."): the squares in the box between a mountain cave and its door in town are rocky, and the cave's mountain grows out of the range (overworld.md, Mountain ranges).
- **Outdoor peaks** (owner, same day: "Should some mountains have an additional top floor that is an outdoor peak?", then "Build both"): every cave that goes up has a fourth floor in the open, named Peak, after its three indoor ones. The owner then asked to "study some peaks to be able to give them more variety and make them feel organic", and of the first of those: "they should feel precarious, not like you could play soccer". After Mt. Pyre, Mt. Ember, Mt. Chimney, Jagged Pass and Sevault Canyon, a peak has one of four characters (steps, spire, lopsided, knob; `STYLES`, Claude's starting values): a top of 6 to 12 tiles, one to four shelves three or four tiles deep below it, cliffs up to seven steps high, fronts that step every few tiles, lone rocks, a ledge here and there, patches of tall grass, and the cave mouth in the cliff itself. Mt. Pyre's summit tiles and only pairs Emerald shows. **Snow** lies on some (the owner: "I assume they'll eventually be snowy? Some don't need to be snowy"): a peak whose real ground has a yearly mean temperature at or below `peaks.snowBelow` in `dungeonStyles.json` (0 °C to start with, Claude's value). The temperature is CHELSA's for the square, colder by 6.5 °C for each km the square's highest ground stands above the land one climate pixel covers (`peakTemp` in `fromPlan.js`). Only the colours change (`engine/peakSnow`), so every tile and pair stays Emerald's. Its wild Pokémon are to be the square's outdoor ones. `overworld/solver/summit.js`, a new shape each time. Volcanoes get theirs with their floors.
- **Rooms asked for are more than fit:** a cave's first floor asks for 12 and gets 5 to 9; bigger floors or smaller rooms are the settings that change it.
- **Bridges are always two walls up** (the owner's rule; every bridge in Victory Road is), with two-step stairs, walked over and under. Half run west to east and half north to south (Claude's share). Emerald has none that run north to south, so those are General's bridge tiles turned a quarter (`engine/caveTiles`, set `bridge-north-south`, approved by the owner 2026-12-24): the planks start where the northern terrace drops off and end at the southern terrace's rim.
- **Looks:** cave = Granite Cave, sea cave = Shoal Cave at low tide (sand and pools). **Mine = the Cave of Origin's rock with gems in its walls** (the owner's idea), Emerald's unused stairs in that rock, Victory Road's bridges and Magma Hideout's machines (also the owner's). Those pairs are ours: sets `cave-mine` and `mine-machines` in `overworld/approvedPairs.json`; the machines come into the Cave tileset with `engine/caveTiles`. More looks come later (DU-04).
- The floors sit in a map group of their own (a group holds 127 maps at most). The music is the vanilla cave's; no encounters, items or trainers yet; puzzle rooms wait for PL-10.
- `overworld/solver/cave.js`, `interiors.js`, `gates.js` (`inside`); `tests/emu/regionWalkTest.py` walks every cave to its far end, surfs onto every lake, smashes and pushes its way to the end of every nook (`puzzles.js` keeps each solution), goes out by the second door and in again, up to the peak, and back out (`--inside`: only that).

## Engine fact

- Emerald-family and FRLG-family maps can coexist in one ROM; only seamless outdoor connections conflict. **Any dungeon can use any Emerald or FRLG cave tileset.**

## Proposed (Claude) — not decided

- ~~Cave identity~~ (built, see above). Original proposal: (1) one cast per dungeon, picked once and shared by its floors, with depth shifting abundance (the canon depth score as a gradient) and hard gates only at the extremes; (2) **cast size chosen dynamically** — each floor's species count comes from the existing richness rule (pressures + darkness), and the cast is the floors' combined need at a target overlap between neighbouring floors (e.g. adjacent floors share about half their species), capped by the eligible families; so the knob is "how much floors overlap", not a number of families; (3) a stronger repeat penalty between dungeons (about twice the outdoor one); (4) the square's climate and land cover weigh in when the cast is picked.
- Sewer: Underground Path (FRLG) or Aqua Hideout (Facility) base, murky water by palette swap, current tiles as flowing sewage, grates. Landfill: (A) indoor recycling plant (Claude's pick), (B) rubble heaps, or (C) community tiles (needs approval).
- Candidate distinct cave looks (~22, to confirm with a rendered contact sheet).

## Tileset inventory (verified in pokeemerald-expansion 1.17.2, `data/layouts/layouts.json`)

Cave secondaries: **Emerald family** (General primary): Cave (Granite Cave, Shoal Cave, Cave of Origin, Seafloor Cavern 1–5/8–9, Victory Road, Desert Ruins, Island Cave, Ancient Tomb, Sealed Chamber, Scorched Slab, Desert Underpass, Artisan Cave, Altering Cave, Marine/Terra Cave, Sky Pillar entrance, Route 130), Meteor Falls, Navel Rock, Rusturf Tunnel, Lavaridge (Fiery Path, Magma Hideout, Mt. Chimney, Jagged Pass; shared with the town), Pacifidlog (Seafloor Cavern 6–7, Sky Pillar), Underwater. **FRLG family**: Cave_Frlg (Mt. Moon, Victory Road, Lost Cave, Dunsparce Tunnel), Rock Tunnel (+ Altering Cave), Cerulean Cave, Diglett's Cave, Seafoam Islands (+ Icefall Cave), Mt. Ember (Ruby Path, Summit Path), Navel Rock_Frlg (+ Dotted Hole). Other dungeon sets: Facility (Aqua Hideout, Mt. Pyre, Space Center, Devon, Abandoned Ship deck), Inside Ship, Power Plant, Pokémon Mansion, Pokémon Tower, Silph Co (Rocket Hideout), Mirage Tower, Tanoby Ruins, Underground Path, Viridian Forest, Berry Forest, Rustboro (Petalburg Woods).

## Open

- Tune the floor overlap (0.5), depth gradient and dungeon repeat strength on real regions.
- Render the cave-look contact sheet — it now sets the number of caves.
- Review the Gen 6–9 cave organism tags and the Gen 5–9 object map rows; tag Gen 1–5 organisms later.
- Owner to test placement and dungeon encounters on real regions (Arlington, Salt Lake, Cascade, Bitterroot).
- Calibrate the dungeon gates, λ, darkness and depth danger on real regions.
- Pokédex location list per species.
- What happens if the story minimum exceeds the region maximum (Claude's suggestion: the minimum wins).
- Sewer/landfill approach.
