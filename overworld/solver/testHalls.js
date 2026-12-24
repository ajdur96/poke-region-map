// D4 tests: the floors of a power plant (halls.js): rooms between thin walls, with rubble, barrels, generators and consoles. Node, node-tests CI job. Usage: node overworld/solver/testHalls.js
'use strict';
const fs = require('fs'), path = require('path');
const G = require('./gates.js'), I = require('./interiors.js'), { loadKb } = require('./loadKb.js');

const ROOT = path.join(__dirname, '..', '..'), load = p => JSON.parse(fs.readFileSync(p, 'utf8')), N = 24;
const kb = loadKb(), rules = load(path.join(__dirname, 'rules-cave.json')), styles = load(path.join(ROOT, 'overworld', 'dungeonStyles.json')), approved = load(path.join(ROOT, 'overworld', 'approvedPairs.json'));
let failed = 0; const check = (ok, msg) => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };
const make = seed => I.interiors(Array.from({ length:N }, (_, x) => ({ x, y:0, landmark:{ kind:'power-plant', look:'powerPlant', door:[9, 9] } })), rules, styles, seed), list = make(4242), floors = list.flatMap(l => l.floors), g = G.inside(kb, list, approved);
check(g.pass, `${N} power plants: only listed pairs, every tile reached on foot and left again (${g.pairsChecked} pairs)${g.pass ? '' : ' ' + JSON.stringify(g.issues.slice(0, 4))}`);
const L = rules.halls.plant, style = styles.kinds['power-plant'], count = (f, v) => f.blocks.filter(b => (b & 1023) === v).length, solid = (f, x, y) => ((f.blocks[y*f.w + x] >> 10) & 3) > 0;
check(list.every(l => l.floors.map(f => f.name).join() === '1F,2F,3F' && l.floors.every((f, k) => f.w === style.floors[k][0] && f.h === style.floors[k][1])), 'three floors that go up, of the sizes set');
check(floors.every((f, i) => count(f, L.machine[0][0]) <= style.generators[i % 3]) && floors.filter((f, i) => count(f, L.machine[0][0]) === style.generators[i % 3]).length > 0.8*floors.length, 'as many generators as set on nearly every floor, never more');
check(floors.every(f => Object.values(L.rubble).reduce((n, v) => n + count(f, v), 0) > 30 && count(f, L.barrel.low) >= 9), 'rubble and barrels on every floor');
// thin walls: no top of a wall is two tiles thick both ways
const tops = new Set([...Object.values(L.tops), L.topWest, L.topEast, L.under, ...Object.values(L.first)]);
check(floors.every(f => { for (let y = 0; y < f.h - 1; y++) for (let x = 0; x < f.w - 1; x++) if ([0, 1, f.w, f.w + 1].every(d => tops.has(f.blocks[y*f.w + x + d] & 1023))) return false; return true; }), 'walls one tile thick');
check(JSON.stringify(make(4242)) === JSON.stringify(list) && JSON.stringify(make(7)) !== JSON.stringify(list), 'the same seed makes the same plants, another seed others');
// the gate itself: half a generator and stairs walled in are found
const [a] = make(4242), f = a.floors[0], c = f.blocks.findIndex(b => (b & 1023) === L.machine[1][1]); f.blocks[c] = L.rubble[''] | 1 << 10; check(c > 0 && !G.inside(kb, [a], approved).pass, 'half a generator is refused');
const [b] = make(4242), h = b.floors[0], [x, y] = h.ways.on; for (let i = -1; i <= 1; i++) h.blocks[(y + 1)*h.w + x + i] = L.rubble.N | 1 << 10; check(!solid(h, x, y) && !G.inside(kb, [b], approved).pass, 'stairs shut in by rubble are refused');
process.exit(failed ? 1 : 0);
