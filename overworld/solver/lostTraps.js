// The lost traps of the deep sea task (docs/specs/restoration-tasks.md, M3): under a dive spot in the deep sea, rusted traps lie about on the sea floor
// (diveSpot.js, seabed.js), each with a Pokémon stuck in it. The first lies near where the player comes down; the others wait in the dark. The seabed's blocks hold
// the clump of seaweed that grows where each one was; the game draws bare sand there until it is open (engine/restorationTasks).
//
//   chooseTraps(solved, portions, rules)   portions: as chooseLakes, the squares of the deep sea's dive spots. rules: rules-cave.json. Sets `traps` on the
//                                          dive under each: [[x, y], ...], the first near the way down, and draws the seaweed. Returns the portions without room.
//
// A trap stands in the middle of three by three tiles of open sand, so there is always a way round it.
'use strict';

const { hash32 } = require('./solver.js');

const MOST = 4, LEAST = 3, APART = 6;                                   // traps; tiles between the middles of two
const id = b => b & 0x3FF;

function placeTraps(bed, L, seed = 0){
  const { w, h, blocks:B } = bed, [east, south] = [L.east, L.south].map(p => new Set(p.map(([a, b]) => a*1024 + b))), rnd = (...v) => hash32(seed, ...v)/2**32;
  const sand = c => id(B[c]) === L.dark || id(B[c]) === L.weed, clump = c => [-w - 1, -w, -w + 1, -1, 0, 1, w - 1, w, w + 1].map(d => c + d);
  // where seaweed may grow all round one: only beside what Emerald, or the reef, shows beside it
  const fits = c => { const x = c % w, y = (c/w) | 0; if (x < 2 || y < 2 || x > w - 3 || y > h - 3 || !clump(c).every(sand)) return false; const mine = new Set(clump(c)), at = e => (mine.has(e) ? L.weed : id(B[e]));
    return clump(c).every(e => east.has(at(e - 1)*1024 + at(e)) && east.has(at(e)*1024 + at(e + 1)) && south.has(at(e - w)*1024 + at(e)) && south.has(at(e)*1024 + at(e + w))); };
  const start = ((bed.from[1] + bed.from[3]) >> 1)*w + ((bed.from[0] + bed.from[2]) >> 1), far = new Map([[start, 0]]); for (const [c, n] of far) for (const d of [1, -1, w, -w]) if (!((B[c + d] >> 10) & 3) && !far.has(c + d)) far.set(c + d, n + 1);
  const spots = [...far].filter(([c]) => fits(c)).map(([c, n]) => ({ c, x:c % w, y:(c/w) | 0, n:n + rnd(c) })).sort((a, b) => a.n - b.n), traps = spots.slice(0, 1);
  const gap = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  while (traps.length && traps.length < MOST){ const [best] = spots.map(s => [Math.min(...traps.map(t => gap(s, t))) + rnd(s.c, 1), s]).sort((a, b) => b[0] - a[0]); if (!best || best[0] < APART) break; traps.push(best[1]); }
  if (traps.length < LEAST) return null;
  for (const t of traps) for (const e of clump(t.c)) B[e] = B[e] & ~0x3FF | L.weed;
  return traps.map(t => [t.x, t.y]);
}

function chooseTraps(solved, portions, rules){
  const without = [];
  for (const p of portions){
    const dive = (solved.dives || []).find(d => !d.traps && p.squares.some(({ x, y }) => { const q = solved.squares[d.square]; return q.x === x && q.y === y; }));
    const L = dive && [rules.seabed, rules.reef].find(L => L.secondary === dive.seabed.secondary), traps = L && placeTraps(dive.seabed, L, hash32(solved.squares[dive.square].x, solved.squares[dive.square].y));
    if (traps) dive.traps = traps; else without.push(p.at);
  }
  return without;
}

module.exports = { chooseTraps, placeTraps, MOST, LEAST, APART };
