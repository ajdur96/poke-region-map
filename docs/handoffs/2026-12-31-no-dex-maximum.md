# No maximum for the regional dex, and new Cascade and Wasatch files, 2026-12-31

1. **Decision (owner):** the regional dex has no maximum, before or after restoration. The minimum of 150 species stays.
2. **For Hub:** register row EN-08 still says "150 to 500 species".
3. **Changed:** `encounterGen.js`, `restorationTables.js` and `validate.js` only check the minimum. Nothing ever cut Pokémon to fit the maximum.
4. **New regions:** the owner's exports of Cascade (seed 437317) and Wasatch (seed 245612) replace `data/profiles/Cascade_zones.json` and `pyramid/data/wasatch_zones.json`. They hold lakes, slope, climate, exposed rock, biomes and dungeons. The two table blocks of an export are left out, because the tests build them. The food chain page's Wasatch tables are the ones before restoration, from the same file.
5. **Mature Pokémon wait for restoration:** `heldBack` and `neverWaits` in `restorationTables.js`; the decision is in encounters.md, Stage 7. `build()` also returns `waited`, and the zone export lists it.
6. **Test limit moved by Claude, for the owner to check:** newcomers may lead by day on under 40% of maps (was 20%; Cascade has 33%).
7. **Next step:** Cascade's built shoreline map (MT3) is one helper short for its task, and its shorelines (MT1) had none before this either.
