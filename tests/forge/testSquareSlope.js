// Headless tests for src/forge/squareSlope.js on made-up slopes. Usage: node tests/forge/testSquareSlope.js
'use strict';
const SS = require('../../src/forge/squareSlope.js');
let fails = 0;
const ok = (c, msg) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + msg); };

// squares of `size` pixels at zoom 12, starting well inside the world, turned by `rot` degrees like a rotated frame
const frame = (size, rot = 0) => (u, v, z) => { const k = size*2**(z - 12), t = rot*Math.PI/180, f = 2**(z - 12);
  return { x:200000*f + k*(u*Math.cos(t) - v*Math.sin(t)), y:400000*f + k*(u*Math.sin(t) + v*Math.cos(t)) }; };
const lat = 40, squares = [{ x:0, y:0 }, { x:1, y:0 }];
// tiles filled from a function of the world pixel
const fill = (p, fn) => new Map([...p.tiles].map(k => { const [tx, ty] = k.split('/').map(Number), t = new Float32Array(65536);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) t[y*256 + x] = fn(tx*256 + x, ty*256 + y); return [k, t]; }));

const toPx = frame(300), p = SS.plan(squares, toPx, lat);
ok(p.z === 12 && p.pixelM <= 30 && p.pixelM > 15, `pixels of 30 m or a little finer (${p.pixelM} m at zoom ${p.z})`);
const flat = SS.measure(squares[0], toPx, p, fill(p, () => 1500));
ok(flat.mean === 0 && Object.values(flat.steep).every(v => v === 0), 'a high plateau is flat');
const ramp = deg => (x, y) => x*p.pixelM*Math.tan(deg*Math.PI/180);
const r32 = SS.measure(squares[0], toPx, p, fill(p, ramp(32)));
ok(Math.abs(r32.mean - 32) < .2 && r32.steep[30] === 1 && r32.steep[35] === 0, `a 32° ramp measures 32° (${r32.mean})`);
const turned = frame(300, 75), pt = SS.plan(squares, turned, lat), rt = SS.measure(squares[1], turned, pt, fill(pt, ramp(32)));
ok(Math.abs(rt.mean - 32) < .2, `the same in a frame turned 75° (${rt.mean})`);
const edge = 200000 + 150, half = SS.measure(squares[0], toPx, p, fill(p, (x, y) => Math.max(0, x - edge)*p.pixelM));
ok(Math.abs(half.steep[40] - .5) < .02, `half cliff, half flat: ${half.steep[40]} at 40° or steeper`);
let seen = 0, steepSeen = 0, inside = true; const hs = SS.measure(squares[0], toPx, p, fill(p, (x, y) => Math.max(0, x - edge)*p.pixelM), (deg, x, y, u, v) => { seen++; if (deg >= 40) steepSeen++; inside = inside && u >= 0 && u < 1 && v >= 0 && v < 1; });
ok(seen > 0 && inside && Math.abs(steepSeen/seen - hs.steep[40]) < .001, 'each pixel is handed over with its own slope');
ok(SS.measure(squares[0], toPx, p, new Map()) === null, 'no elevation: no slope, rather than flat');
const wide = Array.from({ length:80 }, (_, i) => ({ x:i % 20, y:(i/20) | 0 })), pw = SS.plan(wide, frame(3000), lat);
ok(pw.tiles.size <= SS.MAX_TILES && pw.pixelM > p.pixelM, `a wide region uses coarser pixels and says so (${pw.pixelM} m, ${pw.tiles.size} tiles)`);
ok(SS.elevOf(128, 0, 0) === 0 && SS.elevOf(133, 220, 128) === 1500.5, 'Terrarium colours decode to metres');
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
