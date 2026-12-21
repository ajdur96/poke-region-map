# Build and Export handoff, 2026-12-21 (Town Map in game, closes M1)

## 1. Phase, branch, PR, account
Town Map check for M1 (owner: yes, 2026-12-21). Branch `claude/project-thread-m16i01`, PR [M1], Account A.
- First committed the Hub check-in Update block (PR 17, `7fd34e5`).
- `tests/fixtures/encounter-slice-package/townMap/`: a Forge Town Map export, fictional region "Nimbus" (offline demo, seed 1), made by `tools/export/makeTownMapFixture.js`. The one CI ROM now holds a walkable vanilla route, Forge encounter tables and a Forge Town Map.
- `tools/export/quickStart.py`: the quick start also gives the PokéNav.
- `tests/emu/townMapTest.py` + `townMapDriver.c`: opens the region map from the PokéNav in headless mGBA. All 28,559 map pixels not under a panel or the cursor match the export; Route 101 and one town, route and landmark show the Forge's names. A changed tile and a changed name both fail it.
- Tests run here (GCC 13.2.1): harness build, Town Map test, exporter unit tests. The full emulator suite runs in CI on the PR.

## 2. Decisions logged
None.

## 3. For Hub
- **M1:** every box holds once this PR is merged with "Export and build" green.
- **Conflict 2 blocks ordinary exports (R1):** the Forge places up to 24 landmarks, the exporter stops above 16. With default settings, all 12 demo seeds tried (1 to 12) made 17 or 18, so the pokeemerald export refused each one until a landmark was deleted. Not checked on a real region. Suggest pulling the exporter half of R1 forward.
- The game still titles the map "HOENN MAP"; the Forge's region name isn't written into the ROM. Belongs with X5.
- Names cut to 16 characters can read badly ("NIMBUS RNG. PA 2", "MARROWVALE DOW 2").

## 4. Questions for the owner
- None open.

## 5. Next step
Hub review of PL-08. PR 14 (X4) also edits `export.yml`, `quickStart.py` and the export README; whichever merges second merges `main` in.

## 6. Sessions spent
M1 Town Map check: 1.
