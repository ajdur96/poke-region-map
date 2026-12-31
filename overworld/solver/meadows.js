// The overgrown meadows of the grassland task (docs/specs/restoration-tasks.md, T4): one on a map of every grassland portion, shut by dry growth until
// the player's helper has grazed or burnt it down. The map's blocks hold the meadow it becomes; the game draws the growth (engine/restorationTasks).
//
//   chooseMeadows(solved, portions)   portions as in logs.js. Sets `meadow` on one square of each: { x, y, w, h, asker:[x, y] }, the box round
//                                     it in tiles, and draws it in the square's blocks. Returns the portions without room.
'use strict';

const { reached } = require('./lots.js'), { hash32 } = require('./solver.js');

const SETS = new Set(['petalburg', 'rustboro', 'fortree', 'fallarbor', 'kantolandmarks']);   // the tilesets that have it (engine/restorationTasks/drawMeadow.py)
const MEADOW = 0x3E1, FLOWERS = 1, TALL = 2;      // short grass, then these
const GRASS = [1, 4, 13];                         // General: plain, flowers, tall
const SEEN = { x:7, y:5 };                        // a neighbour's edge is drawn as laid, without the growth: a meadow keeps out of sight of it
const SIZES = [[12, 9], [12, 8], [11, 8], [10, 8], [12, 6], [9, 8], [8, 8], [9, 6], [8, 6]];
const FULL = 0.8;                                 // of its box that must be grass
const PATCH = 4, id = b => b & 0x3FF, solid = b => (b >> 10) & 3;

/* The patches the game shares a side out over, and which of them a tile is in (SideSquares and SideSquareAt in src/restoration_tasks.c). */
const sides = n => Math.min(Math.max(Math.floor((n + PATCH/2)/PATCH), 1), 4), sideAt = (at, n) => { let s = 0; while (Math.floor((s + 1)*n/sides(n)) <= at) s++; return s; };
const patchOf = (m, x, y) => sideAt(y - m.y, m.h)*sides(m.w) + sideAt(x - m.x, m.w);

/* Room for a meadow on a square: { x, y, w, h, asker, cells } or null. The way to every place stays open, and every patch can be got at. */
function placeMeadow(q, seed = 0){
  const N = q.w, H = q.h, B = q.blocks, rocks = new Set(((q.landmark || {}).rocks || []).map(([x, y]) => y*N + x));
  const walked = B.map((b, c) => !solid(b) && b >> 12 === 3 && !rocks.has(c)), start = B.findIndex((b, c) => walked[c] && !GRASS.includes(id(b))), from = start < 0 ? walked.indexOf(true) : start;
  if (from < 0) return null;
  const met = reached(B, N, from), grass = B.map((b, c) => walked[c] && GRASS.includes(id(b)) && met.has(c));
  for (const [w, h] of SIZES){
    const boxes = []; for (let y = SEEN.y; y + h <= H - SEEN.y; y++) for (let x = SEEN.x; x + w <= N - SEEN.x; x++) boxes.push([hash32(seed, x, y, w*16 + h), x, y]);
    for (const [, x, y] of boxes.sort((a, b) => a[0] - b[0])){
      let cells = []; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (grass[(y + j)*N + x + i]) cells.push((y + j)*N + x + i);
      if (cells.length < FULL*w*h) continue;
      const cut = c => [0, w - 1].includes(c % N - x) && [0, h - 1].includes(((c/N) | 0) - y) || ([0, w - 1].includes(c % N - x) || [0, h - 1].includes(((c/N) | 0) - y)) && hash32(seed, c, 0x3E1) % 4 === 0;
      cells = largest(cells.filter(c => !cut(c)), N);                // ragged along its sides
      const box = { x:Math.min(...cells.map(c => c % N)), y:Math.min(...cells.map(c => (c/N) | 0)) }; box.w = Math.max(...cells.map(c => c % N)) - box.x + 1; box.h = Math.max(...cells.map(c => (c/N) | 0)) - box.y + 1;
      if (cells.length < FULL*(w*h - 4) - 8 || box.w < 7 || box.h < 6) continue;
      const grown = new Set(cells); if (grown.has(from)) continue;
      const shut = extra => reached(B.map((v, c) => (grown.has(c) || c === extra ? v | 1 << 10 : v)), N, from), out = shut(-1);
      if ([...met].some(c => !out.has(c) && !grown.has(c))) continue;
      const by = c => [c - 1, c + 1, c - N, c + N], left = new Set(cells.map(c => patchOf(box, c % N, (c/N) | 0))), open = new Set(out);      // as the player opens it, patch by patch
      for (let more = true; more && left.size;){ more = false; for (const p of left) if (cells.some(c => patchOf(box, c % N, (c/N) | 0) === p && by(c).some(d => open.has(d)))){ left.delete(p); cells.forEach(c => patchOf(box, c % N, (c/N) | 0) === p && open.add(c)); more = true; } }
      if (left.size) continue;
      const mid = [box.x + box.w/2, box.y + box.h/2], far = c => Math.hypot(c % N - mid[0], ((c/N) | 0) - mid[1]);
      const asker = [...out].filter(c => walked[c] && id(B[c]) === 1 && !by(c).some(d => grown.has(d))).sort((a, b) => far(a) - far(b) || a - b).slice(0, 16)
        .find(c => { const m = shut(c); return [...out].every(d => m.has(d) || d === c); });
      if (asker !== undefined) return { ...box, asker:[asker % N, (asker/N) | 0], cells };
    }
  }
  return null;
}

function largest(cells, N){
  const left = new Set(cells); let best = [];
  for (const c of cells){ if (!left.delete(c)) continue; const part = [c]; for (const a of part) for (const d of [a - 1, a + 1, a - N, a + N]) if (left.delete(d)) part.push(d); if (part.length > best.length) best = part; }
  return best.sort((a, b) => a - b);
}

function chooseMeadows(solved, portions){
  const squares = new Map(solved.squares.filter(q => !q.look).map(q => [`${q.x},${q.y}`, q])), without = [];
  for (const portion of portions){
    const far = q => Math.hypot(q.x - portion.at.x, q.y - portion.at.y); let best = null;
    const can = portion.squares.map(s => squares.get(`${s.x},${s.y}`)).filter(q => q && SETS.has(q.secondary || solved.secondary) && !q.lot && !q.logs && !q.deck && !q.sheer && !(q.buildings || []).length).sort((a, b) => far(a) - far(b));
    for (const q of can){ const m = placeMeadow(q, hash32(q.x, q.y)); if (m && (!best || m.cells.length > best.m.cells.length*1.3)) best = { q, m }; }
    if (!best){ without.push(portion.at); continue; }
    const { q, m:{ cells, ...meadow } } = best; q.meadow = meadow;
    for (const c of cells){ const v = hash32(q.x, q.y, c, 0x74) % 100; q.blocks[c] = MEADOW + (v < 24 ? FLOWERS : v < 52 ? TALL : 0) | 3 << 12; }
  }
  return without;
}

module.exports = { chooseMeadows, placeMeadow, patchOf, MEADOW };
