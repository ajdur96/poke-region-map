# Gallery: step2-plan-check

Each scenario is a 3×3 window (centre square named). Audit is read-only; seams inside the window included.

| Scenario | Seed, square | Tileset · role | Problem tiles | Pairs | 2×2 | 3×3 | Layout issues | Fit ms |
|---|---|---|---|---|---|---|---|---|
| cliffs | demo_1.json: 15,5 | petalburg · junction | 39.3% | 3.8% | 16.5% | 41.8% | 22 cliff stub, 1 tall-grass scrap, 23 grass scrap, 2 stairs to nowhere, 1 water speck, 1 sand scrap, 1 bare-ground scrap, 1 town without a town layout | 75 |
| coast | demo_1.json: 12,13 | rustboro · wild | 31.3% | 3.3% | 10.3% | 34.0% | 3 cliff stub, 2 bare-ground scrap, 4 grass scrap, 1 town without a town layout | 24 |
| desert | demo_1.json: 7,13 | mauville · wild | 20.5% | 3.9% | 10.9% | 22.9% | 8 cliff stub, 6 grass scrap, 4 bare-ground scrap, 2 stairs to nowhere, 2 water speck, 1 sea in a desert square | 21 |
| grassland | demo_1.json: 2,11 | petalburg · traverse | 23.2% | 2.4% | 8.3% | 25.6% | 8 cliff stub, 2 bare-ground scrap, 1 grass scrap, 1 town without a town layout | 62 |
| junction | demo_1.json: 14,13 | fortree · junction | 36.0% | 2.8% | 10.3% | 39.2% | 2 cliff stub, 8 grass scrap, 1 stairs to nowhere, 2 bare-ground scrap | 54 |
| mixed | demo_1.json: 15,6 | petalburg · climb | 41.2% | 3.5% | 15.8% | 43.8% | 22 cliff stub, 1 tall-grass scrap, 27 grass scrap, 2 stairs to nowhere, 1 water speck, 1 sand scrap, 1 bare-ground scrap, 1 town without a town layout | 78 |
| mountain | demo_1.json: 6,6 | lavaridge · wild | 18.6% | 2.4% | 6.5% | 20.1% | 2 cliff stub, 4 grass scrap, 1 town without a town layout | 71 |
| river | demo_1.json: 13,13 | fortree · river crossing | 33.0% | 2.6% | 8.4% | 35.7% | 4 grass scrap, 1 cliff stub, 2 bare-ground scrap | 62 |
| sparse | demo_1.json: 8,13 | fallarbor · climb | 27.9% | 4.7% | 15.3% | 30.5% | 16 cliff stub, 12 grass scrap, 5 bare-ground scrap, 5 stairs to nowhere, 2 water speck, 1 sea in a desert square | 57 |
| town | demo_1.json: 16,5 | fallarbor · Rook City | 31.5% | 4.6% | 14.6% | 33.0% | 18 cliff stub, 1 tall-grass scrap, 21 grass scrap, 2 stairs to nowhere, 1 water speck, 1 bare-ground scrap, 2 town without a town layout | 85 |
| wild | demo_1.json: 15,7 | rustboro · wild | 48.2% | 3.0% | 15.9% | 50.9% | 4 cliff stub, 19 grass scrap, 1 stairs to nowhere, 1 town without a town layout | 86 |
| forest | demo_2.json: 7,5 | rustboro · climb | 19.0% | 1.2% | 4.4% | 20.7% | 1 bare-ground scrap, 1 cliff stub | 77 |

## Plan check per fixture (whole region, before tiles)

| Fixture | Result | Problems |
|---|---|---|
| demo_1.json | 2 hard | 2 town-footprint, 1 sea-in-desert, 6 surf-crossing, 8 dropped |
| demo_2.json | 1 hard | 1 town-footprint, 1 sea-in-desert, 1 dropped |
| demo_3.json | 2 hard | 2 town-footprint, 1 sea-in-desert, 2 surf-crossing, 3 dropped |
| demo_4.json | 2 hard | 2 town-footprint, 2 sea-in-desert, 3 surf-crossing, 4 dropped |
| demo_5.json | 1 hard | 1 town-footprint, 2 sea-in-desert, 1 surf-crossing |

Yardstick: a real Emerald route judged against the other Emerald maps has (median) ~4% pairs, ~12% 2×2 and ~38% 3×3 that no other map shares.
Not found in these seeds: none.
Page errors: none
