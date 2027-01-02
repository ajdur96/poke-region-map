# Overworld handoff: Pokémon Centers and Marts open, 2026-12-31

1. **Phase:** O8a, towns. Branch `claude/project-thread-yqpzv5`, Account A.
2. **Done:** `tools/export/townRooms.py` gives every town's Center (two floors) and Mart its rooms, doors and heal location; `engine/townRooms` has the Mart's shelves by badges. `solvedRegion.py` always adds them, so nothing has to be turned on.
3. **For other sessions:** a package now has `healLocations` and `region.rooms`. `town3x3-package` and `deck-towns-package` are exported again; the other packages with towns get their rooms the next time they are exported.
4. **Checked:** `townRoomsTest.py`, in `export.yml` after the town's walk; `testSolvedRegion.py`.
5. **Decisions logged:** overworld.md › Pokémon Centers and Marts; › Emerald's other places.
6. **Known limits:** 16 towns. No blackout has been played.
7. **Next step:** the owner's answers on the fossil lab, the hot spring shop and the Day Care.
