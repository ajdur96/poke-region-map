// Synthetic 4×3-square region for the encounter generator tests (same layout as testZones.js).
// West column: forest (higher). Middle: grassland/cropland with a river in column 2. East column: sea.
// Square (1,2) is a lake; square (2,0) is a built-up town.
'use strict';
const ZP = require('./zoneProfiles.js');
const W = 4, H = 3, sub = 4, S = 10, SW = W*sub, SH = H*sub;
const terrain = new Uint8Array(SW*SH).fill(1), lake = new Uint8Array(SW*SH), elev = new Float32Array(SW*SH).fill(50);
const climate = new Uint8Array(SW*SH).fill(9);
const kgCodes = ['', 'Af','Am','As','Aw','BSh','BSk','BWh','BWk','Cfa','Cfb'];
for (let y = 0; y < SH; y++) for (let x = 12; x < 16; x++) terrain[y*SW + x] = 0;
for (let y = 8; y < 12; y++) for (let x = 4; x < 8; x++) lake[y*SW + x] = 1;
for (let y = 0; y < SH; y++) for (let x = 0; x < 4; x++) elev[y*SW + x] = 400;
terrain[0] = 2; terrain[1] = 3;
const GW = W*S, GH = H*S, n = GW*GH, code = new Uint8Array(n), sea = new Uint8Array(n), lk = new Uint8Array(n);
for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++){
  const i = y*GW + x, sq = Math.floor(x/S), sqy = Math.floor(y/S);
  const subI = Math.floor(y/S*sub)*SW + Math.floor(x/S*sub);
  sea[i] = terrain[subI] === 0 ? 1 : 0; lk[i] = lake[subI];
  code[i] = sq === 0 ? 10 : (x % 7 === 0 ? 40 : 30);
  if (sq === 2 && x === 25) code[i] = 80;
  if (sq === 1 && sqy === 2) code[i] = 80;
  if (sq === 2 && sqy === 0) code[i] = 50;
  if (sea[i]) code[i] = 80;
}
const zoneLc = { S, spacingM:100, coarse:false, data:ZP.zoneLcFromSamples({ W, H, S, spacingM:100, code, sea, lake:lk }) };
module.exports = { gridW:W, gridH:H, sub, kmPerSquare:1, terrain, elev, climate, kgCodes, ndvi:null, zoneLc,
  towns:[{ id:7, name:'Testville', squares:[{ x:2, y:0 }] }],
  routes:[{ id:0, name:'Route 1', squares:[{ x:2, y:0 }, { x:2, y:1 }, { x:2, y:2 }, { x:1, y:2 }] },
          { id:1, name:'Route 2', squares:[{ x:0, y:1 }] },
          { id:2, name:'Route 11', squares:[{ x:0, y:0 }, { x:1, y:0 }, { x:0, y:2 }] }] };
