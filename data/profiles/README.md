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
