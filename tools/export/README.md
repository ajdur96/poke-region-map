# Export and build (X1 to X4)

Turns a package into a ROM built on the pinned engine (pokeemerald-expansion 1.17.2, `79dd436`, EN-01).
Python 3 standard library only.

| File | What it does |
|---|---|
| `mapFormat.py` | The package map format `poke-region-map-map/1`: one JSON file per map holding its `map.json` (verbatim), its layouts.json entry, and block data split into `metatile`, `collision` and `elevation` grids plus the border. Reads from and writes to an engine checkout. |
| `exportMap.py` | Engine maps → a package folder (`forge_package.json` + `maps/*.json`). |
| `budget.py` | Engine limits: MAPSECs below `METLOC_SPECIAL_EGG`, map groups and numbers in one byte, `(w+15)×(h+14) ≤ 10,240`, tileset metatile slots and every used metatile ID. Vanilla's own 7 breaches are in `budgetBaseline.json` and reported as known. |
| `buildRom.py` | The harness: clone or reuse the pinned engine, reset it, apply a package, check the budget, `make`, write `build_report.json`. |
| `encounters.py` | Installs a Forge wild-encounter export (X3): the Forge tables replace the engine's for the chosen maps, every other table stays, `OW_TIME_OF_DAY_ENCOUNTERS` goes TRUE, and a manifest (EN-03: seed, generator, settings, licence) goes next to the build report. Checks slot layout, slot counts, levels, species and map constants, and labels. |
| `regionBlock.py` | Writes a region into an already built ROM's data block, with no recompiling (X7, X8): map layouts, new maps, and with `--region` headers, connections, events, trainers, wild encounters, the Town Map, Fly and heal locations. New maps and `--region` need the engine manifest. |
| `regionEvents.py` | Headers, connections, people, signs, triggers, warps and trainers for the block, as the engine's own structs and script bytecode. Its docstring describes the `poke-region-map-region/1` file, which takes the fields of a `map.json`; `tests/fixtures/region-events/` has one. |
| `regionEncounters.py` | The Forge's wild encounter tables for the block, named in the region file under `"encounters"`, as the engine's own structs, with each map's badge levels and evolutions and, for a file with both, its tables before and after habitat restoration (`zone_progression`, C2). |
| `regionWild.py` | The Forge's `wild_encounters.json` and a package `solvedRegion.py` made from the same region → the region file that puts its wild Pokémon on the package's maps and dungeon floors, with `regionBlock.py --region`. A town without a lot is restored with the closest town that has one. |
| `regionTownMap.py` | The Forge's Town Map export for the block, named in the region file under `"townMap"`: names and positions of map sections, the grid, and the picture for both the region map and the Pokédex's area page. |
| `regionHealing.py` | Where Fly lands and a blackout ends, for the block: `"healLocations"` in the region file, in the fields of the engine's `heal_locations.json`. |
| `engineManifest.py` | After a build: every constant name's number and every event script's address, saved with the ROM's SHA-1. `regionBlock.py` needs it for region files and new maps. |
| `solvedRegion.py` | X4: solver output (`overworld/solver/runPair.js`) → a package of new maps, one per square, `<Name>_<x>_<y>` in their own map group, joined by connections across every seam, with a `quickStart` spot on the road. New maps get an empty `scripts.inc` and their include line from `buildRom.py`, which also makes the name banner show only when the name changes. |
| `townRooms.py` | The rooms behind every town's Pokémon Center and Mart, for `solvedRegion.py`, and its heal locations, which `buildRom.py` writes (`"healLocations"` in the package). `tests/emu/townRoomsTest.py` plays them. |
| `quickStart.py` | Patches a build so New Game starts on Route 101 with one Pokémon (Mudkip Lv 10 unless `--starter`): `buildRom.py --quick-start`, and the emulator tests. The wall clock is never set, so the game's hour is the cartridge clock's. |
| `makeTownMapFixture.js` | Makes the slice fixture's Town Map with the Forge's own export code (needs Playwright). |
| `testEncounters.py` | Installer unit tests on a stand-in engine; with `ENGINE_DIR` set, the encounter-slice fixture on the real files. |
| `testMapFormat.py` | Bit-packing unit tests; with `ENGINE_DIR` set, all 935 vanilla maps round-trip. |

## Package

```
my-package/
  forge_package.json     {"format": "poke-region-map-package/1", "engine": {...pin...},
                          "townMap": "town_map/",                 (optional: a Forge Town Map export)
                          "maps": [{"file": "maps/Route101.json"}],
                          "encounters": {"tables": "encounters/wild_encounters.json",
                                         "log": "encounters/encounters_log.json",     (optional)
                                         "maps": {"MAP_ROUTE_1_2": "MAP_ROUTE101"}}}  (optional)
  maps/Route101.json
  encounters/            the two files the Forge's ENCOUNTER TABLES button downloads, unchanged
```

`encounters.maps` picks Forge maps and the engine map each replaces. Without it every Forge map must
already exist in the engine, which only happens once X4/X5 bring the region's own maps.

`tests/fixtures/route101-package/` is vanilla Route 101 exported unchanged. Applying it to a clean engine
changes no file, which proves the format carries everything that map needs (X2's round trip).

`tests/fixtures/grass3x3-package/` is X4: the solver's 3×3 grassland region (fixture `grass3x3`), nine new maps.
Regenerate it with

```
node overworld/solver/runPair.js overworld/solver/fixtures/grass3x3.json
python3 tools/export/solvedRegion.py overworld/solver/out/grass3x3.json tests/fixtures/grass3x3-package --name Grass3x3 --start 1,1
```

and `node overworld/solver/testSolver.js` checks the committed package still matches the solver.

`tests/fixtures/encounter-slice-package/` is the X3 slice: the Forge's tables for the test region's
"Route 1" square 2 (seed 7) installed on vanilla Route 101, all four times of day, plus a Forge Town Map
(fictional region "Nimbus") as the game's region map. See its README.

## Run it

```
# apply and check only (no compiler needed)
python3 tools/export/buildRom.py tests/fixtures/route101-package --no-build

# full build: needs arm-none-eabi-gcc 13+ and pkg-config (Ubuntu 24.04 packages; on Windows use WSL
# with Ubuntu 24.04; an older compiler failed on the engine's C on 2026-12-17) or devkitARM
python3 tools/export/buildRom.py tests/fixtures/route101-package
```

To try a build by hand without the intro, add `--quick-start` (optionally `--starter SPECIES_TREECKO`):
New Game puts you on Route 101 with one Pokémon and the PokéNav (Start > PokéNav > map shows the Town Map). In mGBA, Tools > Game Overrides > Realtime clock sets
the hour, and with quick start the game's time of day follows it directly. Not for release ROMs.

To try the depaving task (T7): `python3 tools/export/playDepaving.py` writes `depaving.gba`.

The harness clones the engine to `~/.cache/poke-region-map/pokeemerald-expansion` on first run and only
resets checkouts it cloned itself.

CI (`.github/workflows/export.yml`) round-trips every vanilla map, checks the budget, builds the
fixture ROM on GitHub's runner, and then boots a test build in headless mGBA and walks Route 101
(`tests/emu/walkTest.py`: path, a fence, the Oldale connection both ways, a ledge hop and the blocked
climb), opens the region map from the PokéNav and compares it with the Forge's export, picture and names
(`tests/emu/townMapTest.py`), then rolls wild encounters in its grass with the cartridge clock at 08:30, 13:30, 19:30 and
23:30 (`tests/emu/encounterTest.py`): each roll must be the game's own time of day and a species from
that time's Forge table. Last, it builds the 3×3 region with the quick start on its centre square and walks a
tour through all nine squares (`tests/emu/regionWalkTest.py`), checking map and tile after every step and saving
a screenshot at every seam crossing. It runs on pull requests and on `main` whenever these files change, or by hand
from the Actions tab. A branch without a pull request does not build.

## Not yet

- The game still titles the region map "HOENN MAP"; the Forge's region name isn't written into the ROM yet.
- New maps carry placeholder MAPSEC, music and weather, and no encounter tables, until X5. Until then Forge
  encounter tables go onto existing engine maps through `encounters.maps`.
- Levels are the Forge's placeholder (5) until badge scaling (C2).
- The Forge log does not record data versions (profiles, land cover, climate), so the manifest can't.
