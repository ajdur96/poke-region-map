# Validation: Vatnajökull (seed 1)

Generator encounters-v0; 90 outdoor zones, 90 with tables; file `upload: Vatnaj_kull_zones_climate.json`.

## Headline

- **Regional dex:** 330 species (inside 150–500)
- **Families placed:** 150, of which **forms:** 10
- **Diversity:** alpha median 9 families per zone, gamma 150, Whittaker beta 15.553
- **Empty tables:** 2 (method available, no table); zones with no table at all: 0
- **Repeats:** 2 families in more than 25% of zones, 33 in more than 10%
- **Types:** 18/18 as met, 18/18 with evolutions
- **Climate mismatch:** wetter than p90 37%, drier than p10 3%, hotter than p90 3%, colder than p10 84% (559 pairs)
- **Sea temperature mismatch:** warmer than p90 14%, colder than p10 35% (102 pairs)

## Tables per method

Values are min / median / max over every zone and time.

| Method | Tables | Species S | Top share | Pielou J |
|---|---|---|---|---|
| grass | 356 | 1 / 6 / 9 | 0.25 / 0.35 / 1 | 0.716 / 0.867 / 0.995 |
| surf | 206 | 1 / 3 / 4 | 0.61 / 0.65 / 1 | 0.203 / 0.631 / 0.965 |
| rockSmash | 128 | 2 / 3 / 4 | 0.65 / 0.65 / 0.9 | 0.303 / 0.631 / 0.893 |
| oldRod | 208 | 1 / 1 / 2 | 0.7 / 1 / 1 | 0.881 / 0.881 / 0.881 |
| goodRod | 208 | 1 / 2 / 3 | 0.6 / 0.8 / 1 | 0.722 / 0.722 / 0.865 |
| superRod | 208 | 1 / 3 / 4 | 0.55 / 0.8 / 1 | 0.081 / 0.67 / 0.99 |

## Median S by time of day

| Time | grass | surf | rockSmash | oldRod | goodRod | superRod |
|---|---|---|---|---|---|---|
| Morning | 6 | 3 | 3 | 1 | 2 | 3 |
| Day | 6 | 3 | 3 | 1 | 2 | 3 |
| Evening | 6 | 3 | 3 | 1 | 2 | 3 |
| Night | 4 | 2 | 3 | 1 | 2 | 2 |

## Day and night turnover

Jaccard distance between the family sets of two times, per zone and method (0 same, 1 nothing shared).

- **dayNight:** mean 0.319, median 0.333 (329 tables)
- **morningDay:** mean 0.012, median 0 (329 tables)
- **dayEvening:** mean 0.034, median 0 (329 tables)

## Repeat rates (share of zones per family)

Spread: 0.011 / 0.05 / 0.289.

| Family | Zones | Share |
|---|---|---|
| zangoose | 26 | 29% |
| seel | 23 | 26% |
| tympole | 22 | 24% |
| piplup | 20 | 22% |
| oshawott | 20 | 22% |
| electrike | 18 | 20% |
| beldum | 18 | 20% |
| tauros-paldea-combat-breed | 17 | 19% |
| magnemite | 17 | 19% |
| solosis | 14 | 16% |
| shuckle | 14 | 16% |
| nidoran-m | 14 | 16% |
| tangela | 14 | 16% |
| morpeko | 14 | 16% |
| golett | 13 | 14% |

## Regional forms placed

| Form family | Share of zones |
|---|---|
| tauros-paldea-combat-breed | 19% |
| voltorb-hisui | 8% |
| sandshrew-alola | 7% |
| geodude-alola | 4% |
| basculin-white-striped | 4% |
| darumaka-galar | 3% |
| vulpix-alola | 3% |
| growlithe-hisui | 2% |
| sneasel-hisui | 2% |
| corsola-galar | 1% |

## Type coverage by danger tier

_Progression proxy: zone danger terciles (EncounterGen.zoneDangers) until the story order exists._

| Tier | Zones | Danger | Families | Types | Missing |
|---|---|---|---|---|---|
| low | 30 | 0–0.302 | 115 | 18 | none |
| mid | 30 | 0.329–0.49 | 108 | 18 | none |
| high | 30 | 0.497–0.818 | 92 | 18 | none |

## Life history and niche breadth

- **Pioneer / middle / mature families:** 55 / 68 / 27; zone-weighted mean pm 0.417 (pm 0 = pioneer, 1 = mature; bins at 1/3 and 2/3.)

Generalist and specialist, two measures side by side (not merged):

| Measure | Narrow / specialist | Middle | Wide / generalist | No data | Zone-weighted mean |
|---|---|---|---|---|---|
| Habitat labels ≥ 0.1 | 50 | 57 | 43 | 0 | 2.16 labels |
| Heat IQR (°C) | 27 | 29 | 37 | 57 | 7.143 |
| Rain IQR (log10 mm) | 32 | 32 | 29 | 57 | 0.265 |

_Habitat labels weighted ≥ 0.1: 1 specialist, 2 middle, 3+ generalist. Climate: GBIF organism IQRs; narrow/middle/wide by terciles over every family in the roster; none = no organism. Heat terciles 4.3,7.8, rain terciles 0.206,0.281._

## Empty tables

- Greenland Sea Coast West – 1: surf
- Greenland Sea Coast West – 1: fish
