// Headless tests for encounters/zoneProfiles.js on a synthetic 4×3-square region.
// Usage: node encounters/testZones.js
'use strict';
const ZP = require('./zoneProfiles.js');
let fails = 0;
const ok = (c, msg) => { if (!c){ fails++; console.log('FAIL ' + msg); } else console.log('ok   ' + msg); };

// 4×3 squares, 4 sub-cells per square, 10 samples per square side (100 m spacing → 1 km squares).
// West column: forest. Middle: grassland/cropland with a north–south river in column 2. East column: sea.
// Square (1,2) holds a lake sub-cell block; square (2,0) is built-up (a town).
const W = 4, H = 3, sub = 4, S = 10, SW = W*sub, SH = H*sub;
const terrain = new Uint8Array(SW*SH).fill(1), lake = new Uint8Array(SW*SH), elev = new Float32Array(SW*SH).fill(50);
const climate = new Uint8Array(SW*SH).fill(9);                    // index 9 = Cfa in the Forge's KG list
const kgCodes = ['', 'Af','Am','As','Aw','BSh','BSk','BWh','BWk','Cfa','Cfb'];
for (let y = 0; y < SH; y++) for (let x = 12; x < 16; x++) terrain[y*SW + x] = 0;   // sea column (squares x = 3)
for (let y = 8; y < 12; y++) for (let x = 4; x < 8; x++) lake[y*SW + x] = 1;        // lake sub-cells in square (1,2)
for (let y = 0; y < SH; y++) for (let x = 0; x < 4; x++) elev[y*SW + x] = 400;      // forest column is higher
terrain[0] = 2; terrain[1] = 3;                                                     // a little relief
const GW = W*S, GH = H*S, n = GW*GH, code = new Uint8Array(n), sea = new Uint8Array(n), lk = new Uint8Array(n);
for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++){
  const i = y*GW + x, sq = Math.floor(x/S), sqy = Math.floor(y/S);
  const subI = Math.floor(y/S*sub)*SW + Math.floor(x/S*sub);
  sea[i] = terrain[subI] === 0 ? 1 : 0; lk[i] = lake[subI];
  code[i] = sq === 0 ? 10 : (x % 7 === 0 ? 40 : 30);
  if (sq === 2 && x === 25) code[i] = 80;                          // river: one sample wide
  if (sq === 1 && sqy === 2) code[i] = 80;                         // lake square is all water
  if (sq === 2 && sqy === 0) code[i] = 50;                         // built-up town square
  if (sea[i]) code[i] = 80;
}
const zoneLc = { S, spacingM:100, coarse:false, data:ZP.zoneLcFromSamples({ W, H, S, spacingM:100, code, sea, lake:lk }) };
const inp = { gridW:W, gridH:H, sub, kmPerSquare:1, terrain, elev, climate, kgCodes, ndvi:null, zoneLc,
  towns:[{ id:7, name:'Testville', squares:[{ x:2, y:0 }] }],
  routes:[{ id:0, name:'Route 1', squares:[{ x:2, y:0 }, { x:2, y:1 }, { x:2, y:2 }, { x:1, y:2 }] },
          { id:1, name:'Route 2', squares:[{ x:0, y:1 }] }] };
const res = ZP.buildZoneProfiles(inp), res2 = ZP.buildZoneProfiles(inp);
const z = (x, y) => res.zones.find(q => q.square.x === x && q.square.y === y);

ok(JSON.stringify(res) === JSON.stringify(res2), 'deterministic');
const deep = ZP.buildZoneProfiles({ ...inp, elev:elev.map((e, i) => terrain[i] === 0 ? -300 : e), routes:[{ id:0, name:'Sea', squares:[{ x:3, y:1 }] }] }).zones.find(q => q.square.x === 3);
ok(deep.water.depthM === 300 && z(0, 1).water.depthM === null, `sea depth from the elevation, none on dry squares (${deep.water.depthM} m)`);
ok(res.zones.length === 5, `5 zones (got ${res.zones.length})`);
ok(z(2, 0).kind === 'town' && z(2, 0).name === 'Testville', 'town square belongs to the town');
ok(z(2, 1).name === 'Route 1 – 1' && z(1, 2).name === 'Route 1 – 3', 'route squares numbered in order, town square skipped');
ok(z(0, 1).name === 'Route 2', 'single-square route keeps its plain name');
for (const q of res.zones){
  const lcSum = Object.values(q.landcover).reduce((a, b) => a + b, 0);
  ok(Math.abs(lcSum - 1) < 0.03, `${q.name}: land cover shares sum to 1 (${lcSum.toFixed(3)})`);
}
ok(z(0, 1).landcover.tree > 0.95 && z(0, 1).habitatMatch.cover.Forest > 0.95, 'forest square matches Forest');
ok(z(0, 1).habitatMatch.cover.Bamboo > 0.95, 'Cfa forest counts fully as Bamboo (humid warm)');
ok(z(2, 1).shores.riverside > 0.1 && z(2, 1).shores.riverside < 0.5, `river square has a riverside band (${z(2, 1).shores.riverside})`);
ok(z(2, 1).habitatMatch.qualifier.Riverside > 0.1, 'river square scores Riverside');
ok(z(2, 1).shores.beach > 0, `square next to the sea has beach land (${z(2, 1).shores.beach})`);
ok(z(1, 2).water.lake > 0.9 && z(1, 2).habitatMatch.water.Lake > 0.9, 'lake square is lake water');
ok(z(1, 2).methods.surf && !z(0, 1).methods.surf, 'surf only where there is water');
ok(z(2, 0).landcover.builtUp > 0.9 && z(2, 0).habitatMatch.qualifier.Town > 0.9 && !z(2, 0).methods.grass, 'built-up town: Town match, no town grass');
ok(z(2, 1).habitatMatch.cover.Prairie > 0.8 && z(2, 1).habitatMatch.frlg.Grassland > 0.8, 'grass square matches Prairie and Grassland');
ok(z(0, 1).elevationM.mean === 400 && z(0, 1).climate.koppen === 'Cfa', 'elevation and Köppen read from sub-cells');
const noLc = ZP.buildZoneProfiles({ ...inp, zoneLc:null });
ok(noLc.zones.length === 5 && noLc.notes[0].includes('forge again'), 'without land cover: zones still named, note asks to forge again');
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
