// D4 tests: the floors of a sewer (sewer.js): corridors of one width in a maze with no rooms, dry or under water. Node, node-tests CI job. Usage: node overworld/solver/testSewer.js
'use strict';
const fs = require('fs'), path = require('path');
const G = require('./gates.js'), I = require('./interiors.js'), { loadKb } = require('./loadKb.js');

const ROOT = path.join(__dirname, '..', '..'), load = p => JSON.parse(fs.readFileSync(p, 'utf8')), N = 24;
const kb = loadKb(), rules = load(path.join(__dirname, 'rules-cave.json')), styles = load(path.join(ROOT, 'overworld', 'dungeonStyles.json')), approved = load(path.join(ROOT, 'overworld', 'approvedPairs.json'));
let failed = 0; const check = (ok, msg) => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };
const make = seed => I.interiors(Array.from({ length:N }, (_, x) => ({ x, y:0, landmark:{ kind:'sewer', look:'sewerArch', door:[9, 9] } })), rules, styles, seed), list = make(4242), floors = list.flatMap(l => l.floors), g = G.inside(kb, list, approved);
check(g.pass, `${N} sewers: only listed pairs, every tile reached on foot or by Surf, and left again (${g.pairsChecked} pairs)${g.pass ? '' : ' ' + JSON.stringify(g.issues.slice(0, 4))}`);
const T = rules.sewer.tiles, hideout = l => l.look === 'hideout', solid = (f, x, y) => x < 0 || y < 0 || x >= f.w || y >= f.h || ((f.blocks[y*f.w + x] >> 10) & 3) > 0, share = f => { let wet = 0, all = 0; for (const b of f.blocks) if (!((b >> 10) & 3)){ all++; wet += b >> 12 === 1; } return wet/all; };
const wet = floors.map(share); check(wet.every(v => v > 0.1 && v < 0.6), `water on ${Math.round(100*Math.min(...wet))} to ${Math.round(100*Math.max(...wet))}% of a floor`);
// no rooms: corridors are three wide, so a square of five by five open tiles fits nowhere, not even where they cross
check(floors.every(f => { for (let y = 0; y < f.h - 4; y++) for (let x = 0; x < f.w - 4; x++){ let open = true; for (let j = 0; j < 5 && open; j++) for (let i = 0; i < 5 && open; i++) open = !solid(f, x + i, y + j); if (open) return false; } return true; }), 'corridors only, no rooms');
const over = floors.filter(f => f.surfWay).length; check(over > 0 && over < floors.length && list.every(l => !l.floors[0].surfWay), `the way on lies over water on ${over} of ${floors.length} floors, never the first`);
check(JSON.stringify(make(4242)) === JSON.stringify(list) && JSON.stringify(make(7)) !== JSON.stringify(list), 'the same seed makes the same sewers, another seed others');
// the gate itself: water right beside ground without its lip, and a sealed way on, are found
const a = make(4242).find(hideout), f = a.floors[0], c = f.blocks.findIndex(b => (b & 1023) === rules.sewer.water.open.E || (b & 1023) === rules.sewer.water.open.W); f.blocks[c] = (f.blocks[c] & ~1023) | rules.sewer.water.open['']; check(!G.inside(kb, [a], approved).pass, 'water without its lip is refused');
const b = make(4242).find(hideout), h = b.floors[0], [x, y] = h.ways.on; for (let i = -1; i <= 1; i++) h.blocks[(y + 1)*h.w + x + i] = T.side | 1 << 10; check(!G.inside(kb, [b], approved).pass, 'stairs walled in are refused');
// brick: the looks take turns; what stands along a wall never narrows a corridor below two tiles, and a drain pours only over water
const bricks = list.filter(l => l.look === 'brick'), nm = rules.brickSewer.names, id = (f, x, y) => f.blocks[y*f.w + x] & 1023;
check(bricks.length === N/2 && list.every((l, i) => !i || l.look !== list[i - 1].look), 'Aqua Hideout and brick take turns');
const low = new Set(['barrel', 'trash can', 'trash bag', 'pipe, foot', 'pipe, foot in water'].map(k => nm[k])); let stood = 0, tight = 0, dryPour = 0, pours = 0;
for (const f of bricks.flatMap(l => l.floors)) for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++){ const v = id(f, x, y);
  if (low.has(v)){ stood++; if (solid(f, x, y + 1) || solid(f, x, y + 2) || !solid(f, x, y - 1)) tight++; }
  if (v === nm['outlet 2 1, flowing']){ pours++; if (id(f, x, y + 1) !== nm.splash) dryPour++; } }
check(stood > 0 && !tight && pours > 0 && !dryPour, `${stood} things on the floor of brick sewers, each with two open tiles below it; ${pours} drains pour into water`);
const c1 = make(4242).find(l => l.look === 'brick'), f1 = c1.floors[0], e1 = f1.blocks.findIndex(b => (b & 1023) === nm['water, ledge a']); f1.blocks[e1] = (f1.blocks[e1] & ~1023) | nm.water; check(e1 >= 0 && !G.inside(kb, [c1], approved).pass, 'brick: water right below ground without its ledge is refused');
process.exit(failed ? 1 : 0);
