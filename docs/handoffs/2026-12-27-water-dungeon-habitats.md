# Water, dungeon and repeat cap rules for restoration (2026-12-27)

**Read this before building Stage 7's habitats or after tables.** It continues `2026-12-25-habitat-rules.md`. Documents only; nothing is built.

1. **Branch** `claude/project-thread-bb3jw7`. Tests were scratch runs on a copy of the generator, not in the repo.
2. **Water maps** (Proposed, except where marked). A map is a water map when at least half of it is water. The first row that fits names it:

    | Biome | When | Source |
    |---|---|---|
    | F3 Reservoirs and canals | People built it | GLWD v2 class 3, or OpenStreetMap |
    | FM1 Estuaries | River water mixed with sea, 0.5 ppt or more | GLWD class 5 plus a salinity check |
    | F1 Rivers | Flows and is fresh, even if tidal | GLWD classes 4 and 7, or a river line |
    | F2 Lakes | Still, inland, fresh or salty | GLWD classes 1, 2 and 6, plus the Forge's lake test |
    | M1 Coastal sea | Sea to 200 m deep; sheltered salt water too (**owner**) | GEBCO |
    | M2 Open ocean | Sea deeper than 200 m | GEBCO |

    - A landmark named for its water, such as a reservoir, counts from a quarter water.
    - Other maps with some water keep their land biome. Their Surf and fishing tables still follow the kind of water, and change when the map's own biome is restored.
    - Land beside salt water: MFT1 when marsh or mangrove wins the land rule and touches salt water (by fresh water it is TF1). A map that is a quarter to half salt water is MT1 if its shore is mostly natural, MT3 if mostly built up. MT2 is not placed.
3. **Dungeons** (Proposed, except the two rows marked **owner**):

    | Dungeon | Biome |
    |---|---|
    | Cave, lava cave | S1 |
    | Ice cave | T6 |
    | Sea cave | SM1 on salt water, otherwise S1 |
    | Mine | S2 |
    | Sewer | SF2 |
    | Deep forest | T2, or T1 in a tropical climate (Köppen A) |
    | Swamp | TF1 |
    | Shipwreck | M4 at sea, otherwise that water's biome |
    | Dive spot | M3 below 200 m, otherwise the water above it |
    | Mansion, power plant, trick house, landfill (**owner**) | T7, even outside a town |
    | Cemetery, ruins, tower (**owner**) | The map it stands on |

4. **Repeat cap (owner):** after restoration, no family is on more than 35% of outdoor maps. Before restoration there is no cap.
    - **Exception to "keep and add":** a restored map keeps its before Pokémon, unless one belongs to a family over the cap. That family keeps its best fitting maps and leaves the rest, and each spot it leaves is refilled.
    - **Method tested:** count the before maps per family and drop the worst fitting ones over the cap. While filling after tables, reserve room for maps that still hold the family, so a new placement never pushes it over.

    | | Top family before | Top family after, uncapped | After, capped | Spots dropped | Species after |
    |---|---|---|---|---|---|
    | Arlington | 44% | 44% | 35% | 16 | 360 |
    | Cascade | 39% | 37% | 33% | 4 | 410 |
    | Wasatch | 29% | 24% | 24% | 0 | 481 |

    - Table sizes and habitat fit barely changed. The table above uses a flat 3 new Pokémon per map.
    - **Retested with PR 67's 2 to 4 new Pokémon:** the capped top shares and dropped spots are the same (35%, 33%, 24%; 16, 4, 0). Species after: 359 to 364, 410 to 414, 479 to 486. PR 67 doesn't say how natural land is scaled, so three ways were tried: lowest to highest map, 10th to 90th percentile, and equal thirds.
    - Rejected: a stronger repeat factor (0.5 before, 0.4 after). It gave 552 to 653 species, over the 550 limit.
    - **No map gets less than before (owner):** after filling, compare each table (method and time of day) with its before table. If it is short, bring back pushed out Pokémon from that table until it isn't.
        - **Why tables shrink:** nearly always suburbs Pokémon leaving paved maps, mostly at night. Without the rule, 11 of Arlington's 105 maps and 4 of Cascade's 76 have a short table; Wasatch has none.
        - **Who stays (Claude's choice):** first any that would lose their last home in the region, then the one that fills the most short times of day, then the one on the fewest maps. Each gets a 4% share.
        - **With the cap:** if only a capped Pokémon could fill the spot, it stays there and leaves another map instead. This happened once, with Toedscool in a Cascade Rock Smash table.
        - **Result:** no short tables in any region. 18 Pokémon spots stay in Arlington, 4 in Cascade. The top shares don't move, and species after are 367, 414 and 486 (natural land scaled lowest to highest). Ralts (Arlington, Cascade) and Shuppet (Wasatch) still lose their last home and need the earlier safeguard.
5. **Checked only on paper:** Arlington would have 8 biomes. The Forge calls the Potomac there sea; it is tidal but fresh, so it should be F1. Cascade's and Wasatch's zone files hold no dungeons.
6. **Still open:** a salinity source (GLWD may call the fresh, tidal Potomac an estuary); finding dunes and sea cliffs for MT2. GLWD v2 is not in the Forge yet.
7. **For Hub:** none.
8. **Next step:** after PR 67 merges, remove "How after tables get under the 35% limit" from Stage 7's open list. It was left in place because PR 67 edits the lines beside it.
