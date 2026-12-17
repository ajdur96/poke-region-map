# Validation: Page (seed 1)

Generator encounters-v0; 101 outdoor zones, 101 with tables; file `upload: Page_zones_climate.json`.

## Headline

- **Regional dex:** 269 species (inside 150–500)
- **Families placed:** 120, of which **forms:** 7
- **Diversity:** alpha median 9 families per zone, gamma 120, Whittaker beta 13.979
- **Empty tables:** 0 (method available, no table); zones with no table at all: 0
- **Repeats:** 5 families in more than 25% of zones, 29 in more than 10%
- **Types:** 17/18 as met, 18/18 with evolutions; missing as met: Ice
- **Climate mismatch:** wetter than p90 2%, drier than p10 88%, hotter than p90 3%, colder than p10 21% (477 pairs)

## Tables per method

Values are min / median / max over every zone and time.

| Method | Tables | Species S | Top share | Pielou J |
|---|---|---|---|---|
| grass | 384 | 1 / 5 / 8 | 0.25 / 0.35 / 1 | 0.728 / 0.913 / 1 |
| surf | 84 | 1 / 2 / 3 | 0.64 / 0.94 / 1 | 0.203 / 0.327 / 0.943 |
| rockSmash | 404 | 1 / 3 / 3 | 0.61 / 0.65 / 1 | 0.203 / 0.631 / 0.965 |
| oldRod | 84 | 1 / 1 / 1 | 1 / 1 / 1 | n/a |
| goodRod | 84 | 1 / 2 / 2 | 0.8 / 0.8 / 1 | 0.722 / 0.722 / 0.722 |
| superRod | 84 | 1 / 2 / 3 | 0.44 / 0.99 / 1 | 0.081 / 0.081 / 0.99 |

## Median S by time of day

| Time | grass | surf | rockSmash | oldRod | goodRod | superRod |
|---|---|---|---|---|---|---|
| Morning | 5 | 3 | 3 | 1 | 2 | 2 |
| Day | 5 | 3 | 3 | 1 | 2 | 2 |
| Evening | 5 | 2 | 3 | 1 | 2 | 2 |
| Night | 4 | 2 | 2 | 1 | 2 | 2 |

## Day and night turnover

Jaccard distance between the family sets of two times, per zone and method (0 same, 1 nothing shared).

- **dayNight:** mean 0.256, median 0.2 (281 tables)
- **morningDay:** mean 0.031, median 0 (281 tables)
- **dayEvening:** mean 0.069, median 0 (281 tables)

## Repeat rates (share of zones per family)

Spread: 0.01 / 0.04 / 0.337.

| Family | Zones | Share |
|---|---|---|
| baltoy | 34 | 34% |
| magnemite | 31 | 31% |
| dwebble | 29 | 29% |
| beldum | 29 | 29% |
| nacli | 26 | 26% |
| geodude | 22 | 22% |
| tympole | 21 | 21% |
| skorupi | 20 | 20% |
| hatenna | 20 | 20% |
| bagon | 20 | 20% |
| froakie | 19 | 19% |
| nosepass | 18 | 18% |
| morpeko | 17 | 17% |
| shuckle | 16 | 16% |
| espurr | 16 | 16% |

## Regional forms placed

| Form family | Share of zones |
|---|---|
| growlithe-hisui | 7% |
| corsola-galar | 6% |
| yamask-galar | 4% |
| voltorb-hisui | 2% |
| grimer-alola | 1% |
| ponyta-galar | 1% |
| zigzagoon-galar | 1% |

## Type coverage by danger tier

_Progression proxy: zone danger terciles (EncounterGen.zoneDangers) until the story order exists._

| Tier | Zones | Danger | Families | Types | Missing |
|---|---|---|---|---|---|
| low | 33 | 0.032–0.282 | 77 | 17 | Ice |
| mid | 34 | 0.282–0.588 | 87 | 16 | Ice, Fairy |
| high | 34 | 0.588–1 | 94 | 17 | Ice |

## Life history and niche breadth

- **Pioneer / middle / mature families:** 42 / 60 / 18; zone-weighted mean pm 0.449 (pm 0 = pioneer, 1 = mature; bins at 1/3 and 2/3.)

Generalist and specialist, two measures side by side (not merged):

| Measure | Narrow / specialist | Middle | Wide / generalist | No data | Zone-weighted mean |
|---|---|---|---|---|---|
| Habitat labels ≥ 0.1 | 42 | 43 | 35 | 0 | 2.059 labels |
| Heat IQR (°C) | 16 | 24 | 31 | 49 | 7.195 |
| Rain IQR (log10 mm) | 22 | 20 | 29 | 49 | 0.299 |

_Habitat labels weighted ≥ 0.1: 1 specialist, 2 middle, 3+ generalist. Climate: GBIF organism IQRs; narrow/middle/wide by terciles over every family in the roster; none = no organism. Heat terciles 4.3,7.8, rain terciles 0.206,0.281._
