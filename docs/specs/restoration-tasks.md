# Habitat restoration tasks

_Design spec, 2026-12-28. Depaving (T7), the hollow logs (T2), the overgrown meadow (T4), the collapsed roost (S1), the muddy lake (F2), the bitten reef (M1), the mine full of scrap (S2), the clogged sewer (SF2), the silted sea cave (SM1), the littered bank (MT1), the river full of trash (F1), the lost net (M2), the lost traps (M3), the buried seeds (T3), the drained marsh (TF1), the bare mudflat (MFT1), the bare clearing (T1), the tide pools (MT3), the burrows (T5), the raided nests (T6) and the sunken hold (M4) are built in the game; the others are not. The lists and the region check are built in the Forge. Decisions are the owner's unless a line says otherwise; the flow around them is in [encounters.md](../decisions/encounters.md), Stage 7._

- **Data:** `encounters/restorationData.js` holds the 25 tasks, the rule of every role, and the Pokémon that pass it.
- **Check:** `encounters/restorationCheck.js` tells whether a region can host its tasks.

## 1. The flow

1. The player fills the available Dex of a biome. The professor calls, and the biome's task opens.
2. The biome has several spots to do the task at. Finishing one switches the maps around it to their after tables, and the last one completes the biome (owner, 2026-12-29). How many spots: [encounters.md](../decisions/encounters.md), Stage 7.
3. **Minigames (owner's idea, 2026-12-28):** "after the player fills the expanded Dex for each habitat, these tasks become available as mini games for the biomes. Maybe with some other reward each time they do it, like money or items."
    - **Claude's readings:** the expanded Dex is every Pokémon native to the biome's after tables, counted like the first one (caught, any member of the family, in any habitat). Replaying a task never undoes the restoration.
    - **Rewards (owner, 2026-12-28):** items that fit the biome, with unlimited paid runs per day.

## 2. How every task works

- **The helper does the work.** It is the Pokémon following the player, and it visibly changes the map. The owner wants the follower "to be vital for the restoration tasks".
- **It must be caught in that biome** and pass its role's rule.
- **Surfing counts as following.** The player rides the helper in the lake, river and sea tasks, on surf sprites that match the Pokémon.
- **The other Pokémon in a scene are roles, not fixed species.** The Forge picks them from the region's own Pokémon.
- **The Rock Smash gym is a second way in** for depaving and for the cave entrance: anyone caught in the biome with the right body counts once it has been through that gym with the player.
- **Tasks can't be failed,** and each has one main objective.
- **Built so far (T7, `engine/restorationTasks`):** a Pokémon remembers the biome it was caught in. The player picks the helper before the task starts, and it follows on the task's map. Once the task is done it can always follow (owner, 2026-12-29), like after a gym. Every town has a lot (`overworld/solver/lots.js`). Not built: the gym as a second way in, the professor's call.
- **The mine full of scrap (S2, 2026-12-31):** on one floor of every mine (`overworld/solver/scraps.js`), three heaps of old scrap lie about a room, with litter round each, and an iron pit waits to be filled. A Hiker asks for help. With A at a heap a Scrap hauler caught in a mine shoves it two tiles straight away from the player, so the player picks the side to stand on. In the pit it stays, and its litter goes at once. With the third one in, scrap eaters come out of the dark, eat the pile and stay for good, and the mine is restored. Heaps that jam against each other go back to where they lay when the player leaves the floor; the miner says so.
    - **No heap can get stuck or block the way:** it only stops on ground with ground all round it, and the solver checks that every place it can get to has a way into the pit.
    - **Who comes to eat** is on the Scrap eater list and lives in that mine after it is restored; Aron where nobody does.
    - **Claude's choices, open to change:** three heaps, two tiles a shove, the pit, the look of the scrap, the Hiker, and every line of dialogue.
- **The clogged sewer (SF2, 2026-12-31):** on one floor of every sewer (`overworld/solver/drains.js`), a stretch of corridor is full of thick murk, with 3 to 6 pieces of junk stuck in it. A worker asks for help. With A at the murk a Murk cleaner caught in a sewer soaks up the patch round the nearest piece of junk, and with A at the junk the player pulls it out. With the last one out the sewer is restored, and the corridor is dry ground for good.
    - **Nothing waits for it:** the way on never leads through the murk, and the solver checks that every patch and every piece of junk can be got at, whichever comes first.
    - **Claude's choices, open to change:** the dry corridor (clear water instead would be a change of its own), the number of pieces, the tire, paint can and boot, the worker, and every line of dialogue.
- **The silted sea cave (SM1, 2026-12-31):** on one floor of every sea cave (`overworld/solver/tides.js`), a channel leads from the foot of a wall, where the sea comes in, to a pool on a beach. 3 to 5 plugs of sand shut it, so the pool is dry. An old man asks for help. With A at a plug a Sand plug clearer caught in a sea cave digs it out, and the water runs on to the next plug that is left. With the last one gone it fills the pool, and the sea cave is restored for good.
    - **Any order works:** water waits behind a plug and runs on past every one that is gone already. No plug lies next to where deep water rises.
    - **Claude's choices, open to change:** the channel, the number of plugs, one pool a cave, the look of the sand, the old man, and every line of dialogue.
- **The littered bank (MT1, 2026-12-31):** on one map of every shoreline portion (`overworld/solver/shores.js`), five heaps of washed-up trash lie right beside the water, with litter round each. A child asks for help. With A at a heap the player hauls it off. The shelled Pokémon under it lies on its back, or, under every second heap, is buried, and a Beach digger caught on that shore digs it out. Turned over, it jumps back into the water. With the last one free the bank is clean for good.
    - **Who is stranded** is on the Stranded list and lives on that map after it is restored; Shellder where nobody does. They show only during the task (owner, 2026-12-29).
    - **Claude's choices, open to change:** five heaps, two of them with somebody buried, the look of the trash, the child, and every line of dialogue.
- **The river full of trash (F1, 2026-12-31):** on one map of every river portion (`overworld/solver/rivers.js`), up to six piles of pots, crates and boxes float in the water, two pieces each, and never shut the river. A Camper asks for help. The player rides a River ride caught there, without Surf or a badge, and fishes the piles out with A. Whichever is last won't budge: a Troublemaker that lives there (Grimer where nobody does) comes up and fights. Beaten or caught, it is gone and the river is clean for good; if the player runs, it stays in its trash and can be fought again.
    - **The look** is the owner's (2026-12-29): Slateport market's pot, crate and box. They are read from the engine when it is patched, so no picture of them is in the repo.
    - **Claude's choices, open to change:** six piles, the Troublemaker as strong as the helper, a helper that faints in the fight still carries the player back, the Camper, and every line of dialogue.
- **The lost net (M2, 2026-12-31):** on one map of every open ocean portion (`overworld/solver/oceans.js`), a big fishing net drifts with a Pokémon caught in the middle. There may be no land out there, so a Swimmer treads water beside it and asks for help, and a player who came on Surf changes over to the helper on the spot. With A at the net the helper bites through the part in front, of three by three; the middle one is pulled tight and only goes last. Whoever was in it swims off, and the ocean is clear for good.
    - **Who is caught** is on the Tangled swimmer list and lives on that map after it is restored; Mantine where nobody does.
    - **Claude's choices, open to change:** nine parts with the middle last, the lake's net for its look, the Swimmer, and every line of dialogue.
- **The lost traps (M3, 2026-12-31):** on the sea floor under a dive spot in the deep sea (`overworld/solver/lostTraps.js`) lie three or four rusted traps, each with a Pokémon stuck in it. It is dark down there. Nobody lives there to ask for help, so the first trap, near where the player comes down, starts the task: the player picks a helper that knows Dive and was caught on a deep sea floor. It swims along beside them, and A on it says which way the nearest shut trap is. A on a trap has it wrenched open; whoever was in it swims off, seaweed grows there for good, and the mud settles a little, so the player sees further each time. After the last one the whole sea floor is light. Wild Pokémon live in seaweed, so there are more places to meet them.
    - **Who is stuck** is on the Tide pool settler list and lives on that map; Staryu where nobody does.
    - **A follower that can Dive** swims along on every sea floor from then on; the others stay in their balls, as in the game.
    - **Claude's choices, open to change:** four traps, the dark, the hint, no person who asks, the trap's look, and every line of dialogue.
- **The buried seeds (T3, 2026-12-31):** on one map of every shrubland portion (`overworld/solver/heaths.js`) lies a patch of bare soil where a heath used to bloom, and an old woman beside it asks for help. The seeds are still there, under four little mounds spread over the map. The player's helper, a Seed digger caught in a shrubland, follows along: A on it tells which way the nearest mound is, and A on a mound has it dig up a handful of seeds. Each handful plants one of the patch's four beds, right away or later. Once all four are planted the heath blooms for good. It can be walked through, and wild Pokémon live in it as in tall grass.
    - **No look of its own:** the solver draws shrubland and rocky ground as green meadow for now, and the heath is drawn to go with that.
    - **Claude's choices, open to change:** four mounds and four beds, the hint, the old woman, the heath's round bushes with red flowers, and every line of dialogue.
- **The drained marsh (TF1, 2026-12-31):** on one map of every swamp and marsh portion (`overworld/solver/marshes.js`) three plots of the marsh have dried out to brown dirt, two where the map has no room for three. A drainage ditch runs through each, and a log lies above it. A boy beside them asks for help. The player's helper, a Log pusher caught in a marsh, rolls the log down into the ditch, but only when the player stands behind it, on the far side from the ditch. The plot turns to tall grass round a shallow pool for good. The last one restores the portion.
    - **Brown dirt to tall grass** is the owner's (2026-12-29). The dirt, the grass and the pool are Emerald's own; only the ditch and the log are drawn for it.
    - **No look of its own:** the solver draws marshes as green meadow for now.
    - **Claude's choices, open to change:** three plots, one log a ditch, the pool, the boy, and every line of dialogue.
- **The bare mudflat (MFT1, 2026-12-31):** on one map of every tidal marsh and mangrove portion (`overworld/solver/marshes.js`) marsh munchers have eaten four plots bare, three where there is no room for four, and sit in holes in the mud. A woman beside them asks for help. The player's helper, a Marsh waterer caught in a tidal marsh, hoses them out hole by hole. Each one runs off, and its plot turns to tall grass for good. Whoever sits in the last hole is the biggest, two levels above the helper, and fights. Beaten or caught, the portion is restored; if the player runs, it goes back into its hole.
    - **Who sits there** is on the Marsh muncher list and lives on that map; Krabby where nobody does.
    - **Claude's choices, open to change:** four holes, the biggest's level, the woman, the hole's look, and every line of dialogue.
- **The bare clearing (T1, 2026-12-31):** on one map of every tropical forest portion (`overworld/solver/groves.js`) lies a clearing of bare dirt, 20 to 32 tiles. A botanist beside it asks for help. The player picks a Sapling planter caught in a tropical forest and leads it all over the clearing: a sapling comes up on every tile it steps on, right behind the player. A on it tells how many spots are still bare. With the last one the clearing is full of young palms and big-leaved trees for good. They can be walked through, and wild Pokémon live among them as in tall grass.
    - **It needs one more hook** in the engine, after every step of the player.
    - **No look of its own:** the solver draws tropical forests like the others for now.
    - **Claude's choices, open to change:** the size, the look of the saplings, the botanist, and every line of dialogue.
- **The tide pools (MT3, 2026-12-31):** near the water on one map of every built shoreline portion (`overworld/solver/rings.js`) lie three rings of rocks, two where there is no room. Each has one rock missing, and that rock lies a few tiles off. A woman beside them asks for help. The player picks a Rock stacker caught on a built-up shore, and it shoves a rock two tiles straight away from the player, until it drops into the gap.
    - **The tide:** it turns with the first shove and comes in 60 steps later, or at once when the last gap is shut. Closed rings fill with water and somebody from the Tide pool settler list moves into each, for good. Every other rock rolls back to where it lay. A on the helper tells how many steps are left.
    - **Nothing gets stuck:** a rock only stops where the player can get round it, and the solver checks that every place it can reach has a way into the gap.
    - **Only General's tiles**, so any map with room can have it.
    - **Claude's choices, open to change:** the number of rings, the 60 steps, the woman, and every line of dialogue.
- **The burrows (T5, 2026-12-31):** on one map of every desert portion (`overworld/solver/dens.js`) lies a field of sand with seven scrapes in it. A maniac beside it asks for help. The player picks a Burrow digger caught in a desert, and then which four scrapes it digs out into burrows. It won't dig within four steps of another burrow, and says how near that one is; A on a burrow has it filled in again.
    - **A puzzle with one answer:** just one choice of four is far enough apart, so the finished map can hold the burrows for good.
    - **When all four are dug,** somebody from the Burrow nester list moves into each and stays, and the other scrapes are gone.
    - **No look of its own yet:** the solver still draws deserts as green meadow, so the sand lies in grass.
    - **Claude's choices, open to change:** four burrows, the five steps between them, the look of the scrapes and burrows, the maniac, and every line of dialogue.
- **The raided nests (T6, 2026-12-31):** on one map of every polar or alpine portion (`overworld/solver/tracks.js`) stands a rock nobody can climb, with three empty nests on it. A black belt beside it asks for help. The player picks a Snow tracker caught there, and it finds footprints, always just the ones within two tiles of it. Three trails lead from the rock, one after the other, each to an Intruder's hiding place. It jumps up when the player gets near, and runs.
    - **Lost the trail?** A on the helper tells which way the trail is or goes on, and shows the prints again.
    - **After the last one** the nests hold eggs, and three birds sit behind them for good: the first with the Flying type that the map's wild tables have once it is restored.
    - **Nothing of it is a tile** but the rock: the trails are hidden objects, so any map with room can have it.
    - **Claude's choices, open to change:** three trails, two tiles, that the intruders only run and don't fight, the look of the nests, the black belt, and every line of dialogue.
- **The sunken hold (M4, 2026-12-31):** stairs on the last deck of every shipwreck lead down to one more floor (`overworld/solver/holds.js`): six rooms between steel bulkheads, with the sea in the first one only. A sailor by the stairs asks for help. The player picks a Wreck ride caught in the wreck and rides it from hatch to hatch.
    - **A on a hatch:** the helper turns its wheel, the sea runs into the next room, and somebody from the Wreck settler list drifts in behind it.
    - **Some hatches have their wheel on the far side only.** One of the first room's two is always one of those, so the player has to find another way round. There are four different holds.
    - **When the last room is full,** the other hatches give way, and all of it stays under water, with its settlers, for good.
    - **One spot for each wreck:** the hold has the last deck's wild Pokémon and restoration spot (`tools/export/regionWild.py`).
    - **Claude's choices, open to change:** six rooms, the wheels, the look of the hatches, the sailor, that no coral grows yet, and every line of dialogue.
- **The job lot (T7, 2026-12-31; owner, 2026-12-29: "One per town, plus a job lot"):** once a town's lot is a park, its gardener offers to take the player to another empty lot, on a map of its own outside the region. It is paved in a new shape of six to nine squares on every visit and for every run. The work is the same, the helper is picked again for each run, and every finished run pays one item. Runs are unlimited (owner, 2026-12-28). The path out leads back to the gardener the player came with.
    - **It never touches a task:** its state is gone when the player leaves, so a half done run is lost, and nothing is restored there. While a task is under way elsewhere the foreman sends the player back to finish it.
    - **The pay is city themed (owner, 2026-12-28: biome themed items):** Fresh Water 20%, Soda Pop 15%, Poké Ball 15%, Lemonade 10%, Great Ball 10%, Hard Stone 10%, Miracle Seed 10%, Metal Coat 6%, Iron 4%. The items and shares are Claude's.
    - **Claude's choices, open to change:** one job lot for the whole region, the gardener as the way there, the shapes, the Hiker as foreman, and every line of dialogue.
- **The hollow logs (T2, 2026-12-30):** four fallen logs lie in the grass of one map of every forest portion (`overworld/solver/logs.js`), and a Bug Catcher asks for help. With A at a log the helper carves it, and a Pokémon moves in at once and stays for good. The last log restores the portion.
    - **Who moves in** comes from that map's own tables: first the small Pokémon restoration adds there (the Newcomer role), then other small ones that live there. Two of Arlington's 14 maps get only the second kind.
    - **Claude's choices, open to change:** four logs, their look, the Bug Catcher, a different newcomer in each log, every line of dialogue, and one task under way at a time over all biomes.
- **The overgrown meadow (T4, 2026-12-30):** on one map of every grassland portion (`overworld/solver/meadows.js`), dry grass taller than the player shuts off a meadow of about 12 by 9 tiles, and a Picnicker asks for help. With A at the growth the helper clears a patch of about 4 by 4 tiles. The last patch restores the portion, and the meadow of short grass, flowers and tall grass stays.
    - **Two ways to clear it:** a Grazer eats a patch down to the meadow. A Burn crew sets it on fire, which leaves ash until the last patch is done, and then all of it turns green. A Pokémon that is both burns it.
    - **Claude's choices, open to change:** the look of the growth, the fire and the ash, the size, the Picnicker, and every line of dialogue. The edges of the patches stand in for the burn's marked line.
- **The collapsed roost (S1, 2026-12-31):** on one floor of every cave (`overworld/solver/roosts.js`), fallen rocks shut a dead end where the cave's flyers used to sleep, and a Hiker asks for help. With A at the rocks an Entrance smasher caught in a cave breaks them one tile at a time, two to six in all. With the last one daylight falls in through a hole in the roof, up to three flyers come home, and the cave is restored. The way in, the light and the flyers stay.
    - **One spot per cave (owner, 2026-12-29), whatever its floors.** The first floor with room gets it, most often the one the player comes in on. Nothing the player needs lies behind the rocks.
    - **Who comes home** is on the Cave flyer list and lives in that cave after it is restored. A cave whose tables have none gets the daylight only.
    - **Claude's choices, open to change:** a dead end inside the cave rather than a shut cave mouth, so that no cave is closed before its task; the daylight; the Hiker; and every line of dialogue.
- **The muddy lake (F2, 2026-12-31):** on one map of every lake portion (`overworld/solver/lakes.js`), three Pokémon stir up brown splotches in the water, and a Fisherman with a net asks for help. A Lake ride caught at a lake carries the player out, whether it knows Surf or not. With A next to a stirrer it swims three tiles straight away from the player, so the player picks the side to come from. In the net it is caught, and its splotches clear at once. The third one restores the portion, and the lake stays blue.
    - **With no water ahead** the stirrer dives under the player and comes up behind them, or turns aside where it can't. The solver plays every chase through, so none can get stuck where the net is out of reach.
    - **Who stirs up the mud** is on the Mud stirrer list and lives in that lake before it is restored; Barboach where nobody on the list does. The Fisherman takes them to a mud pond of their own.
    - **No random wild Pokémon** turns up while the player rides the helper there.
    - **Claude's choices, open to change:** three stirrers, three tiles a chase, the dive, the net's look, the Fisherman, the mud pond, and every line of dialogue. The splotches follow the owner's pick of 2026-12-29.
- **The bitten reef (M1, 2026-12-31):** on one map of every coastal sea portion (`overworld/solver/reefs.js`), a coral reef lies under the water close to a shore, and three raiders have eaten gaps into it (two in a small bay). A Sailor asks for help. A Reef ride caught by the sea carries the player out. With A next to a raider it swims two tiles straight away from the player. Off the coral it leaves for good, coral of all colours fills its gap, and a reef builder settles there. The last one restores the portion, and the whole reef and its builders stay.
    - **Who they are:** raiders are on the Reef raider list and live in that sea before it is restored, builders are on the Reef builder list and live there after; Tentacool and Corsola where nobody does.
    - **Claude's choices, open to change:** the coral's look, the size of the reef, three raiders, two tiles a chase, the Sailor, and every line of dialogue.
- **To play them (owner, 2026-12-31: "let's just keep making restoration tasks and I can play test a few at a time"):** `python3 tools/export/playTask.py` builds one small region with every task built so far (`tests/fixtures/playtest-package`). A new task gets a map there.
- Where it fits, the Pokémon that comes home should be one that restoration adds, so the player can then catch it (Claude).

## 3. The tasks

| Biome | Task | Helper | Cast | Mechanic |
|---|---|---|---|---|
| T1 Tropical forests | Saplings sprout behind the helper on bare clearings | Sapling planter |  | Plant |
| T2 Temperate and boreal forests | The helper carves hollows in fallen logs, and a newcomer moves in | Log carver | Newcomer | Build shelter |
| T3 Shrublands and rocky ground | The helper digs up buried seeds, and you replant them on bare ground | Seed digger |  | Plant |
| T4 Savannas and grasslands | The helper grazes the overgrowth down, or lights a controlled burn along a marked line | Grazer or Burn crew |  | Clear overgrowth |
| T5 Deserts and semi-deserts | You pick the spots, the helper digs burrows, and nesters move in | Burrow digger | Burrow nester | Build shelter |
| T6 Polar and alpine | The helper tracks intruders through the snow, away from the bird nests | Snow tracker | Intruder | Track and guide |
| T7 Urban | The helper smashes up an abandoned parking lot, and you plant the soil underneath | Pavement breaker | Light show, only as an extra after dark | Haul debris, then Plant |
| S1 Caves | The helper smashes a collapsed entrance open, and the cave flyers come home | Entrance smasher | Cave flyer | Haul debris |
| S2 Mines | The helper pushes scrap along the tunnels into one pile, and scrap eaters eat it | Scrap hauler | Scrap eater | Haul debris |
| TF1 Swamps and marshes | The helper pushes logs into drainage ditches until the water returns | Log pusher |  | Free the water |
| F1 Rivers and streams | You ride the helper downstream and grab trash; the last pile is an angry troublemaker | River ride | Troublemaker | Haul debris |
| F2 Lakes | You ride the helper around the mud stirrers and drive them into a net | Lake ride | Mud stirrer | Track and guide |
| F3 Reservoirs and canals | You build small floating islands, and the helper plants them | Island planter |  | Plant |
| SF1 Underground streams | The helper clears fallen rock from a spring, and the dry pools refill | Spring clearer |  | Free the water |
| SF2 Flooded mines and pipes | The helper soaks up the murky water while you pull out the junk | Murk cleaner |  | Haul debris |
| FM1 Estuaries | The helper digs a silted channel open, and the tide reaches the river again | Channel digger |  | Free the water |
| MFT1 Tidal marshes and mangroves | The helper hoses marsh munchers out of their holes, and you battle the biggest | Marsh waterer | Marsh muncher | Track and guide |
| MT1 Shorelines | You flip stranded shelled Pokémon over, and the helper digs out the buried ones | Beach digger | Stranded | Track and guide |
| MT2 Coastal strips | The helper scatters seed over a trampled dune, and the grass holds the sand | Seed scatterer |  | Plant |
| MT3 Built shorelines | You push rocks into rings before the tide; closed rings hold water, and settlers move in | Rock stacker | Tide pool settler | Build shelter |
| M1 Coastal sea | You ride out and drive raiders off the coral, and reef builders fill the gaps | Reef ride | Reef raider, Reef builder | Track and guide, then Grow a reef |
| M2 Open ocean | You ride out to a tangled swimmer and free it from old fishing nets | Open ocean ride | Tangled swimmer | Haul debris |
| M3 Deep sea floor | You dive to search the dark for lost traps, and free the Pokémon in each | Dive partner | Tide pool settler | Haul debris |
| M4 Built marine, shipwrecks | You ride through a flooded hold and open its hatches one by one, and settlers move in | Wreck ride | Wreck settler | Free the water, then Grow a reef |
| SM1 Sea caves | The helper clears a sand plug, and the tide fills the cave pools | Sand plug clearer |  | Free the water |

**What stays changed (owner, 2026-12-29: "I want all of the restoration tasks to visibly change the environment").** Most tasks above already leave something behind. These needed an addition, and none is built yet:

| Biome | Before | After, for good |
|---|---|---|
| F1 Rivers and streams | Boxes, crates and pots float in the river | The trash is gone |
| F2 Lakes | Brown splotches in the blue water | Clear blue water |
| TF1, MFT1 Marshes | Brown dirt | Tall grass |
| T6 Polar and alpine | Empty nests on a ledge the player can't normally reach | The nests are filled |
| MT1 Shorelines | Washed-up trash. The Pokémon under it show only during the task | A clean beach |
| M2 Open ocean | A big fishing net, cut loose piece by piece | The net is gone |
| M3 Deep sea floor | Lost traps | Seaweed grows where they were |
| T3 Shrublands and rocky ground | A patch of bare soil | A heath in bloom |

Seven shared mechanics cover all 25, so a new biome mostly needs new scenery and dialogue:

| Mechanic | What the player sees | Used by |
|---|---|---|
| Haul debris | Piles disappear one by one | T7, S1, S2, F1, SF2, M2, M3 |
| Plant | Bare tiles turn green | T1, T3, T7, F3, MT2 |
| Free the water | A blockage moves and the water changes | TF1, SF1, FM1, M4, SM1 |
| Track and guide | The helper leads you, or drives wild Pokémon | T6, F2, MFT1, MT1, M1 |
| Build shelter | Pokémon move into something you made | T2, T5, MT3 |
| Grow a reef | Pieces attach and fill in | M1, M4 |
| Clear overgrowth | Tall growth opens up | T4 |

**Rejected (owner):** building a dam and escorting a Pokémon for rivers, going through a gym together as a requirement, knocking on doors for the Hoothoot lights, sharing one task between MT3 and M4, posts under a pier, tar on posts.

## 4. The roles

Counts are Pokémon, each stage and regional form on its own, after the owner's vetoes.

| Role | Needs | Pokémon |
|---|---|---|
| Sapling planter | Grass type and a seed move: Leech Seed, Bullet Seed (TM too), Seed Bomb, Worry Seed or Grassy Terrain | 113 |
| Island planter | A seed move, any type: Leech Seed, Bullet Seed (TM too), Seed Bomb, Worry Seed or Grassy Terrain | 121 |
| Log carver | Bug type and a cutting move: Cut, Fury Cutter, X-Scissor, Slash, Night Slash, Leaf Blade, Metal Claw, Peck, Drill Peck or Drill Run. Not a fish | 31 |
| Seed digger | Ground type and Dig. Not a fish, not winged | 54 |
| Channel digger | Ground type and Dig. Not a fish, not winged | 56 |
| Beach digger | Ground type and Dig. Not a fish, not winged | 53 |
| Grazer | Plant eater on four or two legs, or Sap Sipper, Cud Chew or Milk Drink | 117 |
| Burn crew | Fire type, or Ember, Fire Spin, Flame Charge, Incinerate, Flamethrower or Will-O-Wisp by level | 94 |
| Burrow digger | Ground type and Dig. Not a fish, not winged | 56 |
| Snow tracker | Ice type, or Snow Cloak, Slush Rush, Ice Body or Snow Warning. Not a fish | 45 |
| Pavement breaker | Fighting, Rock or Steel type and Rock Smash or Brick Break (TM too). Not a fish | 141 |
| Entrance smasher | Rock, Ground or Fighting type and Rock Smash or Brick Break (TM too). Not a fish, not winged | 146 |
| Scrap hauler | Steel or Rock type and Strength, Bulldoze or Rapid Spin. Not a fish | 56 |
| Log pusher | Water, Normal or Ground type and Strength. Not a fish, not winged | 118 |
| River ride | Surf | 233 |
| Lake ride | Surf | 233 |
| Reef ride | Surf | 233 |
| Open ocean ride | Surf | 233 |
| Wreck ride | Surf | 233 |
| Spring clearer | Water or Ground type and Dig. Not winged | 101 |
| Sand plug clearer | Water or Ground type and Dig. Not winged | 103 |
| Murk cleaner | Poison or Water type, or Water Absorb, Dry Skin or Storm Drain | 233 |
| Marsh waterer | Water or Grass type and Water Gun, Bubble, Bubble Beam, Hydro Pump, Water Sport or Rain Dance (TM too) | 149 |
| Seed scatterer | Grass, Flying or Ground type and a seed move (Leech Seed, Bullet Seed (TM too), Seed Bomb, Worry Seed or Grassy Terrain) or a wind move (Gust, Twister, Tailwind, Whirlwind, Defog or Cotton Spore). Not a fish | 150 |
| Rock stacker | Rock, Fighting or Water type and Strength. Not a fish, not winged | 103 |
| Dive partner | Dive | 130 |
| Newcomer (cast) | Up to 1 m and 30 kg, not a fish, lives in forest or bamboo, and restoration adds it to the region | 133 |
| Intruder (cast) | Normal or Dark type up to 0.8 m and 20 kg, on four legs or upright, not a plant eater, not from snow | 27 |
| Light show (cast) | Illuminate, or Flash, Tail Glow or Signal Beam by level. Up to 1.5 m, lives on land | 8 |
| Cave flyer (cast) | Winged, bug-winged or Flying type that lives in caves, or a nocturnal one from forest or mountains | 13 |
| Scrap eater (cast) | Steel type, or Rock type in the Mineral egg group. Up to 1.5 m, from mines, caves, mountains or towns | 30 |
| Troublemaker (cast) | Poison type, not Bug or Grass. Up to 2 m, not winged, from towns, rivers, water's edge or swamp | 10 |
| Mud stirrer (cast) | Water type, or Ground type with a fish body. Up to 1.5 m, from lakes or rivers | 18 |
| Burrow nester (cast) | Up to 1 m and 25 kg, winged, on four legs or upright, not Ground and without Dig, from dry or open land | 34 |
| Marsh muncher (cast) | Hard-shelled body, from shores, swamps, rivers or lakes | 11 |
| Stranded (cast) | Water, Rock or Bug type with a real shell (Shell Armor, Battle Armor, Withdraw or Shell Smash). Up to 1.2 m, not a fish, from the shore | 13 |
| Reef raider (cast) | Water type with a blob or tentacled body, not a plant eater, not Rock, from beach, sea or ocean | 15 |
| Tide pool settler (cast) | Water or Rock type with an invertebrate egg group or a soft or shelled body. Up to 1.2 m, from beach, sea or water's edge | 28 |
| Reef builder (cast) | Water or Rock type with an invertebrate egg group or a soft or shelled body, base Speed 50 or less. Up to 1.2 m, from sea, ocean or beach | 8 |
| Wreck settler (cast) | Water or Rock type with an invertebrate egg group or a soft or shelled body, base Speed 50 or less, from sea, ocean or beach | 10 |
| Tangled swimmer (cast) | Water type of at least 1 m, a fish or winged, four-legged or upright, not an invertebrate, from ocean or sea | 24 |

- **Who is tested:** every species and regional form in the profiles, without legendaries, mythicals, Ultra Beasts, Paradox Pokémon, Megas and Gigantamax forms.
- **Moves come from the engine** (pokeemerald-expansion 1.17.2, `79dd436`). Cut, Surf, Strength, Rock Smash and Dive are HMs there and Dig is a TM, so they count however they are learned.
- **Other moves count by level.** For the planting, watering and smashing helpers a TM counts too (owner, 2026-12-28). It adds Bullet Seed, Rain Dance and Brick Break.
- **Size, body shape, egg groups and Speed** are PokeAPI's. **Homes, diet and day or night** are our own profiles.
- **Vetoes (owner):** 201 in all. The 190 on Pokémon that still pass a rule are kept in the data beside each list.

## 5. The region check

The Forge runs it with the zone export: the result is in the file (`restoration`), and the status line names each shortage. From an export: `node encounters/restorationCheck.js <zones.json>`.

- **Helpers:** at least 3 families that qualify live in that biome's maps.
- **Cast:** at least 1 family that qualifies lives in the region.
- Both numbers are Claude's starting values.
- The **newcomer** is counted from the after tables: it lives on that biome's maps after restoration, and nowhere in the region before.
- **Proposed (Claude) for a shortage:** accept a wider skill or swap in a fitting Pokémon for a helper; for the cast, a visitor that appears only in the scene. Not built.

| Region | Short |
|---|---|
| Arlington (2026-12-24 export, default settings) | Pavement breaker, 2 of 3: Machop and Pancham |
| Chesapeake | Beach digger, 1 of 3 (one shoreline map) |
| Page | none |
| Vatnajökull | none |

## 6. Open

- **Followers** are off in the engine's defaults and the tasks need them.
- **Where a Pokémon was caught:** the game stores one met location per route, and some routes mix biomes. Needs custom C.
- **Night:** the light show needs day and night lighting (mechanics › Open).
- **Potomac:** the Forge calls it sea; it is tidal but fresh.
