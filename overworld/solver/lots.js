// O8a the abandoned parking lot of every town (docs/specs/restoration-tasks.md, T7): one of cityParks.js's parks, which the game paves
// over until the player has done the task there (engine/restorationTasks). Laid after a region is solved, on ground that came out
// open, so nothing else moves.
//
//   chooseLots(solved)   sets `lot` on one square of every town: { x, y, w, h, park, gardener:[x, y] }, in tiles of the square, and draws
//                        the park in its blocks where the town has none there yet. Returns the towns without room.
'use strict';

const { DRAWN, WALKED, DIRT, ROUND } = require('./cityParks.js');

const GRASS = 1, OPEN = [GRASS, ...WALKED], LOOSE = [224];       // what may lie round a lot; it may be laid over that and boulders of one tile, but not over a street
const SEEN = { x:7, y:5 };                        // a neighbour's edge is drawn as laid, not paved: a lot keeps out of sight of it
const SIDE = { min:5, max:18 };                   // of a lot: one to four squares of pavement
const RING = 1, LIKE = [12, 11];                  // open ground all round; the size of the one the owner played
const AGAIN = 100;                                // a park the region has already, only where no other fits
const id = b => b & 0x3FF, solid = b => (b >> 10) & 3, block = t => t | (WALKED.includes(t) || t === GRASS || CROWN.includes(t) || ROUND.includes(t) || t === BANK ? 3 << 12 : 1 << 10);
const CROWN = [462, 463], BANK = 2;               // a round tree's top, the ground below a pond and a round-edged pond, which is a puddle, can be walked on

// the squares of each town: those with buildings or parks, side by side in one tileset
function towns(solved){
  const mine = solved.squares.filter(q => (q.buildings && q.buildings.length) || q.parks), left = new Set(mine), out = [], of = q => q.secondary || solved.secondary;
  for (const q of mine){ if (!left.delete(q)) continue; const t = [q]; for (const a of t) for (const b of left) if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1 && of(a) === of(b)){ left.delete(b); t.push(b); } out.push(t); }
  return out;
}

// Room for a lot on a town square before it is solved, the nearest size to the one played first, with its ring: { x, y, w, h } or null.
// free(x, y): ground no street, building or edge needs; beside(x, y): the same or a street, which may run right along a lot.
const ROOMS = [[12, 9], [11, 9], [12, 8], [9, 9], [12, 7], [9, 8], [9, 7], [10, 6], [9, 6]];
function room(N, free, rnd, beside = free){
  for (const [w, h] of ROOMS){ const all = [];
    for (let y = SEEN.y; y + h <= N - SEEN.y; y++) for (let x = SEEN.x; x + w <= N - SEEN.x; x++){
      let ok = true; for (let j = -RING; j < h + RING && ok; j++) for (let i = -RING; i < w + RING; i++) if (!(i < 0 || j < 0 || i >= w || j >= h ? beside : free)(x + i, y + j)){ ok = false; break; }
      if (ok) all.push([x, y]); }
    if (all.length){ const [x, y] = all[Math.floor(rnd*all.length)]; return { x:x - RING, y:y - RING, w:w + 2*RING, h:h + 2*RING }; } }
  return null;
}

// where the player can get to on a square from (x, y), a tile at a time
function reached(blocks, N, from){
  const met = new Set([from]); for (const c of met) for (const [d, ok] of [[c - 1, c % N], [c + 1, (c + 1) % N], [c - N, c >= N], [c + N, c < N*(N - 1)]]) if (ok && !solid(blocks[d]) && blocks[d] >> 12 === 3) met.add(d);
  return met;
}

function chooseLots(solved){
  const used = new Set(solved.squares.flatMap(q => (q.parks || []).map(p => p.name))), without = [], at = new Set(solved.squares.map(q => `${q.x},${q.y}`));
  for (const town of towns(solved)){
    let best = null;
    for (const q of town){
      if (q.deck) continue;                       // the Cycling Road's own tileset has no pavement of the lots
      const N = q.w, B = q.blocks, near = (dx, dy, d) => at.has(`${q.x + dx},${q.y + dy}`) ? d : RING, lo = [near(-1, 0, SEEN.x), near(0, -1, SEEN.y)], hi = [N - near(1, 0, SEEN.x), N - near(0, 1, SEEN.y)];
      const fits = p => p.w >= SIDE.min && p.h >= SIDE.min && p.w <= SIDE.max && p.h <= SIDE.max, inside = (x, y, p) => x >= lo[0] && y >= lo[1] && x + p.w <= hi[0] && y + p.h <= hi[1];
      const score = p => -Math.abs(p.w - LIKE[0]) - Math.abs(p.h - LIKE[1]);
      const free = B.map(b => (OPEN.includes(id(b)) && !DIRT.includes(id(b)) && !solid(b) && b >> 12 === 3) || LOOSE.includes(id(b))), clear = c => OPEN.includes(id(B[c])) && !solid(B[c]) && B[c] >> 12 === 3;
      const gardener = (x, y, p, met) => { for (const [i, j] of [[p.w >> 1, p.h], [-1, p.h >> 1], [p.w, p.h >> 1], [p.w >> 1, -1]]){ const c = (y + j)*N + x + i; if (clear(c) && met.has(c)) return [x + i, y + j]; } return null; };
      const start = B.findIndex((b, c) => clear(c) && c % N && (c % N) < N - 1);
      if (start < 0) continue;
      let met = null; for (let c = 0; c < N*N; c++) if (clear(c) && !(met && met.has(c))){ const m = reached(B, N, c); if (!met || m.size > met.size) met = m; }
      // a park the town has already
      for (const p of q.parks || []){ const own = DRAWN.find(d => d.name === p.name); if (!own || !fits(own) || !inside(p.x, p.y, own)) continue; const g = gardener(p.x, p.y, own, met); if (g && (!best || score(own) + 6 > best.score)) best = { q, score:score(own) + 6, x:p.x, y:p.y, p:own, g, laid:true }; }
      const pool = DRAWN.filter(p => fits(p) && !used.has(p.name)).concat(DRAWN.filter(p => fits(p) && used.has(p.name)).map(p => ({ ...p, again:true })));
      for (const p of pool) for (let y = lo[1]; y + p.h <= hi[1]; y++) for (let x = lo[0]; x + p.w <= hi[0]; x++){
        const s = score(p) - (p.again ? AGAIN : 0); if (best && s <= best.score) continue;
        let ok = true; for (let j = -RING; j < p.h + RING && ok; j++) for (let i = -RING; i < p.w + RING; i++) if (!(j < 0 || i < 0 || j >= p.h || i >= p.w ? clear : c => free[c])((y + j)*N + x + i)){ ok = false; break; }
        if (!ok) continue; const g = gardener(x, y, p, met); if (g) best = { q, score:s, x, y, p, g };
      }
    }
    if (!best){ without.push(town.map(q => [q.x, q.y])); continue; }
    const { q, x, y, p, g } = best; used.add(p.name);
    if (!best.laid) p.cells.forEach((t, i) => { q.blocks[(y + ((i/p.w) | 0))*q.w + x + i % p.w] = block(t === null ? GRASS : t); });
    q.lot = { x, y, w:p.w, h:p.h, park:p.name, gardener:g };
  }
  return without;
}
module.exports = { chooseLots, room, towns, reached };
