# Validation: Synthetic tiny island (seed 1)

Generator encounters-v0; 3 outdoor zones, 3 with tables.

## Headline

- **Regional dex:** 50 species (**outside** 150–500)
- **Families placed:** 25, of which **forms:** 2
- **Diversity:** alpha median 10 families per zone, gamma 25, Whittaker beta 2.344
- **Empty tables:** 0 (method available, no table); zones with no table at all: 0
- **Repeats:** 25 families in more than 25% of zones, 25 in more than 10%
- **Types:** 14/18 as met, 15/18 with evolutions; missing as met: Electric, Fighting, Ground, Dragon
- **Climate mismatch:** wetter than p90 32%, drier than p10 0%, hotter than p90 47%, colder than p10 0% (19 pairs)
- **Sea temperature mismatch:** warmer than p90 33%, colder than p10 0% (6 pairs)

## Targets

Climate support median 0.148.

| Check | Value | Target | Pass |
|---|---|---|---|
| Regional dex | 50 | 150–500 | **no** |
| Grass S median | 6 | 5–9 | yes |
| Grass top share median | 0.35 | ≤ 0.45 | yes |
| Grass Pielou J median | 0.867 | ≥ 0.7 | yes |
| Most widespread family | 1 | ≤ 0.25 | **no** |
| Types as met | 14 | 18 | **no** |
| Wetter than p90 | 0.316 | ≤ 0.1 | **no** |

## Tables per method

Values are min / median / max over every zone and time.

| Method | Tables | Species S | Top share | Pielou J |
|---|---|---|---|---|
| grass | 12 | 4 / 6 / 7 | 0.3 / 0.35 / 0.35 | 0.84 / 0.867 / 0.971 |
| surf | 12 | 2 / 3 / 3 | 0.65 / 0.65 / 0.95 | 0.203 / 0.631 / 0.893 |
| rockSmash | 0 | n/a | n/a | n/a |
| oldRod | 12 | 1 / 1 / 1 | 1 / 1 / 1 | n/a |
| goodRod | 12 | 2 / 2 / 2 | 0.8 / 0.8 / 0.8 | 0.722 / 0.722 / 0.722 |
| superRod | 12 | 2 / 3 / 3 | 0.55 / 0.57 / 0.95 | 0.203 / 0.67 / 0.977 |

## Median S by time of day

| Time | grass | surf | rockSmash | oldRod | goodRod | superRod |
|---|---|---|---|---|---|---|
| Morning | 6 | 3 | n/a | 1 | 2 | 3 |
| Day | 6 | 3 | n/a | 1 | 2 | 3 |
| Evening | 6 | 3 | n/a | 1 | 2 | 3 |
| Night | 6 | 3 | n/a | 1 | 2 | 3 |

## Day and night turnover

Jaccard distance between the family sets of two times, per zone and method (0 same, 1 nothing shared).

- **dayNight:** mean 0.206, median 0 (15 tables)
- **morningDay:** mean 0.156, median 0 (15 tables)
- **dayEvening:** mean 0.156, median 0 (15 tables)

## Repeat rates (share of zones per family)

Spread: 0.333 / 0.333 / 1.

| Family | Zones | Share |
|---|---|---|
| poltchageist | 3 | 100% |
| luvdisc | 3 | 100% |
| slakoth | 2 | 67% |
| natu | 2 | 67% |
| basculin-white-striped | 2 | 67% |
| trubbish | 1 | 33% |
| klefki | 1 | 33% |
| meowth-alola | 1 | 33% |
| lapras | 1 | 33% |
| bruxish | 1 | 33% |
| weedle | 1 | 33% |
| oranguru | 1 | 33% |
| doduo | 1 | 33% |
| tropius | 1 | 33% |
| charcadet | 1 | 33% |

## Regional forms placed

| Form family | Share of zones |
|---|---|
| basculin-white-striped | 67% |
| meowth-alola | 33% |

## Type coverage by danger tier

_Progression proxy: zone danger terciles (EncounterGen.zoneDangers) until the story order exists._

| Tier | Zones | Danger | Families | Types | Missing |
|---|---|---|---|---|---|
| low | 1 | 0–0 | 10 | 11 | Fire, Electric, Fighting, Ground, Bug, Rock, Dragon |
| mid | 1 | 0.004–0.004 | 12 | 10 | Electric, Ice, Fighting, Ground, Dragon, Dark, Steel, Fairy |
| high | 1 | 0.3–0.3 | 10 | 9 | Normal, Fire, Electric, Fighting, Poison, Ground, Dragon, Dark, Fairy |

## Life history and niche breadth

- **Pioneer / middle / mature families:** 9 / 8 / 8; zone-weighted mean pm 0.428 (pm 0 = pioneer, 1 = mature; bins at 1/3 and 2/3.)

Generalist and specialist, two measures side by side (not merged):

| Measure | Narrow / specialist | Middle | Wide / generalist | No data | Zone-weighted mean |
|---|---|---|---|---|---|
| Habitat labels ≥ 0.1 | 12 | 9 | 4 | 0 | 1.719 labels |
| Heat IQR (°C) | 6 | 3 | 5 | 11 | 5.526 |
| Rain IQR (log10 mm) | 4 | 5 | 5 | 11 | 0.261 |

_Habitat labels weighted ≥ 0.1: 1 specialist, 2 middle, 3+ generalist. Climate: GBIF organism IQRs; narrow/middle/wide by terciles over every family in the roster; none = no organism. Heat terciles 4.3,7.8, rain terciles 0.206,0.281._
