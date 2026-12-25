// D4 tests: what lies under the dive spots (diveSpot.js), and the coves some come up in (tools/overworld/drawCoves.py). Node, node-tests CI job.
// Usage: node overworld/solver/testDive.js
'use strict';
const fs = require('fs'), path = require('path');
const G = require('./gates.js'), D = require('./diveSpot.js'), { loadKb } = require('./loadKb.js'), { makeHarborFixture } = require('./makeFixture.js');

const ROOT = path.join(__dirname, '..', '..'), load = p => JSON.parse(fs.readFileSync(p, 'utf8')), N = 36, SEA = 368 | (1 << 12), SPOTS = 48;
const kb = loadKb(), rules = load(path.join(__dirname, 'rules-cave.json')), styles = load(path.join(ROOT, 'overworld', 'dungeonStyles.json')), { looks, kinds } = load(path.join(ROOT, 'overworld', 'landmarks.json'));
let failed = 0; const check = (ok, msg) => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };
// each look in the middle of a square of open sea
const names = kinds['dive-spot'], squares = Array.from({ length:SPOTS }, (_, k) => {
  const look = names[k % names.length], l = looks[look], w = l.cells[0].length, h = l.cells.length, x0 = (N - w) >> 1, y0 = (N - h) >> 1, blocks = Array(N*N).fill(SEA), at = ([x, y]) => [x0 + x, y0 + y];
  l.cells.forEach((row, y) => row.forEach((id, x) => { const [c, e] = kb.cells.general[id].slice().sort((a, b) => b[2] - a[2])[0]; blocks[(y0 + y)*N + x0 + x] = id | (c << 10) | (e << 12); }));
  return { x:k, y:0, w:N, blocks, secondary:'petalburg', landmark:{ kind:'dive-spot', look, x:x0, y:y0, door:at(l.door), ...(l.up ? { up:at(l.up), reward:at(l.reward) } : {}) } };
});
const make = seed => D.dives(squares, rules, styles, seed), list = make(4242), g = G.dives(kb, list, squares), coves = list.filter(d => d.look === 'cove'), chambers = list.filter(d => d.look === 'chamber');
check(g.pass, `${SPOTS} dive spots: only Emerald's own pairs, down and up again at the other end, and no other way there (${g.pairsChecked} pairs)${g.pass ? '' : ' ' + JSON.stringify(g.issues.slice(0, 4))}`);
check(coves.length === SPOTS/2 && chambers.length === SPOTS/2, 'half come up in a cove, half in a hidden chamber');
check(new Set(chambers.map(d => d.rooms[0].blocks.join())).size === chambers.length && new Set(list.map(d => d.seabed.blocks.join())).size === SPOTS, 'no two seabeds and no two chambers alike');
check(names.filter(n => n !== 'diveSpot').length === new Set(names.filter(n => n !== 'diveSpot').map(n => JSON.stringify(looks[n].cells))).size, `${names.length/2} coves, each of its own shape`);
check(list.every(d => styles.kinds['dive-spot'].rewards[d.look].includes(d.item)) && ['cove', 'chamber'].every(k => { const all = styles.kinds['dive-spot'].rewards[k], got = list.filter(d => d.look === k).slice(0, all.length).map(d => d.item); return new Set(got).size === all.length; }), 'a reward at the end of each, none twice before all have had a turn');
check(JSON.stringify(make(4242)) === JSON.stringify(list), 'the same seed draws the same');
{ // the plan: which comes first is up to the seed, and a bay too small for a cove still gets the plain one
  const at = (x, seed) => (makeHarborFixture('test', seed, { sea:[{ x, y:3, kind:'dive-spot' }] }).fixture.squares.find(q => q.x === x && q.y === 3).landmark || {}).look, looksAt = x => new Set(Array.from({ length:12 }, (_, k) => at(x, k)));
  const open = looksAt(6), bay = looksAt(3); check(open.has('diveSpot') && open.size > 3, `in open sea: ${[...open].join(', ')}`); check(bay.has('diveSpot') && !bay.has(undefined) && bay.size < open.size, `by the coast, where less fits: ${[...bay].join(', ')}`);
}
// what the gate looks for
const told = (k, change) => { const d = JSON.parse(JSON.stringify(list[k])), q = JSON.parse(JSON.stringify(squares)); change(d, q[d.square]); return new Set(G.dives(kb, [d], q).issues.map(i => i.rule)); }, c = coves[0].square, h = chambers[0].square;
check(told(c, (d, q) => { q.blocks = q.blocks.map(b => ([336, 337, 344, 345, 373, 374, 381, 382].includes(b & 0x3ff) ? SEA : b)); }).has('a cove that needs no dive'), 'gate: a cove open to the sea is caught');
check(told(h, d => { d.seabed.blocks[d.seabed.mouth[1]*N + d.seabed.mouth[0]] |= 1 << 10; }).size > 0, 'gate: a cave mouth nobody gets into is caught');
check(told(h, d => { const f = d.rooms[1]; for (let x = 0; x < f.w; x++) f.blocks[(f.h - 5)*f.w + x] |= 1 << 10; }).has('the way on is shut'), 'gate: a reward shut off is caught');
process.exit(failed ? 1 : 0);
