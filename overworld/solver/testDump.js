// D4 tests: the floors of landfills (dump.js). Node, node-tests CI job. Usage: node overworld/solver/testDump.js
'use strict';
const fs = require('fs'), path = require('path');
const G = require('./gates.js'), I = require('./interiors.js'), { loadKb } = require('./loadKb.js');

const ROOT = path.join(__dirname, '..', '..'), load = p => JSON.parse(fs.readFileSync(p, 'utf8')), N = 40;
const kb = loadKb(), rules = load(path.join(__dirname, 'rules-cave.json')), styles = load(path.join(ROOT, 'overworld', 'dungeonStyles.json')), approved = load(path.join(ROOT, 'overworld', 'approvedPairs.json'));
let failed = 0; const check = (ok, msg) => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };
const make = seed => I.interiors(Array.from({ length:N }, (_, x) => ({ x, y:0, landmark:{ kind:'landfill', look:'junkyard', door:[9, 9] } })), rules, styles, seed), list = make(4242), floors = list.flatMap(l => l.floors), g = G.inside(kb, list, approved);
check(g.pass, `${N} landfills: only listed pairs, every tile reached and left again (${g.pairsChecked} pairs)${g.pass ? '' : ' ' + JSON.stringify(g.issues.slice(0, 4))}`);
check(list.every((l, k) => l.look === styles.kinds.landfill.looks[(k + styles.kinds.landfill.looks.indexOf(list[0].look)) % 2]), 'a pit and a hall take turns');
const id = b => b & 1023, lookOf = floors.map((_, k) => rules.landfill[list[(k/3) | 0].look]), sets = Object.fromEntries(Object.values(rules.landfill).map(L => [L.secondary, { mud:new Set([...Object.values(L.mud), L.mudWet]), junk:new Set(Object.values(L.junk).flatMap(Object.values)), wall:new Set(L.wall ? [L.top, ...Object.values(L.wall).flat()] : ['black', 'face', 'faceBelow', 'side', 'post', 'postOn', 'postBelow', 'joint'].map(k => L.tiles[k] ?? L.black)) }])), of = k => sets[lookOf[k].secondary], range = v => `${Math.min(...v)} to ${Math.max(...v)}`;
const wet = floors.map((f, k) => f.blocks.filter(b => of(k).mud.has(id(b))).length), heaps = floors.map((f, k) => f.blocks.filter(b => of(k).junk.has(id(b))).length), ground = floors.map(f => f.blocks.filter(b => !(b >> 10 & 3)).length);
check(wet.every((n, k) => n > ground[k]*0.05 && n < ground[k]*0.4), `mud everywhere: ${range(wet)} tiles a floor`);
check(heaps.every((n, k) => n > ground[k]*0.12), `lots of rubbish: ${range(heaps)} things a floor`);
// a maze: the way on takes far more steps than the straight line; one room: the walls take nothing out of its middle
const walk = f => { const w = f.w, at = ([x, y]) => y*w + x, d = new Map([[at(f.ways.out || f.ways.back), 0]]); for (const [c, n] of d) for (const o of [1, -1, w, -w]) if (!d.has(c + o) && !(f.blocks[c + o] >> 10 & 3)) d.set(c + o, n + 1); return d.get(at(f.ways.on || f.ways.end)); };
const steps = floors.map(walk); check(steps.every((n, k) => n >= styles.kinds.landfill.steps[k % 3]), `the way on takes ${range(steps)} steps`);
check(floors.every((f, k) => { for (let y = 16; y < f.h - 16; y++) for (let x = 16; x < f.w - 16; x++) if (of(k).wall.has(id(f.blocks[y*f.w + x]))) return false; return true; }), 'one room: no wall in the middle of it');
// a pit as deep as a mine: rock over rock to the north, and all of it inside the map
const pits = floors.filter((_, k) => lookOf[k].wall), W = lookOf.find(L => L.wall).wall, front = new Set(W.S), top = lookOf.find(L => L.wall).top;
const tall = pits.map(f => { let most = 0; for (let x = 0; x < f.w; x++) for (let y = 0, n = 0; y < f.h; y++){ n = front.has(id(f.blocks[y*f.w + x])) ? n + 1 : 0; most = Math.max(most, n); } return most; });
check(tall.every(n => n >= styles.kinds.landfill.wallHeight[0]), `a pit's walls stand ${range(tall)} rows of rock high at their tallest`);
check(pits.every(f => f.blocks.every((b, c) => (c >= f.w && c < f.blocks.length - f.w && c % f.w && c % f.w < f.w - 1) || id(b) === top)), "no pit's wall runs off the map");
check(new Set(floors.map(f => f.blocks.join())).size === 3*N && JSON.stringify(make(4242)) === JSON.stringify(list), 'no two floors alike, and the same seed makes the same ones');
for (const a of make(4242).slice(0, 2)){ const L = rules.landfill[a.look], f = a.floors[0], c = f.blocks.findIndex(b => id(b) === L.mud.N); f.blocks[c] = f.blocks[c] & ~1023 | L.mud.S; check(!G.inside(kb, [a], approved).pass, `${a.look}: mud with its edge turned round is refused`); }
process.exit(failed ? 1 : 0);
