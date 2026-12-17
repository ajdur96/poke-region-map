# Validation: Page (seed 1)

Generator encounters-v0; 101 outdoor zones, 101 with tables; file `upload: Page_zones_climate.json`.

## Headline

- **Regional dex:** 243 species (inside 150–500)
- **Families placed:** 111, of which **forms:** 4
- **Diversity:** alpha median 7 families per zone, gamma 111, Whittaker beta 15.069
- **Empty tables:** 0 (method available, no table); zones with no table at all: 0
- **Repeats:** 3 families in more than 25% of zones, 26 in more than 10%
- **Types:** 17/18 as met, 18/18 with evolutions; missing as met: Ice
- **Climate mismatch:** wetter than p90 2%, drier than p10 88%, hotter than p90 3%, colder than p10 20% (473 pairs)

## Targets

Climate support median 0.011 (extreme climate: lower grass floor).

| Check | Value | Target | Pass |
|---|---|---|---|
| Regional dex | 243 | 150–500 | yes |
| Grass S median | 4 | 4–9 (extreme climate) | yes |
| Grass top share median | 0.39 | ≤ 0.45 | yes |
| Grass Pielou J median | 0.929 | ≥ 0.7 | yes |
| Most widespread family | 0.327 | ≤ 0.25 | **no** |
| Types as met | 17 | 18 | **no** |
| Wetter than p90 | 0.021 | ≤ 0.1 | yes |

## Tables per method

Values are min / median / max over every zone and time.

| Method | Tables | Species S | Top share | Pielou J |
|---|---|---|---|---|
| grass | 384 | 1 / 4 / 7 | 0.25 / 0.39 / 1 | 0.683 / 0.929 / 1 |
| surf | 84 | 1 / 2 / 3 | 0.61 / 0.69 / 1 | 0.203 / 0.893 / 0.965 |
| rockSmash | 404 | 1 / 2 / 3 | 0.61 / 0.69 / 1 | 0.327 / 0.893 / 0.965 |
| oldRod | 84 | 1 / 1 / 1 | 1 / 1 / 1 | n/a |
| goodRod | 84 | 1 / 2 / 2 | 0.8 / 0.8 / 1 | 0.722 / 0.722 / 0.722 |
| superRod | 84 | 1 / 2 / 3 | 0.56 / 0.59 / 1 | 0.081 / 0.977 / 0.99 |

## Median S by time of day

| Time | grass | surf | rockSmash | oldRod | goodRod | superRod |
|---|---|---|---|---|---|---|
| Morning | 5 | 2 | 2 | 1 | 2 | 2 |
| Day | 5 | 2 | 2 | 1 | 2 | 2 |
| Evening | 5 | 2 | 2 | 1 | 2 | 2 |
| Night | 3 | 2 | 2 | 1 | 2 | 2 |

## Day and night turnover

Jaccard distance between the family sets of two times, per zone and method (0 same, 1 nothing shared).

- **dayNight:** mean 0.241, median 0 (281 tables)
- **morningDay:** mean 0.021, median 0 (281 tables)
- **dayEvening:** mean 0.046, median 0 (281 tables)

## Repeat rates (share of zones per family)

Spread: 0.01 / 0.04 / 0.327.

| Family | Zones | Share |
|---|---|---|
| baltoy | 33 | 33% |
| magnemite | 28 | 28% |
| dwebble | 28 | 28% |
| beldum | 25 | 25% |
| froakie | 21 | 21% |
| bagon | 21 | 21% |
| geodude | 20 | 20% |
| tympole | 19 | 19% |
| skorupi | 18 | 18% |
| nacli | 17 | 17% |
| morpeko | 16 | 16% |
| houndour | 15 | 15% |
| nosepass | 15 | 15% |
| espurr | 15 | 15% |
| cacnea | 14 | 14% |

## Regional forms placed

| Form family | Share of zones |
|---|---|
| growlithe-hisui | 8% |
| yamask-galar | 2% |
| voltorb-hisui | 1% |
| ponyta-galar | 1% |

## Type coverage by danger tier

_Progression proxy: zone danger terciles (EncounterGen.zoneDangers) until the story order exists._

| Tier | Zones | Danger | Families | Types | Missing |
|---|---|---|---|---|---|
| low | 33 | 0.032–0.282 | 60 | 17 | Ice |
| mid | 34 | 0.282–0.588 | 88 | 16 | Ice, Fairy |
| high | 34 | 0.588–1 | 81 | 16 | Ice, Fairy |

## Life history and niche breadth

- **Pioneer / middle / mature families:** 35 / 60 / 16; zone-weighted mean pm 0.454 (pm 0 = pioneer, 1 = mature; bins at 1/3 and 2/3.)

Generalist and specialist, two measures side by side (not merged):

| Measure | Narrow / specialist | Middle | Wide / generalist | No data | Zone-weighted mean |
|---|---|---|---|---|---|
| Habitat labels ≥ 0.1 | 37 | 44 | 30 | 0 | 2.079 labels |
| Heat IQR (°C) | 17 | 25 | 35 | 34 | 7.317 |
| Rain IQR (log10 mm) | 21 | 19 | 37 | 34 | 0.303 |

_Habitat labels weighted ≥ 0.1: 1 specialist, 2 middle, 3+ generalist. Climate: GBIF organism IQRs; narrow/middle/wide by terciles over every family in the roster; none = no organism. Heat terciles 4.3,7.8, rain terciles 0.206,0.281._
