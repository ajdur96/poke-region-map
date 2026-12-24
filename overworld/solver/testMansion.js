// D4 tests: the floors of a mansion (mansion.js): rooms between thin walls, with barriers that statues open and shut. Node, node-tests CI job. Usage: node overworld/solver/testMansion.js
'use strict';
const fs = require('fs'), path = require('path');
const G = require('./gates.js'), I = require('./interiors.js'), { solve } = require('./switches.js'), { loadKb } = require('./loadKb.js');

const ROOT = path.join(__dirname, '..', '..'), text = p => fs.readFileSync(p, 'utf8'), load = p => JSON.parse(text(p)), N = 24, SET = path.join(ROOT, 'engine', 'mansionHalls');
const kb = loadKb(), rules = load(path.join(__dirname, 'rules-cave.json')), styles = load(path.join(ROOT, 'overworld', 'dungeonStyles.json')), approved = load(path.join(ROOT, 'overworld', 'approvedPairs.json'));
let failed = 0; const check = (ok, msg) => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };
const make = seed => I.interiors(Array.from({ length:N }, (_, x) => ({ x, y:0, landmark:{ kind:'mansion', look:'museum', door:[9, 9] } })), rules, styles, seed), list = make(4242), floors = list.flatMap(l => l.floors), g = G.inside(kb, list, approved);
check(g.pass, `${N} mansions, before a statue is pressed and after: only listed pairs, every tile reached from every way in and left again (${g.pairsChecked} pairs)${g.pass ? '' : ' ' + JSON.stringify(g.issues.slice(0, 4))}`);
const L = rules.mansion, style = styles.kinds.mansion;
check(list.every(l => l.floors.map(f => f.name).join() === '1F,2F,3F' && l.floors.every((f, k) => f.w === style.floors[k][0] && f.h === style.floors[k][1])), 'three floors that go up, of the sizes set');
check(floors.every((f, i) => f.switches.presses.every(n => n >= 1) && f.switches.presses[0] + f.switches.presses[1] >= style.presses[i % 3] && f.switches.statues.length <= style.statues[1]), 'every way on takes a press, from both ends and whichever way round the barriers stand');
check(floors.every(f => [0, 1].every(s => f.switches.barriers.some(b => b.shut === s))), 'every switch both opens and shuts');

// the engine swaps the two runs of tiles by their order alone (statue_switches.c): every cell that changes must be a pair of them, with the collision it gives them, and no other cell may hold one
const meta = load(path.join(SET, 'metatiles.json')).metatiles, first = meta.find(m => m.name.startsWith('switch 0')).id, header = text(path.join(SET, 'files/include/constants/statue_switches.h')), number = k => +header.match(new RegExp(`${k}\\s+(\\d+)`))[1], bars = number('MANSION_SWITCH_BARS'), run = 2*bars + 1;
check(number('MANSION_SWITCH_FIRST') === first && meta.filter(m => m.name.startsWith('switch')).length === 2*run && meta[meta.length - 1].id === first + 2*run - 1, 'the engine\'s numbers for the switched tiles are the tileset\'s');
const solid = (s, n) => n !== 2*bars && (((n/bars) | 0) === s || [6, 7].includes(n % bars));
check(floors.every(f => { const after = new Map(f.switches.after); return f.blocks.every((b, c) => { const id = b & 1023, n = id - first; if (n < 0 || n >= 2*run) return !after.has(c); const a = after.get(c); return n < run && a !== undefined && (a & 1023) === id + run && ((b >> 10) & 3) === +solid(0, n) && ((a >> 10) & 3) === +solid(1, n) && b >> 12 === 3 && a >> 12 === 3; }); }), 'the engine\'s swap makes of each floor what the gate looked at');
check(floors.every(f => f.switches.statues.every(({ x, y }) => (f.blocks[y*f.w + x] & 1023) === L.statue)), 'a statue wherever one is listed');

// the puzzle on its own: a room shut in for good is refused, and so is a barrier nobody ever finds open
check(solve(2, [[0, 1, 0]], new Set([0]), [0, 1], a => 1 - a) === null, 'a barrier that shuts behind the player with no statue there is refused');
check(JSON.stringify(solve(2, [[0, 1, 0]], new Set([0, 1]), [0, 1], a => 1 - a)) === '[1,0,1,0]', 'presses are counted');
check(JSON.stringify(make(4242)) === JSON.stringify(list) && JSON.stringify(make(7)) !== JSON.stringify(list), 'the same seed makes the same mansions, another seed others');
// the gate itself
const [a] = make(4242), f = a.floors[0], s = f.switches.statues[0], c = s.y*f.w + s.x; for (const d of [-1, 1, f.w]) f.blocks[c + d] = f.blocks[c + d] | 1 << 10; check(!G.inside(kb, [a], approved).pass, 'a statue walled in is refused');
const [b] = make(4242), h = b.floors[1]; h.switches.after = h.switches.after.map(([q, v]) => [q, h.blocks[q] & 0xc00 ? h.blocks[q] : v]); check(!G.inside(kb, [b], approved).pass, 'barriers that never open are refused');
process.exit(failed ? 1 : 0);
