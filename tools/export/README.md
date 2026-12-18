# Export and build (X1, X2)

Turns a package into a ROM built on the pinned engine (pokeemerald-expansion 1.17.2, `79dd436`, EN-01).
Python 3 standard library only.

| File | What it does |
|---|---|
| `mapFormat.py` | The package map format `poke-region-map-map/1`: one JSON file per map holding its `map.json` (verbatim), its layouts.json entry, and block data split into `metatile`, `collision` and `elevation` grids plus the border. Reads from and writes to an engine checkout. |
| `exportMap.py` | Engine maps → a package folder (`forge_package.json` + `maps/*.json`). |
| `budget.py` | Engine limits: MAPSECs below `METLOC_SPECIAL_EGG`, map groups and numbers in one byte, `(w+15)×(h+14) ≤ 10,240`, tileset metatile slots and every used metatile ID. Vanilla's own 7 breaches are in `budgetBaseline.json` and reported as known. |
| `buildRom.py` | The harness: clone or reuse the pinned engine, reset it, apply a package, check the budget, `make`, write `build_report.json`. |
| `testMapFormat.py` | Bit-packing unit tests; with `ENGINE_DIR` set, all 935 vanilla maps round-trip. |

## Package

```
my-package/
  forge_package.json     {"format": "poke-region-map-package/1", "engine": {...pin...},
                          "townMap": "town_map/",                 (optional: a Forge Town Map export)
                          "maps": [{"file": "maps/Route101.json"}]}
  maps/Route101.json
```

`tests/fixtures/route101-package/` is vanilla Route 101 exported unchanged. Applying it to a clean engine
changes no file, which proves the format carries everything that map needs (X2's round trip).

## Run it

```
# apply and check only (no compiler needed)
python3 tools/export/buildRom.py tests/fixtures/route101-package --no-build

# full build: needs arm-none-eabi-gcc 13+ and pkg-config (Ubuntu 24.04 packages; on Windows use WSL
# with Ubuntu 24.04; an older compiler failed on the engine's C on 2026-12-17) or devkitARM
python3 tools/export/buildRom.py tests/fixtures/route101-package
```

The harness clones the engine to `~/.cache/poke-region-map/pokeemerald-expansion` on first run and only
resets checkouts it cloned itself.

CI (`.github/workflows/export.yml`) round-trips every vanilla map, checks the budget, builds the
fixture ROM on GitHub's runner, and then boots a test build in headless mGBA and walks Route 101
(`tests/emu/walkTest.py`: path, a fence, the Oldale connection both ways, a ledge hop and the blocked
climb). It runs whenever these files change, or by hand from the Actions tab.

## Not yet

- New maps (not already in the engine) need `scripts.inc` and build wiring: X4/X5.
