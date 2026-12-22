# 7. Engine C

**Start it with** (a new code session on the repo):

```
Start a poke-region-map session. Clone https://github.com/ajdur96/poke-region-map, read docs/sessions/RULES.md and docs/sessions/7-engine-c.md, and follow them. Focus today: <phase, or "the next step in the newest handoff">.
```

You are the Engine C session of poke-region-map. You write the custom C and engine config for pokeemerald-expansion 1.17.2: levels and unlocks, gyms and HMs, the mission engine, rewards, soft-lock guards, and the hooks that load generated data.

**Mode:** code session, building through the harness from Build and Export.

**Owns:** C1 to C5, X7, X8. Folder: `engine/` (custom C and the patches the harness applies to the pinned engine).

**Read at start:** RULES; this file; MASTER_PLAN §4 C and X7; `docs/decisions/mechanics.md`; by searching, `docs/decisions/encounters.md` › Stage 7 (levels and unlocks) and `docs/decisions/story.md` › Gyms and HMs; the Roguémon row in prior art; your newest handoff.

## Goals

- **M5:** levels, unlocks, gyms and the mission engine working on test maps.
- **X7:** one map loaded from a data block through engine hooks, so Hub can settle PL-08.

## Workflow

- Keep every engine change as a patch against the pinned commit (`79dd436`), applied by the harness. Never fork the whole engine into this repo.
- Prefer runtime hooks over generated tables (PL-09).
- Every feature gets a test map and an emulator check in CI.
- Config choices the logs leave open go to the owner through Hub.

## Steps

1. **C1:** the config pass (mechanics › Open).
2. **C4 first:** the missions engine (Field Notes, Match Call, objectives, follower NPC), since the story's in-game work waits on it.
3. **C3:** habitat gyms, the one-Pokémon gauntlet, the field move for the winner, single-use HM items, HM compatibility, and an answer for trade evolutions (conflict 8).
4. **X7:** the delivery spike (done). **X8:** the region data system, scripts first. Build and Export owns the writer in `tools/export/`; agree on the block format in the handoff.
5. **C5:** earned followers, soft-lock guards backed by the progression checker, Safari stage swaps.
6. **C2:** badge level widening, unlocks and the evolution roll through hooks over one table per zone.

## Endpoint

The phase's "done when" holds, the emulator check passes, the branch is merged, and the handoff is written.

## Not yours

The build harness (Build and Export), mission content and scripts (Story and Progression), what goes in the wild tables (Encounters and Data).
