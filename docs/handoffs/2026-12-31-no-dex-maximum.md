# No maximum for the regional dex, 2026-12-31

1. **Decision (owner):** the regional dex has no maximum, before or after restoration. The minimum of 150 species stays.
2. **For Hub:** register row EN-08 still says "150 to 500 species".
3. **Changed:** `encounterGen.js`, `restorationTables.js` and `validate.js` only check the minimum. Nothing ever cut Pokémon to fit the maximum, so no table changes.
4. **Next step:** the owner exports Wasatch again (its land cover didn't load), then the new Cascade and Wasatch files replace `data/profiles/Cascade_zones.json` and `pyramid/data/wasatch_zones.json`.
5. **To settle then:** on the new Cascade, newcomers lead by day on 28 of 133 maps. `testRestorationTables.js` allows under 20%, which is Claude's number.
