# Validation: Chesapeake (seed 1)

Generator encounters-v0; 104 outdoor zones, 102 with tables; file `upload: `.

## Headline

- **Regional dex:** 337 species (inside 150–500)
- **Families placed:** 139, of which **forms:** 8
- **Diversity:** alpha median 8 families per zone, gamma 139, Whittaker beta 16.899
- **Empty tables:** 0 (method available, no table); zones with no table at all: 2
- **Repeats:** 2 families in more than 25% of zones, 30 in more than 10%
- **Types:** 18/18 as met, 18/18 with evolutions
- **Climate mismatch:** wetter than p90 4%, drier than p10 6%, hotter than p90 11%, colder than p10 6% (827 pairs)

## Targets

Climate support median 0.639.

| Check | Value | Target | Pass |
|---|---|---|---|
| Regional dex | 337 | 150–500 | yes |
| Grass S median | 6 | 5–9 | yes |
| Grass top share median | 0.3 | ≤ 0.45 | yes |
| Grass Pielou J median | 0.866 | ≥ 0.7 | yes |
| Most widespread family | 0.26 | ≤ 0.25 | **no** |
| Types as met | 18 | 18 | yes |
| Wetter than p90 | 0.035 | ≤ 0.1 | yes |

## Tables per method

Values are min / median / max over every zone and time.

| Method | Tables | Species S | Top share | Pielou J |
|---|---|---|---|---|
| grass | 408 | 4 / 6 / 9 | 0.25 / 0.3 / 0.5 | 0.727 / 0.866 / 0.991 |
| surf | 52 | 2 / 3 / 4 | 0.64 / 0.65 / 0.95 | 0.203 / 0.631 / 0.943 |
| rockSmash | 0 | n/a | n/a | n/a |
| oldRod | 52 | 2 / 2 / 2 | 0.7 / 0.7 / 0.7 | 0.881 / 0.881 / 0.881 |
| goodRod | 52 | 2 / 2 / 3 | 0.6 / 0.8 / 0.8 | 0.722 / 0.722 / 0.865 |
| superRod | 52 | 2 / 3 / 4 | 0.41 / 0.55 / 0.99 | 0.081 / 0.67 / 0.977 |

## Median S by time of day

| Time | grass | surf | rockSmash | oldRod | goodRod | superRod |
|---|---|---|---|---|---|---|
| Morning | 6.5 | 3 | n/a | 2 | 2 | 3 |
| Day | 7 | 3 | n/a | 2 | 2 | 3 |
| Evening | 7 | 3 | n/a | 2 | 2 | 3 |
| Night | 6 | 3 | n/a | 2 | 2 | 3 |

## Day and night turnover

Jaccard distance between the family sets of two times, per zone and method (0 same, 1 nothing shared).

- **dayNight:** mean 0.303, median 0.286 (154 tables)
- **morningDay:** mean 0.036, median 0 (154 tables)
- **dayEvening:** mean 0.112, median 0.125 (154 tables)

## Repeat rates (share of zones per family)

Spread: 0.01 / 0.029 / 0.26.

| Family | Zones | Share |
|---|---|---|
| poltchageist | 27 | 26% |
| toedscool | 27 | 26% |
| foongus | 24 | 23% |
| trubbish | 19 | 18% |
| abra | 19 | 18% |
| doduo | 19 | 18% |
| squawkabilly | 17 | 16% |
| blitzle | 17 | 16% |
| natu | 16 | 15% |
| heracross | 16 | 15% |
| stantler | 16 | 15% |
| skitty | 16 | 15% |
| passimian | 16 | 15% |
| rattata-alola | 15 | 14% |
| komala | 15 | 14% |

## Regional forms placed

| Form family | Share of zones |
|---|---|
| rattata-alola | 14% |
| zigzagoon-galar | 13% |
| grimer-alola | 12% |
| meowth-alola | 12% |
| voltorb-hisui | 7% |
| ponyta-galar | 7% |
| basculin-white-striped | 2% |
| tauros-paldea-combat-breed | 2% |

## Type coverage by danger tier

_Progression proxy: zone danger terciles (EncounterGen.zoneDangers) until the story order exists._

| Tier | Zones | Danger | Families | Types | Missing |
|---|---|---|---|---|---|
| low | 34 | 0–0.16 | 78 | 17 | Rock |
| mid | 35 | 0.16–0.452 | 108 | 18 | none |
| high | 35 | 0.452–0.465 | 99 | 17 | Steel |

## Life history and niche breadth

- **Pioneer / middle / mature families:** 69 / 54 / 16; zone-weighted mean pm 0.367 (pm 0 = pioneer, 1 = mature; bins at 1/3 and 2/3.)

Generalist and specialist, two measures side by side (not merged):

| Measure | Narrow / specialist | Middle | Wide / generalist | No data | Zone-weighted mean |
|---|---|---|---|---|---|
| Habitat labels ≥ 0.1 | 52 | 53 | 34 | 0 | 1.918 labels |
| Heat IQR (°C) | 27 | 49 | 56 | 7 | 6.222 |
| Rain IQR (log10 mm) | 46 | 45 | 41 | 7 | 0.248 |

_Habitat labels weighted ≥ 0.1: 1 specialist, 2 middle, 3+ generalist. Climate: GBIF organism IQRs; narrow/middle/wide by terciles over every family in the roster; none = no organism. Heat terciles 4,7.3, rain terciles 0.202,0.281._
