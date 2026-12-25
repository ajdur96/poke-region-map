// D4 tests: the decks of shipwrecks (wreck.js). Node, node-tests CI job.
// Usage: node overworld/solver/testWreck.js
'use strict';
const fs = require('fs'), path = require('path');
const G = require('./gates.js'), I = require('./interiors.js'), { loadKb } = require('./loadKb.js');

const ROOT = path.join(__dirname, '..', '..'), load = p => JSON.parse(fs.readFileSync(p, 'utf8')), N = 30;
const kb = loadKb(), rules = load(path.join(__dirname, 'rules-cave.json')), styles = load(path.join(ROOT, 'overworld', 'dungeonStyles.json')), approved = load(path.join(ROOT, 'overworld', 'approvedPairs.json')), style = styles.kinds.wreck;
let failed = 0; const check = (ok, msg) => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };
const list = I.interiors(Array.from({ length:N }, (_, x) => ({ x, y:0, landmark:{ kind:'wreck', look:'shipwreck', door:[9, 9] } })), rules, styles, 4242), g = G.inside(kb, list, approved), floors = list.flatMap(l => l.floors);
check(g.pass, `${N} shipwrecks: only the Abandoned Ship's own pairs, every tile reached, every door leads back (${g.pairsChecked} pairs)${g.pass ? '' : ' ' + JSON.stringify(g.issues.slice(0, 4))}`);
check(list.every(l => l.floors.map(f => f.name).join() === '1F,B1F,B2F'), 'floors named as in the encounter tables');
// without its doors nobody gets from the first section to the next
const change = fn => { const l = JSON.parse(JSON.stringify(list[0])); fn(l); return new Set(G.inside(kb, [l], approved).issues.map(i => i.rule)); };
check(change(l => { l.floors[1].doors = []; }).has("the way on can't be reached"), 'the way on leads through cabins');
check(floors.every(f => f.doors.length >= 9), `${Math.min(...floors.map(f => f.doors.length))} to ${Math.max(...floors.map(f => f.doors.length))} door tiles a deck, ${Math.min(...floors.map(f => f.locked.length))} to ${Math.max(...floors.map(f => f.locked.length))} doors locked`);
const wet = [0, 1, 2].map(k => list.filter(l => (l.floors[k].lakes || []).length).length); check(!wet[0] && wet[2] >= N/2, `water on ${wet.join(', ')} of ${N} decks, first to last`);
// what the gate looks for
check(change(l => { l.floors[0].doors.splice(1, 1); }).size > 0, 'gate: a door that leads nowhere is caught');
check(change(l => { const f = l.floors[0], d = f.doors[0]; f.doors[0] = { ...d, to:f.doors[3].from }; }).size > 0, 'gate: a door nobody comes back through is caught');
process.exit(failed ? 1 : 0);
