// D4 tests: the floors of towers (pillar.js), with ground that gives way. Node, node-tests CI job.
// Usage: node overworld/solver/testPillar.js
'use strict';
const fs = require('fs'), path = require('path');
const G = require('./gates.js'), I = require('./interiors.js'), { loadKb } = require('./loadKb.js');

const ROOT = path.join(__dirname, '..', '..'), load = p => JSON.parse(fs.readFileSync(p, 'utf8')), N = 40;
const kb = loadKb(), rules = load(path.join(__dirname, 'rules-cave.json')), styles = load(path.join(ROOT, 'overworld', 'dungeonStyles.json')), approved = load(path.join(ROOT, 'overworld', 'approvedPairs.json'));
let failed = 0; const check = (ok, msg) => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };
const list = I.interiors(Array.from({ length:N }, (_, x) => ({ x, y:0, landmark:{ kind:'tower', look:'tower', door:[9, 9] } })), rules, styles, 4242), g = G.inside(kb, list, approved);
check(g.pass, `${N} towers: only Sky Pillar's own pairs, every tile reached without cracked ground, open ground under all of it (${g.pairsChecked} pairs)${g.pass ? '' : ' ' + JSON.stringify(g.issues.slice(0, 4))}`);
check(list.every(l => l.floors.map(f => f.name).join() === '1F,2F,3F'), 'floors named as in the encounter tables');
const cracks = list.map(l => l.floors.map(f => (f.cracks || []).length)); check(cracks.every(([a, b, c]) => !a && b >= 12 && c >= 12), `none cracked on the first floor, ${Math.min(...cracks.flatMap(c => c.slice(1)))} to ${Math.max(...cracks.flat())} tiles on the others`);
check(new Set(list.flatMap(l => l.floors.map(f => f.blocks.join()))).size === 3*N, 'no two floors alike');

// the gate looks at each fall
const change = fn => { const l = JSON.parse(JSON.stringify(list[0])); fn(l); return G.inside(kb, [l], approved).issues.map(i => i.rule); }, at = (f, [x, y]) => y*f.w + x;
check(change(l => { const [low, f] = l.floors, c = f.cracks[0]; low.blocks[at(low, c)] = rules.pillar.rubble[0] | 1 << 10; }).includes('a fall with no open ground below'), 'gate: rubble under cracked ground is caught');
check(change(l => { l.floors[1].cracks.pop(); }).includes('cracked ground that is not listed'), 'gate: cracked ground nobody was told of is caught');
check(change(l => { const [low, f] = l.floors; const c = low.blocks.findIndex((b, i) => (b & 1023) === rules.pillar.floor && !f.cracks.some(q => at(low, q) === i)); f.cracks.push([c % low.w, Math.floor(c/low.w)]); f.blocks[c] = rules.pillar.cracked | 3 << 12; low.blocks[c] = rules.pillar.pit.fill | 1 << 10; }).includes('a fall with no open ground below'), 'gate: a pit under cracked ground is caught');
process.exit(failed ? 1 : 0);
