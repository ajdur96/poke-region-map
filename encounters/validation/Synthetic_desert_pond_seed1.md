# Validation: Synthetic desert pond (seed 1)

Generator encounters-v0; 4 outdoor zones, 4 with tables.

## Headline

- **Regional dex:** 44 species (**outside** 150–500)
- **Families placed:** 18, of which **forms:** 0
- **Diversity:** alpha median 7 families per zone, gamma 18, Whittaker beta 2.667
- **Empty tables:** 2 (method available, no table); zones with no table at all: 0
- **Repeats:** 8 families in more than 25% of zones, 18 in more than 10%
- **Types:** 11/18 as met, 12/18 with evolutions; missing as met: Normal, Fire, Water, Grass, Ice, Flying, Ghost
- **Climate mismatch:** wetter than p90 0%, drier than p10 90%, hotter than p90 40%, colder than p10 0% (10 pairs)

## Tables per method

Values are min / median / max over every zone and time.

| Method | Tables | Species S | Top share | Pielou J |
|---|---|---|---|---|
| grass | 16 | 5 / 5 / 7 | 0.25 / 0.375 / 0.4 | 0.768 / 0.913 / 0.952 |
| surf | 0 | n/a | n/a | n/a |
| rockSmash | 16 | 2 / 2 / 3 | 0.65 / 0.69 / 0.69 | 0.631 / 0.893 / 0.893 |
| oldRod | 0 | n/a | n/a | n/a |
| goodRod | 0 | n/a | n/a | n/a |
| superRod | 0 | n/a | n/a | n/a |

## Median S by time of day

| Time | grass | surf | rockSmash | oldRod | goodRod | superRod |
|---|---|---|---|---|---|---|
| Morning | 5 | n/a | 2.5 | n/a | n/a | n/a |
| Day | 5.5 | n/a | 2.5 | n/a | n/a | n/a |
| Evening | 5.5 | n/a | 2.5 | n/a | n/a | n/a |
| Night | 5.5 | n/a | 2 | n/a | n/a | n/a |

## Day and night turnover

Jaccard distance between the family sets of two times, per zone and method (0 same, 1 nothing shared).

- **dayNight:** mean 0.101, median 0.071 (8 tables)
- **morningDay:** mean 0.021, median 0 (8 tables)
- **dayEvening:** mean 0.06, median 0 (8 tables)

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
| bagon | 2 | 50% |
| koffing | 1 | 25% |
| klefki | 1 | 25% |
| timburr | 1 | 25% |
| magnemite | 1 | 25% |
| hatenna | 1 | 25% |
| sandile | 1 | 25% |
| nosepass | 1 | 25% |

## Type coverage by danger tier

_Progression proxy: zone danger terciles (EncounterGen.zoneDangers) until the story order exists._

| Tier | Zones | Danger | Families | Types | Missing |
|---|---|---|---|---|---|
| low | 1 | 0.072–0.072 | 7 | 8 | Normal, Fire, Water, Grass, Electric, Ice, Flying, Ghost, Dragon, Dark |
| mid | 1 | 0.087–0.087 | 5 | 6 | Normal, Fire, Water, Grass, Electric, Ice, Fighting, Flying, Ghost, Dragon, Dark, Fairy |
| high | 2 | 0.103–0.324 | 14 | 9 | Normal, Fire, Water, Grass, Ice, Fighting, Flying, Ghost, Fairy |

## Life history and niche breadth

- **Pioneer / middle / mature families:** 6 / 9 / 3; zone-weighted mean pm 0.426 (pm 0 = pioneer, 1 = mature; bins at 1/3 and 2/3.)

Generalist and specialist, two measures side by side (not merged):

| Measure | Narrow / specialist | Middle | Wide / generalist | No data | Zone-weighted mean |
|---|---|---|---|---|---|
| Habitat labels ≥ 0.1 | 6 | 9 | 3 | 0 | 1.778 labels |
| Heat IQR (°C) | 2 | 2 | 2 | 12 | 6.23 |
| Rain IQR (log10 mm) | 0 | 3 | 3 | 12 | 0.346 |

_Habitat labels weighted ≥ 0.1: 1 specialist, 2 middle, 3+ generalist. Climate: GBIF organism IQRs; narrow/middle/wide by terciles over every family in the roster; none = no organism. Heat terciles 4.3,7.8, rain terciles 0.206,0.281._

## Empty tables

- Dune Route 2: surf
- Dune Route 2: fish
