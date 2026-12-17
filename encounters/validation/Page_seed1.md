# Validation: Page (seed 1)

Generator encounters-v0; 101 outdoor zones, 101 with tables; file `upload: Page_zones_climate.json`.

## Headline

- **Regional dex:** 280 species (inside 150–500)
- **Families placed:** 122, of which **forms:** 5
- **Diversity:** alpha median 9 families per zone, gamma 122, Whittaker beta 13.907
- **Empty tables:** 0 (method available, no table); zones with no table at all: 0
- **Repeats:** 4 families in more than 25% of zones, 31 in more than 10%
- **Types:** 18/18 as met, 18/18 with evolutions
- **Climate mismatch:** wetter than p90 1%, drier than p10 89%, hotter than p90 3%, colder than p10 21% (558 pairs)

## Tables per method

Values are min / median / max over every zone and time.

| Method | Tables | Species S | Top share | Pielou J |
|---|---|---|---|---|
| grass | 384 | 1 / 5 / 8 | 0.25 / 0.35 / 1 | 0.716 / 0.906 / 1 |
| surf | 84 | 1 / 2 / 3 | 0.65 / 0.94 / 1 | 0.203 / 0.327 / 0.893 |
| rockSmash | 404 | 1 / 3 / 3 | 0.64 / 0.65 / 1 | 0.203 / 0.636 / 0.943 |
| oldRod | 84 | 1 / 1 / 1 | 1 / 1 / 1 | n/a |
| goodRod | 84 | 1 / 2 / 2 | 0.8 / 0.8 / 1 | 0.722 / 0.722 / 0.722 |
| superRod | 84 | 1 / 2 / 3 | 0.44 / 0.59 / 1 | 0.081 / 0.67 / 0.977 |

## Median S by time of day

| Time | grass | surf | rockSmash | oldRod | goodRod | superRod |
|---|---|---|---|---|---|---|
| Morning | 6 | 3 | 3 | 1 | 2 | 2 |
| Day | 6 | 3 | 3 | 1 | 2 | 2 |
| Evening | 6 | 2 | 3 | 1 | 2 | 2 |
| Night | 4 | 2 | 2 | 1 | 2 | 2 |

## Day and night turnover

Jaccard distance between the family sets of two times, per zone and method (0 same, 1 nothing shared).

- **dayNight:** mean 0.27, median 0.333 (281 tables)
- **morningDay:** mean 0.026, median 0 (281 tables)
- **dayEvening:** mean 0.049, median 0 (281 tables)

## Repeat rates (share of zones per family)

Spread: 0.01 / 0.04 / 0.376.

| Family | Zones | Share |
|---|---|---|
| baltoy | 38 | 38% |
| dwebble | 37 | 37% |
| magnemite | 31 | 31% |
| beldum | 27 | 27% |
| bagon | 24 | 24% |
| skorupi | 24 | 24% |
| geodude | 23 | 23% |
| nacli | 23 | 23% |
| froakie | 22 | 22% |
| morpeko | 22 | 22% |
| tympole | 21 | 21% |
| nosepass | 19 | 19% |
| timburr | 18 | 18% |
| houndour | 17 | 17% |
| stonjourner | 16 | 16% |

## Regional forms placed

| Form family | Share of zones |
|---|---|
| growlithe-hisui | 10% |
| yamask-galar | 3% |
| voltorb-hisui | 1% |
| ponyta-galar | 1% |
| zigzagoon-galar | 1% |

## Type coverage by danger tier

_Progression proxy: zone danger terciles (EncounterGen.zoneDangers) until the story order exists._

| Tier | Zones | Danger | Families | Types | Missing |
|---|---|---|---|---|---|
| low | 33 | 0.032–0.282 | 71 | 17 | Ice |
| mid | 34 | 0.282–0.588 | 88 | 16 | Ice, Fairy |
| high | 34 | 0.588–1 | 93 | 18 | none |

## Life history and niche breadth

- **Pioneer / middle / mature families:** 41 / 62 / 19; zone-weighted mean pm 0.449 (pm 0 = pioneer, 1 = mature; bins at 1/3 and 2/3.)

Generalist and specialist, two measures side by side (not merged):

| Measure | Narrow / specialist | Middle | Wide / generalist | No data | Zone-weighted mean |
|---|---|---|---|---|---|
| Habitat labels ≥ 0.1 | 41 | 43 | 38 | 0 | 2.107 labels |
| Heat IQR (°C) | 22 | 27 | 35 | 38 | 7.248 |
| Rain IQR (log10 mm) | 26 | 20 | 38 | 38 | 0.3 |

_Habitat labels weighted ≥ 0.1: 1 specialist, 2 middle, 3+ generalist. Climate: GBIF organism IQRs; narrow/middle/wide by terciles over every family in the roster; none = no organism. Heat terciles 4.3,7.8, rain terciles 0.206,0.281._
