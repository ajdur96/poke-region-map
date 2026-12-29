// O8a sheer cliffs: a wall that stands straight up, after Route 47 of HeartGold and SoulSilver, where the real ground is steepest
// (owner, 2026-12-29: "Only on the steepest real ground"; "No stairs, only rock climb").
//
//   where    fromPlan.js marks the squares (`sheer`): the region's steepest land, where it mostly faces east, south or west
//   look     ground on top, a wall three tiles tall, a walkway two tiles deep, a wall down to the foot. The front steps up and down by one tile,
//            each step at least RUN tiles wide. It never faces north: there the top ends in General's own rim
//   tiles    engine/sheerCliffs, and General's for the top, its north rim and the wall's upper row. SEAM tiles off every edge of the square,
//            as for any tileset of its own
//   water    it stands right in the water where there is some (water.js), as cliffs over a river do; its foot has dry ground somewhere
//   climb    one line of holds from the ground to the walkway, another from there to the top, where a reward lies. No way leads over it, so
//            nobody needs Rock Climb to get on. Walkway and top lie at HIGH, so nobody steps on or off at their ends
//   ways     the square's trails go round it; where the player surfs, straight over the water beside it
(function (root){
'use strict';

const node = typeof module !== 'undefined' && module.exports, Landmark = node ? require('./landmark.js') : root.OverworldLandmark, { shapeAt } = node ? require('./water.js') : root.OverworldWater;
const { hash } = Landmark, DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const SEAM = 8, HIGH = 5;
const RUN = 3, WIDEST = 20, NARROWEST = 11;       // tiles
const GENERAL = { rim:105, rimW:104, rimE:106, top:113, face:124 };      // the parts that are General's own; the rest is engine/sheerCliffs, by name
const UPPER = 3, LEDGE = 2, LOWER = 3;            // rows of the upper wall, the walkway and the lower wall
const TOP = [4, 5, 6];                            // rows of ground on top where the front is furthest back
const SWING = 3;                                  // rows between the front's highest and lowest step
const DRAWS = 40;                                 // shapes drawn per width
const SHORE = 3;                                  // what a tile of wall at the water is worth against the length of the ways round it
const DAMP = 25;                                  // what it costs that the rim's end stands in water: General draws it on grass

// The front as a list of steps: per column how many rows further down it stands than at its furthest back
function front(w, seed){
  const out = []; let at = hash(seed, 1) % (SWING + 1), k = 2;
  while (out.length < w){
    let n = RUN + hash(seed, k++) % 4; if (w - out.length - n < RUN) n = w - out.length;
    for (let i = 0; i < n; i++) out.push(at);
    const up = at === 0 ? 1 : at === SWING ? -1 : hash(seed, k++) % 2 ? 1 : -1; at += up;
  }
  const low = Math.min(...out); return out.map(v => v - low);
}
// A cliff: { w, h, cells:[tile name or null], holds:{ lower, upper: columns that may carry holds }, foot, ledge, top: per column the first row of ground at the foot, of the walkway, of the upper wall }
function cliff(w, seed){
  const step = front(w, seed), deep = TOP[hash(seed, 0x70) % TOP.length], wall = step.map(s => deep + s), ledge = wall.map(y => y + UPPER), drop = ledge.map(y => y + LEDGE), foot = drop.map(y => y + LOWER), h = Math.max(...foot);
  const kind = (x, y) => x < 0 || x >= w || y < 0 || y >= foot[x] ? null : y < wall[x] ? 'top' : y < ledge[x] ? 'upper' : y < drop[x] ? 'ledge' : 'lower', cells = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){
    const k = kind(x, y), below = kind(x, y + 1), above = kind(x, y - 1), [west, east] = [kind(x - 1, y), kind(x + 1, y)], side = low => low(west) ? 'W' : low(east) ? 'E' : '';
    if (k === null) cells.push(null);
    else if (k === 'top') cells.push(y === 0 ? x === 0 ? 'rimW' : x === w - 1 ? 'rimE' : 'rim' : 'top' + side(o => o !== 'top'));
    else if (k === 'ledge'){ const s = side(o => o !== 'ledge'); cells.push((above === 'upper' ? 'back' : 'drop') + (s ? s + ((s === 'W' ? west : east) === 'upper' ? 'wall' : '') : hash(seed, x, y) % 3 ? 1 : 0)); }
    else { const s = side(o => k === 'upper' ? o !== 'upper' && o !== 'top' : o === null), n = (x*x*5 + x*3 + y*y*2 + y*x) % 3 === 1 ? 1 : 0; cells.push(k === 'upper' && above === 'top' ? 'face' + s : (below === null ? 'foot' : 'wall') + n + s); }
  }
  const straight = Array.from({ length:w }, (_, x) => x).filter(x => x > 0 && x < w - 1 && step[x - 1] === step[x] && step[x + 1] === step[x]);
  return { w, h, cells, foot, ledge, wall, straight };
}
// '_' and the sides (s, w, e) on which a tile of the cliff stands in water, for the waterline drawn there; the north rim is General's and has none
function afloat(c, k, x, y, wet){
  if (k.startsWith('rim')) return '';
  const open = (i, j) => (i < 0 || i >= c.w || j >= c.h || c.cells[j*c.w + i] === null) && wet(i, j), on = (open(x, y + 1) ? 's' : '') + (open(x - 1, y) ? 'w' : '') + (open(x + 1, y) ? 'e' : ''); return on && '_' + on;
}
// the holds of the two climbs, as [column, row, tile name]
const holds = (c, lower, upper) => [...rows(c.ledge[lower] + LEDGE, c.foot[lower]).map(y => [lower, y, y === c.foot[lower] - 1 ? 'footHolds' : 'wallHolds']), ...rows(c.wall[upper], c.ledge[upper]).map(y => [upper, y, y === c.wall[upper] ? 'faceHolds' : 'wallHolds'])];
const rows = (a, b) => Array.from({ length:b - a }, (_, i) => a + i);

// The ways of a square the player surfs over, planned again round the cliff: the openings joined on foot stay joined, and from each part of them to the next leads the
// shortest way straight over the water. null where there is none
function shores(sq, per, blocked){
  const wet = c => sq.water[c] === '1', xy = c => [c % per, (c/per) | 0], port = s => { const t = sq.ports[s]; return s === 'E' ? t*per + per - 1 : s === 'W' ? t*per : s === 'S' ? (per - 1)*per + t : t; };
  const free = c => { const [x, y] = xy(c); return !wet(c) && !blocked(c, false) && x > 0 && y > 0 && x < per - 1 && y < per - 1 && !((x < 2 || x > per - 3) && (y < 2 || y > per - 3)); };
  if (sq.path.some(c => blocked(c, true))) return null;
  // every cell walked to from an opening: cell -> [steps, the cell before it]
  const walk = c0 => { const from = new Map([[c0, [0, -1]]]), todo = [c0]; for (const c of todo){ const [x, y] = xy(c); for (const [dx, dy] of DIRS){ const X = x + dx, Y = y + dy, n = Y*per + X; if (X >= 0 && Y >= 0 && X < per && Y < per && !from.has(n) && (free(n) || ends.has(n))){ from.set(n, [from.get(c)[0] + 1, c]); todo.push(n); } } } return from; };
  const ends = new Set(Object.keys(sq.ports).map(port)), trail = new Set(), landings = [], lay = (from, c) => { for (; c !== -1; c = from.get(c)[1]) if (!sq.path.includes(c)) trail.add(c); }; let cost = 0;
  if ([...ends].some(c => blocked(c, false))) return null;
  const parts = sq.swim.map(sides => sides.map(port)), reached = parts.map(p => walk(p[0]));
  for (const [k, p] of parts.entries()) for (const c of p.slice(1)){ if (!reached[k].has(c)) return null; lay(reached[k], c); }
  for (let k = 1; k < parts.length; k++){ let best = null;
    for (let j = 0; j < k; j++) for (const [a, b] of [[j, k], [k, j]]) for (const [c, [n]] of reached[a]) for (const [dx, dy] of [[1, 0], [0, 1]]){ if (!free(c)) continue;
      let [x, y] = xy(c); const over = []; for (;;){ x += dx; y += dy; if (x >= per || y >= per || !wet(y*per + x) || blocked(y*per + x, false)) break; over.push(y*per + x); }
      const d = y*per + x; if (!over.length || x >= per || y >= per || !free(d) || !reached[b].has(d)) continue; const all = n + reached[b].get(d)[0] + over.length; if (!best || all < best.all) best = { all, a, b, c, d, over, dx }; }
    if (!best) return null; lay(reached[best.a], best.c); lay(reached[best.b], best.d); landings.push({ cell:best.c, side:best.dx ? 'E' : 'S' }, { cell:best.d, side:best.dx ? 'W' : 'N' }); cost += best.all; }
  return { path:[...sq.path], trail:[...trail], cost, landings };
}

// The cliff of square sq and the square's ways round it, or null: { x, y, look, body:Map tile → tile name, ring:Set, path, trail, start, holds }
function place(fx, sq, seed){
  const { N, per, cell:C } = fx, wet = (x, y) => x >= 0 && y >= 0 && x < N && y < N && !!sq.water && sq.water[((y/C) | 0)*per + ((x/C) | 0)] === '1', lane = v => Math.min(N - 2 - fx.pathWidth, Math.max(2, v*C));
  const all = [];
  for (let w = Math.min(WIDEST, N - 2*SEAM); w >= NARROWEST; w--) for (let n = 0; n < DRAWS; n++){
    const look = cliff(w, hash(seed, w, n)); for (let y = SEAM; y + look.h <= N - SEAM; y++) for (let x = SEAM; x + w <= N - SEAM; x++){ const s = stand(look, x, y); if (s) all.push(s); } }
  all.sort((a, b) => b.score - a.score);
  let tried = 0; for (const s of all){ if (tried++ > 400) break; const at = settle(s); if (at) return at; }
  return null;

  // the quick look: dry ground north of it and at a foot, and how much of it stands at the water
  function stand(look, X, Y){
    const { w, h } = look, shore = [];
    for (let x = -1; x <= w; x++) if (wet(X + x, Y - 1)) return null;
    const lower = look.straight.filter(x => [0, 1].every(j => !wet(X + x, Y + look.foot[x] + j) && !wet(X + x + 1, Y + look.foot[x] + j))); if (!lower.length) return null;
    for (let x = 0; x < w; x++) if (wet(X + x, Y + look.foot[x])) shore.push(x);
    let side = 0; for (let y = 0; y < h; y++){ if (y < look.foot[0] && wet(X - 1, Y + y)) side++; if (y < look.foot[w - 1] && wet(X + w, Y + y)) side++; }
    const damp = wet(X - 1, Y) + wet(X + w, Y);
    return { look, x:X, y:Y, lower, score:SHORE*(shore.length + side/2) + 1.5*w - DAMP*damp + (hash(seed, X, Y, w) % 1000)/200 };
  }
  function settle({ look, x:X, y:Y, lower }){
    const { w, h } = look, on = (x, y) => x >= X && x < X + w && y >= Y && y < Y + h && look.cells[(y - Y)*w + x - X] !== null, flood = (x, y) => wet(x, y) || on(x, y);
    // the water round it keeps shapes Emerald has, and no land is left a tile wide
    for (let y = Y - 2; y <= Y + h + 1; y++) for (let x = X - 2; x <= X + w + 1; x++){ if (on(x, y) || x < 0 || y < 0 || x >= N || y >= N) continue;
      if (wet(x, y)){ if (shapeAt(wet, x, y, on) === null) return null; continue; }
      if (near(x, y) && [[-1, 0], [0, -1]].some(([dx, dy]) => flood(x + dx, y + dy) && flood(x - dx, y - dy))) return null; }
    const hits = (x, y, size) => { for (let j = -1; j <= size; j++) for (let i = -1; i <= size; i++) if (on(x + i, y + j)) return true; return false; };
    const blocked = (c, road) => road ? hits(lane(c % per), lane((c/per) | 0), fx.pathWidth) : hits((c % per)*C, ((c/per) | 0)*C, C);
    const plan = sq.swim ? shores(sq, per, blocked) : Landmark.reroute(sq, per, blocked, (x, y) => !wet(x*C, y*C)); if (!plan) return null;
    if (!whole()) return null;
    const a = lower[hash(seed, 0xA1) % lower.length], uppers = look.straight.filter(x => Math.abs(x - a) >= 4); if (!uppers.length) return null; const b = uppers[hash(seed, 0xB1) % uppers.length];
    const body = new Map(), ring = new Set(), up = holds(look, a, b), at = (x, y) => (Y + y)*N + X + x;
    look.cells.forEach((k, c) => { if (k === null) return; const x = c % w, y = (c/w) | 0; body.set(at(x, y), k + afloat(look, k, x, y, (i, j) => wet(X + i, Y + j))); }); for (const [x, y, k] of up) body.set(at(x, y), k);
    for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) if (!on(X + x, Y + y) && near(X + x, Y + y) && !wet(X + x, Y + y)) ring.add(at(x, y));
    const prize = look.straight.filter(x => Math.abs(x - b) >= 2), px = prize.length ? prize[hash(seed, 0xC1) % prize.length] : b;
    return { x:X, y:Y, look, body, ring, hold:new Set(), path:plan.path, trail:plan.trail, ...(plan.landings ? { landings:plan.landings } : {}), start:[X + a, Y + look.foot[a]], about:{ x:X, y:Y, w, h, foot:[X + a, Y + look.foot[a]], ledge:[X + a, Y + look.ledge[a] + LEDGE - 1], up:[X + b, Y + look.wall[b] - 1], reward:[X + px, Y + 1 + (hash(seed, 0xC2) % 2)] } };

    function near(x, y){ for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (on(x + i, y + j)) return true; return false; }
    // water that hung together still does
    function whole(){
      const part = blocked => { const of = new Int16Array(N*N).fill(-1); let k = 0; for (let c0 = 0; c0 < N*N; c0++){ if (of[c0] >= 0 || !wet(c0 % N, (c0/N) | 0) || blocked(c0 % N, (c0/N) | 0)) continue; const todo = [c0]; of[c0] = k;
        for (const c of todo) for (const [dx, dy] of DIRS){ const x = c % N + dx, y = ((c/N) | 0) + dy, d = y*N + x; if (x >= 0 && y >= 0 && x < N && y < N && of[d] < 0 && wet(x, y) && !blocked(x, y)){ of[d] = k; todo.push(d); } } k++; } return k; };
      return part(on) === part(() => false);
    }
  }
}

const api = { place, cliff, holds, afloat, GENERAL, HIGH, SEAM, WIDEST, NARROWEST };
if (node) module.exports = api;
else root.OverworldSheer = api;
})(typeof self !== 'undefined' ? self : this);
