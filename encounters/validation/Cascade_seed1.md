# Validation: Cascade (seed 1)

Generator encounters-v0; 122 outdoor zones, 122 with tables; file `data/profiles/Cascade_zones.json`.

## Headline

- **Regional dex:** 418 species (at least 150)
- **Families placed:** 182, of which **forms:** 8
- **Diversity:** alpha median 8 families per zone, gamma 182, Whittaker beta 20.502
- **Empty tables:** 0 (method available, no table); zones with no table at all: 0
- **Repeats:** 1 families in more than 25% of zones, 26 in more than 10%
- **Types:** 18/18 as met, 18/18 with evolutions
- **Climate mismatch:** wetter than p90 28%, drier than p10 0%, hotter than p90 2%, colder than p10 21% (940 pairs)

## Targets

Climate support median 0.428.

| Check | Value | Target | Pass |
|---|---|---|---|
| Regional dex | 418 | ≥ 150 | yes |
| Grass S median | 6 | 5–9 | yes |
| Grass top share median | 0.3 | ≤ 0.45 | yes |
| Grass Pielou J median | 0.883 | ≥ 0.7 | yes |
| Most widespread family | 0.254 | ≤ 0.25 | **no** |
| Types as met | 18 | 18 | yes |
| Wetter than p90 | 0.283 | ≤ 0.1 | **no** |

## Tables per method

Values are min / median / max over every zone and time.

| Method | Tables | Species S | Top share | Pielou J |
|---|---|---|---|---|
| grass | 484 | 3 / 6 / 9 | 0.25 / 0.3 / 0.5 | 0.698 / 0.883 / 0.985 |
| surf | 124 | 1 / 3 / 4 | 0.61 / 0.9 / 1 | 0.203 / 0.327 / 0.965 |
| rockSmash | 112 | 1 / 2 / 3 | 0.64 / 0.69 / 1 | 0.327 / 0.893 / 0.943 |
| oldRod | 124 | 1 / 2 / 2 | 0.7 / 0.7 / 1 | 0.881 / 0.881 / 0.881 |
| goodRod | 124 | 1 / 2 / 3 | 0.6 / 0.8 / 1 | 0.722 / 0.722 / 0.865 |
| superRod | 124 | 1 / 3 / 4 | 0.41 / 0.59 / 1 | 0.081 / 0.67 / 0.99 |

## Median S by time of day

| Time | grass | surf | rockSmash | oldRod | goodRod | superRod |
|---|---|---|---|---|---|---|
| Morning | 6 | 3 | 2 | 2 | 2 | 3 |
| Day | 6 | 3 | 1 | 2 | 2 | 3 |
| Evening | 7 | 3 | 2 | 2 | 2 | 3 |
| Night | 5 | 3 | 2 | 2 | 2 | 2 |

## Day and night turnover

Jaccard distance between the family sets of two times, per zone and method (0 same, 1 nothing shared).

- **dayNight:** mean 0.319, median 0.333 (273 tables)
- **morningDay:** mean 0.063, median 0 (273 tables)
- **dayEvening:** mean 0.118, median 0 (273 tables)

## Repeat rates (share of zones per family)

Spread: 0.008 / 0.033 / 0.254.

| Family | Zones | Share |
|---|---|---|
| foongus | 31 | 25% |
| natu | 23 | 19% |
| bidoof | 23 | 19% |
| skitty | 22 | 18% |
| toedscool | 22 | 18% |
| tympole | 21 | 17% |
| charcadet | 21 | 17% |
| zigzagoon-galar | 19 | 16% |
| heracross | 19 | 16% |
| grubbin | 19 | 16% |
| tarountula | 19 | 16% |
| poltchageist | 18 | 15% |
| binacle | 18 | 15% |
| nincada | 18 | 15% |
| stantler | 17 | 14% |

## Regional forms placed

| Form family | Share of zones |
|---|---|
| zigzagoon-galar | 16% |
| ponyta-galar | 9% |
| rattata-alola | 7% |
| voltorb-hisui | 5% |
| meowth-alola | 4% |
| grimer-alola | 3% |
| basculin-white-striped | 1% |
| tauros-paldea-combat-breed | 1% |

## Type coverage by danger tier

_Progression proxy: zone danger terciles (EncounterGen.zoneDangers) until the story order exists._

| Tier | Zones | Danger | Families | Types | Missing |
|---|---|---|---|---|---|
| low | 40 | 0–0.143 | 133 | 18 | none |
| mid | 41 | 0.143–0.403 | 144 | 18 | none |
| high | 41 | 0.403–0.931 | 90 | 18 | none |

## Life history and niche breadth

- **Pioneer / middle / mature families:** 88 / 69 / 25; zone-weighted mean pm 0.353 (pm 0 = pioneer, 1 = mature; bins at 1/3 and 2/3.)

Generalist and specialist, two measures side by side (not merged):

| Measure | Narrow / specialist | Middle | Wide / generalist | No data | Zone-weighted mean |
|---|---|---|---|---|---|
| Habitat labels ≥ 0.1 | 65 | 67 | 50 | 0 | 2.11 labels |
| Heat IQR (°C) | 36 | 59 | 51 | 36 | 6.609 |
| Rain IQR (log10 mm) | 50 | 51 | 45 | 36 | 0.249 |

_Habitat labels weighted ≥ 0.1: 1 specialist, 2 middle, 3+ generalist. Climate: GBIF organism IQRs; narrow/middle/wide by terciles over every family in the roster; none = no organism. Heat terciles 4.3,7.8, rain terciles 0.206,0.281._
