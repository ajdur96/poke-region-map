# Habitat → Land Cover Crosswalk

_Status: **Approved by the owner, 2026-12-15 (Hub kickoff).** The weights are placeholders, calibrated in E2 (EN-14). Earlier status below._
_Status: **Draft by Claude, 2026-11-24.** Items marked **Decided** were approved by the owner on 2026-11-24. Everything else is a proposal._

**Where the placeholder weights come from:** they are Claude's judgment calls, not measurements. Claude compared the ESA WorldCover class definitions with Bulbapedia's descriptions of each biome. 1.0 means the class is the biome; 0.5–0.6 means a close cousin (e.g., cropland is grassy but managed; mangroves are trees but wet); 0.3–0.4 means a weak link. No dataset or calibration is behind them yet. They are calibrated in testing, one at a time.

## Purpose

Pokémon habitat labels come from Scarlet/Violet (SV) biomes first and FRLG habitats second. The zone profiles come from real data such as ESA WorldCover, OSM, the elevation model, Köppen, GLWD and the cave profiles. This table translates between the two, so we can score how well a zone matches each habitat label.

## How it would be used (proposed)

1. For each zone, compute a **match score (0–1)** for every biome from the zone's land cover percentages and other layers. Use the rules below.
2. For each species, **habitat fit = Σ over labels (species' habitat weight × zone match)**, normalized. Species habitat weights come from profiles v0: SV shares normalized per area and biome, Prairie down-weighted, SV Cave only with a second source, and SV blended with FRLG by trust (decided 2026-12-01; see the wild encounters log, Stage 1). This becomes the habitat dimension f_habitat in Q2 suitability.
3. If a species has no SV data, its FRLG habitat is used the same way.
4. Biomes come in five kinds:
   - **Cover:** driven by land cover percentages.
   - **Qualifier:** a modifier on top of cover, such as terrain, position or human setting.
   - **Water:** sets the encounter method and salinity.
   - **Point feature:** driven by OSM features.
   - **Subterranean:** used only in cave profiles.

**ESA WorldCover codes:**
- 10 Tree cover
- 20 Shrubland
- 30 Grassland
- 40 Cropland
- 50 Built-up
- 60 Bare/sparse vegetation
- 70 Snow and ice
- 80 Permanent water
- 90 Herbaceous wetland
- 95 Mangroves
- 100 Moss and lichen

---

## Scarlet/Violet biomes (23)

| SV biome | Kind | WorldCover (weight) | Other layers / rules | Method | Notes / confidence |
|---|---|---|---|---|---|
| Forest | Cover | 10 (1.0), 95 (0.5) | — | Grass | High |
| Bamboo Forest | Cover | 10 (1.0) | Bonus in humid subtropical/tropical Köppen (Cfa, Cwa, Am, Af); OSM `bamboo` where present | Grass | **Decided: generalize** to dense humid forest. There is no bamboo class in global land cover |
| Prairie | Cover | 30 (1.0), 40 (0.6), 20 (0.3) | — | Grass | **Decided: cropland counts as prairie at 0.6** |
| Flower | Cover | 30 (0.8), 40 (0.4) | OSM `landuse=meadow`, `leisure=garden`, `landuse=flowerbed` boost; parks in towns | Grass | Medium. There are no flower layers, so this uses meadows and gardens |
| Olive | Cover | 40 (0.6), 20 (0.5) | OSM `landuse=orchard`/`vineyard` (strong); Mediterranean Köppen (Csa, Csb) bonus | Grass | **Decided: generalize** to orchards. This is a Paldea (Spain)-specific biome |
| Desert | Cover | 60 (1.0), 20 (0.5) | Arid Köppen (BWh, BWk, BSh, BSk) required for full score | Grass | High |
| Wasteland | Cover | 60 (1.0) | Non-arid bare ground (quarries, scree, disturbed land) | Grass / Rock Smash | Low. Only one small Terarium area uses it |
| Rocky Area | Cover + qualifier | 60 (1.0), 20 (0.4) | Slope above a threshold; exposed rock (GLiM); OSM `natural=bare_rock`/`scree`/`cliff` | Grass / Rock Smash | High |
| Mountain | Qualifier | any non-snow cover | Elevation and slope relative to the region (e.g., top 25% of elevation, or relief within a radius) | Grass / Rock Smash | Medium. This is positional, not a cover type |
| Mine | Point feature + qualifier | 60 (0.5) | OSM `landuse=quarry`, `man_made=mineshaft`/`adit`; high slope | Grass / Rock Smash | Medium. Fits the "active infrastructure allowed" decision |
| Snowfield | Cover | 70 (1.0), 100 (0.6) | Polar/alpine Köppen (ET, EF, Dfc/Dfd at elevation); lapse-corrected cold temperature | Grass | High |
| Swamp | Cover | 90 (1.0), 95 (1.0), 40 (0.3 if paddy) | GLWD wetland classes; OSM `wetland=*`, `crop=rice` | Grass + Surf/Fish | High. In SV this includes rice paddies |
| Riverside | Water + qualifier | 80 (river) | OSM `waterway=river/stream`; share of the square's land within ~100 m of a river (decided: fine-resolution share) | Grass near rivers; Surf/Fish on river | High |
| Lake | Water | 80 (lake) | GLWD lake/reservoir classes; salinity class | Surf / Fish | High |
| Ocean | Water | 80 (sea) | Marine salinity; GEBCO depth; SST | Surf / Fish | High |
| Beach | Qualifier | 60 (0.6), 30 (0.3) | OSM `natural=beach`/`sand`; share of the square's land within ~50 m of the coastline (decided: fine-resolution share) | Grass on shore; Surf/Fish offshore | High |
| Town | Qualifier | 50 (1.0) | Built-up edge and green space (per the town-grass decision) | Grass (green space only) | Medium. In SV it means "just outside towns", which fits urban adapters |
| Ruins | Point feature | — | OSM `historic=ruins`/`archaeological_site`/`castle` | Grass | Medium. It overlaps the existing historic-site object archetypes |
| Cave | Subterranean | — | Cave profile (any type) | Grass (cave floor), Rock Smash | High |
| Cave Water | Subterranean + water | — | Cave profile with an underground water table | Surf / Fish in caves | High. Kitakami only |
| Underground | Subterranean | — | Deep zone of solution caves (crystal or geode setting) | — | **Decided: ignore** (Paradox Pokémon are excluded). Species use their other biomes or the inference chain |
| Chargestone | Subterranean + point feature | — | Cave near power infrastructure, or crystal/quartz geology | Cave | **Decided: merged into Cave** |
| Volcano | — | — | **Proposed: ignore.** Bulbapedia notes the name doesn't match how it is used (electrified webs and savanna ponds) | — | **Decided: ignore.** Use the species' other biomes instead |

## FRLG habitats (9)

| FRLG habitat | Kind | WorldCover (weight) | Other layers / rules | Method | Notes |
|---|---|---|---|---|---|
| Grassland | Cover | 30 (1.0), 40 (0.6), 20 (0.4) | — | Grass | Same as Prairie |
| Forest | Cover | 10 (1.0), 95 (0.5) | — | Grass | Same as SV Forest |
| Water's edge | Water + qualifier | 90 (1.0), 80 (shore) | Land within a buffer of fresh or brackish water; GLWD wetlands | Grass near water; Surf/Fish | Covers SV Riverside, Lake shore and Swamp |
| Sea | Water | 80 (sea) | Marine salinity; GEBCO; SST | Surf / Fish | Same as Ocean |
| Cave | Subterranean | — | Cave profile | Cave | Same as SV Cave |
| Mountain | Qualifier | any | Elevation and slope relative to the region | Grass / Rock Smash | Same as SV Mountain |
| Rough terrain | Cover + qualifier | 60 (1.0), 20 (0.6) | Slope; exposed rock; arid or semi-arid Köppen bonus | Grass / Rock Smash | Spans SV Rocky Area, Desert and Wasteland |
| Urban | Qualifier + point feature | 50 (1.0) | OSM infrastructure archetypes (power plants, sewers, landfills, etc.) | Grass (green space); special maps | Same as Town plus the infrastructure archetypes |
| Rare | — | — | **Not a habitat** (already decided) | — | Fall back to the inference chain |

---

## Zone-side scores as built (step 3, 2026-12-01) — Claude's placeholders, to calibrate

`encounters/zoneProfiles.js` turns the table above into numbers. s_X = share of the square in WorldCover class X; relief = 0.5 × hill + mountain + peak share of the square's land.

| Label | Score |
|---|---|
| Forest | s_tree + 0.5 s_mangrove |
| Bamboo | s_tree × (1 in Af/Am/Cfa/Cwa, else 0.4) |
| Prairie | s_grass + 0.6 s_crop + 0.3 s_shrub |
| Flower | 0.8 s_grass + 0.4 s_crop |
| Olive | (0.6 s_crop + 0.5 s_shrub) × (1 in Csa/Csb, else 0.5) |
| Desert | (s_bare + 0.5 s_shrub) × (1 in arid B climates, else 0.3) |
| Wasteland | s_bare × (0.3 in arid climates, else 1) |
| Rocky | (s_bare + 0.4 s_shrub) × (0.6 + 0.4 relief) |
| Snowfield | (s_snow + 0.6 s_moss) × (1 in polar/subarctic, else 0.6) |
| Swamp | s_wetland + s_mangrove |
| Lake | lake water + 0.5 × other fresh water |
| Ocean | sea water |
| Mountain (qualifier) | relief |
| Town (qualifier) | s_builtUp |
| Riverside (qualifier) | riverside land (≤100 m from non-lake fresh water) + fresh water |
| Beach (qualifier) | land ≤50 m from the sea |
| FRLG Grassland | s_grass + 0.6 s_crop + 0.4 s_shrub |
| FRLG Water's-edge | s_wetland + land ≤100 m from any fresh water |
| FRLG Rough-terrain | (s_bare + 0.6 s_shrub) × (1 arid, else 0.7 + 0.3 relief) |
| FRLG Forest / Sea / Mountain / Urban | as Forest / Ocean / Mountain / Town |
| Cave, Cave Water, Mine, Ruins | 0 until dungeons and OSM point features are added |

## Open questions for the owner

1. ~~Cropland~~ — decided: counts as prairie at weight **0.6** (starting value, tuned in testing).
2. ~~Qualifier biomes~~ — **decided: soft multiply.** fit = cover fit × (1 − q + q × qualifier match), where q is the species' weight for that qualifier biome. Location changes the score but never creates habitat on its own. Fallback for species with only qualifier biomes (e.g., Town only): use the qualifier match alone. **Fallback decided (2026-11-29).**
3. ~~Volcano~~ ignored; ~~Chargestone~~ merged into Cave (decided). ~~Underground~~ — decided: ignore.
4. ~~Olive / Bamboo~~ — decided: generalize.
5. ~~Buffer distances~~ — **decided: measure at fine resolution inside each square.** Each square gets the share of its land within a set distance of rivers (Riverside / Water's edge) or the coastline (Beach). Proposed starting distances: ~100 m for rivers, ~50 m for beaches (to calibrate). Chosen because a whole-square buffer depends on scale and overcounts in large regions.
6. ~~Source of SV spawn weights~~ — **decided: Bulbapedia** (per-location tables with probability weights). License CC BY-NC-SA 2.5: attribute Bulbapedia, keep the tool non-commercial, and put a CC BY-NC-SA notice on the derived habitat profile file (share-alike treated as applying, to be safe).

## Sources

- Bulbapedia, "Biome": https://bulbapedia.bulbagarden.net/wiki/Biome
- Bulbapedia copyrights (CC BY-NC-SA 2.5): https://bulbapedia.bulbagarden.net/wiki/Bulbapedia:Copyrights
- PokeAPI pokemon-habitat (FRLG): https://pokeapi.co/api/v2/pokemon-habitat/
- ESA WorldCover 2021 class list: https://esa-worldcover.org
