# Habitat rules for restoration: catch-up (2026-12-25)

**Read this if you are working on PR 61, on habitats, or on before and after tables.** It answers three of the five open questions in the write-up "Which habitat does each map belong to?" and changes what the tags do. Discussion and tests only: nothing is built, and no decisions log was edited.

1. **Branch** `claude/project-thread-bb3jw7`, from the account that does not own PRs 60 and 61. Prototype in `tools/experiments/habitatTags/`: `node tools/experiments/habitatTags/compareTags.js` runs Cascade and Wasatch in seconds, on a temporary copy of the generator.
2. **Decided by the owner on 2026-12-25 (evening, Denver), not logged yet:**
    - **Paved and farmed routes:** the unbuilt land names the habitat, and no route is urban. The 10% minimum stays a share of the whole square. A square with nothing natural at 10% takes the commonest natural cover of the 3×3 squares around it.
    - **Slope alone** never sets a habitat. It only sets a cliff tag.
    - **The location quotient** keeps comparing with the drawn region, not the ecoregion.
    - **Tags:** suburbs (his name for the city tag), farm, cliff, haunted (ruins, cemeteries, old manors). Suburbs and farm fade after restoration, except that suburbs touching a town keep a little. Cliff and haunted stay.
    - **How tags work:** pavement and crops leave the habitat score, so suburbs Pokémon arrive only by tag. Tags together fill a fixed slice of a table. A Pokémon that fits the habitat is a native: it never leaves and it counts toward the Dex. Tagged ones don't count. The farm tag makes herd Pokémon commoner instead of adding any.
    - **Rare types:** tag slots favor types the region is short on, and Pokémon new to a map after restoration favor them "even more". The habitat minimum still applies.
3. **Claude's starting values, not confirmed:** tags together 1/3 of a table; cliff and haunted 1/6 each; suburbs after restoration 1/10; rare types at most 3 times likelier; cliff = 10% of the square at 30° or steeper; cliff Pokémon = Rock or Ground types of Mountain, Rocky or Cave habitat; the herd list.
    - Safeguard the owner has seen and not objected to: every Pokémon in a before table must still live somewhere after. The prototype patches them back and can miss one or two, so the real build should hold them in place.
4. **Corrections to the earlier write-up:**
    - Leaving pavement out never changes which cover wins the location quotient. It only changes which covers pass the minimum.
    - The generator already scores built-up land, so a tag on top would count it twice. In Arlington, suburbs Pokémon already fill 81% of daytime grass on the 29 squares that are at least half built.
    - Rattata and Miltank are Grassland only in our profiles, so they are natives there, not city or farm Pokémon. Onix is Cave only, so it needs the cliff tag.
5. **Test results** with climate, slope, tags and the rare type boost, at a repeat factor of 0.9 before and 0.75 after:

    | | Now | Before | After |
    |---|---|---|---|
    | Cascade: species, type balance (18 = even) | 371, 9.8 | 276, 9.6 | 421, 13.9 |
    | Wasatch: species, type balance | 455, 11.2 | 351, 12.1 | 467, 15.4 |
    | Arlington: species, type balance (export not in the repo) | 316, 11.1 | 256, 10.5 | 381, 13.6 |

    - **Known flaw:** the prototype redraws each after table instead of adding to it. Maps average about 7 Pokémon in day grass before and 6.5 after, and 40 to 50% of the before ones stay on their map. Claude proposes keeping the before Pokémon and adding 2 or 3; the owner has not answered.
    - Limits: haunted squares in Cascade and Wasatch are made up, because their zone files name no landmarks. Both files still mark lakes as sea.
    - Cliff squares: Cascade 6 of 76, Wasatch 23 of 63, Arlington none.
6. **Still open with the owner:** the before and after repeat factors (0.9 and 0.75 recommended; the 25% limit on repeats would then apply only after restoration), and the restoration tasks (need C4). Two problems exist with or without tags: Toedscool is on about a third of Arlington's maps, and 16 to 19% of Cascade's placements are wetter than the animal's range (target 10%).
7. **Where to read more:** `docs/decisions/encounters.md` Stage 7 on PR 61 (the design so far), PR 60 (slope per square), `encounters/encounterGen.js` and `encounters/validate.js` (scoring and targets).
8. **Next step for the account that owns PR 61:** move section 2 into Stage 7, mark the matching open items there as settled, and keep section 3 labeled as Claude's values. **For Hub:** none beyond PR 61's own note.
