# Validation: Chesapeake (seed 1)

Generator encounters-v0; 104 outdoor zones, 102 with tables; file `upload: Chesapeake_zones_climate.json`.

## Headline

- **Regional dex:** 339 species (inside 150–500)
- **Families placed:** 138, of which **forms:** 8
- **Diversity:** alpha median 8 families per zone, gamma 138, Whittaker beta 16.58
- **Empty tables:** 0 (method available, no table); zones with no table at all: 2
- **Repeats:** 1 families in more than 25% of zones, 32 in more than 10%
- **Types:** 18/18 as met, 18/18 with evolutions
- **Climate mismatch:** wetter than p90 5%, drier than p10 2%, hotter than p90 7%, colder than p10 8% (724 pairs)

## Tables per method

Values are min / median / max over every zone and time.

| Method | Tables | Species S | Top share | Pielou J |
|---|---|---|---|---|
| grass | 408 | 4 / 7 / 9 | 0.25 / 0.3 / 0.5 | 0.727 / 0.866 / 0.984 |
| surf | 52 | 2 / 3 / 4 | 0.65 / 0.69 / 0.95 | 0.203 / 0.589 / 0.893 |
| rockSmash | 0 | n/a | n/a | n/a |
| oldRod | 52 | 2 / 2 / 2 | 0.7 / 0.7 / 0.7 | 0.881 / 0.881 / 0.881 |
| goodRod | 52 | 2 / 2 / 3 | 0.6 / 0.8 / 0.8 | 0.722 / 0.722 / 0.865 |
| superRod | 52 | 2 / 3 / 4 | 0.44 / 0.55 / 0.99 | 0.081 / 0.67 / 0.99 |

## Median S by time of day

| Time | grass | surf | rockSmash | oldRod | goodRod | superRod |
|---|---|---|---|---|---|---|
| Morning | 7 | 3 | n/a | 2 | 2 | 3 |
| Day | 7 | 3 | n/a | 2 | 2 | 3 |
| Evening | 7 | 3 | n/a | 2 | 2 | 3 |
| Night | 6 | 3 | n/a | 2 | 2 | 3 |

## Day and night turnover

Jaccard distance between the family sets of two times, per zone and method (0 same, 1 nothing shared).

- **dayNight:** mean 0.31, median 0.31 (154 tables)
- **morningDay:** mean 0.042, median 0 (154 tables)
- **dayEvening:** mean 0.105, median 0.111 (154 tables)

## Repeat rates (share of zones per family)

Spread: 0.01 / 0.029 / 0.279.

| Family | Zones | Share |
|---|---|---|
| foongus | 29 | 28% |
| poltchageist | 24 | 23% |
| toedscool | 24 | 23% |
| abra | 21 | 20% |
| blitzle | 21 | 20% |
| doduo | 19 | 18% |
| squawkabilly | 18 | 17% |
| pineco | 17 | 16% |
| fidough | 17 | 16% |
| rattata-alola | 17 | 16% |
| heracross | 16 | 15% |
| stantler | 16 | 15% |
| natu | 16 | 15% |
| meowth-alola | 15 | 14% |
| eevee | 15 | 14% |

## Regional forms placed

| Form family | Share of zones |
|---|---|
| rattata-alola | 16% |
| meowth-alola | 14% |
| zigzagoon-galar | 13% |
| grimer-alola | 6% |
| ponyta-galar | 6% |
| voltorb-hisui | 2% |
| basculin-white-striped | 2% |
| tauros-paldea-combat-breed | 2% |

## Type coverage by danger tier

_Progression proxy: zone danger terciles (EncounterGen.zoneDangers) until the story order exists._

| Tier | Zones | Danger | Families | Types | Missing |
|---|---|---|---|---|---|
| low | 34 | 0–0.16 | 80 | 18 | none |
| mid | 35 | 0.16–0.452 | 112 | 18 | none |
| high | 35 | 0.452–0.465 | 102 | 17 | Rock |

## Life history and niche breadth

- **Pioneer / middle / mature families:** 68 / 56 / 14; zone-weighted mean pm 0.357 (pm 0 = pioneer, 1 = mature; bins at 1/3 and 2/3.)

Generalist and specialist, two measures side by side (not merged):

| Measure | Narrow / specialist | Middle | Wide / generalist | No data | Zone-weighted mean |
|---|---|---|---|---|---|
| Habitat labels ≥ 0.1 | 50 | 55 | 33 | 0 | 1.953 labels |
| Heat IQR (°C) | 28 | 46 | 45 | 19 | 6.693 |
| Rain IQR (log10 mm) | 37 | 42 | 40 | 19 | 0.259 |

_Habitat labels weighted ≥ 0.1: 1 specialist, 2 middle, 3+ generalist. Climate: GBIF organism IQRs; narrow/middle/wide by terciles over every family in the roster; none = no organism. Heat terciles 4.3,7.8, rain terciles 0.206,0.281._
