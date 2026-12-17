# Validation: Vatnajökull (seed 1)

Generator encounters-v0; 90 outdoor zones, 90 with tables; file `upload: Vatnaj_kull_zones_climate.json`.

## Headline

- **Regional dex:** 327 species (inside 150–500)
- **Families placed:** 149, of which **forms:** 10
- **Diversity:** alpha median 9 families per zone, gamma 149, Whittaker beta 15.291
- **Empty tables:** 0 (method available, no table); zones with no table at all: 0
- **Repeats:** 2 families in more than 25% of zones, 35 in more than 10%
- **Types:** 18/18 as met, 18/18 with evolutions
- **Climate mismatch:** wetter than p90 38%, drier than p10 2%, hotter than p90 4%, colder than p10 83% (573 pairs)
- **Sea temperature mismatch:** warmer than p90 14%, colder than p10 32% (102 pairs)

## Tables per method

Values are min / median / max over every zone and time.

| Method | Tables | Species S | Top share | Pielou J |
|---|---|---|---|---|
| grass | 356 | 1 / 6 / 9 | 0.25 / 0.35 / 1 | 0.725 / 0.867 / 0.994 |
| surf | 211 | 1 / 3 / 4 | 0.61 / 0.65 / 1 | 0.203 / 0.631 / 0.965 |
| rockSmash | 128 | 2 / 3 / 4 | 0.65 / 0.65 / 0.9 | 0.303 / 0.631 / 0.893 |
| oldRod | 212 | 1 / 1 / 2 | 0.7 / 1 / 1 | 0.881 / 0.881 / 0.881 |
| goodRod | 212 | 1 / 2 / 3 | 0.6 / 0.8 / 1 | 0.722 / 0.722 / 0.865 |
| superRod | 212 | 1 / 3 / 4 | 0.55 / 0.59 / 1 | 0.081 / 0.67 / 0.99 |

## Median S by time of day

| Time | grass | surf | rockSmash | oldRod | goodRod | superRod |
|---|---|---|---|---|---|---|
| Morning | 6 | 3 | 3 | 1 | 2 | 3 |
| Day | 6 | 3 | 3 | 1 | 2 | 3 |
| Evening | 6 | 3 | 3 | 1 | 2 | 3 |
| Night | 4 | 2 | 3 | 1 | 2 | 2 |

## Day and night turnover

Jaccard distance between the family sets of two times, per zone and method (0 same, 1 nothing shared).

- **dayNight:** mean 0.326, median 0.333 (333 tables)
- **morningDay:** mean 0.015, median 0 (333 tables)
- **dayEvening:** mean 0.039, median 0 (333 tables)

## Repeat rates (share of zones per family)

Spread: 0.011 / 0.056 / 0.278.

| Family | Zones | Share |
|---|---|---|
| zangoose | 25 | 28% |
| seel | 24 | 27% |
| tympole | 22 | 24% |
| piplup | 21 | 23% |
| electrike | 20 | 22% |
| magnemite | 20 | 22% |
| cyndaquil | 17 | 19% |
| oshawott | 17 | 19% |
| beldum | 16 | 18% |
| morpeko | 15 | 17% |
| shuckle | 14 | 16% |
| tauros-paldea-combat-breed | 14 | 16% |
| tangela | 13 | 14% |
| golett | 12 | 13% |
| solosis | 12 | 13% |

## Regional forms placed

| Form family | Share of zones |
|---|---|
| tauros-paldea-combat-breed | 16% |
| basculin-white-striped | 11% |
| sandshrew-alola | 7% |
| voltorb-hisui | 7% |
| geodude-alola | 4% |
| darumaka-galar | 4% |
| growlithe-hisui | 2% |
| sneasel-hisui | 2% |
| vulpix-alola | 2% |
| corsola-galar | 1% |

## Type coverage by danger tier

_Progression proxy: zone danger terciles (EncounterGen.zoneDangers) until the story order exists._

| Tier | Zones | Danger | Families | Types | Missing |
|---|---|---|---|---|---|
| low | 30 | 0–0.302 | 113 | 18 | none |
| mid | 30 | 0.329–0.49 | 108 | 18 | none |
| high | 30 | 0.497–0.818 | 87 | 18 | none |

## Life history and niche breadth

- **Pioneer / middle / mature families:** 54 / 68 / 27; zone-weighted mean pm 0.418 (pm 0 = pioneer, 1 = mature; bins at 1/3 and 2/3.)

Generalist and specialist, two measures side by side (not merged):

| Measure | Narrow / specialist | Middle | Wide / generalist | No data | Zone-weighted mean |
|---|---|---|---|---|---|
| Habitat labels ≥ 0.1 | 46 | 58 | 45 | 0 | 2.181 labels |
| Heat IQR (°C) | 28 | 30 | 34 | 57 | 7.22 |
| Rain IQR (log10 mm) | 32 | 31 | 29 | 57 | 0.266 |

_Habitat labels weighted ≥ 0.1: 1 specialist, 2 middle, 3+ generalist. Climate: GBIF organism IQRs; narrow/middle/wide by terciles over every family in the roster; none = no organism. Heat terciles 4.3,7.8, rain terciles 0.206,0.281._
