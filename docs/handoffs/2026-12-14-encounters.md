# Wild Encounters — Handoff (2026-12-14)

The previous session built the encounter system for the **Pokémon Region Forge** (it calls it a "milestone"). This session works on **calibration, validation and fine tuning**, and later the export to a real ROM. Read this first. Then search `claude/wild-encounters-decisions.md` for the details of any rule.

## 1. The project in one paragraph

The owner (GIS analyst, expert level) is building a tool. You pick a real-world area, and the tool generates a **pokeemerald-expansion 1.17.2** ROM hack region from it. Routes follow real roads, and the real environmental data drives the wild encounters. Repo: **`ajdur96/poke-region-map`** (public; pushing straight to `main` is fine) *(superseded by PL-12: one branch per session)*. The main app is `regionMapForge.html` (the Forge). The **Dex tab** shows the spawn map, the food-chain pyramid (`pyramid/`) and the regional Pokédex/starters (`starters/`, embedded).

## 2. Working rules (owner's standing instructions)

- **Every decision goes in the Project doc `claude/wild-encounters-decisions.md`.** *(Superseded by PL-05: log in `docs/decisions/`.)*
  - Keep a local copy and sync it with `project_write` using `local_path`.
  - If that write is refused, `project_read` it first, then repeat the same write.
  - Related logs: `claude/dungeon-decisions.md` and `claude/safari-zone-decisions.md`.
- **Another session (dungeons) pushes to the same repo.** Always `git pull` before working. If a push is rejected: `git pull --rebase`, then push.
- **Consult before choosing any new data source.** Never ship raw data whose licence restricts it; ship derived summaries only.
- **Check with the owner before anything that needs a lot of usage.** Ask when in doubt; don't guess; leave blanks for unknowns.
- **Style:**
  - Python mostly; camelCase.
  - Lead with the answer; bold key terms; lists over prose.
  - Code changes as diffs or changed functions only.
  - The owner reads on a phone: keep replies short.
- **Who runs what:**
  - The owner runs anything that needs internet sources Claude can't reach: GBIF/CHELSA scripts (`tools/profiles/gbif_niche.py --climate-source chelsa`), Bulbapedia scrapers, WorldCover sampling.
  - Claude runs the builds and tests. Claude's workspace has the expansion source at `/home/claude/src/pe`; the runtime build needs it for evolution data. That workspace won't carry over, so re-clone it (and the repo) in the new session.

## 3. Pipeline

**Offline profiles (Python, `tools/profiles/`)**

1. `build_profiles_v0.py --max-dex 1025 …` → `data/profiles/profiles_v0_to1025.json`. Covers habitat (Scarlet/Violet + FRLG + Pokédex readings + canon neighbours + land-cover blend + Biology readings), methods, pioneer–mature, day/night, trophic tags (`tags_v0.json`, `tags_gen4..9.json`) and diet levels (EltonTraits).
2. `build_form_profiles.py` → `data/profiles/forms_v1.json` (55 regional forms).
3. `gbif_niche.py` (owner) → `data/profiles/gbif_niche_v1.json`. Per Pokémon it holds organisms' Köppen mix, CHELSA land climate (heat bio1, rain bio12 percentiles), and sea temperature for marine organisms (WOA 2023).
4. `build_runtime_profiles.py` → `encounters/profilesData.js`: **1,080 species** (1,025 + 55 forms).
5. Pyramid tags: `cd pyramid && python3 scripts/build_tags.py --force` → 955 species.
6. Demo: `python3 tools/build_demo.py` (a fictional-region mobile demo; no starters).

**Runtime (browser)**

- `encounters/zoneProfiles.js`: one zone per route/town square, built from WorldCover shares, water (sea/lake/fresh), shores, relief and Köppen.
- The Forge adds each zone's CHELSA climate (`zone.climateWC`) and sea temperature (`zone.seaTempC`) from the bundled `data/chelsa/` and `data/sst/` tiles.
- `encounters/encounterGen.js`: families (basic stage represents the family) → fit = habitat × family climate × sea fit (surf/fishing only) → per-zone form/normal exclusion → richness from pressures → greedy selection (niche redundancy, opportunity-adjusted repeat penalty, apex-family ×1.25) → food chain (prey gating, T^level, M_prey) → geometric shares → Emerald's fixed slots, per time of day.
- Then the level plan (badges, zone danger), evolution stages and branches.
- Also in place: dungeons (3 floors, one cast per dungeon; the other session) and the Safari Zone (`safariGen.js`).
- `EncounterGen.fitDetail` powers the "Fit here" breakdown on the spawn map.

## 4. Current state (all built and pushed; last commit 2e976aa)

- **All generations, plus regional forms.**
  - A form line is its own family and competes per zone with its usual family; the better fit wins, and they never share a table.
  - Last-stage forms are branches in the usual family.
  - Form-only evolutions (Obstagoon …) sit in their form's family.
  - A form's `dex` is its PokeAPI id (also the sprite id); `natDex` is the national number.
- **Climate:** CHELSA on both sides; family climate fit (evolutions widen the family's range); clash softening.
- **Sea temperature:** fit for surf and fishing tables, scaled by the sea's share of the zone's water.
- **Marine flag fixed:** 114 marine taxa, 612 Pokémon with a land climate, 113 with a sea range.
- **Lakes always lakes**, including lakes cut by the map edge. Rule: median elevation > 1 m, or shallow (> −150 m) with lowest shore > 20 m. The owner confirmed it on a live region.
- **Diet-based trophic levels** (rules 6 + 3, weight caps by tag confidence). Never preys on its own family.
- **Habitat confidence:** 144 species still low, mostly evolved stages (only basic stages affect placement).
- **Pokédex grid:** sorts by dex, type or squares; regional forms are listed.
- **Tests** (all pass):
  - `node encounters/testClimate.js`, `testEncounters.js`, `testZones.js`, `testSafari.js`, `testRegion.js`, `testDungeons.js`, `testDungeonEncounters.js`.
  - Cascade comparison: run `EncounterGen.generate` on the owner's exported Cascade zones (`Cascade_zones_climate.json`, upload it again) against the previous `profilesData.js` (`git show <commit>:encounters/profilesData.js`). Count the share of zones per family and the climate-mismatch rates.
  - Latest Cascade result, seed 1: **183 families**; 20% of family–zone pairs are wetter than the organism's 90th percentile, 1% drier than its 10th.

## 5. Game plan (owner: "mostly calibration, validation and fine tuning")

1. **Validation harness first** (Stage 8; the log has the full list). Per region it should report:
   - regional dex size (must be **150–500**)
   - S per method, top share, Pielou's J, empty tables
   - repeat rates (share of zones per family)
   - type and battle-role coverage across badges
   - pioneer/mature and generalist/specialist mix
   - day/night turnover
   - climate mismatch rates
   - families and forms placed

   Make it a script run on exported zone files, so calibration is measurable. Test areas: Arlington, Salt Lake, Cascade, Bitterroot (owner exports), then Amazon, Sahara, Scottish Highlands, Hawaii, Antarctica, plus synthetic cases (tiny island, fully urban, desert pond …).
2. **Calibration, one value at a time, same seed.** Placeholders in `SET` (encounterGen.js) and elsewhere:
   - `minFit`/`minScore` 0.05/0.03
   - grass α k 0.2 and clamps 0.20–0.45; grass top cap 0.45; `otherAlpha` 0.5
   - redundancy ρ 0.5, θ 0.7; power-mean p 2; `offTime` 0.25; `branchCutoff` 0.3
   - `climateFloor` 0.05, `clashStrength` 0.25
   - `heatWidth` [1.5, 4] °C, `rainWidth` [0.1, 0.3] log10 mm, `seaWidth` [1, 3] °C
   - predator ramp 10% / 25% / floor 0.5 (the T-derived alternative is in the log)
   - apex-family boost 1.25
   - diet-level caps 0.2/0.35/0.5 with clash factor 0.25
   - danger knobs (the owner tuned some)
   - Safari stages 5 and caps 12/10
   - repeat-penalty expected-appearances scale
   - connectivity radius 1 km (not built)

   Record whether each value is sourced, a proxy, or gameplay-calibrated.
3. **Watch items from the last runs:**
   - Galarian Zigzagoon in 17% of Cascade zones, Hisuian Voltorb 12%, Galarian Ponyta 10%.
   - Toedscool ~26%, Applin ~17%.
   - Forms mostly use Claude's Biology-based habitats (medium confidence). Scarlet/Violet spawn data exists for 15 forms and could refine them.
4. **Export to a real ROM** (vertical slice: Arlington, end to end):
   - wild encounter JSON with per-table `encounter_rate` and time suffixes
   - a manifest (seed, model and data versions, parameters)
   - set `OW_TIME_OF_DAY_ENCOUNTERS` TRUE
   - check MAPSEC sharing and map budgets
5. **Custom C (later):**
   - badge level scaling plus species unlocks (rarest last)
   - the evolution roll (the Forge's stage odds are a preview until then)
6. **Unbuilt layers (only if validation shows a need):**
   - salinity classes (brackish/estuarine, hypersaline — matters for Great Salt Lake)
   - edge/interior affinity; island/connectivity
   - encounter frequency (Q4: vegetation density plus the Sparse ↔ Frequent slider)
   - the disturbance test switch (off by default)
7. **Open starter questions:** count families or species for "least represented"; how to measure "most homogeneous" base stat totals.

## 6. Gotchas

- Families are PokeAPI evolution-chain ids (ints). Form families use the form's PokeAPI id (≥ 10000). The exclusion group is `rivalFamily`.
- `gbif_niche_v1.json` is regenerated by the owner. Don't hand-edit it, except as a labelled stopgap.
- The demo regions are fictional, with fictional elevation; real-data checks need the owner's exports or a live forge.
- Changing `regionMapForge.html` means rebuilding the demo (`build_demo.py` checks every edit and stops if one fails).
- Bulbapedia-derived habitat weights are CC BY-NC-SA 2.5 (the notice ships with the profiles). GBIF: only derived summaries are stored.
