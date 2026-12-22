# Forge and Release handoff, 2026-12-22 (R1: 24 landmarks, 16 towns)

## 1. Phase, branch, PR, account
R1. Branch `claude/project-thread-rx3lwe`, PR 20, Account A. First committed the Hub delivery Update block (PR 19).
- `src/export/pokeemerald/slots.js` (new): town, route and landmark map sections in one place. 24 landmarks: 15 Hoenn names, then 9 Kanto dungeons. `MAPSEC_SAFARI_ZONE` is reserved.
- `src/forge/townPacking.js` (new): 16 towns, the town gap, and a swap step for when picking the biggest places first boxes others in. Tested by `tests/forge/testForgeSlots.js`.
- The Towns slider is gone. Old share links and saves still open; a link's town count is ignored, so its layout can differ.
- Generated landmarks that would need a 35th route are left out, with a note.
- Export picture: route tiles no longer merge into tiles of another shape at the 256-tile limit, which left gaps at route corners.
- `tools/apply_to_pokeemerald.py`: when a landmark borrows a Kanto name, `include/regions.h` treats Kanto sections as Kanto only in FireRed/LeafGreen builds.
- `tests/emu/townMapTest.py`: also moves the cursor to a borrowed landmark, and opens the map with the player inside it.
- Demo seeds 1 to 60: 16 towns each, all export. Before the swap step, seeds 1, 5 and 11 had 15, 15 and 13.

## 2. Decisions logged
How short regions are filled: story › Towns (Decided 2026-12-21). PL-15 and PL-20 are built.

## 3. For Hub
- **Wrecks repeat** and sit on water routes (dungeons › Placement, 2026-12-21). Their encounter tables are thin: some floors have one walking species, one has none. For Encounters.
- **Register:** give the short-region order an ID (story › Towns). `fillTowns` in `src/forge/townPacking.js` builds it.
- **Overworld:** town maps now include floating towns, which need a Pacifidlog-style layout.
- **X8:** the prebuilt engine needs the `include/regions.h` change built in, since any region may borrow Kanto names.
- **X5:** `region_map.c` redirects Petalburg Woods, Jagged Pass, Mt. Pyre and Sky Pillar to the Hoenn route beside them (`sRegionMap_SpecialPlaceLocations`), which the Pokédex area map uses. Landmarks with those names need that table cleared.
- Real frames, bundled place data only (Wikidata and OpenStreetMap were blocked here): Arlington at 1, 2 and 5 km per square makes 16 without help. With the short-region step, Salt Lake (13 before), the Bahamas (10), Page (2) and Central Nevada (0) make 16. Faroe and Hawaii run out of land at 11 and 6; the rest float, so they make 16 too.
- Names cut to 16 characters can turn a landmark into a town: "Umberford Town Trailhead" becomes "UMBERFORD TN.".

## 4. Questions for the owner
None open.

## 5. Next step
R1 is done. Engine C: X8, starting with one sign's script loaded as data. This section's next phase is F2.

## 6. Sessions spent
R1: 1.
