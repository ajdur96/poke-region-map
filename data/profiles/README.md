# Pokémon profiles (version 0)

Built offline by `tools/profiles/build_profiles_v0.py` for the wild encounter generator. Roster: Gen 1–3 base forms (#1–386). Decisions are recorded in the project's wild encounters log and habitat crosswalk.

| File | What it is |
|---|---|
| `profiles_v0.json` | One record per species: game data, habitat weights, encounter methods, pioneer–mature score, day/night activity, trophic role. Every field records its source and a confidence. |
| `profiles_v0_report.txt` | Counts and checks from the last build. |
| `tags_v0.json` | Trophic and day/night tags read from Pokédex text (Claude, 2026-12-01), each with a one-line reason. **Review the apex list and the low-confidence tags.** |

## Habitat rules used
- Scarlet/Violet spawn weights are normalized within each area's biome table, then averaged per region (Paldea, Kitakami, Terarium weighted equally).
- Prairie is down-weighted: only the Prairie share above the average across all SV species counts.
- SV Cave counts only with a second source (FRLG Cave habitat, or a Pokédex mention of caves/caverns/underground/tunnels/mines).
- SV and FRLG are blended for species with both: SV gets a weight equal to its precision for the habitat it points to (Sea .85, Water's-edge .64, Urban .56, Forest .50, Rough-terrain .44, Grassland .39, Mountain .32, Cave .20).
- Volcano and Underground are ignored; Chargestone counts as Cave.

## Licence and credit
Habitat weights are derived from **Bulbapedia** (CC BY-NC-SA 2.5): Scarlet/Violet spawn tables, parsed with the owner's scraper and parser. This folder is shared under **CC BY-NC-SA 2.5**. FRLG habitats, encounter data and Pokédex text from **PokeAPI** (BSD-3). Game data from **pokeemerald-expansion 1.17.2**. Pokémon © Nintendo / Creatures Inc. / GAME FREAK inc.

## origins_v1.json (real-organism crosswalk)
Built by `tools/profiles/build_origins.py` from the hand-written TSVs in `origins_src/`.
Each species lists 0+ real organisms (common name, GBIF-searchable taxon, rank, kingdom, confidence).
Read from Bulbapedia "Origin" sections (CC BY-NC-SA 2.5); summaries only, no source text stored.
Extinct taxa and myths go in `archetype`. Legendaries/mythicals excluded.

## gbif_niche_v1.json (climate niche from GBIF; built on the owner's machine)
`python3 tools/profiles/gbif_niche.py` (needs internet and Pillow). Matches each origin taxon
(confidence ≥ 0.1)
to GBIF, samples up to 1,500 occurrences spread across the result set (no zoo/garden or fossil records,
≤ 10 km uncertainty), thins to one per 0.1° cell, and reads each cell's Köppen class from `data/climate`.
Also samples WorldClim 2.1 bioclimatic variables (bio1, 4, 5, 6, 12, 15) from a local `worldclim/` folder (git-ignored; not redistributable). Stores only summaries (10/25/50/75/90th percentiles per variable, Köppen shares, |latitude| percentiles, licence counts). Raw responses stay in `gbif_cache/` (git-ignored).

## dungeon_areas_v1.tsv (canon dungeon evidence)
Built by `tools/profiles/build_dungeon_areas.py --pokeapi-csv DIR` from PokeAPI's CSV dump (BSD-3).
One row per PokeAPI location area with wild encounters, sorted into a dungeon archetype (cave, sea-cave,
ice-cave, volcanic, mine, ruins, sacred, haunted, ship, industrial, sewer, base, deep-forest, swamp) or
outdoor / exclude / review. The location → archetype table is hand-written in the script (Claude,
2026-12-09) — **owner to review**, especially rows marked medium/low confidence and the two `review` rows.
Swarm, Poké Radar, GBA-slot and HGSS radio encounters are dropped. `symbol_games_only` marks areas whose
encounters come only from Let's Go or Sword/Shield. Legendaries still appear in the species lists; the
generator's existing exclusion removes them. Summary per archetype in `dungeon_areas_v1_report.txt`.

## dungeon_affinity_v1.json (how well each family fits each dungeon type; all generations)
Built by `tools/profiles/build_dungeon_affinity.py --pokeapi-csv DIR [--max-dex 1025]`.
Per evolution family (keyed by basic stage; legendary/mythical families left out), per dungeon type:
a weighted blend of **canon** places of that type (`dungeon_areas_v1.tsv`, split by land / water / Rock Smash),
the game **habitat** label (Cave, Cave Water, Mine, Ruins, Swamp, Forest from `profiles_v0_to1025.json`),
**Pokédex** entries naming the place (English, all games in PokeAPI), and **object** mappings
(`dungeon_src/object_map.tsv`, hand-written — owner to review). Real cave-animal tags are parked and join
the blend when built. Weights are starting values (`WEIGHTS` in the script).
Also per family: **cave dependence** (none / trogloxene / troglophile / troglobite, from the share of canon
places that are underground; two places needed for the upper two classes) and **depth** (where in multi-floor
canon places the family appears: entrance / transition / deep shares). Summary in `dungeon_affinity_v1_report.txt`. PokeAPI has no Scarlet/Violet or Legends: Arceus encounters, so Gen 9 families have almost no canon evidence.

## Runtime copy: encounters/dungeonData.js
`python3 tools/profiles/build_dungeon_runtime.py` turns `dungeon_affinity_v1.json` into the compact
`window.DungeonAffinity` the Forge and `encounters/encounterGen.js` read (per basic stage: cave-dependence class,
mean canon depth, blend per dungeon type ≥ 0.02). Rebuild it after rerunning the affinity build.
Cave dependence now needs **two** canon underground places for any class (one was too noisy).

## dungeon_src/cave_organisms.tsv (real cave use, Gen 6–9 so far)
Claude's tags (2026-12-13) for the real organisms behind Gen 6–9 Pokémon: class (trogloxene / troglophile /
troglobite), how strongly each is tied to caves (`use`), land or sea caves, and a confidence. Only organisms with cave
use are listed; the rest were reviewed as none (named in `dungeon_affinity_v1_report.txt`). **Owner to review.**
The affinity build reads them as the `organism` source for families with a Gen 6–9 member; a well-known cave user
(confidence ≥ 0.6) can raise a family's cave-dependence class.
