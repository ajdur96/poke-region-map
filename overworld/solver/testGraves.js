// D4 tests: the floors of cemeteries (graves.js), mazes of gravestones. Node, node-tests CI job.
// Usage: node overworld/solver/testGraves.js
'use strict';
const fs = require('fs'), path = require('path');
const G = require('./gates.js'), I = require('./interiors.js'), { loadKb } = require('./loadKb.js');

const ROOT = path.join(__dirname, '..', '..'), load = p => JSON.parse(fs.readFileSync(p, 'utf8')), N = 24;
const kb = loadKb(), rules = load(path.join(__dirname, 'rules-cave.json')), styles = load(path.join(ROOT, 'overworld', 'dungeonStyles.json')), L = rules.graves;
let failed = 0; const check = (ok, msg) => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };
const list = I.interiors(Array.from({ length:N }, (_, x) => ({ x, y:0, landmark:{ kind:'cemetery', look:'graves', door:[9, 9] } })), rules, styles, 4242), g = G.inside(kb, list), floors = list.flatMap(l => l.floors);
check(g.pass, `${N} cemeteries: only Mt. Pyre's own pairs, every tile reached (${g.pairsChecked} pairs)${g.pass ? '' : ' ' + JSON.stringify(g.issues.slice(0, 4))}`);
check(list.every(l => l.floors.map(f => f.name).join() === '1F,2F,3F'), 'floors named as in the encounter tables');
// how open a floor is: tiles in a clear square of two by two
const open = (f, x, y) => x < f.w && y < f.h && !((f.blocks[y*f.w + x] >> 10) & 3), wide = floors.map(f => { const s = new Set(); let all = 0; for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++){ all += open(f, x, y); const q = [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]]; if (q.every(([a, b]) => open(f, a, b))) for (const [a, b] of q) s.add(b*f.w + a); } return s.size/all; });
check(Math.max(...wide) < 0.1, `at most ${Math.round(100*Math.max(...wide))}% of a floor is wider than one tile`);
check(floors.every(f => f.shrines.length && f.shrines.every(([x, y]) => (f.blocks[y*f.w + x] & 1023) === L.pale)), `${Math.min(...floors.map(f => f.shrines.length))} to ${Math.max(...floors.map(f => f.shrines.length))} shrines a floor`);
const c = JSON.parse(JSON.stringify(list[0])), f = c.floors[0], [x, y] = f.ways.on; f.blocks[(y + 1)*f.w + x] |= 1 << 10; check(!G.inside(kb, [c]).pass, 'gate: a stairway that is shut is caught');
process.exit(failed ? 1 : 0);
