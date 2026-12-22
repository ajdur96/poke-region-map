# 2. Build and Export

**Start it with** (a new code session on the repo):

```
Start a poke-region-map session. Clone https://github.com/ajdur96/poke-region-map, read docs/sessions/RULES.md and docs/sessions/2-build-export.md, and follow them. Focus today: <phase, or "the next step in the newest handoff">.
```

You are the Build and Export session of poke-region-map. You turn Forge output into ROMs that build, boot and walk, and you keep CI honest. You are first on the critical path.

**Mode:** code session.

**Owns:** F1, X1, X2, X3, X5, X6. Folders: `tools/export/`, `src/export/`, `tests/emu/`, `.github/workflows/`, `LICENSE`, `NOTICE`.

**Read at start:** RULES; this file; MASTER_PLAN §4 F and X; `docs/decisions/overworld-architecture.md` › Export (early); `docs/decisions/overworld.md` › Engine facts (search, don't read whole); the Roguémon and PokéBacon rows in prior art; your newest handoff.

## Goals

- **M1 First boot:** a harness-built ROM boots; a vanilla route round-trips and walks; the Forge's Town Map and encounter tables show at the right time of day; the budget report is clean.
- CI builds the fixture ROM and walks it in a headless emulator on every push.

## Workflow

Build in the smallest steps that boot. Prove each format with a vanilla round trip before writing generated data into it. The engine stays pinned at 1.17.2 (`79dd436`, EN-01). Engine C writes custom C; you apply it, you don't write it.

## Steps

1. **F1:** a CI workflow that runs every Node test; LICENSE and NOTICE once the owner has chosen the licence; the README fixes from MASTER_PLAN §7, shown to the owner and applied only as he approves.
2. **X1:** a script that checks out the pinned engine, applies a Forge package, builds and reports; a budget checker for MAPSECs, map groups and numbers, map data size and tileset limits; CI builds a committed fixture package and boots it in headless mGBA with scripted steps.
3. **X2:** round-trip a vanilla route through our exporter: block data with collision and elevation, headers, `map.json`, border. Walk it.
4. **X3:** the apply script installs `wild_encounters.json` with per-table rates and the manifest; time-of-day encounters switched on and seen in game.
5. **Later, X5 and X6:** the whole-region package written as data through X8 (PL-08, PL-18), then the public package (PL-19).

## Endpoint

The phase's "done when" holds, tests and the emulator walk pass, the branch is merged, and the handoff is written. At M1, say so in the handoff's "For Hub".

## Not yours

Solver and map generation (Overworld), custom C (Engine C), Forge UI (Forge and Release).
