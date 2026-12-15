# Safari Zone — Decisions Log

_Last updated: 2026-12-14_

A living record of Safari Zone decisions. "Why" lines record only reasons the project owner gave. Items marked **Placeholder** or listed under **Open** are not final.

## Concept

- **The player ESTABLISHES the Safari Zone (decided 2026-12-14; replaces "restores", 2026-12-09).** The player, his starter, and all the Pokémon that will come to live in the Safari Zone are from the same distant region.
- **Safari-style catching** inside it.
- Mission variety is driven by **both** region data and player choice.
- The Safari Zone sits in the **start town** (the Surf gym town).
- Its areas have land cover and climates that are uncommon or absent in the region.
- At first it holds only Pokémon that are common elsewhere in the region. As the player manages it well, Safari families are introduced and the regional Pokémon leave.
- **Equal swaps (decided 2026-12-14):** every area has the same number of Safari families, and at each stage every area introduces as many Safari families as it loses regional Pokémon. The selector is **Safari families per area** (replaces the ~35-family total estimate).
- **"Managing well" = missions plus good decisions** that change how well the Safari Zone does.
- **Starters are picked before the Safari** — Safari families are never the starters' families (built rule; may need revisiting now that the starter and the Safari share a home region — see Open).
- **The Safari does not count toward the starters'** type rarity.
- **What counts as uncommon:** habitat labels, SV biomes, types, and temperature and humidity ranges.
- **Introduction order: pioneer → mature.**
- Number of areas: owner unsure.

## Built in the Forge

`encounters/safariGen.js`, the SAFARI ZONE tab in the Dex panel, `encounters/testSafari.js`.

- **Areas:** SV biomes that are rare or absent in the region and have candidate families; rarer biomes go first.
  - Choices are spread over the FRLG umbrellas (the gym table).
  - Lake and Ocean areas use surf/fishing species; land areas use grass species.
  - Location labels (Mountain, Town, Riverside, Beach) and unmeasured labels (Cave, Mine, Ruins) are not areas.
  - **(2026-12-14)** An area that can't reach the full families-per-area count is skipped; the next rarest biome takes its place. If too few biomes qualify, the Safari gets fewer areas (noted in the view).
- **Pool:** families not in the region's wild tables and not the starters' families, filtered by the generation toggle. Legendaries are excluded. A regional form and its normal family never share an area.
- **Score:** fit to the area × rarity in the region.
  - **Fit:** the family's habitat weight on the area's biome. Its FRLG umbrella counts half.
  - **Rarity:** the mean of five axes, each 0 = as common as it gets in this region and 1 = absent: SV biome labels, FRLG habitats, types, heat, moisture.
  - **Heat and moisture (2026-12-10):** 1 − the family's mean heat (moisture) fit over the region's squares, using the wild tables' CHELSA climate curves and family rule. Köppen bands are a fallback when zones have no CHELSA values. Families with no real organism get no climate axis.
- **Picking:** areas take turns, best score first, using the wild tables' niche-redundancy penalty.
  - Predators are admitted only once prey of theirs is in the same area (never their own family).
  - At most one apex predator per area.
- **Stages (revised 2026-12-14):**
  - Families per area and stage count are knobs. Per stage, each area gets (families per area ÷ stages) new Safari families, rounded so each stage is equal, and loses the same number of regional Pokémon. An area's species count never changes.
  - Stage 0 holds only regional Pokémon: the region's most widespread families that fit, as many as the area will get Safari families.
  - Introductions per area run pioneer → mature. A predator is introduced only with or after one of its prey.
  - Regional Pokémon leave least fitting first; all are gone at the last stage ("fully established").
- **Dex:** Safari-only species appear in the regional Pokédex grid, marked "Safari." The starter generator reports its picked families so the Safari can exclude them. SAFARI JSON export.
- **Cascade test (seed 1, all generations, defaults 5 per area × 5 stages × 6 areas):** 30 families — Snowfield, Swamp, Desert, Olive, Flower, Rocky. 10 per area also fills all six areas (60 families).

### Placeholders (Claude's starting values)

- 6 areas (Emerald's Safari Zone has 6); 5 stages; 5 families per area (one in, one out per stage).
- Umbrella weight 0.5; same-umbrella area penalty ×0.5; equal weights on the five rarity axes.
- Köppen → heat and moisture bands (fallback only).

## History

- 2026-12-09: first build (restore framing; ~35-family total; Safari families spread over stages 1–5 across the whole Safari; regional Pokémon per area fixed at 5).
- 2026-12-10: CHELSA heat/moisture; Dex tabs split; starter options.
- 2026-12-14: established framing; equal swaps per area per stage; families-per-area knob.

## Open

- Now that the player, starter and Safari Pokémon share a distant home region: should the starters' families still be kept out of the Safari, and should the Safari's families be chosen to look like one coherent region?
- How many areas
- Calibrate the umbrella weight (e.g., Chikorita landed in Desert through the Rough-terrain umbrella)
- Stage count, and how missions and decisions map to stages (game side; custom C to swap tables by stage, same work item as the badge unlocks)
- Encounter tables per area and stage (not generated yet; only species and stages)
- Safari families in the trophic pyramid
- Safari settings in share links
