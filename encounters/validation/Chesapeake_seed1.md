# Validation: Chesapeake (seed 1)

Generator encounters-v0; 104 outdoor zones, 102 with tables; file `upload: Chesapeake_zones_climate.json`.

## Headline

- **Regional dex:** 336 species (inside 150–500)
- **Families placed:** 139, of which **forms:** 8
- **Diversity:** alpha median 8 families per zone, gamma 139, Whittaker beta 16.819
- **Empty tables:** 0 (method available, no table); zones with no table at all: 2
- **Repeats:** 0 families in more than 25% of zones, 33 in more than 10%
- **Types:** 18/18 as met, 18/18 with evolutions
- **Climate mismatch:** wetter than p90 5%, drier than p10 2%, hotter than p90 7%, colder than p10 7% (713 pairs)

## Targets

Climate support median 0.694.

| Check | Value | Target | Pass |
|---|---|---|---|
| Regional dex | 336 | 150–500 | yes |
| Grass S median | 6 | 5–9 | yes |
| Grass top share median | 0.3 | ≤ 0.45 | yes |
| Grass Pielou J median | 0.866 | ≥ 0.7 | yes |
| Most widespread family | 0.25 | ≤ 0.25 | yes |
| Types as met | 18 | 18 | yes |
| Wetter than p90 | 0.052 | ≤ 0.1 | yes |

## Tables per method

Values are min / median / max over every zone and time.

| Method | Tables | Species S | Top share | Pielou J |
|---|---|---|---|---|
| grass | 408 | 4 / 6 / 9 | 0.25 / 0.3 / 0.5 | 0.698 / 0.866 / 0.979 |
| surf | 52 | 2 / 3 / 4 | 0.64 / 0.65 / 0.95 | 0.203 / 0.631 / 0.893 |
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

- **dayNight:** mean 0.323, median 0.31 (154 tables)
- **morningDay:** mean 0.039, median 0 (154 tables)
- **dayEvening:** mean 0.101, median 0 (154 tables)

## Repeat rates (share of zones per family)

Spread: 0.01 / 0.029 / 0.25.

| Family | Zones | Share |
|---|---|---|
| poltchageist | 26 | 25% |
| toedscool | 26 | 25% |
| foongus | 26 | 25% |
| abra | 21 | 20% |
| blitzle | 19 | 18% |
| doduo | 18 | 17% |
| fidough | 17 | 16% |
| squawkabilly | 16 | 15% |
| eevee | 16 | 15% |
| rattata-alola | 16 | 15% |
| natu | 15 | 14% |
| heracross | 15 | 14% |
| ditto | 14 | 14% |
| meowth-alola | 14 | 14% |
| passimian | 14 | 14% |

## Regional forms placed

| Form family | Share of zones |
|---|---|
| rattata-alola | 15% |
| meowth-alola | 14% |
| zigzagoon-galar | 11% |
| ponyta-galar | 9% |
| grimer-alola | 9% |
| tauros-paldea-combat-breed | 2% |
| voltorb-hisui | 2% |
| basculin-white-striped | 1% |

## Type coverage by danger tier

_Progression proxy: zone danger terciles (EncounterGen.zoneDangers) until the story order exists._

| Tier | Zones | Danger | Families | Types | Missing |
|---|---|---|---|---|---|
| low | 34 | 0–0.16 | 79 | 17 | Rock |
| mid | 35 | 0.16–0.452 | 108 | 17 | Rock |
| high | 35 | 0.452–0.465 | 104 | 18 | none |

## Life history and niche breadth

- **Pioneer / middle / mature families:** 67 / 57 / 15; zone-weighted mean pm 0.361 (pm 0 = pioneer, 1 = mature; bins at 1/3 and 2/3.)

Generalist and specialist, two measures side by side (not merged):

| Measure | Narrow / specialist | Middle | Wide / generalist | No data | Zone-weighted mean |
|---|---|---|---|---|---|
| Habitat labels ≥ 0.1 | 51 | 55 | 33 | 0 | 1.958 labels |
| Heat IQR (°C) | 27 | 48 | 45 | 19 | 6.625 |
| Rain IQR (log10 mm) | 37 | 42 | 41 | 19 | 0.257 |

_Habitat labels weighted ≥ 0.1: 1 specialist, 2 middle, 3+ generalist. Climate: GBIF organism IQRs; narrow/middle/wide by terciles over every family in the roster; none = no organism. Heat terciles 4.3,7.8, rain terciles 0.206,0.281._
