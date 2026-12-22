// O8a water: rivers, lakes and the bridges over them, as tiles, before the solver picks anything else.
//
// The plan gives water in coarse 4×4-tile cells (squares' `water`) and where a path crosses it (`crossings`, plan.js).
//   shape    a water tile's metatile follows from which neighbours are land, the way Emerald draws ponds (Petalburg City,
//            Routes 102, 104, 120): bank edges on the north, west and east belong to the water tile; the south bank belongs
//            to the land tile below it (rules.water.bank).
//   banks    a side of a cell may be widened by one tile, so banks don't run dead straight for a whole square. A
//            widening is kept only if every water tile around it still has legal neighbours; it never touches a path.
//   bridges  Route 104's wooden bridge, two tiles wide, bank to bank. North–south, or east–west with our own end tiles (engine/bridgeEnds).
// Everything is worked out on the region grid, so both sides of a seam agree by construction.
(function (root){
'use strict';

const WIDEN = 0.45;                             // chance a free side of a water cell is widened by one tile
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
  const tile = new Uint8Array(GW*GH);
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) tile[y*GW + x] = cell[((y/C) | 0)*CW + ((x/C) | 0)];
  const clamp = (v, hi) => v < 0 ? 0 : v >= hi ? hi - 1 : v;
  // is it water, seen from square (sx, sy)? Where the region has no square, that square's own edge carries on
  const real = new Uint8Array(W*H); for (const q of fx.squares) real[(q.y - y0)*W + q.x - x0] = 1;
  const wetFrom = (sx, sy) => (x, y) => {
    const X = Math.floor(x/N), Y = Math.floor(y/N);
    if (X >= 0 && Y >= 0 && X < W && Y < H && real[Y*W + X]) return tile[y*GW + x] === 1;
    return tile[Math.min(sy*N + N - 1, Math.max(sy*N, y))*GW + Math.min(sx*N + N - 1, Math.max(sx*N, x))] === 1;
  };
  const views = Array.from({ length:W*H }, (_, i) => wetFrom(i % W, (i/W) | 0));
  const wet = (x, y) => views[clamp((y/N) | 0, H)*W + clamp((x/N) | 0, W)](x, y);
  const has = (d, a, b) => (R.compat[d][a][b >>> 5] >>> (b & 31)) & 1;
  const stateAt = (x, y, seen = views[clamp((y/N) | 0, H)*W + clamp((x/N) | 0, W)]) => { const k = shapeAt(seen, x, y); return k === null ? -1 : R.water.shapes[k]; };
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
      for (const [x, y] of add) tile[y*GW + x] = 1;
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
  return { wet, wetFrom, bridges, any:true, x0, y0, stateAt, why:null };
}

// one square's view of the region's water, in the square's own tiles
function squareWater(L, fx, sq, R){
  const ox = (sq.x - L.x0)*fx.N, oy = (sq.y - L.y0)*fx.N;
  const seen = L.wetFrom ? L.wetFrom(sq.x - L.x0, sq.y - L.y0) : L.wet;
  const wet = (x, y) => seen(ox + x, oy + y), over = (x, y) => L.bridges.get(`${ox + x},${oy + y}`);
  const deck = (x, y) => { const s = over(x, y); return s !== undefined && R.states[s].walk; };
  const near = (x, y, d) => { for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) if (wet(x + i, y + j)) return true; return false; };
  return { any:L.any, wet, deck, span:(x, y) => over(x, y) !== undefined, near, dry:(x, y) => !wet(x, y) || deck(x, y),
    state:(x, y) => { const s = over(x, y); return s !== undefined ? s : L.stateAt(ox + x, oy + y, seen); } };
}

const api = { layWater, squareWater, shapeAt };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldWater = api;
})(typeof self !== 'undefined' ? self : this);
