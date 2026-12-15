# Validation: Cascade (seed 1)

Generator encounters-v0; 93 outdoor zones, 93 with tables; file `data/profiles/Cascade_zones.json`.

## Headline

- **Regional dex:** 423 species (inside 150–500)
- **Families placed:** 198, of which **forms:** 8
- **Diversity:** alpha median 9 families per zone, gamma 198, Whittaker beta 19.652
- **Empty tables:** 7 (method available, no table); zones with no table at all: 0
- **Repeats:** 0 families in more than 25% of zones, 26 in more than 10%
- **Types:** 18/18 as met, 18/18 with evolutions
- **Climate mismatch:** No zone.climateWC in this file: run tools/zones/add_climate.py first.

## Tables per method

Values are min / median / max over every zone and time.

| Method | Tables | Species S | Top share | Pielou J |
|---|---|---|---|---|
| grass | 372 | 3 / 7 / 9 | 0.25 / 0.3 / 0.5 | 0.704 / 0.866 / 0.984 |
| surf | 124 | 1 / 3 / 4 | 0.61 / 0.65 / 1 | 0.303 / 0.631 / 0.965 |
| rockSmash | 36 | 2 / 3 / 3 | 0.64 / 0.65 / 0.69 | 0.631 / 0.631 / 0.943 |
| oldRod | 120 | 1 / 2 / 2 | 0.7 / 0.7 / 1 | 0.881 / 0.881 / 0.881 |
| goodRod | 120 | 2 / 2 / 3 | 0.6 / 0.8 / 0.8 | 0.722 / 0.722 / 0.865 |
| superRod | 120 | 2 / 3 / 4 | 0.41 / 0.575 / 0.99 | 0.081 / 0.634 / 0.99 |

## Median S by time of day

| Time | grass | surf | rockSmash | oldRod | goodRod | superRod |
|---|---|---|---|---|---|---|
| Morning | 7 | 4 | 3 | 2 | 2 | 3 |
| Day | 7 | 4 | 2 | 2 | 2 | 3 |
| Evening | 7 | 4 | 3 | 2 | 2 | 3 |
| Night | 6 | 3 | 3 | 2 | 2 | 3 |

## Day and night turnover

Jaccard distance between the family sets of two times, per zone and method (0 same, 1 nothing shared).

- **dayNight:** mean 0.359, median 0.375 (223 tables)
- **morningDay:** mean 0.054, median 0 (223 tables)
- **dayEvening:** mean 0.116, median 0 (223 tables)

## Repeat rates (share of zones per family)

Spread: 0.011 / 0.043 / 0.237.

| Family | Zones | Share |
|---|---|---|
| toedscool | 22 | 24% |
| foongus | 20 | 22% |
| applin | 15 | 16% |
| heracross | 14 | 15% |
| zigzagoon-galar | 14 | 15% |
| skitty | 14 | 15% |
| natu | 13 | 14% |
| yanma | 13 | 14% |
| pineco | 13 | 14% |
| poltchageist | 13 | 14% |
| komala | 13 | 14% |
| shroomish | 13 | 14% |
| stantler | 13 | 14% |
| slakoth | 13 | 14% |
| blitzle | 12 | 13% |

## Regional forms placed

| Form family | Share of zones |
|---|---|
| zigzagoon-galar | 15% |
| voltorb-hisui | 12% |
| ponyta-galar | 9% |
| grimer-alola | 7% |
| rattata-alola | 7% |
| meowth-alola | 5% |
| tauros-paldea-combat-breed | 2% |
| basculin-white-striped | 1% |

## Type coverage by danger tier

_Progression proxy: zone danger terciles (EncounterGen.zoneDangers) until the story order exists._

| Tier | Zones | Danger | Families | Types | Missing |
|---|---|---|---|---|---|
| low | 31 | 0–0.177 | 144 | 18 | none |
| mid | 31 | 0.177–0.403 | 139 | 18 | none |
| high | 31 | 0.465–0.78 | 149 | 18 | none |

**Battle roles:** Battle roles are not in profilesData.js yet; coverage left blank.

## Life history and niche breadth

- **Pioneer / middle / mature families:** 94 / 72 / 32; zone-weighted mean pm 0.376 (pm 0 = pioneer, 1 = mature; bins at 1/3 and 2/3.)
- **Specialist / middle / generalist families:** 151 / 33 / 14; zone-weighted mean B_A 0.04 (Proxy: Levins' standardized breadth B_A of the basic stage's habitat weights; bins at 0.05 and 0.15 (placeholders).)

## Empty tables

- West Woods II – 3: surf
- West Woods II – 3: fish
- West Woods II – 4: fish
- SR-167 Corridor – 1: surf
- SR-167 Corridor – 1: fish
- I-90 Corridor – 2: surf
- I-90 Corridor – 2: fish
