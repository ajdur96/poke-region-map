# Before and after encounter tables (2026-12-28)

1. **Phase** habitat restoration (encounters › Stage 7). Branch `claude/project-thread-lqlft4`, PR 77.
2. **Added:**
    - `encounters/restorationTables.js`: `build()` returns both sets of tables, each map's biome and tags, each biome's Dex, and its `locals`, the families the player must catch (owner, location quotient of 1 or more). `RULES` holds every number.
    - `encounters/encounterGen.js`: `opt.restore` carries the tags, the cap and who stays. Without it the output is unchanged, byte for byte.
    - `encounters/restorationCheck.js`: counts helpers from the before tables and the newcomer from the after tables.
    - The Forge: a Habitats menu on the Dex page (today, before, after), and `restorationTables` in the zone export.
3. **Tested** on Cascade, Wasatch, Arlington, Chesapeake, Page and Vatnajökull, two seeds each, and by exporting Arlington and the demo from the real page. One map's tables: `node encounters/restorationTables.js <zones.json> --map "part of a name"`.
4. **Different from the prototype** in `tools/experiments/habitatTags/`: towns and dungeons are restored too, the cliff list is the owner's wider one, and a Pokémon must keep one of its own maps. That is why the species counts are higher than in the older handoffs.
5. **Must be tuned** (owner): the tag shares in `RULES`.
6. **For Hub:** the game needs a second set of wild tables per map, and a flag per biome that switches them. The Pokédex or the professor has to show who is a local.
7. **Questions for the owner:** whether a new Pokémon may become the most common on its map.
8. **Not built:** the livestock map, the game side, and leaving restored Pokémon out of the Safari Zone, which still compares with today's tables.
9. **Next step:** the game side of the switch, then depaving (T7) as the first task.
