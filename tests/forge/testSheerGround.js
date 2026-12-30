// Headless tests for src/forge/sheerGround.js on made-up ground. Usage: node tests/forge/testSheerGround.js
'use strict';
const SG = require('../../src/forge/sheerGround.js'), SS = require('../../src/forge/squareSlope.js');
let fails = 0;
const ok = (c, msg) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + msg); };

const frame = (size, rot = 0) => (u, v, z) => { const k = size*2**(z - 12), t = rot*Math.PI/180, f = 2**(z - 12);
  return { x:200000*f + k*(u*Math.cos(t) - v*Math.sin(t)), y:400000*f + k*(u*Math.sin(t) + v*Math.cos(t)) }; };
const sq = { x:0, y:0 }, toPx = frame(100), p = SS.plan([sq], toPx, 40);
const fill = (p, fn) => new Map([...p.tiles].map(k => { const [tx, ty] = k.split('/').map(Number), t = new Float32Array(65536);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) t[y*256 + x] = fn(tx*256 + x, ty*256 + y); return [k, t]; }));
const f = 2**(p.z - 12), X0 = 200000*f, Y0 = 400000*f, size = 100*f, rise = deg => p.pixelM*Math.tan(deg*Math.PI/180);
const of = (fn, to = toPx, at = p) => SG.measure(sq, to, at, fill(at, fn));

ok(of(() => 90).deg === 0, 'level ground has no slope');
const bluff = of((x, y) => 50 + Math.min(Math.max(0, x - X0 - size/2), 6)*rise(30));
ok(Math.abs(bluff.deg - 30) < 1 && bluff.north === 0, `a bluff of 30 degrees on a sliver of the square counts, and looks west (${bluff.deg})`);
const north = of((x, y) => 50 + Math.min(Math.max(0, y - Y0 - size/2), 6)*rise(30)), south = of((x, y) => 50 + Math.min(Math.max(0, Y0 + size/2 - y), 6)*rise(30));
ok(north.north === 1 && south.north === 0, 'one that falls to the north looks north, one that falls to the south does not');
const to = frame(100, 180), pt = SS.plan([sq], to, 40), k = 2**(pt.z - 12), turned = of((x, y) => 50 + Math.min(Math.max(0, y - 400000*k + 50*k), 6)*pt.pixelM*Math.tan(Math.PI/6), to, pt);
ok(turned.north === 0, 'on a map turned upside down the same slope looks south');
ok(of((x, y) => x < X0 + size/2 ? (Math.round(x*7 + y*13) % 9) - 100 : 90).deg === 0, 'noise in the water is no cliff');
ok(of(() => 0) === null, 'a square of nothing but water is not measured');

const list = (degs, n = {}) => degs.map((deg, x) => ({ x, y:0, deg, north:n[x] || 0 })), xs = l => SG.pick(l).map(q => q.x).join(), low = Array(54).fill(8);
ok(xs(list([30, 28, 27, 26, ...low])) === '0,1,2', 'the steepest 5% of the squares are picked, rounded up');
ok(xs(list([30, 28, 27, 26, ...low], { 1:0.8 })) === '0,2', 'but for one that looks north, whose place nobody takes');
ok(xs(list([19, 18, 17, ...low])) === '' && xs([]) === '', `flat country gets none: nothing reaches ${SG.MIN_DEG} degrees`);
const potomac = list([36.4, 36, 28.8, 25.3, 24.1, 22.4, 18.7, ...Array(116).fill(12)], { 1:0.96, 2:0.84, 3:0.66, 4:0.72 });
ok([0, 3, 10, 16].every(n => xs(potomac.slice(0, potomac.length - n)) === '0,5'), 'the bluffs of the Potomac keep their two cliffs with a few squares more or less in the region');
ok(SG.measure(sq, toPx, p, new Map()) === null, 'ground whose elevation did not load is not called flat');
const row = Array.from({ length:12 }, (_, x) => ({ x, y:0 })), pr = SS.plan(row, toPx, 40), degs = [1, 1, 2, 5, 5, 6, 12, 12, 13, 27, 28, 30], kr = 2**(pr.z - 12);
const climb = x => { let h = 50; for (let k = 0; k < 12; k++) h += Math.min(Math.max(0, x - (200000 + (k + .5)*100)*kr), 6)*pr.pixelM*Math.tan(degs[k]*Math.PI/180); return h; };
const sv = SG.survey([...row, { x:500, y:0 }], toPx, pr, fill(pr, climb));
ok(sv.by.length === 12 && sv.by.every((q, k) => Math.abs(q.deg - degs[k]) < 1) && sv.pixelM === pr.pixelM && sv.sheer.map(q => q.x).join() === '11', `a region's squares are measured and the steepest marked, the one that did not load left out (${sv.by.map(q => q.deg).join(' ')})`);
console.log(fails ? `\n${fails} failed` : '\nall passed'); process.exit(fails ? 1 : 0);
