# Story — Decisions Log

_Last updated: 2027-01-02_

A living record of story decisions for this project. "Why" lines record only reasons the project owner gave; decisions without a stated reason have no "Why" line. Items marked **Proposed** or listed under **Open** are not final.

---

## Concept

- A simplified version of Pokémon Emerald's story. **Superseded 2026-12-22 by ST-11: the Emerald cast in region 1 is Aqua and Magma plus Groudon and Kyogre; the plot is a new ecology plot.**
- Open world from the start: the player can immediately wander anywhere on the map (after the tutorial — see below).
- No HM gates to the story, only badge gates.
- Generally educational about ecology, plus geography and local history.
- **Story depth (decided 2026-12-22, ST-11):** "Emerald cast, new ecology plot". The owner then confirmed the cast for region 1: "Correct, those 2 pairs for region 1 cast." (Aqua and Magma; Groudon and Kyogre.) Professor, gym leaders, champion and Elite Four are drawn (see "Trilogy cast"). The owner writes the region 1 plot outline himself; its event list replaces the realignment table.

## Audience

- The owner's kids and other kids, but enjoyable for adults too if possible.

## Main goal

- Filling the Pokédex and learning about ecology is a main goal of the game.
- Becoming Champion is still part of the story.
- No trading required (to complete the Pokédex).

## Regional Pokédex

- The regional dex is the set of species the generator places in the region.
- Validation: minimum 150 species, maximum 500 (also recorded in the wild encounters log, Stage 8).

## Story scope

- Lean light for now; more can be added later.

## Towns

- Minimum 12 towns, maximum 24. **Superseded by PL-15 (2026-12-15): 16 towns.**
- **Decided 2026-12-21:** a region with fewer than 16 real towns is filled in this order: crowded towns move to nearby free land, places outside the frame lend their names, then towns float on the water like Pacifidlog. No names are made up.
- **City sizes like HGSS (decided 2026-12-24):** towns cover 1, 2, 3, 4 or 6 squares, shaped by real built-up land "as long as they don't get too oddly shaped". "I don't want to force large cities when they wouldn't actually deserve them." Built in `src/forge/cityShapes.js`. The numbers are Claude's; the owner approved the result on Arlington ("Looks great"):
  - **Caps, never quotas:** one city of 6, three of 4, two of 3, four of 2.
  - **Half footprint, half population** (owner, 2026-12-24: population "should certainly be a factor, but should we consider footprint too?"; half and half "looks pretty good"). Footprint is the connected squares at least half built-up (WorldCover) nearest the town: 12 squares score a 6, 8 a 4, 5 a 3, 2 a 2. Population scores the same sizes at 500,000, 100,000, 30,000 and 10,000. A city gets the average of the two, rounded down, and every added square is at least half built-up.
  - **No population on file, no growth:** Arlington's Schneider Triangle is a small park listed as a city, and its footprint is downtown D.C.'s.
  - **Shapes:** a pair, a row or an L of 3, a 2×2 block, a 3×2 block. No Ls, Ts or zigzags of 4, and no crosses.
  - **Habitat:** cities prefer squares no route uses, towns take at most a quarter of the walkable squares, and up to 4 extra links between neighbours replace route squares a bigger city took.
  - In the Forge only: the maps of bigger cities still have to be filled with buildings.
- One gym per town (never two gyms in one town).
- Gym towns are chosen at random.
- No rule for maximum distance between Pokémon Centers.
- Fallback story buildings (e.g., Devon branch office, nature museum, weather institute, research station) go inside existing towns; they don't add towns.

## Start town

- The start town is chosen by the user (in the generator).
- The player starts in the town with the gym that gives access to Surf (Brawly's water's edge gym). *(Brawly: leaders are now drawn, ST-14; the start town keeps the water's edge gym.)*
- That town also gives the Old Rod.
  - Why: so a player who starts on an island won't be soft locked.
- The start town's Poké Mart sells the pool floaty.
- **Exits closed until the tutorial ends (decided 2026-12-22, ST-16):** "Trigger tiles at every exit." The exporter places an invisible trigger on every exit of the start town, land and water; stepping on it plays a line and walks the player back. The tutorial's flag clears them.
- **A Surfer before the first gym (decided 2026-12-22, ST-16):** "Guarantee an Old Rod Surfer." The generator makes sure the start town's Old Rod table holds at least one species that can learn Surf.

## Tutorial

- The "What is ecology?" mission serves as the tutorial for the game.
- Based on Emerald's beginning: save Birch from a Poochyena, then go fight the rival. *(Birch becomes the region's professor slot, ST-14.)*
- **The rescue (owner, 2027-01-02; nothing built):** "the professor will be visiting from the other town to see the player. They get attacked by a Pokemon like birch and the player rescues them. They then go back to the start town and the tutorial continues." The other town is the one with the lab. It settles how the tutorial meets ST-16 with the lab out of town. Not said: which exit opens for the rescue and how far; that only this one opens, and shuts again afterwards, is Claude's reading.
- The player must complete it before starting to wander.
- What it teaches (approved): time of day (clock), first battle, starter choice, type matchups (rival battle), Pokédex / field research intro, catching, Pokémon Center, Poké Mart, Old Rod, gym rules, open world / local history signs.
- Running Shoes: removed from the tutorial — the player has them from the beginning.
- **Regions 2 and 3 (decided 2026-12-22, ST-19):** "Short welcome-back opening." A brief mission: meet the new professor, get the egg (CO-01), see the region's teams; the egg hatches at the end. The start-town exit triggers apply until it ends.

## Villain teams

- Keep Team Aqua and Team Magma. *(Region 1. Regions 2 and 3: ST-12.)*
- Field research is tied in with the Aqua/Magma story.
- **Aqua/Magma events are folded into the research missions (decided 2026-11-29).** Events are being rearranged so they match the mission subjects better (see "Proposed realignment" below). *(Still holds; which events, from the owner's outline, Part 2.)*
- Direction (to try): make many story events happen indoors, so what happens can be controlled better (e.g., when Maxie or Archie walks in, no custom walking route through generated maps is needed).
- Two parallel chains (Aqua and Magma). The paths are separate, so neither locks the other until Mt. Pyre.
- Maxie's and Archie's introductions are in one section, both after 2 badges.
- The Weather Institute and volcano summit events share one badge stage. (Under review in the realignment.) *(Pending the owner's outline, Part 2.)*
- Petalburg Woods and the Devon Goods theft are NOT merged (for now).
- The Groudon/Kyogre crisis stays outdoors: a heavy storm all over the region.
  - The clash site could still be functionally indoors as a repeated map with an entrance and an exit (e.g., a crater, forest grotto, mountain peak) — the same way Petalburg Woods is essentially indoors.
- **Team pairs, fixed order (decided 2026-12-22, ST-12):** owner: "the two pairs I have decided right now are aqua/magma, and rocket/plasma. I'd like to get another pair too." Order: "Fixed order." Third pair: "Galactic and Flare."
  - Region 1: Aqua and Magma. Region 2: Rocket and Plasma. Region 3: Galactic and Flare.
  - Each pair runs as two parallel chains, like Aqua and Magma.

### Event timeline (approved 2026-11-24; under review in the realignment)

| Badges | Aqua chain | Magma chain |
|---|---|---|
| 0 | Woods robbery | — |
| 1 | Devon office theft (+ tunnel chase) | — |
| 2 | Archie at the museum (intro) | Maxie at the meteorite (intro) |
| 3 | Weather Institute | Volcano summit |
| 4 | Mt. Pyre orbs — chains merge | ← |
| 5 | Both hideouts (either order) | ← |
| 6 | Kyogre + Space Center (either order) | ← |
| 7 | Region-wide storm | ← |
| 8 | Sky Pillar + finale mission, then the League | ← |

### Proposed realignment: story events inside missions (2026-11-29, not decided) *(Replaced by the owner's outline, Part 2.)*

Mission order is unchanged; story events move to the mission whose subject they fit.

| Badges | Mission | Story event inside it | Team |
|---|---|---|---|
| 0 | What is ecology? (tutorial) | — (Birch and the Poochyena) | — |
| 0 | Biomes and habitats | Woods robbery | Aqua |
| 1 | Who eats whom | Office theft; the stolen goods are trail cameras for predator–prey research | Aqua |
| 1 | Living together | — | — |
| 2 | Built for the place | Archie at the aquarium (intro): marine adaptations | Aqua |
| 2 | Pushing the limits | Maxie at the crater (intro): life at extremes | Magma |
| 3 | Boom or steady | — | — |
| 3 | Sharing space | Aqua and Magma fight over the same site: competitive exclusion | Both |
| 4 | Keystones and top predators | Mt. Pyre: the orbs as the keystone of land–sea balance; chains merge | Both |
| 4 | Counting life | — | — |
| 5 | After the disturbance | Volcano summit: an eruption and primary succession | Magma |
| 5 | Fresh, salt, and between | Aqua hideout at a dam/reservoir | Aqua |
| 6 | Underground | Magma hideout in a mine: Groudon awakened | Magma |
| 6 | Edges and islands | Space Center: satellite images measure fragmentation | Magma |
| 7 | Cycles and weather | Weather Institute + Kyogre awakened + the storm | Aqua / both |
| 7 | Cities and newcomers | — | — |
| 8 | Saving habitats (finale) | Sky Pillar; resolution | Both |

- Note: the Magma chain before Mt. Pyre becomes thin (the intro plus the joint fight); the Aqua and Magma chains meet at badge 3 without either locking the other.

- Submarine replacement: undecided. Options considered: drilling rig from a water facility; research dive probe; a crate of air canisters. *(Pending the owner's outline, Part 2.)*

## Story event locations

- Every story event needs a backup location for when no suitable location exists, and it must be portable to any region of the Earth (e.g., a region covering the Gobi Desert has no harbors).
- Plot devices that depend on specific geography may need to change (e.g., the submarine); the same may be needed elsewhere in the story.
- When two events want the same place: the later one falls back to the next option on its list (no sharing).
- Signs at story buildings use generic names (e.g., "the aquarium"), not real facility names.
- Approved location ideas so far:
  - Meteor Falls → crater dungeon (strongest); backup: any cave.
  - Sky Pillar → **a random location on the map that doesn't already have another dungeon (decided 2026-11-24)**; it no longer needs to be a high peak.
    - Earlier version (changed): highest peak or lighthouse.
  - Space Center → planetarium, observatory, or airport.
  - Shipyard → harbor or marina.
  - Magma Hideout → mine, quarry, or industrial plant.
  - Mt. Pyre → memorial, mausoleum, monument, historic tower, or cemetery.
  - Weather Institute → weather station, weather service office, airport tower, TV station, or university atmospheric science building.
  - Oceanic Museum → aquarium.

### Location ladders (Proposed)

Each event walks down its ladder until something fits: ① ideal real feature → ② common real feature → ③ universal fallback (always exists: a templated building in any town, a generated dungeon map, or a region extreme such as the highest point).

| Event | ① Ideal | ② Common | ③ Universal |
|---|---|---|---|
| Woods robbery | Forest | Greenest patch (NDVI): park, grove, oasis | Generated grove/grotto map |
| Devon office theft | Research lab, university | Any office/industrial building | Fictional Devon branch office in the largest town |
| Tunnel chase | Road/rail tunnel | Natural cave | Generated tunnel/cave map |
| Museum (Archie) | Aquarium | Natural history museum, any museum | Fictional nature museum in a town |
| Meteorite (Maxie) | Crater dungeon | Any cave | Generated cave map |
| Volcano summit | Volcanic peak | Highest/rockiest peak | Generated summit map on the highest point |
| Weather Institute | Weather station, weather service office, airport tower, TV station, university atmospheric science | Radio/TV mast | Fictional weather institute in a town |
| Mt. Pyre | Memorial, mausoleum, monument, historic tower, cemetery | Any historic site | Generated memorial map |
| Magma Hideout | Mine, quarry, industrial plant | Cave in rocky/volcanic terrain | Generated cave map |
| Aqua Hideout | Harbor/marina warehouse | Dam, reservoir, water treatment plant, waterfront building | Generated cave with underground lake |
| Space Center | Planetarium, observatory, airport | Radio telescope, communications tower | Fictional research station in a town |
| Kyogre site | Deepest ocean (via Dive) | Deepest/largest lake | Generated underground aquifer cave |
| Storm clash site | Impact crater | Caldera, basin, lowest point | Generated crater/grotto map |
| Sky Pillar | **Decided:** random location with no other dungeon | — | Generated tower map at that location **Superseded 2026-12-22 by ST-13: no Sky Pillar.** |
| Finale site (drawn legendary) | Decided with Part 2 | | |

## Legendaries

- Kyogre and Groudon are NOT switched; they keep their story roles.
- **Rayquaza can be switched (decided 2026-11-24).** Its replacement settles Groudon and Kyogre's clash. **Pool: any legendary or mythical that isn't part of a group** (Victini and Heatran were only examples). **Picked at random** (decided). The Sky Pillar location does not follow the replacement (decided). **The Sky Pillar is dropped (2026-12-22, ST-13): the drawn legendary appears at the finale mission's site, a habitat the player helped restore.**
  - Earlier rule (changed): no story legendary was switched.
- **Story legendaries per region (decided 2026-12-22, ST-13):** "Reshiram/Zekrom, Xerneas/Yveltal." Region 1: Groudon and Kyogre. Region 2: Reshiram and Zekrom. Region 3: Xerneas and Yveltal. Each region still ends with its own drawn legendary at the finale site.
- Non-story legendary slots are filled with other legendaries and mythicals as one-time encounters (decided 2026-11-24):
  - **Count:** Emerald's number of one-time legendary/mythical slots.
  - **Mythicals included.**
  - **Chosen as groups, at random** (not by environmental fit): each slot keeps its group shape (e.g., the Regi trio slot gets another trio).
  - **Quartets in trio slots (decided):** a quartet (e.g., Treasures of Ruin, Tapus, Swords of Justice) can fill a trio slot; one random member is left out.
  - **Ticket-only event slots (Emerald's Mew, Deoxys, Lugia/Ho-Oh islands) unlock after becoming Champion (decided for now).**
  - **Generation choice, like starters:** the player chooses which generation(s) the legendaries come from, or Random mix.
  - Paradox Pokémon and Ultra Beasts are excluded.
  - Also recorded in the wild encounters log (Scope).
- Earlier idea (dropped): switch the story legendaries with random other legendaries. Dropped because random legendaries clash with the rest of the project. (Random groups for the non-story slots were chosen later, on 2026-11-24.)

## Ecology teaching

- At least some of the ecology learning is explicitly in dialogue.
- Two layers of dialogue: a short plain version (for kids) plus an optional "tell me more" layer with the real terms and more depth (for adults).

### The professor's lab (owner, 2027-01-01; nothing built)

- **The hub for real science:** "I like the idea of THAT being the hub for learning about the real science." "Not all lessons need to be at the lab."
- **Rooms:** geology and fossils was the owner's; Claude proposed the others, ecology, and maps and climate, off an entrance hall, and the owner agreed: "Those rooms are good." Their subjects "can be different for each region".
- **Place:** "a town adjacent to the start town that has nothing else noteworthy there". Noteworthy are a gym, the bike shop, the Day Care and (2027-01-02) the Department Store: "Add department store to the list of gyms, bike shop, and day care."
- **Genetics and evolution** are learned at the Day Care, with the breeding desk (carryover.md).
- **Claude's suggestions, not decided by the owner:** a look by region (region 1 a glass lab outside and FireRed's white lab inside); homes for other subjects (statistics at the Game Corner, money at the Marts, space at the Space Center, urban ecology in the largest city, water on the shore).

## Field research

- Should be central — there isn't much of it in Emerald.
- Research is organized by concept (not per species).
- Concepts build on each other: start with basics (ecological niches, types of organism relationships, the trophic pyramid, what a biome is) and build a firm foundation before advanced topics like the SLOSS debate.
- Concepts are trimmed by merging related ones into missions.
- New missions open up after every badge.
- Mission list: approved as is for now (see "Missions"); each mission to be planned in greater detail later.
- Mission NPCs: a local expert per habitat (hiker, fisherman, etc.). The urban expert could be the rival.
- Rewards: story progress for sure; perhaps key items and other bonuses.
- Rival: a friendly research partner.
- Missions needing some custom C (e.g., per-action research tasks) are fine — included for now, to be tested when it's time to code.
- **League gate (decided 2026-12-22, ST-15):** "8 badges and the finale." The League opens after eight badges and the Saving habitats finale, so both villain chains must be finished. Other missions stay optional.
- **Missions in the first Arlington build (decided 2026-12-22, ST-15):** "Tutorial, story ones, finale." The count follows the owner's outline (Part 2).

### Mission template (decided 2026-11-28; steps revised 2026-11-29)

- Missions are delivered by Match Call.
- Missions can never be failed.
- Mission progress is shown in a custom UI (the "Field Notes" quest menu — see the mechanics decisions log).
- **Each mission follows six scientific-method steps (decided 2026-11-29):**
  1. **Observe:** the player stumbles upon some scene.
  2. **Question:** Birch's Match Call — he poses a question about what the player saw and tells them to visit the expert. *(Birch: the region's professor, ST-14.)*
  3. **Hypothesis:** the player talks to the expert and receives the main mission.
  4. **Experiment:** the primary mission, several objectives.
  5. **Analyze:** the NPC follower, more objectives, a climactic battle.
  6. **Conclude:** final quiz, Birch's review, mission finished. *(Birch: the region's professor, ST-14.)*
  - Steps 1, 4 and 5 (the doing steps) can each happen in different squares.
  - Earlier version (changed): 7 objectives per mission, one per scientific-method step; the follower appeared only in the last step.
- The final quiz / Birch's check is required, but the player can retry.
- **Real-data checks (decided 2026-11-29):** the generator must check that the region's real data agrees with each mission's lesson.
- Objectives are drawn from a reusable objective library (expanding the library: tabled for later).
- **Proposed template fields (not yet confirmed):** ID / name / badge unlock; concepts; delivery; local expert; objectives; hints; lesson layer 1 (kids); lesson layer 2 ("tell me more"); Birch's check; rewards; story link; portability rule (what the generator must confirm + fallback); custom C flag.
- **Proposed objective library (first draft):** catch by trait; observe at a time of day; survey (visit N maps of a habitat); compare (two contrasting places); show the expert; find a place; story battle.

### Ideas being workshopped (NOT decided)

- Multiple missions may run at once.
- Long run (NOT version 1.0): teach other subjects — biology, earth science (geology, water cycle, carbon cycle), financial literacy (a more real-life mart system; field research more like a real job), more local history, geography, and math/stats (catch rates, damage calcs, encounters).

## Geography and local history

- Source: Wikidata. A template is needed for turning Wikidata facts into in-game text.

## Gyms and HMs (new system)

- Field moves (used by Pokémon) still need badges to work. Single-use HM items are the exception (see below).
- Each gym is based on a habitat rather than a type. Each habitat has an HM associated with it.
- Gyms don't need to be located in the habitat they specialize in (e.g., a desert town can give out the Surf HM).
- Same gym leaders as Emerald. **Superseded 2026-12-22 by ST-14: leaders are drawn per region.**
- Leaders don't keep their Emerald types; their Pokémon come from their habitat.
- Leader and gauntlet Pokémon come from the regional dex first. If a gym's habitat is missing from the regional dex, fall back to the nearest related habitat in the regional dex (e.g., lake species for the sea gym) before falling back to all species (decided 2026-11-28). **Trigger decided 2026-12-22 (ST-17): "Top up to 6 from nearest habitat." If the gym's habitat has fewer than 6 regional species, species from the nearest related habitat are added until there are 6; the gym keeps its own species.** **The number is superseded 2026-12-27: 10 families (Gauntlet and leader Pokémon, below).**
- Entering a gym: the player chooses one of their Pokémon that can learn that gym's HM (habitat of origin is NOT required) and can only use that Pokémon through a gauntlet of one-on-one battles (each trainer also has only one Pokémon) until reaching the gym leader.
  - Earlier idea (dropped): the Pokémon had to be from that habitat AND able to learn the HM.
- Tate & Liza: 2-vs-1 (their two Pokémon against the player's one).
- A nurse NPC offers to heal right before the gym leader.
- Defeating the gym leader: the Pokémon used can then use that HM anytime outside of battle. It doesn't need the move in its moveset (e.g., it doesn't need to know Fly to fly to different towns).
- Gyms can be redone with different Pokémon.
  - Why: encourages players to redo gyms with different Pokémon.
- Gyms scale based on the number of badges. Late redos are fine.
  - Why: encounter levels also scale with badges.
- Pokémon data will be changed to make HMs far more commonly teachable.
- Why (overall): makes it feel like a gym really is a place of learning and training.
- **No release guard (decided 2026-12-22, ST-16):** "No guard, floaties only." Every Poké Mart in a town reachable only by water sells the pool floaty. Known gap: a player with no money could still be stuck; the progression checker (N7) reports it.
- **Trade evolutions (decided 2026-12-22, ST-18):** "Use the engine's items as is." pokeemerald-expansion 1.17.2 already has the Linking Cord (Kadabra, Machoke, Graveler, Haunter) and item routes for held-item trade evolutions (Metal Coat, King's Rock, Dragon Scale, Up-Grade, Protector, Electirizer, Magmarizer). Where they are found and their prices: C3.

### Gauntlet and leader Pokémon (2026-12-27)

Decided by the owner on cards; not built.

- **Order: climb the food chain.** Trainers go from the lowest feeding level (the trophic level in the profiles) up, and the leader has the habitat's top one. Ties go to different SV biomes.
- **Length: two trainers at first, four by the last badge,** growing with the badge count. A late redo is longer than the first try.
- **The leader uses one ace,** at the badge's ace level (EN-09). Tate & Liza keep two.
- **New picks each time:** every redo draws again from the habitat, so the game holds a pool per gym, not a fixed team.
- **Redraw only after a win.** After a loss the same Pokémon wait for the next try.
- **The ace comes only from the habitat's very top feeding level.** A habitat with one apex shows the same ace every time.
- **Leader first, then down the chain** (owner: "Choose the leader Pokemon first then down").
- **Types:** "as much type diversity in the gym as possible." Built as: each pick shares the fewest types with those already picked (Claude's reading).
- **Weight:** "Weight options by BST." Read as: among equal options, a higher base stat total is likelier.
- **Pool:** "The gym gets to choose from the restored Dex." The habitat's species in the after tables, whether or not the player has restored anything yet.
- **Top up to 10 families** from the nearest related habitat (replaces ST-17's 6 species).

**Proposed (Claude's numbers, to tune in game):** two trainers with 0 to 2 badges, three with 3 to 5, four with 6 or more; trainers about 25% below the player's expected level (one under the ace).

**Tested (rough):** Cascade's dex, one Pokémon, no healing before the nurse, simplified damage, no items, experience or HM moves. Share that reach the nurse, typical Pokémon / best quarter of 50 random ones:

| Player level | 3 trainers, equal level | 3 trainers, 25% lower | 4 trainers, 25% lower |
|---|---|---|---|
| 14 | 6% / 20% | 44% / 89% | 30% / 79% |
| 30 | 4% / 12% | 63% / 98% | 51% / 95% |
| 45 | 3% / 10% | 64% / 88% | 48% / 77% |

Against the leader at full health, one ace is beaten 38 to 43% of the time by a typical Pokémon and 62 to 78% by the best quarter; two in a row, 13 to 25% and 27 to 63%.

**Tested draw (200 draws per gym, Cascade's current dex; the after tables aren't built):**

- No gym but Sea has to repeat a type. Sea does with four trainers, because nearly all of its species are Water.
- At level 46, five Pokémon per gym, Rough terrain repeats all five on every redo when topped up to 6, and about 3.3 of 5 when topped up to 10 families.

- In the Cascade and Wasatch exports only Cave (both) and Cascade's Rough terrain have fewer than 10 families of their own. Neither export has dungeons, so Cave is understated.
- Cascade's Cave can't reach 10 from Rough terrain alone, so the top-up moves on to the next lender (Claude's rule).

**Who lends to whom (2026-12-27):** the owner asked to compare the FRLG habitats by their SV biomes and choose lenders from that. The order is by similarity (cosine, 0 to 1) of the average SV biome mix of each habitat's species, corrected for biomes that are common everywhere. 199 species have both labels.

| Gym | First | Second | Third |
|---|---|---|---|
| Water's edge | Sea 0.32 | Forest 0.17 | Grassland 0.10 |
| Sea | Water's edge 0.32 | Urban 0.05 | Forest 0.03 |
| Grassland | Rough terrain 0.58 | Forest 0.52 | Mountain 0.50 |
| Urban | Grassland 0.46 | Mountain 0.35 | Forest 0.30 |
| Rough terrain | Grassland 0.58 | Mountain 0.55 | Forest 0.39 |
| Mountain | Rough terrain 0.55 | Forest 0.55 | Grassland 0.50 |
| Cave | Rough terrain 0.39 | Mountain 0.31 | Urban 0.21 |
| Forest | Mountain 0.55 | Grassland 0.52 | Rough terrain 0.39 |

- Gaps under about 0.1 are close calls. Resampling the families changes the first lender often for Grassland, Rough terrain, Mountain and Forest, less for Urban, Cave and Water's edge, and never for Sea.
- Cave rests on 13 species, and the profiles drop some SV Cave labels, so its numbers are the weakest.

### Gym leaders → habitat → HM (decided)

The 8 FRLG habitats are gym "umbrellas"; Scarlet/Violet biomes are grouped under them (decided). See the habitat–land cover crosswalk doc for the biomes themselves.

_Leader names are region 1's Emerald defaults; leaders are now drawn (ST-14). Habitat → HM stands._ *The Gen 3 row of the table in "Gym leaders by generation" below gives the same mapping.*

| Leader | Habitat | HM | SV biomes under it |
|---|---|---|---|
| Brawly (start town) | Water's edge | Surf | Riverside, Lake, Swamp |
| Juan | Sea | Dive | Ocean, Beach |
| Winona | Grassland | Fly | Prairie, Flower |
| Wattson | Urban | Defog | Town, Ruins |
| Roxanne | Rough terrain | Rock Smash | Rocky Area, Desert, Wasteland |
| Norman | Mountain | Rock Climb | Mountain, Snowfield |
| Tate & Liza | Cave | Strength | Cave, Cave Water, Mine |
| Flannery | Forest | Cut | Forest, Bamboo Forest, Olive (orchards) |

- Norman's gym is not in the start town, so his vanilla 4-badge requirement doesn't apply.
- Ideas (proposed, not decided): one gauntlet trainer per SV biome under the gym; gym interior rooms themed per SV biome.

### HM list

- Cut: Flash and Waterfall.
  - Why: waterfalls might add complexity when constructing maps, plus a water HM needed to be eliminated.
- Added: Defog and Rock Climb.
- Final 8: Cut, Fly, Surf, Strength, Rock Smash, Dive, Defog, Rock Climb.

- Earlier habitat → HM version (switched): Urban–Fly, Grassland–Defog, Rough terrain–Strength, Cave–Rock Smash.

### Single-use HM items

- Single-use items act the same as HMs.
  - Why: should make things easier too.
- Do NOT need badges.
- Sold in shops: expensive, and not available at every Poké Mart.
- One use:
  - Surf (pool floaty): until the player reaches land.
    - Earlier version (changed): until the map changes — would strand a player on water when crossing a seamless map connection.
  - Dive (air canister): until the end of the dive.
  - All others: one obstacle.

| HM | Item |
|---|---|
| Surf | Pool floaty |
| Dive | Air canister |
| Rock Climb | Rope |
| Cut | Hedge trimmer |
| Fly | Hang glider |
| Rock Smash | Pick axe |
| Defog | Big fan |
| Strength | Pry bar |

---

## Trainers outside gyms (2027-01-02)

Trainers met on routes and in caves. Nothing is built: the Forge plans about 1.2 trainers per route square, and the solver places none but on the Cycling Road, which keeps its own rules (overworld › Cycling Road). Towns have no trainers waiting to ambush anyone (overworld).

**Decided (owner, 2027-01-02):**

- **Teams from where they stand:** a trainer's Pokémon come from the encounter tables of their square and the neighboring squares, "always the restored encounter table", and fit their trainer class. The team is rolled when the battle starts, at levels set by the player's badges.
- **About 3 trainers per route square,** mostly avoidable. This replaces the Forge's 1.2.
- **No second ambush:** "Having them ambush you again in the wild after you beat them once can get boring and repetitive."
- **Beaten trainers become residents** of the closest town. The player talks to them one on one to battle again, for no prize.
- **About 6 residents per town square are out at a time, others each day** ("not different every visit, every day"). "When they aren't there they are back on the route and can be rebattled there."
- **Habitat tournament:** opens once every restoration task of one habitat is done. It can be repeated, for a prize.
  - "Everyone, including the player, must only use Pokemon from that habitat, and levels are all evened out like they are in pro battles."
  - **Prizes:** "Just bottle caps and ability capsules and other excellent items." No Pokémon as a prize.

**Proposed (Claude, not ruled on):**

- On the route a beaten trainer only battles when talked to.
- Everyone's level in a tournament is 50, as in official battles, for weaker and stronger Pokémon alike, and only during the tournament.
- "From that habitat" means the species lives there after restoration, wherever this one was caught. That is the rule the habitat's Dex uses (encounters › Stage 7).
- A tournament is held outdoors at one of the habitat's restored spots: three trainers in a row, singles or doubles, from those already beaten there. A habitat with fewer than three borrows from nearby.
- Some pairs of trainers stand with crossing sightlines. The engine (1.17.2) already starts a double battle when two see the player at once.

**Open:** how many Pokémon each trainer and the player bring, on routes and in tournaments; the full prize list; the list of trainer classes.

**Tested (2027-01-02):** the restored tables of Cascade and Wasatch, 14 classes matched by type (Claude's list). A class fits a route map when at least 3 local families match.

| Typical route map | Own square | With neighbors |
|---|---|---|
| Families to draw from | 13 to 14 | 45 to 47 |
| Classes that fit, of 14 | 3 | 9 |

With neighbors every route map fits at least 4 classes, so the Forge can pick each map's trainers from the classes that fit, with no fallback.

**Residents (measured):** 3 trainers per route square, each sent to the closest town, gives 6 to 33 per town in Cascade and 3 to 24 in Wasatch. The engine keeps at most 16 people active near the screen, the player included.

**For the build (checked in 1.17.2):**

- Bottle Caps do nothing from the bag, and no script uses them yet. The engine has the command (`HyperTrain`), so the game needs a person who takes them.
- The save has a seed that changes each day (`dailySeed`), which can pick who is in town.
- The Vs. Seeker can't be used for rematches: it turns Match Call off, which the missions need (ST-05).
- The save has room for 864 trainers, shared with gyms, the League and the story. Three per route square is about 230 in Cascade (76 squares) and 190 in Wasatch (63).

---

## Trilogy cast (decided 2026-12-22, ST-14)

Each region has a cast sheet: professor, two villain teams (ST-12), story legendaries (ST-13), eight gym leaders, champion, Elite Four.

- **Gym leaders:** owner: "we will systematically pick one generation to keep all of the gym leaders, and the generation will be one of the generations selected for the Pokédex." A different generation each region.
  - **Gen 7 (decided):** "4 kahunas and 4 trial captains."
  - Generations with more than 8 leaders: 8 are drawn with the region's seed. **Superseded 2026-12-22 by ST-20: each generation uses one fixed roster of eight, mapped below.**
- **Minimum generations:** owner: "let's set a minimum of 3 generations the player must include." (EN-18)
- **Champion and Elite Four:** owner: "Let's rotate professor and champ/elite 4 on their own." Then: "Perhaps the champion can rotate separately from the elite 4 too." And: "Elite 4 and champ not limited to selected generations."
- **Professor:** owner: "Select professors from the regions selected for starters (separate from Dex selection), and add random ones if they select less than 3 generations." Region 1's professor is drawn too ("No fixed Birch; any gen").
- **No person in two roles (decided):** "Gyms first, then skip used people." One registry of people, each with one ID and every role they have held (e.g. Koga, Wallace, Blue, Lance, Kukui). Roles fill in order: the gym generation's leaders, then the champion, then the Elite Four, then the professor. Each pick skips anyone already used in this region or an earlier one; the carryover stamp carries the used IDs (K2).
- Engine note (checked in 1.17.2): battle sprites ship for the Hoenn cast and the FRLG Kanto cast (Oak, Rocket, the eight Kanto leaders, Elite Four, Champion rival). Everyone else needs sprites (PL-11 for imports). Overworld sprites not checked.

### Gym leaders by generation (decided 2026-12-22, ST-20)

One fixed roster of eight per generation, mapped to the habitats one by one with the owner. Leaders' Pokémon still come from the habitat (ST-03), so the mapping is character and hometown, not type.

| Habitat (HM) | Gen 1 | Gen 2 | Gen 3 | Gen 4 | Gen 5 | Gen 6 | Gen 7 | Gen 8 | Gen 9 |
|---|---|---|---|---|---|---|---|---|---|
| Water's edge (Surf, start town) | Misty | Chuck | Brawly | Crasher Wake | Elesa | Valerie | Lana | Bea | Kofu |
| Sea (Dive) | Blaine | Pryce | Juan | Candice | Marlon | Wulfric | Hala | Nessa | Iono |
| Grassland (Fly) | Blue | Falkner | Winona | Fantina | Skyla | Viola | Hapu | Milo | Brassius |
| Urban (Defog) | Lt. Surge | Whitney | Wattson | Volkner | Cheren | Clemont | Nanu | Piers | Larry |
| Rough terrain (Rock Smash) | Brock | Jasmine | Roxanne | Byron | Clay | Korrina | Olivia | Raihan | Ryme |
| Mountain (Rock Climb) | Koga | Clair | Norman | Maylene | Drayden | Grant | Kiawe | Kabu | Grusha |
| Cave (Strength) | Sabrina | Morty | Tate & Liza | Roark | Roxie | Olympia | Ilima | Gordie | Tulip |
| Forest (Cut) | Erika | Bugsy | Flannery | Gardenia | Burgh | Ramos | Mallow | Opal | Katy |

- **Gen 1:** Blue leads instead of Giovanni (owner: "Let's use Blue for the viridian gym leader instead of Giovanni"), so Rocket's boss is never also a leader.
- **Gen 2:** Johto's eight only (owner: "yes on johto only"); the Kanto leaders in Gold and Silver stay Gen 1, and Janine is left out.
- **Gen 3:** "juan only. keep 2 v 1." Wallace is only in the champion pool; Tate & Liza keep their 2-vs-1.
- **Gen 5:** Black 2 and White 2's roster. Owner: "don't use the trio ... or iris"; "keep iris only is the champion pool and not the gym pool, like we did with wallace". Final layout: "Layout B but swap skyla and elesa." Brycen and Lenora are left out.
- **Gen 7:** the four kahunas (Hala, Olivia, Nanu, Hapu) and four trial captains (Lana, Kiawe, Ilima, Mallow). Sophocles, Acerola and Mina are left out.
- **Gen 8:** Sword's roster (Bea, Gordie); Shield's Allister and Melony are left out.
- **Only Gens 1 to 4 for now (owner, 2026-12-30):** asked whether to draw gym leaders only from Gens 1 to 4 until the others have sprites, the owner said "Yes, for now only use what is available". So a region's gym generation comes from Gens 1 to 4, also when the player's Pokédex selection has none of them. The rosters of Gens 5 to 9 above stay decided; each can be switched on once its eight leaders have a walking and a battle sprite.
  - **Read the same way for the rest of the cast (Claude):** the Elite Four, champion and professor are drawn only from people who have sprites.
  - Sprites: Gens 1 and 3 ship with the engine; Gens 2 and 4 come from the `gymLeaders` patch set (`engine/README.md`).
- People who also hold other roles (Koga, Blue, Hala, Olivia, Larry and others) are leaders first and skipped for later roles (ST-14).

### Elite Four and Champion teams (2026-12-27)

Decided by the owner except where marked; not built.

- **A specialty and a strategy each, instead of a habitat.** Owner: "Keep speed, defense/hp, power, and trickery. Each elite 4 has one of those, AND a strategy, the best one that works for them and their stat specialty. I'm open to keeping the relationships as the strategies."
- **Double battles** for the Elite Four and Champion, to "see more Pokemon interact with each other" (owner's idea).
- **Sizes:** "everyone gets 6 Pokemon", Elite Four and Champion, against the player's full party. *(Five each earlier the same day.)*
- **Fully evolved only (owner):** every Elite Four and Champion Pokémon is fully evolved. At level 58 every species in the Cascade and Wasatch tests already was. **Proposed (Claude):** a line that finishes later, such as Hydreigon at 64, still appears in its final form.
- **Two healthy Pokémon needed for each battle (owner):** "If it means not changing code, then let's keep 2 healthy pokemon." The engine's standard double battle script (1.17.2) already turns away a player with fewer than two (`HasEnoughMonsForDoubleBattle`). *(Earlier the same day: one was enough.)*
  - **Way out (decided 2026-12-27, owner approved):** a player who wins a League battle with one Pokémon standing and has no Revives can't start the next battle, and the League's doors shut behind them. So a map script offers to take that player back to the Pokémon Center, counted as a loss. No engine code.
- **Trainer double battles (owner):** "throughout the region", and in Victory Road as well.
- **The Champion combines both ideas:** all four strategies and a food web of the region (owner asked for both together; tested below).
- **Redraw only after the player becomes Champion.** After a loss the same teams wait, as in the gyms.

**Pairs (Claude's match, from the test below):**

| Specialty | Relationship | In a double battle | Lesson |
|---|---|---|---|
| Speed | Competition | Tailwind, Taunt, Fake Out | Whoever gets to a resource first wins it |
| Defense/HP | Mutualism | Follow Me, Wide Guard, Helping Hand | Partners survive what neither could alone |
| Power | Predation | Both focus one target | Hunting costs energy, so it has to pay off |
| Trickery | Parasitism | Leech Seed, Giga Drain, status | Living off a host without killing it at once |

**Who can be on each team, and the odds (decided 2027-01-02, owner, picked on a card after comparing other ways; not built):**

- **Everyone who fits, no cutoff.** Each fully evolved Pokémon joins one member: the one whose specialty it is best at, among the members whose relationship it has. Best is its percentile in the region. This replaces the top third used in the test below. (Claude had told the owner "top fifth" and then tested with the top third without saying so.)
- **Both weighted.** The stronger its specialty and its relationship, the likelier it is drawn. **The formula is Claude's, shown to the owner as test results:** base stat total × specialty percentile squared × relationship strength. Strength runs from 1 to 3: the number of matching moves it knows by level 58 (3 at most), or for predation mesopredator 1, predator 2, apex 3.
- **Who sits out without the taught moves below:** Pokémon with none of the four relationships, such as Aggron, Steelix and Chandelure: 54 of 260 in Cascade and 58 of 267 in Wasatch.
- **Taught moves (decided 2027-01-02, owner, picked on a card; shrinking the group that sits out was the owner's idea, the rule is Claude's).** A Pokémon with no matching relationship may use a TM or tutor move it can learn in an official game, and joins the member it is best at among those it has or can learn a move for. One that fits but is below the region's average in its member's specialty moves the same way, if that puts it at average or above. A taught relationship counts as strength 1. No move teaches predation, so Power gains nobody. Tested: sitting out drops from 54 of 260 to 5 in Cascade and from 58 of 267 to 9 in Wasatch; 27 and 28 switch members. Golem, Gigalith, Ditto, Unown and Smeargle sit out in both.
- **Which moves count for each relationship (owner, 2027-01-02, agreed to Claude's lists, then picked 14 more on a card):**
  - **Mutualism:** Helping Hand, Follow Me, Rage Powder, Ally Switch, Wide Guard, Quick Guard, Light Screen, Reflect, Aurora Veil, Safeguard, Heal Pulse, Life Dew, Pollen Puff, Floral Healing, Jungle Healing, Coaching, Decorate, Aromatic Mist, Howl, Heal Bell, Aromatherapy, Instruct, Gear Up, Magnetic Flux, Flower Shield, Crafty Shield, Mat Block, Dragon Cheer, Mist, Wish, After You, Spotlight, Acupressure, Lucky Chant, Revival Blessing.
  - **Competition:** Tailwind, Icy Wind, Electroweb, Fake Out, Taunt, Encore, Quash, Trick, Switcheroo, Disable, Torment, Imprison, Roar, Whirlwind, Heal Block, Embargo, Sticky Web.
  - **Parasitism:** Leech Seed, Absorb, Mega Drain, Giga Drain, Drain Punch, Leech Life, Horn Leech, Draining Kiss, Dream Eater, Bitter Blade, Strength Sap, Parabolic Charge, Matcha Gotcha, Infestation, Thief, Covet, Bug Bite, Pluck, Snatch, Pain Split, Psycho Shift.
  - With all of these, 35 Pokémon in Cascade and 33 in Wasatch have no natural match before taught moves (was 54 and 58). The other counts here are from the first, shorter lists.
  - **Abilities count too (owner, 2027-01-02, picked on a card; the list is Claude's):** a fitting ability counts as one match, like a move, and the team is built so that Pokémon has it. Hidden abilities count.
    - Mutualism: Symbiosis, Friend Guard, Healer, Hospitality, Commander, Lightning Rod, Storm Drain, Flower Gift, Victory Star, Battery, Power Spot, Steely Spirit, Costar, Curious Medicine, Flower Veil, Aroma Veil, Sweet Veil, Pastel Veil, Queenly Majesty, Dazzling, Armor Tail.
    - Competition: Intimidate, Pressure, Unnerve, Competitive, Defiant, Rivalry, Cursed Body, Guard Dog, Opportunist, Neutralizing Gas.
    - Parasitism: Pickpocket, Magician, Mummy, Lingering Aroma, Wandering Spirit, Effect Spore.
    - 27 Pokémon in each region are left without a natural match. After taught moves, 4 sit out in Cascade (Ditto, Unown, Smeargle, Gigalith) and 6 in Wasatch (also Dubwool and Sandaconda).
  - **Left out (Claude's, told to the owner):** Scary Face, String Shot, Cotton Spore and first-strike moves, which are too common to mean much; Healing Wish and Lunar Dance, where the user faints, which is altruism.
  - **Smogon was looked at for the specialties and not used:** over half its sets invest in both Speed and attack, and it plays most of the bulkiest Pokémon as attackers. Percentiles stay.
- **Tested on the after tables of PR 102 (2027-01-02), before taught moves were added:** 33 to 67 families a member, average specialty percentile 80 to 84%, 1.0 to 2.2 of 6 families back in the next draw. About 4% of picks are below the region's average for their specialty.
- Passed over: a percentage cutoff, a fixed or least number of families (24), a draw without weights, and weighting the specialty alone.

**Tested (Cascade and Wasatch, final stages at level 58):** a specialist is in the top third of the region for its score (Speed; HP + Defense + Special Defense; the higher attack; number of status and disruption moves). The table is how much more often specialists have each relationship than the whole region does, Cascade / Wasatch. Predation means a predator, mesopredator or apex in the profiles; the others mean a matching move learned by level 58.

| | Competition | Mutualism | Predation | Parasitism |
|---|---|---|---|---|
| Speed | **1.30 / 1.33** | 0.96 / 1.04 | 0.96 / 0.98 | 0.94 / 0.90 |
| Defense/HP | 0.65 / 0.87 | **1.30 / 1.16** | 1.09 / 1.01 | 1.01 / 0.86 |
| Power | 1.15 / 1.04 | 1.13 / 1.20 | **1.18 / 1.22** | 0.82 / 0.86 |
| Trickery | 1.25 / 1.44 | 1.09 / 1.28 | 0.93 / 0.89 | **1.29 / 1.52** |

Each pair has 22 to 39 families, and no team of six had to repeat a type.

**The Champion's team (tested):** an apex ace, a predator, a mesopredator or omnivore, a herbivore, a producer, and one more. A team counts when each of the four pairs has at least one Pokémon and every eater has something it eats on the team (the profiles' prey classes). About 1 random draw in 37 passes in both regions, and 58% (Cascade) and 65% (Wasatch) of those repeat no type. 10 of 11 and 17 of 17 apex species turned up as the ace. So the package can hold a list of ready teams instead of drawing in the game (Claude's proposal).

**Proposed (Claude):**

- The gym draw carries over: ace first, most type diversity, base stat total as weight, restored Dex. No family appears twice in the League.
- Each Pokémon always carries one move that shows its relationship.
- A leave-out list for abilities that break a specialty, such as Slaking's Truant.

**Who takes which specialty (decided 2026-12-27, owner approved the whole table):** each member's original team was scored on the four specialties (average percentile among fully evolved Pokémon), and each generation's four people were matched one to one for the best total. The teams were entered from memory, not checked against a source.

| Generation | Speed | Defense/HP | Power | Trickery |
|---|---|---|---|---|
| 1 | Lance | Lorelei | Bruno | Agatha |
| 2 | Karen | Koga | Bruno | Will |
| 3 | Drake | Glacia | Sidney | Phoebe |
| 4 | Flint | Bertha | Aaron | Lucian |
| 5 | Grimsley | Caitlin | Marshal | Shauntal |
| 6 | Malva | Wikstrom | Siebold | Drasna |
| 7 | Kahili | Olivia | Hala | Acerola |
| 9 | Larry | Poppy | Hassel | Rika |

- Near ties: Lance and Bruno could swap, Lucian and Aaron could swap, and Caitlin and Shauntal are even.
- Generation 8 has no Elite Four. Koga, Hala, Olivia and Larry are also gym leaders, so a region that uses them as leaders skips them here (ST-14).

# Missions (approved for now)

27 concepts merged into 17 missions. Missions unlock by badge count (any badges, since gyms are in any order). Names are placeholders.

| Badges | Mission | Concepts merged |
|---|---|---|
| 0 | What is ecology? (tutorial) | Levels of organization; biotic vs abiotic |
| 0 | Biomes and habitats | Biomes; habitat vs niche |
| 1 | Who eats whom | Food chains/webs; trophic pyramid; 10% energy rule |
| 1 | Living together | Predation, competition, mutualism, commensalism, parasitism |
| 2 | Built for the place | Adaptations, camouflage, Gloger, Bergmann |
| 2 | Pushing the limits | Limiting factors; tolerance ranges (Liebig, Shelford) |
| 3 | Boom or steady | Population growth; carrying capacity; r/K |
| 3 | Sharing space | Competitive exclusion; niche partitioning; day/night activity |
| 4 | Keystones and top predators | Keystone species; apex predators; trophic cascades |
| 4 | Counting life | Richness vs evenness; alpha/beta/gamma; latitudinal gradient |
| 5 | After the disturbance | Succession; intermediate disturbance hypothesis |
| 5 | Fresh, salt, and between | Aquatic ecology; salinity; wetlands; mangroves |
| 6 | Underground | Cave ecology; geodiversity |
| 6 | Edges and islands | Edges, ecotones, fragmentation; island biogeography |
| 7 | Cycles and weather | Water and carbon cycles; weather and climate (Groudon/Kyogre lead-in) |
| 7 | Cities and newcomers | Urban ecology; invasive species |
| 8 | Saving habitats (finale) | Corridors; metapopulations; SLOSS; conservation and restoration (Aqua/Magma resolution) |

---

# Open

- Approve or edit the proposed realignment of story events into missions *(Replaced: owner's outline, Part 2.)*
- Whether story-carrying missions are required to reach the League **Decided 2026-12-22 (ST-15).**
- Concurrent missions; future subjects (being workshopped)
- Objective library expansion (tabled)
- Gym fallback: what triggers it (e.g., fewer than N regional species in a gym's habitat) **Decided 2026-12-22 (ST-17).**
- Submarine replacement (drilling rig / dive probe / air canister crate / other)
- Approve or edit the proposed location ladders
- How start-town exits are blocked until the tutorial is done **Decided 2026-12-22 (ST-16).**
- Detailed plan for each mission; which local expert leads each mission
- Which Pokémon get added HM compatibility (and how much)
- Single-use items: prices; which Poké Marts sell which items
- Defog: where fog appears in a generated region
- Rock Climb: where climbable walls are placed
  - Field-move implementation: resolved (2026-11-27) — Rock Climb (ghoulslash's version) is already in pokeemerald-expansion (merged in 1.13.0). See the mechanics decisions log.
- Waterfalls: decide in the map design phase (if included, Surf scales them automatically)
- Start gym: how the player gets a Surf-capable Pokémon before the first gym (e.g., guarantee an Old Rod species that can learn Surf) **Decided 2026-12-22 (ST-16).**
- Soft-lock guard: prevent releasing the last Pokémon able to Surf (and maybe Fly) **Decided 2026-12-22 (ST-16): no guard; floaties in water-only towns.**
- Follower NPC for missions: check what pokeemerald-expansion supports
- Wikidata text template
- Legendaries: where drawn (non-story) legendaries are placed (location ladders?)
- Which drawn leader takes which habitat gym, and what replaces Tate & Liza's 2-vs-1 when Gen 3 isn't drawn **Decided 2026-12-22 (ST-20).**
- Gen 8 has no Elite Four (harmless while the Elite Four draws from every generation)
- Sprites for casts beyond Hoenn and Kanto, and for Plasma, Galactic and Flare
