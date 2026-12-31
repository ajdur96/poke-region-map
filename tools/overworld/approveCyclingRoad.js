// Which tiles may stand side by side on and round the Cycling Road's deck (overworld/solver/deck.js): what its shapes put together, and at their
// edges whatever Emerald puts beside plain grass, which is what the deck's own tiles and its shadow end in. Writes them into
// overworld/approvedPairs.json as the set 'cycling-road'.
// Usage: node tools/overworld/approveCyclingRoad.js [--check]     (--check only compares)
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..', '..');
const Deck = require(path.join(ROOT, 'overworld', 'solver', 'deck.js')), { kbIndex } = require(path.join(ROOT, 'overworld', 'solver', 'gates.js')), { loadKb } = require(path.join(ROOT, 'overworld', 'solver', 'loadKb.js')), FILE = path.join(ROOT, 'overworld', 'approvedPairs.json');
const load = p => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const TREES = [198, 199, 22, 23];      // the same with the trunks of its lowest row
const WOOD = [198, 199];        // Emerald's column of trees: it runs under the deck at the seam, in at the rail and out below the girder
const RIVER = { f:161, w:184, e:186, n:177 }, LIP = 2;      // General's river and its banks, and the grass right below it
const ids = new Map(load('engine/cyclingRoad/metatiles.json').metatiles.map(m => [m.name, m.id])), id = v => ids.get(v.name) ?? +v.name;

function pairs(){
  const rules = load('overworld/solver/rules-rustboro.json'), field = new Set(rules.states.filter(s => s.free && s.cls !== 'P').map(s => s.id)), grass = { east:[[], []], south:[[], []] }, behind = [];
  for (const d of ['east', 'south']) for (const [a, b, n] of rules[d]){ const [i, j] = [rules.states[a], rules.states[b]]; if (!i.free || !j.free || !n) continue; if (j.id === 1 && field.has(i.id)) grass[d][0].push(i.id); if (i.id === 1 && field.has(j.id)) grass[d][1].push(j.id);
    if (d === 'south' && WOOD.includes(i.id) && !j.walk) behind.push(j.id); }
  // over a river: whatever Emerald has above and below its water and its banks
  const wet = {}; for (const [l, m] of Object.entries(RIVER)){ const of = i => rules.states[i].id, all = rules.south.filter(([a, b, n]) => n && rules.states[a].cls === 'W' && rules.states[b].cls === 'W'); wet[l] = [all.filter(([, b]) => of(b) === m).map(([a]) => of(a)), all.filter(([a]) => of(a) === m).map(([, b]) => of(b))]; }
  // and beside them, where the deck runs from north to south
  const shore = {}; for (const [l, m] of [...Object.entries(RIVER), ['s', LIP]]){ const of = i => rules.states[i].id, all = rules.east.filter(([a, b, n]) => n || (rules.states[a].cls === 'W' && rules.states[b].cls === 'W')); shore[l] = [all.filter(([, b]) => of(b) === m).map(([a]) => of(a)), all.filter(([a]) => of(a) === m).map(([, b]) => of(b))].map(v => v.filter(i => i < 512)); }
  const set = { east:new Set(), south:new Set() };
  for (const d of Deck.samples()){ const t = Deck.tiles(d), W = d.wide, H = d.tall, hedged = x => !d.down && d.hedges.some(h => x >= h && x < h + 4), treed = y => d.down && d.hedges.some(h => y >= h && y < h + 4), under = q => d.lies ? d.lies(q % W, (q/W) | 0) : null;
    for (const [q, v] of t){ const x = q % W, y = (q/W) | 0, a = id(v);
      for (const [dir, dx, dy] of [['east', 1, 0], ['south', 0, 1]]){
        // beside the deck, and instead of its shadow, there may be trees
        const next = x + dx < W && y + dy < H ? t.get(q + dy*W + dx) : null, last = x >= dx && y >= dy ? t.get(q - dy*W - dx) : null, soft = o => !o || o.name === '28';
        if (dy && soft(next) && v.name !== '28' && hedged(x)) for (const b of behind) set[dir].add(a*1024 + b);
        // a row of trees runs under a road from north to south: its rails may stand on any half of a tree
        if (dx && treed(y) && v.name !== '28'){ if (soft(next)) for (const b of TREES) set[dir].add(a*1024 + b); if (soft(last)) for (const b of TREES) set[dir].add(b*1024 + a); }
        const l = under(q); if (l && dx && d.down){ if (!next) for (const b of shore[l][1]) set[dir].add(a*1024 + b); if (!last) for (const b of shore[l][0]) set[dir].add(b*1024 + a); }
        if (l && dy && wet[l]){ if (!next) for (const b of wet[l][1]) set[dir].add(a*1024 + b); if (!last) for (const b of wet[l][0]) set[dir].add(b*1024 + a); }
        if (next) set[dir].add(a*1024 + id(next)); if (!l && soft(next)) for (const b of grass[dir][1]) set[dir].add(a*1024 + b); if (!l && soft(last)) for (const b of dy && /^754s?t/.test(v.name) ? WOOD : grass[dir][0]) set[dir].add(b*1024 + a); } } }
  const vanilla = kbIndex(loadKb(), 'cyclingroad').pairs, list = d => [...set[d]].filter(p => !vanilla[d].has(p)).sort((a, b) => a - b).map(p => [(p/1024) | 0, p % 1024]); return { east:list('east'), south:list('south') };
}
const make = () => ({ id:'cycling-road', secondary:'cyclingroad', status:'pictures approved by the owner 2026-12-29; over a river 2026-12-30', why:"The Cycling Road's raised deck after Emerald's Route 110, on grass and with longer posts (engine/cyclingRoad, overworld/solver/deck.js). Written by tools/overworld/approveCyclingRoad.js.", ...pairs() });
module.exports = { make };
if (require.main === module){
  const set = make(), text = fs.readFileSync(FILE, 'utf8'), line = `  ${JSON.stringify(set)}`, at = JSON.parse(text).sets.find(s => s.id === set.id);
  if (process.argv.includes('--check')){ const same = JSON.stringify(at) === JSON.stringify(set); console.log(same ? "approvedPairs.json has the Cycling Road's pairs" : 'approvedPairs.json has other pairs for the Cycling Road'); process.exit(same ? 0 : 1); }
  const lines = text.split('\n'), old = lines.findIndex(l => l.includes('"id":"cycling-road"')), cliffs = lines.findIndex(l => l.includes('"sheer-cliffs"'));
  if (old >= 0) lines[old] = line + (lines[old].endsWith(',') ? ',' : ''); else lines.splice(cliffs, 0, `${line},`);
  fs.writeFileSync(FILE, lines.join('\n')); console.log(`${set.east.length} pairs to the east, ${set.south.length} to the south`);
}
