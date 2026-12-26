# Overworld handoff, 2026-12-24 (cities of several squares)

## 1. Phase, branch, PR, account
O8a, towns of more than one square. Branch `claude/project-thread-thy99g`, Account A.
- `overworld/solver/cityPlan.js` (new): the district and houses each square brings to its city, and a park's pond.
- `overworld/solver/cityLay.js` (new): lays a whole city on one canvas, then cuts it into squares.
- `fromPlan.js` takes `plan.cities` and `plan.trees` in place of `plan.towns`, and connects the squares that meet at a city's middle; `solver.js` (`cityTopos`) hands each square its cut; `open.js` keeps the city's own open ground.
- `testCity.js`, fixture `cities`.

## 2. Decisions logged
overworld › Cities of several squares.

## 3. For Hub
None.

## 4. Questions for the owner
Do Rosslyn and Arlington look right before Washington, D.C. (6 squares) is built?

## 5. Next step
D.C., Crystal City and Seven Corners, then city buildings, Rustboro's first.

## 6. Sessions spent
1.

## Same day, second part: fewer houses and a paved look

- Houses: 3 in a town of two squares, 4 in a city of four, 5 in one of six (`cityPlan.js`). Offices, towers without a door and fountains take the space.
- A city with a gym is paved: `cityPaint.js` lays Rustboro's paving round streets and buildings, `buildSolverRules.py` (`pavedCity`) cuts the pieces, and `rules-rustboro.json` carries them under `paved`. Towns keep Petalburg's look.
- `cityFill.js` fills the core (ponds, trees, gardens) and sets the overgrown lots outside it. `cityLay.js` marks `core`; `solver.js` lets tall grass grow outside it, and `open.js` gives city squares a share of their own (`SHARE.city`).
- `regionViewTest.py` knows the fountain's two frames.
- `cityLay.js` remembers which ground is free. Before, it asked again for every layout, and laying a paved city took three times as long.
- The owner approved the pictures and the `paved-city` pairs, 2026-12-25. Next: a different look for the next city, cities of 3 and 6 on the real map, rooms behind the doors.

## 2026-12-25: parks instead of wilderness

- `cityParks.js` holds the 28 park drawings, the patterns of tall grass and the fillings of the fenced gardens. A new park is a few lines of text there; `testParks.js` checks every pair of tiles, that all of it can be walked and that no two are alike.
- `cityLay.js` places them (`placeParks`) and runs a park's path on to a street; `solver.js` plants the open ground beside them (`plantBlocks`) and keeps lone flowers, boulders and signposts out of a city.
- A drawing's tiles are set in the state of a structure's cell (`laid` in `townKit`). In the plain state two flowers side by side are no legal pair, which made seams fail and be solved again.
- A plain square diagonally across from a paved city now gets the city's tileset too (`runPair.js`, `gates.js`). The view test found three brick tiles of the wrong tileset at a corner east of Arlington; the edge rule only looked at squares side by side.
- A city solved apart from the others needs their parks in `fx.parks`, or two of them may show the same one.

## 2026-12-26: all of Arlington in one go

- Solved with seed 720512 from the Forge's export with real streams: 16 towns, 5 of them larger than one square, 22 landmarks, relief and raised bridges. It takes about six minutes. The plan and the result are not in the repo.
- Fixes: `fromPlan.js` (causeway and corners), `cityLay.js` (a way in along the line where the city's own tiles begin), `town.js` (streets back up beside a house, only for a town with no house otherwise), `cityParks.js` (one garden touched its fence). Each has a test that fails without it.
- `solvedRegion.py` spreads maps over several map groups (`inGroups`, `testSolvedRegion.py`).
- `regionWalkTest.py` knows a forest whose second door is on its last floor. `regionViewTest.py` knows the boulders the player's reflection shows on.
