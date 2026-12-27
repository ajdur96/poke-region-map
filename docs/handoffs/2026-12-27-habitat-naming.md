# Habitat naming (2026-12-27)

1. **Phase** habitat restoration, step 1 (encounters › Stage 7). Branch `claude/project-thread-9r7617`, Account A. Full Node suite passed (49 files).
2. **Built:**
    - `encounters/habitatNames.js`: a biome for every map and dungeon, from the rules in `2026-12-25-habitat-rules.md` and `2026-12-27-water-dungeon-habitats.md`.
    - `src/forge/rockyGround.js`: bare ground on slopes of 10° or more, minus shale and loose sediment. State maps come live from Macrostrat, 12 points per square, only where a tenth of the square is bare and steep.
    - `z.water.depthM`: mean sea depth, for open ocean and deep dive spots.
    - The zone export now holds `rocky` and `habitat`. Nothing else reads them yet.
3. **Tested** by exporting Cascade and Wasatch from the real page, with live elevation, land cover and geology. The export takes about 20 seconds in Wasatch.
4. **For Hub:** none.
5. **Questions for the owner:** the location quotient floor (a third of the biggest cover), and whether open pit mines are Rocky. Both are in Stage 7's open list.
6. **Next step:** after those answers, the owner forges and exports Cascade and Wasatch again. Then tags and the before and after tables. The tables need the Rocky measurement when a region is forged, not only when it is exported.
