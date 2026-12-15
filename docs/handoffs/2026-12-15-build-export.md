# Build and Export handoff, 2026-12-15 (F1)

## 1. Phase and branch
F1 Docs, CI, licence, on `build-export/f1-foundation` (PR 2).
- First committed the Hub kickoff Update block on `docs/2026-12-15-hub-kickoff`, merged as PR 1 (`e49f587`).
- `.github/workflows/tests.yml`: runs every tracked `test*.js` (8 files, outside `vendor/`) on Node 22, on each push and pull request. Green.
- `LICENSE`: MIT, Copyright (c) 2026 Avery James Durham (PL-14).
- `NOTICE`: CC BY-NC-SA 2.5 files named one by one (XW-02): all of `data/profiles/`, `encounters/profilesData.js`, `encounters/dungeonData.js`, `demo/index.html`, the stored Bulbapedia wikitext in `tools/profiles/originWikitext/` and `biologyWikitext/`, and generated encounter tables (owner, 2026-12-15). Nintendo / Game Freak credit for the decomp art in `overworld/tileModel.js`, `templateAtlas.js`, `patternModel.js`. Data and code credits.
- README fixes from MASTER_PLAN §7 item 5, wording approved by the owner: Status, the `overworldGen.js` row, the pyramid live page link.
- Tests: all 8 Node test files pass locally and in CI.

## 2. Decisions logged
None new in a section log. The owner's answers this phase (copyright holder name; generated encounter tables count as CC BY-NC-SA) are recorded in LICENSE and NOTICE.

## 3. For Hub
- Cloud sessions cannot push git tags or write refs through the API (HTTP 403). `ow-legacy-freeze` at `9353055` is pushed by the owner from their own machine; check `git ls-remote --tags origin`. Later tags will need the same route.
- Every `wild_encounters.json` the Forge exports is now named CC BY-NC-SA in NOTICE. X3 should carry that notice into the ROM package.
- The CHELSA v2.1 licence is blank in NOTICE: unknown. The owner believes the current use is fine.

## 4. Questions for the owner
- The CHELSA licence, when known.

## 5. Next step
X1: a script that checks out the pinned engine (1.17.2, `79dd436`), applies a Forge package, builds and reports; the budget checker; CI builds a fixture package and boots it in headless mGBA.

## 6. Sessions spent
F1: 1.
