// Which tiles may stand side by side on and round a sheer cliff (overworld/solver/sheer.js): what its drawings put together, and what they
// may meet at their edges, grass and every shore. Writes them into overworld/approvedPairs.json as the set 'sheer-cliffs'.
// Usage: node tools/overworld/approveSheerCliffs.js [--check]     (--check only compares)
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..', '..');
const Sheer = require(path.join(ROOT, 'overworld', 'solver', 'sheer.js')), { kbIndex } = require(path.join(ROOT, 'overworld', 'solver', 'gates.js')), { loadKb } = require(path.join(ROOT, 'overworld', 'solver', 'loadKb.js')), FILE = path.join(ROOT, 'overworld', 'approvedPairs.json');
const names = new Map(JSON.parse(fs.readFileSync(path.join(ROOT, 'engine', 'sheerCliffs', 'metatiles.json'), 'utf8')).metatiles.map(m => [m.name, m.id]));
const id = k => Sheer.GENERAL[k] ?? names.get(k);

const GROUND = [1, 2, 211, 212];                // grass, and the bank south of water
const WATER = [{ fill:161, n:177, nw:176, ne:178, w:184, e:186, cnw:192, cne:194, wBelow:204, eBelow:203 }, { fill:368, n:393, nw:392, ne:394, w:400, e:402, cnw:408, cne:410, wBelow:377, eBelow:376 }];     // tools/overworld/buildSolverRules.py's
const water = without => WATER.flatMap(s => Object.entries(s).filter(([k]) => !without.includes(k)).map(([, m]) => m));
const TO_WEST = water(['e', 'ne', 'eBelow']), TO_EAST = water(['w', 'nw', 'wBelow']), BELOW = water(['n', 'nw', 'ne']);     // no bank on the side of the cliff

function pairs(){
  const east = new Set(), south = new Set(), add = (set, a, b) => { if (a !== undefined && b !== undefined) set.add(a*1024 + b); };
  for (let w = Sheer.NARROWEST; w <= Sheer.WIDEST; w++) for (let seed = 0; seed < 400; seed++){
    const c = Sheer.cliff(w, seed), at = (x, y) => x < 0 || y < 0 || x >= w || y >= c.h || c.cells[y*w + x] === null ? null : id(c.cells[y*w + x]);
    const held = new Map(c.straight.flatMap(x => Sheer.holds(c, x, x)).map(([x, y, k]) => [y*w + x, id(k)]));
    // every way a tile can stand: on dry ground, or in water to some of its open sides
    const ways = (x, y) => { const k = c.cells[y*w + x], out = new Map(); for (let n = 0; n < 8; n++){ const on = Sheer.afloat(c, k, x, y, (i, j) => !!(n & (j > y ? 1 : i < x ? 2 : 4))); out.set(on, id(k + on)); } return [...out]; };
    c.cells.forEach((k, i) => { if (k === null) return; const x = i % w, y = (i/w) | 0, e = at(x + 1, y), s = at(x, y + 1), rim = k.startsWith('rim');
      const beside = (on, side, damp) => rim ? [...GROUND, ...damp] : on.includes(side) ? damp : GROUND;
      for (const [on, m] of ways(x, y)){
        for (const v of e === null ? beside(on, 'e', TO_EAST) : [...ways(x + 1, y).map(([, v]) => v), held.get(i + 1)]) add(east, m, v);
        if (at(x - 1, y) === null) for (const v of beside(on, 'w', TO_WEST)) add(east, v, m);
        for (const v of s === null ? beside(on, 's', BELOW) : k.startsWith('face') || k.startsWith('wall') || k.startsWith('foot') ? ways(x, y + 1).map(([, v]) => v) : [...ways(x, y + 1).map(([, v]) => v), held.get(i + w)]) add(south, m, v); }
      if (at(x, y - 1) === null) for (const v of GROUND) add(south, v, id(k));
      const m = held.get(i); if (m === undefined) return;      // two lines of holds never touch, and they come down on dry ground
      for (const [, v] of ways(x + 1, y)) add(east, m, v);
      for (const v of s === null ? GROUND : [...ways(x, y + 1).map(([, v]) => v), held.get(i + w)]) add(south, m, v); });
  }
  const vanilla = kbIndex(loadKb(), 'sheercliffs').pairs, list = d => [...(d === 'east' ? east : south)].filter(p => !vanilla[d].has(p)).sort((a, b) => a - b).map(p => [(p/1024) | 0, p % 1024]); return { east:list('east'), south:list('south') };      // Emerald's own pairs need no approval
}
const set = { id:'sheer-cliffs', secondary:'sheercliffs', status:'pictures approved by the owner 2026-12-29', why:"Sheer cliffs after Route 47 of HeartGold and SoulSilver, on grass and in fresh and salt water (engine/sheerCliffs, overworld/solver/sheer.js). No Emerald map has these tiles. Written by tools/overworld/approveSheerCliffs.js.", ...pairs() };
const text = fs.readFileSync(FILE, 'utf8'), line = `  ${JSON.stringify(set)}`;
module.exports = { set };
if (require.main === module){
  const at = JSON.parse(text).sets.find(s => s.id === set.id);
  if (process.argv.includes('--check')){ const same = JSON.stringify(at) === JSON.stringify(set); console.log(same ? 'approvedPairs.json has the sheer cliffs\' pairs' : 'approvedPairs.json has other pairs for the sheer cliffs'); process.exit(same ? 0 : 1); }
  const lines = text.split('\n'), old = lines.findIndex(l => l.includes('"sheer-cliffs"'));
  if (old >= 0) lines[old] = line + (lines[old].endsWith(',') ? ',' : '');
  else throw new Error('put a line {"id": "sheer-cliffs"} in overworld/approvedPairs.json first');
  fs.writeFileSync(FILE, lines.join('\n')); console.log(`${set.east.length} pairs to the east, ${set.south.length} to the south`);
}
