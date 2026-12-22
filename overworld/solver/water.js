// O8a water: rivers, lakes and the bridges over them, as tiles, before the solver picks anything else.
//
// The plan gives water in coarse 4×4-tile cells (squares' `water`) and where a path crosses it (`crossings`, plan.js).
//   shape    a water tile's metatile follows from which neighbours are land, the way Emerald draws ponds (Petalburg City,
//            Routes 102, 104, 120): bank edges on the north, west and east belong to the water tile; the south bank belongs
//            to the land tile below it (rules.water.bank).
//            Sea water (a square's `ocean` cells) uses General's ocean set the same way, with the same tiles for the south bank.
//            One body of water is all pond or all sea: Emerald has no tile between the two.
//   banks    a side of a cell may be widened by one tile, so banks don't run dead straight for a whole square. A
//            widening is kept only if every water tile around it still has legal neighbours; it never touches a path.
//   rocks    where the region ends on water, a staggered line of Emerald's sea rocks a few tiles before the edge, as on Routes 105,
//            108 and 134 (owner, 2026-12-22: the player must not surf off the map, and must see why). Water from the line
//            outwards is shut (blocked), so a gap of a tile at a bank doesn't let anyone past either.
//   bridges  Route 104's wooden bridge, two tiles wide, bank to bank. North–south, or east–west with our own end tiles (engine/bridgeEnds).
// Everything is worked out on the region grid, so both sides of a seam agree by construction.
(function (root){
'use strict';

const WIDEN = 0.45;                             // chance a free side of a water cell is widened by one tile
const ROCK_DEPTH = [1, 5];                      // tiles from the edge a rock's outer side may lie; the line wanders in between
const SIDES = { N:[0, -1], S:[0, 1], W:[-1, 0], E:[1, 0] };

function hash(...vals){
  let h = 0x811c9dc5;
  for (const v of vals){ h = Math.imul(h ^ (v | 0), 0x01000193); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; }
  return h >>> 0;
}

// which water tile fits here, or null when Emerald has none for this shape. wet(x, y) on any grid.
function shapeAt(wet, x, y){
  const n = !wet(x, y - 1), w = !wet(x - 1, y), e = !wet(x + 1, y), nw = !wet(x - 1, y - 1), ne = !wet(x + 1, y - 1);
  if (w && e) return null;
  if (n) return w ? 'nw' : e ? 'ne' : 'n';
  if (w) return ne ? null : nw ? 'w' : 'wBelow';
  if (e) return nw ? null : ne ? 'e' : 'eBelow';
  if (nw && ne) return null;
  return nw ? 'cnw' : ne ? 'cne' : 'fill';
}

// Region water. Returns { wet(gx, gy), bridges:Map 'gx,gy' → state, why } in region tiles (0,0 = the first square's corner).
function layWater(R, fx){
  const N = fx.N, C = fx.cell, per = fx.per;
  const xs = fx.squares.map(q => q.x), ys = fx.squares.map(q => q.y), x0 = Math.min(...xs), y0 = Math.min(...ys);
  const W = Math.max(...xs) - x0 + 1, H = Math.max(...ys) - y0 + 1, GW = W*N, GH = H*N, CW = W*per, CH = H*per;
  const cell = new Uint8Array(CW*CH), kept = new Uint8Array(CW*CH);        // kept: cells no bank may move into or out of
  const none = { wet:() => false, bridges:new Map(), any:false, x0, y0, why:null };
  if (!fx.squares.some(q => q.water && q.water.includes('1'))) return none;
  if (!R.water) return { ...none, why:`the ${R.json.secondary} rule set has no water` };
  for (const q of fx.squares){
    const at = c => ((q.y - y0)*per + ((c/per) | 0))*CW + (q.x - x0)*per + c % per;
    for (let c = 0; c < per*per; c++) if (q.water && q.water[c] === '1') cell[at(c)] = 1;
    for (let c = 0; c < per*per; c++) if (c % per === 0 || c % per === per - 1 || c < per || c >= per*(per - 1)) kept[at(c)] = 1;   // no steps on a seam
    for (const c of [...q.path, ...q.trail]) kept[at(c)] = 1;
    for (const x of q.crossings || []) for (const c of x.cells) for (const d of [-per - 1, -per, -per + 1, -1, 0, 1, per - 1, per, per + 1])
      if (c % per + ((d + per + 1) % per) - 1 >= 0 && c % per + ((d + per + 1) % per) - 1 < per && c + d >= 0 && c + d < per*per) kept[at(c + d)] = 1;
  }
  const salt = new Uint8Array(CW*CH);                                      // cells of the sea; tile: 0 land, 1 pond, 2 sea
  for (const q of fx.squares) if (q.ocean) for (let c = 0; c < per*per; c++) if (q.ocean[c] === '1') salt[((q.y - y0)*per + ((c/per) | 0))*CW + (q.x - x0)*per + c % per] = 1;
  if (salt.some(v => v) && !R.water.ocean) return { ...none, why:`the ${R.json.secondary} rule set has no sea` };
  if (fx.squares.some(q => q.ocean && (q.crossings || []).some(x => x.cells.some(c => q.ocean[c] === '1')))) return { ...none, why:'a bridge over the sea, which Emerald has no tiles for' };
  const tile = new Uint8Array(GW*GH);
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { const c = ((y/C) | 0)*CW + ((x/C) | 0); tile[y*GW + x] = cell[c] + (cell[c] && salt[c]); }
  const clamp = (v, hi) => v < 0 ? 0 : v >= hi ? hi - 1 : v;
  // is it water, seen from square (sx, sy)? Where the region has no square, that square's own edge carries on
  const real = new Uint8Array(W*H); for (const q of fx.squares) real[(q.y - y0)*W + q.x - x0] = 1;
  const kindFrom = (sx, sy) => (x, y) => {
    const X = Math.floor(x/N), Y = Math.floor(y/N);
    if (X >= 0 && Y >= 0 && X < W && Y < H && real[Y*W + X]) return tile[y*GW + x];
    return tile[Math.min(sy*N + N - 1, Math.max(sy*N, y))*GW + Math.min(sx*N + N - 1, Math.max(sx*N, x))];
  };
  const wetFrom = (sx, sy) => { const kind = kindFrom(sx, sy), seen = (x, y) => kind(x, y) > 0; seen.kind = kind; return seen; };
  const views = Array.from({ length:W*H }, (_, i) => wetFrom(i % W, (i/W) | 0));
  const wet = (x, y) => views[clamp((y/N) | 0, H)*W + clamp((x/N) | 0, W)](x, y);
  const has = (d, a, b) => (R.compat[d][a][b >>> 5] >>> (b & 31)) & 1;
  const stateAt = (x, y, seen = views[clamp((y/N) | 0, H)*W + clamp((x/N) | 0, W)]) => { const k = shapeAt(seen, x, y); return k === null ? -1 : (seen.kind(x, y) === 2 ? R.water.ocean : R.water.shapes)[k]; };
  const landOk = (x, y) => {                                                // some land tile fits between its water neighbours
    const around = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([dx, dy], d) => [d, x + dx, y + dy]).filter(([, X, Y]) => wet(X, Y)).map(([d, X, Y]) => [d, stateAt(X, Y)]);
    if (!around.length) return true;
    if (around.some(([, s]) => s < 0)) return false;
    const base = wet(x, y - 1) ? R.landBelow : R.free;
    for (let s = 0; s < R.nS; s++) if ((base[s >>> 5] >>> (s & 31)) & 1 && around.every(([d, t]) => has(d, s, t))) return true;
    return false;
  };
  const okAt = (x, y) => {
    if (!wet(x, y)) return landOk(x, y);
    const s = stateAt(x, y); if (s < 0) return false;
    for (const [d, dx, dy] of [[0, 1, 0], [1, 0, 1]]) if (wet(x + dx, y + dy)){ const t = stateAt(x + dx, y + dy); if (t < 0 || !has(d, s, t)) return false; }
    return true;
  };
  const isReal = (x, y) => x >= 0 && y >= 0 && x < GW && y < GH && real[((y/N) | 0)*W + ((x/N) | 0)];
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if (isReal(x, y) && !okAt(x, y)) return { ...none, why:`the plan's water has a shape Emerald never draws at tile (${x}, ${y})` };
  for (let cy = 0; cy < CH; cy++) for (let cx = 0; cx < CW; cx++){
    if (!cell[cy*CW + cx] || kept[cy*CW + cx]) continue;
    for (const [side, [dx, dy]] of Object.entries(SIDES)){
      const lx = cx + dx, ly = cy + dy; if (lx < 0 || ly < 0 || lx >= CW || ly >= CH || cell[ly*CW + lx] || kept[ly*CW + lx]) continue;
      if (hash(fx.seed, cx, cy, side.charCodeAt(0), 0x3A7) % 1000 >= WIDEN*1000) continue;
      const strip = [];
      for (let k = 0; k < C; k++) strip.push(dx ? [dx > 0 ? lx*C : lx*C + C - 1, cy*C + k] : [cx*C + k, dy > 0 ? ly*C : ly*C + C - 1]);
      const add = strip.filter(([x, y]) => !tile[y*GW + x]);
      for (const [x, y] of add) tile[y*GW + x] = 1 + salt[cy*CW + cx];
      let ok = true;
      for (const [x, y] of strip) for (let j = -2; j <= 2 && ok; j++) for (let i = -2; i <= 2 && ok; i++) if (isReal(x + i, y + j) && !okAt(x + i, y + j)) ok = false;
      if (!ok) for (const [x, y] of add) tile[y*GW + x] = 0;
    }
  }
  // bridges: from the crossing's first river cell, out to both banks
  const bridges = new Map(), B = R.bridge;
  for (const q of fx.squares) for (const c of q.crossings || []){
    const mid = c.cells[c.cells.length >> 1], ox = (q.x - x0)*N, oy = (q.y - y0)*N, cx = mid % per, cy = (mid/per) | 0;
    const lane = v => Math.min(N - 2 - fx.pathWidth, Math.max(2, v*C));     // the road's own lane (solver.js chisel)
    const put = (x, y, s) => bridges.set(`${x},${y}`, s);
    const run = (x, y, dx, dy) => { let a = 0, b = 0; while (wet(x - dx*(a + 1), y - dy*(a + 1)) && a < N) a++; while (wet(x + dx*(b + 1), y + dy*(b + 1)) && b < N) b++; return [a, b]; };
    if (c.dir === 'NS'){
      const x = ox + lane(cx), y = oy + cy*C, r0 = run(x, y, 0, 1), r1 = run(x + 1, y, 0, 1);
      if (!wet(x, y) || r0.join() !== r1.join()) return { ...none, why:`square (${q.x}, ${q.y}): the banks under the bridge at cell ${mid} don't line up` };
      for (let k = -r0[0]; k <= r0[1]; k++) for (let i = 0; i < 2; i++) put(x + i, y + k, k === -r0[0] ? B.nsTop[i] : B.ns[i]);
    } else {
      const y = oy + lane(cy), x = ox + cx*C, r0 = run(x, y, 1, 0);
      if ([-1, 1, 2, 3].some(k => run(x, y + k, 1, 0).join() !== r0.join())) return { ...none, why:`square (${q.x}, ${q.y}): the banks under the bridge at cell ${mid} don't line up` };
      for (let k = -r0[0]; k <= r0[1]; k++){ const e = k === -r0[0] ? 1 : k === r0[1] ? 2 : 0;     // middle, west end, east end
        put(x + k, y, B.ewTop[e]); put(x + k, y + 1, B.ewBottom[e]); put(x + k, y + 2, B.ewShadow[e]); }
    }
  }
  const L = { wet, wetFrom, bridges, any:true, x0, y0, stateAt, rocks:new Map(), shut:new Set(), why:null };
  for (const q of fx.squares) if (!q.look) for (const side of 'NSWE'){
    const [dx, dy] = SIDES[side], o = fx.squares.find(p => p.x === q.x + dx && p.y === q.y + dy);
    if (!o || o.look) rockLine(R, fx, L, q, side, has);
  }
  return L;
}

// One square's side the region ends on. A rock is two tiles square; a tile along the edge is k, a tile's distance from the edge is d.
// The line takes the cheapest way (dynamic programming over k): rocks end to end, each up to one tile nearer or farther than
// the last, next to nothing but tiles Emerald pairs them with. It meets a neighbouring square's line at depth 2, where that
// square ends on the same side.
function rockLine(R, fx, L, q, side, has){
  const N = fx.N, ox = (q.x - L.x0)*N, oy = (q.y - L.y0)*N, seen = L.wetFrom(q.x - L.x0, q.y - L.y0);
  const at = (k, d) => side === 'N' ? [ox + k, oy + d] : side === 'S' ? [ox + k, oy + N - 1 - d] : side === 'W' ? [ox + d, oy + k] : [ox + N - 1 - d, oy + k];
  const wet = (k, d) => { const [x, y] = at(k, d); return seen(x, y); };
  const state = (x, y) => { const c = `${x},${y}`; return L.rocks.has(c) ? L.rocks.get(c) : L.bridges.has(c) ? L.bridges.get(c) : seen(x, y) ? L.stateAt(x, y, seen) : -1; };
  if (!Array.from({ length:N }, (_, k) => wet(k, 0)).some(v => v)) return;
  const salt = (k, d) => { const [x, y] = at(k, d); return seen.kind(x, y) === 2; };
  const sets = { true:R.water.rocks.sea, false:R.water.rocks.pond }, [lo, hi] = ROCK_DEPTH;
  // the four tiles of rock t at (k, d..d+1), and whether it stands on open water with legal neighbours
  const tiles = (k, d, t) => { const a = at(k, d), b = at(k + 1, d + 1), x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]); return sets[salt(k, d)][t].map((s, i) => [x + i % 2, y + (i >> 1), s]); };
  const fits = (k, d, t) => {
    const cells = tiles(k, d, t), own = new Map(cells.map(([x, y, s]) => [`${x},${y}`, s])), plain = (salt(k, d) ? R.water.ocean : R.water.shapes).fill;
    return cells.every(([x, y, s]) => state(x, y) === plain && [[1, 0], [0, 1], [-1, 0], [0, -1]].every(([dx, dy], i) => {
      const c = `${x + dx},${y + dy}`, n = own.has(c) ? own.get(c) : state(x + dx, y + dy); return n >= 0 && has(i, s, n); }));
  };
  const meets = (k, d, t, k0, d0, t0) => { const A = new Map(tiles(k0, d0, t0).map(([x, y, s]) => [`${x},${y}`, s]));
    return tiles(k, d, t).every(([x, y, s]) => [[1, 0], [0, 1], [-1, 0], [0, -1]].every(([dx, dy], i) => { const n = A.get(`${x + dx},${y + dy}`); return n === undefined || has(i, s, n); })); };
  const pick = (...v) => hash(fx.seed, ox, oy, side.charCodeAt(0), ...v) % 1000/1000;
  // best[k]: the lines that have dealt with every tile before k, by where their last rock stands
  const best = Array.from({ length:N + 1 }, () => new Map()), put = (k, e) => { const key = `${e.d},${e.t},${e.end === k}`, o = best[k].get(key); if (!o || e.cost < o.cost) best[k].set(key, e); };
  put(0, { cost:0, d:2, t:-1, end:-9, prev:null });
  for (let k = 0; k < N; k++) for (const e of best[k].values()){
    put(k + 1, { ...e, cost:e.cost + (wet(k, e.d) ? 12 : 0) });
    if (k + 1 >= N) continue;
    for (let d = Math.max(lo, e.d - (e.end === k ? 1 : 9)); d <= Math.min(hi, e.d + (e.end === k ? 1 : 9)); d++){
      if ((k === 0 || k + 2 === N) && d !== 2) continue;
      if (!wet(k, d)) continue;
      for (let t = 0; t < sets[salt(k, d)].length; t++){
        if (!fits(k, d, t) || (e.end === k && !meets(k, d, t, k - 2, e.d, e.t))) continue;
        put(k + 2, { cost:e.cost + 2*pick(k, d, t) + (e.end === k && d === e.d ? 1 : 0) + (e.t === t ? 0.5 : 0), d, t, k, end:k + 2, prev:e });
      }
    }
  }
  let e = [...best[N].values()].reduce((a, b) => b.cost < a.cost ? b : a); const depth = new Array(N).fill(-1);
  for (; e; e = e.prev) if (e.k !== undefined && depth[e.k] < 0){ depth[e.k] = depth[e.k + 1] = e.d + 1; for (const [x, y, s] of tiles(e.k, e.d, e.t)) L.rocks.set(`${x},${y}`, s); }
  // shut the water from the line outwards; beside a gap, as deep as the nearest rock
  for (let k = 0; k < N; k++){
    let g = 0; while (g < N && !((depth[k - g] ?? -1) >= 0 || (depth[k + g] ?? -1) >= 0)) g++;
    const D = g === N ? 0 : Math.max(depth[k - g] ?? -1, depth[k + g] ?? -1);
    for (let d = 0; d <= D; d++) if (wet(k, d)){ const [x, y] = at(k, d); if (!L.bridges.has(`${x},${y}`)) L.shut.add(`${x},${y}`); }
  }
}

// one square's view of the region's water, in the square's own tiles
function squareWater(L, fx, sq, R){
  const ox = (sq.x - L.x0)*fx.N, oy = (sq.y - L.y0)*fx.N;
  const seen = L.wetFrom ? L.wetFrom(sq.x - L.x0, sq.y - L.y0) : L.wet;
  const wet = (x, y) => seen(ox + x, oy + y), over = (x, y) => L.bridges.get(`${ox + x},${oy + y}`);
  const deck = (x, y) => { const s = over(x, y); return s !== undefined && R.states[s].walk; };
  const near = (x, y, d) => { for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) if (wet(x + i, y + j)) return true; return false; };
  const rock = (x, y) => L.rocks && L.rocks.get(`${ox + x},${oy + y}`), shut = (x, y) => !!L.shut && L.shut.has(`${ox + x},${oy + y}`);
  return { any:L.any, wet, deck, shut, span:(x, y) => over(x, y) !== undefined, near, dry:(x, y) => !wet(x, y) || deck(x, y),
    state:(x, y) => { const s = over(x, y); return s !== undefined ? s : rock(x, y) ?? L.stateAt(ox + x, oy + y, seen); } };
}

const api = { layWater, squareWater, shapeAt };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldWater = api;
})(typeof self !== 'undefined' ? self : this);
