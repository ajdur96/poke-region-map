// D4 tests: the floors of ruins: FireRed's Tanoby chambers (chambers.js), its Dotted Hole and Emerald's Mirage Tower (cave.js), each behind its own entrance: square rooms,
// narrow passages, no ledges or water, and slabs that collapse on every floor but the lowest. Node, node-tests CI job. Usage: node overworld/solver/testRuins.js
'use strict';
const fs = require('fs'), path = require('path');
const G = require('./gates.js'), I = require('./interiors.js'), { loadKb } = require('./loadKb.js');

const ROOT = path.join(__dirname, '..', '..'), load = p => JSON.parse(fs.readFileSync(p, 'utf8')), N = 12;
const kb = loadKb(), rules = load(path.join(__dirname, 'rules-cave.json')), styles = load(path.join(ROOT, 'overworld', 'dungeonStyles.json')), approved = load(path.join(ROOT, 'overworld', 'approvedPairs.json'));
let failed = 0; const check = (ok, msg) => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };
const make = (kind, look, seed = 4242) => I.interiors(Array.from({ length:N }, (_, x) => ({ x, y:0, landmark:{ kind, look, door:[9, 9] } })), rules, styles, seed);

// passage: least share of the ground that a square of five by five doesn't fit into
for (const [kind, look, inside, goes, passage] of [['ruins', 'tanoby', 'tanoby', 'down', 0.5], ['ruins', 'stoneAvenue', 'tanoby', 'down', 0.5], ['ruins', 'oldFort', 'dotted', 'down', 0.2], ['ruins', 'stones', 'dotted', 'down', 0.2], ['desert-ruins', 'mirageTower', 'mirage', 'up', 0.1]]){
  const list = make(kind, look), g = G.inside(kb, list, approved), floors = list.flatMap(l => l.floors);
  check(g.pass, `${N} ruins behind ${look}: only listed pairs, every tile reached and left again (${g.pairsChecked} pairs)${g.pass ? '' : ' ' + JSON.stringify(g.issues.slice(0, 4))}`);
  check(list.every(l => l.look === inside && l.goes === goes && l.floors.length === 3), `  they are ${inside} inside, three floors ${goes}`);
  check(floors.every(f => !(f.ledges || []).length && !(f.lakes || []).length), '  no ledges and no water');
  const low = goes === 'up' ? 0 : 2, falls = [0, 1, 2].map(k => list.filter(l => l.floors[k].thinIce).length); check(!falls[low] && falls.filter((n, k) => k !== low && n >= N - 2).length === 2, `  slabs that collapse on ${falls.join(', ')} of ${N} floors, first to last`);
  const share = floors.map(f => { const open = (x, y) => x >= 0 && y >= 0 && x < f.w && y < f.h && !((f.blocks[y*f.w + x] >> 10) & 3), wide = new Set(); let all = 0;
    for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++){ all += open(x, y); let ok = true; for (let j = 0; j < 5 && ok; j++) for (let i = 0; i < 5 && ok; i++) ok = open(x + i, y + j); if (ok) for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) wide.add((y + j)*f.w + x + i); } return 1 - wide.size/all; });
  const mean = share.reduce((a, b) => a + b, 0)/share.length; check(mean > passage, `  ${Math.round(100*mean)}% of the ground is passage`);
}
check(JSON.stringify(make('ruins', 'tanoby')) === JSON.stringify(make('ruins', 'tanoby')) && JSON.stringify(make('ruins', 'tanoby')) !== JSON.stringify(make('ruins', 'tanoby', 7)), 'the same seed makes the same ruins, another seed others');
// the gate itself: a wall whose joint is swapped for another is found
const [bad] = make('ruins', 'tanoby'), f = bad.floors[0], T = rules.chambers.tiles, c = f.blocks.findIndex(b => (b & 1023) === T.ES); f.blocks[c] = (f.blocks[c] & ~1023) | T.NW; check(!G.inside(kb, [bad], approved).pass, 'a wall that does not join up is refused');
process.exit(failed ? 1 : 0);
