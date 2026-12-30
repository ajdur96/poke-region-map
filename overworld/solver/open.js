// Open ground: which tiles of a square the player can walk on, decided before the solver picks any tile (owner,
// 2026-12-22: a share of every square must be navigable, and grass should be reachable).
//
//   open     clearings grown out from the square's corridors, two tiles wide at the least, until the square reaches its
//            share. They only ever grow over side-by-side land, so all of it is joined to the path.
//   far bank land over the water from there opens up as well, from its shore, for the player who surfs across (owner, 2026-12-24:
//            "Let them walk on the other side until they reach or almost reach the end of the map")
//   closed   every other tile that doesn't touch open ground must block. A tile beside open ground may be either: if it
//            can be walked on, it is reached from there. So no closed-off pocket can form, by construction.
//   apart    tiles along water, and closed tiles where no tree fits (a crook between two clumps; solver.js loosen() finds
//            them before any tile is chosen): these may go either way, but never tall grass.
//   off      where the player would meet an invisible wall (owner, 2026-12-24: "I want nowhere for the player to be able to run into
//            an invisible wall"): land beside water nobody may surf on, and edge tiles that may stay walkable. Trees close off the
//            tiles next to it, so nobody gets there; right under a bank they stand on it themselves (off.under).
//
// Shares (Claude's starting values) from Emerald: on foot the player reaches 32 to 64% of the land on its grassland and
// forest routes, 36% in Petalburg Woods, and every tile of tall grass on all of them.
(function (root){
'use strict';

const SHARE = { forest:0.42, meadow:0.6, city:0.56 };      // of a square's land, by the plan's mass; mixed squares fall between
const GRAIN = 6;                                // tiles between the noise's lattice points: the size of a clearing
const CLUMP = 70;                               // tiles of land per clump of trees kept standing in the open
const NEAR = 0.12;                              // what each tile from a path costs open ground in a rocky square
const FAR = 24;                                 // tiles of land a bank over the water needs to be opened up
const EDGE = 2;                                 // tiles kept along a square's edge, for the trees that close it
const FREE = 0, OPEN = 1, CLOSED = 2, APART = 3;

function hash(...vals){
  let h = 0x811c9dc5;
  for (const v of vals){ h = Math.imul(h ^ (v | 0), 0x01000193); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; }
  return h >>> 0;
}
// smooth noise in 0..1
function noiseAt(seed, x, y){
  const X = Math.floor(x/GRAIN), Y = Math.floor(y/GRAIN), f = t => t*t*(3 - 2*t), u = f(x/GRAIN - X), v = f(y/GRAIN - Y);
  const p = (i, j) => hash(seed, X + i, Y + j)/4294967296;
  return (p(0, 0)*(1 - u) + p(1, 0)*u)*(1 - v) + (p(0, 1)*(1 - u) + p(1, 1)*u)*v;
}

// reserved: the corridors (chisel); openings: their cells on the edges; shut(c): cells the scenery holds; water: squareWater;
// off: the cells the player must be kept from.
// Returns a Uint8Array of FREE / OPEN / CLOSED / APART per tile.
function openGround(sq, fx, topo, shut, water, seed, off = new Set()){
  const N = fx.N, hedge = new Set(), out = new Uint8Array(N*N), wet = (x, y) => !!(water && water.any && water.wet(x, y));
  const massAt = c => +sq.mass[(((c/N) | 0)/fx.cell | 0)*fx.per + ((c % N)/fx.cell | 0)];
  const inner = (x, y) => x >= EDGE && y >= EDGE && x < N - EDGE && y < N - EDGE;
  const dry = c => !wet(c % N, (c/N) | 0), clump = new Uint8Array(N*N);
  for (const c of off) for (const d of [c % N ? c - 1 : -1, c % N < N - 1 ? c + 1 : -1, c - N, c + N]) if (d >= 0 && d < N*N && !off.has(d) && dry(d)) hedge.add(d);
  for (const c of off.under || []) hedge.add(c);
  const may = c => inner(c % N, (c/N) | 0) && dry(c) && !shut(c) && !clump[c] && !off.has(c) && !hedge.has(c);
  let land = 0, forest = 0;
  for (let c = 0; c < N*N; c++) if (dry(c)){ land++; if (massAt(c) === 1) forest++; }
  // a city's own ground is laid out already; round its core a square gets clearings, a little over a forest's share
  const target = land*(topo.open ? SHARE.city : sq.rocky ? SHARE.forest : SHARE.meadow + (SHARE.forest - SHARE.meadow)*forest/Math.max(1, land));
  // in a rocky square the open ground keeps to the paths, so the rock beyond them is broad and runs on into the next square
  const far = new Int32Array(sq.rocky ? N*N : 0).fill(-1), walk = [];
  if (sq.rocky){ for (let c = 0; c < N*N; c++) if (topo.reserved[c]){ far[c] = 0; walk.push(c); }
    for (const c of walk) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const x = c % N + i, y = ((c/N) | 0) + j, d = y*N + x; if (x >= 0 && y >= 0 && x < N && y < N && far[d] < 0){ far[d] = far[c] + 1; walk.push(d); } } }
  const cost = c => noiseAt(seed, c % N, (c/N) | 0) + (sq.rocky ? NEAR*far[c] : massAt(c) === 1 ? 0.3 : 0);
  // clumps: 2 or 4 wide, 2 to 4 tall, clear of the corridors by two tiles
  const nearPath = (x, y) => { for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++){ const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < N && Y < N && topo.reserved[Y*N + X]) return true; } return false; };
  for (let k = 0; k < (sq.rocky ? 0 : Math.round(land/CLUMP)); k++){
    const w = 2 + 2*(hash(seed, k, 1) % 2), h = 2 + hash(seed, k, 2) % 3, x0 = 3 + hash(seed, k, 3) % (N - 6 - w), y0 = 3 + hash(seed, k, 4) % (N - 6 - h), cells = [];
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) cells.push([x, y]);
    if (cells.every(([x, y]) => may(y*N + x) && !nearPath(x, y) && !(water && water.any && water.near(x, y, 2)))) for (const [x, y] of cells) clump[y*N + x] = 1;
  }
  // grow by 2×2 blocks, cheapest first
  let n = 0; const heap = [], queued = new Uint8Array(N*N);
  const block = (x, y) => [y*N + x, y*N + x + 1, (y + 1)*N + x, (y + 1)*N + x + 1];
  const push = (x, y) => { const k = y*N + x; if (x < 1 || y < 1 || x + 1 > N - 2 || y + 1 > N - 2 || queued[k]) return;
    const b = block(x, y); if (!b.every(may)) return; queued[k] = 1; heap.push([b.reduce((a, c) => a + cost(c), 0)/4, x, y]); };
  const add = c => { if (out[c] === OPEN) return; out[c] = OPEN; if (dry(c)) n++;
    const x = c % N, y = (c/N) | 0;
    for (const [i, j] of [[-1, 0], [-1, -1], [0, 0], [0, -1]]) push(x + i, y + j); };     // blocks that share this tile
  for (let c = 0; c < N*N; c++) if (topo.reserved[c] || (topo.open && topo.open[c] && dry(c) && !shut(c) && !off.has(c) && !hedge.has(c))) add(c);      // topo.open: a city's own ground (cityLay.js)
  // from every opening straight in past the edge trees, so a square a route only touches still opens up
  for (const [side, cells] of Object.entries(topo.openings)) if (!(topo.shared && topo.shared.includes(side))) for (const c of cells) for (let k = 0; k < EDGE + 2; k++){
    const d = c + k*({ E:-1, W:1, S:-N, N })[side]; if (dry(d) && (k === 0 || !shut(d))) add(d); }
  const grow = most => { while (n < most && heap.length){
    let bi = 0; for (let i = 1; i < heap.length; i++) if (heap[i][0] < heap[bi][0]) bi = i;
    const [, x, y] = heap[bi]; heap[bi] = heap[heap.length - 1]; heap.pop();
    for (const c of block(x, y)) add(c);
  } };
  grow(target);
  if (water && water.any){
    const swum = c => water.wet(c % N, (c/N) | 0) && !water.shut(c % N, (c/N) | 0) && !water.rock(c % N, (c/N) | 0) && water.dry(c % N, (c/N) | 0) === false;
    const reached = new Set(), todo = [], near = c => [c % N ? c - 1 : -1, c % N < N - 1 ? c + 1 : -1, c - N, c + N].filter(d => d >= 0 && d < N*N);
    const from = c => { for (const d of near(c)) if (swum(d) && !reached.has(d)){ reached.add(d); todo.push(d); } };
    for (let c = 0; c < N*N; c++) if (out[c] === OPEN && dry(c)) from(c);
    for (const c of todo) from(c);
    const met = new Uint8Array(N*N);
    for (let c0 = 0; c0 < N*N; c0++) if (dry(c0) && !met[c0]){
      const bank = [c0]; met[c0] = 1; for (const c of bank) for (const d of near(c)) if (dry(d) && !met[d]){ met[d] = 1; bank.push(d); }
      if (bank.length < FAR || bank.some(c => out[c] === OPEN)) continue;
      const spots = bank.map(c => [c % N, (c/N) | 0]).filter(([x, y]) => x < N - 1 && y < N - 1 && block(x, y).every(may) && block(x, y).some(c => near(c).some(d => reached.has(d)))).sort((a, b) => cost(block(...a)[0]) - cost(block(...b)[0]) || a[1] - b[1] || a[0] - b[0]);
      if (!spots.length) continue;
      heap.length = 0; const had = n; for (const c of block(...spots[0])) add(c);
      grow(had + bank.length*target/Math.max(1, land));
    }
  }
  // everything else closes, land no path comes to included; solver.js loosen() sets free the few tiles where no tree fits
  for (let c = 0; c < N*N; c++) if (out[c] !== OPEN && dry(c) && (off.has(c) || hedge.has(c) || !beside(out, N, c))) out[c] = off.has(c) ? APART : hedge.has(c) ? CLOSED : water && water.any && water.near(c % N, (c/N) | 0, 1) ? APART : CLOSED;
  return out;
}
function beside(open, N, c){
  const x = c % N, y = (c/N) | 0;
  return (x > 0 && open[c - 1] === OPEN) || (x < N - 1 && open[c + 1] === OPEN) || (y > 0 && open[c - N] === OPEN) || (y < N - 1 && open[c + N] === OPEN);
}
// Can these tiles be blocked (a stamp's trees, rocks, signs) with every other open tile, and every tile beside one, still reached?
function staysJoined(open, N, blocked){
  const on = c => open[c] === OPEN && !blocked.has(c);
  // the parts of what is open: one, and one more for each bank over the water
  const parts = is => { const of = new Int32Array(N*N).fill(-1); let k = 0;
    for (let c0 = 0; c0 < N*N; c0++) if (is(c0) && of[c0] < 0){ const todo = [c0]; of[c0] = k;
      while (todo.length){ const c = todo.pop(), x = c % N; for (const d of [x > 0 ? c - 1 : -1, x < N - 1 ? c + 1 : -1, c - N, c + N]) if (d >= 0 && d < N*N && of[d] < 0 && is(d)){ of[d] = k; todo.push(d); } } k++; }
    return of; };
  const was = parts(c => open[c] === OPEN), now = parts(on), kept = new Map();
  for (let c = 0; c < N*N; c++) if (now[c] >= 0){ if (!kept.has(was[c])) kept.set(was[c], now[c]); else if (kept.get(was[c]) !== now[c]) return false; }
  for (const b of blocked){ const x = b % N;
    for (const k of [x > 0 ? b - 1 : -1, x < N - 1 ? b + 1 : -1, b - N, b + N]) if (k >= 0 && k < N*N && open[k] === FREE && !blocked.has(k)){
      const X = k % N; if (![X > 0 ? k - 1 : -1, X < N - 1 ? k + 1 : -1, k - N, k + N].some(j => j >= 0 && j < N*N && on(j))) return false; } }
  return true;
}

const api = { openGround, staysJoined, SHARE, EDGE, FREE, OPEN, CLOSED, APART };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldOpen = api;
})(typeof self !== 'undefined' ? self : this);
