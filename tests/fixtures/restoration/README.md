# Tables before and after habitat restoration (C2)

`wild_encounters.json` is the file the Forge's ENCOUNTER TABLES button downloads (`RestorationTables.gameFile`), for the
synthetic test region (`encounters/testRegion.js`, seed 7). `tests/emu/regionEncounterTest.py` rolls it in game.

Made with (from the repo root):

```
node -e "
const fs=require('fs'), ZP=require('./encounters/zoneProfiles.js'), RT=require('./encounters/restorationTables.js'), P=require('./encounters/profilesData.js');
const r=RT.build(P, ZP.buildZoneProfiles(require('./encounters/testRegion.js')), {seed:7});
fs.writeFileSync('tests/fixtures/restoration/wild_encounters.json', JSON.stringify(RT.gameFile(r),null,1)+'\n');"
```

The tables are derived from Bulbapedia-based habitat profiles: CC BY-NC-SA 2.5 (NOTICE).
