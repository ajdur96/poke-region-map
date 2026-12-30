# Validation: Vatnajökull (seed 1)

Generator encounters-v0; 90 outdoor zones, 90 with tables; file `upload: `.

## Headline

- **Regional dex:** 319 species (inside 150–500)
- **Families placed:** 144, of which **forms:** 9
- **Diversity:** alpha median 9 families per zone, gamma 144, Whittaker beta 16.853
- **Empty tables:** 0 (method available, no table); zones with no table at all: 0
- **Repeats:** 1 families in more than 25% of zones, 29 in more than 10%
- **Types:** 18/18 as met, 18/18 with evolutions
- **Climate mismatch:** wetter than p90 38%, drier than p10 3%, hotter than p90 3%, colder than p10 79% (620 pairs)
- **Sea temperature mismatch:** warmer than p90 21%, colder than p10 24% (102 pairs)

## Targets

Climate support median 0.04 (extreme climate: lower grass floor).

| Check | Value | Target | Pass |
|---|---|---|---|
| Regional dex | 319 | 150–500 | yes |
| Grass S median | 5 | 4–9 (extreme climate) | yes |
| Grass top share median | 0.35 | ≤ 0.45 | yes |
| Grass Pielou J median | 0.906 | ≥ 0.7 | yes |
| Most widespread family | 0.267 | ≤ 0.25 | **no** |
| Types as met | 18 | 18 | yes |
| Wetter than p90 | 0.376 | ≤ 0.1 | **no** |

## Tables per method

Values are min / median / max over every zone and time.

| Method | Tables | Species S | Top share | Pielou J |
|---|---|---|---|---|
| grass | 356 | 1 / 5 / 7 | 0.25 / 0.35 / 1 | 0.68 / 0.906 / 1 |
| surf | 212 | 1 / 2 / 3 | 0.61 / 0.69 / 1 | 0.203 / 0.631 / 0.965 |
| rockSmash | 128 | 2 / 3 / 3 | 0.65 / 0.65 / 0.95 | 0.203 / 0.631 / 0.893 |
| oldRod | 212 | 1 / 1 / 2 | 0.7 / 1 / 1 | 0.881 / 0.881 / 0.881 |
| goodRod | 212 | 1 / 2 / 2 | 0.8 / 0.8 / 1 | 0.722 / 0.722 / 0.722 |
| superRod | 212 | 1 / 2 / 3 | 0.55 / 0.59 / 1 | 0.081 / 0.67 / 0.99 |

## Median S by time of day

| Time | grass | surf | rockSmash | oldRod | goodRod | superRod |
|---|---|---|---|---|---|---|
| Morning | 5 | 3 | 3 | 1 | 2 | 3 |
| Day | 5 | 3 | 3 | 1 | 2 | 3 |
| Evening | 5 | 3 | 3 | 1 | 2 | 3 |
| Night | 4 | 1 | 3 | 1 | 2 | 2 |

## Day and night turnover

Jaccard distance between the family sets of two times, per zone and method (0 same, 1 nothing shared).

- **dayNight:** mean 0.347, median 0.333 (333 tables)
- **morningDay:** mean 0.014, median 0 (333 tables)
- **dayEvening:** mean 0.033, median 0 (333 tables)

## Repeat rates (share of zones per family)

Spread: 0.011 / 0.044 / 0.267.

| Family | Zones | Share |
|---|---|---|
| seel | 24 | 27% |
| tympole | 20 | 22% |
| zangoose | 19 | 21% |
| magnemite | 19 | 21% |
| beldum | 17 | 19% |
| tauros-paldea-combat-breed | 17 | 19% |
| piplup | 16 | 18% |
| oshawott | 16 | 18% |
| electrike | 14 | 16% |
| hatenna | 14 | 16% |
| nidoran-m | 14 | 16% |
| shuckle | 13 | 14% |
| morpeko | 13 | 14% |
| nidoran-f | 12 | 13% |
| cyndaquil | 12 | 13% |

## Regional forms placed

| Form family | Share of zones |
|---|---|
| tauros-paldea-combat-breed | 19% |
| voltorb-hisui | 11% |
| sandshrew-alola | 6% |
| geodude-alola | 4% |
| darumaka-galar | 4% |
| vulpix-alola | 2% |
| basculin-white-striped | 2% |
| growlithe-hisui | 1% |
| sneasel-hisui | 1% |

## Type coverage by danger tier

_Progression proxy: zone danger terciles (EncounterGen.zoneDangers) until the story order exists._

| Tier | Zones | Danger | Families | Types | Missing |
|---|---|---|---|---|---|
| low | 30 | 0–0.302 | 105 | 18 | none |
| mid | 30 | 0.329–0.49 | 102 | 18 | none |
| high | 30 | 0.497–0.818 | 89 | 18 | none |

## Life history and niche breadth

- **Pioneer / middle / mature families:** 52 / 66 / 26; zone-weighted mean pm 0.425 (pm 0 = pioneer, 1 = mature; bins at 1/3 and 2/3.)

Generalist and specialist, two measures side by side (not merged):

| Measure | Narrow / specialist | Middle | Wide / generalist | No data | Zone-weighted mean |
|---|---|---|---|---|---|
| Habitat labels ≥ 0.1 | 49 | 55 | 40 | 0 | 2.117 labels |
| Heat IQR (°C) | 25 | 48 | 40 | 31 | 6.671 |
| Rain IQR (log10 mm) | 36 | 39 | 38 | 31 | 0.271 |

_Habitat labels weighted ≥ 0.1: 1 specialist, 2 middle, 3+ generalist. Climate: GBIF organism IQRs; narrow/middle/wide by terciles over every family in the roster; none = no organism. Heat terciles 4,7.3, rain terciles 0.202,0.281._
