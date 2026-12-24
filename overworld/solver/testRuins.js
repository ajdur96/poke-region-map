// D4 tests: the floors of ruins (cave.js): small square rooms, narrow passages, and slabs that collapse on every floor but the lowest. Node, node-tests CI job.
// Usage: node overworld/solver/testRuins.js
'use strict';
const fs = require('fs'), path = require('path');
const G = require('./gates.js'), I = require('./interiors.js'), { loadKb } = require('./loadKb.js');

const ROOT = path.join(__dirname, '..', '..'), load = p => JSON.parse(fs.readFileSync(p, 'utf8')), N = 16;
const kb = loadKb(), rules = load(path.join(__dirname, 'rules-cave.json')), styles = load(path.join(ROOT, 'overworld', 'dungeonStyles.json')), approved = load(path.join(ROOT, 'overworld', 'approvedPairs.json'));
let failed = 0; const check = (ok, msg) => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };
const list = I.interiors(Array.from({ length:N }, (_, x) => ({ x, y:0, landmark:{ kind:'ruins', look:'tanoby', door:[9, 9] } })), rules, styles, 4242), g = G.inside(kb, list, approved), floors = list.flatMap(l => l.floors);
check(g.pass, `${N} ruins: only Emerald's or listed pairs, every tile reached and left again (${g.pairsChecked} pairs)${g.pass ? '' : ' ' + JSON.stringify(g.issues.slice(0, 4))}`);
check(floors.every(f => !(f.ledges || []).length && !(f.lakes || []).length), 'no ledges and no water');
const falls = [0, 1, 2].map(k => list.filter(l => l.floors[k].thinIce).length); check(falls[0] === N && falls[1] >= N - 1 && !falls[2], `slabs that collapse on ${falls.join(', ')} of ${N} floors, first to last`);
// open ground that a square of four by four doesn't fit into is passage, the rest is room
const share = floors.map(f => { const open = (x, y) => x >= 0 && y >= 0 && x < f.w && y < f.h && !((f.blocks[y*f.w + x] >> 10) & 3), wide = new Set(); let all = 0;
  for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++){ all += open(x, y); let ok = true; for (let j = 0; j < 5 && ok; j++) for (let i = 0; i < 5 && ok; i++) ok = open(x + i, y + j); if (ok) for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) wide.add((y + j)*f.w + x + i); } return 1 - wide.size/all; });
const mean = share.reduce((a, b) => a + b, 0)/share.length; check(mean > 0.2, `${Math.round(100*mean)}% of the ground is passage`);
process.exit(failed ? 1 : 0);
