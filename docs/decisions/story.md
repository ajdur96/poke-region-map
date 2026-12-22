# Story — Decisions Log

_Last updated: 2026-12-21_

A living record of story decisions for this project. "Why" lines record only reasons the project owner gave; decisions without a stated reason have no "Why" line. Items marked **Proposed** or listed under **Open** are not final.

---

## Concept

- A simplified version of Pokémon Emerald's story.
- Open world from the start: the player can immediately wander anywhere on the map (after the tutorial — see below).
- No HM gates to the story, only badge gates.
- Generally educational about ecology, plus geography and local history.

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
- One gym per town (never two gyms in one town).
- Gym towns are chosen at random.
- No rule for maximum distance between Pokémon Centers.
- Fallback story buildings (e.g., Devon branch office, nature museum, weather institute, research station) go inside existing towns; they don't add towns.

## Start town

- The start town is chosen by the user (in the generator).
- The player starts in the town with the gym that gives access to Surf (Brawly's water's edge gym).
- That town also gives the Old Rod.
  - Why: so a player who starts on an island won't be soft locked.
- The start town's Poké Mart sells the pool floaty.

## Tutorial

- The "What is ecology?" mission serves as the tutorial for the game.
- Based on Emerald's beginning: save Birch from a Poochyena, then go fight the rival.
- The player must complete it before starting to wander.
- What it teaches (approved): time of day (clock), first battle, starter choice, type matchups (rival battle), Pokédex / field research intro, catching, Pokémon Center, Poké Mart, Old Rod, gym rules, open world / local history signs.
- Running Shoes: removed from the tutorial — the player has them from the beginning.

## Villain teams

- Keep Team Aqua and Team Magma.
- Field research is tied in with the Aqua/Magma story.
- **Aqua/Magma events are folded into the research missions (decided 2026-11-29).** Events are being rearranged so they match the mission subjects better (see "Proposed realignment" below).
- Direction (to try): make many story events happen indoors, so what happens can be controlled better (e.g., when Maxie or Archie walks in, no custom walking route through generated maps is needed).
- Two parallel chains (Aqua and Magma). The paths are separate, so neither locks the other until Mt. Pyre.
- Maxie's and Archie's introductions are in one section, both after 2 badges.
- The Weather Institute and volcano summit events share one badge stage. (Under review in the realignment.)
- Petalburg Woods and the Devon Goods theft are NOT merged (for now).
- The Groudon/Kyogre crisis stays outdoors: a heavy storm all over the region.
  - The clash site could still be functionally indoors as a repeated map with an entrance and an exit (e.g., a crater, forest grotto, mountain peak) — the same way Petalburg Woods is essentially indoors.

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

### Proposed realignment: story events inside missions (2026-11-29, not decided)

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

- Submarine replacement: undecided. Options considered: drilling rig from a water facility; research dive probe; a crate of air canisters.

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
| Sky Pillar | **Decided:** random location with no other dungeon | — | Generated tower map at that location |

## Legendaries

- Kyogre and Groudon are NOT switched; they keep their story roles.
- **Rayquaza can be switched (decided 2026-11-24).** Its replacement settles Groudon and Kyogre's clash. **Pool: any legendary or mythical that isn't part of a group** (Victini and Heatran were only examples). **Picked at random** (decided). The Sky Pillar location does not follow the replacement (decided).
  - Earlier rule (changed): no story legendary was switched.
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

### Mission template (decided 2026-11-28; steps revised 2026-11-29)

- Missions are delivered by Match Call.
- Missions can never be failed.
- Mission progress is shown in a custom UI (the "Field Notes" quest menu — see the mechanics decisions log).
- **Each mission follows six scientific-method steps (decided 2026-11-29):**
  1. **Observe:** the player stumbles upon some scene.
  2. **Question:** Birch's Match Call — he poses a question about what the player saw and tells them to visit the expert.
  3. **Hypothesis:** the player talks to the expert and receives the main mission.
  4. **Experiment:** the primary mission, several objectives.
  5. **Analyze:** the NPC follower, more objectives, a climactic battle.
  6. **Conclude:** final quiz, Birch's review, mission finished.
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
- Same gym leaders as Emerald.
- Leaders don't keep their Emerald types; their Pokémon come from their habitat.
- Leader and gauntlet Pokémon come from the regional dex first. If a gym's habitat is missing from the regional dex, fall back to the nearest related habitat in the regional dex (e.g., lake species for the sea gym) before falling back to all species (decided 2026-11-28).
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

### Gym leaders → habitat → HM (decided)

The 8 FRLG habitats are gym "umbrellas"; Scarlet/Violet biomes are grouped under them (decided). See the habitat–land cover crosswalk doc for the biomes themselves.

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

- Approve or edit the proposed realignment of story events into missions
- Whether story-carrying missions are required to reach the League
- Concurrent missions; future subjects (being workshopped)
- Objective library expansion (tabled)
- Gym fallback: what triggers it (e.g., fewer than N regional species in a gym's habitat)
- Submarine replacement (drilling rig / dive probe / air canister crate / other)
- Approve or edit the proposed location ladders
- How start-town exits are blocked until the tutorial is done
- Detailed plan for each mission; which local expert leads each mission
- Which Pokémon get added HM compatibility (and how much)
- Single-use items: prices; which Poké Marts sell which items
- Defog: where fog appears in a generated region
- Rock Climb: where climbable walls are placed
  - Field-move implementation: resolved (2026-11-27) — Rock Climb (ghoulslash's version) is already in pokeemerald-expansion (merged in 1.13.0). See the mechanics decisions log.
- Waterfalls: decide in the map design phase (if included, Surf scales them automatically)
- Start gym: how the player gets a Surf-capable Pokémon before the first gym (e.g., guarantee an Old Rod species that can learn Surf)
- Soft-lock guard: prevent releasing the last Pokémon able to Surf (and maybe Fly)
- Follower NPC for missions: check what pokeemerald-expansion supports
- Wikidata text template
- Legendaries: where drawn (non-story) legendaries are placed (location ladders?)
