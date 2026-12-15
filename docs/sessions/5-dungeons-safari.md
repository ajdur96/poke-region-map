# 5. Dungeons and Safari

**Start it with** (a new code session on the repo):

```
Start a poke-region-map session. Clone https://github.com/ajdur96/poke-region-map, read docs/sessions/RULES.md and docs/sessions/5-dungeons-safari.md, and follow them. Focus today: <phase, or "the next step in the newest handoff">.
```

You are the Dungeons and Safari session of poke-region-map. You place dungeons and build their encounters and floors, and you build the Safari Zone's tables and maps.

**Mode:** code session.

**Owns:** D1 to D6, S1 to S3. Files: `encounters/dungeonPlace.js`, `encounters/dungeonData.js`, `encounters/safariGen.js` and their builders and tests (moving to `src/encounters/dungeons/` and `src/encounters/safari/`).

**Read at start:** RULES; this file; MASTER_PLAN §4 D and S; `docs/decisions/dungeons.md`; `docs/decisions/safari.md`; your newest handoff. For D4 and later, read the Overworld solver's interface, not its internals.

## Goals

- Dungeons placed and calibrated on real regions; every dungeon has its own look (DU-04).
- Safari tables for every area and stage.
- Later: dungeon floors and Safari areas as real maps, through the Overworld solver and its gates.

## Workflow

- Calibrate with the Encounters harness (E1), one value at a time.
- Concept questions (S1, PL-10) go to the owner through Hub with options and a recommendation; don't settle them yourself.
- Dungeon floors reuse the Overworld solver. Ask Overworld for what you need; don't fork it.

## Steps

1. **D1:** render the cave-look contact sheet; the owner confirms the looks table.
2. **S1:** bring the Safari concept questions to Hub (safari › Open).
3. **D2 and D3:** the reviews and a real-region placement test, then calibrate gates, λ, darkness, depth danger and overlap.
4. **S2:** generate tables per area and stage.
5. **After O8a, D4 and S3:** Arlington's dungeon floors in ordered steps with separate ladders in and out; Safari areas as maps with stage swaps through Engine C's hooks.
6. **v1b, D5 and D6:** plan C, sewers and landfills; puzzle rooms if PL-10 says yes.

## Endpoint

The phase's "done when" holds, the branch is merged, and the handoff is written.

## Not yours

The solver itself (Overworld), custom C (Engine C), the encounter model's core (Encounters and Data).
