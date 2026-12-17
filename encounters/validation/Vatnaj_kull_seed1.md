# Validation: Vatnajökull (seed 1)

Generator encounters-v0; 90 outdoor zones, 90 with tables; file `upload: Vatnaj_kull_zones_climate.json`.

## Headline

- **Regional dex:** 336 species (inside 150–500)
- **Families placed:** 149, of which **forms:** 9
- **Diversity:** alpha median 9 families per zone, gamma 149, Whittaker beta 15.291
- **Empty tables:** 0 (method available, no table); zones with no table at all: 0
- **Repeats:** 1 families in more than 25% of zones, 31 in more than 10%
- **Types:** 18/18 as met, 18/18 with evolutions
- **Climate mismatch:** wetter than p90 35%, drier than p10 2%, hotter than p90 4%, colder than p10 83% (464 pairs)
- **Sea temperature mismatch:** warmer than p90 9%, colder than p10 38% (105 pairs)

## Tables per method

Values are min / median / max over every zone and time.

| Method | Tables | Species S | Top share | Pielou J |
|---|---|---|---|---|
| grass | 356 | 1 / 6 / 9 | 0.25 / 0.35 / 1 | 0.682 / 0.867 / 0.995 |
| surf | 212 | 1 / 3 / 4 | 0.61 / 0.65 / 1 | 0.203 / 0.631 / 0.965 |
| rockSmash | 128 | 2 / 3 / 4 | 0.65 / 0.65 / 0.9 | 0.303 / 0.631 / 0.893 |
| oldRod | 212 | 1 / 1 / 2 | 0.7 / 1 / 1 | 0.881 / 0.881 / 0.881 |
| goodRod | 212 | 1 / 2 / 3 | 0.6 / 0.8 / 1 | 0.722 / 0.722 / 0.865 |
| superRod | 212 | 1 / 3 / 4 | 0.41 / 0.8 / 1 | 0.081 / 0.67 / 0.99 |

## Median S by time of day

| Time | grass | surf | rockSmash | oldRod | goodRod | superRod |
|---|---|---|---|---|---|---|
| Morning | 6 | 3 | 3 | 1 | 2 | 3 |
| Day | 6 | 3 | 3 | 1 | 2 | 3 |
| Evening | 6 | 3 | 3 | 1 | 2 | 3 |
| Night | 4 | 2 | 3 | 1 | 2 | 2 |

## Day and night turnover

Jaccard distance between the family sets of two times, per zone and method (0 same, 1 nothing shared).

- **dayNight:** mean 0.309, median 0.333 (333 tables)
- **morningDay:** mean 0.009, median 0 (333 tables)
- **dayEvening:** mean 0.034, median 0 (333 tables)

## Repeat rates (share of zones per family)

Spread: 0.011 / 0.044 / 0.267.

| Family | Zones | Share |
|---|---|---|
| zangoose | 24 | 27% |
| tympole | 21 | 23% |
| hatenna | 19 | 21% |
| seel | 19 | 21% |
| magnemite | 18 | 20% |
| piplup | 18 | 20% |
| cyndaquil | 16 | 18% |
| tauros-paldea-combat-breed | 16 | 18% |
| electrike | 15 | 17% |
| oshawott | 15 | 17% |
| castform | 14 | 16% |
| comfey | 14 | 16% |
| nacli | 14 | 16% |
| beldum | 14 | 16% |
| dwebble | 13 | 14% |

## Regional forms placed

| Form family | Share of zones |
|---|---|
| tauros-paldea-combat-breed | 18% |
| voltorb-hisui | 10% |
| basculin-white-striped | 9% |
| sandshrew-alola | 6% |
| darumaka-galar | 3% |
| corsola-galar | 3% |
| vulpix-alola | 2% |
| geodude-alola | 2% |
| growlithe-hisui | 1% |

## Type coverage by danger tier

_Progression proxy: zone danger terciles (EncounterGen.zoneDangers) until the story order exists._

| Tier | Zones | Danger | Families | Types | Missing |
|---|---|---|---|---|---|
| low | 30 | 0–0.302 | 117 | 18 | none |
| mid | 30 | 0.329–0.49 | 102 | 18 | none |
| high | 30 | 0.497–0.818 | 89 | 18 | none |

## Life history and niche breadth

- **Pioneer / middle / mature families:** 53 / 71 / 25; zone-weighted mean pm 0.409 (pm 0 = pioneer, 1 = mature; bins at 1/3 and 2/3.)

Generalist and specialist, two measures side by side (not merged):

| Measure | Narrow / specialist | Middle | Wide / generalist | No data | Zone-weighted mean |
|---|---|---|---|---|---|
| Habitat labels ≥ 0.1 | 49 | 57 | 43 | 0 | 2.12 labels |
| Heat IQR (°C) | 23 | 25 | 33 | 68 | 7.436 |
| Rain IQR (log10 mm) | 26 | 27 | 28 | 68 | 0.267 |

_Habitat labels weighted ≥ 0.1: 1 specialist, 2 middle, 3+ generalist. Climate: GBIF organism IQRs; narrow/middle/wide by terciles over every family in the roster; none = no organism. Heat terciles 4.3,7.8, rain terciles 0.206,0.281._
