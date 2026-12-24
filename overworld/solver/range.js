// O8a: mountains that run on from square to square. Owner, 2026-12-23: "A mountainy town shouldn't have just the one mountain, it
// looks out of place. The whole area between the two entrances should seem mountainous, or rocky and terraced."
//
// Rocky squares (fromPlan.js) get terraces of Emerald's General cliff where they would have closed woods. The whole region's
// rock is one drawing, so a terrace goes on over a seam as if there were none. Nobody climbs it: it blocks like the trees it replaces.
//
//   ground   the tiles open.js closes, thin strips left out, and the mountain of a cave that goes up, whose doorway stays put
//   heights  a tile stands at level 0 (no rock) to TOP. Wanted: a step up every few rows from the south and every few columns
//            from the sides, more or less of it from place to place
//   tiles    each a face of the cliff at a level. Two may meet only where Emerald sets them side by side and their levels agree: the
//            same terrace, one step down, or the grass. A back edge has grass behind it (Emerald has no other). A search
//            picks them all, near the wanted heights
(function (root){
'use strict';

const SMALL = 40;                                                // tiles of rock a mountain has at the least
const TOP = 6, THIN = [4, 4], TRIES = 6, BACKTRACKS = 4000;      // highest level; least width and height of the rock; draws; steps back in a draw
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];                 // E S W N
// what lies to the E, S, W and N of each face: = its own terrace, - the one below, 0 no rock
const FACES = { NW:'==00', N:'===0', NE:'0==0', W:'==0=', E:'0===', SW:'=00=', S:'=0==', SE:'00==', upW:'==-=', upE:'-===', upSW:'=--=', upS:'=-==', upSE:'--==', inNW:'====', inNE:'====', inSW:'====', inSE:'====', top:'====' };
const LOWEST = ['W', 'E', 'SW', 'S', 'SE'];                      // faces down to the grass: one level
const NARROW = [[0, 'NW', 'NE'], [0, 'SW', 'SE'], [0, 'upSW', 'upSE'], [0, 'W', 'E'], [0, 'upW', 'upE'], [1, 'N', 'S'], [1, 'NW', 'SW'], [1, 'NE', 'SE'], [1, 'N', 'upS']];      // rock two tiles wide or tall
const WEIGHT = { top:8, N:2, S:3, W:3, E:3, upS:3, upW:3, upE:3 };

function rng(seed){ let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; }
function hash(...vals){ let h = 0x811c9dc5; for (const v of vals){ h = Math.imul(h ^ (v | 0), 0x01000193); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; } return h >>> 0; }
function noise(seed, x, y, grain){
  const X = Math.floor(x/grain), Y = Math.floor(y/grain), f = t => t*t*(3 - 2*t), u = f(x/grain - X), v = f(y/grain - Y), p = (i, j) => hash(seed, X + i, Y + j)/4294967296;
  return (p(0, 0)*(1 - u) + p(1, 0)*u)*(1 - v) + (p(0, 1)*(1 - u) + p(1, 1)*u)*v;
}

// The faces at every level, and which may stand side by side. T: rules.relief; legal(d, a, b): may b stand east (0) or south (1) of a; grass: the state round the rock.
function kit(T, legal, grass){
  const L = [{ name:'none', state:grass, h:0, rel:'0000' }], add = (name, state, h, rel, only) => L.push({ name, state, h, rel, only:!!only });
  for (let h = 1; h <= TOP; h++) for (const [k, rel] of Object.entries(FACES)) if (LOWEST.includes(k) ? h === 1 : /^up/.test(k) ? h > 1 : true) add(k, k === 'top' ? T.rock.top : T.cliff[k], h, rel);
  for (const [k, h, rel] of [['door', 1, FACES.S], ['foot', 1, FACES.S], ['lintel', 2, FACES.upS], ['wall', 2, FACES.upS]]) add(k, T.rock[k], h, rel, true);      // a doorway's, only where one is planted
  const n = L.length, words = Math.ceil(n/32), fit = [0, 1, 2, 3].map(() => new Uint32Array(n*words)), set = (d, a, b) => { fit[d][a*words + (b >>> 5)] |= 1 << (b & 31); };
  const agree = (a, b, d) => { const p = L[a].rel[d], q = L[b].rel[(d + 2) % 4]; if (!a || !b) return !a && !b ? true : (a ? p : q) === '0'; if (p === '0' || q === '0') return false;
    return p === '-' ? q === '=' && L[b].h === L[a].h - 1 : q === '-' ? L[a].h === L[b].h - 1 : L[a].h === L[b].h; };
  for (const d of [0, 1]) for (let a = 0; a < n; a++) for (let b = 0; b < n; b++)
    if (agree(a, b, d) && legal(d, L[a].state, L[b].state) && !NARROW.some(([e, p, q]) => e === d && L[a].name === p && L[b].name === q)){ set(d, a, b); set(d + 2, b, a); }
  return { L, n, words, fit, id:(name, h) => L.findIndex(l => l.name === name && (h === undefined || l.h === h)) };
}

// Tiles that belong to some block of w by h within the set
function stout(W, H, on, [w, h]){
  const out = new Uint8Array(W*H), full = (x, y) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (!on[(y + j)*W + x + i]) return false; return true; };
  for (let y = 0; y + h <= H; y++) for (let x = 0; x + w <= W; x++) if (full(x, y)) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) out[(y + j)*W + x + i] = 1;
  return out;
}
// The level wanted at every tile
function heights(W, H, on, seed){
  const t = new Float32Array(W*H), run = (x, y, dx, dy) => { let n = 0; while (x >= 0 && y >= 0 && x < W && y < H && on[y*W + x] && n < 40){ n++; x += dx; y += dy; } return n; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (on[y*W + x]){
    const deep = 3 + 1.5*noise(seed, x, y, 7), side = Math.min(run(x, y, -1, 0), run(x, y, 1, 0)), s = run(x, y, 0, 1) + 3*noise(seed ^ 0x51, x, y, 4) - 1.5;
    t[y*W + x] = Math.max(1, Math.min(TOP*(0.55 + 0.6*noise(seed ^ 0x77, x, y, 13)), 1 + (s - 1)/deep, 1 + (side - 1)/2)); }
  return t;
}
// One connected piece of rock. cells: its tiles; may: every tile rock may take; plant: Map tile → face. Returns a Map tile → face, or null.
function piece(K, W, cells, want, first, plant, bare, seed){
  const { L, n, words, fit } = K, at = new Map(cells.map((c, i) => [c, i])), m = cells.length, dom = new Uint32Array(m*words), near = cells.map(c => DIRS.map(([dx, dy]) => at.get(c + dy*W + dx) ?? -1)), rand = rng(seed);
  const count = i => { let k = 0; for (let w = 0; w < words; w++){ let v = dom[i*words + w]; while (v){ v &= v - 1; k++; } } return k; }, trail = [], put = (i, w, v) => { trail.push(i*words + w, dom[i*words + w]); dom[i*words + w] = v; };
  for (let i = 0; i < m; i++) for (let k = 0; k < n; k++){ const p = plant.get(cells[i]); if (p !== undefined ? p === k : !L[k].only && !(k && bare[cells[i]] && L[k].rel[1] === '0')) dom[i*words + (k >>> 5)] |= 1 << (k & 31); }
  const sum = new Uint32Array(words), spread = todo => {
    while (todo.length){ const i = todo.pop(); for (let d = 0; d < 4; d++){ const j = near[i][d]; if (j < 0) continue; sum.fill(0);
      for (let k = 0; k < n; k++) if (dom[i*words + (k >>> 5)] >>> (k & 31) & 1) for (let w = 0; w < words; w++) sum[w] |= fit[d][k*words + w];
      let less = false, any = 0; for (let w = 0; w < words; w++){ const v = (dom[j*words + w] & sum[w]) >>> 0; if (v !== dom[j*words + w]){ put(j, w, v); less = true; } any |= v; }
      if (!any) return false; if (less) todo.push(j); } }
    return true; };
  for (let i = 0; i < m; i++) for (let d = 0; d < 4; d++) if (near[i][d] < 0) for (let w = 0; w < words; w++) dom[i*words + w] &= fit[(d + 2) % 4][w];      // no rock past the ground
  if (!spread(cells.map((_, i) => i))) return null;
  const weigh = (i, k) => (WEIGHT[L[k].name] || 1)*Math.exp(-2.2*Math.abs(L[k].h - want[cells[i]])), order = cells.map((c, i) => [want[c] + 0.3*rand() + (first.has(c) ? TOP : 0), i]).sort((a, b) => b[0] - a[0]).map(o => o[1]);       // the highest ground first; the rest falls away from it
  const picks = []; let back = 0, next = 0;
  for (;;){
    while (next < m && count(order[next]) === 1) next++; if (next === m) break; const i = order[next];
    let total = 0; const all = []; for (let k = 0; k < n; k++) if (dom[i*words + (k >>> 5)] >>> (k & 31) & 1){ const v = weigh(i, k); all.push([k, v]); total += v; }
    let r = rand()*total, k = all[all.length - 1][0]; for (const [q, v] of all){ r -= v; if (r <= 0){ k = q; break; } }
    picks.push([trail.length, i, k]); for (let w = 0; w < words; w++) put(i, w, w === k >>> 5 ? (1 << (k & 31)) >>> 0 : 0);
    let ok = spread([i]);
    while (!ok){                                              // step back, and rule the last pick out
      if (!picks.length || ++back > BACKTRACKS) return null;
      const [mark, j, q] = picks.pop(); next = 0; while (trail.length > mark){ const v = trail.pop(); dom[trail.pop()] = v; }
      put(j, q >>> 5, (dom[j*words + (q >>> 5)] & ~(1 << (q & 31))) >>> 0); ok = count(j) > 0 && spread([j]);
    }
  }
  const out = new Map(); cells.forEach((c, i) => { for (let k = 0; k < n; k++) if (dom[i*words + (k >>> 5)] >>> (k & 31) & 1){ out.set(c, k); break; } });
  return out;
}
// The rock on a W by H field. ground: 1 where rock may stand; doors: [[x, y]] of doorways, in its lowest front;
// bare: 1 where no front may end, for the tile below it has to block and Emerald has no tree right under a front. Returns { faces:Map tile → { state, name, h }, lost:doors without rock }
function range(K, W, H, ground, doors, bare, seed){
  const on = stout(W, H, ground, THIN), plant = new Map(), faces = new Map(), lost = [], seen = new Uint8Array(W*H);
  for (const [x, y] of doors){ const f = [[-1, 0, 'foot', 1], [0, 0, 'door', 1], [1, 0, 'foot', 1], [2, 0, 'foot', 1], [-1, -1, 'upS', 2], [0, -1, 'lintel', 2], [1, -1, 'wall', 2], [2, -1, 'upS', 2]];
    if (f.every(([i, j]) => on[(y + j)*W + x + i])) for (const [i, j, k, h] of f) plant.set((y + j)*W + x + i, K.id(k, h)); else lost.push([x, y]); }
  const want = heights(W, H, on, hash(seed, 1)), first = new Set();
  for (const [x, y] of doors) for (let j = -10; j < 0; j++) for (let i = -6; i <= 6; i++){ const c = (y + j)*W + x + i, h = 1 - j/2 - 0.35*Math.abs(i); if (y + j >= 0 && x + i >= 0 && x + i < W && on[c] && h > 1){ want[c] = Math.min(TOP, h); first.add(c); } }      // the mountain over a doorway comes before the rest
  for (let c = 0; c < W*H; c++) if (on[c] && !seen[c]){
    const cells = [c]; seen[c] = 1; for (const a of cells) for (const [dx, dy] of DIRS){ const X = a % W + dx, Y = ((a/W) | 0) + dy, b = Y*W + X; if (X >= 0 && Y >= 0 && X < W && Y < H && on[b] && !seen[b]){ seen[b] = 1; cells.push(b); } }
    let got = null; for (let t = 0; t < TRIES && !got; t++) got = piece(K, W, cells, want, first, plant, bare, hash(seed, c, t));
    if (got) for (const [a, k] of got){ if (k) faces.set(a, K.L[k]); } else for (const d of doors) if (cells.includes(d[1]*W + d[0])) lost.push(d);
  }
  // knolls too small for a mountain go; nothing else leans on them
  const done = new Set(), plants = new Set(plant.keys());
  for (const c of [...faces.keys()]) if (!done.has(c)){ const part = [c]; done.add(c); for (const a of part) for (const b of [a % W < W - 1 ? a + 1 : -1, a % W ? a - 1 : -1, a + W, a - W]) if (faces.has(b) && !done.has(b)){ done.add(b); part.push(b); }
    if (part.length < SMALL && !part.some(a => plants.has(a))) for (const a of part) faces.delete(a); }
  return { faces, lost };
}

const api = { kit, range, stout, TOP };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldRange = api;
})(typeof self !== 'undefined' ? self : this);
