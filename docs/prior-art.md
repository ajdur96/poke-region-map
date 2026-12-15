# Prior art

_Reviewed by Claude for the owner, 2026-12-14 and 12-15. The master plan names these in each phase's "Draws on" line; this page says what each offers and how it may be used._

**Reuse** says what PL-11 (Proposed) allows:

- **Code:** a permissive licence (MIT, Apache-2.0, MPL-2.0). Code may be reused with its notice added to NOTICE.
- **Read:** no licence. Read for ideas; reuse code only if the author agrees, and credit them.
- **Ideas:** GPL, a paper, or a licence not confirmed. No code is copied.

## Pokémon projects

| Source | What we take | Reuse | Phases |
|---|---|---|---|
| [Roguémon](https://github.com/roguemon-game/roguemon), a Gen 3 hack on expansion 1.17.1 | Runtime wild-table hooks (`Rogue_GetLandMonsInfo`, called from `wild_encounter.c`); engine glue that serves generated layouts, connections and events; the "seam view" rule; four checkers (`check_seeds.py`, `seam_check.py`, `split_check.py`, `tile_polish.py`); buildings and rooms cut whole from Hoenn maps; multi-floor dungeon kinds with split ladders; text templates with slots for region facts | Read | C2, C5, X2, X4, X5, X7, O5, O7, D4, N6 |
| [PokéBacon Studio](https://github.com/xbaconator9000x/pokebacon-studio) | A decomp hack compiled by GCC built as WebAssembly (`docs/feature-audit/DECOMP_SOURCE_MODE.md`, 25 minutes cold); a headless mGBA driver in Node (`scripts/emu-drive.mjs`); region checks (paths carry across seams, objects never sliced, doors reachable); export capacity review; a decomp project reader (`dist/decomp-project.js`) | Read; the WebAssembly compiler package is GPL-3.0, mGBA is MPL-2.0 | X1, X2, X6, X7, O7 |
| [Overwander](https://github.com/lxsmnsyc/overwander) | Puzzle rooms built solution first (`src/overworld/dungeon/puzzle-tree.ts`); a state search that rejects rooms where the player can get stuck (`grid-search.ts`); a survey of Gen 3 to 5 puzzles (`docs/strategy/dungeon-puzzles.md`); town street rules | Code (MIT; the art is not covered) | D6, C5, N7, O8a |
| [Porygion](https://github.com/huderlem/porygion) | Gen 3 Town Map generation in stages: elevation, cities, routes, rendering | Code (MIT, Go) | X5 |
| [Porymap scripting](https://huderlem.github.io/porymap/manual/scripting-capabilities.html) | Scripts that draw overlay text on a map: show audit flags on exported maps for review by eye | Tool | O7 |
| [dungeon-mystery](https://www.npmjs.com/package/dungeon-mystery) | Explorers of Sky's floor algorithm in TypeScript | Ideas (GPL-3.0) | D4 |
| [PMDO floor generation](https://wiki.pmdo.pmdcollab.org/Floor_Generation_Overview) | Floor generation as an ordered list of prioritised steps | Ideas | D4 |
| Cartographer's predecessor ([PokéCommunity thread](https://www.pokecommunity.com/threads/procedural-map-generation.424322)) | A lesson: ridges kept blocking paths | Ideas | Pitfalls |

## Techniques

| Source | What we take | Reuse | Phases |
|---|---|---|---|
| [DeBroglie](https://boristhebrave.github.io/DeBroglie/) | Backtracking out of dead ends; a path constraint that keeps chosen cells connected, so reachability lives inside the solver | Code (MIT, C#: port the ideas) | O6 |
| Model synthesis, [modifying in blocks](https://www.boristhebrave.com/2021/10/26/model-synthesis-and-modifying-in-blocks/); [N-WFC](https://arxiv.org/abs/2308.07307); [POMS](https://arxiv.org/html/2501.14786v1) | Solve a large area as overlapping blocks; keep neighbouring blocks consistent; when a block fails, wear back its solved surroundings and solve again | Ideas | O6, O8a |
| [Chiseled paths](https://www.boristhebrave.com/2022/03/20/chiseled-paths-revisited/) | Topology first: carve a walkable area by removing cells that are not articulation points, starting from a tree that joins every required point | Ideas (repo licence not checked) | O6 |
| [Path-sketch WFC](https://www.sable.mcgill.ca/~clump/papers/scurti-18-generating-demo.pdf) (Scurti) | An example path steers the solver: the real-road route skeleton is that path | Ideas | O6 |
| [Editable WFC](https://www.boristhebrave.com/2022/04/25/editable-wfc/) | Re-solve only around a hand edit | Ideas | O8c |
| [Hierarchical Markov chains](https://ojs.aaai.org/index.php/AIIDE/article/view/12794) (Snodgrass and Ontañón) | Cluster map chunks into high-level tiles: mine Feature Atlas candidates from Emerald's maps | Ideas | O5 |
| [Tileset classification](https://www.boristhebrave.com/2021/11/14/classification-of-tilesets/) | Name each Emerald edge set by its scheme (16-tile, 47-tile, or rule-based) | Ideas | O4 |
| Answer set programming ([Smith and Mateas](https://course.ccs.neu.edu/cs5150f14/readings/smith_asp4pcg.pdf); [clingo-wasm](https://www.npmjs.com/package/clingo-wasm)) | A declarative solver in the browser for small hard pieces; read [Horswill's critique](https://ceur-ws.org/Vol-3217/paper19.pdf) first | Code (clingo is MIT; check clingo-wasm's licence) | O5x |
| [Cyclic generation](https://gamedeveloper.com/design/unexplored-s-secret-cyclic-dungeon-generation-) (Dormans); [constraint graph grammars](https://ceur-ws.org/Vol-4090/short5.pdf) (Cooper and Bazzaz) | Generate the gating graph (badges, HMs, story events) before the maps, and prove it can be finished | Ideas | N7 |
| [Arnis](https://github.com/louis-e/arnis) (OpenStreetMap to Minecraft) | One processor per OSM element type; a reference for OSM edge cases | Ideas until the licence is confirmed (the OSM wiki says Apache-2.0, some copies say GPL-3.0) | R3 |

## Skipped

- **PokeWorldGen-Qt:** grass and cliffs from noise, a flatten-and-rescan repair pass (ruled out by OA-01), GPL-3.0.
- **Pokemap** (a student project): rules, then WFC run on a picture of the map.
- **Gracidea:** maps the existing regions rather than generating new ones.
- **GAN generators:** they struggle to guarantee a playable level.
- **Emerald Rogue:** its routes are chosen from prebuilt maps, not generated.
