# Restoration tasks, roles and the region check (2026-12-28)

1. **Phase** habitat restoration (encounters › Stage 7). Branch `claude/project-thread-lqlft4`.
2. **Added:**
    - `docs/specs/restoration-tasks.md`: the 25 tasks, the role rules, the minigame idea and what is open.
    - `encounters/restorationData.js`: tasks and roles as data, with the owner's vetoes.
    - `encounters/restorationCheck.js`: whether a region can cast its tasks. The Forge runs it with the zone export; it also runs from the command line.
3. **Tested** on made-up tables, on the Chesapeake, Page and Vatnajökull exports, and by exporting Arlington and the demo from the real page.
4. **How the lists were made:** PokeAPI's data and our profiles for body, home and diet; the engine's own level-up and TM lists for moves. The scripts are not in the repo. To veto a Pokémon, move its number from `pokemon` to `vetoed`.
5. **For Hub:**
    - C4 has to host the tasks. They need followers, a record of the biome a Pokémon was caught in, and scripted map changes.
    - Tasks returning as minigames is new, and adds a second Dex goal per biome.
6. **Questions for the owner:** the minigames' rewards, and whether a task can be replayed at any time. Whether Arlington needs a third Pavement breaker, since the Rock Smash gym already lets others in.
7. **Next step:** the before and after tables. Then add the newcomer to the check, and build depaving (T7) as the first task.
