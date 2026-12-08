# Pokémon Trophic Pyramid

An interactive food pyramid for a Pokémon region built from real map data. Pick a square on the region grid to see which Pokémon spawn there, stacked by food chain level, with their encounter odds. Pick a Pokémon to see what it eats, what eats it, why the encounter generator placed it there, and every square where it spawns.

The built-in region is **Wasatch** (northern Utah). Any other region can be loaded in the browser from its zones export and encounter tables.

Live page: https://ajdur96.github.io/pokemon-trophic-pyramid/ (once GitHub Pages is turned on, see below)

## Using the page

| Control | What it does |
| --- | --- |
| **Load zones + encounters JSON** | Choose both files for a region at once, or drop them on the red band. A region needs both. |
| **Each square / Whole area** | One pyramid per grid square, or one per town or route (each Pokémon keeps its best square). |
| **Square / Area** | Which square or area the pyramid shows. Clicking the map does the same. |
| **Pokémon** | Search any Pokémon to open its card. |
| **Time of day** | Morning, Day, Evening, Night, or Any (best period). |
| **Encounter method** | Grass, Surf, Fishing (all rods), Rock Smash, or Any (best method). |

In the pyramid, the percentage on each chip is its encounter odds for the current filters, and bigger chips are more common. Clicking a chip rings its prey in green and its predators in red. A dashed chip is a predator with no prey class in the same table.

## Pyramid tiers

| Tier | Level (k) | Roles |
| --- | --- | --- |
| Apex | 3 | apex |
| Predators | 2 | predator |
| Mesopredators | 1 | mesopredator |
| Omnivores and parasites | 0.5 | omnivore, parasite |
| Base | 0 | herbivore, producer, detritivore, energy |

Predator and prey links come from the tags: a Pokémon eats another when the second one's **Eaten as** class is in the first one's **Eats** list ("any" matches every prey class, and herbivores eat "plant").

## Input files

**Zones export** (`regionMapForge-zones/1`): one record per grid square with its owner town or route, its `square.x` / `square.y` position, and habitat scores. Example: `data/wasatch_zones.json`.

**Encounter tables**, in either format:

- **Encounters log** (`encounters-v0`), for example `data/wasatch_encounters_log.json`. Zones are matched by `id`. This format also carries the generator's habitat, time of day, food chain and prey scores, which fill the "Why it spawns here" table.
- **pokeemerald `wild_encounters.json`**, for example `data/wasatch_wild_encounters.json`. Maps are matched to zones by name (`MAP_SALT_LAKE_CITY_1` to "Salt Lake City – 1") and the period comes from the end of `base_label`. This format has no generator scores, so that table stays empty.

Encounter odds use the vanilla slot rates: grass 20/20/10/10/10/10/5/5/4/4/1/1, surf and Rock Smash 60/30/5/4/1, and fishing split by rod (old 70/30, good 60/20/20, super 40/40/15/4/1). A species in more than one slot gets the sum.

## Repository layout

```
index.html                         the page (HTML, CSS and JavaScript in one file)
data/tags.json                     trophic tags the page reads (built by the script below)
data/wasatch_zones.json            default region: zones export
data/wasatch_encounters_log.json   default region: encounter tables and generator scores
data/wasatch_wild_encounters.json  same tables in pokeemerald format, for testing uploads
data/source/trophic-tags-review.xlsx   source workbook for the tags
scripts/build_tags.py              rebuilds data/tags.json from the workbook
.nojekyll                          tells GitHub Pages to serve files as they are
```

## Updating the tags

Fill in the yellow **Your role**, **Your eats** and **Your day/night** columns in `data/source/trophic-tags-review.xlsx` wherever you disagree with a tag. Blank cells keep the original. Then rebuild:

```
pip install openpyxl
python scripts/build_tags.py --force
```

Without `--force`, the script skips the build when `data/tags.json` already exists.

## Changing the default region

Replace `data/wasatch_zones.json` and `data/wasatch_encounters_log.json`, or point the three paths near the bottom of `index.html` (search for `data/tags.json`) to new files.

## Running it

**GitHub Pages:** Settings → Pages → Build and deployment → Deploy from a branch → `main` / root. The page appears at the link above within a minute or two.

**Locally:** the page loads its data with `fetch`, which browsers block for files opened straight from disk. Serve the folder instead:

```
python -m http.server 8000
```

then open http://localhost:8000.

## Known limits

- Encounter tables list each family by its basic stage only, so evolved forms never appear and the upper tiers are thin.
- Tags cover National Dex 1 to 376 except the legendaries 144 to 146, 150, 151, 243 to 245, 249 to 251. Species in a table without a tag are left out and named in a notice.
- The tags are v0 and not yet reviewed.
- The map draws the forge's grid as exported (x across, y down), not a projected map.

## Sources

Pokédex text via [PokeAPI](https://pokeapi.co/); habitats from Bulbapedia Scarlet/Violet spawn data (CC BY-NC-SA 2.5) and FireRed/LeafGreen habitats via PokeAPI; land cover from ESA WorldCover 2021.

Pokémon and all related names are trademarks of Nintendo, Game Freak and The Pokémon Company. This is an unofficial fan project.

## Inside Region Map Forge

The Forge's Ecology layout shows this page in embedded mode (`index.html?embed=1`): the Forge's Gen 3 look, one tall column, and no file loader, square list or grid map. The Forge passes in the region's zones and encounter tables directly (`PYR.load`) and the selected square (`PYR.selectSquare`); picking a square from a Pokémon's list moves the Forge's cursor. Opened on its own, the page works as before.
