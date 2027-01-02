# Validation: Cascade (seed 1)

Generator encounters-v0; 93 outdoor zones, 93 with tables; file `data/profiles/Cascade_zones.json`.

## Headline

- **Regional dex:** 439 species (inside 150–500)
- **Families placed:** 207, of which **forms:** 8
- **Diversity:** alpha median 9 families per zone, gamma 207, Whittaker beta 20.032
- **Empty tables:** 0 (method available, no table); zones with no table at all: 0
- **Repeats:** 0 families in more than 25% of zones, 26 in more than 10%
- **Types:** 18/18 as met, 18/18 with evolutions
- **Climate mismatch:** No zone.climateWC in this file: run tools/zones/add_climate.py first.

## Targets

Climate support median n/a.

| Check | Value | Target | Pass |
|---|---|---|---|
| Regional dex | 439 | 150–500 | yes |
| Grass S median | 7 | 5–9 | yes |
| Grass top share median | 0.3 | ≤ 0.45 | yes |
| Grass Pielou J median | 0.866 | ≥ 0.7 | yes |
| Most widespread family | 0.247 | ≤ 0.25 | yes |
| Types as met | 18 | 18 | yes |
| Wetter than p90 | n/a | ≤ 0.1 | n/a |

## Tables per method

Values are min / median / max over every zone and time.

| Method | Tables | Species S | Top share | Pielou J |
|---|---|---|---|---|
| grass | 372 | 3 / 7 / 9 | 0.25 / 0.3 / 0.5 | 0.727 / 0.866 / 0.995 |
| surf | 136 | 2 / 3 / 4 | 0.61 / 0.65 / 0.95 | 0.203 / 0.631 / 0.965 |
| rockSmash | 36 | 2 / 3 / 3 | 0.64 / 0.65 / 0.69 | 0.631 / 0.631 / 0.943 |
| oldRod | 136 | 1 / 2 / 2 | 0.7 / 0.7 / 1 | 0.881 / 0.881 / 0.881 |
| goodRod | 136 | 1 / 2 / 3 | 0.6 / 0.8 / 1 | 0.722 / 0.722 / 0.865 |
| superRod | 136 | 1 / 3 / 4 | 0.41 / 0.55 / 1 | 0.081 / 0.634 / 0.99 |

## Median S by time of day

| Time | grass | surf | rockSmash | oldRod | goodRod | superRod |
|---|---|---|---|---|---|---|
| Morning | 7 | 3 | 3 | 2 | 2 | 4 |
| Day | 7 | 3 | 2 | 2 | 2 | 4 |
| Evening | 7 | 3 | 3 | 2 | 2 | 4 |
| Night | 6 | 3 | 3 | 2 | 2 | 3 |

## Day and night turnover

Jaccard distance between the family sets of two times, per zone and method (0 same, 1 nothing shared).

- **dayNight:** mean 0.398, median 0.5 (238 tables)
- **morningDay:** mean 0.059, median 0 (238 tables)
- **dayEvening:** mean 0.119, median 0 (238 tables)

## Repeat rates (share of zones per family)

Spread: 0.011 / 0.043 / 0.247.

| Family | Zones | Share |
|---|---|---|
| toedscool | 23 | 25% |
| foongus | 20 | 22% |
| applin | 15 | 16% |
| zigzagoon-galar | 14 | 15% |
| yanma | 14 | 15% |
| komala | 14 | 15% |
| skitty | 14 | 15% |
| pineco | 13 | 14% |
| heracross | 13 | 14% |
| natu | 13 | 14% |
| shroomish | 13 | 14% |
| poltchageist | 13 | 14% |
| slakoth | 13 | 14% |
| blitzle | 12 | 13% |
| stantler | 12 | 13% |

## Regional forms placed

| Form family | Share of zones |
|---|---|
| zigzagoon-galar | 15% |
| voltorb-hisui | 12% |
| ponyta-galar | 9% |
| grimer-alola | 7% |
| rattata-alola | 7% |
| meowth-alola | 5% |
| basculin-white-striped | 4% |
| tauros-paldea-combat-breed | 2% |

## Type coverage by danger tier

_Progression proxy: zone danger terciles (EncounterGen.zoneDangers) until the story order exists._

| Tier | Zones | Danger | Families | Types | Missing |
|---|---|---|---|---|---|
| low | 31 | 0–0.177 | 146 | 18 | none |
| mid | 31 | 0.177–0.403 | 151 | 18 | none |
| high | 31 | 0.465–0.78 | 155 | 18 | none |

## Life history and niche breadth

- **Pioneer / middle / mature families:** 98 / 75 / 34; zone-weighted mean pm 0.378 (pm 0 = pioneer, 1 = mature; bins at 1/3 and 2/3.)

Generalist and specialist, two measures side by side (not merged):

| Measure | Narrow / specialist | Middle | Wide / generalist | No data | Zone-weighted mean |
|---|---|---|---|---|---|
| Habitat labels ≥ 0.1 | 82 | 74 | 51 | 0 | 2.004 labels |
| Heat IQR (°C) | 53 | 67 | 58 | 29 | 5.699 |
| Rain IQR (log10 mm) | 70 | 59 | 49 | 29 | 0.239 |

_Habitat labels weighted ≥ 0.1: 1 specialist, 2 middle, 3+ generalist. Climate: GBIF organism IQRs; narrow/middle/wide by terciles over every family in the roster; none = no organism. Heat terciles 4,7.3, rain terciles 0.202,0.281._
