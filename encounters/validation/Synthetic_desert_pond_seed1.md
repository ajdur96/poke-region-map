# Validation: Synthetic desert pond (seed 1)

Generator encounters-v0; 4 outdoor zones, 4 with tables.

## Headline

- **Regional dex:** 54 species (**outside** 150–500)
- **Families placed:** 22, of which **forms:** 0
- **Diversity:** alpha median 7 families per zone, gamma 22, Whittaker beta 2.933
- **Empty tables:** 0 (method available, no table); zones with no table at all: 0
- **Repeats:** 7 families in more than 25% of zones, 22 in more than 10%
- **Types:** 12/18 as met, 13/18 with evolutions; missing as met: Normal, Fire, Grass, Ice, Flying, Ghost
- **Climate mismatch:** wetter than p90 0%, drier than p10 93%, hotter than p90 43%, colder than p10 0% (14 pairs)

## Tables per method

Values are min / median / max over every zone and time.

| Method | Tables | Species S | Top share | Pielou J |
|---|---|---|---|---|
| grass | 16 | 5 / 5 / 6 | 0.25 / 0.35 / 0.4 | 0.867 / 0.913 / 0.965 |
| surf | 4 | 3 / 3 / 3 | 0.65 / 0.8 / 0.95 | 0.203 / 0.417 / 0.631 |
| rockSmash | 16 | 2 / 2 / 3 | 0.65 / 0.69 / 0.69 | 0.631 / 0.893 / 0.893 |
| oldRod | 4 | 1 / 1 / 1 | 1 / 1 / 1 | n/a |
| goodRod | 4 | 2 / 2 / 2 | 0.8 / 0.8 / 0.8 | 0.722 / 0.722 / 0.722 |
| superRod | 4 | 3 / 3 / 3 | 0.55 / 0.55 / 0.55 | 0.67 / 0.67 / 0.67 |

## Median S by time of day

| Time | grass | surf | rockSmash | oldRod | goodRod | superRod |
|---|---|---|---|---|---|---|
| Morning | 5 | 3 | 2.5 | 1 | 2 | 3 |
| Day | 5.5 | 3 | 2.5 | 1 | 2 | 3 |
| Evening | 5.5 | 3 | 2.5 | 1 | 2 | 3 |
| Night | 5.5 | 3 | 2 | 1 | 2 | 3 |

## Day and night turnover

Jaccard distance between the family sets of two times, per zone and method (0 same, 1 nothing shared).

- **dayNight:** mean 0.079, median 0 (12 tables)
- **morningDay:** mean 0.014, median 0 (12 tables)
- **dayEvening:** mean 0.028, median 0 (12 tables)

## Repeat rates (share of zones per family)

Spread: 0.25 / 0.25 / 0.75.

| Family | Zones | Share |
|---|---|---|
| dwebble | 3 | 75% |
| baltoy | 2 | 50% |
| espurr | 2 | 50% |
| chingling | 2 | 50% |
| skorupi | 2 | 50% |
| nacli | 2 | 50% |
| beldum | 2 | 50% |
| koffing | 1 | 25% |
| klefki | 1 | 25% |
| timburr | 1 | 25% |
| magnemite | 1 | 25% |
| froakie | 1 | 25% |
| hatenna | 1 | 25% |
| sandile | 1 | 25% |
| sandshrew | 1 | 25% |

## Type coverage by danger tier

_Progression proxy: zone danger terciles (EncounterGen.zoneDangers) until the story order exists._

| Tier | Zones | Danger | Families | Types | Missing |
|---|---|---|---|---|---|
| low | 1 | 0.072–0.072 | 7 | 8 | Normal, Fire, Water, Grass, Electric, Ice, Flying, Ghost, Dragon, Dark |
| mid | 1 | 0.087–0.087 | 5 | 6 | Normal, Fire, Water, Grass, Electric, Ice, Fighting, Flying, Ghost, Dragon, Dark, Fairy |
| high | 2 | 0.103–0.324 | 18 | 10 | Normal, Fire, Grass, Ice, Fighting, Flying, Ghost, Fairy |

## Life history and niche breadth

- **Pioneer / middle / mature families:** 9 / 10 / 3; zone-weighted mean pm 0.383 (pm 0 = pioneer, 1 = mature; bins at 1/3 and 2/3.)

Generalist and specialist, two measures side by side (not merged):

| Measure | Narrow / specialist | Middle | Wide / generalist | No data | Zone-weighted mean |
|---|---|---|---|---|---|
| Habitat labels ≥ 0.1 | 6 | 9 | 7 | 0 | 1.967 labels |
| Heat IQR (°C) | 2 | 5 | 4 | 11 | 6.886 |
| Rain IQR (log10 mm) | 2 | 4 | 5 | 11 | 0.323 |

_Habitat labels weighted ≥ 0.1: 1 specialist, 2 middle, 3+ generalist. Climate: GBIF organism IQRs; narrow/middle/wide by terciles over every family in the roster; none = no organism. Heat terciles 4.3,7.8, rain terciles 0.206,0.281._
