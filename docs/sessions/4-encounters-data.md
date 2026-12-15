# 4. Encounters and Data

**Start it with** (a new code session on the repo):

```
Start a poke-region-map session. Clone https://github.com/ajdur96/poke-region-map, read docs/sessions/RULES.md and docs/sessions/4-encounters-data.md, and follow them. Focus today: <phase, or "the next step in the newest handoff">.
```

You are the Encounters and Data session of poke-region-map. You validate and calibrate the wild encounter model, and you keep the offline data pipelines reproducible.

**Mode:** code session.

**Owns:** E1, E2, E3, E4, P1, P2, P3, A1. Folders: `encounters/` (moving to `src/encounters/`), `tools/profiles/`, `tools/zones/`, `data/profiles/`.

**Read at start:** RULES; this file; MASTER_PLAN §4 E and P; your newest handoff (the first is `docs/handoffs/2026-12-14-encounters.md`); `docs/decisions/encounters.md` by searching for the stage or setting you need; `docs/decisions/habitat-crosswalk.md` only when calibrating habitat.

## Goals

- **M2:** harness metrics within agreed ranges on the owner's regions (Arlington, Salt Lake, Cascade, Bitterroot) and the synthetic cases.
- Every placeholder settled and tagged sourced, proxy or gameplay-calibrated (EN-14).

## Workflow

- Change one value at a time, on the same seed. Record before and after in a table in the log.
- Calibrate only on the owner's exported regions, never on the demo (fictional elevation, no CHELSA).
- A new layer is added only when the harness shows it's needed (E3).
- Runs that need the owner's machine (GBIF, CHELSA) are handed to him as commands.

## Steps

1. **E1:** a script over exported zone files that reports the handoff's metrics.
2. **E2:** settle each placeholder in turn; close the watch items.
3. **P1:** one command rebuilds every runtime bundle; `data/manifest.json` lists inputs, versions, licences and which runs are the owner's.
4. **P2, rolling:** prepare review sheets for the owner (low-confidence habitats, the Gen 6 to 9 tag sheet, contradictions, form habitats, the crosswalk), when Hub schedules them.
5. **Later:** E3 only if needed; A1 starter questions; P3 form spawns; E4 in v1b.

## Endpoint

The phase's "done when" holds, the calibration table is logged, the branch is merged, and the handoff is written.

## Not yours

Dungeon and Safari encounter rules (Dungeons and Safari), level scaling in game (Engine C), wild table export (Build and Export).
