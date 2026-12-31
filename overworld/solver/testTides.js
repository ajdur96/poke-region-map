// Checks tides.js, the silted channel of a sea cave. Run: node overworld/solver/testTides.js
'use strict';
const { chooseTides, route, PLUGS, DEEP_OFF, SHALLOW, SAND, POOL } = require('./tides.js'), { interiors } = require('./interiors.js');
const rules = require('./rules-cave.json'), styles = require('../dungeonStyles.json');
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const id = b => b & 0x3FF, solid = b => (b >> 10) & 3, square = kind => [{ x:3, y:4, w:36, landmark:{ kind, look:'mound', door:[10, 10] } }];
check(SAND === 673 && SHALLOW === 414, 'the sand src/restoration_tasks.c draws is the beach\'s');

const SEEDS = 12, wrong = new Map(); let caves = 0; const must = (ok, what) => { if (!wrong.has(what)) wrong.set(what, 0); if (!ok) wrong.set(what, wrong.get(what) + 1); };
for (let seed = 0; seed < SEEDS; seed++){
  const was = interiors(square('sea-cave'), rules, styles, seed), now = JSON.parse(JSON.stringify(was)); must(!chooseTides({ squares:square('sea-cave'), interiors:now }).length && now[0].floors.filter(f => f.tide).length === 1, 'every sea cave has one silted channel');
  const k = now[0].floors.findIndex(f => f.tide); if (k < 0) continue; caves++;
  const f = now[0].floors[k], b = was[0].floors[k], N = f.w, at = ([x, y]) => y*N + x, DIR = [1, -1, N, -N], { from, to, pool:[X, Y, W, H], plugs, worker } = f.tide, way = route(from, to).map(at), line = new Set(way), pool = new Set(Array.from({ length:W*H }, (_, i) => (Y + ((i/W) | 0))*N + X + i % W));
  must(f.blocks.every((v, c) => v === b.blocks[c] || line.has(c) || (pool.has(c) && DIR.some(d => c + d === at(to)))), 'only the channel is laid, and where it runs into the pool');
  must(way.every(c => id(f.blocks[c]) === SHALLOW && !solid(f.blocks[c]) && f.blocks[c] >> 12 === 3) && way.every((c, i) => !i || DIR.includes(c - way[i - 1])), 'it is one stretch of shallow water');
  must(solid(f.blocks[way[0] - N]) && from[1] >= 1 && DIR.some(d => pool.has(at(to) + d)) && !way.some(c => pool.has(c)), 'from the foot of a wall to the pool');
  must([...pool].every(c => POOL.has(id(f.blocks[c])) && !solid(f.blocks[c])) && [...pool].every(c => DIR.every(d => pool.has(c + d) || line.has(c + d) || !POOL.has(id(f.blocks[c + d])))), 'the pool is all of it, and nothing but water');
  must(plugs.length >= PLUGS[0] && plugs.length <= PLUGS[1] && plugs.every(p => line.has(at(p))) && at(plugs[0]) !== way[0], `${PLUGS[0]} to ${PLUGS[1]} plugs in the channel, and water before the first`);
  must([...pool].filter(c => f.blocks[c] >> 12 === 1).every(c => plugs.every(([x, y]) => Math.abs(c % N - x) + Math.abs(((c/N) | 0) - y) >= DEEP_OFF)), 'deep water never rises next to whoever digs');
  must(!(f.objects || []).length, 'nothing else on that floor needs its flags');
  // dry, with all plugs in: everything the player can walk to afterwards but the pool is within reach, and no way on opens or shuts
  const [x, y] = f.ways[k ? 'back' : 'out'], door = at([x, y]), start = [door + N, door - N, door - 1, door + 1].find(t => !solid(f.blocks[t])), ways = Object.values(f.ways).map(at);
  const walk = (dry, stuck) => { const shut = new Set([...(stuck ? plugs.map(at) : []), at(worker)]), met = new Set([start]); for (const c of met) for (const d of DIR){ const e = c + d; if (!met.has(e) && !shut.has(e) && !solid(f.blocks[e]) && (f.blocks[e] >> 12 === 3 || (dry && pool.has(e)))) met.add(e); } return met; };
  const before = walk(true, true), after = walk(false, false), beside = (met, c) => DIR.some(d => met.has(c + d));
  must([...after].every(c => before.has(c) || plugs.some(p => at(p) === c)) && plugs.every(p => beside(before, at(p))) && beside(before, at(worker)), 'every plug and the old man can be got at, whichever comes first');
  must(ways.every(w => beside(before, w) === beside(after, w)), 'no way on waits for the task or is lost to it');
}
for (const [what, n] of wrong) check(!n, what + (n ? ` (${n} of ${SEEDS} not)` : ''));
check(caves === SEEDS, `${caves} of ${SEEDS} sea caves`);
check(!chooseTides({ squares:square('cave'), interiors:[{ square:0, kind:'cave', look:'granite', secondary:'cave', floors:[] }] }).length, 'other dungeons have none');
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
