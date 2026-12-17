# Validation: Page (seed 1)

Generator encounters-v0; 101 outdoor zones, 101 with tables; file `upload: Page_zones_climate.json`.

## Headline

- **Regional dex:** 241 species (inside 150–500)
- **Families placed:** 106, of which **forms:** 7
- **Diversity:** alpha median 9 families per zone, gamma 106, Whittaker beta 13.088
- **Empty tables:** 28 (method available, no table); zones with no table at all: 0
- **Repeats:** 5 families in more than 25% of zones, 28 in more than 10%
- **Types:** 17/18 as met, 17/18 with evolutions; missing as met: Ice
- **Climate mismatch:** wetter than p90 2%, drier than p10 88%, hotter than p90 1%, colder than p10 24% (439 pairs)

## Tables per method

Values are min / median / max over every zone and time.

| Method | Tables | Species S | Top share | Pielou J |
|---|---|---|---|---|
| grass | 384 | 1 / 5 / 8 | 0.25 / 0.35 / 1 | 0.683 / 0.91 / 1 |
| surf | 28 | 1 / 1 / 3 | 0.65 / 1 / 1 | 0.203 / 0.479 / 0.631 |
| rockSmash | 404 | 1 / 3 / 3 | 0.61 / 0.65 / 1 | 0.203 / 0.631 / 0.965 |
| oldRod | 28 | 1 / 1 / 1 | 1 / 1 / 1 | n/a |
| goodRod | 28 | 1 / 1 / 2 | 0.8 / 1 / 1 | 0.722 / 0.722 / 0.722 |
| superRod | 28 | 1 / 1 / 3 | 0.55 / 1 / 1 | 0.203 / 0.977 / 0.99 |

## Median S by time of day

| Time | grass | surf | rockSmash | oldRod | goodRod | superRod |
|---|---|---|---|---|---|---|
| Morning | 5 | 1 | 3 | 1 | 1 | 1 |
| Day | 5 | 1 | 3 | 1 | 1 | 1 |
| Evening | 6 | 1 | 3 | 1 | 1 | 1 |
| Night | 4 | 1 | 2 | 1 | 1 | 1 |

## Day and night turnover

Jaccard distance between the family sets of two times, per zone and method (0 same, 1 nothing shared).

- **dayNight:** mean 0.307, median 0.333 (225 tables)
- **morningDay:** mean 0.036, median 0 (225 tables)
- **dayEvening:** mean 0.063, median 0 (225 tables)

## Repeat rates (share of zones per family)

Spread: 0.01 / 0.05 / 0.337.

| Family | Zones | Share |
|---|---|---|
| baltoy | 34 | 34% |
| dwebble | 31 | 31% |
| magnemite | 30 | 30% |
| beldum | 29 | 29% |
| nacli | 27 | 27% |
| geodude | 22 | 22% |
| bagon | 22 | 22% |
| skorupi | 21 | 21% |
| hatenna | 19 | 19% |
| espurr | 18 | 18% |
| froakie | 18 | 18% |
| nosepass | 17 | 17% |
| chingling | 17 | 17% |
| shuckle | 16 | 16% |
| timburr | 16 | 16% |

## Regional forms placed

| Form family | Share of zones |
|---|---|
| corsola-galar | 6% |
| growlithe-hisui | 6% |
| yamask-galar | 4% |
| voltorb-hisui | 2% |
| grimer-alola | 1% |
| ponyta-galar | 1% |
| zigzagoon-galar | 1% |

## Type coverage by danger tier

_Progression proxy: zone danger terciles (EncounterGen.zoneDangers) until the story order exists._

| Tier | Zones | Danger | Families | Types | Missing |
|---|---|---|---|---|---|
| low | 33 | 0.032–0.282 | 68 | 17 | Ice |
| mid | 34 | 0.282–0.588 | 80 | 17 | Ice |
| high | 34 | 0.588–1 | 84 | 16 | Ice, Fairy |

## Life history and niche breadth

- **Pioneer / middle / mature families:** 39 / 51 / 16; zone-weighted mean pm 0.451 (pm 0 = pioneer, 1 = mature; bins at 1/3 and 2/3.)

Generalist and specialist, two measures side by side (not merged):

| Measure | Narrow / specialist | Middle | Wide / generalist | No data | Zone-weighted mean |
|---|---|---|---|---|---|
| Habitat labels ≥ 0.1 | 37 | 41 | 28 | 0 | 1.996 labels |
| Heat IQR (°C) | 14 | 20 | 27 | 45 | 7.236 |
| Rain IQR (log10 mm) | 14 | 18 | 29 | 45 | 0.312 |

_Habitat labels weighted ≥ 0.1: 1 specialist, 2 middle, 3+ generalist. Climate: GBIF organism IQRs; narrow/middle/wide by terciles over every family in the roster; none = no organism. Heat terciles 4.3,7.8, rain terciles 0.206,0.281._

## Empty tables

- Glen Canyon National Recreation Area: surf
- Glen Canyon National Recreation Area: fish
- Billie Flat Top: surf
- Billie Flat Top: fish
- Piute Bay: surf
- Piute Bay: fish
- West Desert – 1: surf
- West Desert – 1: fish
- West Desert – 2: surf
- West Desert – 2: fish
- West Desert – 3: surf
- West Desert – 3: fish
- West Desert V: surf
- West Desert V: fish
- Lake Powell Crossing West – 2: surf
- Lake Powell Crossing West – 2: fish
- Lake Powell Crossing West – 3: surf
- Lake Powell Crossing West – 3: fish
- Lake Powell Crossing West – 5: surf
- Lake Powell Crossing West – 5: fish
- Lake Powell Shore – 4: surf
- Lake Powell Shore – 4: fish
- Lake Powell Crossing Central – 4: surf
- Lake Powell Crossing Central – 4: fish
- East Desert VI – 3: surf
- East Desert VI – 3: fish
- Lake Powell Crossing – 2: surf
- Lake Powell Crossing – 2: fish
