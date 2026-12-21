# Overworld handoff, 2026-12-21 (O5)

## 1. Phase, branch, PR, account
O5 Feature Atlas: grassland. Branch `claude/project-thread-vdcs0f`, PR 12 [O5], Account A.
- `tools/overworld/measureRouteCover.py` → `overworld/routeCover.json`: land cover shares per vanilla route (route pick).
- `tools/overworld/mineFeatureCandidates.py` → `overworld/featureCandidates.json` + numbered review sheet (stage 1).
- `tools/overworld/buildFeatureAtlas.py` → `overworld/featureAtlas.json` (stage 2): 31 features, 22 hard stamps (all validated), 9 soft templates, 2,200 micro-patterns. Picks pinned by id and first source, so a re-mine that renumbers fails loudly.
- Pure Python over engine files (about 1 s each): runs in the cloud, no ROM compile.
- Tests: `testFeatureAtlas.py` + `testMetatileKb.py` with `ENGINE_DIR`: 23 pass. The gallery was not run: no generator code changed.

## 2. Decisions logged
`docs/decisions/overworld.md` › O5 Feature Atlas: grassland: routes 101, 102, 116, 117, 121, 123; house footprints wait for O8a; picks "Adjusted 30" plus H31 (owner, 2026-12-21).

## 3. For Hub
- The atlas has 31 features, one over the plan's "15 to 30" (owner added H31, the two-row stair flight, after picking 30).
- H6, H7 and H31 need the Lilycove secondary; everything else is General only.
- Freshness tests (`testMetatileKb.py`, `testFeatureAtlas.py`) still aren't in CI; adding them to the export workflow's unit-test step would catch drift.

## 4. Questions for the owner
- Merge PR 12 (O5 has an owner check-in, so it merges on his word).

## 5. Next step
O6 solver to PL-07, starting from `featureAtlas.json` (stamps lock first; `borderDomains` seed the border cells). Owner check-in before it starts.

## 6. Sessions spent
O5: 1.
