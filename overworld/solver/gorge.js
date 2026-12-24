// O8a raised bridges: a road or trail that crosses a river high up, from the top of one hill to the top of another, as on Routes 119
// and 120 (owner, 2026-12-24: "Yes to both" on where they go and how they look).
//
//   where   fromPlan.js marks the square: rocky, a way that already crosses water there, and not mostly built up. Trees and grass never decide it
//   hills   two hills of two tiers (relief.js) right against the banks, each with stairs up from its own side of the river
//   deck    Route 120's bridge between their tops, its shadow on the water two walls down; whoever surfs passes under it
//   ways    each side's openings lead to the foot of that side's stairs, dirt where the road is dirt
//
// A square without room for both hills keeps its flat bridge.
(function (root){
'use strict';

const node = typeof module !== 'undefined' && module.exports, Relief = node ? require('./relief.js') : root.OverworldRelief, { hash } = node ? require('./landmark.js') : root.OverworldLandmark;
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const WIDE = [12, 11, 10, 9, 8, 7], TALL = [12, 11, 10];         // sizes of a hill, tried from the largest
const SHAPES = 60, KEEP = 2;                                 // shapes drawn per size, and how many that fit are tried in the square
const ABOVE = 3, SPAN = 8;                                    // rows of a hill above the deck; the widest river
const SEAM = 8;                                              // tiles the bridge's own tileset keeps off every edge (landmark.js)

// Hills whose side on the river stands straight for the deck and a tile on both sides of it: [{ look, run:[first row, rows] }]
function hills(T, w, h, east, seed, legal, grass){
  const out = [], a = east ? w - 1 : 0, b = east ? w - 2 : 1, side = east ? 'E' : 'W', up = east ? 'upE' : 'upW';
  for (let n = 0; n < SHAPES && out.length < KEEP; n++){
    const look = Relief.hill(T, w, h, 2, hash(seed, w, h, n), legal, grass); if (!look) continue;
    let run = 0; for (let y = 0; y < h; y++){ run = look.cells[y*w + a] === T.cliff[side] && look.cells[y*w + b] === T.cliff[up] ? run + 1 : 0;
      if (run >= 4 && look.cells[(y - 1)*w + (east ? w - 3 : 2)] === T.cliff.top && look.cells[(y - 2)*w + (east ? w - 3 : 2)] === T.cliff.top && y - 3 === ABOVE - 1){ out.push({ look, row:y - 3 }); break; } }
  }
  return out;
}

// Where a bridge could run from hill to hill, best first (nearest the middle): { west, east, r }, the river's first and last column and the deck's first row.
// wet(x, y): a tile of water. Both banks run straight beside the smallest hill, with a row of ground above it, one below and a column behind
function spots(wet, N){
  const out = [], [w, h] = [WIDE[WIDE.length - 1], TALL[TALL.length - 1]];
  for (let r = SEAM; r + 4 < N - SEAM; r++) for (let west = Relief.ROOM + w + 1; west < N - Relief.ROOM - w; west++){
    if (!wet(west, r) || wet(west - 1, r)) continue; let east = west; while (east < N - 1 && wet(east + 1, r)) east++;
    if (east - west >= SPAN || east + w + 1 >= N - Relief.ROOM || r - ABOVE - 1 < 1 || r - ABOVE + h > N - 2) continue; let ok = true;
    for (let y = r - ABOVE - 1; y <= r - ABOVE + h && ok; y++){ for (let x = west; x <= east && ok; x++) ok = wet(x, y); for (let k = 1; k <= w + 1 && ok; k++) ok = !wet(west - k, y) && !wet(east + k, y); }
    for (let k = 1; k <= w && ok; k++) ok = !wet(west - k, r - ABOVE - 2) && !wet(east + k, r - ABOVE - 2);      // a south bank is drawn on the land below it, and no hill stands right under one
    if (ok) out.push({ west, east, r });
  }
  const off = o => Math.abs(o.west + o.east - N) + Math.abs(2*o.r - N); return out.sort((a, b) => off(a) - off(b) || a.r - b.r || a.west - b.west);
}
// sq: a square marked `raised`; water: its own view (water.js squareWater); clear(x, y): ground the scenery doesn't hold; done(at): tries the rest
// of the square with it. Returns the first that done() takes: { path, body, ring, starts, west, east, deck:Map tile → state, hill, at }, or null.
function raise(R, fx, sq, water, clear, legal, grass, seed, done = at => at){
  const { N, per, cell:C } = fx, T = R.relief, B = R.raised; if (!T || !B) return null;
  const lane = v => Math.min(N - 2 - fx.pathWidth, Math.max(2, v*C)), drawn = new Map(), shapes = (w, h, left) => { const k = `${w},${h},${left}`; if (!drawn.has(k)) drawn.set(k, hills(T, w, h, left, hash(seed, left ? 1 : 2), legal, grass)); return drawn.get(k); };
  for (const o of spots(water.wet, N)){ const res = over(o.west, o.east, o.r); if (res) return res; }
  return null;

  function over(west, east, r){
  const straight = y => water.wet(west, y) && !water.wet(west - 1, y) && water.wet(east, y) && !water.wet(east + 1, y);
  // where a hill may stand, given its look: its top left corner, or null
  const spot = ({ look, row }, left) => {
    const X = left ? west - look.w : east + 1, Y = r - 1 - row; if (X < Relief.ROOM || X + look.w > N - Relief.ROOM || Y < Relief.ROOM || Y + look.h > N - Relief.ROOM) return null;
    for (let y = -1; y <= look.h; y++){ if (!straight(Y + y)) return null;
      for (let x = left ? -1 : 0; x < look.w + (left ? 0 : 1); x++) if (water.wet(X + x, Y + y) || !clear(X + x, Y + y)) return null; }
    for (let x = 0; x < look.w; x++) if (water.wet(X + x, Y - 2)) return null;
    return { x:X, y:Y, look };
  };
  const choose = left => { const all = []; for (const h of TALL) for (const w of WIDE) for (const o of shapes(w, h, left)){ const at = spot(o, left); if (at) all.push(at); } return all; };
  const L = choose(true), E = L.length ? choose(false) : [];
  const all = []; for (const a of L) for (const b of E){ const at = join(a, b, west, east, r); if (at) all.push(at); }
  for (const at of all.sort((p, q) => p.gap - q.gap)){ const res = done(at); if (res) return res; }          // where the dirt gets nearest the stairs first
  return null; }

  function join(a, b, west, east, r){
    const body = new Map(), ring = new Set();
    for (const [h, left] of [[a, true], [b, false]]) for (let y = -1; y <= h.look.h; y++) for (let x = -1; x <= h.look.w; x++){
      const c = (h.y + y)*N + h.x + x, s = x >= 0 && y >= 0 && x < h.look.w && y < h.look.h ? h.look.cells[y*h.look.w + x] : null; if (water.wet(h.x + x, h.y + y)) continue;
      // the wall over the river has rock at its foot, not grass
      if (s !== null) body.set(c, s === T.cliff.E && left && x === h.look.w - 1 ? T.cliff.upE : s === T.cliff.W && !left && x === 0 ? T.cliff.upW : s); else ring.add(c); }
    const deck = new Map(), put = (x, y, s, to = deck) => to.set(y*N + x, s);
    for (const j of [0, 1]){ const d = B.deck[j], y = r + j;                      // d: end, over the wall, first, middle, last, over the wall, end
      put(west - 3, y, B.beside, body); put(west - 2, y, d[0], body); put(west - 1, y, d[1], body); put(east + 1, y, d[5], body); put(east + 2, y, d[6], body); put(east + 3, y, B.beside, body);
      for (let x = west; x <= east; x++){ put(x, y, x === west ? d[2] : x === east ? d[4] : d[3]); put(x, r + 3 + j, B.shadow[x === west ? 0 : x === east ? 2 : 1]); } }
    const at = (x, y) => { const c = y*N + x; return body.has(c) ? body.get(c) : deck.has(c) ? deck.get(c) : water.wet(x, y) ? water.under(x, y) : ring.has(c) ? grass : -1; };
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) for (const [d, dx, dy] of [[0, 1, 0], [1, 0, 1]]){ const s = at(x, y), t = at(x + dx, y + dy);
      if (s >= 0 && t >= 0 && (body.has(y*N + x) || deck.has(y*N + x) || body.has((y + dy)*N + x + dx) || deck.has((y + dy)*N + x + dx)) && !legal(d, s, t)) return null; }
    const roads = [[a, true], [b, false]].map(([h, left]) => road(h, left)); if (roads.some(w => !w)) return null;
    const top = h => [h.x + h.look.top[0], h.y + h.look.top[1]], foot = h => [h.x + h.look.door[0], h.y + h.look.door[1]];
    return { path:roads.flatMap(w => w.net), gap:roads[0].gap + roads[1].gap, body, ring, deck, starts:[a, b].map(h => [foot(h)[0], h.y + h.look.h]), west, east, hill:{ tiers:2, stairs:foot(a), top:top(b) },
      at:{ x:a.x, y:Math.min(a.y, b.y), w:b.x + b.look.w - a.x, h:Math.max(a.y + a.look.h, b.y + b.look.h) - Math.min(a.y, b.y), row:r } };

    // the dirt road of one side, on coarse cells: every road opening there to the cell nearest the foot of the stairs, or null. Trails are laid tile by tile (solver.js)
    function road(h, left){
      const hits = (x, y, n) => { for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) if (body.has((y + j)*N + x + i)) return true; return false; };
      const free = c => { const cx = c % per, x = lane(cx), y = lane((c/per) | 0); if (hits(x, y, fx.pathWidth)) return false;
        for (let j = -1; j <= fx.pathWidth; j++) for (let i = -1; i <= fx.pathWidth; i++) if (water.wet(x + i, y + j)) return false; return left ? cx*C < west : cx*C > east; };
      const port = (s, t) => s === 'E' ? t*per + per - 1 : s === 'W' ? t*per : s === 'S' ? (per - 1)*per + t : t, own = new Set(sq.path), net = new Set();
      const ends = Object.entries(sq.ports).map(([s, t]) => port(s, t)).filter(c => own.has(c) && (left ? (c % per)*C < west : (c % per)*C > east)); if (!ends.length) return { net:[], gap:0 };
      const rim = c => { const x = c % per, y = (c/per) | 0; return x < 1 || y < 1 || x > per - 2 || y > per - 2; };
      const link = (from, goal) => {
        const D = new Map([[from, 0]]), prev = new Map(), open = [[0, from]], done = new Set(); if (!free(from)) return null;
        while (open.length){ open.sort((p, q) => p[0] - q[0] || p[1] - q[1]); const [d, c] = open.shift(); if (done.has(c)) continue; done.add(c); if (goal && goal.has(c)){ for (let k = c; k !== undefined; k = prev.get(k)) net.add(k); return done; }
          for (const [dx, dy] of DIRS){ const X = c % per + dx, Y = ((c/per) | 0) + dy, n = Y*per + X; if (X < 0 || Y < 0 || X >= per || Y >= per || (rim(n) && !(goal && goal.has(n))) || !free(n)) continue;
            const nd = d + (own.has(n) ? 1 : 1.4); if (nd < (D.get(n) ?? Infinity)){ D.set(n, nd); prev.set(n, c); open.push([nd, n]); } } }
        return goal ? null : done; };
      const all = link(ends[0], null), foot = [h.x + h.look.door[0], h.y + h.look.h]; if (!all) return null;
      const away = c => Math.abs(lane(c % per) + 1 - foot[0]) + Math.abs(lane((c/per) | 0) - foot[1]), goal = [...all].sort((p, q) => away(p) - away(q) || p - q)[0]; if (!link(ends[0], new Set([goal]))) return null;
      for (const c of ends.slice(1)) if (!link(c, new Set(net))) return null;
      return { net:[...net], gap:away(goal) };
    }
  }
}

const api = { raise, spots };
if (node) module.exports = api;
else root.OverworldGorge = api;
})(typeof self !== 'undefined' ? self : this);
