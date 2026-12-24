// D4 tests: the three parts of a swamp (forest.js with rules-cave.json's swamp): open ground, very tall grass, mud, ponds and single trees. Node, node-tests CI job. Usage: node overworld/solver/testSwamp.js
'use strict';
const fs = require('fs'), path = require('path');
const G = require('./gates.js'), I = require('./interiors.js'), { loadKb } = require('./loadKb.js');

const ROOT = path.join(__dirname, '..', '..'), load = p => JSON.parse(fs.readFileSync(p, 'utf8')), N = 24;
const kb = loadKb(), rules = load(path.join(__dirname, 'rules-cave.json')), styles = load(path.join(ROOT, 'overworld', 'dungeonStyles.json')), approved = load(path.join(ROOT, 'overworld', 'approvedPairs.json'));
let failed = 0; const check = (ok, msg) => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };
const make = seed => I.interiors(Array.from({ length:N }, (_, x) => ({ x, y:0, landmark:{ kind:'swamp', look:'swampGate', door:[9, 9] } })), rules, styles, seed), list = make(4242), parts = list.flatMap(l => l.floors), g = G.inside(kb, list, approved);
check(g.pass, `${N} swamps: only listed pairs, every tile reached and left again (${g.pairsChecked} pairs)${g.pass ? '' : ' ' + JSON.stringify(g.issues.slice(0, 4))}`);
const L = rules.swamp, mud = new Set([...Object.values(L.mud), L.mudWet]), share = (f, ok) => { let n = 0, all = 0; for (const b of f.blocks) if (!((b >> 10) & 3)){ all++; n += ok(b & 1023); } return n/all; };
const range = v => `${Math.round(100*Math.min(...v))} to ${Math.round(100*Math.max(...v))}%`, wet = parts.map(f => share(f, m => mud.has(m))), tall = parts.map(f => share(f, m => m === L.tall || m === L.tallFoot));
check(wet.every(v => v > 0.05 && v < 0.35), `mud on ${range(wet)} of the ground`);
check(tall.every(v => v > 0.15), `very tall grass on ${range(tall)} of the ground`);
check(parts.every(f => (f.lakes || []).length >= 1 && (f.ledges || []).length <= 2), 'ponds in every part, and two ledges at most');
// open: more than half of a part between its outer trees is ground to walk on
const inner = f => { let n = 0, all = 0; for (let y = 6; y < f.h - 6; y++) for (let x = 4; x < f.w - 4; x++){ all++; n += !((f.blocks[y*f.w + x] >> 10) & 3); } return n/all; }, open = parts.map(inner); check(open.every(v => v > 0.6), `open ground: ${range(open)} between the outer trees`);
check(JSON.stringify(make(4242)) === JSON.stringify(list) && JSON.stringify(make(7)) !== JSON.stringify(list), 'the same seed makes the same swamps, another seed others');
const [a] = make(4242), f = a.floors[0], c = f.blocks.findIndex(b => (b & 1023) === L.mud.N); f.blocks[c] = (f.blocks[c] & ~1023) | L.mud.S; check(c > 0 && !G.inside(kb, [a], approved).pass, 'mud with its edge turned round is refused');
process.exit(failed ? 1 : 0);
