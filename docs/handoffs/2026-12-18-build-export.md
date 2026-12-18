# Build and Export handoff, 2026-12-18 (X3)

## 1. Phase, branch, PR, account
X3 Encounter slice, done once merged. Branch `claude/project-thread-k7e5yi`, PR 8 [X3], Account A.
- `tools/export/encounters.py`: installs the Forge's `wild_encounters.json` (package `"encounters"`: `tables`, optional `log`, optional `maps` Forge map -> engine map). Forge tables replace the engine's for those maps; all other tables and the Pyramid/Pike groups stay. `OW_TIME_OF_DAY_ENCOUNTERS` TRUE; vanilla tables fall back to Morning. Checks slot layout, slot counts, levels, species/map constants, labels.
- Label stems holding a time word (e.g. "Dayton") are renamed: the engine's `wild_encounters_to_header.py` finds the time by substring and would file `gDayton_Morning` under Day.
- Manifest (EN-03) `encounters_manifest.json` next to the build report: region, seed, generator version, settings, export time, licence (CC BY-NC-SA 2.5, NOTICE), what was installed.
- `tests/fixtures/encounter-slice-package`: test region (seed 7), `MAP_ROUTE_1_2` on Route 101.
- `tests/emu/encounterTest.py` + `encounterDriver.c`: test build logs each land roll (species + game's time of day) and skips the battle; mGBA RTC fixed (TZ=UTC) at 08:30, 13:30, 19:30, 23:30; 24 rolls each in Route 101's grass.
- CI run on PR 8 (2026-12-18): build, 19-step walk and all encounter checks pass. Night rolls: Burmy, Castform, Mareep, Trapinch; chance under the Morning table 1.7e-17. ROM sha1 now `e724d79` (the build-rom job builds the slice, not the Route 101 fixture).
- Tests run in the cloud: installer unit tests, fixture on real engine files, 935-map round trip, `--no-build` apply (2 files change), engine header script on the result, Node tests.

## 2. Decisions logged
None in a section log.

## 3. For Hub
- Until X4/X5 put the region's own maps in the engine, Forge tables go onto existing engine maps via `encounters.maps`.
- The Forge log has no data versions (profiles, land cover, climate); EN-03 wants them. Forge lane (Account B) item.
- Levels are still the Forge's placeholder 5 (C2).

## 4. Questions for the owner
- None open.

## 5. Next step
X7 delivery spike or X4 connected maps (needs O6).

## 6. Sessions spent
X3: 1.
