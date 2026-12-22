# Overworld tools (O4 onward)

| File | What it does |
|---|---|
| `buildMetatileKb.py` | O4 metatile knowledge base from the pinned engine → `overworld/metatileKb.json`: tileset attributes (behaviour, layer), primary/secondary pairings, east and south adjacency per tileset context (west and north are the reverse), seam adjacency across vanilla connections, the collision and elevation each metatile carries in vanilla maps, rigid multi-tile pieces and named edge sets. Standard library only. |
| `edgeSets.py` | Finds fills (plain, and 2×2 periodic ones like the forest) and the edge sets between pairs of fills, and names each set's scheme: 16-tile, 47-tile or rule-based. Its docstring gives the method and thresholds; the KB repeats them under `edgeSets.params`. |
| `edgeSetSheet.py` | Review sheet of the edge sets in real art (Pillow). |
| `measureForestSecondaries.py` | OW-10 numbers for the forest and mangrove rows: tree share, own-art share and wet-tree share per vanilla Emerald route and per secondary → `overworld/forestSecondaries.json`. Needs Pillow (uses the existing route classifier). |
| `measureRouteCover.py` | O5 input: land cover shares (short and tall grass, trees, rock, ledges, path, sand, water, man-made) for every vanilla Emerald route, of all tiles and of land tiles → `overworld/routeCover.json`. Same classifier as above; needs Pillow. |
| `mineFeatureCandidates.py` | O5 stage 1: mines grassland feature candidates (hard stamps, 8×8 and 12×12 soft templates, 2×2 micro-patterns) from the owner's six grassland routes → `overworld/featureCandidates.json`, plus a numbered review sheet in real art. Needs Pillow and numpy. |
| `buildFeatureAtlas.py` | O5 stage 2: the owner's picks from the candidates → `overworld/featureAtlas.json` (footprint, surrounds, ports, cells, border domains, sources per feature, plus the 2×2 micro-patterns). Validates every hard stamp against the engine and the O4 KB and refuses to write the atlas if one fails. |
| `testFeatureAtlas.py` | Unit tests for the atlas and its validator; with `ENGINE_DIR` set, the committed candidates and atlas must equal fresh builds. |
| `buildSolverRules.py` | O6: the solver's rule set for one tileset pair (default Petalburg) → `overworld/solver/rules-<secondary>.json`: grassland-route states with class, behaviour and walkability, KB-legal pairs, usable stamps, micro-patterns, templates. Needs Pillow (route classifier). |
| `renderSolverSheet.py` | O6 review sheet: solver output in real art, plus an overlay of corridors, openings, stamps and the seam (Pillow). |
| `testSolverRules.py` | Unit tests; with `ENGINE_DIR` set, the committed rule set must equal a fresh build. |
| `regionCheck.py` | O7: checks an exported region from inside each map, the way the game draws it: can it be finished, do seams hold, is any tree cut, polish flags. Exit 1 on a fail; `--out` writes the report. Standard library only. |
| `porymapFlags.py` | O7: that report as a Porymap script that draws the flags on the maps (Options > Custom Scripts). |
| `testRegionCheck.py` | Tests: each checker catches a planted fault, the tree rules match vanilla, the shipped 3×3 passes. |
| `testMetatileKb.py` | Unit tests; with `ENGINE_DIR` set, the committed KB must equal a fresh extraction. |

```
python3 tools/overworld/buildMetatileKb.py ~/.cache/poke-region-map/pokeemerald-expansion
python3 tools/overworld/measureForestSecondaries.py ~/.cache/poke-region-map/pokeemerald-expansion
python3 tools/overworld/measureRouteCover.py ~/.cache/poke-region-map/pokeemerald-expansion
python3 tools/overworld/mineFeatureCandidates.py ~/.cache/poke-region-map/pokeemerald-expansion overworld/featureCandidates.json /tmp/candidates.png
python3 tools/overworld/buildFeatureAtlas.py ~/.cache/poke-region-map/pokeemerald-expansion overworld/featureAtlas.json /tmp/atlas.png
python3 tools/overworld/buildSolverRules.py ~/.cache/poke-region-map/pokeemerald-expansion
ENGINE_DIR=~/.cache/poke-region-map/pokeemerald-expansion python3 -m unittest -v tools/overworld/testMetatileKb.py tools/overworld/testFeatureAtlas.py tools/overworld/testSolverRules.py
```

`metatileKb.json` is generated: don't open it by hand, query it.
