# Validation: Synthetic fully urban (seed 1)

Generator encounters-v0; 6 outdoor zones, 6 with tables.

## Headline

- **Regional dex:** 57 species (**outside** 150–500)
- **Families placed:** 22, of which **forms:** 3
- **Diversity:** alpha median 7 families per zone, gamma 22, Whittaker beta 2.87
- **Empty tables:** 0 (method available, no table); zones with no table at all: 0
- **Repeats:** 12 families in more than 25% of zones, 22 in more than 10%
- **Types:** 12/18 as met, 15/18 with evolutions; missing as met: Fire, Grass, Fighting, Rock, Ghost, Dragon
- **Climate mismatch:** wetter than p90 0%, drier than p10 0%, hotter than p90 9%, colder than p10 0% (32 pairs)

## Targets

Climate support median 0.675.

| Check | Value | Target | Pass |
|---|---|---|---|
| Regional dex | 57 | 150–500 | **no** |
| Grass S median | 7 | 5–9 | yes |
| Grass top share median | 0.3 | ≤ 0.45 | yes |
| Grass Pielou J median | 0.866 | ≥ 0.7 | yes |
| Most widespread family | 0.667 | ≤ 0.25 | **no** |
| Types as met | 12 | 18 | **no** |
| Wetter than p90 | 0 | ≤ 0.1 | yes |

## Tables per method

Values are min / median / max over every zone and time.

| Method | Tables | Species S | Top share | Pielou J |
|---|---|---|---|---|
| grass | 24 | 5 / 7 / 7 | 0.3 / 0.3 / 0.45 | 0.768 / 0.866 / 0.945 |
| surf | 4 | 3 / 3 / 3 | 0.65 / 0.65 / 0.65 | 0.631 / 0.631 / 0.631 |
| rockSmash | 0 | n/a | n/a | n/a |
| oldRod | 4 | 2 / 2 / 2 | 0.7 / 0.7 / 0.7 | 0.881 / 0.881 / 0.881 |
| goodRod | 4 | 2 / 2 / 2 | 0.8 / 0.8 / 0.8 | 0.722 / 0.722 / 0.722 |
| superRod | 4 | 3 / 3 / 3 | 0.55 / 0.55 / 0.55 | 0.67 / 0.67 / 0.67 |

## Median S by time of day

| Time | grass | surf | rockSmash | oldRod | goodRod | superRod |
|---|---|---|---|---|---|---|
| Morning | 7 | 3 | n/a | 2 | 2 | 3 |
| Day | 7 | 3 | n/a | 2 | 2 | 3 |
| Evening | 7 | 3 | n/a | 2 | 2 | 3 |
| Night | 5 | 3 | n/a | 2 | 2 | 3 |

## Day and night turnover

Jaccard distance between the family sets of two times, per zone and method (0 same, 1 nothing shared).

- **dayNight:** mean 0.179, median 0.143 (10 tables)
- **morningDay:** mean 0.029, median 0 (10 tables)
- **dayEvening:** mean 0.054, median 0 (10 tables)

## Repeat rates (share of zones per family)

Spread: 0.167 / 0.333 / 0.667.

| Family | Zones | Share |
|---|---|---|
| abra | 4 | 67% |
| squawkabilly | 4 | 67% |
| rattata-alola | 3 | 50% |
| ditto | 3 | 50% |
| fidough | 3 | 50% |
| porygon | 3 | 50% |
| eevee | 3 | 50% |
| klefki | 3 | 50% |
| meowth-alola | 3 | 50% |
| blipbug | 3 | 50% |
| trubbish | 2 | 33% |
| snubbull | 2 | 33% |
| grimer-alola | 1 | 17% |
| ralts | 1 | 17% |
| koffing | 1 | 17% |

## Regional forms placed

| Form family | Share of zones |
|---|---|
| rattata-alola | 50% |
| meowth-alola | 50% |
| grimer-alola | 17% |

## Type coverage by danger tier

_Progression proxy: zone danger terciles (EncounterGen.zoneDangers) until the story order exists._

| Tier | Zones | Danger | Families | Types | Missing |
|---|---|---|---|---|---|
| low | 2 | 0–0 | 11 | 8 | Fire, Water, Grass, Electric, Ice, Fighting, Ground, Rock, Ghost, Dragon |
| mid | 2 | 0.465–0.465 | 17 | 10 | Fire, Grass, Electric, Ice, Fighting, Rock, Ghost, Dragon |
| high | 2 | 0.465–0.465 | 13 | 9 | Fire, Water, Grass, Fighting, Poison, Ground, Rock, Ghost, Dragon |

## Life history and niche breadth

- **Pioneer / middle / mature families:** 15 / 7 / 0; zone-weighted mean pm 0.277 (pm 0 = pioneer, 1 = mature; bins at 1/3 and 2/3.)

Generalist and specialist, two measures side by side (not merged):

| Measure | Narrow / specialist | Middle | Wide / generalist | No data | Zone-weighted mean |
|---|---|---|---|---|---|
| Habitat labels ≥ 0.1 | 7 | 10 | 5 | 0 | 1.804 labels |
| Heat IQR (°C) | 2 | 5 | 6 | 9 | 7.372 |
| Rain IQR (log10 mm) | 5 | 4 | 4 | 9 | 0.25 |

_Habitat labels weighted ≥ 0.1: 1 specialist, 2 middle, 3+ generalist. Climate: GBIF organism IQRs; narrow/middle/wide by terciles over every family in the roster; none = no organism. Heat terciles 4.3,7.8, rain terciles 0.206,0.281._
