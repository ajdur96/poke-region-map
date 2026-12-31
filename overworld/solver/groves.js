// The bare clearing of the tropical forest task (docs/specs/restoration-tasks.md, T1): on one map of every tropical forest portion lies a clearing of bare dirt, and a sapling
// comes up wherever the player's helper steps. The map's blocks hold the young trees it is full of afterwards; the game draws the dirt over every tile nobody has
// walked yet (engine/restorationTasks).
//
//   chooseGroves(solved, portions)   portions as in logs.js. Sets `grove` on one square of each: { box:[x, y, w, h], asker:[x, y] }, and draws the young trees in its
//                                    blocks. Returns the portions without room.
//
// Everything can be walked on all the time. The game keeps a bit for each tile, so there are MOST of them at most.
'use strict';

const { reached } = require('./lots.js'), { hash32 } = require('./solver.js');

const SETS = new Set(['petalburg', 'rustboro']);  // the tilesets that have the saplings (engine/restorationTasks/drawSaplings.py)
const YOUNG = 0x399, KINDS = 2, TALL = 13, GRASS = [1, 4, TALL], MOST = 32;           // the young trees' metatiles on grass; General's grass: plain, flowers, tall
const SEEN = { x:7, y:5 }, SIZES = [[8, 4], [6, 5], [5, 6], [7, 4], [4, 7], [5, 5], [6, 4], [4, 6], [5, 4], [4, 5]];           // a neighbour's edge is drawn as laid, without the dirt: the clearing keeps out of sight of it
const id = b => b & 0x3FF, solid = b => (b >> 10) & 3;

function placeGrove(q, seed = 0){
  const N = q.w, H = q.h, B = q.blocks, rocks = new Set(((q.landmark || {}).rocks || []).map(([x, y]) => y*N + x)), xy = c => [c % N, (c/N) | 0], rnd = (...v) => hash32(seed, ...v)/2**32;
  const walked = B.map((b, c) => !solid(b) && b >> 12 === 3 && !rocks.has(c)), start = B.findIndex((b, c) => walked[c] && !GRASS.includes(id(b))), from = start < 0 ? walked.indexOf(true) : start;
  if (from < 0) return null;
  const met = reached(B, N, from), grass = B.map((b, c) => walked[c] && GRASS.includes(id(b)) && met.has(c)), round = [-N - 1, -N, -N + 1, -1, 1, N - 1, N, N + 1];
  for (const [w, h] of SIZES){
    const boxes = [];             // with grass one tile round it for the edge of the dirt
    for (let y = SEEN.y + 1; y + h < H - SEEN.y; y++) for (let x = SEEN.x + 1; x + w < N - SEEN.x; x++){ let ok = true; for (let j = -1; ok && j <= h; j++) for (let i = -1; ok && i <= w; i++) ok = grass[(y + j)*N + x + i]; if (ok) boxes.push([rnd(x, y, w, h), x, y]); }
    for (const [, x, y] of boxes.sort((a, b) => a[0] - b[0]).slice(0, 20)){
      const off = c => { const [i, j] = xy(c); return Math.max(x - i, i - x - w + 1, y - j, j - y - h + 1, 0); };
      const near = B.flatMap((b, c) => { const [i, j] = xy(c); return i > 2 && j > 2 && i < N - 3 && j < H - 3 && grass[c] && id(b) !== TALL && off(c) >= 2 && off(c) <= 3 && round.every(d => walked[c + d] && met.has(c + d)) ? [c] : []; });
      if (near.length) return { box:[x, y, w, h], asker:xy(near.sort((a, b) => off(a) - off(b) || rnd(a, 1) - rnd(b, 1))[0]) };
    }
  }
  return null;
}

function chooseGroves(solved, portions){
  const squares = new Map(solved.squares.filter(q => !q.look).map(q => [`${q.x},${q.y}`, q])), without = [];
  for (const portion of portions){
    let done = false; const far = q => Math.hypot(q.x - portion.at.x, q.y - portion.at.y);
    for (const q of portion.squares.map(s => squares.get(`${s.x},${s.y}`)).filter(q => q && SETS.has(q.secondary || solved.secondary) && !['lot', 'logs', 'meadow', 'lake', 'reef', 'shore', 'river', 'net', 'deck', 'heath', 'marsh', 'flat', 'grove'].some(k => q[k]) && !(q.buildings || []).length).sort((a, b) => far(a) - far(b))){
      const grove = placeGrove(q, hash32(q.x, q.y)); if (!grove) continue; q.grove = grove; done = true; const [x, y, w, h] = grove.box;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++){ const c = (y + j)*q.w + x + i; q.blocks[c] = q.blocks[c] & ~0x3FF | YOUNG + hash32(q.x, q.y, c) % KINDS; } break;
    }
    if (!done) without.push(portion.at);
  }
  return without;
}

module.exports = { chooseGroves, placeGrove, YOUNG, KINDS, MOST, SIZES };
