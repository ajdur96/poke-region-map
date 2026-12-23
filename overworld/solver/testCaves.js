// D4 tests: the floors behind the doors of caves, sea caves and mines (Node, node-tests CI job).
// Usage: node overworld/solver/testCaves.js
'use strict';
const fs = require('fs'), path = require('path');
const G = require('./gates.js'), Cave = require('./cave.js'), I = require('./interiors.js');
const { loadKb } = require('./loadKb.js');

const ROOT = path.join(__dirname, '..', '..'), load = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const kb = loadKb(), rules = load(path.join(__dirname, 'rules-cave.json')), SEEDS = 12;
const failures = [], check = (cond, msg) => { if (!cond) failures.push(msg); console.log((cond ? 'PASS ' : 'FAIL ') + msg); };

// every pair a look may use is one Emerald shows
for (const [name, L] of Object.entries(rules.looks)){ const K = G.kbIndex(kb, L.secondary); check(['east', 'south'].every(d => L[d].every(([a, b]) => K.pairs[d].has(a*1024 + b))), `${name}: every pair is Emerald's own (${L.east.length + L.south.length})`); }

const KIND = Object.fromEntries(Object.entries(I.LOOK).map(([k, l]) => [l, k]));
const squares = (kind, look) => Array.from({ length:SEEDS }, (_, x) => ({ x, y:0, landmark:{ kind, look, door:[9, 9] } }));
for (const [look, kind] of Object.entries(KIND)) for (const goes of ['down', 'up']){
  const list = I.interiors(squares(kind, goes === 'up' ? 'mountain' : 'pit'), rules, 4242), g = G.inside(kb, list), floors = list.flatMap(l => l.floors);
  check(g.pass, `${SEEDS} caves in the ${look} look that go ${goes}: zero illegal pairs, every way and every open tile reached (${g.pairsChecked} pairs)${g.pass ? '' : ' ' + JSON.stringify(g.issues.slice(0, 4))}`);
  check(new Set(floors.map(f => f.blocks.join())).size === floors.length, `${look}, ${goes}: ${floors.length} floors, no two alike`);
  check(list.every(l => l.floors.map(f => f.name).join() === (goes === 'up' ? '1F,2F,3F' : '1F,B1F,B2F')), `${look}, ${goes}: floors named as in the encounter tables`);
}
{ // the way on is far from the way in, and the same seed gives the same cave
  const L = rules.looks.granite, a = Cave.floors(L, 'down', 5), b = Cave.floors(L, 'down', 5);
  check(JSON.stringify(a) === JSON.stringify(b), 'the same seed draws the same cave');
  check(a.every((f, k) => f.steps >= Cave.FLOORS[k].steps), `the way on lies far from the way in (${a.map(f => f.steps).join(', ')} steps)`);
}
{ // the gate catches its faults
  const [l] = I.interiors(squares('cave', 'pit').slice(0, 1), rules, 1), copy = f => { const c = JSON.parse(JSON.stringify(l)); f(c.floors[0]); return G.inside(kb, [c]).issues.map(i => i.rule).join(); };
  check(/unattested/.test(copy(f => { f.blocks[5*f.w + 5] = 1; })), 'gate: a tile from outdoors is caught');
  check(/way on/.test(copy(f => { for (const d of [-1, 1, -f.w, f.w]) f.blocks[f.ways.on[1]*f.w + f.ways.on[0] + d] |= 1 << 10; })), 'gate: a walled-in ladder is caught');
  check(/edge of a floor/.test(copy(f => { f.blocks[0] = 529 | (3 << 12); })), 'gate: an open edge is caught');
}
{ // the committed package is this solve, its doors and ladders leading to each other
  const fx = load(path.join(__dirname, 'fixtures', 'caves.json')), { runPair } = require('./runPair.js'), r = runPair(fx, { kb }), dir = path.join(ROOT, 'tests', 'fixtures', 'caves-package', 'maps');
  const file = (q, name) => load(path.join(dir, `Caves_${q.x}_${q.y}${name ? `_${name}` : ''}.json`)), byId = new Map(fs.readdirSync(dir).map(f => load(path.join(dir, f))).map(m => [m.map.id, m.map]));
  check(r.interiors.length > 1 && r.interiors.every(i => i.floors.every(f => { const b = file(r.squares[i.square], f.name).blocks; return f.blocks.every((v, c) => b.metatile[(c/f.w) | 0][c % f.w] === (v & 0x3ff)); })), `tests/fixtures/caves-package holds this solve's floors (${r.interiors.length} caves)`);
  const warps = [...byId.values()].flatMap(m => m.warp_events.map((w, i) => ({ m, i, w })));
  check(warps.length === 2*3*r.interiors.length && warps.every(({ m, i, w }) => { const back = byId.get(w.dest_map).warp_events[w.dest_warp_id]; return back && back.dest_map === m.id && +back.dest_warp_id === i; }), `every door and ladder leads back to where it was taken (${warps.length} ends)`);
}
console.log(failures.length ? `${failures.length} failed` : 'all passed'); process.exit(failures.length ? 1 : 0);
