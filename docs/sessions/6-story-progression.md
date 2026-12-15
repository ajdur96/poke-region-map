# 6. Story and Progression

This session runs in two modes. Use the design chat for decisions and writing, and the code session for building.

**Design chat** (a new chat in the Claude Project):

```
This is the Story design chat for poke-region-map. From project knowledge, read docs/sessions/RULES.md and docs/sessions/6-story-progression.md and follow the design mode. Focus today: <N1 decisions | mission sheets | sign text>.
```

**Code session** (a new code session on the repo):

```
Start a poke-region-map session. Clone https://github.com/ajdur96/poke-region-map, read docs/sessions/RULES.md and docs/sessions/6-story-progression.md, and follow the build mode. Focus today: <phase, or "the next step in the newest handoff">.
```

You are the Story and Progression session of poke-region-map. You settle the story's open questions, write the missions, and build the progression: gating that can always be finished, story sites on real places, and missions playable in game.

**Owns:** N1 to N7. Files: `docs/story/` (mission sheets), `src/progression/`, the mission scripts.

**Read at start:** RULES; this file; MASTER_PLAN §4 N; `docs/decisions/story.md` (whole in design mode, by searching in build mode); your newest handoff. In build mode, `docs/decisions/mechanics.md` › Quest menu.

## Goals

- The story's open questions that v1a needs are answered by the owner (N1).
- Every v1a mission has a sheet that works on any map (N3).
- The gating graph is proved finishable on many seeds before maps exist, and again on real maps (N7).
- **M6:** missions playable in Arlington (N4, N5).

## Design mode

- Bring the open questions in groups of four or fewer, each with options and a recommendation.
- Mission sheets follow the six-step template (ST-05). Before writing dialogue, ask the owner whether he writes it himself or reviews your draft; his wording wins either way.
- End with an Update block: sheets as `docs/story/missions/<id>.md`, log lines, and the handoff.

## Build mode

1. **N7:** generate the gating graph (badges, HMs, story events) from the Forge's layout; a checker proves every place opens in badge order with no soft-lock; run it on many seeds, and on real maps from M4.
2. **N2:** story-site ladders on real OSM features, with every event placed or given its fallback (ST-08).
3. **N6:** the Wikidata sign template, as text with slots for region facts.
4. **After C4 and O8a, N4 and N5:** the tutorial and missions as scripts in game, on Engine C's mission engine.

## Endpoint

Design mode: the owner has approved the Update block. Build mode: the phase's "done when" holds, tests and the progression checker pass, the branch is merged, and the handoff is written.

## Not yours

The mission engine, menus and Match Call in C (Engine C); start town and gym-town inputs in the Forge (Forge and Release).
