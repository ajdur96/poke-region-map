# Pokémon Starter Generator

A static browser app for building a regional Pokédex exclusion pool and comparing compatible three-family starter trios.

## Run it
Open [index.html](./index.html) in a modern browser while connected to the internet. The app loads public CSV datasets from PokéAPI's GitHub repository at runtime. There is no build step or API key.

## Workflow
1. Select the generations to include. A family is assigned to the generation of its earliest/base species; later evolutions stay with it.
2. Choose a target regional pool size (150–500 species) and a region seed.
3. Generate the regional pool. Whole evolutionary families are excluded; the family that crosses the target may cause an overshoot.
4. Choose random or most-homogeneous starter selection, a two-/three-stage line length (or compare both), and BST weights.
5. Reroll starter trios independently. The existing region pool is preserved.
6. Export the excluded families as CSV or save the region configuration as JSON for reuse.

## Selection rules
- Legendary and mythical families are omitted from the regional randomizer and starter candidates.
- Starter lines must have two or three stages.
- The trio's three lines must share a type that occurs at every stage of every line.
- Regional forms (Alolan, Galarian, Hisuian, Paldean) are separate candidates. A regional final evolution can follow a standard-form earlier stage when the path exists in the evolution data.
- A trio cannot contain two candidates from the same underlying evolutionary family.
- Homogeneity is measured by within-trio standard deviation of first-stage and final-stage base stat totals. The two weights are normalized against each other; traditional starter BST targets are not used.
- Type representation is the percentage of a type's default species assigned to the regional pool. Alternate forms do not inflate the denominator.

## Important limitations
The "most homogeneous" method uses a bounded randomized combination search and returns the best combination found, not a mathematically guaranteed global optimum. The regional-form/evolution data is sourced from PokéAPI and should be reviewed for edge cases before using a generated trio as a final design decision. Counts are species counts, not form counts.

The app runs locally in your browser. Region configuration stays in the browser unless you choose to export it.

## Inside Region Map Forge

The Forge's Dex layout shows this page in embedded mode (`index.html?embed=1`): the Forge's Gen 3 look, with the regional pool step hidden. The Forge sends the region's wild species (`STARTERS.setRegion`), which become the regional pool; type representation then counts only species from the wild encounters' generations, and starters come from families not found in the wild. Opened on its own, the page works as before.
