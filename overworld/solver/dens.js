// The burrows of the desert task (docs/specs/restoration-tasks.md, T5): on one map of every desert portion lies a field of sand with seven scrapes in it, where somebody once
// started to dig. The player picks four of them for the helper to dig out into burrows, but nobody will live closer than CROWD steps to the next burrow. When all four are
// dug, somebody moves into each. Just one choice of four is far enough apart, so the burrows are always the same ones in the end (engine/restorationTasks). All of the
// ground is General's, so any secondary tileset will do.
//
//   chooseDens(solved, portions)   portions as in logs.js. Sets `dens` on one square of each: { burrows:[[x, y] x 4], decoys:[[x, y] x 3], asker:[x, y] }, and draws the sand in its
//                                  blocks. Returns the portions without room.
//
// Whoever moves in sits on the tile below the burrow. Keep BURROWS, DECOYS and CROWD like the game's (src/restoration_tasks.c).
'use strict';

const { reached } = require('./lots.js'), { hash32 } = require('./solver.js');

const GRASS = [1, 4, 13], SAND = [[280, 281, 282], [288, 289, 290], [296, 297, 298]];      // General's: grass; sand with grass round it
const BURROWS = 4, DECOYS = 3, CROWD = 5, SIZES = [[11, 8], [10, 7], [12, 6], [8, 9], [9, 7], [10, 6]];        // steps from one burrow to the next at least, along the tiles; how large the field is
const SEEN = { x:7, y:5 }, SPOTS = 12, TRIES = 1500, id = b => b & 0x3FF, solid = b => (b >> 10) & 3;
const steps = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]), apart = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) > 1;

/* Every way to dig as many burrows as there is room for: [the sets of four, how many sets are full with fewer]. */
function ways(all){
  const fits = set => set.every((a, i) => set.every((b, j) => i >= j || steps(all[a], all[b]) >= CROWD)), full = []; let dead = 0;
  for (let m = 1; m < 1 << all.length; m++){ const set = all.map((_, k) => k).filter(k => m >> k & 1); if (!fits(set)) continue; if (set.length >= BURROWS) full.push(set); else if (all.every((_, k) => set.includes(k) || !fits([...set, k]))) dead++; }
  return [full, dead];
}

/* The scrapes on a field of w by h: four, then the three that spoil it. The more dead ends the better. */
function scrape(w, h, seed){
  let best = null, n = 0; const rnd = () => hash32(seed, n++)/2**32, spot = () => [1 + Math.floor(rnd()*(w - 2)), 1 + Math.floor(rnd()*(h - 3))];
  for (let t = 0; t < TRIES; t++){
    const all = [], below = c => all.some(([x, y]) => (c[0] === x && c[1] === y + 1) || (c[0] === x && c[1] + 1 === y));
    for (let k = 0; k < 40 && all.length < BURROWS; k++){ const c = spot(); if (all.every(o => steps(o, c) >= CROWD)) all.push(c); } if (all.length < BURROWS) continue;
    for (let k = 0; k < 40 && all.length < BURROWS + DECOYS; k++){ const c = spot(); if (all.every(o => apart(o, c)) && !below(c)) all.push(c); } if (all.length < BURROWS + DECOYS) continue;
    const [full, dead] = ways(all); if (full.length === 1 && (!best || dead > best.dead)) best = { dead, all };
  }
  return best && best.all;
}

function placeDens(q, seed = 0){
  const N = q.w, H = q.h, B = q.blocks, loose = new Set(((q.landmark || {}).rocks || []).map(([x, y]) => y*N + x)), xy = c => [c % N, (c/N) | 0], rnd = (...v) => hash32(seed, ...v)/2**32, ROUND = [-N - 1, -N, -N + 1, -1, 1, N - 1, N, N + 1];
  const ground = B.map((b, c) => !solid(b) && b >> 12 === 3 && !loose.has(c)), from = B.findIndex((b, c) => ground[c] && !GRASS.includes(id(b))); if (from < 0) return null;
  const met = reached(B, N, from), grass = B.map((b, c) => ground[c] && GRASS.includes(id(b)) && met.has(c));
  for (const [w, h] of SIZES){
    const free = []; for (let y = SEEN.y; y + h <= H - SEEN.y; y++) for (let x = SEEN.x; x + w <= N - SEEN.x; x++){ let ok = true; for (let j = y; ok && j < y + h; j++) for (let i = x; ok && i < x + w; i++) ok = grass[j*N + i]; if (ok) free.push([x, y]); }
    for (const [x, y] of free.sort((a, b) => rnd(...a) - rnd(...b)).slice(0, SPOTS)){
      const all = scrape(w, h, hash32(seed, x, y)); if (!all) continue; const at = all.map(([i, j]) => [x + i, y + j]), tile = ([i, j]) => j*N + i, taken = new Set([...at, ...at.slice(0, BURROWS).map(([i, j]) => [i, j + 1])].map(tile)), off = c => { const [i, j] = xy(c); return Math.max(x - i, i - x - w + 1, y - j, j - y - h + 1); };
      const near = B.flatMap((b, c) => { const [i, j] = xy(c); return i > 2 && j > 2 && i < N - 3 && j < H - 3 && grass[c] && id(b) !== 13 && off(c) > 0 && off(c) < 4 && ROUND.every(d => ground[c + d] && met.has(c + d)) ? [c] : []; }).sort((a, b) => off(a) - off(b) || rnd(a, 1) - rnd(b, 1));
      const asker = near.find(a => { const left = reached(B.map((b, c) => (taken.has(c) || c === a ? b | 1 << 10 : b)), N, from); return [...met].every(c => taken.has(c) || c === a || left.has(c)); });
      if (asker !== undefined) return { box:[x, y, w, h], burrows:at.slice(0, BURROWS), decoys:at.slice(BURROWS), asker:xy(asker) };
    }
  }
  return null;
}

const TAKEN = ['lot', 'logs', 'meadow', 'lake', 'reef', 'shore', 'river', 'net', 'deck', 'heath', 'marsh', 'flat', 'grove', 'rings', 'dens', 'tracks'];
function chooseDens(solved, portions){
  const squares = new Map(solved.squares.filter(q => !q.look).map(q => [`${q.x},${q.y}`, q])), without = [];
  for (const portion of portions){
    let done = false; const far = q => Math.hypot(q.x - portion.at.x, q.y - portion.at.y);
    for (const q of portion.squares.map(s => squares.get(`${s.x},${s.y}`)).filter(q => q && !TAKEN.some(k => q[k]) && !(q.buildings || []).length).sort((a, b) => far(a) - far(b))){
      const got = placeDens(q, hash32(q.x, q.y)); if (!got) continue; const { box:[x, y, w, h], ...dens } = got; q.dens = dens; done = true;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) q.blocks[(y + j)*q.w + x + i] = 3 << 12 | SAND[j ? j < h - 1 ? 1 : 2 : 0][i ? i < w - 1 ? 1 : 2 : 0];
      break;
    }
    if (!done) without.push(portion.at);
  }
  return without;
}

module.exports = { chooseDens, placeDens, scrape, ways, steps, GRASS, SAND, BURROWS, DECOYS, CROWD };
