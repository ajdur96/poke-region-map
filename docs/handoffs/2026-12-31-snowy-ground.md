# Snowy ground handoff, 2026-12-31

## 1. What changed
- Routes, towns, hills and deep forests can lie under snow (OW-12), in Emerald Slide's colours. `overworld/solver/snow.js` gives cold squares a level, 3 for deep; `fromPlan.js` calls it with the region's temperatures. The squares are solved as before.
- `engine/peakSnow` now holds this too: three more primary tilesets, General with its greens changed as the palettes load, secondaries included. Walking into a square with another level reloads General's colours, which the engine never did between connected maps.
- New fixture and package `snow`: green ground, two squares of thinner snow (one with a town), deep snow, and a forest under it. CI builds and walks it in `build-tasks`. `build-caves` was at 29 of its 30 minutes, so its limit is 45 now.
- Peaks keep the colours they had.

## 2. For Hub
- **Claude's choices, open to change:** the limit of 0 °C, thinning over two squares, no shade weather in snowy forests, no falling snow.

## 3. Next
- Roofs with snow, falling snow, and frozen ponds, if wanted. The land cover's own snow and ice share isn't in the Forge's export; only temperature decides.
