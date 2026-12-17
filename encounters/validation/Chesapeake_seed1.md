# Validation: Chesapeake (seed 1)

Generator encounters-v0; 104 outdoor zones, 102 with tables; file `upload: Chesapeake_zones_climate.json`.

## Headline

- **Regional dex:** 371 species (inside 150–500)
- **Families placed:** 161, of which **forms:** 8
- **Diversity:** alpha median 8 families per zone, gamma 161, Whittaker beta 18.768
- **Empty tables:** 0 (method available, no table); zones with no table at all: 2
- **Repeats:** 1 families in more than 25% of zones, 32 in more than 10%
- **Types:** 18/18 as met, 18/18 with evolutions
- **Climate mismatch:** wetter than p90 5%, drier than p10 2%, hotter than p90 7%, colder than p10 8% (654 pairs)

## Tables per method

Values are min / median / max over every zone and time.

| Method | Tables | Species S | Top share | Pielou J |
|---|---|---|---|---|
| grass | 408 | 3 / 7 / 9 | 0.25 / 0.3 / 0.5 | 0.727 / 0.866 / 0.979 |
| surf | 52 | 2 / 3 / 4 | 0.61 / 0.65 / 0.9 | 0.303 / 0.631 / 0.965 |
| rockSmash | 0 | n/a | n/a | n/a |
| oldRod | 52 | 2 / 2 / 2 | 0.7 / 0.7 / 0.7 | 0.881 / 0.881 / 0.881 |
| goodRod | 52 | 2 / 2 / 3 | 0.6 / 0.8 / 0.8 | 0.722 / 0.722 / 0.865 |
| superRod | 52 | 2 / 4 / 4 | 0.44 / 0.555 / 0.95 | 0.203 / 0.628 / 0.99 |

## Median S by time of day

| Time | grass | surf | rockSmash | oldRod | goodRod | superRod |
|---|---|---|---|---|---|---|
| Morning | 7 | 4 | n/a | 2 | 2 | 4 |
| Day | 7 | 3 | n/a | 2 | 2 | 4 |
| Evening | 7 | 4 | n/a | 2 | 2 | 4 |
| Night | 6 | 3 | n/a | 2 | 2 | 3 |

## Day and night turnover

Jaccard distance between the family sets of two times, per zone and method (0 same, 1 nothing shared).

- **dayNight:** mean 0.357, median 0.375 (154 tables)
- **morningDay:** mean 0.04, median 0 (154 tables)
- **dayEvening:** mean 0.131, median 0.125 (154 tables)

## Repeat rates (share of zones per family)

Spread: 0.01 / 0.029 / 0.269.

| Family | Zones | Share |
|---|---|---|
| toedscool | 28 | 27% |
| poltchageist | 26 | 25% |
| foongus | 25 | 24% |
| doduo | 20 | 19% |
| eevee | 18 | 17% |
| blitzle | 18 | 17% |
| abra | 17 | 16% |
| klefki | 16 | 15% |
| trubbish | 16 | 15% |
| passimian | 16 | 15% |
| koffing | 15 | 14% |
| rattata-alola | 14 | 14% |
| porygon | 14 | 14% |
| applin | 14 | 14% |
| stantler | 14 | 14% |

## Regional forms placed

| Form family | Share of zones |
|---|---|
| rattata-alola | 14% |
| grimer-alola | 12% |
| meowth-alola | 11% |
| zigzagoon-galar | 11% |
| voltorb-hisui | 9% |
| ponyta-galar | 6% |
| tauros-paldea-combat-breed | 1% |
| basculin-white-striped | 1% |

## Type coverage by danger tier

_Progression proxy: zone danger terciles (EncounterGen.zoneDangers) until the story order exists._

| Tier | Zones | Danger | Families | Types | Missing |
|---|---|---|---|---|---|
| low | 34 | 0–0.16 | 81 | 18 | none |
| mid | 35 | 0.16–0.452 | 115 | 18 | none |
| high | 35 | 0.452–0.465 | 118 | 18 | none |

## Life history and niche breadth

- **Pioneer / middle / mature families:** 80 / 61 / 20; zone-weighted mean pm 0.36 (pm 0 = pioneer, 1 = mature; bins at 1/3 and 2/3.)

Generalist and specialist, two measures side by side (not merged):

| Measure | Narrow / specialist | Middle | Wide / generalist | No data | Zone-weighted mean |
|---|---|---|---|---|---|
| Habitat labels ≥ 0.1 | 62 | 60 | 39 | 0 | 1.914 labels |
| Heat IQR (°C) | 27 | 48 | 46 | 40 | 6.452 |
| Rain IQR (log10 mm) | 40 | 41 | 40 | 40 | 0.256 |

_Habitat labels weighted ≥ 0.1: 1 specialist, 2 middle, 3+ generalist. Climate: GBIF organism IQRs; narrow/middle/wide by terciles over every family in the roster; none = no organism. Heat terciles 4.3,7.8, rain terciles 0.206,0.281._
