// D4: the floors of a cave. Rooms and passages are carved out of solid rock, then drawn with one of Emerald's own cave looks
// (rules-cave.json, from tools/overworld/buildCaveRules.py). Only neighbour pairs Emerald shows; a draw that needs another is
// thrown away and drawn anew, never repaired. Browser-loadable (OverworldCave).
//
//   ground    low floor, and terraces one level up that stairs lead to
//   walls     rock stands one level above what it borders, with a second and third wall behind the first here and there
//   ways      the first floor opens to the south, where the player came in; ladders join the floors, and the ladder on lies as
//             far from the way in as the floor allows
(function (root){
'use strict';

const DRAWS = 4000, MARGIN = 4;            // rock kept round a floor for its outer walls
const FLOORS = [{ w:40, h:32, rooms:7, steps:45 }, { w:38, h:32, rooms:7, steps:45 }, { w:32, h:28, rooms:5, steps:32 }];     // steps: the least from the way in to the way on

function rng(seed){ let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; }

// One floor: { w, h, cells:[metatile, collision, elevation] by tile, ways:{ out, back, on }, walked } or null. ways: the tile of the
// way outside (first floor), of the ladder back and of the ladder on, or the far end of the last floor. spec.goes: 'up' or 'down'.
function floor(L, spec, seed){
  const legal = L.legal || (L.legal = [L.east, L.south].map(p => new Set(p.map(([a, b]) => a*1024 + b))));
  for (let n = 0; n < DRAWS; n++){ const f = draw(L, spec, rng(seed + n*7919), legal); if (f){ f.draws = n + 1; return f; } }
  return null;
}

function draw(L, spec, r, legal){
  const { w, h } = spec, int = (a, b) => a + Math.floor(r()*(b - a + 1)), at = (x, y) => y*w + x, N8 = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
  const mask = () => new Uint8Array(w*h), has = (m, x, y, out) => (x < 0 || y < 0 || x >= w || y >= h ? out : m[at(x, y)]);
  // what a 3 by 3 block fits into: drops every sliver a wall can't be drawn round
  const open = m => { const o = mask(); for (let y = -2; y < h; y++) for (let x = -2; x < w; x++){ let ok = 1; for (let j = 0; j < 3 && ok; j++) for (let i = 0; i < 3 && ok; i++) ok = has(m, x + i, y + j, 1); if (ok) for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) if (has(m, x + i, y + j, 0)) o[at(x + i, y + j)] = 1; } return o; };
  const inner = (m, keep) => { const o = mask(); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o[at(x, y)] = m[at(x, y)] && N8.every(([i, j]) => has(m, x + i, y + j, 1)) && (!keep || keep[at(x, y)]) ? 1 : 0; return open(o); };

  // rooms, each joined to the nearest one before it by a passage with a bend, and now and then a second passage for a way round
  const air = mask(), high = mask(), rooms = [];
  const carve = (x0, y0, x1, y1, m = air) => { for (let y = Math.max(MARGIN, y0); y <= Math.min(h - MARGIN - 1, y1); y++) for (let x = Math.max(MARGIN, x0); x <= Math.min(w - MARGIN - 1, x1); x++) m[at(x, y)] = 1; };
  for (let k = 0, t = 0; k < spec.rooms && t < 60; t++){
    const a = { w:int(5, 10), h:int(4, 7) }; a.x = int(MARGIN, w - MARGIN - a.w); a.y = int(MARGIN, h - MARGIN - a.h); a.cx = a.x + (a.w >> 1); a.cy = a.y + (a.h >> 1);
    if (rooms.some(b => a.x < b.x + b.w + 3 && b.x < a.x + a.w + 3 && a.y < b.y + b.h + 3 && b.y < a.y + a.h + 3)) continue;
    carve(a.x, a.y, a.x + a.w - 1, a.y + a.h - 1); if (r() < 0.6) carve(a.x + int(-2, 2), a.y + int(-1, 2), a.x + int(3, a.w), a.y + int(3, a.h));      // most are not plain boxes
    rooms.push(a); k++;
  }
  if (rooms.length < 3) return null;
  const join = (a, b) => { const t = int(2, 3) - 1, across = r() < 0.5, x = across ? b.cx : a.cx, y = across ? a.cy : b.cy; carve(Math.min(a.cx, b.cx), y, Math.max(a.cx, b.cx) + t, y + t); carve(x, Math.min(a.cy, b.cy), x + t, Math.max(a.cy, b.cy) + t); };
  const far = (a, b) => Math.abs(a.cx - b.cx) + Math.abs(a.cy - b.cy);
  for (let i = 1; i < rooms.length; i++) join(rooms[i], rooms.slice(0, i).reduce((p, q) => (far(q, rooms[i]) < far(p, rooms[i]) ? q : p)));
  if (r() < 0.5) join(rooms[0], rooms[rooms.length - 1]);
  if (L.sand){                                                                       // a cove off the south side of a room, for its beach
    const a = rooms[int(0, rooms.length - 1)], n = int(7, 10), x0 = a.cx - (n >> 1), y0 = a.y + a.h, y1 = y0 + int(4, 5); if (x0 < MARGIN || x0 + n > w - MARGIN || y1 >= h - MARGIN) return null;
    for (let y = y0; y <= y1 + 3; y++) for (let x = x0 - 3; x < x0 + n + 3; x++) if (x >= 0 && x < w && y < h) air[at(x, y)] = 0;
    carve(x0, y0 - 2, x0 + n - 1, y1);
  }
  // terraces: a room or a part of one, a level up
  if (L.stairs) for (const a of rooms) if (r() < 0.6){ const part = r() < 0.5; carve(a.x - 1, a.y - 1, a.x + a.w - (part ? int(2, 4) : 0), a.y + a.h - int(1, 3), high); }

  const flip = m => m.map(v => 1 - v), rock = open(flip(air)), up1 = mask();
  for (let c = 0; c < w*h; c++) up1[c] = rock[c] || high[c] ? 1 : 0;
  const R1 = open(up1), R2 = inner(R1, rock), deep = inner(R2), R3 = r() < 0.6 ? deep : mask(), levels = [R1, R2, R3], low = flip(R1);

  // the walls: every tile of a level that borders ground below it
  const cand = new Array(w*h).fill(null), part = new Array(w*h).fill(null);
  for (let k = 0; k < 3; k++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){
    const m = levels[k]; if (!m[at(x, y)]) continue;
    const o = (i, j) => !has(m, x + i, y + j, 1), N = o(0, -1), S = o(0, 1), W = o(-1, 0), E = o(1, 0); if ((N && S) || (E && W)) return null;
    const p = S ? (E ? 'SE' : W ? 'SW' : 'S') : N ? (W ? 'NW' : E ? 'NE' : 'N') : E ? 'E' : W ? 'W' : o(1, 1) ? 'inSE' : o(-1, 1) ? 'inSW' : o(1, -1) || o(-1, -1) ? 'inN' : null;
    if (!p) continue; if (part[at(x, y)]) return null;
    part[at(x, y)] = p + (k + 1); cand[at(x, y)] = L.wall[p];
  }
  // stairs: in a straight front, two or more, one to each terrace at least
  const terrace = c => R1[c] && !R2[c] && !part[c], stair = new Set();
  const seen = new Int32Array(w*h), groups = [];
  for (let c = 0; c < w*h; c++) if (terrace(c) && !seen[c]){ const g = [c]; seen[c] = groups.length + 1; for (const d of g) for (const e of [d - 1, d + 1, d - w, d + w]) if (e >= 0 && e < w*h && terrace(e) && !seen[e]){ seen[e] = seen[c]; g.push(e); } groups.push(g); }
  for (const g of groups){
    if (!L.stairs || g.length < 12) continue;
    const spots = g.map(c => c + w).filter(c => part[c] === 'S1' && part[c - 1] === 'S1' && part[c + 1] === 'S1' && low[c + w] && low[c + 2*w]);
    if (!spots.length) return null;
    stair.add(spots[int(0, spots.length - 1)]);
  }
  // who gets where: low ground, terraces, and stairs between them
  const kind = c => (stair.has(c) ? 3 : low[c] ? 1 : terrace(c) ? 2 : 0);
  const walk = from => { const d = new Int32Array(w*h).fill(-1), q = [from]; d[from] = 0; for (const c of q) for (const e of [c - 1, c + 1, c - w, c + w]){ const a = kind(c), b = kind(e); if (!b || d[e] >= 0) continue; if (a === 3 || b === 3 ? Math.abs(e - c) !== w : a !== b) continue; d[e] = d[c] + 1; q.push(e); } return d; };
  const lows = []; for (let c = 0; c < w*h; c++) if (low[c]) lows.push(c);
  if (lows.length < 90) return null;
  const all = walk(lows[0]); if (lows.some(c => all[c] < 0)) return null;
  const mid = new Array(w*h).fill(0), reach = c => all[c] >= 0;
  for (let c = 0; c < w*h; c++) mid[c] = stair.has(c) ? L.stairs : cand[c] ? 0 : low[c] ? L.low : terrace(c) && reach(c) ? L.high : L.top;

  // the way outside: a gap of light in the rim south of the low floor, as far south as there is one
  const ways = {}; let start = null;
  if (spec.entrance){
    const gaps = lows.filter(c => part[c + w] === 'N1' && ['N1', 'N1'].every((v, i) => part[c + w + (i ? 1 : -1)] === v) && low[c - 1] && low[c + 1] && low[c - w]); if (!gaps.length) return null;
    const y = Math.max(...gaps.map(c => Math.floor(c/w))), row = gaps.filter(c => Math.floor(c/w) === y); start = row[int(0, row.length - 1)];
    [0, 1, 2].forEach(i => { cand[start + w - 1 + i] = [L.exit[i]]; }); mid[start] = L.exitFloor; ways.out = start;
  }
  // ladders: with floor on every side
  const clear = c => reach(c) && c !== start && N8.every(([i, j]) => { const e = c + j*w + i; return kind(e) === kind(c) && mid[e] !== L.exitFloor; });
  const spots = lows.concat(L.stairs ? [].concat(...groups) : []).filter(clear); if (spots.length < 6) return null;
  const holds = (c, dir) => L[dir][low[c] ? 'low' : 'high'] !== undefined;
  const ladder = (c, dir) => { const id = L[dir][low[c] ? 'low' : 'high']; mid[c] = id; return c; };
  if (!spec.entrance){ const back = spec.goes === 'up' ? 'down' : 'up', can = spots.filter(c => holds(c, back)); if (!can.length) return null; start = can[int(0, can.length - 1)]; ways.back = ladder(start, back); }
  const dist = walk(start), byFar = spots.filter(c => dist[c] >= 0 && c !== start && (spec.last || holds(c, spec.goes))).sort((a, b) => dist[b] - dist[a]); if (!byFar.length || dist[byFar[0]] < spec.steps) return null;
  const end = byFar[int(0, Math.min(3, byFar.filter(c => dist[c] >= spec.steps).length - 1))];
  if (!spec.last) ways.on = ladder(end, spec.goes); else ways.end = end;                  // the last floor has a far end, for what waits there

  // a beach across the south end of a room, wall to wall, with a pool of shallow water in it, and strips of sand two tiles deep:
  // Emerald's sand meets bare rock floor to its west and east only at its corners
  const plain = c => low[c] && mid[c] === L.low, lay = (T, X, Y, W2, H2, foot) => { for (let j = 0; j < H2; j++) for (let i = 0; i < W2; i++) mid[at(X + i, Y + j)] = T[(j === 0 ? 0 : j === H2 - 1 && foot ? 2 : 1)*3 + (i === 0 ? 0 : i === W2 - 1 ? 2 : 1)]; };
  const free = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!plain(at(x, y))) return false; return true; };
  if (L.sand){
    let pools = 0;
    for (const c of lows) if (part[c - 1] === 'E1' && part[c + w] === 'N1'){
      let n = 1, t = 0; while (part[c + w + n] === 'N1' && cand[c + w + n] === L.wall.N && low[c + n]) n++;
      while (t < 6 && part[c - 1 - t*w] === 'E1' && part[c + n - t*w] === 'W1' && free(c % w, Math.floor(c/w) - t, c % w + n - 1, Math.floor(c/w) - t)) t++;
      if (n < 6 || t < 4) continue;
      const x = c % w, y = Math.floor(c/w) - t + 1; lay(L.sand, x, y, n, t, false); lay(L.pool, x + 2, y + 2, n - 4 < 2 ? 2 : n - 4, t - 2, false); pools++;
    }
    if (!pools) return null;
    for (let t = 0, n = 0; t < 60 && n < 3; t++){ const sw = int(3, 6), c = lows[int(0, lows.length - 1)], x = c % w, y = Math.floor(c/w); if (!free(x - 1, y - 1, x + sw, y + 2)) continue; lay(L.sand, x, y, sw, 2, true); n++; }
  }
  // every wall tile the first of its kind that Emerald sets beside what already stands
  for (let c = 0; c < w*h; c++){ if (cand[c] && !stair.has(c)){ mid[c] = -1; } }
  const fits = (c, v) => { const x = c % w, y = Math.floor(c/w); const ok = (d, a, b) => a === -1 || b === -1 || legal[d].has(a*1024 + b);
    return (x === 0 || ok(0, mid[c - 1], v)) && (x === w - 1 || ok(0, v, mid[c + 1])) && (y === 0 || ok(1, mid[c - w], v)) && (y === h - 1 || ok(1, v, mid[c + w])); };
  for (let c = 0; c < w*h; c++) if (mid[c] === -1){ const v = cand[c].find(v => fits(c, v)); if (v === undefined){ if (spec.why) spec.why(part[c], mid[c - 1], mid[c + 1], mid[c - w], mid[c + w], cand[c]); return null; } mid[c] = v; }
  for (let c = 0; c < w*h; c++) if (!fits(c, mid[c])){ if (spec.why) spec.why('floor', mid[c - 1], mid[c + 1], mid[c - w], mid[c + w], mid[c]); return null; }
  // the rock's own top closes the map's edge
  for (let x = 0; x < w; x++) for (const y of [0, h - 1]) if (mid[at(x, y)] !== L.top) return null;
  for (let y = 0; y < h; y++) for (const x of [0, w - 1]) if (mid[at(x, y)] !== L.top) return null;

  // loose rocks along the walls, where nobody has to go round them
  const solid = new Set();
  for (let t = 0; L.rocks.length && t < 60 && solid.size < 6; t++){
    const c = lows[int(0, lows.length - 1)], v = L.rocks[int(0, L.rocks.length - 1)]; if (mid[c] !== L.low || !fits(c, v)) continue;
    // its open neighbours, taken round it, must hang together in one stretch
    const ring = [-w - 1, -w, -w + 1, 1, w + 1, w, w - 1, -1].map(d => (kind(c + d) && !solid.has(c + d) ? 1 : 0)), turns = ring.filter((v, i) => v !== ring[(i + 7) % 8]).length;
    if (turns !== 2 || ring.some((v, i) => i % 2 && kind(c + [-w - 1, -w, -w + 1, 1, w + 1, w, w - 1, -1][i]) === 3) || Object.values(ways).some(k => Math.abs(k % w - c % w) < 3 && Math.abs(Math.floor(k/w) - Math.floor(c/w)) < 3)) continue;
    mid[c] = v; solid.add(c);
  }

  const cells = mid.map((v, c) => (stair.has(c) ? [v, 0, 0] : solid.has(c) ? [v, 1, 0] : low[c] ? [v, 0, 3] : terrace(c) && reach(c) ? [v, 0, 4] : [v, 1, 0]));
  let walked = -solid.size; for (const d of dist) if (d >= 0) walked++;
  return { w, h, cells, ways, walked, steps:dist[end], stairs:stair.size };
}

// The three floors of a cave, top to bottom or bottom to top: 'up' or 'down' as the Forge says.
function floors(L, goes, seed){
  const out = FLOORS.map((f, k) => floor(L, { ...f, goes, entrance:k === 0, last:k === FLOORS.length - 1 }, (seed + k*1009) >>> 0));
  return out.some(f => !f) ? null : out;
}

const api = { floor, floors, FLOORS };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldCave = api;
})(typeof self !== 'undefined' ? self : this);
