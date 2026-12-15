# Validation: Synthetic fully urban (seed 1)

Generator encounters-v0; 6 outdoor zones, 6 with tables.

## Headline

- **Regional dex:** 54 species (**outside** 150–500)
- **Families placed:** 21, of which **forms:** 3
- **Diversity:** alpha median 7 families per zone, gamma 21, Whittaker beta 2.93
- **Empty tables:** 2 (method available, no table); zones with no table at all: 0
- **Repeats:** 15 families in more than 25% of zones, 21 in more than 10%
- **Types:** 11/18 as met, 15/18 with evolutions; missing as met: Fire, Water, Grass, Fighting, Ground, Rock, Dragon
- **Climate mismatch:** wetter than p90 0%, drier than p10 0%, hotter than p90 14%, colder than p10 0% (22 pairs)

## Tables per method

Values are min / median / max over every zone and time.

| Method | Tables | Species S | Top share | Pielou J |
|---|---|---|---|---|
| grass | 24 | 5 / 6 / 7 | 0.25 / 0.3 / 0.35 | 0.84 / 0.91 / 0.968 |
| surf | 0 | n/a | n/a | n/a |
| rockSmash | 0 | n/a | n/a | n/a |
| oldRod | 0 | n/a | n/a | n/a |
| goodRod | 0 | n/a | n/a | n/a |
| superRod | 0 | n/a | n/a | n/a |

## Median S by time of day

| Time | grass | surf | rockSmash | oldRod | goodRod | superRod |
|---|---|---|---|---|---|---|
| Morning | 6 | n/a | n/a | n/a | n/a | n/a |
| Day | 6 | n/a | n/a | n/a | n/a | n/a |
| Evening | 6 | n/a | n/a | n/a | n/a | n/a |
| Night | 6 | n/a | n/a | n/a | n/a | n/a |

## Day and night turnover

Jaccard distance between the family sets of two times, per zone and method (0 same, 1 nothing shared).

- **dayNight:** mean 0.324, median 0.286 (6 tables)
- **morningDay:** mean 0.052, median 0 (6 tables)
- **dayEvening:** mean 0.238, median 0.214 (6 tables)

## Repeat rates (share of zones per family)

Spread: 0.167 / 0.333 / 0.667.

| Family | Zones | Share |
|---|---|---|
| klefki | 4 | 67% |
| abra | 3 | 50% |
| trubbish | 3 | 50% |
| rattata-alola | 3 | 50% |
| squawkabilly | 3 | 50% |
| eevee | 3 | 50% |
| blipbug | 2 | 33% |
| meowth-alola | 2 | 33% |
| voltorb | 2 | 33% |
| grimer-alola | 2 | 33% |
| koffing | 2 | 33% |
| fidough | 2 | 33% |
| ditto | 2 | 33% |
| gothita | 2 | 33% |
| porygon | 2 | 33% |

## Regional forms placed

| Form family | Share of zones |
|---|---|
| rattata-alola | 50% |
| meowth-alola | 33% |
| grimer-alola | 33% |

## Type coverage by danger tier

_Progression proxy: zone danger terciles (EncounterGen.zoneDangers) until the story order exists._

| Tier | Zones | Danger | Families | Types | Missing |
|---|---|---|---|---|---|
| low | 2 | 0–0 | 13 | 9 | Fire, Water, Grass, Ice, Fighting, Ground, Rock, Ghost, Dragon |
| mid | 2 | 0.465–0.465 | 14 | 9 | Fire, Water, Grass, Electric, Fighting, Ground, Bug, Rock, Dragon |
| high | 2 | 0.465–0.465 | 14 | 9 | Fire, Water, Grass, Ice, Fighting, Ground, Rock, Ghost, Dragon |

## Life history and niche breadth

- **Pioneer / middle / mature families:** 14 / 7 / 0; zone-weighted mean pm 0.291 (pm 0 = pioneer, 1 = mature; bins at 1/3 and 2/3.)

Generalist and specialist, two measures side by side (not merged):

| Measure | Narrow / specialist | Middle | Wide / generalist | No data | Zone-weighted mean |
|---|---|---|---|---|---|
| Habitat labels ≥ 0.1 | 7 | 12 | 2 | 0 | 1.651 labels |
| Heat IQR (°C) | 2 | 3 | 5 | 11 | 7.091 |
| Rain IQR (log10 mm) | 3 | 3 | 4 | 11 | 0.249 |

_Habitat labels weighted ≥ 0.1: 1 specialist, 2 middle, 3+ generalist. Climate: GBIF organism IQRs; narrow/middle/wide by terciles over every family in the roster; none = no organism. Heat terciles 4.3,7.8, rain terciles 0.206,0.281._

## Empty tables

- Metro Road 2: surf
- Metro Road 2: fish
