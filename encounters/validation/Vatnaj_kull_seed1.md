# Validation: Vatnajökull (seed 1)

Generator encounters-v0; 90 outdoor zones, 90 with tables; file `upload: Vatnaj_kull_zones_climate.json`.

## Headline

- **Regional dex:** 323 species (inside 150–500)
- **Families placed:** 144, of which **forms:** 9
- **Diversity:** alpha median 9 families per zone, gamma 144, Whittaker beta 16.615
- **Empty tables:** 0 (method available, no table); zones with no table at all: 0
- **Repeats:** 0 families in more than 25% of zones, 25 in more than 10%
- **Types:** 18/18 as met, 18/18 with evolutions
- **Climate mismatch:** wetter than p90 39%, drier than p10 2%, hotter than p90 4%, colder than p10 84% (507 pairs)
- **Sea temperature mismatch:** warmer than p90 13%, colder than p10 35% (94 pairs)

## Targets

Climate support median 0.03 (extreme climate: lower grass floor).

| Check | Value | Target | Pass |
|---|---|---|---|
| Regional dex | 323 | 150–500 | yes |
| Grass S median | 5 | 4–9 (extreme climate) | yes |
| Grass top share median | 0.39 | ≤ 0.45 | yes |
| Grass Pielou J median | 0.892 | ≥ 0.7 | yes |
| Most widespread family | 0.244 | ≤ 0.25 | yes |
| Types as met | 18 | 18 | yes |
| Wetter than p90 | 0.391 | ≤ 0.1 | **no** |

## Tables per method

Values are min / median / max over every zone and time.

| Method | Tables | Species S | Top share | Pielou J |
|---|---|---|---|---|
| grass | 356 | 1 / 5 / 7 | 0.25 / 0.39 / 1 | 0.753 / 0.892 / 0.999 |
| surf | 212 | 1 / 3 / 3 | 0.61 / 0.65 / 1 | 0.203 / 0.631 / 0.965 |
| rockSmash | 128 | 2 / 3 / 3 | 0.65 / 0.65 / 0.95 | 0.203 / 0.631 / 0.893 |
| oldRod | 210 | 1 / 1 / 1 | 1 / 1 / 1 | n/a |
| goodRod | 210 | 1 / 2 / 2 | 0.8 / 0.8 / 1 | 0.722 / 0.722 / 0.722 |
| superRod | 210 | 1 / 2 / 3 | 0.55 / 0.59 / 1 | 0.081 / 0.67 / 0.99 |

## Median S by time of day

| Time | grass | surf | rockSmash | oldRod | goodRod | superRod |
|---|---|---|---|---|---|---|
| Morning | 5 | 3 | 3 | 1 | 2 | 3 |
| Day | 5 | 3 | 3 | 1 | 2 | 3 |
| Evening | 5 | 3 | 3 | 1 | 2 | 3 |
| Night | 4 | 2 | 3 | 1 | 2 | 2 |

## Day and night turnover

Jaccard distance between the family sets of two times, per zone and method (0 same, 1 nothing shared).

- **dayNight:** mean 0.308, median 0.333 (333 tables)
- **morningDay:** mean 0.005, median 0 (333 tables)
- **dayEvening:** mean 0.023, median 0 (333 tables)

## Repeat rates (share of zones per family)

Spread: 0.011 / 0.044 / 0.244.

| Family | Zones | Share |
|---|---|---|
| tympole | 22 | 24% |
| zangoose | 22 | 24% |
| seel | 20 | 22% |
| piplup | 19 | 21% |
| oshawott | 17 | 19% |
| electrike | 16 | 18% |
| beldum | 16 | 18% |
| magnemite | 16 | 18% |
| tauros-paldea-combat-breed | 15 | 17% |
| morpeko | 14 | 16% |
| hoppip | 13 | 14% |
| nidoran-m | 13 | 14% |
| fletchling | 12 | 13% |
| golett | 12 | 13% |
| shuckle | 12 | 13% |

## Regional forms placed

| Form family | Share of zones |
|---|---|
| tauros-paldea-combat-breed | 17% |
| sandshrew-alola | 7% |
| geodude-alola | 4% |
| voltorb-hisui | 4% |
| darumaka-galar | 3% |
| basculin-white-striped | 3% |
| vulpix-alola | 2% |
| sneasel-hisui | 2% |
| growlithe-hisui | 1% |

## Type coverage by danger tier

_Progression proxy: zone danger terciles (EncounterGen.zoneDangers) until the story order exists._

| Tier | Zones | Danger | Families | Types | Missing |
|---|---|---|---|---|---|
| low | 30 | 0–0.302 | 106 | 18 | none |
| mid | 30 | 0.329–0.49 | 104 | 18 | none |
| high | 30 | 0.497–0.818 | 89 | 18 | none |

## Life history and niche breadth

- **Pioneer / middle / mature families:** 49 / 69 / 26; zone-weighted mean pm 0.424 (pm 0 = pioneer, 1 = mature; bins at 1/3 and 2/3.)

Generalist and specialist, two measures side by side (not merged):

| Measure | Narrow / specialist | Middle | Wide / generalist | No data | Zone-weighted mean |
|---|---|---|---|---|---|
| Habitat labels ≥ 0.1 | 47 | 56 | 41 | 0 | 2.162 labels |
| Heat IQR (°C) | 27 | 28 | 33 | 56 | 7.191 |
| Rain IQR (log10 mm) | 30 | 30 | 28 | 56 | 0.264 |

_Habitat labels weighted ≥ 0.1: 1 specialist, 2 middle, 3+ generalist. Climate: GBIF organism IQRs; narrow/middle/wide by terciles over every family in the roster; none = no organism. Heat terciles 4.3,7.8, rain terciles 0.206,0.281._
