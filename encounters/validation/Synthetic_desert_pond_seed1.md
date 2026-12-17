# Validation: Synthetic desert pond (seed 1)

Generator encounters-v0; 4 outdoor zones, 4 with tables.

## Headline

- **Regional dex:** 56 species (**outside** 150–500)
- **Families placed:** 23, of which **forms:** 0
- **Diversity:** alpha median 7.5 families per zone, gamma 23, Whittaker beta 2.875
- **Empty tables:** 0 (method available, no table); zones with no table at all: 0
- **Repeats:** 8 families in more than 25% of zones, 23 in more than 10%
- **Types:** 14/18 as met, 15/18 with evolutions; missing as met: Normal, Ice, Flying, Fairy
- **Climate mismatch:** wetter than p90 0%, drier than p10 89%, hotter than p90 39%, colder than p10 0% (18 pairs)

## Tables per method

Values are min / median / max over every zone and time.

| Method | Tables | Species S | Top share | Pielou J |
|---|---|---|---|---|
| grass | 16 | 4 / 5 / 7 | 0.35 / 0.35 / 0.4 | 0.703 / 0.865 / 0.945 |
| surf | 4 | 3 / 3 / 3 | 0.65 / 0.65 / 0.65 | 0.631 / 0.667 / 0.703 |
| rockSmash | 16 | 2 / 2 / 3 | 0.65 / 0.69 / 0.69 | 0.631 / 0.893 / 0.893 |
| oldRod | 4 | 1 / 1 / 1 | 1 / 1 / 1 | n/a |
| goodRod | 4 | 2 / 2 / 2 | 0.8 / 0.8 / 0.8 | 0.722 / 0.722 / 0.722 |
| superRod | 4 | 3 / 3 / 3 | 0.55 / 0.55 / 0.55 | 0.67 / 0.67 / 0.67 |

## Median S by time of day

| Time | grass | surf | rockSmash | oldRod | goodRod | superRod |
|---|---|---|---|---|---|---|
| Morning | 5.5 | 3 | 2.5 | 1 | 2 | 3 |
| Day | 5.5 | 3 | 2.5 | 1 | 2 | 3 |
| Evening | 5.5 | 3 | 2.5 | 1 | 2 | 3 |
| Night | 5 | 3 | 2 | 1 | 2 | 3 |

## Day and night turnover

Jaccard distance between the family sets of two times, per zone and method (0 same, 1 nothing shared).

- **dayNight:** mean 0.157, median 0 (12 tables)
- **morningDay:** mean 0, median 0 (12 tables)
- **dayEvening:** mean 0.052, median 0 (12 tables)

## Repeat rates (share of zones per family)

Spread: 0.25 / 0.25 / 0.75.

| Family | Zones | Share |
|---|---|---|
| dwebble | 3 | 75% |
| beldum | 2 | 50% |
| espurr | 2 | 50% |
| bagon | 2 | 50% |
| silicobra | 2 | 50% |
| baltoy | 2 | 50% |
| skorupi | 2 | 50% |
| timburr | 2 | 50% |
| darumaka | 1 | 25% |
| chingling | 1 | 25% |
| sandshrew | 1 | 25% |
| elgyem | 1 | 25% |
| froakie | 1 | 25% |
| nosepass | 1 | 25% |
| sandile | 1 | 25% |

## Type coverage by danger tier

_Progression proxy: zone danger terciles (EncounterGen.zoneDangers) until the story order exists._

| Tier | Zones | Danger | Families | Types | Missing |
|---|---|---|---|---|---|
| low | 1 | 0.072–0.072 | 9 | 7 | Normal, Water, Grass, Electric, Ice, Fighting, Poison, Flying, Ghost, Dark, Fairy |
| mid | 1 | 0.087–0.087 | 5 | 7 | Normal, Fire, Grass, Electric, Ice, Fighting, Flying, Ghost, Dragon, Dark, Fairy |
| high | 2 | 0.103–0.324 | 17 | 14 | Normal, Ice, Flying, Fairy |

## Life history and niche breadth

- **Pioneer / middle / mature families:** 9 / 12 / 2; zone-weighted mean pm 0.429 (pm 0 = pioneer, 1 = mature; bins at 1/3 and 2/3.)

Generalist and specialist, two measures side by side (not merged):

| Measure | Narrow / specialist | Middle | Wide / generalist | No data | Zone-weighted mean |
|---|---|---|---|---|---|
| Habitat labels ≥ 0.1 | 6 | 9 | 8 | 0 | 2.063 labels |
| Heat IQR (°C) | 3 | 6 | 4 | 10 | 6.394 |
| Rain IQR (log10 mm) | 2 | 5 | 6 | 10 | 0.327 |

_Habitat labels weighted ≥ 0.1: 1 specialist, 2 middle, 3+ generalist. Climate: GBIF organism IQRs; narrow/middle/wide by terciles over every family in the roster; none = no organism. Heat terciles 4.3,7.8, rain terciles 0.206,0.281._
