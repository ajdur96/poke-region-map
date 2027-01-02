# Save Carryover — Decisions Log

_Last updated: 2026-12-22_

A living record of decisions about carrying a finished save into the next Forge region, and the three-region trilogy. "Why" lines record only reasons the project owner gave. Items marked **Proposed** or listed under **Open** are not final.

The owner's write-up of 2026-12-20 started in the Claude Project as `claude/carryover-decisions.md`. Under PL-05 this log is now the source of truth. The design that carries it out is [docs/specs/save-carryover.md](../specs/save-carryover.md).

---

## Concept (owner, 2026-12-20)

- A player who became **Champion** in a Forge-generated region can load that save when creating the next region, and some things carry over.
- Done twice, that makes **3 regions total** for the complete story.

## Decided (owner, 2026-12-20)

- **No Pokémon carry over.**
- **Starter in regions 2 and 3 is an egg** of one of the player's Hall of Fame team, hatching at the end of the tutorial.
- **Carries over:** Field Notes, Dex, completed missions, badges. Items maybe (see Open).
  - **Badges: trophy only.** They don't work in the new region.
  - **Dex: separate lifetime Dex and regional Dex.**
- **Power resets.**
- **Compatibility:** only saves from the same Forge version. Defined as the save-format version on 2026-12-21 (see below).
- **Story changes in each region:** missions not done in earlier saves are included; different professor and evil teams.
- **Generation toggle:** locked at region 1. Later regions may optionally expand to any generation in region 1's **starter generation selection** (the starters have their own selection, separate from the region's).
- **Areas:** no reuse, no overlap with earlier regions.
- **Full Dex:** no hard guarantee that every species appears across the 3 regions. Middle ground:
  - **Regional Dex** is the completable goal; the lifetime Dex is a collection.
  - **Soft bias:** regions 2 and 3 slightly favor unseen species, only where the habitat fits.
  - **Post-game captive breeding program** in the Safari Zone after region 3's Champion offers whatever is still missing.
- **Legendaries and mythicals** count toward the lifetime Dex; catch plans later.

## Decided (owner, 2026-12-21, answers to the Hub review)

- **Egg is systematic (decided 2026-12-21).** Seeded, so the same region always gives the same egg. The rule is the one proposed on 2026-12-20: from the Hall of Fame families, pick the one whose type is least common in the new region and that isn't found there; fall back to the normal starter rule (EN-12) if none can breed.
- **"Same Forge version" means a save-format version (decided 2026-12-21).** The stamp carries a save-format version that changes only when the save layout changes, not with every Forge release.
- **A mission the region can't host moves to the Safari Zone or an indoor dungeon (decided 2026-12-21).** Owner's words: "when a region can't host a needed mission, we could always do it in the safari zone or perhaps even indoors in a dungeon." This replaces the Hub's suggestion to reword the mission to an analogue habitat.
- **Breeding desk unlocks come in the last stretch (decided 2026-12-21).** Thresholds sit near the end of the regional Dex, not at a raw percentage from the start. The Hub's example was 80%, 90% and 95%. **Starting values (decided 2026-12-21):** owner: "good, tune them later".

- **The reader is JavaScript in the Forge (decided 2026-12-21).** Owner: "yes" to the recommendation.
- **The egg comes from the most recent Hall of Fame team (decided 2026-12-21).** Owner: "yes" to the recommendation.
- **Mission fallback order (decided 2026-12-21):** the Safari Zone first, since every region has one; an indoor dungeon only when the mission's habitat is a cave or indoors. Owner: "yes" to the recommendation.

## Plan (owner, 2026-12-21; PL-17)

- **Carryover is its own track after v1a, parallel to v1b (decided 2026-12-21).** It does not become part of v1b.
- **The save stamp (K1) is part of v1a (decided 2026-12-21),** and M6 gains a stamp check, so Arlington Champion saves can carry forward.
- **Phases K1 to K6 and milestones M8 Second region and M9 Trilogy approved as written (2026-12-21).** See MASTER_PLAN › K.

## Leaning (owner, 2026-12-20)

- **Breeding program is a simple breeding desk** (an NPC gives an egg of a missing species), maybe with some of the reintroduction idea. New species unlock as the regional Dex fills up.
- **Where it stands (owner, 2027-01-01):** "Let's eventually put the breeding desk at the day care. They can learn about genetics and evolution." This replaces the Safari Zone as its place. Not built; whether it still opens only after region 3 is open.

## Proposed (Hub review 2026-12-20; the spec assumes these)

- **The Forge bakes carryover at build time.** The Forge reads the old save, read only, checks `FLAG_SYS_GAME_CLEAR`, and writes the carryover into the new ROM. The game never reads the old save.
- **No polygons in the save.** The stamp stores the seed and the frame parameters; the Forge regenerates the frame for the overlap check.
- **One compact carryover blob** that each region writes forward, so saves stack (region 2's save carries region 1's data for region 3).
- **Stable registry IDs** that the Forge owns for missions, Field Notes, professors and evil teams, never raw flag numbers.
- **The reader touches only flags, Dex bits, the Hall of Fame sectors and the stamp.** It never decodes the encrypted Pokémon data.
- **Breeding desk, light reintroduction** (2026-12-20): the desk names the habitat the species needs; bring the hatchling to the matching Safari area to keep it as an ambassador animal.

## Open

- Which items carry over
- Breeding desk: how much reintroduction to add
- Soft-bias strength vs. the region-variety slider
- How legendaries and mythicals are caught
- Professors and evil teams for regions 2 and 3 (sprite availability) **Decided 2026-12-22 (story › Trilogy cast, ST-12, ST-14); sprites still open in story › Open.**
- Region 2 and 3 opening and tutorial (region 1 uses "What is ecology?") **Decided 2026-12-22 (ST-19): short welcome-back opening.**
