# Validation: Page (seed 1)

Generator encounters-v0; 101 outdoor zones, 101 with tables; file `upload: Page_zones_climate.json`.

## Headline

- **Regional dex:** 270 species (inside 150–500)
- **Families placed:** 119, of which **forms:** 3
- **Diversity:** alpha median 9 families per zone, gamma 119, Whittaker beta 13.596
- **Empty tables:** 0 (method available, no table); zones with no table at all: 0
- **Repeats:** 4 families in more than 25% of zones, 32 in more than 10%
- **Types:** 18/18 as met, 18/18 with evolutions
- **Climate mismatch:** wetter than p90 2%, drier than p10 87%, hotter than p90 3%, colder than p10 20% (564 pairs)

## Tables per method

Values are min / median / max over every zone and time.

| Method | Tables | Species S | Top share | Pielou J |
|---|---|---|---|---|
| grass | 384 | 2 / 5 / 7 | 0.25 / 0.35 / 0.55 | 0.682 / 0.895 / 0.996 |
| surf | 84 | 1 / 2 / 3 | 0.65 / 0.94 / 1 | 0.203 / 0.327 / 0.893 |
| rockSmash | 404 | 1 / 3 / 3 | 0.61 / 0.65 / 1 | 0.203 / 0.631 / 0.965 |
| oldRod | 84 | 1 / 1 / 1 | 1 / 1 / 1 | n/a |
| goodRod | 84 | 1 / 2 / 2 | 0.8 / 0.8 / 1 | 0.722 / 0.722 / 0.722 |
| superRod | 84 | 1 / 2 / 3 | 0.44 / 0.59 / 1 | 0.081 / 0.67 / 0.99 |

## Median S by time of day

| Time | grass | surf | rockSmash | oldRod | goodRod | superRod |
|---|---|---|---|---|---|---|
| Morning | 5 | 3 | 3 | 1 | 2 | 2 |
| Day | 5 | 3 | 3 | 1 | 2 | 2 |
| Evening | 6 | 2 | 3 | 1 | 2 | 2 |
| Night | 4 | 2 | 2 | 1 | 2 | 2 |

## Day and night turnover

Jaccard distance between the family sets of two times, per zone and method (0 same, 1 nothing shared).

- **dayNight:** mean 0.269, median 0.333 (281 tables)
- **morningDay:** mean 0.026, median 0 (281 tables)
- **dayEvening:** mean 0.061, median 0 (281 tables)

## Repeat rates (share of zones per family)

Spread: 0.01 / 0.04 / 0.386.

| Family | Zones | Share |
|---|---|---|
| baltoy | 39 | 39% |
| dwebble | 36 | 36% |
| magnemite | 32 | 32% |
| beldum | 29 | 29% |
| geodude | 24 | 24% |
| skorupi | 23 | 23% |
| bagon | 22 | 22% |
| froakie | 21 | 21% |
| tympole | 21 | 21% |
| espurr | 20 | 20% |
| nacli | 20 | 20% |
| morpeko | 20 | 20% |
| nosepass | 19 | 19% |
| houndour | 19 | 19% |
| rellor | 18 | 18% |

## Regional forms placed

| Form family | Share of zones |
|---|---|
| growlithe-hisui | 9% |
| yamask-galar | 2% |
| ponyta-galar | 1% |

## Type coverage by danger tier

_Progression proxy: zone danger terciles (EncounterGen.zoneDangers) until the story order exists._

| Tier | Zones | Danger | Families | Types | Missing |
|---|---|---|---|---|---|
| low | 33 | 0.032–0.282 | 67 | 17 | Ice |
| mid | 34 | 0.282–0.588 | 86 | 17 | Ice |
| high | 34 | 0.588–1 | 90 | 18 | none |

## Life history and niche breadth

- **Pioneer / middle / mature families:** 39 / 62 / 18; zone-weighted mean pm 0.444 (pm 0 = pioneer, 1 = mature; bins at 1/3 and 2/3.)

Generalist and specialist, two measures side by side (not merged):

| Measure | Narrow / specialist | Middle | Wide / generalist | No data | Zone-weighted mean |
|---|---|---|---|---|---|
| Habitat labels ≥ 0.1 | 41 | 41 | 37 | 0 | 2.104 labels |
| Heat IQR (°C) | 20 | 24 | 37 | 38 | 7.463 |
| Rain IQR (log10 mm) | 25 | 19 | 37 | 38 | 0.303 |

_Habitat labels weighted ≥ 0.1: 1 specialist, 2 middle, 3+ generalist. Climate: GBIF organism IQRs; narrow/middle/wide by terciles over every family in the roster; none = no organism. Heat terciles 4.3,7.8, rain terciles 0.206,0.281._
