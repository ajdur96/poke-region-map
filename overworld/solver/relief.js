// O8a relief: every region rises somewhere (owner, 2026-12-22: "at least a minimum change in elevation for every region").
//
//   hills    raised rock with stairs up to it, Emerald's General cliff as on Routes 116 and 123, one tier or two. The top is
//            walked on. They stand clear of the route like a landmark's look (landmark.js), and a trail runs to the stairs
//            across an edge: some run on into the next square (owner, 2026-12-24: "do mounds, hills, terraces and mountains connect over
//            squares well yet?"), so the player walks over the top from one map to the other
//   ledges   the one-way steps of Routes 101 and 102, set in open ground the player can also walk round
//   where    the squares whose real ground rises most come first, and the hill stands by the highest ground in its square
//
// How many (Claude's starting values) comes from Emerald's 17 land routes cut into 42 pieces of a square's size: 38% have
// stairs, 50% have ledges. A square without room passes its turn to the next; the gate holds a region to MIN_HILLS.
(function (root){
'use strict';

const Landmark = typeof module !== 'undefined' && module.exports ? require('./landmark.js') : root.OverworldLandmark;
const Open = typeof module !== 'undefined' && module.exports ? require('./open.js') : root.OverworldOpen;
const HILLS = 0.38, LEDGES = 0.5;               // share of a region's squares, towns left out
const MIN_HILLS = 0.2;                          // what the gate asks for at the least; one hill in the smallest region
const SIZES = [[15, 11, 2], [13, 10, 2], [11, 9, 2], [14, 8, 1], [9, 8, 2], [11, 7, 1], [9, 6, 1], [7, 5, 1], [5, 4, 1]];      // wide, tall, tiers
const CROSS = 0.2;                               // hills over an edge, as a share of the squares that rise; each takes two. Emerald's cliffs run on over 16 of its 51 edges between routes and towns
const WIDE = [[19, 11, 2], [17, 10, 2], [15, 9, 2], [17, 8, 1], [15, 7, 1], [13, 6, 1]], DEEP = [[13, 14, 2], [11, 12, 2], [11, 11, 1], [9, 10, 1], [7, 9, 1], [6, 8, 1]];      // over an east or a south edge
const ROOM = 4;                                 // tiles kept clear of a hill's open ring along the square's edge, for the trees there
const DRAWS = 40;                               // shapes drawn per size until one holds together

function hash(...vals){
  let h = 0x811c9dc5;
  for (const v of vals){ h = Math.imul(h ^ (v | 0), 0x01000193); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; }
  return h >>> 0;
}
const least = n => Math.max(1, Math.floor(MIN_HILLS*n));

// A hill as a look: { w, h, cells:[state or null], door:[x, y] of its stairs, top:[x, y] on its highest ground, wide, tiers }, or null when this seed gives none.
// Each tier is a rectangle with steps cut from its corners; the second rises from the back of the first, a row further back,
// over its whole width or part of it. T: rules.relief; legal(d, a, b): may b stand east (0) or south (1) of a; grass: around it.
// split { x } or { y }: the first column or row past the edge a hill crosses. Its top runs on there, and over an east edge both halves have stairs.
function hill(T, w, h, tiers, seed, legal, grass, split = {}){
  const roll = (k, n) => hash(seed, k) % n, tier = (x0, y0, x1, y1, k, sides) => {
    const M = new Set(); for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) M.add(y*w + x);
    for (const c of sides) if (roll(k + c, 3)){                            // 0, 1: far corners, 2, 3: near ones; one or two steps
      for (let n = 1 + roll(k + c + 4, 2), dx = 0, dy = 0; n > 0; n--){ dx += 1 + roll(k + c + 8*n, 3); dy++;
        for (let y = 0; y < dy; y++) for (let x = 0; x < dx; x++) M.delete((c < 2 ? y0 + y : y1 - 1 - y)*w + (c % 2 ? x1 - 1 - x : x0 + x)); dx = Math.min(dx, 3); } }
    return M;
  };
  const wall = tiers === 2 ? h - 4 - roll(5, h > 8 ? 2 : 1) : 0, part = tiers === 2 && w > 9 ? roll(12, 3) : 0, cut = part ? 3 + roll(13, 2) : 0;
  const low = tier(0, tiers - 1, w, h, 20, tiers === 2 ? [2, 3] : [0, 1, 2, 3]), high = tiers === 2 ? tier(1 + (part === 1 ? cut : 0), 0, w - 1 - (part === 2 ? cut : 0), wall + 1, 60, [2, 3]) : new Set();
  const out = new Array(w*h).fill(null), on = (M, x, y) => x >= 0 && y >= 0 && x < w && y < h && M.has(y*w + x);
  const face = (M, x, y) => { const n = on(M, x, y - 1), s = on(M, x, y + 1), e = on(M, x + 1, y), o = on(M, x - 1, y); if ((!n && !s) || (!e && !o)) return null;
    return !n ? (!o ? 'NW' : !e ? 'NE' : 'N') : !s ? (!o ? 'SW' : !e ? 'SE' : 'S') : !o ? 'W' : !e ? 'E'
      : !on(M, x - 1, y - 1) ? 'inNW' : !on(M, x + 1, y - 1) ? 'inNE' : !on(M, x - 1, y + 1) ? 'inSW' : !on(M, x + 1, y + 1) ? 'inSE' : 'top'; };
  const UP = { W:'upW', E:'upE', SW:'upSW', S:'upS', SE:'upSE' };
  for (const [M, up] of [[low, false], [high, true]]) for (const c of M){ const k = face(M, c % w, (c/w) | 0); if (!k) return null; out[c] = T.cliff[up && UP[k] ? UP[k] : k]; }
  // no spur or peak two tiles wide, and ground to stand on along the foot of the second tier
  const is = (x, y, k) => out[y*w + x] === T.cliff[k];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){
    if ([['NW', 'NE'], ['SW', 'SE'], ['upSW', 'upSE']].some(([a, b]) => is(x, y, a) && is(x + 1, y, b))) return null;
    if (['upSW', 'upS', 'upSE'].some(k => is(x, y, k)) && !is(x, y + 1, 'top')) return null;
  }
  // stairs on a straight run of a wall, with a tile of it on both sides
  const wide = w >= 8 && roll(6, 2) === 0, stairs = (k, from, salt, x0 = 0, x1 = w) => {
    const runs = []; for (let y = from; y < h; y++) for (let x = Math.max(1, x0); x < Math.min(w - 1, x1) - (wide ? 1 : 0); x++) if ([-1, 0, 1, ...(wide ? [2] : [])].every(i => out[y*w + x + i] === T.cliff[k])) runs.push([x, y]);
    if (!runs.length) return null; const [x, y] = runs[roll(salt, runs.length)]; out[y*w + x] = T.stairs[0]; if (wide) out[y*w + x + 1] = T.stairs[1]; return [x, y]; };
  const door = split.x ? stairs('S', h - 1, 7, 0, split.x - 1) : stairs('S', h - 1, 7), other = split.x && stairs('S', h - 1, 9, split.x + 1, w); if (split.x && !other) return null;
  const last = door && tiers === 2 ? stairs('upS', 0, 8) : door; if (!last) return null;
  const at = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? out[y*w + x] : null) ?? grass;
  for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) if (!legal(0, at(x, y), at(x + 1, y)) || !legal(1, at(x, y), at(x, y + 1))) return null;
  // every tile of the top can be walked to from the stairs
  const walk = s => s === T.cliff.top || s === T.stairs[0] || s === T.stairs[1], seen = new Set([door[1]*w + door[0]]), todo = [...seen];
  for (const c of todo) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const x = c % w + i, y = ((c/w) | 0) + j, n = y*w + x; if (x >= 0 && y >= 0 && x < w && y < h && !seen.has(n) && walk(out[n])){ seen.add(n); todo.push(n); } }
  const on2 = (a, b) => walk(out[a]) && walk(out[b]);
  if (split.x || split.y){                                               // no front along the edge itself: what is open on one side goes on
    const pairs = split.x ? Array.from({ length:h }, (_, y) => [y*w + split.x - 1, y*w + split.x]) : Array.from({ length:w }, (_, x) => [(split.y - 1)*w + x, split.y*w + x]);
    const open = c => out[c] === null || walk(out[c]); if (pairs.some(([a, b]) => open(a) !== open(b)) || pairs.filter(([a, b]) => on2(a, b)).length < 2) return null;
  }
  return out.some((s, c) => walk(s) && !seen.has(c)) ? null : { w, h, cells:out, door, ...(other ? { other } : {}), top:[last[0], last[1] - 1], wide, tiers, ring:'all' };
}

// The squares hills and ledges are tried in, the ones whose real ground rises most first
function order(fx, salt){
  return fx.squares.map((q, i) => ({ i, q })).filter(({ q }) => !q.town && !q.look && q.mass)
    .sort((a, b) => (b.q.rise || 0) - (a.q.rise || 0) || hash(fx.seed, a.i, salt) - hash(fx.seed, b.i, salt)).map(o => o.i);
}
// A hill's place in square sq, or null. clear, dry: as in landmark.js placeLandmark, whose result this returns with the look.
function placeHill(T, fx, sq, clear, dry, seed, legal, grass){
  for (let k = hash(seed, 0x411) % 5; k < SIZES.length; k++){
    let look = null; for (let n = 0; n < DRAWS && !look; n++) look = hill(T, ...SIZES[k], hash(seed, k, n), legal, grass);
    const at = look && Landmark.placeLandmark({ ...sq, landmark:{ kind:'hill', cell:sq.high } }, fx, look, () => false, clear, dry, hash(seed, 0x9A));
    if (at && !at.why) return { ...at, look };
  }
  return null;
}

// Hills over the edges between squares, the highest ground first: each stands where neither square has a way, a building or
// water, and a trail leads to every stairs. topoOf(i): square i with its ways, or null where no hill may stand; clear(i): what is
// free there. Returns square → { topo, hill }.
function crossHills(T, fx, want, topoOf, clear, legal, grass){
  const N = fx.N, out = new Map(), rise = s => (fx.squares[s.a].rise || 0) + (fx.squares[s.b].rise || 0);
  const seams = fx.seams.map((s, k) => ({ ...s, k })).sort((a, b) => rise(b) - rise(a) || hash(fx.seed, a.k, 0xC405) - hash(fx.seed, b.k, 0xC405));
  let n = 0;
  for (const s of seams){
    if (n >= want) break; const [sa, sb] = s.side === 'E' ? ['E', 'W'] : ['S', 'N'], qa = fx.squares[s.a], qb = fx.squares[s.b];
    if (out.has(s.a) || out.has(s.b) || !(sa in qa.ports) || !(sb in qb.ports)) continue;
    const both = across(T, fx, s, topoOf, clear, legal, grass, hash(fx.seed, s.k, 0xC406)); if (!both) continue;
    out.set(s.a, both[0]); out.set(s.b, both[1]); n++;
  }
  return out;
}
function across(T, fx, s, topoOf, clear, legal, grass, seed){
  const N = fx.N, east = s.side === 'E', free = [clear(s.a), clear(s.b)], first = [topoOf(s.a), topoOf(s.b)]; if (!first[0] || !first[1]) return null;
  const W = east ? 2*N : N, H = east ? N : 2*N, half = (x, y) => east ? [x >= N ? 1 : 0, y*N + x % N] : [y >= N ? 1 : 0, (y % N)*N + x];
  const shut = first.map(t => { const c = new Set(); for (const p of Object.values(t.openings).flat()) for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++){ const x = p % N + i, y = ((p/N) | 0) + j; if (x >= 0 && y >= 0 && x < N && y < N) c.add(y*N + x); } return c; });
  const sizes = east ? WIDE : DEEP;
  for (let k = hash(seed, 1) % 3; k < sizes.length; k++) for (let n = 0; n < 6; n++){
    const [w, h, tiers] = sizes[k], cut = (east ? w : h)/2 | 0, at = cut + hash(seed, k, n, 2) % 3 - 1;      // tiles of it before the edge
    let look = null; for (let d = 0; d < DRAWS && !look; d++) look = hill(T, w, h, tiers, hash(seed, k, n, d), legal, grass, east ? { x:at } : { y:at }); if (!look) continue;
    const x0 = east ? N - at : ROOM, y0 = east ? ROOM : N - at, spots = [];
    if (east) for (let y = y0; y + h <= N - ROOM; y++) spots.push([x0, y]); else for (let x = x0; x + w <= N - ROOM; x++) spots.push([x, y0]);
    spots.sort((a, b) => hash(seed, k, n, ...a) - hash(seed, k, n, ...b));
    for (const [X, Y] of spots){
      const topo = first.map(t => ({ ...t, reserved:t.reserved.slice() })), body = [new Map(), new Map()], ring = [[], []]; let ok = true;
      for (let j = -1; j <= h && ok; j++) for (let i = -1; i <= w && ok; i++){
        const [m, c] = half(X + i, Y + j), st = i >= 0 && j >= 0 && i < w && j < h ? look.cells[j*w + i] : null, t = topo[m];
        ok = free[m](c % N, (c/N) | 0) && !shut[m].has(c) && !t.road.has(c) && !(st !== null && t.reserved[c]); if (st !== null) body[m].set(c, st); else ring[m].push(c); }
      if (!ok) continue;
      const doors = [look.door, look.other].filter(Boolean).map(([x, y]) => half(X + x, Y + y));
      if (!doors.every(([m, c]) => Landmark.approach({ start:[c % N, ((c/N) | 0) + 1], body:body[m], hold:new Set() }, topo[m].reserved, N, free[m]))) continue;
      // the highest ground of each half, nearest the edge
      const up = look.cells.map((v, c) => v === T.cliff.top ? c : -1).filter(c => c >= 0), upper = up.filter(c => tiers === 2 && abreast(look, c, T));
      return topo.map((t, m) => {
        const mine = list => list.filter(c => half(X + c % w, Y + ((c/w) | 0))[0] === m), pick = mine(upper).length ? mine(upper) : mine(up), c = pick[pick.length >> 1], top = half(X + c % w, Y + ((c/w) | 0))[1], d = doors.find(o => o[0] === m);
        for (const r of ring[m]) t.reserved[r] = t.reserved[r] || 2;
        const side = east ? 'EW'[m] : 'SN'[m], edge = c => side === 'E' ? c % N === N - 1 : side === 'W' ? c % N === 0 : side === 'S' ? c >= N*(N - 1) : c < N;
        return Object.assign(t, { walls:body[m], hold:new Set(), over:{ [side]:[...ring[m], ...body[m].keys()].filter(edge).sort((a, b) => a - b) },
          hill:{ tiers, top:[top % N, (top/N) | 0], ...(d ? { stairs:[d[1] % N, (d[1]/N) | 0] } : {}) } });
      });
    }
  }
  return null;
}
// ground of the second tier: no front of that tier stands between it and the back of the hill
function abreast(look, c, T){
  for (let k = c; k >= 0; k -= look.w) if (['upS', 'upSW', 'upSE'].some(u => look.cells[k] === T.cliff[u]) || T.stairs.includes(look.cells[k])) return false;
  return true;
}

// Ledges in a square's open ground, before any tile is chosen: runs of 4 to 9 tiles with open ground above, below and at both
// ends, off the corridors and a tile from any dirt (Emerald only ever sets a ledge against its straight edges), that leave the open ground in one piece,
// and never two below water, whose shore has only tall grass under it, which no ledge follows. Returns [{ x, y, w }] and frees their tiles in ground.
function placeLedges(fx, topo, seed, water){
  const N = fx.N, ground = topo.ground, out = [], open = (x, y) => x > 1 && y > 1 && x < N - 2 && y < N - 2 && ground[y*N + x] === Open.OPEN, want = 1 + hash(seed, 1) % 3;
  for (let tries = 0; tries < 80 && out.length < want; tries++){
    const w = 4 + hash(seed, tries, 2) % 6, x0 = 3 + hash(seed, tries, 3) % (N - 6 - w), y0 = 3 + hash(seed, tries, 4) % (N - 6); let ok = true;
    for (let y = -1; y <= 1 && ok; y++) for (let x = -1; x <= w && ok; x++) { const c = (y0 + y)*N + x0 + x; ok = open(x0 + x, y0 + y) && !(topo.walls && topo.walls.has(c)) && !topo.road.has(c) && topo.reserved[c] !== 1; }
    const cells = Array.from({ length:w }, (_, i) => y0*N + x0 + i);
    if (ok && water && water.any) for (let x = 0; x < w; x++) if (!water.dry(x0 + x, y0 - 2)) ok = false;
    if (!ok || cells.some(c => topo.reserved[c]) || out.some(l => Math.abs(l.y - y0) < 4 && x0 < l.x + l.w + 2 && l.x < x0 + w + 2)) continue;
    if (!Open.staysJoined(ground, N, new Set(cells))) continue;
    for (const c of cells) ground[c] = Open.FREE;
    out.push({ x:x0, y:y0, w });
  }
  return out;
}
// the tiles of a ledge: tile → state
const ledgeCells = (T, l, N) => Array.from({ length:l.w }, (_, i) => [l.y*N + l.x + i, T.ledge[i === 0 ? 0 : i === l.w - 1 ? 2 : 1]]);

const api = { hill, order, crossHills, CROSS, placeHill, placeLedges, ledgeCells, least, ROOM, HILLS, LEDGES, MIN_HILLS };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldRelief = api;
})(typeof self !== 'undefined' ? self : this);
