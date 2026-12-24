// D4 tests: the floors of a mansion (mansion.js): rooms between thin walls, with barriers that statues open and shut. Node, node-tests CI job. Usage: node overworld/solver/testMansion.js
'use strict';
const fs = require('fs'), path = require('path');
const G = require('./gates.js'), I = require('./interiors.js'), { solve } = require('./switches.js'), { loadKb } = require('./loadKb.js'), { swapTrouble } = require('./checkSwitches.js');

const ROOT = path.join(__dirname, '..', '..'), load = p => JSON.parse(fs.readFileSync(p, 'utf8')), N = 24;
const kb = loadKb(), rules = load(path.join(__dirname, 'rules-cave.json')), styles = load(path.join(ROOT, 'overworld', 'dungeonStyles.json')), approved = load(path.join(ROOT, 'overworld', 'approvedPairs.json'));
let failed = 0; const check = (ok, msg) => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };
const make = seed => I.interiors(Array.from({ length:N }, (_, x) => ({ x, y:0, landmark:{ kind:'mansion', look:'museum', door:[9, 9] } })), rules, styles, seed), list = make(4242), floors = list.flatMap(l => l.floors), g = G.inside(kb, list, approved);
check(g.pass, `${N} mansions, before a statue is pressed and after: only listed pairs, every tile reached from every way in and left again (${g.pairsChecked} pairs)${g.pass ? '' : ' ' + JSON.stringify(g.issues.slice(0, 4))}`);
const L = rules.mansion, style = styles.kinds.mansion;
check(list.every(l => l.floors.map(f => f.name).join() === '1F,2F,3F' && l.floors.every((f, k) => f.w === style.floors[k][0] && f.h === style.floors[k][1])), 'three floors that go up, of the sizes set');
check(floors.every((f, i) => f.switches.presses.every(n => n >= 1) && f.switches.presses[0] + f.switches.presses[1] >= style.presses[i % 3] && f.switches.statues.length <= style.statues[1]), 'every way on takes a press, from both ends and whichever way round the barriers stand');
check(floors.every(f => [0, 1].every(s => f.switches.barriers.some(b => b.shut === s))), 'every switch both opens and shuts');

const trouble = swapTrouble(floors, 'mansionHalls', 'MANSION'); check(!trouble, `the engine's swap makes of each floor what the gate looked at${trouble ? ': ' + trouble : ''}`);
check(floors.every(f => f.switches.statues.every(({ x, y }) => (f.blocks[y*f.w + x] & 1023) === L.statue)), 'a statue wherever one is listed');

// the puzzle on its own: a room shut in for good is refused, and so is a barrier nobody ever finds open
check(solve(2, [[0, 1, 0]], new Set([0]), [0, 1], a => 1 - a) === null, 'a barrier that shuts behind the player with no statue there is refused');
check(JSON.stringify(solve(2, [[0, 1, 0]], new Set([0, 1]), [0, 1], a => 1 - a)) === '[1,0,1,0]', 'presses are counted');
check(JSON.stringify(make(4242)) === JSON.stringify(list) && JSON.stringify(make(7)) !== JSON.stringify(list), 'the same seed makes the same mansions, another seed others');
// the gate itself
const [a] = make(4242), f = a.floors[0], s = f.switches.statues[0], c = s.y*f.w + s.x; for (const d of [-1, 1, f.w]) f.blocks[c + d] = f.blocks[c + d] | 1 << 10; check(!G.inside(kb, [a], approved).pass, 'a statue walled in is refused');
const [b] = make(4242), h = b.floors[1]; h.switches.after = h.switches.after.map(([q, v]) => [q, h.blocks[q] & 0xc00 ? h.blocks[q] : v]); check(!G.inside(kb, [b], approved).pass, 'barriers that never open are refused');
process.exit(failed ? 1 : 0);
