// O8a tests: landmarks. Every look stands in its square, whole, with a way to its door (Node, picked up by CI).
// Usage: node overworld/solver/testLandmarks.js
'use strict';
const fs = require('fs'), path = require('path');
const S = require('./solver.js'), G = require('./gates.js');
const { REGIONS } = require('./makeFixture.js'), { runPair } = require('./runPair.js'), { fromPlan } = require('./fromPlan.js');

const ROOT = path.join(__dirname, '..', '..'), load = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const kb = G.withAdded(load(path.join(ROOT, 'overworld', 'metatileKb.json')), load(path.join(ROOT, 'engine', 'bridgeEnds', 'metatiles.json')));
const rules = load(path.join(__dirname, 'rules-rustboro.json')), R = S.loadRules(rules), fx = load(path.join(__dirname, 'fixtures', 'landmarks.json')), N = fx.N;
const { kinds, looks } = load(path.join(ROOT, 'overworld', 'landmarks.json')), GRASS = 1;
const failures = [], check = (cond, msg) => { if (!cond) failures.push(msg); console.log((cond ? 'PASS ' : 'FAIL ') + msg); };
const clone = o => JSON.parse(JSON.stringify(o));

check(JSON.stringify(REGIONS.landmarks()) === JSON.stringify(fx), 'landmarks fixture equals a fresh makeFixture');
check(Object.values(kinds).every(l => looks[l] && rules.landmarks[l]), 'every kind has a look, and every look is in the rule set');
{ // vanilla pairs only: no approved pair is counted here
  let bad = 0;
  for (const l of Object.values(looks)){ const K = G.kbIndex(kb, l.secondary || 'petalburg'), w = l.cells[0].length, h = l.cells.length, at = (x, y) => (l.cells[y] || [])[x] ?? GRASS;
    for (let y = -1; y < h; y++) for (let x = -1; x < w; x++){ if (!K.pairs.east.has(at(x, y)*1024 + at(x + 1, y))) bad++; if (!K.pairs.south.has(at(x, y)*1024 + at(x, y + 1))) bad++; } }
  check(bad === 0, `every pair of tiles in every look, on open grass, occurs in Emerald (${bad} don't)`);
}
const r = runPair(fx, { kb, rules:R });
check(r.ok, `landmarks solves and passes both gates (${r.ms} ms)`);
{
  const put = r.squares.filter(q => q.landmark);
  check(new Set(put.map(q => q.landmark.look)).size === Object.keys(looks).length, `the region shows every look (${put.length})`);
  check(put.every(q => { const m = q.landmark, l = looks[m.look]; return l.cells.every((row, y) => row.every((id, x) => id === GRASS || (q.blocks[(m.y + y)*N + m.x + x] & 0x3ff) === id)); }), 'each look stands whole, tile for tile');
  check(put.every(q => q.secondary === (q.landmark.secondary || 'petalburg')), "each square uses its look's tileset");
  check(put.every(q => q.blocks.every((b, c) => (b & 0x3ff) < 512 || (Math.min(c % N, N - 1 - c % N) >= G.SEAM_BAND && Math.min((c/N) | 0, N - 1 - ((c/N) | 0)) >= G.SEAM_BAND))), "tiles of the look's own tileset keep clear of every edge");
  const signs = q => q.blocks.filter(b => (b & 0x3ff) === 3).length; check(put.every(q => signs(q) === looks[q.landmark.look].cells.flat().filter(id => id === 3).length), "no stray signs in a landmark's square");
}
{ // the gate sees a door that is walled off
  const maps = r.squares.map(q => ({ blocks:q.blocks.slice(), w:N, h:N, ports:q.openings, x:q.x, y:q.y, sec:q.secondary, planned:true, landmark:q.landmark }));
  const m = maps.find(q => q.landmark && q.landmark.look === 'mound'), [x, y] = m.landmark.door; m.blocks[(y + 1)*N + x] |= 1 << 10;
  check(G.gameplay(kb, 'rustboro', maps, r.seams).issues.some(q => q.rule === 'landmark door out of reach'), 'a door nobody can walk up to is refused');
}
{ // a dirt road moves aside for a look in its way; where nothing fits, the square is refused with the reason
  const f = clone(fx), q = f.squares.find(s => s.landmark.look === 'institute'); q.path = q.trail; q.trail = [];
  const s = S.solveRegion(R, f), i = f.squares.indexOf(q); check(s.ok && [...s.squares[i].reserved].includes(1), 'a road is planned again round a big building');
  const g = clone(fx); g.squares[0].landmark = { kind:'x', look:'nothing' }; check(/no landmark look/.test(S.solveRegion(R, g).reject || ''), 'an unknown look is refused');
}
{ // fromPlan: a kind without a look yet is reported, not guessed
  const per = 9, line = Array.from({ length:per }, (_, k) => 4*per + k), sq = x => ({ x, y:0, role:'traverse', ports:x ? { W:4 } : { E:4 }, path:[], trail:line, junction:null, cells:[] });
  const p = fromPlan({ per, cw:2*per, ch:per, mass:Array(2*per*per).fill(0), squares:[sq(0), sq(1)], landmarks:[{ x:0, y:0, kind:'cave' }, { x:1, y:0, kind:'wreck' }] }, { seed:1 });
  check(p.fixture.squares[0].landmark.look === 'mound' && !p.fixture.squares[1].landmark && p.notes.some(n => /no look for a wreck/.test(n)), 'fromPlan gives each kind its look and reports one that has none');
}
{ const pkg = path.join(ROOT, 'tests', 'fixtures', 'landmarks-package', 'maps');
  check(r.squares.every(q => { const b = load(path.join(pkg, `Landmarks_${q.x}_${q.y}.json`)).blocks; return q.blocks.every((v, c) => b.metatile[(c/N) | 0][c % N] === (v & 0x3ff)); }), 'tests/fixtures/landmarks-package is the current solve'); }
console.log(failures.length ? `\n${failures.length} failed` : '\nall passed');
process.exit(failures.length ? 1 : 0);
