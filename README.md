# poke-region-map

A prototype for a Pokémon Emerald (pokeemerald decomp) ROM hack: pick any real-world area and turn it into a Gen 3-style Town Map laid out on Emerald's 28×15 region-map grid.

Two companion apps now live in this repo, each with its full history, and still open on their own:

- [`starters/`](starters/): Pokémon Starter Generator, which picks a regional Pokédex pool and a starter trio (formerly ajdur96/pokemon-starter-generator). Live: https://ajdur96.github.io/poke-region-map/starters/
- [`pyramid/`](pyramid/): Pokémon Trophic Pyramid, which shows who eats whom in each square (formerly ajdur96/pokemon-trophic-pyramid). Live: https://ajdur96.github.io/poke-region-map/pyramid/

## Files

| File | What it is |
|---|---|
| `regionMapForge.html` | Full version. Frame a real place on a live map and forge a region from real data. Open it in a desktop browser. |
| `demo/index.html` | Mobile demo, **generated from the full version** by `tools/build_demo.py`. Makes fictional regions (terrain, rivers, named roads, lakes, seas, ranges, towns) offline, with the same editor, naming, rerolls, locks, themes, animations and undo. No real-map overlay, share links, Wikipedia or file import/export. |
| `tools/apply_to_pokeemerald.py` | Installs a pokeemerald export into a pokeemerald checkout (bundled into each export ZIP). |
| `tools/build_demo.py` | Rebuilds the demo from `regionMapForge.html`. Run it after changing the full version. |
| `data/ne/` | Bundled map data: roads (with route numbers), rivers, lakes, seas, mountain ranges and landforms, towns and peaks, cut into 10°×10° tiles (~11 MB for the whole world; a region loads only the tiles it touches). |
| `tools/build_static_data.py` | Rebuilds `data/ne/` from the source datasets. |
| `overworld/overworldGen.js` | **Prototype** overworld map generator: walkable maps, one per region-map square (36×36 metatiles), with matching seams, rectilinear terraces (straight cliffs with right-angle turns, ledges on straight runs, stair flights spaced a knight's move apart and coloured by land cover), border blocks and look-only scenery maps, wild squares, tall grass from NDVI, hidden side trails, loops, pockets, ponds and jungle thickets, real-road ports, winding least-cost paths through seeded waypoints, path + verge widths from land cover, bridges, Surf crossings, and reachability checks. Runs in the browser (the **OVERWORLD 3×3** button previews the 3×3 block around the selected route, town or cursor) and in Node. Draws real Emerald metatiles from pokeemerald-expansion. |
| `overworld/testOverworld.js` | Headless tests for the generator: `node overworld/testOverworld.js` (determinism, window independence, seams, reachability). |
| `encounters/zoneProfiles.js` | Wild encounters, step 3: one **encounter zone** per route or town square (the overworld's squares; route squares numbered, e.g. "Route 3 – 2"), each with an environmental profile — ESA WorldCover 11-class shares (saved per square at forge time), sea/lake/fresh water, riverside (100 m), beach (50 m) and water's-edge shares, relief, elevation, Köppen climate, NDVI — and a 0–1 match for every habitat label in the crosswalk. The **ENCOUNTER ZONES** button exports them as JSON; selecting a square shows its zone. Regions forged before this step get estimated shares from the map's cover classes until forged again. The export also measures each square's **slope** (`src/forge/squareSlope.js`): mean degrees and the share at least 25°, 30°, 35°, 40° and 45° steep, from elevation tiles at about 30 m, downloaded when the button is pressed. |
| `encounters/testZones.js` | Headless tests for zone profiles: `node encounters/testZones.js`. |
| `encounters/encounterGen.js` | Wild encounters, step 4 (first pass): builds every zone's wild tables — grass, surf, nested fishing rods, Rock Smash — for Morning, Day, Evening and Night, following the wild encounters decisions log (richness from pressures, habitat fit with soft-multiplied location labels, day/night, opportunity-adjusted repeat penalty, niche redundancy, bottom-up food chain with prey-gated predators, geometric shares fitted to the engine's slots). The **ENCOUNTER TABLES** button downloads `wild_encounters.json` (pokeemerald-expansion format) and a debug log; tapping a route or town square shows its day tables. Levels are a placeholder for now. |
| `encounters/profilesData.js` | Browser bundle of the Pokémon profiles, built by `tools/profiles/build_runtime_profiles.py` (CC BY-NC-SA 2.5, credit Bulbapedia). |
| `encounters/testEncounters.js` | Headless tests for the generator: `node encounters/testEncounters.js`. |
| `tools/zones/add_climate.py` | Adds continuous climate (mean of a 3×3 point grid per square) to an ENCOUNTER ZONES export; the generator's climate fit uses it. Default CHELSA v2.1 (CC0), read over the internet a few blocks at a time; `--source worldclim` reads a local WorldClim 2.1 folder instead (elevation-corrected if its elevation file is present; output not redistributable). |
| `tools/profiles/` | Offline Pokémon profile builder (v0, Gen 1–3): Scarlet/Violet spawn parser and `build_profiles_v0.py` (habitat, encounter methods, pioneer–mature score, day/night, diet). Output in `data/profiles/` (CC BY-NC-SA 2.5, credit Bulbapedia). |

## Features

- **Terrain:** coastlines and lakes from OpenStreetMap tiles (bundled lake outlines as a fallback); hills, mountains and peaks from Terrarium elevation tiles (measured relative to the region's lowlands).
- **Roads and rivers:** from the bundled Natural Earth data, so they load in a fraction of a second. Road detail follows frame width: major highways only from 150 km, plus secondary highways from 50 km, all mapped roads below that. On frames under 60 km wide, OpenStreetMap's rivers and named streams replace the bundled rivers, so small water like Arlington's Four Mile Run is there for roads to bridge; if OpenStreetMap is busy, the bundled rivers stay and the info box says so.
- **Towns:** 16 in every region, no more and no fewer (PL-15). Natural Earth cities (with populations) and GeoNames towns over 1,000 people, ranked and spaced out. The biggest cities take 2 squares. When the bundled towns are thin or the frame is zoomed in, Wikidata (towns, suburbs, hills, dams and parks with English names, usually about a second) and OpenStreetMap (villages and neighborhoods, 8–15 second limit) fill the gaps. If there still aren't enough towns, extra towns take the names of nearby real features (a hill or a dam, say) and crowded-out places move up to 4 squares to a free square. After that, real places just outside the frame lend their names (no made-up placeholders). When the land is full, the remaining towns float on the water, like Pacifidlog.
- **Land cover:** forest, wetland, mangroves, desert, snow, tundra and dry grassland from [ESA WorldCover](https://esa-worldcover.org) 2021 (10 m), read live through Microsoft Planetary Computer. Offline, or for frames wider than about 9°, the forge uses `data/landcover/` if you've built it (`tools/build_landcover_data.py`, about 1 km pixels). Cover changes the look, the square's description and route names ("Whispering Woods", "Misty Marsh", "Frozen Tundra"), but not routing.
- **Climate:** Köppen-Geiger zones (Rubel et al. 2017, ~3 km), bundled in `data/climate/` (0.5 MB, built by `tools/build_climate_data.py`). Climate:
  - sets the snowline (ice caps, and tundra peaks), and settles unclear land cover: bare ground is desert in a desert climate but tundra in a polar one, "snow" on a hot desert lowland is a salt flat, grass is dry grassland only where it's arid. With no land cover at all, climate alone picks deserts, tundra and rainforest;
  - adds a line to the square and town info ("Climate: Humid subtropical (Cfa)");
  - picks weather: rain, downpour, snow, sandstorm, fog, overcast or sun. Tick **Weather** to see it animated on the map;
  - suggests weather for every map section in the pokeemerald export (listed in its README.txt; `apply_to_pokeemerald.py … --weather` writes it into the outdoor maps' `map.json`).
- **Landmarks:** bundled mountain peaks and named lakes, plus Wikidata and OSM parks, hills and attractions when available. Add your own with **+ LANDMARK**; it gets a short route from the nearest town.
- **Routes:** a minimum spanning tree plus optional shortcuts. Every landmark is connected too: landmarks near a route are moved onto it, and any others get a short spur route from the nearest town. Each route is pathed with A* that prefers real roads, avoids mountains, can cross water (sea routes) and penalises turns. Numbered from Route 101 outward (Hoenn style) from the starting town.
- **Route style:** a straight ↔ bendy slider. Straight makes turns expensive so routes run in long lines; bendy makes turns cheap, pulls routes onto real roads harder, and adds a gentle random wander. Changes apply instantly.
- **Route names:** each route is named after the most distinctive real feature it passes, in priority order: roads ("I-15 Corridor"), rivers ("Jordan River Walk"), lakes ("Utah Lake Shore"), seas and bays ("Chesapeake Bay Coast"), then mountains ("Wasatch Range Pass"). Only if none apply does it fall back to terrain, using a real landform where possible ("Great Basin Flats"). A **Pokémon-style** toggle swaps in livelier versions ("I-15 Cycling Road", "Potomac Bridge"), and any route can be renamed by hand.
- **Ambient animation:** swaying sea swells, shoreline sparkles and lake glints; drifting cloud shadows (toggle); marching ants along the selected route; and a slide-in location pop-up. Motion stops if your device asks for reduced motion.
- **Route profiles:** select a route to see its real length in km and an elevation profile (climb, descent, lowest and highest point). The list shows each route's length too.
- **Place blurbs:** selecting a real town or landmark shows the first two sentences of its Wikipedia article (found near the place's real coordinates, with a link and CC BY-SA credit).
- **Map styles:** a Style menu with four looks, all on Emerald's 224×120 grid:
  - **Pixelated** (default): the original blocky look.
  - **Sinnoh (smooth):** green lowland, brown sunlit mountains with snowy peaks, smooth depth-banded water, rounded cloud shadows.
  - **Gen 3 (smooth):** GBA-style contour bands (dark green coastal rim, brighter inland, yellow on high ground), striped sea, flat orange routes and FireRed-style pale-blue landmark squares.
  - **HGSS (smooth):** green lowland with tan high ground and brown contour lines, banded blue water, white outlined routes, two-tone red towns, green landmark dots, and small picture icons (mountain, tree, water, cave) beside landmarks and routes.
  A **Land cover** toggle (on by default) shows forests, wetlands, deserts, snow, grassland, mangroves and tundra in every style, each in that style's own colours (HGSS adds little tree clusters). It only changes the look; route names stay the same. In every style, cover and elevation share the map so neither hides the other: forest and mangrove fill everywhere with the hills' contours and shadows drawn on top, snow keeps the mountain's own bands in white, grey and ice blue (only where the data has snow), and wetland, desert, dry grass and tundra show on lowland only.
  The smooth styles draw land, coasts and rivers one pixel at a time, with the coastline traced from the real OpenStreetMap shoreline (saved with the region; older saves use a softened edge until re-forged). The pokeemerald export uses the selected style.
- **Routes see-through slider:** from 20% to 100% solid (default 75%), for every style; saved with the region and baked into exports.
- **Themes:** Day, Night, Pokétch (4-green handheld style), Sepia, and **Live**, which tints the map by the real sun altitude at the region's centre right now (day → golden hour → dusk → twilight → night, refreshed every minute). Saved with the region and included in share links.
- **Map reveal:** after forging, the terrain sweeps in as soon as it's ready, then routes grow outward from the starting town by travel distance and towns pop in as they're reached. Rerolls replay it; tap the map to skip.
- **Fast drawing:** terrain and routes are cached as layers; each animation frame only draws the moving pixels (about 100 operations instead of ~7,400).
- **Emerald-style cursor:** D-pad or arrow keys, with a pop-up showing the name of the square under the cursor.
- **Editing:** move, add, delete and link towns; add landmarks (+ LANDMARK); paint land, water and mountains; paint land cover with eight cover brushes (FOREST, WETLAND, DESERT, SNOW, DRY GRASS, MANGROVE, TUNDRA, ERASE), one sub-square at a time. Cover brushes change the look only: elevation, route names and weather stay as they are. Painted cover survives rerolls and undo, and is kept in the auto-save and in EXPORT JSON (like all hand edits, it isn't in share links); rename, resize and rotate cities.
- **Region title bar:** an auto-suggested region name above the town map, from the most prominent named feature (a mountain range, then a sea or bay, then a landform, then the biggest city): e.g. WASATCH, CHESAPEAKE. Tap it to rename.
- **Towns & routes list:** every town, landmark and route in one list. Tap a row to jump the cursor there, ✎ to rename.
- **Real-map overlay:** lay the finished town map over the live map at its true position and rotation, with an opacity slider, to check it against the real geography.
- **Share links:** 🔗 Share Link copies a URL that rebuilds the same region (frame, scale, rotation, seed, layout number and settings). Hand edits like moved towns, locks or renamed routes aren't in links; share the exported JSON for those.
- **Reroll:** same area, different towns and landmarks, with no new downloads. Each layout has a number (#0 = best-ranked picks), and the same number always rebuilds the same layout. Uses the current Extra routes / landmark settings, so you can change those and reroll.
- **Lock:** lock any town or landmark from its info box (gold padlock on the map). Locked places survive rerolls exactly where they are, can't be deleted until unlocked, and routes you renamed keep their names as long as the same two towns stay connected.
- **Undo/redo:** every edit (moving, adding, deleting, linking, painting, renaming, sliders, re-route, even forging a new region) can be undone, 50 steps back. Buttons or Ctrl+Z / Ctrl+Y.
- **Auto-save:** your current region is saved in this browser and comes back when you reopen the page.
- **Export / import:** a poster PNG (title, the map, north arrow, scale bar in km and miles, a legend in the current theme, and data credits), a plain 4× map PNG for game assets, and JSON with a 28×15 `MAPSEC_*` layout, terrain sub-grid, towns and routes. The JSON also carries the full editor state, so **Import JSON** reopens it exactly where you left off (older exports import too, minus elevation and road data).

## Usage

1. Open the site (https://ajdur96.github.io/poke-region-map/), or run `python -m http.server` in this folder and open `http://localhost:8000`. Opening the file directly won't load the bundled data or the map tiles.
2. Pick a **Grid**: Emerald 28×15 (default), Sinnoh (Platinum) 28×23, HGSS (Johto only) 26×17, or HGSS (Johto + Kanto) 45×17. The DS sizes come from the pokeplatinum and pokeheartgold decomps (Platinum's Town Map cursor covers columns 1–28 and rows 6–28; the HGSS PokéGear map scrolls over rows 1–17 and columns 1–26 for Johto, 1–45 once Kanto opens). Every grid keeps Emerald's 8×8-pixel squares, so a DS grid is a bigger map, not finer detail. The region keeps its grid through rerolls, undo, saves, JSON and share links. **Export to pokeemerald works on the Emerald grid only for now**; PNG and JSON work on all three.
   Then search or pan so the dashed frame covers your region. Rotate the frame in 15° steps to fit coastlines or valleys, and type an exact **km per square** (minimum 0.112, about 1:50,000 at the OGC 0.28 mm pixel; no maximum). Rotated maps get a north arrow.
3. Set the number of towns and extra routes, then press **Forge Region**.
4. Edit as needed, then export.

### The dashboard

The whole app is one screen, with four tabs along the top. Each tab shows only its own options.

- **Map**: the settings rail on the left (**Area**, **Map display**, **Edit**, **Export & share**; **⚙ Settings** hides it), the town map in the middle (its **Region / Real earth** switch flips to the real map you frame your area on), and the inspector on the right with the **Towns & routes** list under it. Forging or importing shows the town map. Tap a square to move the cursor (keyboard arrows work too).
- **Overworld**: the 3×3 overworld in a fixed viewport: FIT shows all of it, − / + or the mouse wheel zoom (past full size), and dragging pans. On the left, the town map with a **Town map / Region plan** switch, the arrow pad (the overworld follows it, the keyboard arrows and any square, town or route you click, but not hovering), and the overworld's details: the tile under the pointer, the colour key and the report.
- **Dex**: three columns.
  - **Left, the spawn map:** the picked Pokémon's squares on the town map in 5 fixed steps of encounter odds, each about twice the one below: very rare (3% or less, pale yellow), rare (3–7%), uncommon (7–15%), common (15–30%) and very common (30% or more, deep purple), with a legend; the step is the Pokémon's best odds in that square in any method and time of day; an evolution's squares are its family's (the wild tables list the basic stage; later stages turn up as the encounters scale with badges), across every generation, so Wyrdeer shows Stantler's squares. Under it, the **Pokédex** options: **Wild generations** decide which families can appear in the wild (Gen 1–3 data so far), **Starter generations** which ones the starters may come from, and **Restored biomes** has a switch for every biome of the region, which shows its maps with their wild Pokémon before or after habitat restoration. Changing any of them regenerates the wild encounters at once, and everything here follows. They are saved with the region (JSON export, auto-save) and carried by share links (`gens=`, `sgens=`, `var=`).
  - **Middle:** the **Regional Pokédex** as a sprite grid (every species in the families found in the wild; dashed = reached by evolving), then the **starters** and the type representation, from the [starter generator](starters/) in embedded mode. Type representation is measured against the wild encounters, and the starter trio comes from families not found in the wild, of the least represented type that has a valid trio.
  - **Right:** the **trophic pyramid** for the square last clicked on the spawn map, read straight from this region's encounter tables (no files to load). Its Pokémon are coloured by how they're found (grass, surf, fishing, Rock Smash; split colours when more than one).
  Picking a Pokémon in the Pokédex or the pyramid picks it in both, and on the spawn map.
- **Sources**: data credits; the methodology write-up will go here.

The real map keeps its size while hidden, so switching tabs never changes km per square. The chosen tab is remembered. On phones the panels stack.

## Export to pokeemerald

**EXPORT TO POKEEMERALD** downloads a ZIP for a [pret/pokeemerald](https://github.com/pret/pokeemerald) or [pokeemerald-expansion](https://github.com/rh-hideout/pokeemerald-expansion) checkout (tested on expansion `master` and `upcoming`, including its smol-compressed graphics):

1. Unzip it anywhere.
2. `python apply_to_pokeemerald.py /path/to/pokeemerald`
3. `make`

How it fits into Emerald:

- **Existing map-section IDs are reused, not added.** MAPSEC IDs are referenced all over the game and stored in one byte (213 already exist), so your towns take the Hoenn town slots in journey order (your starting town becomes `MAPSEC_LITTLEROOT_TOWN`), routes take `MAPSEC_ROUTE_101` onward, and up to 24 landmarks take cave/landmark slots like `MAPSEC_MT_CHIMNEY`, then Kanto dungeons that Emerald never visits, like `MAPSEC_MT_MOON`. On the expansion, the script then also changes one line of `include/regions.h`, so the game doesn't open FireRed's Kanto map inside those landmarks. `MAPSEC_SAFARI_ZONE` is left for the Safari Zone. Only names and positions change, so everything still compiles. `region_export.json` and the README in the ZIP list the mapping.
- **Names** are romanized if needed, converted to the game's character set and fit to 16 characters (`MAP_NAME_LENGTH`), abbreviating common words first (MT., L., R., XING…).
- **Map picture** in Emerald's exact format: a 64×64 affine tilemap (`map.bin`, one byte per tile, map grid at tile (1, 2)), 8-bit tiles (`map.png`, at most 256; near-duplicates are merged if needed, never under a town or landmark marker; the Sinnoh style exports its lowland without the soft patches so it fits) and a 48-colour palette (`map.pal`) loaded at index 112. Verified with pokeemerald's own `gbagfx`.
- The script edits `region_map_sections.json`, rewrites `region_map_layout.h` (keeping your file's declaration), installs the graphics and updates `-num_tiles`. Each changed file is backed up once as `*.forge-backup`.
- Fly destinations and maps still point at the original Hoenn maps until you build your own; unused Hoenn sections keep their names and positions but aren't on the map.
- Not yet included: the separate **Pokédex area map** (`graphics/pokedex/region_map.png`), which both projects use on the Pokédex "Area" screen; it still shows Hoenn.

`tools/apply_to_pokeemerald.py` is the install script (the site includes it in each ZIP).

## Place names in other scripts

Names are shown in Latin letters. The forge first uses OpenStreetMap's English or Latin-script name tags (`name:en`, `int_name`, `name:latin`, `name:xx-Latn`), then keeps the Latin half of mixed names like "Sidi Senoussi سيدي سنوسي", and only then romanizes the local script automatically. The original name stays in the town's info box. Automatic romanization is letter-by-letter, so it can read oddly: Japanese kanji get Chinese readings (名古屋 → "Mingguwu"), and Arabic or Hebrew come out without vowels. The info box flags these so you can use RENAME.

## Data sources

- Roads, rivers, lakes, cities, peaks: [Natural Earth](https://www.naturalearthdata.com) 1:10m (public domain)
- Towns over 1,000 people: [GeoNames](https://www.geonames.org) (CC BY 4.0), via [lutangar/cities.json](https://github.com/lutangar/cities.json)
- Map tiles, villages, neighborhoods, extra landmarks, streams: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (tiles and Overpass API)
- Elevation: [Terrarium tiles](https://registry.opendata.aws/terrain-tiles/) (AWS Open Data)
- Place search: Nominatim
- Extra towns and landmarks: [Wikidata](https://www.wikidata.org) (CC0)
- Land cover: © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium (CC BY 4.0), served by Microsoft Planetary Computer
- Climate: Rubel, Brugger, Haslinger & Auer (2017), Köppen-Geiger 1986–2010 at 100 arc-seconds, via the kgcpy package (BSD)
- Romanization: [any-ascii](https://github.com/anyascii/anyascii) (ISC), in `vendor/any-ascii.js`, loaded only when a region needs it

### Rebuilding the bundled data

1. Download the Natural Earth GeoJSON layers used in `tools/build_static_data.py` from [natural-earth-vector](https://github.com/nvkelso/natural-earth-vector/tree/master/geojson), and `cities.json` from lutangar/cities.json saved as `geonames_cities1000.json`, into one folder.
2. `pip install shapely`
3. `python tools/build_static_data.py <that folder>`

## License

The code is under the MIT License (see [LICENSE](LICENSE)). Some data files are not: files derived from Bulbapedia are under CC BY-NC-SA 2.5, which keeps the Forge non-commercial. [NOTICE](NOTICE) lists those files and credits every outside source. Pokémon names and game assets are © Nintendo / Creatures Inc. / GAME FREAK inc.; this is a non-commercial fan project, not affiliated with or endorsed by them.

## Status

Prototype. The region map already exports to pokeemerald (see Export to pokeemerald). Next is M1 First boot, a ROM built and booted from Forge output.
