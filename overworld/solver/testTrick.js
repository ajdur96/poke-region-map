// D4 tests: the rooms of trick houses (trick.js). Node, node-tests CI job.
// Usage: node overworld/solver/testTrick.js
'use strict';
const fs = require('fs'), path = require('path');
const G = require('./gates.js'), I = require('./interiors.js'), T = require('./trick.js'), { loadKb } = require('./loadKb.js');

const ROOT = path.join(__dirname, '..', '..'), load = p => JSON.parse(fs.readFileSync(p, 'utf8')), N = 40;
const kb = loadKb(), rules = load(path.join(__dirname, 'rules-cave.json')), styles = load(path.join(ROOT, 'overworld', 'dungeonStyles.json')), approved = load(path.join(ROOT, 'overworld', 'approvedPairs.json'));
let failed = 0; const check = (ok, msg) => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };
const list = I.interiors(Array.from({ length:N }, (_, x) => ({ x, y:0, landmark:{ kind:'trick-house', look:'trickHouse', door:[9, 9] } })), rules, styles, 4242), g = G.inside(kb, list, approved), rooms = list.flatMap(l => l.floors);
check(g.pass, `${N} trick houses: every room played to its scroll, its door and back from wherever the player can get to (${g.pairsChecked} pairs)${g.pass ? '' : ' ' + JSON.stringify(g.issues.slice(0, 4))}`);
check(list.every(l => l.floors.map(f => f.puzzle).sort().join() === [...T.KINDS].sort().join()), 'three rooms, each with a puzzle of another kind');
check(new Set(list.map(l => l.floors.map(f => f.puzzle).join())).size > 3, 'not always in the same order');
check(list.every(l => l.floors.every((f, k) => !!f.reward === (k === 2)) && styles.kinds['trick-house'].rewards.includes(l.item)), 'one reward, in the last room');
check(new Set(rooms.map(f => f.blocks.join())).size === 3*N, 'no two rooms alike');
const holes = rooms.filter(f => f.buttons), pads = rooms.filter(f => f.pads); check(holes.every(f => f.buttons.length >= 3 && f.buttons.length <= 4), 'three or four holes, each with a button'); check(pads.every(f => f.pads.length >= 4), `at least four pairs of warp pads (${Math.min(...pads.map(f => f.pads.length))} to ${Math.max(...pads.map(f => f.pads.length))})`);

// the gate plays each room
const change = (kind, fn) => { const l = JSON.parse(JSON.stringify(list[0])), f = l.floors.find(f => f.puzzle === kind); fn(f, (x, y) => y*f.w + x); return G.inside(kb, [l], approved).issues.map(i => i.rule); }, no = list => list.some(r => /no way|needs no buttons|nowhere|can reach|walks over/.test(r));
check(no(change('holes', f => { [f.buttons[0].hole, f.buttons[1].hole] = [f.buttons[1].hole, f.buttons[0].hole]; })) || no(change('holes', f => { const last = f.buttons.length - 1; [f.buttons[0].hole, f.buttons[last].hole] = [f.buttons[last].hole, f.buttons[0].hole]; })), 'gate: buttons that shut the wrong holes are caught');
check(change('holes', (f, at) => { for (const b of f.buttons) f.blocks[at(...b.hole)] = rules.trick.floor | 3 << 12; f.buttons = []; }).some(r => /warp|way|door/.test(r)) || change('holes', (f, at) => { f.blocks[at(...f.buttons[0].hole)] = rules.trick.floor | 3 << 12; }).length > 0, 'gate: a hole the player walks over is caught');
check(change('pads', f => { f.pads.pop(); }).includes('a warp pad that leads nowhere, or a warp with no pad'), 'gate: a pad that leads nowhere is caught');
check(no(change('pads', (f, at) => { f.pads = f.pads.map(([a, b], k) => k ? [a, b] : [a, a]); })), 'gate: a pad that never lets the player on is caught');
check(change('slippery', (f, at) => { const [x, y] = f.scroll; f.blocks[at(x, y)] = rules.trick.floor | 3 << 12; }).includes('a scroll the player walks over'), 'gate: a scroll that is no wall is caught');
process.exit(failed ? 1 : 0);
