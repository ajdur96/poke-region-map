// The littered bank of the shoreline task (docs/specs/restoration-tasks.md, MT1): heaps of washed-up trash along the water of one map in every shoreline portion, each
// with a shelled Pokémon under it. The player hauls the trash off and flips the ones on their backs into the water; every second one is buried, and the helper digs it
// out. The map's blocks hold clean grass; the game draws the litter round each heap that is left (engine/restorationTasks).
//
//   chooseShores(solved, portions)   portions: as chooseLakes. Sets `shore` on one square of each: { heaps:[[x, y], ...], asker:[x, y] }, and marks the littered
//                                    grass in its blocks. Returns the portions without room.
//
// A heap lies right beside open water, so the Pokémon under it needs one jump and nobody is in its way. Litter belongs to the heap nearest to it, the first where two
// are as near: the game goes by the same rule.
'use strict';

const { hash32 } = require('./solver.js'), { watersOf } = require('./lakes.js'), { reached } = require('./lots.js');

const SETS = new Set(['petalburg', 'rustboro']);     // the tilesets that have the litter (engine/restorationTasks/drawShore.py)
const GRASS = 1, BANK = 2, LITTER = 0x3B9, KINDS = 3;      // General's grass, and the row of it below water; grass under litter of three kinds
const HEAPS = 5, APART = 4, FAR = 14, CALM = 12;     // tiles between two heaps, from the middle one to any other; open tiles the water has at least
const ROUND = 2, EACH = 4, EDGE = { x:7, y:5 };      // litter lies so near a heap, on so many tiles; none in a neighbour's sight
const id = b => b & 0x3FF, solid = b => (b >> 10) & 3;

const nearest = (x, y, heaps) => heaps.map(([i, j], k) => [Math.abs(i - x) + Math.abs(j - y), k]).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0][1];

function placeShore(q, seed = 0){
  const { N, B, DIR, xy, away, waters, stander } = watersOf(q, CALM), rnd = (...v) => hash32(seed, ...v)/2**32, l = q.lot, H = q.h; let best = null;
  const bare = (c, ids = [GRASS]) => { const [x, y] = xy(c); return ids.includes(id(B[c])) && !solid(B[c]) && B[c] >> 12 === 3 && x > 0 && y > 0 && x < N - 1 && y < H - 1 && !(l && x >= l.x - 1 && y >= l.y - 1 && x <= l.x + l.w && y <= l.y + l.h); };
  for (const { ride, shore } of waters){
    const near = shore.filter(c => bare(c, [GRASS, BANK]) && DIR.some(d => ride.has(c + d))); if (near.length < HEAPS) continue; const met = reached(B, N, near[0]);
    // what is left to walk on with heaps in the way, but for the tiles they lie on: all of it, or the heaps don't fit
    const clear = heaps => { const shut = new Set(heaps), left = reached(B.map((b, c) => (shut.has(c) ? b | 1 << 10 : b)), N, [...met].find(c => !shut.has(c))); return [...met].every(c => shut.has(c) || left.has(c)) && heaps.every(c => DIR.some(d => left.has(c + d))); };
    const spots = near.filter(c => met.has(c) && clear([c]));
    for (const mid of [...spots].sort((a, b) => rnd(a, 1) - rnd(b, 1)).slice(0, 30)){
      const heaps = []; for (const c of spots.filter(c => away(c, mid) <= FAR).sort((a, b) => away(a, mid) + 5*rnd(a, mid, 2) - away(b, mid) - 5*rnd(b, mid, 2))) if (heaps.length < HEAPS && heaps.every(o => away(o, c) >= APART)) heaps.push(c);
      if (heaps.length < HEAPS) continue; if (!clear(heaps)) continue;
      const asker = stander(mid); if (asker === undefined || heaps.includes(asker) || heaps.some(c => away(c, asker) < 2)) continue;
      const score = Math.max(...heaps.map(c => away(c, mid))) + rnd(mid, 3); if (!best || score < best.score) best = { score, heaps, asker, met, xy };
    }
  }
  if (!best) return null; const { heaps, asker, met } = best, own = heaps.map(xy), marks = new Map(), count = heaps.map(() => 0);
  for (const c of [...met].filter(c => bare(c) && c !== asker && !heaps.includes(c)).sort((a, b) => rnd(a, 4) - rnd(b, 4))){ const [x, y] = xy(c), k = nearest(x, y, own); if (x < EDGE.x || y < EDGE.y || x >= N - EDGE.x || y >= H - EDGE.y || away(c, heaps[k]) > ROUND || count[k] === EACH) continue; count[k]++; marks.set(c, LITTER + Math.floor(rnd(c, 5)*KINDS)); }
  return { heaps:own, asker:xy(asker), marks, score:best.score };
}

function chooseShores(solved, portions){
  const without = [];
  for (const p of portions){
    let best = null;
    for (const { x, y } of p.squares){ const q = solved.squares.find(q => q.x === x && q.y === y && !q.look); if (!q || !SETS.has(q.secondary || solved.secondary) || q.lake || q.reef || q.logs || q.meadow) continue; const got = placeShore(q, hash32(x, y, 0x5E)); if (got && (!best || got.score < best.got.score)) best = { q, got }; }
    if (!best){ without.push(p.at); continue; }
    const { q, got:{ heaps, asker, marks } } = best; for (const [c, id] of marks) q.blocks[c] = id | q.blocks[c] & ~0x3FF; q.shore = { heaps, asker };
  }
  return without;
}

module.exports = { chooseShores, placeShore, nearest, HEAPS, LITTER, KINDS };
