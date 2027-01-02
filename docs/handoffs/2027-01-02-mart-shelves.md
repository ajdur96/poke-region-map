# Overworld handoff: a different Mart in every town, 2027-01-02

1. **Phase:** O8a, towns. Branch `claude/project-thread-hbvua7`, Account A.
2. **Done:** `engine/townRooms/files/src/town_mart.c` holds what every Mart sells: basics that grow with each badge, 16 local shelves, and buyers who pay double. `overworld/solver/martShelves.js` gives each town of a Forge export its shelf; `tools/export/townRooms.py` writes it into the Mart's script.
3. **For other sessions:** a fixture from `fromForge.js` and the solver's output carry `"marts"` (name, squares, shelf); a package's `region.rooms` names each Mart's `shelf`. The shelves' order is the same in the C file, `martShelves.js` and `townRooms.py`, and `testMartShelves.js` checks it. The `townRooms` set now changes `src/data/items.h`, `src/item.c` and two item settings. While a town Mart is open, `GetItemSellPrice` asks `TownMart_BuyerFactor`.
4. **Checked:** `testMartShelves.js`, `testSolvedRegion.py`, `townRoomsTest.py` (the whole list at 0, 2 and 8 badges). By hand in the game: a double price, and a King's Rock used from the Bag.
5. **Decisions logged:** overworld.md › What the Marts sell, with what Claude chose kept apart.
6. **Known limits:** the exports in `tests/fixtures/forge` hold no real land cover, so the matching was tested on the saved Cascade and Wasatch squares. An inland region of 16 towns still hands out the `sea` and `beach` shelves. Only the `sea` shelf was opened in the game.
7. **Next step:** the single-use field items, then the Department Store.
