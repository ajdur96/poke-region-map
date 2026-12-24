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
const more = load(path.join(__dirname, 'fixtures', 'moreLandmarks.json')), city = load(path.join(__dirname, 'fixtures', 'cityLandmarks.json')), kanto = load(path.join(__dirname, 'fixtures', 'kantoLandmarks.json')), caves = load(path.join(__dirname, 'fixtures', 'caves.json')), ruins = load(path.join(__dirname, 'fixtures', 'ruins.json')), approved = load(path.join(ROOT, 'overworld', 'approvedPairs.json'));
const { kinds, looks } = load(path.join(ROOT, 'overworld', 'landmarks.json')), GRASS = 1;
const Pit = require('./pit.js'), Mountain = require('./mountain.js');
const legalPair = (d, a, b) => ((R.compat[d][a][b >>> 5] >>> (b & 31)) & 1) === 1, plainGrass = R.states.findIndex(s => s.free && s.id === GRASS);
const failures = [], check = (cond, msg) => { if (!cond) failures.push(msg); console.log((cond ? 'PASS ' : 'FAIL ') + msg); };
const clone = o => JSON.parse(JSON.stringify(o));

check(JSON.stringify(REGIONS.landmarks()) === JSON.stringify(fx) && JSON.stringify(REGIONS.moreLandmarks()) === JSON.stringify(more) && JSON.stringify(REGIONS.cityLandmarks()) === JSON.stringify(city) && JSON.stringify(REGIONS.kantoLandmarks()) === JSON.stringify(kanto) && JSON.stringify(REGIONS.caves()) === JSON.stringify(caves) && JSON.stringify(REGIONS.ruins()) === JSON.stringify(ruins), 'landmark fixtures equal a fresh makeFixture');
check(Object.values(kinds).flat().every(l => looks[l] && rules.landmarks[l]), 'every kind has a look, and every look is in the rule set');
{ // every pair is Emerald's, except in the looks the owner approved by eye, and there each one is listed
  let bad = 0; const own = new Set();
  for (const [name, l] of Object.entries(looks)){ const V = G.kbIndex(kb, l.secondary || 'petalburg'), K = G.kbIndex(kb, l.secondary || 'petalburg', approved), w = l.cells[0].length, h = l.cells.length, at = (x, y) => (l.cells[y] || [])[x] ?? (l.sea ? 368 : GRASS);
    for (let y = -1; y < h; y++) for (let x = -1; x < w; x++){ for (const [d, p] of [['east', at(x, y)*1024 + at(x + 1, y)], ['south', at(x, y)*1024 + at(x, y + 1)]]){ if (!K.pairs[d].has(p)) bad++; if (!V.pairs[d].has(p)) own.add(name); } } }
  check(bad === 0, `every pair of tiles in every look, on open grass, occurs in Emerald or is approved (${bad} don't)`);
  check([...own].sort().join() === 'brownCave,devon,junkyard,lavaCave,museum,oldFort,pokemonMansion,powerPlant,sewerArch,stoneAvenue,stoneDoorYard,tanoby,tower,trickHouse', `only the fourteen looks approved by eye use pairs of their own (${[...own].sort().join(', ')})`);
}
const r = runPair(fx, { kb, rules:R }), r2 = runPair(more, { kb, rules:R }), r3 = runPair(city, { kb, rules:R }), r4 = runPair(kanto, { kb, rules:R }), r5 = runPair(caves, { kb, rules:R });
const peak = load(path.join(__dirname, 'fixtures', 'peak.json')), r6 = runPair(peak, { kb, rules:R }), r7 = runPair(ruins, { kb, rules:R });
check(r.ok && r2.ok && r3.ok && r4.ok && r5.ok && r7.ok, `the six landmark regions solve and pass both gates (${[r, r2, r3, r4, r5, r7].map(q => q.ms).join(', ')} ms)`);
check(!Object.keys(r.gates.technical.approvedPairsUsed).length && !runPair(more, { kb, rules:R, approved:{ sets:[] } }).ok, 'the first region needs no approved pair; the second is refused without them');
{
  const put = [...r.squares, ...r2.squares, ...r3.squares, ...r4.squares, ...r5.squares, ...r7.squares].filter(q => q.landmark && !['mountain', 'pit', 'volcano'].includes(q.landmark.look));     // those are drawn by mountain.js and pit.js, tested below
  check(new Set(put.map(q => q.landmark.look)).size === Object.values(looks).filter(l => !l.sea).length, `the six regions show every look on land (${put.length})`);
  check(put.every(q => { const m = q.landmark, l = looks[m.look]; return l.cells.every((row, y) => row.every((id, x) => id === GRASS || (q.blocks[(m.y + y)*N + m.x + x] & 0x3ff) === id)); }), 'each look stands whole, tile for tile');
  check(put.every(q => q.secondary === (q.landmark.secondary || 'petalburg')), "each square uses its look's tileset");
  check(put.every(q => q.blocks.every((b, c) => (b & 0x3ff) < 512 || (Math.min(c % N, N - 1 - c % N) >= G.SEAM_BAND && Math.min((c/N) | 0, N - 1 - ((c/N) | 0)) >= G.SEAM_BAND))), "tiles of the look's own tileset keep clear of every edge");
  const signs = q => q.blocks.filter(b => (b & 0x3ff) === 3).length; check(put.every(q => signs(q) === looks[q.landmark.look].cells.flat().filter(id => id === 3).length), "no stray signs in a landmark's square");
}
{ // a mountain runs off the top of its square, nobody climbs it, and its end is never on screen
  const i = r5.squares.findIndex(q => q.landmark && q.landmark.look === 'mountain'), q = r5.squares[i], m = q.landmark, V = G.kbIndex(kb, 'petalburg'), id = (x, y) => q.blocks[y*N + x] & 0x3ff, shut = (x, y) => (q.blocks[y*N + x] >> 10) & 3;
  check(m.offTop && m.y === 0 && m.h >= 11 && m.door[1] === m.h - 1, `the mountain stands at the top edge, ${m.h} tiles tall`);
  let odd = 0, open = 0; for (let y = 0; y < m.h; y++) for (let x = m.x - 1; x < m.x + m.w; x++){ if (!V.pairs.east.has(id(x, y)*1024 + id(x + 1, y))) odd++; if (!V.pairs.south.has(id(x, y)*1024 + id(x, y + 1))) odd++; if (id(x, y) === 113 && !shut(x, y)) open++; }
  check(odd === 0, "every pair of tiles on and round the mountain is Emerald's own"); check(open === 0, 'nobody can stand on the mountain');
  const maps = r5.squares.map(s => ({ blocks:s.blocks.slice(), w:N, h:N, ports:s.openings, x:s.x, y:s.y, sec:s.secondary, planned:true, landmark:s.landmark }));
  check(G.gameplay(kb, 'rustboro', maps, r5.seams || caves.seams).pass, 'the region passes the gate');
  for (let y = 1; y < m.h; y++) maps[i].blocks[y*N + 3] = 1 | (3 << 12);                    // a path up beside it
  check(G.gameplay(kb, 'rustboro', maps, r5.seams || caves.seams).issues.some(s => s.rule === 'the top of a mountain is in sight'), 'a path to where the rock ends is refused');
}
{ // with a square to its north a mountain stands whole: closed all round, its top out of the frame from the door, nobody on it
  check(JSON.stringify(REGIONS.peak()) === JSON.stringify(peak) && r6.ok, 'the peak region solves');
  const i = r6.squares.findIndex(q => q.landmark && q.landmark.look === 'mountain'), q = r6.squares[i], m = q.landmark, V = G.kbIndex(kb, 'petalburg'), id = (x, y) => q.blocks[y*N + x] & 0x3ff, shut = (x, y) => (q.blocks[y*N + x] >> 10) & 3;
  check(!m.offTop && m.y > 0 && m.h > 9 && m.door[1] === m.y + m.h - 1, `a whole mountain, ${m.w} by ${m.h} tiles`);
  let odd = 0; for (let y = m.y - 1; y < m.y + m.h; y++) for (let x = m.x - 1; x < m.x + m.w; x++){ if (!V.pairs.east.has(id(x, y)*1024 + id(x + 1, y))) odd++; if (!V.pairs.south.has(id(x, y)*1024 + id(x, y + 1))) odd++; }
  check(odd === 0, "every pair of tiles on and round it is Emerald's own");
  // walk in from the row below the door: the rock keeps everyone off, back and sides too
  const seen = new Set([(m.door[1] + 1)*N + m.door[0]]), on = new Set(); for (const s of Mountain.peak(R.relief, 18, 16, 5, legalPair, plainGrass).cells) if (s !== null) on.add(R.states[s].id);
  for (const c of seen) for (const d of [1, -1, N, -N]){ const n = c + d, x = n % N, y = (n/N) | 0; if (n < 0 || n >= N*N || Math.abs(x - c % N) > 1 || seen.has(n) || shut(x, y) || n === m.door[1]*N + m.door[0]) continue; seen.add(n); }
  check(![...seen].some(c => on.has(q.blocks[c] & 0x3ff) && c % N >= m.x && c % N < m.x + m.w && c/N >= m.y && c/N < m.y + m.h), 'nobody can walk onto the mountain');
  const maps = r6.squares.map(s => ({ blocks:s.blocks, w:N, h:N, ports:s.openings, x:s.x, y:s.y, sec:s.secondary, planned:true, landmark:s.landmark })); check(G.gameplay(kb, 'rustboro', maps, r6.seams || peak.seams).pass, 'the peak region passes the gate');
  // fifty draws of each size: nearly all hold together, and no two look alike
  for (const [w, h] of Mountain.PEAKS){ const all = Array.from({ length:50 }, (_, s) => Mountain.peak(R.relief, w, h, s*99991 + 5, legalPair, plainGrass)).filter(Boolean); check(all.length >= 48 && new Set(all.map(p => p.cells.join())).size === all.length, `${all.length} of 50 mountains of ${w} by ${h} hold together, all different`); }
}
{ // a volcano: a whole mountain of the red rock with one crater on its top, no two alike, only pairs of Emerald's or listed ones
  const q = r6.squares.find(q => q.landmark && q.landmark.look === 'volcano'), m = q.landmark, lava = q.blocks.filter(b => (b & 0x3ff) === 701).length, far = q.blocks.every((b, c) => (b & 0x3ff) < 512 || [c % N, (c/N) | 0].every(v => v >= 8 && v < N - 8));
  check(q.secondary === 'lavaridge' && lava === 3 && m.h > 9 && far, `the volcano stands clear of the square's edges, ${m.w} by ${m.h} tiles`);
  for (const [w, h] of Mountain.PEAKS){ const all = Array.from({ length:30 }, (_, s) => Mountain.peak(R.volcano, w, h, s*99991 + 5, legalPair, plainGrass)).filter(Boolean); check(all.length >= 28 && new Set(all.map(p => p.cells.join())).size === all.length, `${all.length} of 30 volcanoes of ${w} by ${h} hold together, all different`); }
}
{ // a pit is entered by its stairs alone
  const q = r5.squares.find(q => q.landmark && q.landmark.look === 'pit'), m = q.landmark, D = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const walk = (x, y) => !((q.blocks[y*N + x] >> 10) & 3), level = (c, n) => { const a = q.blocks[c] >> 12, b = q.blocks[n] >> 12; return a === b || !a || !b; }, stairs = new Set([175, 207]), flood = (from, stop) => { const seen = new Set([from]); for (const c of seen) for (const [dx, dy] of D){ const x = c % N + dx, y = ((c/N) | 0) + dy, n = y*N + x; if (x >= 0 && y >= 0 && x < N && y < N && !seen.has(n) && walk(x, y) && level(c, n) && !(stop && stairs.has(q.blocks[n] & 0x3ff))) seen.add(n); } return seen; };
  const below = flood((m.door[1] + 1)*N + m.door[0], true);
  check(below.size > 15 && [...below].every(c => { const x = c % N, y = (c/N) | 0; return x > m.x && y > m.y && x < m.x + m.w - 1 && y < m.y + m.h - 1; }), `a pit's floor is closed in but for the stairs (${below.size} tiles)`);
  check(flood((m.door[1] + 1)*N + m.door[0], false).size > below.size + 100, 'the stairs lead up out of it');
  const G1 = R.states.findIndex(s => s.free && s.id === GRASS), shapes = new Set(); let none = 0;
  for (let k = 0; k < 40; k++){ const p = Pit.pit(rules.relief, ...Pit.SIZES[k % Pit.SIZES.length], k*31, legalPair, G1); if (p) shapes.add(p.cells.join()); else none++; }
  check(none === 0 && shapes.size > 30, `pits differ from each other (${shapes.size} shapes of 40)`);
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
  const u = fromPlan({ per, cw:2*per, ch:per, mass:Array(2*per*per).fill(0), squares:[sq(0), sq(1)], landmarks:[{ x:0, y:0, kind:'cave', goes:'up' }, { x:1, y:0, kind:'cave', goes:'down' }] }, { seed:1 });
  const red = fromPlan({ per, cw:2*per, ch:per, mass:Array(2*per*per).fill(0), squares:[sq(0), sq(1)], landmarks:[{ x:0, y:0, kind:'volcanic' }] }, { seed:1 });
  check(red.fixture.squares[0].landmark.look === 'volcano', 'a lava cave is a volcano');
  { // the temperature at a peak: the climate map's, colder by 6.5 °C for each km its ground stands above the land round it; the sea isn't land
    const plan = (over = {}) => fromPlan({ per, cw:2*per, ch:per, mass:Array(2*per*per).fill(0), squares:[sq(0), sq(1)], landmarks:[{ x:0, y:0, kind:'cave', goes:'up' }, { x:1, y:0, kind:'cave', goes:'down' }], sub:2, elev:[1000, 3000, 0, 0, 1000, 1000, 0, 0], terrain:[1, 1, 1, 1, 1, 0, 1, 1], temp:[5, 9], ...over }, { seed:1 }).fixture.squares.map(q => q.landmark.peakTemp);
    const at = m => Math.round((5 - 6.5*(3000 - m)/1000)*10)/10;
    check(plan()[0] === at(5000/3) && plan()[1] === undefined && plan({ kmPerSquare:1 })[0] === at(5000/7), `a peak's temperature from the climate map and its height (${plan()[0]} °C); a cave that goes down has none`);
    check(plan({ temp:undefined })[0] === undefined && plan({ temp:[null, 9] })[0] === undefined && plan({ temp:[NaN, 9] })[0] === undefined && plan({ elev:undefined })[0] === undefined, 'no climate or no height, no temperature');
  }
  const mines = fromPlan({ per, cw:2*per, ch:per, mass:Array(2*per*per).fill(0), squares:[sq(0), sq(1)], landmarks:[{ x:0, y:0, kind:'mine' }, { x:1, y:0, kind:'mine', goes:'down' }] }, { seed:1 });
  check(mines.fixture.squares.every(q => q.landmark.look === 'pit'), 'a mine is always a pit');
  check(u.fixture.squares.map(q => q.landmark.look).join() === 'mountain,pit', 'a cave that goes up is a mountain, the first that goes down a pit');
  check(p.fixture.squares[0].landmark.look === 'mound' && !p.fixture.squares[1].landmark && p.notes.some(n => /no look for a volcano/.test(n)), 'fromPlan gives each kind its look and reports one that has none');
}
{ const pkg = path.join(ROOT, 'tests', 'fixtures', 'landmarks-package', 'maps');
  for (const [res, name, dir] of [[r, 'Landmarks', pkg], [r2, 'MoreLandmarks', pkg.replace('landmarks-package', 'more-landmarks-package')], [r3, 'CityLandmarks', pkg.replace('landmarks-package', 'city-landmarks-package')], [r4, 'KantoLandmarks', pkg.replace('landmarks-package', 'kanto-landmarks-package')], [r5, 'Caves', pkg.replace('landmarks-package', 'caves-package')], [r6, 'Peak', pkg.replace('landmarks-package', 'peak-package')], [r7, 'Ruins', pkg.replace('landmarks-package', 'ruins-package')]])
  check(res.squares.every(q => { const b = load(path.join(dir, `${name}_${q.x}_${q.y}.json`)).blocks; return q.blocks.every((v, c) => b.metatile[(c/N) | 0][c % N] === (v & 0x3ff)); }), `the ${name} package is the current solve`); }
console.log(failures.length ? `\n${failures.length} failed` : '\nall passed');
process.exit(failures.length ? 1 : 0);
