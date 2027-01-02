# Validation: Synthetic tiny island (seed 1)

Generator encounters-v0; 3 outdoor zones, 3 with tables.

## Headline

- **Regional dex:** 45 species (**outside** 150–500)
- **Families placed:** 24, of which **forms:** 2
- **Diversity:** alpha median 10 families per zone, gamma 24, Whittaker beta 2.4
- **Empty tables:** 0 (method available, no table); zones with no table at all: 0
- **Repeats:** 24 families in more than 25% of zones, 24 in more than 10%
- **Types:** 13/18 as met, 14/18 with evolutions; missing as met: Fire, Electric, Fighting, Ground, Dragon
- **Climate mismatch:** wetter than p90 33%, drier than p10 0%, hotter than p90 54%, colder than p10 0% (24 pairs)
- **Sea temperature mismatch:** warmer than p90 17%, colder than p10 0% (6 pairs)

## Targets

Climate support median 0.106.

| Check | Value | Target | Pass |
|---|---|---|---|
| Regional dex | 45 | 150–500 | **no** |
| Grass S median | 6 | 5–9 | yes |
| Grass top share median | 0.35 | ≤ 0.45 | yes |
| Grass Pielou J median | 0.867 | ≥ 0.7 | yes |
| Most widespread family | 0.667 | ≤ 0.25 | **no** |
| Types as met | 13 | 18 | **no** |
| Wetter than p90 | 0.333 | ≤ 0.1 | **no** |

## Tables per method

Values are min / median / max over every zone and time.

| Method | Tables | Species S | Top share | Pielou J |
|---|---|---|---|---|
| grass | 12 | 3 / 6 / 6 | 0.25 / 0.35 / 0.45 | 0.828 / 0.867 / 0.988 |
| surf | 12 | 2 / 3 / 3 | 0.64 / 0.65 / 0.69 | 0.631 / 0.636 / 0.893 |
| rockSmash | 0 | n/a | n/a | n/a |
| oldRod | 12 | 1 / 1 / 1 | 1 / 1 / 1 | n/a |
| goodRod | 12 | 2 / 2 / 2 | 0.8 / 0.8 / 0.8 | 0.722 / 0.722 / 0.722 |
| superRod | 12 | 2 / 3 / 3 | 0.55 / 0.95 / 0.95 | 0.203 / 0.203 / 0.67 |

## Median S by time of day

| Time | grass | surf | rockSmash | oldRod | goodRod | superRod |
|---|---|---|---|---|---|---|
| Morning | 6 | 3 | n/a | 1 | 2 | 3 |
| Day | 6 | 3 | n/a | 1 | 2 | 3 |
| Evening | 6 | 3 | n/a | 1 | 2 | 3 |
| Night | 5 | 2 | n/a | 1 | 2 | 3 |

## Day and night turnover

Jaccard distance between the family sets of two times, per zone and method (0 same, 1 nothing shared).

- **dayNight:** mean 0.167, median 0 (15 tables)
- **morningDay:** mean 0, median 0 (15 tables)
- **dayEvening:** mean 0.011, median 0 (15 tables)

## Repeat rates (share of zones per family)

Spread: 0.333 / 0.333 / 0.667.

| Family | Zones | Share |
|---|---|---|
| natu | 2 | 67% |
| slakoth | 2 | 67% |
| luvdisc | 2 | 67% |
| oshawott | 2 | 67% |
| poltchageist | 2 | 67% |
| basculin-white-striped | 2 | 67% |
| trubbish | 1 | 33% |
| ditto | 1 | 33% |
| fidough | 1 | 33% |
| omanyte | 1 | 33% |
| mareanie | 1 | 33% |
| meowth-alola | 1 | 33% |
| weedle | 1 | 33% |
| oranguru | 1 | 33% |
| doduo | 1 | 33% |

## Regional forms placed

| Form family | Share of zones |
|---|---|
| basculin-white-striped | 67% |
| meowth-alola | 33% |

## Type coverage by danger tier

_Progression proxy: zone danger terciles (EncounterGen.zoneDangers) until the story order exists._

| Tier | Zones | Danger | Families | Types | Missing |
|---|---|---|---|---|---|
| low | 1 | 0–0 | 10 | 8 | Fire, Grass, Electric, Ice, Fighting, Ground, Bug, Ghost, Dragon, Steel |
| mid | 1 | 0.004–0.004 | 9 | 9 | Fire, Electric, Ice, Fighting, Ground, Dragon, Dark, Steel, Fairy |
| high | 1 | 0.3–0.3 | 11 | 9 | Fire, Electric, Fighting, Poison, Ground, Rock, Dragon, Dark, Fairy |

## Life history and niche breadth

- **Pioneer / middle / mature families:** 11 / 6 / 7; zone-weighted mean pm 0.422 (pm 0 = pioneer, 1 = mature; bins at 1/3 and 2/3.)

Generalist and specialist, two measures side by side (not merged):

| Measure | Narrow / specialist | Middle | Wide / generalist | No data | Zone-weighted mean |
|---|---|---|---|---|---|
| Habitat labels ≥ 0.1 | 10 | 11 | 3 | 0 | 1.767 labels |
| Heat IQR (°C) | 5 | 5 | 8 | 6 | 6.479 |
| Rain IQR (log10 mm) | 3 | 7 | 8 | 6 | 0.295 |

_Habitat labels weighted ≥ 0.1: 1 specialist, 2 middle, 3+ generalist. Climate: GBIF organism IQRs; narrow/middle/wide by terciles over every family in the roster; none = no organism. Heat terciles 4,7.3, rain terciles 0.202,0.281._
