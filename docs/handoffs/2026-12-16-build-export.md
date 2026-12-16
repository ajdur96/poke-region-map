# Build and Export handoff, 2026-12-16 (X1, X2 started)

## 1. Phase, branch, PR, account
X1 Build harness (and X2's round trip), branch `claude/project-thread-o6kj5a`, draft PR [X1], Account A.
- `tools/export/mapFormat.py`: package map format `poke-region-map-map/1` (map.json verbatim, layouts.json entry, metatile/collision/elevation grids, border).
- `tools/export/budget.py`: MAPSECs (limit read as `METLOC_SPECIAL_EGG` 0xFD), map groups and numbers, `(w+15)×(h+14) ≤ 10,240`, tileset slots and metatile IDs. Vanilla's 7 breaches kept in `budgetBaseline.json` as known.
- `tools/export/buildRom.py`: clone/verify the pinned engine (79dd436), reset (only checkouts it cloned), apply package (town map + maps), budget, `make`, `build_report.json`.
- `tests/fixtures/route101-package/`: vanilla Route 101 exported unchanged; applying it changes no engine file.
- `.github/workflows/export.yml`: round trip of all 935 vanilla maps, budget, fixture ROM build on GitHub runners (not a required check).
- Tests run (cloud, sparse engine clone, no compiler): unit tests and 935-map round trip pass; harness `--no-build` passes with zero changed files; a planted bad metatile fails the budget. The real `make` has not run yet; the workflow is its first run.

## 2. Decisions logged
None in a section log.

## 3. For Hub
- Package format names: `poke-region-map-package/1` (`forge_package.json`) and `poke-region-map-map/1`. Stage contract for "export package" (MASTER_PLAN › Stage contracts).
- The ROM builds on GitHub Actions because the cloud box has no ARM toolchain and the owner keeps usage low (owner chose "light here", 2026-12-16).
- The built ROM is not uploaded as a CI artifact (Nintendo code and art); only the report.

## 4. Questions for the owner
- None open.

## 5. Next step
Read the first export.yml run; fix the build if it fails. Then the headless boot and scripted walk on Route 101 (mGBA), which finishes X1 and X2's "walks in game".

## 6. Sessions spent
X1: 1.
