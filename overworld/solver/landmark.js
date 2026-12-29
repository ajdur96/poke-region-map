// O8a landmarks (OW-08): where a dungeon's entrance or a trailhead's marker stands in its square, decided before the solver picks
// any tile. The looks are Emerald's own tiles (overworld/landmarks.json, checked by tools/overworld/buildSolverRules.py).
//
//   place     clear of water, the edges and the scenery trees. A look drawn with another tileset keeps SEAM tiles off every
//             edge, because the game draws a neighbour's edge with the tileset of the map the player is in
//   route     the square's planned corridor stays where it is if the look fits beside it; if not, it is planned again round
//             the look on the same coarse cells, from the same openings
//   at sea    a look marked `sea` stands in open sea, with sea on every side; it has no trail
//   at the top  a mountain (mountain.js) runs off the square's top edge; no open ground stands where the player would see its end
//   approach  a trail two tiles wide from the door to the nearest corridor
(function (root){
'use strict';

const Mountain = typeof module !== 'undefined' && module.exports ? require('./mountain.js') : root.OverworldMountain;
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const EDGE = 3, SEAM = 8;                       // tiles kept clear at the square's edge; the same for another tileset's tiles
const NEW_CELL = 1.6, MOVED = 6;                // cost of a coarse cell the route didn't use; of moving the route at all

function hash(...vals){
  let h = 0x811c9dc5;
  for (const v of vals){ h = Math.imul(h ^ (v | 0), 0x01000193); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; }
  return h >>> 0;
}

// sq: a solver square; look: rules.landmarks[...]; foreign(state): a tile of a secondary tileset; clear(x, y): dry ground
// the scenery doesn't hold; dry(x, y): no water there. Returns { x, y, body:Map tile → state, ring:Set, path, trail, start } or { why }.
function placeLandmark(sq, fx, look, foreign, clear, dry, seed){
  const { N, cell:C, per } = fx, { w, h, cells } = look, solid = [];
  cells.forEach((s, i) => { if (s !== null) solid.push([i % w, (i/w) | 0, s]); });
  const far = solid.filter(([, , s]) => foreign(s)), lane = v => Math.min(N - 2 - fx.pathWidth, Math.max(2, v*C));
  const near = sq.landmark.cell === undefined ? null : [(sq.landmark.cell % per)*C + 1, ((sq.landmark.cell/per) | 0)*C + 1];
  let best = null, shutIn = false;
  const top = look.offTop ? Mountain.VIEW : 0, [yA, yB, xA] = top ? [0, 0, Mountain.SIDE] : [EDGE, N - EDGE - h, EDGE];       // the rows out of the player's sight
  for (let y0 = yA; y0 <= yB; y0++) for (let x0 = xA; x0 + w <= N - xA; x0++){
    if (far.some(([x, y]) => x0 + x < SEAM || y0 + y < SEAM || x0 + x >= N - SEAM || y0 + y >= N - SEAM)) continue;
    let ok = true; for (let y = top || -1; y <= h && ok; y++) for (let x = -1; x <= w && ok; x++) ok = clear(x0 + x, y0 + y);
    if (!ok) continue;
    // a corridor keeps a tile off the look, dirt two
    const hits = (x, y, size, gap) => x < x0 + w + gap && x + size > x0 - gap && y < y0 + h + gap && y + size > y0 - gap;
    const blocked = (c, road) => { const cx = c % per, cy = (c/per) | 0; return road ? hits(lane(cx), lane(cy), fx.pathWidth, 2) || lane(cy) < top : hits(cx*C, cy*C, C, 1) || cy*C < top; };
    const plan = reroute(sq, per, blocked, (cx, cy) => [0, C - 1].every(j => [0, C - 1].every(i => dry(cx*C + i, cy*C + j)))); if (!plan) continue;
    const front = look.entry ? [x0 + look.entry[0], y0 - 1] : look.door ? [x0 + look.door[0], y0 + h] : [x0 + w/2, y0 + h/2];
    const away = Math.min(...[...plan.path, ...plan.trail].map(c => Math.abs((c % per)*C + 1 - front[0]) + Math.abs(((c/per) | 0)*C + 1 - front[1])));
    const score = away + plan.cost + (near ? 2*(Math.abs(near[0] - front[0]) + Math.abs(near[1] - front[1])) : 0) + (hash(seed, x0, y0) % 1000)/125;
    if (best && score >= best.score) continue;
    const at = stand(x0, y0, plan); if (at.start && !approach(at, corridors(plan), N, clear)){ shutIn = true; continue; }       // water may stand between the door and the way
    best = { score, at };
  }
  if (!best) return { why:`square (${sq.x}, ${sq.y}): ${shutIn ? "no way to its landmark's door" : `no place for its landmark (${sq.landmark.kind})`}` };
  return best.at;

  // the tiles the square's corridors take at least
  function corridors(plan){ const out = new Uint8Array(N*N); for (const c of [...plan.path, ...plan.trail]) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) out[(lane((c/per) | 0) + j)*N + lane(c % per) + i] = 1; return out; }
  function stand(X0, Y0, plan){
    const body = new Map(solid.map(([x, y, s]) => [(Y0 + y)*N + X0 + x, s])), ring = new Set();
    const add = (x, y) => { const c = y*N + x; if (!body.has(c)) ring.add(c); };
    if (look.ring === 'all'){ for (let y = top ? top + 1 : -1; y <= h; y++) for (let x = -1; x <= w; x++) add(X0 + x, Y0 + y); }
    else for (let x = 0; x < w; x++) add(X0 + x, Y0 + h);
    cells.forEach((s, i) => { if (s === null) add(X0 + i % w, Y0 + ((i/w) | 0)); });
    // the woods close in on a gate, so nothing opens up right behind or beside it
    const hold = new Set(); if (look.ring !== 'all') for (let y = -1; y < h; y++) for (const x of y < 0 ? Array.from({ length:w + 2 }, (_, i) => i - 1) : [-1, w]) hold.add((Y0 + y)*N + X0 + x);
    if (top) for (let c = 0; c < (top + 1)*N; c++) if (!body.has(c)) hold.add(c);                    // one row more: the lowest trees may thin out
    let start = null;
    if (look.entry) start = [X0 + look.entry[0], Y0 + look.entry[1] - 2];    // from above: two rows over the stairs
    else if (look.door){                                                     // the first open row below the door
      const sx = look.door[0] - (look.wide ? 0 : 1), free = y => [0, 1].every(i => y >= h || cells[y*w + sx + i] === null);
      let y = h; while (y - 1 > look.door[1] && free(y - 1)) y--;
      start = [X0 + sx, Y0 + y];
    }
    return { x:X0, y:Y0, body, ring, hold, start, path:plan.path, trail:plan.trail };
  }
}

// A look in open sea: its own tiles and one row round it lie on plain sea (sea(x, y)); its plain sea tiles are null, like grass on land.
function placeAtSea(sq, fx, look, foreign, sea, seed){
  const { N } = fx, { w, h, cells } = look, solid = [];
  cells.forEach((s, i) => { if (s !== null) solid.push([i % w, (i/w) | 0, s]); });
  let best = null;
  for (let y0 = EDGE; y0 + h <= N - EDGE; y0++) for (let x0 = EDGE; x0 + w <= N - EDGE; x0++){
    if (solid.some(([x, y, s]) => foreign(s) && (x0 + x < SEAM || y0 + y < SEAM || x0 + x >= N - SEAM || y0 + y >= N - SEAM))) continue;
    let ok = true; for (let y = -1; y <= h && ok; y++) for (let x = -1; x <= w && ok; x++) ok = sea(x0 + x, y0 + y);
    if (!ok) continue;
    const score = Math.abs(x0 + w/2 - N/2) + Math.abs(y0 + h/2 - N/2) + (hash(seed, x0, y0) % 1000)/125;
    if (!best || score < best.score) best = { score, x:x0, y:y0 };
  }
  if (!best) return { why:`square (${sq.x}, ${sq.y}): no open sea wide enough for its landmark (${sq.landmark.kind})` };
  return { x:best.x, y:best.y, body:new Map(solid.map(([x, y, s]) => [(best.y + y)*N + best.x + x, s])), ring:new Set(), hold:new Set(), start:null, path:sq.path, trail:sq.trail };
}

// The corridor on coarse cells, kept if nothing blocks it, else planned again: dirt openings joined to each other first,
// then each trail opening to what is there. Null when an opening can't be joined.
function reroute(sq, per, blocked, dry){
  const path = new Set(sq.path), trail = new Set(sq.trail);
  if (![...path].some(c => blocked(c, true)) && ![...trail].some(c => blocked(c, false))) return { path:[...path], trail:[...trail], cost:0 };
  if ((sq.crossings || []).length) return null;                            // a bridge stays where it is
  const xy = c => [c % per, (c/per) | 0], port = (s, t) => s === 'E' ? t*per + per - 1 : s === 'W' ? t*per : s === 'S' ? (per - 1)*per + t : t;
  const ports = Object.entries(sq.ports).map(([s, t]) => port(s, t)), roads = ports.filter(c => path.has(c)), trails = ports.filter(c => !path.has(c));
  const corner = (x, y) => (x < 2 || x > per - 3) && (y < 2 || y > per - 3);
  const net = { path:new Set(), trail:new Set() }; let cost = MOVED;
  const link = (from, goals, road) => {
    const D = new Map([[from, 0]]), prev = new Map(), open = [[0, from]], done = new Set();
    if (blocked(from, road)) return false;
    while (open.length){
      open.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const [d, c] = open.shift(); if (done.has(c)) continue; done.add(c);
      if (goals.has(c)){ cost += d; for (let k = c; k !== undefined; k = prev.get(k)) if (!net.path.has(k)) (road ? net.path : net.trail).add(k); return true; }
      const [x, y] = xy(c);
      for (const [dx, dy] of DIRS){ const X = x + dx, Y = y + dy, n = Y*per + X; if (X < 0 || Y < 0 || X >= per || Y >= per) continue;
        if (!goals.has(n) && (X < 1 || Y < 1 || X > per - 2 || Y > per - 2 || corner(X, Y))) continue;
        if (blocked(n, road) || !dry(X, Y) || (road && !(dry(X - 1 < 0 ? 0 : X - 1, Y) && dry(X, Y - 1 < 0 ? 0 : Y - 1)))) continue;
        const nd = d + (path.has(n) || trail.has(n) ? 1 : NEW_CELL); if (nd < (D.get(n) ?? Infinity)){ D.set(n, nd); prev.set(n, c); open.push([nd, n]); } }
    }
    return false;
  };
  for (const [i, c] of roads.entries()) if (i ? !link(c, new Set(net.path), true) : (net.path.add(c), blocked(c, true))) return null;
  for (const c of trails){ const all = new Set([...net.path, ...net.trail]); if (!all.size){ if (blocked(c, false)) return null; net.trail.add(c); continue; } if (!link(c, all, false)) return null; }
  return { path:[...net.path], trail:[...net.trail], cost };
}

// The trail from the door: a brush two tiles wide, by the shortest way to a corridor. Adds to reserved; false if there is none.
function approach(at, reserved, N, clear, wide = 2){
  const fits = (x, y) => { for (let j = 0; j < wide; j++) for (let i = 0; i < wide; i++){ const c = (y + j)*N + x + i; if (x + i < 1 || y + j < 1 || x + i > N - 2 || y + j > N - 2 || at.body.has(c) || at.hold.has(c) || !clear(x + i, y + j)) return false; } return true; };
  const brush = c => wide === 1 ? [c] : [c, c + 1, c + N, c + N + 1], from = at.start[1]*N + at.start[0], prev = new Map([[from, -1]]), todo = [from];
  if (!fits(...at.start)) return false;
  for (const c of todo){
    if (brush(c).some(k => reserved[k])){ for (let k = c; k !== -1; k = prev.get(k)) for (const b of brush(k)) reserved[b] = reserved[b] || 2; return true; }
    for (const [dx, dy] of DIRS){ const x = c % N + dx, y = ((c/N) | 0) + dy, n = y*N + x; if (!prev.has(n) && fits(x, y)){ prev.set(n, c); todo.push(n); } }
  }
  return false;
}

const api = { placeLandmark, placeAtSea, reroute, approach, hash };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldLandmark = api;
})(typeof self !== 'undefined' ? self : this);
