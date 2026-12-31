# Cycling Road handoff: the bike shop, 2026-12-31

1. **Phase:** Cycling Road, sixth piece (no phase ID yet). Branch `claude/project-thread-04hyj1`, Account A. PRs 72, 83, 84, 85, 88, 90 and 97 are merged.
2. **Done:** `overworld/solver/bikeShop.js` picks the town, swaps a house for Mauville's shop (`shop0` to `shop19` in `engine/cyclingRoad`), and puts up the sign. `solvedRegion.py` adds the room (`tools/export/bikeShopRoom.json`) and its warps. `engine/bikeShop` changes two lines of Emerald's text.
3. **Turning it on:** `"bikeShop": true` in a fixture, or `opts.bikeShop` for `fromPlan.js`. Only the fixture `deckTowns` has it.
4. **After a change to the shop's tiles:** the same order as in the handoff of 2026-12-30. `approveCyclingRoad.js` writes both sets of pairs.
5. **Checked:** `testBikeShop.js`, and `bikeShopTest.py` in `export.yml` after the timed ride.
6. **Decisions logged:** overworld.md › Cycling Road › The bike shop.
7. **Known limits:** in `bikeShopTest.py` the start must be on the shop's own square: a long route over several maps can lose a key press at a seam.
8. **Next step, on the owner's go:** read `cyclingRoad` from the Forge's export.
