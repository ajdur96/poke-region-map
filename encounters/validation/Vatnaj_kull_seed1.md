# Validation: Vatnajökull (seed 1)

Generator encounters-v0; 90 outdoor zones, 90 with tables; file `upload: Vatnaj_kull_zones_climate.json`.

## Headline

- **Regional dex:** 320 species (inside 150–500)
- **Families placed:** 142, of which **forms:** 9
- **Diversity:** alpha median 8 families per zone, gamma 142, Whittaker beta 16.385
- **Empty tables:** 43 (method available, no table); zones with no table at all: 0
- **Repeats:** 0 families in more than 25% of zones, 29 in more than 10%
- **Types:** 18/18 as met, 18/18 with evolutions
- **Climate mismatch:** wetter than p90 33%, drier than p10 2%, hotter than p90 2%, colder than p10 84% (411 pairs)
- **Sea temperature mismatch:** warmer than p90 7%, colder than p10 42% (85 pairs)

## Tables per method

Values are min / median / max over every zone and time.

| Method | Tables | Species S | Top share | Pielou J |
|---|---|---|---|---|
| grass | 356 | 1 / 6 / 9 | 0.25 / 0.35 / 1 | 0.726 / 0.868 / 0.995 |
| surf | 130 | 1 / 3 / 4 | 0.61 / 0.65 / 1 | 0.203 / 0.631 / 0.965 |
| rockSmash | 128 | 2 / 3 / 4 | 0.65 / 0.65 / 0.9 | 0.303 / 0.631 / 0.893 |
| oldRod | 118 | 1 / 1 / 2 | 0.7 / 1 / 1 | 0.881 / 0.881 / 0.881 |
| goodRod | 118 | 1 / 2 / 3 | 0.6 / 0.8 / 1 | 0.722 / 0.722 / 0.865 |
| superRod | 118 | 1 / 3 / 4 | 0.44 / 0.59 / 1 | 0.203 / 0.67 / 0.977 |

## Median S by time of day

| Time | grass | surf | rockSmash | oldRod | goodRod | superRod |
|---|---|---|---|---|---|---|
| Morning | 6 | 3 | 3 | 1 | 2 | 3 |
| Day | 6 | 3 | 3 | 1 | 2 | 3 |
| Evening | 6 | 3 | 3 | 1 | 2 | 3 |
| Night | 4 | 2 | 3 | 1 | 2 | 2 |

## Day and night turnover

Jaccard distance between the family sets of two times, per zone and method (0 same, 1 nothing shared).

- **dayNight:** mean 0.326, median 0.333 (244 tables)
- **morningDay:** mean 0.015, median 0 (244 tables)
- **dayEvening:** mean 0.058, median 0 (244 tables)

## Repeat rates (share of zones per family)

Spread: 0.011 / 0.044 / 0.244.

| Family | Zones | Share |
|---|---|---|
| zangoose | 22 | 24% |
| hatenna | 19 | 21% |
| cyndaquil | 18 | 20% |
| magnemite | 17 | 19% |
| tauros-paldea-combat-breed | 17 | 19% |
| comfey | 15 | 17% |
| beldum | 15 | 17% |
| nacli | 14 | 16% |
| electrike | 14 | 16% |
| castform | 13 | 14% |
| golett | 13 | 14% |
| dwebble | 13 | 14% |
| oshawott | 13 | 14% |
| sunkern | 13 | 14% |
| elekid | 12 | 13% |

## Regional forms placed

| Form family | Share of zones |
|---|---|
| tauros-paldea-combat-breed | 19% |
| voltorb-hisui | 12% |
| sandshrew-alola | 4% |
| basculin-white-striped | 3% |
| darumaka-galar | 3% |
| corsola-galar | 3% |
| vulpix-alola | 2% |
| geodude-alola | 2% |
| growlithe-hisui | 1% |

## Type coverage by danger tier

_Progression proxy: zone danger terciles (EncounterGen.zoneDangers) until the story order exists._

| Tier | Zones | Danger | Families | Types | Missing |
|---|---|---|---|---|---|
| low | 30 | 0–0.302 | 106 | 18 | none |
| mid | 30 | 0.329–0.49 | 99 | 18 | none |
| high | 30 | 0.497–0.818 | 89 | 18 | none |

## Life history and niche breadth

- **Pioneer / middle / mature families:** 53 / 64 / 25; zone-weighted mean pm 0.408 (pm 0 = pioneer, 1 = mature; bins at 1/3 and 2/3.)

Generalist and specialist, two measures side by side (not merged):

| Measure | Narrow / specialist | Middle | Wide / generalist | No data | Zone-weighted mean |
|---|---|---|---|---|---|
| Habitat labels ≥ 0.1 | 50 | 56 | 36 | 0 | 1.971 labels |
| Heat IQR (°C) | 23 | 25 | 29 | 65 | 7.305 |
| Rain IQR (log10 mm) | 23 | 26 | 28 | 65 | 0.271 |

_Habitat labels weighted ≥ 0.1: 1 specialist, 2 middle, 3+ generalist. Climate: GBIF organism IQRs; narrow/middle/wide by terciles over every family in the roster; none = no organism. Heat terciles 4.3,7.8, rain terciles 0.206,0.281._

## Empty tables

- Reykjavik – 1: surf
- Reykjavik – 1: fish
- Reykjavik – 2: surf
- Reykjavik – 2: fish
- Eiðar: fish
- Akureyri: surf
- Akureyri: fish
- Brú: surf
- Brú: fish
- Djúpivogur: surf
- Djúpivogur: fish
- Hvítárvatn: surf
- Hvítárvatn: fish
- Hvítá River Walk West – 1: surf
- Hvítá River Walk West – 1: fish
- Hvítá River Walk South: fish
- Hvítá River Crossing – 1: fish
- Hvítá River Crossing – 3: surf
- Hvítá River Crossing – 3: fish
- Greenland Sea Coast West – 1: surf
- Greenland Sea Coast West – 1: fish
- Greenland Sea Coast – 2: surf
- Greenland Sea Coast – 2: fish
- Greenland Sea Coast – 3: surf
- Greenland Sea Coast – 3: fish
- Jökulsá í Fljótsdal River Walk – 1: surf
- Jökulsá í Fljótsdal River Walk – 1: fish
- Jökulsá í Fljótsdal River Walk – 2: surf
- Jökulsá í Fljótsdal River Walk – 2: fish
- Atlantic Ocean Coast – 1: surf
- … 13 more
