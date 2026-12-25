// D4 tests: the floors of landfills (dump.js). Node, node-tests CI job. Usage: node overworld/solver/testDump.js
'use strict';
const fs = require('fs'), path = require('path');
const G = require('./gates.js'), I = require('./interiors.js'), { loadKb } = require('./loadKb.js');

const ROOT = path.join(__dirname, '..', '..'), load = p => JSON.parse(fs.readFileSync(p, 'utf8')), N = 40;
const kb = loadKb(), rules = load(path.join(__dirname, 'rules-cave.json')), styles = load(path.join(ROOT, 'overworld', 'dungeonStyles.json')), approved = load(path.join(ROOT, 'overworld', 'approvedPairs.json'));
let failed = 0; const check = (ok, msg) => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };
const make = seed => I.interiors(Array.from({ length:N }, (_, x) => ({ x, y:0, landmark:{ kind:'landfill', look:'junkyard', door:[9, 9] } })), rules, styles, seed), list = make(4242), floors = list.flatMap(l => l.floors), g = G.inside(kb, list, approved);
check(g.pass, `${N} landfills: only listed pairs, every tile reached and left again (${g.pairsChecked} pairs)${g.pass ? '' : ' ' + JSON.stringify(g.issues.slice(0, 4))}`);
const L = rules.landfill, mud = new Set([...Object.values(L.mud), L.mudWet]), junk = new Set(Object.values(L.junk)), id = b => b & 1023, range = v => `${Math.min(...v)} to ${Math.max(...v)}`;
const wet = floors.map(f => f.blocks.filter(b => mud.has(id(b))).length), heaps = floors.map(f => f.blocks.filter(b => junk.has(id(b))).length), ground = floors.map(f => f.blocks.filter(b => !(b >> 10 & 3)).length);
check(wet.every((n, k) => n > ground[k]*0.05 && n < ground[k]*0.4), `mud everywhere: ${range(wet)} tiles a floor`);
check(heaps.every((n, k) => n > ground[k]*0.12), `lots of rubbish: ${range(heaps)} things a floor`);
// a maze: the way on takes far more steps than the straight line; one room: the walls take nothing out of its middle
const walk = f => { const w = f.w, at = ([x, y]) => y*w + x, d = new Map([[at(f.ways.out || f.ways.back), 0]]); for (const [c, n] of d) for (const o of [1, -1, w, -w]) if (!d.has(c + o) && !(f.blocks[c + o] >> 10 & 3)) d.set(c + o, n + 1); return d.get(at(f.ways.on || f.ways.end)); };
const steps = floors.map(walk); check(steps.every((n, k) => n >= styles.kinds.landfill.steps[k % 3]), `the way on takes ${range(steps)} steps`);
check(floors.every(f => { for (let y = 14; y < f.h - 14; y++) for (let x = 14; x < f.w - 14; x++){ const m = id(f.blocks[y*f.w + x]); if (m === L.top || Object.values(L.wall).flat().includes(m)) return false; } return true; }), 'one room: no rock in the middle of it');
check(new Set(floors.map(f => f.blocks.join())).size === 3*N && JSON.stringify(make(4242)) === JSON.stringify(list), 'no two floors alike, and the same seed makes the same ones');
const [a] = make(4242), f = a.floors[0], c = f.blocks.findIndex(b => id(b) === L.mud.N); f.blocks[c] = f.blocks[c] & ~1023 | L.mud.S; check(!G.inside(kb, [a], approved).pass, 'mud with its edge turned round is refused');
process.exit(failed ? 1 : 0);
