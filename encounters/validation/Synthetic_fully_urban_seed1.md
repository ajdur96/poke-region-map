# Validation: Synthetic fully urban (seed 1)

Generator encounters-v0; 6 outdoor zones, 6 with tables.

## Headline

- **Regional dex:** 62 species (**outside** 150–500)
- **Families placed:** 24, of which **forms:** 3
- **Diversity:** alpha median 7 families per zone, gamma 24, Whittaker beta 3.13
- **Empty tables:** 0 (method available, no table); zones with no table at all: 0
- **Repeats:** 13 families in more than 25% of zones, 24 in more than 10%
- **Types:** 14/18 as met, 16/18 with evolutions; missing as met: Fire, Grass, Rock, Dragon
- **Climate mismatch:** wetter than p90 0%, drier than p10 0%, hotter than p90 20%, colder than p10 0% (45 pairs)

## Targets

Climate support median 0.607.

| Check | Value | Target | Pass |
|---|---|---|---|
| Regional dex | 62 | 150–500 | **no** |
| Grass S median | 6 | 5–9 | yes |
| Grass top share median | 0.35 | ≤ 0.45 | yes |
| Grass Pielou J median | 0.867 | ≥ 0.7 | yes |
| Most widespread family | 0.5 | ≤ 0.25 | **no** |
| Types as met | 14 | 18 | **no** |
| Wetter than p90 | 0 | ≤ 0.1 | yes |

## Tables per method

Values are min / median / max over every zone and time.

| Method | Tables | Species S | Top share | Pielou J |
|---|---|---|---|---|
| grass | 24 | 4 / 6 / 7 | 0.25 / 0.35 / 0.5 | 0.726 / 0.867 / 0.971 |
| surf | 4 | 3 / 3 / 3 | 0.65 / 0.65 / 0.65 | 0.631 / 0.631 / 0.631 |
| rockSmash | 0 | n/a | n/a | n/a |
| oldRod | 4 | 2 / 2 / 2 | 0.7 / 0.7 / 0.7 | 0.881 / 0.881 / 0.881 |
| goodRod | 4 | 2 / 2 / 2 | 0.8 / 0.8 / 0.8 | 0.722 / 0.722 / 0.722 |
| superRod | 4 | 3 / 3 / 3 | 0.55 / 0.55 / 0.55 | 0.67 / 0.67 / 0.67 |

## Median S by time of day

| Time | grass | surf | rockSmash | oldRod | goodRod | superRod |
|---|---|---|---|---|---|---|
| Morning | 6.5 | 3 | n/a | 2 | 2 | 3 |
| Day | 7 | 3 | n/a | 2 | 2 | 3 |
| Evening | 6 | 3 | n/a | 2 | 2 | 3 |
| Night | 6 | 3 | n/a | 2 | 2 | 3 |

## Day and night turnover

Jaccard distance between the family sets of two times, per zone and method (0 same, 1 nothing shared).

- **dayNight:** mean 0.195, median 0.214 (10 tables)
- **morningDay:** mean 0.014, median 0 (10 tables)
- **dayEvening:** mean 0.114, median 0.143 (10 tables)

## Repeat rates (share of zones per family)

Spread: 0.167 / 0.333 / 0.5.

| Family | Zones | Share |
|---|---|---|
| abra | 3 | 50% |
| rattata-alola | 3 | 50% |
| squawkabilly | 3 | 50% |
| trubbish | 3 | 50% |
| ditto | 3 | 50% |
| fidough | 3 | 50% |
| voltorb | 3 | 50% |
| eevee | 3 | 50% |
| meowth-alola | 3 | 50% |
| blipbug | 2 | 33% |
| porygon | 2 | 33% |
| klefki | 2 | 33% |
| grimer-alola | 2 | 33% |
| snubbull | 1 | 17% |
| ralts | 1 | 17% |

## Regional forms placed

| Form family | Share of zones |
|---|---|
| rattata-alola | 50% |
| meowth-alola | 50% |
| grimer-alola | 33% |

## Type coverage by danger tier

_Progression proxy: zone danger terciles (EncounterGen.zoneDangers) until the story order exists._

| Tier | Zones | Danger | Families | Types | Missing |
|---|---|---|---|---|---|
| low | 2 | 0–0 | 12 | 8 | Fire, Water, Grass, Ice, Fighting, Ground, Rock, Ghost, Dragon, Steel |
| mid | 2 | 0.465–0.465 | 16 | 11 | Fire, Grass, Fighting, Flying, Rock, Ghost, Dragon |
| high | 2 | 0.465–0.465 | 14 | 8 | Fire, Water, Grass, Ice, Ground, Bug, Rock, Dragon, Steel, Fairy |

## Life history and niche breadth

- **Pioneer / middle / mature families:** 16 / 8 / 0; zone-weighted mean pm 0.294 (pm 0 = pioneer, 1 = mature; bins at 1/3 and 2/3.)

Generalist and specialist, two measures side by side (not merged):

| Measure | Narrow / specialist | Middle | Wide / generalist | No data | Zone-weighted mean |
|---|---|---|---|---|---|
| Habitat labels ≥ 0.1 | 8 | 11 | 5 | 0 | 1.804 labels |
| Heat IQR (°C) | 6 | 10 | 7 | 1 | 6.493 |
| Rain IQR (log10 mm) | 12 | 7 | 4 | 1 | 0.22 |

_Habitat labels weighted ≥ 0.1: 1 specialist, 2 middle, 3+ generalist. Climate: GBIF organism IQRs; narrow/middle/wide by terciles over every family in the roster; none = no organism. Heat terciles 4,7.3, rain terciles 0.202,0.281._
