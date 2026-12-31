// The sunken holds of the shipwreck task (holds.js). Node, node-tests CI job.
// Usage: node overworld/solver/testHolds.js
'use strict';
const fs = require('fs'), path = require('path');
const G = require('./gates.js'), I = require('./interiors.js'), { loadKb } = require('./loadKb.js'), { chooseHolds, openings, hold, HATCHES, AT, ROOM, LANDING } = require('./holds.js');

const ROOT = path.join(__dirname, '..', '..'), load = p => JSON.parse(fs.readFileSync(p, 'utf8')), N = 30;
const kb = loadKb(), rules = load(path.join(__dirname, 'rules-cave.json')), styles = load(path.join(ROOT, 'overworld', 'dungeonStyles.json')), approved = load(path.join(ROOT, 'overworld', 'approvedPairs.json'));
let failed = 0; const check = (ok, msg) => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };

const squares = Array.from({ length:N }, (_, x) => ({ x, y:0, landmark:{ kind:'wreck', look:'shipwreck', door:[9, 9] } })), made = () => ({ seed:4242, squares, interiors:I.interiors(squares, rules, styles, 4242) });
const s = made(), without = chooseHolds(s), again = made(); chooseHolds(again);
check(!without.length && s.interiors.every(d => d.floors.length === 4 && d.floors[3].name === 'Hold'), `a hold under each of ${N} wrecks`);
check(JSON.stringify(s) === JSON.stringify(again), 'the same every time');
check(!chooseHolds(s).length && s.interiors.every(d => d.floors.length === 4), 'and only one');
// the decks hold together with their new stairs: the gate sees them with a floor below, but not the hold, whose walls Emerald has no pairs for
const decks = s.interiors.map(d => ({ ...d, floors:d.floors.slice(0, 3) })), g = G.inside(kb, decks, approved);
check(g.pass, `the last deck still has only the Abandoned Ship's own pairs, and its stairs can be reached${g.pass ? '' : ' ' + JSON.stringify(g.issues.slice(0, 3))}`);

const solid = b => (b >> 10) & 3, sea = b => !solid(b) && b >> 12 === 1;
check(s.interiors.every(d => { const f = d.floors[3], [x, y] = f.ways.back, B = f.blocks, w = f.w, dry = c => !solid(B[c]) && B[c] >> 12 === 3, met = new Set([y*w + x]); for (const c of met) for (const e of [c + 1, c - 1, c + w, c - w]) if (dry(e)) met.add(e);
  const [a, b] = f.hold.sailor, asker = b*w + a, left = new Set([y*w + x]); for (const c of left) for (const e of [c + 1, c - 1, c + w, c - w]) if (dry(e) && e !== asker) left.add(e);
  return met.has(asker) && [...left].some(c => sea(B[c + 1])) && left.size === met.size - 1 && met.size === LANDING*ROOM[1] - 1; }), 'from the stairs one walks to the sailor and to the water, and no further');

// the hatches: whichever way one goes about it, every room fills, and the first room has a hatch that is no use
const between = HATCHES.map(([a, b, x, y]) => { const by = [[1, 0], [0, 1]].map(([i, j]) => [[x - i, y - j], [x + i, y + j]].map(([u, v]) => AT.findIndex(([l, t]) => u >= l && u < l + ROOM[0] && v >= t && v < t + ROOM[1]))); return by.some(([p, q]) => p === a && q === b); });
check(between.every(Boolean), 'every hatch is between its two rooms');
const seen = new Set(), long = []; let fine = true;
for (let seed = 0; seed < 300; seed++){
  const o = openings(seed), wet = new Set([0]); seen.add(o.join('')); let steps = 0;
  for (let on = true; on;){ on = false; const now = [...wet]; HATCHES.forEach(([a, b], k) => { const [from, to] = o[k] === 1 ? [a, b] : [b, a]; if (now.includes(from) && !wet.has(to)){ wet.add(to); on = true; } }); if (on) steps++; }
  const first = HATCHES.map(([a], k) => (a === 0 ? o[k] : 0)).filter(Boolean); long.push(steps);
  if (wet.size !== 6 || first.filter(v => v === 1).length !== 1 || first.length !== 2 || o.some(v => v !== 1 && v !== 2)) fine = false;
}
check(fine, `every room can be reached, and only one of the first room's two hatches opens from there; ${Math.min(...long)} to ${Math.max(...long)} rooms deep`);
check(seen.size >= 4, `${seen.size} different holds`);
{ const f = hold(1); check(f.hold.hatches.every(({ at:[x, y] }) => sea(f.blocks[y*f.w + x])), 'the hatches are at the elevation of whoever rides up to them'); }
{ const d = I.interiors(squares.slice(0, 1), rules, styles, 4242)[0], f = d.floors[2]; f.blocks[2*f.w + f.w - 2] = 0x401; check(chooseHolds({ seed:1, squares, interiors:[d] }).length === 1 && d.floors.length === 3, 'a last deck without room for the stairs is told of'); }
process.exit(failed ? 1 : 0);
