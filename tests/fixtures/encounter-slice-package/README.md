# Forge slice fixture (X3, and the Town Map for M1)

The Forge's encounter export for the synthetic test region (`encounters/testRegion.js`, seed 7),
with the tables of its map `MAP_ROUTE_1_2` installed on vanilla Route 101 (`forge_package.json`).
That table differs by time of day: Hoppip, Sewaddle, Budew and Happiny are missing from the Night
table, and Trapinch is only in it.

- `encounters/wild_encounters.json`: exactly what `EncounterGen.generate` returns as `json`, as the
  Forge exported it before habitat restoration (now: `tests/fixtures/restoration`).
- `encounters/encounters_log.json`: the log's header only (region, seed, export time, summary); the
  per-zone log is left out to keep the fixture small. The harness reads only these fields.

Made with (from the repo root):

```
node -e "
const fs=require('fs'), d='tests/fixtures/encounter-slice-package/encounters/';
const ZP=require('./encounters/zoneProfiles.js'), EG=require('./encounters/encounterGen.js'), PR=require('./encounters/profilesData.js');
const r=EG.generate(PR, ZP.buildZoneProfiles(require('./encounters/testRegion.js')), {seed:7});
fs.writeFileSync(d+'wild_encounters.json', JSON.stringify(r.json,null,2));
fs.writeFileSync(d+'encounters_log.json', JSON.stringify({regionName:'Test region (encounters/testRegion.js)',seed:7,exportedAt:'2026-12-18T00:00:00.000Z',summary:r.summary},null,1));"
```

## `townMap/`

The Forge's Town Map export of a fictional region, "Nimbus" (offline demo, seed 1): 16 towns, 21 routes and
20 landmarks, five with borrowed Kanto names, on Emerald's 28×15 grid. The harness installs it as the game's region map, so Route 101 is named
BRACKEN BAY CST. `preview.png` is the export's own preview. `tests/emu/townMapTest.py` opens it in game.

Made with `node tools/export/makeTownMapFixture.js` (needs Playwright).

## Licence

The encounter tables are derived from Bulbapedia-based habitat profiles: CC BY-NC-SA 2.5 (NOTICE).
