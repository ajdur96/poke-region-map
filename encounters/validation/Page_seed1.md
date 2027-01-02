# Validation: Page (seed 1)

Generator encounters-v0; 101 outdoor zones, 101 with tables; file `upload: `.

## Headline

- **Regional dex:** 252 species (inside 150–500)
- **Families placed:** 116, of which **forms:** 3
- **Diversity:** alpha median 8 families per zone, gamma 116, Whittaker beta 14.982
- **Empty tables:** 0 (method available, no table); zones with no table at all: 0
- **Repeats:** 3 families in more than 25% of zones, 25 in more than 10%
- **Types:** 17/18 as met, 18/18 with evolutions; missing as met: Ice
- **Climate mismatch:** wetter than p90 2%, drier than p10 74%, hotter than p90 10%, colder than p10 20% (711 pairs)

## Targets

Climate support median 0.022 (extreme climate: lower grass floor).

| Check | Value | Target | Pass |
|---|---|---|---|
| Regional dex | 252 | 150–500 | yes |
| Grass S median | 5 | 4–9 (extreme climate) | yes |
| Grass top share median | 0.35 | ≤ 0.45 | yes |
| Grass Pielou J median | 0.929 | ≥ 0.7 | yes |
| Most widespread family | 0.376 | ≤ 0.25 | **no** |
| Types as met | 17 | 18 | **no** |
| Wetter than p90 | 0.017 | ≤ 0.1 | yes |

## Tables per method

Values are min / median / max over every zone and time.

| Method | Tables | Species S | Top share | Pielou J |
|---|---|---|---|---|
| grass | 384 | 1 / 5 / 7 | 0.25 / 0.35 / 1 | 0.683 / 0.929 / 0.996 |
| surf | 84 | 1 / 2 / 3 | 0.61 / 0.815 / 1 | 0.203 / 0.631 / 0.965 |
| rockSmash | 404 | 1 / 2 / 3 | 0.61 / 0.69 / 1 | 0.203 / 0.893 / 0.965 |
| oldRod | 84 | 1 / 1 / 1 | 1 / 1 / 1 | n/a |
| goodRod | 84 | 1 / 2 / 2 | 0.8 / 0.8 / 1 | 0.722 / 0.722 / 0.722 |
| superRod | 84 | 1 / 2 / 3 | 0.55 / 0.59 / 1 | 0.081 / 0.67 / 0.99 |

## Median S by time of day

| Time | grass | surf | rockSmash | oldRod | goodRod | superRod |
|---|---|---|---|---|---|---|
| Morning | 5 | 2 | 2 | 1 | 2 | 2 |
| Day | 5 | 2 | 2 | 1 | 2 | 2 |
| Evening | 5 | 2 | 2 | 1 | 2 | 2 |
| Night | 3 | 2 | 2 | 1 | 2 | 2 |

## Day and night turnover

Jaccard distance between the family sets of two times, per zone and method (0 same, 1 nothing shared).

- **dayNight:** mean 0.243, median 0 (281 tables)
- **morningDay:** mean 0.022, median 0 (281 tables)
- **dayEvening:** mean 0.038, median 0 (281 tables)

## Repeat rates (share of zones per family)

Spread: 0.01 / 0.04 / 0.376.

| Family | Zones | Share |
|---|---|---|
| baltoy | 38 | 38% |
| dwebble | 30 | 30% |
| beldum | 26 | 26% |
| magnemite | 25 | 25% |
| froakie | 24 | 24% |
| geodude | 23 | 23% |
| bagon | 21 | 21% |
| sandshrew | 20 | 20% |
| orthworm | 19 | 19% |
| espurr | 19 | 19% |
| tympole | 18 | 18% |
| chingling | 18 | 18% |
| skorupi | 17 | 17% |
| nacli | 16 | 16% |
| morpeko | 16 | 16% |

## Regional forms placed

| Form family | Share of zones |
|---|---|
| growlithe-hisui | 9% |
| ponyta-galar | 2% |
| voltorb-hisui | 1% |

## Type coverage by danger tier

_Progression proxy: zone danger terciles (EncounterGen.zoneDangers) until the story order exists._

| Tier | Zones | Danger | Families | Types | Missing |
|---|---|---|---|---|---|
| low | 33 | 0.032–0.282 | 63 | 17 | Ice |
| mid | 34 | 0.282–0.588 | 88 | 17 | Ice |
| high | 34 | 0.588–1 | 81 | 16 | Ice, Fairy |

## Life history and niche breadth

- **Pioneer / middle / mature families:** 38 / 60 / 18; zone-weighted mean pm 0.435 (pm 0 = pioneer, 1 = mature; bins at 1/3 and 2/3.)

Generalist and specialist, two measures side by side (not merged):

| Measure | Narrow / specialist | Middle | Wide / generalist | No data | Zone-weighted mean |
|---|---|---|---|---|---|
| Habitat labels ≥ 0.1 | 39 | 45 | 32 | 0 | 2.038 labels |
| Heat IQR (°C) | 23 | 40 | 46 | 7 | 6.48 |
| Rain IQR (log10 mm) | 29 | 26 | 54 | 7 | 0.326 |

_Habitat labels weighted ≥ 0.1: 1 specialist, 2 middle, 3+ generalist. Climate: GBIF organism IQRs; narrow/middle/wide by terciles over every family in the roster; none = no organism. Heat terciles 4,7.3, rain terciles 0.202,0.281._
