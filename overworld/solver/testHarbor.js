// O8a tests: a plan with a bay over square corners, a sea route and dirt from town to town (Node, picked up by CI).
// Usage: node overworld/solver/testHarbor.js
'use strict';
const fs = require('fs'), path = require('path');
const S = require('./solver.js'), G = require('./gates.js');
const { loadKb } = require('./loadKb.js');
const { REGIONS, makeHarborFixture } = require('./makeFixture.js'), { runPair } = require('./runPair.js');

const ROOT = path.join(__dirname, '..', '..'), load = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const kb = loadKb();
const R = S.loadRules(load(path.join(__dirname, 'rules-rustboro.json'))), fx = load(path.join(__dirname, 'fixtures', 'harbor.json')), N = fx.N, per = fx.per;
const failures = [], check = (cond, msg) => { if (!cond) failures.push(msg); console.log((cond ? 'PASS ' : 'FAIL ') + msg); };
const at = (f, x, y) => f.squares.find(q => q.x === x && q.y === y), clone = o => JSON.parse(JSON.stringify(o));

check(JSON.stringify(REGIONS.harbor()) === JSON.stringify(fx), 'harbor fixture equals a fresh makeFixture');
{ // the plan
  const made = makeHarborFixture('harbor', 9101); check(!made.bad.length, `every square's openings are joined over dry ground and bridges (${made.bad.length} not)`);
  const wet = (x, y) => { const q = at(fx, Math.floor(x/per), Math.floor(y/per)); return q ? q.water[(y % per)*per + x % per] === '1' : null; };
  let touch = 0; for (let y = 0; y < 6*per; y++) for (let x = 0; x < 6*per; x++){ const [a, b, c, d] = [wet(x, y), wet(x + 1, y), wet(x, y + 1), wet(x + 1, y + 1)]; if (a !== null && b !== null && c !== null && d !== null && a === d && b === c && a !== b) touch++; }
  check(touch === 0, 'no two bodies of water touch only at a corner');
  const real = fx.squares.filter(q => !q.look), look = fx.squares.filter(q => q.look);
  check(real.length === 8 && look.length > 0 && fx.squares.slice(0, 8).every(q => !q.look), `the region's own squares come first, then ${look.length} seen past the edge`);
  check(fx.diagonals.length > 0, `squares that meet at a wet corner are joined past it (${fx.diagonals.length})`);
}
{ // dirt runs from town to town or not at all
  const dirt = q => q.town ? Object.keys(q.ports).filter(s => !(q.quiet || []).includes(s)) : Object.entries(q.ports).filter(([s, t]) => q.path.includes(s === 'E' ? t*per + per - 1 : s === 'W' ? t*per : s === 'S' ? (per - 1)*per + t : t)).map(([s]) => s);
  const ends = fx.squares.filter(q => dirt(q).length === 1);
  check(ends.length === 2 && ends.every(q => q.town), `the dirt road ends in two towns (${ends.map(q => `${q.x},${q.y}`).join(' and ')})`);
  check(at(fx, 1, 2).path.length === 0 && at(fx, 1, 1).quiet.join() === 'S', 'the other route is a grass trail, and the town knows which side it leaves on');
}
const r = runPair(fx, { kb, rules:R });
check(r.ok, `harbor solves, every pair legal or approved, squares past the edge included (${r.ms} ms)`);
{
  const road = (q, side) => { let n = 0; for (let k = 0; k < N; k++){ const c = side === 'S' ? (N - 1)*N + k : side === 'E' ? k*N + N - 1 : side === 'N' ? k : k*N; const id = q.blocks[c] & 0x3ff; if (dirtIds.has(id)) n++; } return n; };
  const dirtIds = new Set([R.road.fillState, ...Object.values(R.road.corners)].map(s => R.states[s].id)), town = at(r, 1, 1);
  check(road(town, 'E') === 3 && road(town, 'S') === 0, "the town's street leaves on the dirt road and not towards the grass trail");
  check(at(r, 2, 1).blocks.filter(b => dirtIds.has(b & 0x3ff)).length > 60, 'the square between them carries the road');
  check(r.squares.filter(q => q.look).every(q => q.blocks.every(b => ((b >> 10) & 3) !== 0)), 'nothing past the edge can be entered');
  const sea = r.gates.gameplay.ground[r.squares.findIndex(q => q.x === 4 && q.y === 3)];
  check(sea.sailed > 0 && sea.reached >= G.MIN_REACHED*sea.land, `the island square is reached by surfing (${sea.reached} of ${sea.land} tiles of land)`);
}
{ // the gates see a sea square cut off, and an edge left open
  const maps = r.squares.map(q => ({ blocks:q.blocks.slice(), w:N, h:N, ports:q.openings, x:q.x, y:q.y, sec:q.secondary, look:q.look, sea:q.sea, planned:!q.look }));
  const i = maps.findIndex(m => m.x === 3 && m.y === 3), cut = clone(maps);
  for (let k = 0; k < N; k++) for (const x of [30, 31]){ cut[i].blocks[k*N + x] |= 1 << 10; }
  const g = G.gameplay(kb, 'rustboro', cut, r.seams); check(!g.pass && g.issues.some(q => q.rule === 'sea route square never reached over water'), 'a sea square nobody can surf to is refused');
  const open = clone(maps), l = open.findIndex(m => m.look); open[l].blocks[5*N + 5] &= ~(3 << 10);
  const t = G.technical(kb, 'rustboro', open, r.seams, load(path.join(ROOT, 'overworld', 'approvedPairs.json'))); check(t.issues.some(q => q.rule === 'scenery tile the player could enter'), 'a square past the edge that could be entered is refused');
}
{ // a river between the towns that no bridge spans: its way over needs Surf (owner, 2026-12-23)
  const wide = load(path.join(__dirname, 'fixtures', 'wideRiver.json')), w = runPair(wide, { kb, rules:R }), q = at(wide, 2, 1); check(JSON.stringify(REGIONS.wideRiver()) === JSON.stringify(wide), 'wideRiver fixture equals a fresh makeFixture');
  check(q.swim && q.swim.map(g => g.join()).join('|') === 'W|E' && !q.crossings.length, 'the way between the towns swims, and no water gives way to it');
  check(w.ok, 'wideRiver solves, and both towns are reached');
  const maps = w.squares.map(q => ({ blocks:q.blocks, w:N, h:N, ports:q.openings, x:q.x, y:q.y, sec:q.secondary, look:q.look, sea:q.sea, planned:!q.look }));
  check(G.gameplay(kb, 'rustboro', maps, w.seams).issues.some(q => q.rule === 'opening does not reach opening'), 'a way that needs Surf and does not say so is refused');
  const dir = path.join(ROOT, 'tests', 'fixtures', 'wide-river-package', 'maps');
  check(w.squares.filter(q => !q.look).every(q => { const b = load(path.join(dir, `WideRiver_${q.x}_${q.y}.json`)).blocks; return q.blocks.every((v, c) => b.metatile[(c/N) | 0][c % N] === (v & 0x3ff)); }), "tests/fixtures/wide-river-package holds this solve");
}
{ // where the map ends on water (owner, 2026-12-24): a few loose stones, never a long row of them, and the other bank can be walked
  const stones = new Set(Object.values(R.water.rocks.boulder).flatMap(o => Object.values(o)).map(k => R.states[k].id));
  const rowOf = f => { const set = new Set(); let most = 0; for (const q of f.squares) q.blocks.forEach((b, c) => { if (stones.has(b & 0x3ff)) set.add(`${q.x*N + c % N},${q.y*N + ((c/N) | 0)}`); });
    for (const c of set) for (const [i, j] of [[1, 0], [0, 1]]){ const [x, y] = c.split(',').map(Number); let n = 1; while (set.has(`${x + i*n},${y + j*n}`)) n++; most = Math.max(most, n); } return [most, set.size]; };
  for (const name of ['rivers3x3', 'wideRiver', 'harbor']){
    const f = name === 'harbor' ? r : runPair(load(path.join(__dirname, 'fixtures', `${name}.json`)), { kb, rules:R }), [most, all] = rowOf(f);
    check(all > 0 && most <= 3, `${name}: ${all} stones, no row of them longer than 3 (${most})`);
  }
  const Open = require('./open.js'), n = 12, ground = new Uint8Array(n*n).fill(Open.CLOSED);
  for (let y = 0; y < n; y++) for (const x of [1, 2, 8, 9]) ground[y*n + x] = Open.OPEN;
  check(Open.staysJoined(ground, n, new Set([5*n + 1])) && !Open.staysJoined(ground, n, new Set([5*n + 8, 5*n + 9])), 'each bank of a river stays in one piece, whichever side it is on');
}
console.log(failures.length ? `\n${failures.length} failed` : '\nall passed');
process.exit(failures.length ? 1 : 0);
