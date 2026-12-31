// The tide pools of the built shoreline task (docs/specs/restoration-tasks.md, MT3): on one map of every built shoreline portion, three rings of rocks (two where there is no room) lie
// near the water, each with one rock missing and that rock lying about. The player's helper shoves it straight away from the player, and so into the gap. When the
// tide comes, the closed rings hold water and somebody moves into each. The map's blocks hold the finished pools; the game opens the rings
// and draws dry ground in them (engine/restorationTasks). All of it is General's, so any secondary tileset will do.
//
//   chooseRings(solved, portions)   portions as in logs.js. Sets `rings` on one square of each: { rings:[{ at:[x, y], stone:[x, y] }, ...], asker:[x, y] }, at: the top left tile, and draws
//                                   the pools in its blocks. Returns the portions without room.
//
// A rock slides SHOVE tiles, or as far as it can: only onto ground with ground or a ring on all eight sides, or into a gap, and never by a player who would have to stand on a ring. That every
// place a rock can get to has a way into its gap is played through here. Keep the rule, GAPS and SIDE like the game's (src/restoration_tasks.c).
'use strict';

const { reached } = require('./lots.js'), { hash32 } = require('./solver.js');

const GRASS = [1, 4, 13], ROCK = 224, POOL = [[200, 202], [216, 218]];      // General's: grass, a boulder on it, the corners of its pool
const SIDE = 4, RINGS = 3, LEAST = 2, SHOVE = 2, GAPS = [[1, 0], [3, 1], [0, 2]];     // tiles a side; where the first, second and third ring has its gap
const APART = 4, SHORE = 7, SPREAD = 14, NEAR = 5, SHOVES = 3;               // tiles between two rings, to the water at most, from the first ring to any other; from a gap to its rock, and the shoves it takes
const SEEN = { x:7, y:5 }, TRIES = 24, id = b => b & 0x3FF, solid = b => (b >> 10) & 3;

function placeRings(q, seed = 0){
  const N = q.w, H = q.h, B = q.blocks, loose = new Set(((q.landmark || {}).rocks || []).map(([x, y]) => y*N + x)), xy = c => [c % N, (c/N) | 0], rnd = (...v) => hash32(seed, ...v)/2**32, DIR = [1, -1, N, -N], ROUND = [-N - 1, -N, -N + 1, -1, 1, N - 1, N, N + 1];
  const ground = B.map((b, c) => !solid(b) && b >> 12 === 3 && !loose.has(c)), wet = B.flatMap((b, c) => (!solid(b) && b >> 12 === 1 ? [xy(c)] : [])), from = B.findIndex((b, c) => ground[c] && !GRASS.includes(id(b))); if (from < 0 || !wet.length) return null;
  const met = reached(B, N, from), grass = B.map((b, c) => ground[c] && GRASS.includes(id(b)) && met.has(c)), free = [];
  for (let y = SEEN.y; y + SIDE <= H - SEEN.y; y++) for (let x = SEEN.x; x + SIDE <= N - SEEN.x; x++){
    let ok = true; for (let j = y - 1; ok && j <= y + SIDE; j++) for (let i = x - 1; ok && i <= x + SIDE; i++) ok = grass[j*N + i];
    if (ok && wet.some(([i, j]) => Math.max(x - i, i - x - SIDE + 1, y - j, j - y - SIDE + 1) <= SHORE)) free.push([x, y]); }
  const gap = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) - SIDE, order = free.sort((a, b) => rnd(...a) - rnd(...b));
  const sets = order.slice(0, TRIES).map(a => order.reduce((on, b) => (on.length < RINGS && gap(a, b) + SIDE <= SPREAD && on.every(o => gap(o, b) >= APART) ? [...on, b] : on), [a])).filter(o => o.length >= LEAST).sort((a, b) => b.length - a.length);
  for (const at of sets){
    const ring = new Set(at.flatMap(([x, y]) => Array.from({ length:SIDE*SIDE }, (_, k) => (y + ((k/SIDE) | 0))*N + x + k % SIDE))), gaps = at.map(([x, y], k) => (y + GAPS[k][1])*N + x + GAPS[k][0]);
    const lie = new Set(B.flatMap((b, c) => { const [x, y] = xy(c); return x > 0 && y > 0 && x < N - 1 && y < H - 1 && ground[c] && !ring.has(c) && ROUND.every(d => ground[c + d] || ring.has(c + d)) ? [c] : []; }));
    const shove = (c, d, goal, who) => { if (ring.has(c - d) || c - d === who) return c; let to = c; for (let n = 0; n < SHOVE && to !== goal && to + d !== who && (lie.has(to + d) || to + d === goal); n++) to += d; return to; };
    const left = new Map(B.map((b, c) => [c, ring.has(c) ? b | 1 << 10 : b])), after = reached([...left.values()], N, from); if (![...met].every(c => ring.has(c) || after.has(c))) continue;
    // how many shoves it is from every place to a gap, and whether a rock from there gets in whatever the player does; who: the tile somebody stands on
    const ways = (goal, who) => {
      const back = new Map(); for (const c of lie) for (const d of DIR){ const to = shove(c, d, goal, who); if (to !== c) (back.get(to) || back.set(to, []).get(to)).push(c); }
      const far = new Map([[goal, 0]]); for (const [c, n] of far) for (const o of back.get(c) || []) if (!far.has(o)) far.set(o, n + 1);
      return { far, sure:c => { const on = new Set([c]); for (const v of on){ if (!far.has(v)) return false; if (v !== goal) for (const d of DIR) on.add(shove(v, d, goal, who)); } return true; } };
    };
    const stones = []; for (const goal of gaps){
      const { far, sure } = ways(goal);
      const [i, j] = xy(goal), stone = [...far].filter(([c, n]) => { const [x, y] = xy(c); return n >= 2 && grass[c] && ROUND.every(d => !ring.has(c + d)) && x >= SEEN.x && y >= SEEN.y && x < N - SEEN.x && y < H - SEEN.y && Math.max(Math.abs(x - i), Math.abs(y - j)) <= NEAR && stones.every(o => Math.max(Math.abs(o % N - x), Math.abs(((o/N) | 0) - y)) > 2) && gaps.every(g => g === goal || Math.max(Math.abs(g % N - x), Math.abs(((g/N) | 0) - y)) > 2); })
        .sort((a, b) => Math.abs(a[1] - SHOVES) - Math.abs(b[1] - SHOVES) || rnd(a[0], goal) - rnd(b[0], goal)).map(v => v[0]).slice(0, 6).find(sure);
      if (stone === undefined) break; stones.push(stone);
    }
    if (stones.length < at.length) continue;
    const off = c => { const [x, y] = xy(c); return Math.min(...at.map(([i, j]) => Math.max(i - x, x - i - SIDE + 1, j - y, y - j - SIDE + 1)), ...stones.map(s => Math.max(Math.abs(s % N - x), Math.abs(((s/N) | 0) - y)) + 1)); };
    const near = B.flatMap((b, c) => { const [x, y] = xy(c); return x > 2 && y > 2 && x < N - 3 && y < H - 3 && grass[c] && id(b) !== 13 && off(c) >= 3 && off(c) <= 5 && ROUND.every(d => ground[c + d] && met.has(c + d)) ? [c] : []; }).sort((a, b) => off(a) - off(b) || rnd(a, 1) - rnd(b, 1));
    const asker = near.slice(0, 12).find(c => gaps.every((goal, k) => ways(goal, c).sure(stones[k])));      // in nobody's way
    if (asker !== undefined) return { rings:at.map((at, k) => ({ at, stone:xy(stones[k]) })), asker:xy(asker) };
  }
  return null;
}

const TAKEN = ['lot', 'logs', 'meadow', 'lake', 'reef', 'shore', 'river', 'net', 'deck', 'heath', 'marsh', 'flat', 'grove', 'rings', 'dens', 'tracks'];
function chooseRings(solved, portions){
  const squares = new Map(solved.squares.filter(q => !q.look).map(q => [`${q.x},${q.y}`, q])), without = [];
  for (const portion of portions){
    let done = false; const far = q => Math.hypot(q.x - portion.at.x, q.y - portion.at.y);
    for (const q of portion.squares.map(s => squares.get(`${s.x},${s.y}`)).filter(q => q && !TAKEN.some(k => q[k]) && !(q.buildings || []).length).sort((a, b) => far(a) - far(b))){
      const got = placeRings(q, hash32(q.x, q.y)); if (!got) continue; q.rings = got; done = true;
      for (const { at:[x, y] } of got.rings) for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++){ const inside = (POOL[j - 1] || [])[i - 1]; q.blocks[(y + j)*q.w + x + i] = 3 << 12 | (inside === undefined ? ROCK | 1 << 10 : inside); }
      break;
    }
    if (!done) without.push(portion.at);
  }
  return without;
}

module.exports = { chooseRings, placeRings, GRASS, ROCK, POOL, SIDE, RINGS, LEAST, SHOVE, GAPS };
