# Overworld tools (O4 onward)

| File | What it does |
|---|---|
| `buildMetatileKb.py` | O4 metatile knowledge base from the pinned engine → `overworld/metatileKb.json`: tileset attributes (behaviour, layer), primary/secondary pairings, east and south adjacency per tileset context (west and north are the reverse), seam adjacency across vanilla connections, the collision and elevation each metatile carries in vanilla maps, rigid multi-tile pieces and named edge sets. Standard library only. |
| `edgeSets.py` | Finds fills (plain, and 2×2 periodic ones like the forest) and the edge sets between pairs of fills, and names each set's scheme: 16-tile, 47-tile or rule-based. Its docstring gives the method and thresholds; the KB repeats them under `edgeSets.params`. |
| `edgeSetSheet.py` | Review sheet of the edge sets in real art (Pillow). |
| `measureForestSecondaries.py` | OW-10 numbers for the forest and mangrove rows: tree share, own-art share and wet-tree share per vanilla Emerald route and per secondary → `overworld/forestSecondaries.json`. Needs Pillow (uses the existing route classifier). |
| `measureRouteCover.py` | O5 input: land cover shares (short and tall grass, trees, rock, ledges, path, sand, water, man-made) for every vanilla Emerald route, of all tiles and of land tiles → `overworld/routeCover.json`. Same classifier as above; needs Pillow. |
| `mineFeatureCandidates.py` | O5 stage 1: mines grassland feature candidates (hard stamps, 8×8 and 12×12 soft templates, 2×2 micro-patterns) from the owner's six grassland routes → `overworld/featureCandidates.json`, plus a numbered review sheet in real art. Needs Pillow and numpy. |
| `testMetatileKb.py` | Unit tests; with `ENGINE_DIR` set, the committed KB must equal a fresh extraction. |

```
python3 tools/overworld/buildMetatileKb.py ~/.cache/poke-region-map/pokeemerald-expansion
python3 tools/overworld/measureForestSecondaries.py ~/.cache/poke-region-map/pokeemerald-expansion
python3 tools/overworld/measureRouteCover.py ~/.cache/poke-region-map/pokeemerald-expansion
python3 tools/overworld/mineFeatureCandidates.py ~/.cache/poke-region-map/pokeemerald-expansion overworld/featureCandidates.json /tmp/candidates.png
ENGINE_DIR=~/.cache/poke-region-map/pokeemerald-expansion python3 -m unittest -v tools/overworld/testMetatileKb.py
```

`metatileKb.json` is generated: don't open it by hand, query it.
