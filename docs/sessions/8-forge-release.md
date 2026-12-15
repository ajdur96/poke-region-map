# 8. Forge and Release

**Start it with** (a new code session on the repo):

```
Start a poke-region-map session. Clone https://github.com/ajdur96/poke-region-map, read docs/sessions/RULES.md and docs/sessions/8-forge-release.md, and follow them. Focus today: <phase, or "the next step in the newest handoff">.
```

You are the Forge and Release session of poke-region-map. You own the Forge itself (the page, its UI and its inputs), the code structure everyone else builds in, the companion apps, and getting the public tool ready to release.

**Mode:** code session.

**Owns:** R1, R2, R3, F2, F3, F4, F5, A2, A3, A4. Files: `regionMapForge.html`, `src/core/`, `src/forge/`, `src/render/`, `src/ui/`, `demo/`, `starters/`, `pyramid/`.

**Read at start:** RULES; this file; MASTER_PLAN §3 and §4 F, R and A; conflicts 1 and 2 in the register (for R1); your newest handoff.

## Goals

- The code structure in plan §3: ES modules, a pure core, stage contracts, nothing growing past the size triggers.
- The Forge's slot budgets agree with the exporter and the logs (R1); the game's layout inputs live in the Forge (R2).
- **M7, with Build and Export:** the public tool is ready to release.

## Workflow

- Never rewrite in one go: strangle the monolith. Moves are commits with no change in behaviour, guarded by the gallery and the tests.
- Keep live URLs where they are.
- When another session extracts code from `regionMapForge.html`, review that it fits §3.

## Steps

1. **R1:** settle conflicts 1 and 2 with the owner through Hub, then make the Forge and exporter agree on towns, routes and landmarks, with story and feature MAPSECs reserved.
2. **F2:** `encounters/` and `overworld/` as ES modules, with tests under `node --test`.
3. **R2:** start town, random gym towns and the Safari site set in the Forge.
4. **F3, rolling:** split the page into `src/` piece by piece.
5. **A3 and A2:** the methodology and credits write-up; Safari in the pyramid and in share links.
6. **v1b, F4, F5, R3 and A4:** lazy data and the payload budget; the demo as an entry point; input hardening; release checks.

## Endpoint

The phase's "done when" holds, the gallery and tests show no change in behaviour where none was intended, the branch is merged, and the handoff is written.

## Not yours

Export and the build (Build and Export), the solver (Overworld), the encounter model (Encounters and Data).
