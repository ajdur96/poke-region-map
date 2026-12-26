// Which water is lake and which is sea (src/forge/waterBodies.js), on small drawn maps.
// Usage: node tests/forge/testWaterBodies.js
'use strict';
const { findLakes } = require('../../src/forge/waterBodies.js');
let failed = 0;
const check = (cond, msg) => { if (!cond) failed++; console.log((cond ? 'PASS ' : 'FAIL ') + msg); };

// '~' water, '.' land; heights: land and bed in metres -> the same map with 'o' for lake
function run(rows, { bed = 0, land = 10, lakes = [], noElev = false } = {}){
  const w = rows[0].length, h = rows.length, water = Uint8Array.from(rows.join(''), c => (c === '~' ? 1 : 0));
  const elev = noElev ? null : Float32Array.from(water, v => (v ? bed : land)), lake = findLakes({ w, h, water, elev, lakes });
  return rows.map((r, y) => [...r].map((c, x) => (lake[y*w + x] ? 'o' : c)).join(''));
}
const box = (x0, y0, x1, y1) => [{ x:x0, y:y0 }, { x:x1, y:y0 }, { x:x1, y:y1 }, { x:x0, y:y1 }];
const same = (got, want) => JSON.stringify(got) === JSON.stringify(want);

const cut = ['......', '~~~...', '~~~...', '......'], asLake = cut.map(r => r.replace(/~/g, 'o'));
check(same(run(['.....', '.~~..', '.....'], { bed:-40 }), ['.....', '.oo..', '.....']), 'water inside the map is a lake');
check(same(run(cut, { bed:-36 }), cut), 'water cut by the map edge, bed below sea level, low shore, on no lake map: sea');
check(same(run(cut, { bed:1280 }), asLake), 'the same water high above the sea is a lake (Great Salt Lake)');
check(same(run(cut, { bed:-60, land:180 }), asLake), 'and so is a shallow one with high shores (a Great Lake)');
check(same(run(cut, { bed:-36, lakes:[box(0, 1, 2, 3)] }), asLake), 'a mapped lake is a lake as a whole, though its bed is below the sea (Lake Washington)');
check(same(run(cut, { noElev:true, lakes:[box(0, 1, 2, 3)] }), asLake), 'without elevation too');

const canal = ['~~~~........', '~~~~~~~~~~~.', '~~~~....~~~.', '~~~~....~~~.'];
check(same(run(canal, { bed:-36, lakes:[box(8, 0, 12, 4)] }), ['~~~~........', '~~~~~~~~ooo.', '~~~~....ooo.', '~~~~....ooo.']), 'a mapped lake joined to the sea by a canal: only the lake is a lake');
const spill = ['~~~~.~~~', '~~~~.~~~', '~~~~.~~~', '~~~~....'];
check(same(run(spill, { bed:-36, lakes:[box(3, 0, 8, 3)] }), ['~~~~.ooo', '~~~~.ooo', '~~~~.ooo', '~~~~....']), 'a rough outline that spills into the sea next door leaves the sea alone');
console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
