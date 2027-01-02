# Validation: Synthetic desert pond (seed 1)

Generator encounters-v0; 4 outdoor zones, 4 with tables.

## Headline

- **Regional dex:** 47 species (**outside** 150–500)
- **Families placed:** 19, of which **forms:** 0
- **Diversity:** alpha median 6 families per zone, gamma 19, Whittaker beta 2.714
- **Empty tables:** 0 (method available, no table); zones with no table at all: 0
- **Repeats:** 7 families in more than 25% of zones, 19 in more than 10%
- **Types:** 11/18 as met, 14/18 with evolutions; missing as met: Normal, Fire, Grass, Ice, Flying, Ghost, Fairy
- **Climate mismatch:** wetter than p90 0%, drier than p10 79%, hotter than p90 54%, colder than p10 0% (24 pairs)

## Targets

Climate support median 0.025 (extreme climate: lower grass floor).

| Check | Value | Target | Pass |
|---|---|---|---|
| Regional dex | 47 | 150–500 | **no** |
| Grass S median | 5 | 4–9 (extreme climate) | yes |
| Grass top share median | 0.35 | ≤ 0.45 | yes |
| Grass Pielou J median | 0.896 | ≥ 0.7 | yes |
| Most widespread family | 0.75 | ≤ 0.25 | **no** |
| Types as met | 11 | 18 | **no** |
| Wetter than p90 | 0 | ≤ 0.1 | yes |

## Tables per method

Values are min / median / max over every zone and time.

| Method | Tables | Species S | Top share | Pielou J |
|---|---|---|---|---|
| grass | 16 | 4 / 5 / 6 | 0.3 / 0.35 / 0.35 | 0.797 / 0.896 / 0.971 |
| surf | 4 | 3 / 3 / 3 | 0.65 / 0.8 / 0.95 | 0.203 / 0.417 / 0.631 |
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

- **dayNight:** mean 0.086, median 0 (12 tables)
- **morningDay:** mean 0, median 0 (12 tables)
- **dayEvening:** mean 0.017, median 0 (12 tables)

## Repeat rates (share of zones per family)

Spread: 0.25 / 0.25 / 0.75.

| Family | Zones | Share |
|---|---|---|
| dwebble | 3 | 75% |
| skorupi | 3 | 75% |
| silicobra | 2 | 50% |
| beldum | 2 | 50% |
| bagon | 2 | 50% |
| sandshrew | 2 | 50% |
| espurr | 2 | 50% |
| magnemite | 1 | 25% |
| koffing | 1 | 25% |
| froakie | 1 | 25% |
| crabrawler | 1 | 25% |
| sandile | 1 | 25% |
| tympole | 1 | 25% |
| surskit | 1 | 25% |
| barboach | 1 | 25% |

## Type coverage by danger tier

_Progression proxy: zone danger terciles (EncounterGen.zoneDangers) until the story order exists._

| Tier | Zones | Danger | Families | Types | Missing |
|---|---|---|---|---|---|
| low | 1 | 0.072–0.072 | 7 | 8 | Normal, Fire, Grass, Ice, Flying, Psychic, Ghost, Dragon, Dark, Fairy |
| mid | 1 | 0.087–0.087 | 5 | 7 | Normal, Fire, Water, Grass, Electric, Ice, Fighting, Flying, Ghost, Dark, Fairy |
| high | 2 | 0.103–0.324 | 15 | 10 | Normal, Fire, Grass, Electric, Ice, Flying, Ghost, Fairy |

## Life history and niche breadth

- **Pioneer / middle / mature families:** 8 / 9 / 2; zone-weighted mean pm 0.423 (pm 0 = pioneer, 1 = mature; bins at 1/3 and 2/3.)

Generalist and specialist, two measures side by side (not merged):

| Measure | Narrow / specialist | Middle | Wide / generalist | No data | Zone-weighted mean |
|---|---|---|---|---|---|
| Habitat labels ≥ 0.1 | 4 | 8 | 7 | 0 | 2.143 labels |
| Heat IQR (°C) | 7 | 8 | 2 | 2 | 4.783 |
| Rain IQR (log10 mm) | 3 | 6 | 8 | 2 | 0.35 |

_Habitat labels weighted ≥ 0.1: 1 specialist, 2 middle, 3+ generalist. Climate: GBIF organism IQRs; narrow/middle/wide by terciles over every family in the roster; none = no organism. Heat terciles 4,7.3, rain terciles 0.202,0.281._
