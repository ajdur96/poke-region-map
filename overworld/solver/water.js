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
//            outwards is shut (blocked). At a bank the line ends in a boulder, and a river gets stones from bank to bank.
//   bridges  Route 104's wooden bridge, two tiles wide, bank to bank. North–south, or east–west with our own end tiles (engine/bridgeEnds).
// Everything is worked out on the region grid, so both sides of a seam agree by construction.
(function (root){
'use strict';

const WIDEN = 0.45;                             // chance a free side of a water cell is widened by one tile
const ROCK_DEPTH = [1, 5];                      // tiles from the edge a rock's outer side may lie; the line wanders in between
const NEAR_BANK = 2;                            // how far in the line may stand at a bank, where the land beside it closes too; a tile more for each tile off it
const STONES = 8;                               // the widest river closed with boulders alone
const STEPS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const SIDES = { N:[0, -1], S:[0, 1], W:[-1, 0], E:[1, 0] };

function hash(...vals){
  let h = 0x811c9dc5;
  for (const v of vals){ h = Math.imul(h ^ (v | 0), 0x01000193); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; }
  return h >>> 0;
}

// which water tile fits here, or null when Emerald has none for this shape. wet(x, y) on any grid.
// cliff(x, y): a sheer cliff in the water, which has no bank; land beside this tile has its bank right up to one
function shapeAt(open, x, y, cliff = null){
  const wet = cliff ? (a, b) => open(a, b) || (cliff(a, b) && (a === x || open(a, y) || cliff(a, y))) : open;
  const n = !wet(x, y - 1), w = !wet(x - 1, y), e = !wet(x + 1, y), nw = !wet(x - 1, y - 1), ne = !wet(x + 1, y - 1);
  if (w && e) return null;
  if (n) return w ? 'nw' : e ? 'ne' : 'n';
  if (w) return ne ? null : nw ? 'w' : 'wBelow';
  if (e) return nw ? null : ne ? 'e' : 'eBelow';
  if (nw && ne) return null;
  return nw ? 'cnw' : ne ? 'cne' : 'fill';
}

// does the region end on this side of a square the player can be in?
function endsAt(fx, q, dx, dy){ const o = fx.squares.find(p => p.x === q.x + dx && p.y === q.y + dy); return !q.look && (!o || !!o.look); }

// Region water. Returns { wet(gx, gy), bridges:Map 'gx,gy' → state, why } in region tiles (0,0 = the first square's corner).
// cliffs: per square the tiles a sheer cliff stands on (sheer.js); the water at its walls has no bank
function layWater(R, fx, cliffs = new Map()){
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
    for (const [dx, dy] of Object.values(SIDES)) if (endsAt(fx, q, dx, dy)) for (let c = 0; c < per*per; c++)      // straight banks for the rocks to meet
      if ((dx ? dx < 0 ? c % per : per - 1 - c % per : dy < 0 ? (c/per) | 0 : per - 1 - ((c/per) | 0)) < 3) kept[at(c)] = 1;
    for (const c of [...q.path, ...q.trail]) kept[at(c)] = 1;
    if (q.deck) for (let c = 0; c < per*per; c++) kept[at(c)] = 1;            // and straight under the Cycling Road, whose tiles know no other (deck.js)
    for (const x of q.crossings || []) for (const c of x.cells) for (const d of [-per - 1, -per, -per + 1, -1, 0, 1, per - 1, per, per + 1])
      if (c % per + ((d + per + 1) % per) - 1 >= 0 && c % per + ((d + per + 1) % per) - 1 < per && c + d >= 0 && c + d < per*per) kept[at(c + d)] = 1;
  }
  const salt = new Uint8Array(CW*CH);                                      // cells of the sea; tile: 0 land, 1 pond, 2 sea
  for (const q of fx.squares) if (q.ocean) for (let c = 0; c < per*per; c++) if (q.ocean[c] === '1') salt[((q.y - y0)*per + ((c/per) | 0))*CW + (q.x - x0)*per + c % per] = 1;
  if (salt.some(v => v) && !R.water.ocean) return { ...none, why:`the ${R.json.secondary} rule set has no sea` };
  if (fx.squares.some(q => q.ocean && (q.crossings || []).some(x => x.cells.some(c => q.ocean[c] === '1')))) return { ...none, why:'a bridge over the sea, which Emerald has no tiles for' };
  const tile = new Uint8Array(GW*GH);
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { const c = ((y/C) | 0)*CW + ((x/C) | 0); tile[y*GW + x] = cell[c] + (cell[c] && salt[c]); }
  const cliff = new Uint8Array(GW*GH); for (const [i, body] of cliffs) for (const c of body.keys()){ const k = ((fx.squares[i].y - y0)*N + ((c/N) | 0))*GW + (fx.squares[i].x - x0)*N + c % N; cliff[k] = 1; tile[k] = 0; }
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
  const stateAt = (x, y, seen = views[clamp((y/N) | 0, H)*W + clamp((x/N) | 0, W)]) => { const k = shapeAt(seen, x, y, cliffs.size ? (a, b) => a >= 0 && b >= 0 && a < GW && b < GH && cliff[b*GW + a] === 1 : null); return k === null ? -1 : (seen.kind(x, y) === 2 ? R.water.ocean : R.water.shapes)[k]; };
  const landOk = (x, y) => {                                                // some land tile fits between its water neighbours
    const around = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([dx, dy], d) => [d, x + dx, y + dy]).filter(([, X, Y]) => wet(X, Y)).map(([d, X, Y]) => [d, stateAt(X, Y)]);
    if (!around.length) return true;
    if (around.some(([, s]) => s < 0)) return false;
    const base = wet(x, y - 1) ? R.landBelow : R.free;
    for (let s = 0; s < R.nS; s++) if ((base[s >>> 5] >>> (s & 31)) & 1 && around.every(([d, t]) => has(d, s, t))) return true;
    return false;
  };
  const okAt = (x, y) => {
    if (!wet(x, y)) return cliff[y*GW + x] === 1 || landOk(x, y);
    const s = stateAt(x, y); if (s < 0) return false;
    for (const [d, dx, dy] of [[0, 1, 0], [1, 0, 1]]) if (wet(x + dx, y + dy)){ const t = stateAt(x + dx, y + dy); if (t < 0 || !has(d, s, t)) return false; }
    return true;
  };
  const isReal = (x, y) => x >= 0 && y >= 0 && x < GW && y < GH && real[((y/N) | 0)*W + ((x/N) | 0)];
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if (isReal(x, y) && !okAt(x, y)) return { ...none, why:`the plan's water has a shape Emerald never draws at tile (${x}, ${y})` };
  const high = new Set(fx.squares.filter((q, i) => q.raised || cliffs.has(i)).map(q => (q.y - y0)*W + q.x - x0));                 // banks stay straight where hills stand right beside them (gorge.js), and round a sheer cliff
  for (let cy = 0; cy < CH; cy++) for (let cx = 0; cx < CW; cx++){
    if (!cell[cy*CW + cx] || kept[cy*CW + cx] || high.has(((cy/per) | 0)*W + ((cx/per) | 0))) continue;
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
    if (endsAt(fx, q, ...SIDES[side])) rockLine(R, fx, L, q, side, has);
  }
  return L;
}

// One square's side the region ends on. A tile along the edge is k, a tile's distance from the edge is d. What may stand there:
//   small    Emerald's two-tile rocks, in open water only
//   merged   in fresh water, rocks three or four tiles long and two or three deep, for variety
//   boulder  one tile, where the line meets a bank, and now and then in between. A river up to STONES tiles wide gets nothing else: stones
//            from bank to bank, one step up or down from each to the next, with the water running on between them
// A rock stands in the water or on land, never across a bank (owner, 2026-12-22).
// The line stands right where the water leaves the map, from bank to bank (owner, 2026-12-24: long rows of stones "don't look natural", and
// the player may go on along the other bank till the map ends). Where the river turns just inside the edge, it stands on the edge
// itself or in the first row of the scenery.
// The line takes the cheapest way (dynamic programming over k): rocks end to end, each a little nearer or farther than the
// last, next to nothing but tiles Emerald (or an approved pair) puts them with. It meets a neighbouring square's line at depth
// 2, where that square ends on the same side.
function rockLine(R, fx, L, q, side, has){
  const N = fx.N, ox = (q.x - L.x0)*N, oy = (q.y - L.y0)*N, seen = L.wetFrom(q.x - L.x0, q.y - L.y0), rocks = R.water.rocks, flat = side === 'N' || side === 'S';
  const at = (k, d) => side === 'N' ? [ox + k, oy + d] : side === 'S' ? [ox + k, oy + N - 1 - d] : side === 'W' ? [ox + d, oy + k] : [ox + N - 1 - d, oy + k];
  const wet = (k, d) => { const [x, y] = at(k, d); return seen(x, y); };
  const state = (x, y) => { const c = `${x},${y}`; return L.rocks.has(c) ? L.rocks.get(c) : L.bridges.has(c) ? L.bridges.get(c) : seen(x, y) ? L.stateAt(x, y, seen) : -1; };
  if (!Array.from({ length:N }, (_, k) => wet(k, 0)).some(v => v)) return;
  // the ways out: where the water meets the edge, and how far in it stays as wide as it is there. Past that it is water the player may use
  const runs = []; for (let k = 0; k < N; k++) if (wet(k, 0)){ let e = k; while (e + 1 < N && wet(e + 1, 0)) e++; runs.push([k, e, inward(k, e)]); k = e; }
  function inward(a, e){ let d = 0; while (d < ROCK_DEPTH[1]){ const w = k => k >= 0 && k < N && wet(k, d + 1); if (w(a - 2) || w(e + 2)) break; let full = true; for (let k = a + 1; k < e && full; k++) full = w(k); if (!full) break; d++; } return d; }
  const spread = k => { const run = runs.find(([a, e]) => k >= a - 1 && k <= e + 1); if (!run) return null;
    const narrow = run[0] > 0 && run[1] < N - 1 && run[1] - run[0] < STONES, off = Math.min(run[0] > 0 ? Math.abs(k - run[0]) : N, run[1] < N - 1 ? Math.abs(run[1] - k) : N), hi = Math.min(run[2], NEAR_BANK + (narrow ? 0 : off));
    return [Math.min(narrow ? 0 : ROCK_DEPTH[0], hi - 1), hi, run]; };     // the depths a line may take there
  const pick = (...v) => hash(fx.seed, ox, oy, side.charCodeAt(0), ...v) % 1000/1000;
  const shapeOf = s => { for (const [kind, set] of [['pond', R.water.shapes], ['sea', R.water.ocean]]) for (const [n, v] of Object.entries(set || {})) if (v === s) return [kind, n]; return null; };
  // a rock's tiles, or null where it doesn't fit. len along the edge, dep across it; t: which small rock, -1 a block built from its nine parts, -3 a boulder
  const rock = (k, len, d, dep, t) => {
    const p = at(k, d), z = at(k + len - 1, d + dep - 1), x0 = Math.min(p[0], z[0]), y0 = Math.min(p[1], z[1]), w = flat ? len : dep, h = flat ? dep : len, own = new Map();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){
      const X = x0 + x, Y = y0 + y, kind = seen(X, Y) ? seen.kind(X, Y) === 2 ? 'sea' : 'pond' : null, now = state(X, Y);
      if (!kind || (t !== -3 && now !== (kind === 'sea' ? R.water.ocean : R.water.shapes).fill)) return null;
      if (L.rocks.has(`${X},${Y}`) || L.bridges.has(`${X},${Y}`)) return null;
      const s = t === -3 ? rocks.boulder[kind][(shapeOf(now) || [])[1]] : t >= 0 ? rocks.small[kind][t] && rocks.small[kind][t][y*2 + x] : rocks.block[kind][(y === 0 ? 0 : y === h - 1 ? 6 : 3) + (x === 0 ? 0 : x === w - 1 ? 2 : 1)];
      if (s === undefined) return null;
      own.set(`${X},${Y}`, s);
    }
    for (const [c, s] of own){ const [x, y] = c.split(',').map(Number);
      for (let i = 0; i < 4; i++){ const [dx, dy] = STEPS[i], n = own.get(`${x + dx},${y + dy}`) ?? state(x + dx, y + dy); if (n < 0 ? t !== -3 : !has(i, s, n)) return null; } }
    return own;
  };
  const meets = (A, B) => { for (const [c, s] of B){ const [x, y] = c.split(',').map(Number); for (let i = 0; i < 4; i++){ const n = A.get(`${x + STEPS[i][0]},${y + STEPS[i][1]}`); if (n !== undefined && !has(i, s, n)) return false; } } return true; };
  // every rock that may start at tile k
  const options = k => {
    const out = [], add = (len, d, dep, t, cost) => { if (k + len > N || ((k === 0 || k + len === N) && !(d <= 3 && d + dep > 2))) return; const cells = rock(k, len, d, dep, t); if (cells) out.push({ len, d, dep, t, cells, cost }); };
    const [lo, hi, run] = spread(k) || []; if (!run) return out;
    const stones = run[0] > 0 && run[1] < N - 1 && run[1] - run[0] < STONES, bank = (k <= run[0] && k > 0) || (k >= run[1] && k < N - 1);
    for (let d = lo; d <= hi; d++){
      add(1, d, 1, -3, stones ? 2*pick(k, d) : bank || pick(k, 5) < 0.12 ? 1 + 2*pick(k, d) : 6);      // anywhere else only where no rock fits: a gap would be an invisible wall
      if (stones) continue;
      for (let t = 0; t < 2; t++) add(2, d, 2, t, 2*pick(k, d, t));
      for (const [len, dep] of [[3, 2], [3, 3], [4, 3], [4, 2]]) if (d + dep <= hi + 2 && pick(k, len, 7) < 0.4) add(len, d, dep, -1, 1.6*pick(k, d, len, dep));
    }
    return out;
  };
  // best[k]: the lines that have dealt with every tile before k, by the last rock and whether it ends right there
  const best = Array.from({ length:N + 1 }, () => new Map()), put = (k, e) => { const key = `${e.d},${e.dep},${e.t},${e.end === k}`, o = best[k].get(key); if (!o || e.cost < o.cost) best[k].set(key, e); };
  put(0, { cost:0, d:2, dep:2, t:-2, end:-9, cells:null, prev:null });
  for (let k = 0; k < N; k++){
    const next = options(k);
    for (const e of best[k].values()){
      put(k + 1, { ...e, cost:e.cost + (wet(k, 0) ? 12 : 0) });
      for (const o of next){
        if (e.end === k && (o.d > e.d + e.dep || e.d > o.d + o.dep || Math.abs(o.d - e.d) > 1 || !meets(e.cells, o.cells))) continue;
        put(k + o.len, { ...o, cost:e.cost + o.cost + (e.end === k && o.d === e.d ? o.t === -3 ? 3 : 1 : 0) + (e.t === o.t ? 0.5 : 0), k, end:k + o.len, prev:e });
      }
    }
  }
  const NONE = -9, depth = new Array(N).fill(NONE);
  for (let e = [...best[N].values()].reduce((a, b) => b.cost < a.cost ? b : a); e && e.cells; e = e.prev){ for (let j = 0; j < e.len; j++) depth[e.k + j] = e.d + e.dep - 1; for (const [c, s] of e.cells) L.rocks.set(c, s); }
  // shut the water between the line and the edge, and none beside it: what the edge's own water joins without passing a rock, no deeper than the nearest one
  const limit = k => { let g = 0; while (g < N && (depth[k - g] ?? NONE) === NONE && (depth[k + g] ?? NONE) === NONE) g++; return Math.max(depth[k - g] ?? NONE, depth[k + g] ?? NONE); };
  const out = new Set(), todo = [], go = (k, d) => { const [x, y] = at(k, d), c = `${x},${y}`; if (k < 0 || k >= N || d < 0 || !wet(k, d) || out.has(c) || L.bridges.has(c)) return;
    if (!L.rocks.has(c)){ if (d > limit(k) || !spread(k)) return; todo.push([k, d]); } out.add(c); };
  for (let k = 0; k < N; k++) go(k, 0);
  for (const [k, d] of todo) for (const [i, j] of STEPS) go(k + i, d + j);
  for (const c of out) L.shut.add(c);
}

// one square's view of the region's water, in the square's own tiles
function squareWater(L, fx, sq, R){
  const ox = (sq.x - L.x0)*fx.N, oy = (sq.y - L.y0)*fx.N;
  const seen = L.wetFrom ? L.wetFrom(sq.x - L.x0, sq.y - L.y0) : L.wet;
  const wet = (x, y) => seen(ox + x, oy + y), over = (x, y) => L.bridges.get(`${ox + x},${oy + y}`);
  const deck = (x, y) => { const s = over(x, y); return s !== undefined && R.states[s].walk; };
  const near = (x, y, d) => { for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) if (wet(x + i, y + j)) return true; return false; };
  const rock = (x, y) => L.rocks && L.rocks.get(`${ox + x},${oy + y}`), shut = (x, y) => !!L.shut && L.shut.has(`${ox + x},${oy + y}`);
  return { any:L.any, wet, under:(x, y) => L.stateAt(ox + x, oy + y, seen), deck, shut, span:(x, y) => over(x, y) !== undefined, near, rock:(x, y) => rock(x, y) !== undefined, dry:(x, y) => (!wet(x, y) || deck(x, y)) && rock(x, y) === undefined,
    state:(x, y) => { const s = over(x, y); return s !== undefined ? s : rock(x, y) ?? L.stateAt(ox + x, oy + y, seen); } };
}

const api = { layWater, squareWater, shapeAt };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldWater = api;
})(typeof self !== 'undefined' ? self : this);
