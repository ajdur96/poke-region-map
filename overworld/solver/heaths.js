// The buried seeds of the shrubland task (docs/specs/restoration-tasks.md, T3): on one map of every shrubland portion lies a patch of bare soil, and the seeds that
// would grow there are buried here and there on the same map. The player's helper digs them up, the player plants them. The map's blocks hold the flowering heath
// the patch becomes; the game draws the soil over what isn't planted yet (engine/restorationTasks).
//
//   chooseHeaths(solved, portions)   portions as in logs.js. Sets `heath` on one square of each: { box:[x, y, w, h], mounds:[[x, y], ...], asker:[x, y] }, and draws
//                                    the heath in its blocks. Returns the portions without room.
//
// Soil and heath can both be walked on, so the patch shuts nothing off; a mound and whoever asks stand clear of everything, with a way round them, and no mound hides
// in tall grass.
'use strict';

const { reached } = require('./lots.js'), { hash32 } = require('./solver.js');

const SETS = new Set(['petalburg', 'rustboro']);  // the tilesets that have the soil and the heath (engine/restorationTasks/drawParkingLot.py, drawHeath.py)
const HEATH = 0x39E, KINDS = 2, TALL = 13, GRASS = [1, 4, TALL];             // the heath's metatiles; General's grass: plain, flowers, tall
const SEEN = { x:7, y:5 };                        // a neighbour's edge is drawn as laid, without the soil: the patch keeps out of sight of it
const SIZES = [[9, 8], [8, 8], [9, 6], [8, 6], [6, 8], [6, 6]], MOUNDS = 4, APART = 7, OFF = 4, EDGE = 3;      // two beds by two, as the game shares a side out (SideSquares); tiles: between two mounds, from a mound to the patch, to the map's edge
const id = b => b & 0x3FF, solid = b => (b >> 10) & 3;

function placeHeath(q, seed = 0){
  const N = q.w, H = q.h, B = q.blocks, rocks = new Set(((q.landmark || {}).rocks || []).map(([x, y]) => y*N + x)), xy = c => [c % N, (c/N) | 0], rnd = (...v) => hash32(seed, ...v)/2**32;
  const walked = B.map((b, c) => !solid(b) && b >> 12 === 3 && !rocks.has(c)), start = B.findIndex((b, c) => walked[c] && !GRASS.includes(id(b))), from = start < 0 ? walked.indexOf(true) : start;
  if (from < 0) return null;
  const met = reached(B, N, from), grass = B.map((b, c) => walked[c] && GRASS.includes(id(b)) && met.has(c)), round = [-N - 1, -N, -N + 1, -1, 1, N - 1, N, N + 1];
  const clear = B.flatMap((b, c) => { const [x, y] = xy(c); return x >= EDGE && y >= EDGE && x < N - EDGE && y < H - EDGE && grass[c] && round.every(d => walked[c + d] && met.has(c + d)) ? [c] : []; });
  for (const [w, h] of SIZES){
    const boxes = []; for (let y = SEEN.y; y + h <= H - SEEN.y; y++) for (let x = SEEN.x; x + w <= N - SEEN.x; x++){ let ok = true; for (let j = 0; ok && j < h; j++) for (let i = 0; ok && i < w; i++) ok = grass[(y + j)*N + x + i]; if (ok) boxes.push([rnd(x, y, w, h), x, y]); }
    for (const [, x, y] of boxes.sort((a, b) => a[0] - b[0]).slice(0, 20)){
      const off = c => { const [i, j] = xy(c); return Math.max(x - i, i - x - w + 1, y - j, j - y - h + 1, 0); }, gap = (a, b) => Math.max(Math.abs(a % N - b % N), Math.abs(((a/N) | 0) - ((b/N) | 0)));
      const near = clear.filter(c => off(c) === 2).sort((a, b) => rnd(a, 1) - rnd(b, 1)); if (!near.length) continue; const asker = near[0];
      const far = clear.filter(c => id(B[c]) !== TALL && off(c) >= OFF && gap(c, asker) > 2), mounds = far.length ? [far.slice().sort((a, b) => rnd(a, 2) - rnd(b, 2))[0]] : [];
      while (mounds.length && mounds.length < MOUNDS){ const [best] = far.map(c => [Math.min(...mounds.map(m => gap(c, m))) + 2*rnd(c, 3), c]).sort((a, b) => b[0] - a[0]); if (best[0] < APART) break; mounds.push(best[1]); }
      if (mounds.length === MOUNDS) return { box:[x, y, w, h], mounds:mounds.map(xy), asker:xy(asker) };
    }
  }
  return null;
}

function chooseHeaths(solved, portions){
  const squares = new Map(solved.squares.filter(q => !q.look).map(q => [`${q.x},${q.y}`, q])), without = [];
  for (const portion of portions){
    let done = false; const far = q => Math.hypot(q.x - portion.at.x, q.y - portion.at.y);
    for (const q of portion.squares.map(s => squares.get(`${s.x},${s.y}`)).filter(q => q && SETS.has(q.secondary || solved.secondary) && !['lot', 'logs', 'meadow', 'lake', 'reef', 'shore', 'river', 'net', 'deck', 'heath', 'marsh', 'flat', 'grove', 'rings', 'dens', 'tracks'].some(k => q[k]) && !(q.buildings || []).length).sort((a, b) => far(a) - far(b))){
      const heath = placeHeath(q, hash32(q.x, q.y)); if (!heath) continue; q.heath = heath; done = true; const [x, y, w, h] = heath.box;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++){ const c = (y + j)*q.w + x + i; q.blocks[c] = q.blocks[c] & ~0x3FF | HEATH + (hash32(q.x, q.y, c) % 3 ? 0 : 1); } break;
    }
    if (!done) without.push(portion.at);
  }
  return without;
}

module.exports = { chooseHeaths, placeHeath, HEATH, KINDS, MOUNDS, APART, OFF };
