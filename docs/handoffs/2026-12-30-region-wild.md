# Handoff: wild Pokémon on a solved region's maps (2026-12-30)

1. **What changed**
    - `encounters/restorationTables.js`: the Forge's `wild_encounters.json` has `places`, the square of every map and the floor of every dungeon map.
    - `tools/export/regionWild.py`: joins that file to a package of `solvedRegion.py` and writes the region file for `regionBlock.py --region`. It stops when the two come from different plans.
    - A town without a lot is restored with the closest town that has one. A town map with nothing green gets the closest town map's grass Pokémon.
2. **How to give a region its wild Pokémon**
    - Export the tables from the Forge in the same state the solver's plan came from.
    - `solvedRegion.py solved.json PKG --name Arlington`, then `buildRom.py PKG --engine ENGINE --quick-start`.
    - `regionWild.py PKG wild_encounters.json --out region.json`, `engineManifest.py`, then `regionBlock.py ENGINE/pokeemerald.gba OUT.gba --engine ENGINE --region region.json --manifest MANIFEST`.
3. **Checked**
    - Arlington: 138 squares and 45 dungeon floors all have tables, 55 spots, 210 KB of the 4 MB block.
    - In the emulator, the lot of Schneider Triangle from start to end: a Pokémon caught in that town, all six squares, that town restored and no other.
4. **Not done**
    - A dungeon's extra floors (a mountain's peak, a sea cave's seabed) have no tables: the Forge makes three floors.
    - The step from the Forge's export to the solver's plan is still not in the repo, and Arlington's export stays out of it.
5. **Next (owner, 2026-12-30):** the forest task (T2, hollow logs), then grassland (T4), then the job lot.
