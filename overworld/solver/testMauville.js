// D4 tests: the floors of a power plant in New Mauville's look (mauville.js): lit rooms in the dark, joined by corridors with bars that floor buttons open. Node, node-tests CI job. Usage: node overworld/solver/testMauville.js
'use strict';
const fs = require('fs'), path = require('path');
const G = require('./gates.js'), I = require('./interiors.js'), M = require('./mauville.js'), { solve } = require('./switches.js'), { loadKb } = require('./loadKb.js'), { swapTrouble, buttonsShown } = require('./checkSwitches.js');

const ROOT = path.join(__dirname, '..', '..'), load = p => JSON.parse(fs.readFileSync(p, 'utf8')), N = 16;
const kb = loadKb(), rules = load(path.join(__dirname, 'rules-cave.json')), styles = load(path.join(ROOT, 'overworld', 'dungeonStyles.json')), approved = load(path.join(ROOT, 'overworld', 'approvedPairs.json'));
let failed = 0; const check = (ok, msg) => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };
const make = (seed, n = N) => I.interiors(Array.from({ length:2*n }, (_, x) => ({ x, y:0, landmark:{ kind:'power-plant', look:'powerPlant', door:[9, 9] } })), rules, styles, seed).filter(l => l.look === 'mauville'), list = make(4242), floors = list.flatMap(l => l.floors), g = G.inside(kb, list, approved);
check(list.length === N && g.pass, `${N} power plants: only listed pairs, every tile reached from every way in and left again, whichever bars stand (${g.pairsChecked} pairs)${g.pass ? '' : ' ' + JSON.stringify(g.issues.slice(0, 4))}`);
const L = rules.mauville, style = styles.kinds['power-plant'].byLook.mauville;
check(list.every(l => l.floors.map(f => f.name).join() === '1F,2F,3F' && l.floors.every((f, k) => f.w === style.floors[k][0] && f.h === style.floors[k][1] && !!f.stairsOut === !k)), 'three floors that go up, of the sizes set, and stairs out of the first');
check(floors.every((f, i) => f.switches.presses.every(n => n >= 1) && f.switches.presses[0] + f.switches.presses[1] >= style.presses[i % 3] && buttonsShown(f, L)), 'every way on takes a button, from both ends and whichever bars stand');
check(floors.every(f => [0, 1].every(s => f.switches.barriers.some(b => b.shut === s) && f.switches.buttons.some(b => b.sets === s))), 'bars and buttons of both colours on every floor');
const trouble = swapTrouble(floors, 'newMauville', 'NEW_MAUVILLE'); check(!trouble, `the engine's swap makes of each floor what the gate looked at${trouble ? ': ' + trouble : ''}`);

// walls from the ground alone: a corridor between two rooms, tile by tile as Emerald draws it; two walls that share a tile of dark are refused
const plan = rows => { const f = (x, y) => (rows[y] || '')[x] === '.'; return (x, y) => M.roleOf((i, j) => f(x + i, y + j)); };
const at = plan(['##########', '##########', '...#######', '...#######', '..........', '..........', '...####...', '...####...']);
check([[5, 2, 'cap'], [5, 3, 'face'], [5, 4, 'floor shade'], [5, 5, 'lip'], [5, 6, 'foot'], [3, 3, 'face west'], [3, 2, 'cap east']].filter(([x, y, q]) => at(x, y) !== q).length === 1 && at(3, 3) === 'face east', 'a corridor has a cap, a face, two rows of floor and a foot');
check(plan(['..', '..', '##', '##', '..', '..'])(0, 2) === null, 'two rooms with two rows of wall between them are refused');

// buttons on their own: one that sets what already is does nothing, and a colour nobody can reach shuts the way for good
check(JSON.stringify(solve(2, [[0, 1, 0]], new Map([[0, 2], [1, 2]]), [0, 1], a => 1 - a)) === '[1,0,1,0]', 'a blue button opens what is shut in the one state');
check(solve(2, [[0, 1, 0]], new Map([[0, 1], [1, 1]]), [0, 1], a => 1 - a) === null, 'a button of the wrong colour is no help');
check(JSON.stringify(make(4242, 3)) === JSON.stringify(list.slice(0, 3)) && JSON.stringify(make(7, 3)) !== JSON.stringify(list.slice(0, 3)), 'the same seed makes the same plants, another seed others');
// the gate itself
const [a] = make(4242, 1), f = a.floors[0]; f.switches.buttons = f.switches.buttons.filter(b => b.sets); check(!G.inside(kb, [a], approved).pass, 'a floor without its green buttons is refused');
const [b] = make(4242, 1), h = b.floors[1]; h.switches.after = h.switches.after.map(([q, v]) => [q, h.blocks[q] & 0xc00 ? h.blocks[q] : v]); check(!G.inside(kb, [b], approved).pass, 'bars that never open are refused');
process.exit(failed ? 1 : 0);
