# Validation: Synthetic tiny island (seed 1)

Generator encounters-v0; 3 outdoor zones, 3 with tables.

## Headline

- **Regional dex:** 56 species (**outside** 150–500)
- **Families placed:** 29, of which **forms:** 3
- **Diversity:** alpha median 12 families per zone, gamma 29, Whittaker beta 2.417
- **Empty tables:** 0 (method available, no table); zones with no table at all: 0
- **Repeats:** 29 families in more than 25% of zones, 29 in more than 10%
- **Types:** 16/18 as met, 16/18 with evolutions; missing as met: Ground, Dragon
- **Climate mismatch:** wetter than p90 36%, drier than p10 0%, hotter than p90 64%, colder than p10 0% (14 pairs)
- **Sea temperature mismatch:** warmer than p90 38%, colder than p10 0% (8 pairs)

## Tables per method

Values are min / median / max over every zone and time.

| Method | Tables | Species S | Top share | Pielou J |
|---|---|---|---|---|
| grass | 12 | 5 / 7 / 7 | 0.3 / 0.4 / 0.4 | 0.768 / 0.796 / 0.939 |
| surf | 12 | 2 / 3 / 3 | 0.65 / 0.65 / 0.69 | 0.631 / 0.631 / 0.893 |
| rockSmash | 0 | n/a | n/a | n/a |
| oldRod | 12 | 2 / 2 / 2 | 0.7 / 0.7 / 0.7 | 0.881 / 0.881 / 0.881 |
| goodRod | 12 | 2 / 2 / 2 | 0.8 / 0.8 / 0.8 | 0.722 / 0.722 / 0.722 |
| superRod | 12 | 3 / 3 / 3 | 0.95 / 0.95 / 0.95 | 0.203 / 0.203 / 0.203 |

## Median S by time of day

| Time | grass | surf | rockSmash | oldRod | goodRod | superRod |
|---|---|---|---|---|---|---|
| Morning | 7 | 3 | n/a | 2 | 2 | 3 |
| Day | 7 | 3 | n/a | 2 | 2 | 3 |
| Evening | 7 | 3 | n/a | 2 | 2 | 3 |
| Night | 7 | 2 | n/a | 2 | 2 | 3 |

## Day and night turnover

Jaccard distance between the family sets of two times, per zone and method (0 same, 1 nothing shared).

- **dayNight:** mean 0.078, median 0 (15 tables)
- **morningDay:** mean 0, median 0 (15 tables)
- **dayEvening:** mean 0.017, median 0 (15 tables)

## Repeat rates (share of zones per family)

Spread: 0.333 / 0.333 / 1.

| Family | Zones | Share |
|---|---|---|
| poltchageist | 3 | 100% |
| natu | 2 | 67% |
| lapras | 2 | 67% |
| oshawott | 2 | 67% |
| bruxish | 2 | 67% |
| arctovish | 2 | 67% |
| trubbish | 1 | 33% |
| klefki | 1 | 33% |
| meowth-alola | 1 | 33% |
| voltorb | 1 | 33% |
| clobbopus | 1 | 33% |
| luvdisc | 1 | 33% |
| relicanth | 1 | 33% |
| weedle | 1 | 33% |
| voltorb-hisui | 1 | 33% |

## Regional forms placed

| Form family | Share of zones |
|---|---|
| meowth-alola | 33% |
| voltorb-hisui | 33% |
| basculin-white-striped | 33% |

## Type coverage by danger tier

_Progression proxy: zone danger terciles (EncounterGen.zoneDangers) until the story order exists._

| Tier | Zones | Danger | Families | Types | Missing |
|---|---|---|---|---|---|
| low | 1 | 0–0 | 12 | 13 | Normal, Fire, Ground, Bug, Dragon |
| mid | 1 | 0.004–0.004 | 13 | 12 | Fighting, Ground, Dragon, Dark, Steel, Fairy |
| high | 1 | 0.3–0.3 | 11 | 11 | Normal, Fire, Fighting, Ground, Dragon, Dark, Fairy |

## Life history and niche breadth

- **Pioneer / middle / mature families:** 11 / 10 / 8; zone-weighted mean pm 0.431 (pm 0 = pioneer, 1 = mature; bins at 1/3 and 2/3.)

Generalist and specialist, two measures side by side (not merged):

| Measure | Narrow / specialist | Middle | Wide / generalist | No data | Zone-weighted mean |
|---|---|---|---|---|---|
| Habitat labels ≥ 0.1 | 12 | 12 | 5 | 0 | 1.667 labels |
| Heat IQR (°C) | 4 | 3 | 5 | 17 | 6.75 |
| Rain IQR (log10 mm) | 3 | 4 | 5 | 17 | 0.321 |

_Habitat labels weighted ≥ 0.1: 1 specialist, 2 middle, 3+ generalist. Climate: GBIF organism IQRs; narrow/middle/wide by terciles over every family in the roster; none = no organism. Heat terciles 4.3,7.8, rain terciles 0.206,0.281._
