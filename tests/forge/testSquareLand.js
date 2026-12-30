// What an export says about each square's land (src/forge/squareLand.js), read back the way the overworld maps need it.
// Usage: node tests/forge/testSquareLand.js
'use strict';
const { pack, read } = require('../../src/forge/squareLand.js'), { NZ, ZLC_FIELDS } = require('../../encounters/zoneProfiles.js');
const fromPlan = require('../../overworld/solver/fromPlan.js');
let failed = 0;
const check = (cond, msg) => { if (!cond) failed++; console.log((cond ? 'PASS ' : 'FAIL ') + msg); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), b64 = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');

// two squares by one: a cold, wild one and one with no climate, built up all over
const w = 2, h = 1, B = ZLC_FIELDS.indexOf('builtUp'), lc = new Uint8Array(w*h*NZ); lc[NZ + B] = 255; lc[B] = 51;
const elev = Float32Array.from({ length:w*h*4 }, (_, i) => 100*i), temp = Float32Array.from([-3.456, NaN]);
const land = pack({ w, h, kmPerSquare:0.5, temp, tempSource:'test', zoneLc:lc, nFields:NZ, builtUp:B });
check(!('builtUpEstimated' in land) && pack({ w, h, zoneLc:lc, nFields:NZ, builtUp:B, estimated:true }).builtUpEstimated, 'an estimate says that it is one');
check(B >= 0 && same(land.builtUp, [0.2, 1]), 'the built-up share of each square');
check(same(land.temp, [-3.46, null]) && land.tempSource === 'test', 'its temperature, null where the climate data has none');
const editorState = { elev:b64(elev), zoneLc:{ data:b64(lc) } }, out = JSON.parse(JSON.stringify({ squareLand:land, editorState })), got = read(out, ZLC_FIELDS);
check(same(got.temp, land.temp) && same(got.builtUp, land.builtUp) && got.kmPerSquare === 0.5 && got.sub === 2 && got.elev[7] === 700, 'read back from the file, with heights and their grid');
const old = read({ emerald:{ width:w, height:h }, sourceBounds:{ kmPerSquare:0.7 }, editorState }, ZLC_FIELDS);
check(same(old.builtUp, land.builtUp) && old.kmPerSquare === 0.7 && !('temp' in old), 'an older export gives the built-up share by its land cover, and no temperature');
const bare = read(JSON.parse(JSON.stringify({ squareLand:pack({ w, h, kmPerSquare:0.5, temp:null, zoneLc:null }), editorState:{} })), ZLC_FIELDS);
check(same(bare, { kmPerSquare:0.5 }), 'without climate or land cover those fields are left out');

// steep land: by square for people to look at, and the squares that get sheer cliffs for the maps
const steep = pack({ w, h, kmPerSquare:0.5, temp:null, zoneLc:null, steep:{ pixelM:29.8, by:[{ x:1, y:0, deg:31.5, north:0.1 }], sheer:[{ x:1, y:0 }] } });
check(same(steep.steepest, [null, 31.5]) && same(steep.facingNorth, [null, 0.1]) && steep.slopePixelM === 29.8, 'how steep each square is and how much of that looks north, null where it was not measured');
check(same(read(JSON.parse(JSON.stringify({ squareLand:steep, editorState:{} })), ZLC_FIELDS).sheer, [{ x:1, y:0 }]) && !('sheer' in got) && !('sheer' in old), 'the squares for sheer cliffs are read back; an export from before has none');

// and a plan drawn with it has a cold peak
const per = 9, sq = x => ({ x, y:0, role:'route', ports:x ? { W:4 } : { E:4 }, path:[], trail:[], junction:null, cells:[] });
const plan = g => fromPlan.fromPlan({ per, cw:w*per, ch:per, mass:Array(w*per*per).fill(0), squares:[sq(0), sq(1)], landmarks:[{ x:0, y:0, kind:'volcanic' }], terrain:null, ...g }, { seed:1, source:'test' }).fixture.squares[0].landmark;
check(plan(got).peakTemp < -3 && plan(old).peakTemp === undefined, 'fromPlan: the peak in the cold square has a temperature, and none without the climate');
const flat = fromPlan.fromPlan({ per, cw:w*per, ch:per, mass:Array(w*per*per).fill(0), squares:[sq(0), sq(1)], terrain:null, ...read({ squareLand:steep }, ZLC_FIELDS) }, { seed:1, source:'test' }).fixture.squares;
check(flat.find(q => q.x === 1).sheer && !flat.find(q => q.x === 0).sheer, 'fromPlan: the marked square gets its cliff');
console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
