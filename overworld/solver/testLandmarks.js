// O8a tests: landmarks. Every look stands in its square, whole, with a way to its door (Node, picked up by CI).
// Usage: node overworld/solver/testLandmarks.js
'use strict';
const fs = require('fs'), path = require('path');
const S = require('./solver.js'), G = require('./gates.js');
const { loadKb } = require('./loadKb.js');
const { REGIONS } = require('./makeFixture.js'), { runPair } = require('./runPair.js'), { fromPlan } = require('./fromPlan.js');

const ROOT = path.join(__dirname, '..', '..'), load = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const kb = loadKb();
const rules = load(path.join(__dirname, 'rules-rustboro.json')), R = S.loadRules(rules), fx = load(path.join(__dirname, 'fixtures', 'landmarks.json')), N = fx.N;
const more = load(path.join(__dirname, 'fixtures', 'moreLandmarks.json')), city = load(path.join(__dirname, 'fixtures', 'cityLandmarks.json')), kanto = load(path.join(__dirname, 'fixtures', 'kantoLandmarks.json')), caves = load(path.join(__dirname, 'fixtures', 'caves.json')), approved = load(path.join(ROOT, 'overworld', 'approvedPairs.json'));
const { kinds, looks } = load(path.join(ROOT, 'overworld', 'landmarks.json')), GRASS = 1;
const failures = [], check = (cond, msg) => { if (!cond) failures.push(msg); console.log((cond ? 'PASS ' : 'FAIL ') + msg); };
const clone = o => JSON.parse(JSON.stringify(o));

check(JSON.stringify(REGIONS.landmarks()) === JSON.stringify(fx) && JSON.stringify(REGIONS.moreLandmarks()) === JSON.stringify(more) && JSON.stringify(REGIONS.cityLandmarks()) === JSON.stringify(city) && JSON.stringify(REGIONS.kantoLandmarks()) === JSON.stringify(kanto) && JSON.stringify(REGIONS.caves()) === JSON.stringify(caves), 'landmark fixtures equal a fresh makeFixture');
check(Object.values(kinds).flat().every(l => looks[l] && rules.landmarks[l]), 'every kind has a look, and every look is in the rule set');
{ // every pair is Emerald's, except in the looks the owner approved by eye, and there each one is listed
  let bad = 0; const own = new Set();
  for (const [name, l] of Object.entries(looks)){ const V = G.kbIndex(kb, l.secondary || 'petalburg'), K = G.kbIndex(kb, l.secondary || 'petalburg', approved), w = l.cells[0].length, h = l.cells.length, at = (x, y) => (l.cells[y] || [])[x] ?? (l.sea ? 368 : GRASS);
    for (let y = -1; y < h; y++) for (let x = -1; x < w; x++){ for (const [d, p] of [['east', at(x, y)*1024 + at(x + 1, y)], ['south', at(x, y)*1024 + at(x, y + 1)]]){ if (!K.pairs[d].has(p)) bad++; if (!V.pairs[d].has(p)) own.add(name); } } }
  check(bad === 0, `every pair of tiles in every look, on open grass, occurs in Emerald or is approved (${bad} don't)`);
  check([...own].sort().join() === 'brownCave,devon,junkyard,lavaCave,museum,pit,pokemonMansion,powerPlant,sewerArch,stoneDoorYard,tanoby,tower,trickHouse', `only the thirteen looks drawn for the owner use pairs of their own (${[...own].sort().join(', ')})`);
}
const r = runPair(fx, { kb, rules:R }), r2 = runPair(more, { kb, rules:R }), r3 = runPair(city, { kb, rules:R }), r4 = runPair(kanto, { kb, rules:R }), r5 = runPair(caves, { kb, rules:R });
check(r.ok && r2.ok && r3.ok && r4.ok && r5.ok, `the five landmark regions solve and pass both gates (${[r, r2, r3, r4, r5].map(q => q.ms).join(', ')} ms)`);
check(!Object.keys(r.gates.technical.approvedPairsUsed).length && !runPair(more, { kb, rules:R, approved:{ sets:[] } }).ok, 'the first region needs no approved pair; the second is refused without them');
{
  const put = [...r.squares, ...r2.squares, ...r3.squares, ...r4.squares, ...r5.squares].filter(q => q.landmark);
  check(new Set(put.map(q => q.landmark.look)).size === Object.values(looks).filter(l => !l.sea).length, `the five regions show every look on land (${put.length})`);
  check(put.every(q => { const m = q.landmark, l = looks[m.look]; return l.cells.every((row, y) => row.every((id, x) => id === GRASS || (q.blocks[(m.y + y)*N + m.x + x] & 0x3ff) === id)); }), 'each look stands whole, tile for tile');
  check(put.every(q => q.secondary === (q.landmark.secondary || 'petalburg')), "each square uses its look's tileset");
  check(put.every(q => q.blocks.every((b, c) => (b & 0x3ff) < 512 || (Math.min(c % N, N - 1 - c % N) >= G.SEAM_BAND && Math.min((c/N) | 0, N - 1 - ((c/N) | 0)) >= G.SEAM_BAND))), "tiles of the look's own tileset keep clear of every edge");
  const signs = q => q.blocks.filter(b => (b & 0x3ff) === 3).length; check(put.every(q => signs(q) === looks[q.landmark.look].cells.flat().filter(id => id === 3).length), "no stray signs in a landmark's square");
}
{ // a pit is entered by its stairs alone
  const q = r5.squares.find(q => q.landmark && q.landmark.look === 'pit'), m = q.landmark, l = looks.pit, walk = (x, y) => !((q.blocks[(m.y + y)*N + m.x + x] >> 10) & 3);
  const rim = [], h = l.cells.length, w = l.cells[0].length; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if ((x === 0 || y === 0 || x === w - 1 || y === h - 1) && walk(x, y)) rim.push(x);
  check(rim.join() === [l.entry[0], l.entry[0] + 1].join(), `a pit opens only at its stairs (${rim.length} tiles)`);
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
  const p = fromPlan({ per, cw:2*per, ch:per, mass:Array(2*per*per).fill(0), squares:[sq(0), sq(1)], landmarks:[{ x:0, y:0, kind:'cave' }, { x:1, y:0, kind:'volcano' }] }, { seed:1 });
  const c = fromPlan({ per, cw:2*per, ch:per, mass:Array(2*per*per).fill(0), squares:[sq(0), sq(1)], landmarks:[{ x:0, y:0, kind:'cave' }, { x:1, y:0, kind:'cave' }] }, { seed:1 });
  check(c.fixture.squares.map(q => q.landmark.look).join() === 'mound,brownCave', 'a second cave takes the second look');
  check(p.fixture.squares[0].landmark.look === 'mound' && !p.fixture.squares[1].landmark && p.notes.some(n => /no look for a volcano/.test(n)), 'fromPlan gives each kind its look and reports one that has none');
}
{ const pkg = path.join(ROOT, 'tests', 'fixtures', 'landmarks-package', 'maps');
  for (const [res, name, dir] of [[r, 'Landmarks', pkg], [r2, 'MoreLandmarks', pkg.replace('landmarks-package', 'more-landmarks-package')], [r3, 'CityLandmarks', pkg.replace('landmarks-package', 'city-landmarks-package')], [r4, 'KantoLandmarks', pkg.replace('landmarks-package', 'kanto-landmarks-package')], [r5, 'Caves', pkg.replace('landmarks-package', 'caves-package')]])
  check(res.squares.every(q => { const b = load(path.join(dir, `${name}_${q.x}_${q.y}.json`)).blocks; return q.blocks.every((v, c) => b.metatile[(c/N) | 0][c % N] === (v & 0x3ff)); }), `the ${name} package is the current solve`); }
console.log(failures.length ? `\n${failures.length} failed` : '\nall passed');
process.exit(failures.length ? 1 : 0);
