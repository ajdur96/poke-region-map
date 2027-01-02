// O8a towns: streets and buildings, laid out before the solver picks any tile. Petalburg City is the model.
//
//   streets    dirt, three tiles wide, square corners. The main street joins the square's openings; every other street
//              runs from a building's door to a street that is already there, straight or with one corner, or, where no house
//              fits so, back up beside its house with two. So a street
//              ends at a door or leaves the square, never in the middle of nowhere.
//   buildings  Emerald's own, cut whole (rules.buildings, tools/overworld/buildSolverRules.py), doors facing south, with a
//              ring of open ground around each.
//   doors      dirt runs right up to the door, except at one house in every GRASSY buildings, which keeps a tile of grass in
//              front: Petalburg City has dirt at 5 of its 6 doors. Which stretch of street may touch a building is read off the
//              pair rules (aprons): a gym takes a street three wide, a Pokémon Center one that runs past both its corners.
//   the edge   the Day Care stands at one edge of the square (edge in the rules), its fenced yard running off it. Woods close the ground beside it
//              (beside), so nobody gets to where the yard is seen to end
// Houses that don't fit are left out (at least one must); a square that can't hold the rest is refused with the reason.
(function (root){
'use strict';

const WIDE = 3, EDGE = 4, GAP = 2, GRASSY = 6;              // street width; tiles kept clear at the square's edge, and between buildings
const FAR = 9;                                  // the same for a building in a tileset of its own: the game draws the edge of a neighbouring map with the current map's tiles
const JOG = 4;                                  // a step in a street's outline costs as much as this many points of a layout's score
const TRIES = 24, MAX_STREET = 12, FROM_EDGE = 24;              // layouts tried; longest side street, and the longest from a building at the square's edge
const DROPS = [0, 2, 3, 4, 5, 6];               // how far a side street runs down before its corner
const LONG_DROPS = [...DROPS, 8, 10, 12, 14, 16, 18];

function hash(...vals){
  let h = 0x811c9dc5;
  for (const v of vals){ h = Math.imul(h ^ (v | 0), 0x01000193); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; }
  return h >>> 0;
}

// the main street: from each opening straight in, then along to the hub
function mainStreet(sq, N, C){
  const lane = v => Math.min(N - 2 - WIDE, Math.max(2, v*C)), p = sq.ports, mid = [sq.junction ? lane(sq.junction[0]) : null, sq.junction ? lane(sq.junction[1]) : null];
  const hx = p.N !== undefined ? lane(p.N) : p.S !== undefined ? lane(p.S) : mid[0] ?? lane(4);
  const hy = p.W !== undefined ? lane(p.W) : p.E !== undefined ? lane(p.E) : mid[1] ?? lane(4);
  const strips = [], strip = (x0, y0, x1, y1) => strips.push([Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1) + WIDE - 1, Math.max(y0, y1) + WIDE - 1]);
  for (const [side, t] of Object.entries(p)){
    const a = lane(t);
    if (side === 'N'){ strip(a, 0, a, hy); strip(a, hy, hx, hy); }
    if (side === 'S'){ strip(a, hy, a, N - WIDE); strip(a, hy, hx, hy); }
    if (side === 'W'){ strip(0, a, hx, a); strip(hx, a, hx, hy); }
    if (side === 'E'){ strip(hx, a, N - WIDE, a); strip(hx, a, hx, hy); }
  }
  return strips;
}
const cellsOf = (strips, N) => { const s = new Set(); for (const [x0, y0, x1, y1] of strips) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) s.add(y*N + x); return s; };

// close strips of grass one or two tiles wide between two streets
function close(road, N){
  const has = (x, y) => x >= 0 && y >= 0 && x < N && y < N && road.has(y*N + x);
  for (let grew = true; grew;){ grew = false;
    for (const c of [...road]){ const x = c % N, y = (c/N) | 0;
      for (const [dx, dy] of [[1, 0], [0, 1]]){ if (has(x + dx, y + dy)) continue;
        const n = has(x + 2*dx, y + 2*dy) ? 1 : has(x + 3*dx, y + 3*dy) ? 2 : 0;
        for (let k = 1; k <= n; k++){ road.add((y + k*dy)*N + x + k*dx); grew = true; } } } }
  return road;
}
// no strip of grass one or two tiles wide between two streets, and every street three wide
// a Set of tiles as a list of ones, which answers has() faster: layTown asks it thousands of times for each street it tries
class Ground { constructor(road, N){ this.on = new Uint8Array(N*N); for (const c of road) this.on[c] = 1; } has(c){ return this.on[c] === 1; }
  tidy(N){ const { on } = this; for (let y = 0, c = 0; y < N; y++) for (let x = 0; x < N; x++, c++){ if (!on[c]) continue;
    if (!(x + 1 < N && on[c + 1]) && ((x + 2 < N && on[c + 2]) || (x + 3 < N && on[c + 3]))) return false; if (on[c + N] !== 1 && (on[c + 2*N] === 1 || on[c + 3*N] === 1)) return false; } return true; }
  // steps of one or two tiles in the streets' outline, where two streets meet a little out of line
  jogs(N){ const { on } = this, has = (x, y) => x >= 0 && y >= 0 && x < N && y < N && on[y*N + x] === 1; let n = 0;
    for (let y = 0, c = 0; y < N; y++) for (let x = 0; x < N; x++, c++){ if (!on[c]) continue; for (const [ox, oy, ax, ay] of SIDES){ if (has(x + ox, y + oy)) continue; const rim = k => has(x + ax*k, y + ay*k) && !has(x + ax*k + ox, y + ay*k + oy); if (!rim(-1) && !(rim(1) && rim(2))) n++; } } return n; } }
const SIDES = [[0, -1, 1, 0], [0, 1, 1, 0], [-1, 0, 0, 1], [1, 0, 0, 1]];
function tidy(road, N){
  const has = (x, y) => x >= 0 && y >= 0 && x < N && y < N && road.has(y*N + x);
  for (const c of road){ const x = c % N, y = (c/N) | 0;
    for (const [dx, dy] of [[1, 0], [0, 1]]) if (!has(x + dx, y + dy) && (has(x + 2*dx, y + 2*dy) || has(x + 3*dx, y + 3*dy))) return false; }
  return true;
}

// the tile a street's top edge shows, by whether the street goes on to the left and right
const topEdge = (kit, left, right) => left ? right ? kit.top.mid : kit.top.right : right ? kit.top.left : null;
// may this street touch the building's front? (every tile of it under the building fits the tile above)
function touches(kit, b, road, N){
  const has = (x, y) => x < 0 || y < 0 || x >= N || y >= N ? false : road.has(y*N + x), y = b.y + b.h;
  for (let i = 0; i < b.w; i++){ const x = b.x + i; if (!has(x, y)) continue;
    const t = topEdge(kit, has(x - 1, y), has(x + 1, y)); const over = kit[b.id].cells[(b.h - 1)*b.w + i]; if (t === null || over === null || !kit.under(over, t)) return false; }
  return has(b.door[0], y);
}
// the narrowest stretches of street, as columns from the building's left, that may touch it with the door above them
function aprons(kit, id){
  const b = kit[id], out = [], y = b.h, N = 64, at = { id, x:16, y:0, w:b.w, h:b.h, door:[16 + b.door[0], y - 1] };
  for (let w = WIDE; w <= b.w + 2; w++){ for (let a = -2; a + w <= b.w + 2; a++){
    const road = new Set(); for (let i = 0; i < w; i++) for (let j = 0; j < WIDE; j++) road.add((y + j)*N + 16 + a + i);
    if (touches(kit, at, road, N)) out.push([a, w]); }
    if (out.length) break; }
  return out;
}

// sq: { ports, junction, town:{ buildings:[ids] } }; kit: rules.buildings with top (the street's top edge states) and
// under(state, below); clear(x, y): dry ground nothing else holds.
// Returns { road:Set, buildings:[{ id, x, y, w, h, door:[x, y] }] } or { why }.
function layTown(sq, N, C, kit, clear, seed){
  const main = close(cellsOf(mainStreet(sq, N, C), N), N), ports = Object.keys(sq.ports).length;
  let why = '', most = null;
  // the same ground is asked for thousands of times: once a tile, and whole stretches by how many of their tiles are taken
  const asked = new Int8Array(N*N), open = c => (asked[c] || (asked[c] = clear(c % N, (c/N) | 0) ? 1 : -1)) > 0;
  const taken = road => { const t = new Int32Array((N + 1)*(N + 1)); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) t[(y + 1)*(N + 1) + x + 1] = t[y*(N + 1) + x + 1] + t[(y + 1)*(N + 1) + x] - t[y*(N + 1) + x] + (road.has(y*N + x) || !open(y*N + x) ? 1 : 0); return t; };
  const houses = sq.town.buildings.map((id, k) => id === 'house' ? k : -1).filter(k => k >= 0);
  const grassy = new Set(houses.sort((a, b) => hash(seed, a, 0x6A) - hash(seed, b, 0x6A)).slice(0, Math.round(sq.town.buildings.length/GRASSY)));
  // the second half, for a town with no house yet: there a street may also run back up beside its house to one above
  for (let t = 0; t < (most ? TRIES : 2*TRIES); t++){
    let road = new Set(main); const built = []; let ok = true, yard = null;             // yard: the building at the square's edge
    for (const [k, id] of sq.town.buildings.entries()){
      const b = kit[id]; if (!b) throw new Error(`town: no building "${id}" in the rule set`);
      const [dx, dy] = b.door, gap = grassy.has(k) ? 1 : 0, here = new Ground(road, N), was = here.jogs(N), fronts = gap ? [[dx - 1, WIDE]] : aprons(kit, id); let best = null;
      const margin = b.far ? FAR : EDGE, t0 = taken(road), free = (x0, y0, x1, y1) => t0[(y1 + 1)*(N + 1) + x1 + 1] - t0[y0*(N + 1) + x1 + 1] - t0[(y1 + 1)*(N + 1) + x0] + t0[y0*(N + 1) + x0] === 0;
      const [xs, ys] = [[b.edge === 'W' ? 0 : b.edge === 'E' ? N - b.w : margin, b.edge === 'W' ? 0 : N - (b.edge === 'E' ? 0 : margin) - b.w], [b.edge === 'N' ? 0 : margin, b.edge === 'N' ? 0 : Math.min(N - margin - b.h, N - EDGE + 1 - b.h - gap - WIDE)]];
      for (let y = ys[0]; y <= ys[1]; y++) for (let x = xs[0]; x <= xs[1]; x++){
        if (!free(Math.max(x - 1, b.edge ? 1 : 0), Math.max(y - 1, b.edge ? 1 : 0), Math.min(x + b.w, b.edge ? N - 2 : N), y + b.h - 1 + gap)) continue;
        if (b.edge ? crowds({ x, y, w:b.w, h:b.h, edge:b.edge }, road, N) : yard && nextTo(yard, x - 1, y - 1, x + b.w, y + b.h + gap)) continue;
        if (built.some(o => x < o.x + o.w + GAP && o.x < x + b.w + GAP && y < o.y + o.h + GAP + 1 && o.y < y + b.h + GAP + 1)) continue;
        const sy = y + dy + 1 + gap, jitter = (hash(seed, t, k, x, y) % 1000)/1000;
        for (const [from, wide] of fronts) for (const [strips, len] of frontStreets(here, N, x + from, sy, wide, t >= TRIES || (b.edge && b.edge !== 'N'), b.edge ? FROM_EDGE : MAX_STREET)){
          const add = cellsOf(strips, N), score = len*0.5 + jitter*9 + Math.abs(x + b.w/2 - N/2)*0.1 + Math.abs(y + b.h/2 - N/2)*0.1;
          if (best && score - JOG*was >= best.score) continue;
          if ([...add].some(c => !road.has(c) && !open(c))) continue;
          const mine = b.edge ? { x, y, w:b.w, h:b.h, edge:b.edge } : yard; if (mine && crowds(mine, add, N)) continue;
          if ([...built, { x, y, w:b.w, h:b.h + gap }].some(o => [...add].some(c => { const X = c % N, Y = (c/N) | 0; return X >= o.x - (o.h === b.h + gap && o.x === x && o.y === y ? 0 : 1) && X < o.x + o.w + 1 && Y >= o.y - 1 && Y < o.y + o.h; }))) continue;
          const all = new Ground([], N); all.on.set(here.on); for (const c of add) all.on[c] = 1; if (!all.tidy(N)) continue;
          const me = { id, x, y, w:b.w, h:b.h, door:[x + dx, y + dy], front:gap ? 'grass' : 'dirt', ...(b.edge ? { edge:b.edge } : {}) };
          if (![...built, me].every(o => o.front === 'grass' || touches(kit, o, all, N))) continue;
          const total = score + JOG*(all.jogs(N) - was); if (best && total >= best.score) continue;
          best = { score:total, add, b:me };
        }
      }
      if (!best && (id === 'house' || id === 'bikeShop')) continue;          // without room for it a house serves as the bike shop (bikeShop.js)
      if (!best){ ok = false; why = `no place for the ${id}`; break; }
      road = new Set([...road, ...best.add]); built.push(best.b); if (b.edge) yard = best.b;
    }
    if (!ok) continue;
    // a square with one opening: its main street must end at a door too
    if (ports < 2 && !trimEnd(road, built, N, sq, C)){ why = 'the main street ends at no door'; continue; }
    // towards a grass trail the street stops at the last door or side street; the way on to the opening is grass
    const before = new Set(road); for (let k = 0; k < 3; k++) for (const s of sq.quiet || []) trimEdge(road, built, N, sq.ports[s], s, C);
    if ((sq.quiet || []).length) trimStubs(road, built, N);
    const grass = new Set([...before].filter(c => !road.has(c)));
    if (grass.size && !(road.size && tidy(road, N) && built.every(o => o.front === 'grass' ? road.has((o.door[1] + 2)*N + o.door[0]) : touches(kit, o, road, N)))){ why = 'a street that ends at a door'; continue; }
    if (built.length === sq.town.buildings.length) return { road, grass, buildings:built };
    if (built.some(b => b.id === 'house') && (!most || built.length > most.buildings.length)) most = { road, grass, buildings:built };
    why = 'no place for a house';
  }
  if (most) return most;
  return { why:`square (${sq.x}, ${sq.y}): ${why}` };
}
// how far a building would stand from the nearest one, past the gap every two keep
function next(built, x, y, b){
  let near = built.length ? Infinity : 0;
  for (const o of built) near = Math.min(near, Math.max(0, o.x - x - b.w - GAP, x - o.x - o.w - GAP) + Math.max(0, o.y - y - b.h - GAP, y - o.y - o.h - GAP));
  return near;
}
// ways from the stretch of street in front of a building (wide tiles from sx) to a street
function frontStreets(road, N, sx, sy, wide, up = false, far = MAX_STREET){
  if (wide === WIDE) return sideStreets(road, N, sx, sy, up, far);
  const has = (x, y) => x >= 0 && y >= 0 && x < N && y < N && road.has(y*N + x), out = [];
  const row = y => Array.from({ length:wide }, (_, i) => has(sx + i, y));
  // straight down onto a street that runs under all of it
  for (let d = 0; d <= MAX_STREET; d++){ const r = row(sy + d); if (!r.some(Boolean)) continue; if (r.every(Boolean)) out.push([d ? [[sx, sy, sx + wide - 1, sy + d - 1]] : [], d]); break; }
  // or a stretch of its own, joined to a street at its side or by a side street from either end
  const front = [sx, sy, sx + wide - 1, sy + WIDE - 1]; for (let j = 0; j < WIDE; j++) if (row(sy + j).some(Boolean)) return out;
  for (const x of [sx - 1, sx + wide]) if ([0, 1, 2].every(j => has(x, sy + j))) out.push([[front], 1]);
  for (const x of [sx, sx + wide - WIDE]) for (const [strips, len] of sideStreets(road, N, x, sy)) if (len) out.push([[front, ...strips], len]);
  return out;
}
// The ground round a building at the square's edge where only woods stand: 1 where they are closed, 2 where the trees take what they need, 0 elsewhere.
//   at each end of the fence the last tree stands a tile lower, its top beside the fence
//   off the top      everything to both sides, down to the fence
//   off a side       the yard's other three sides, and by that edge all from which the map's end could be seen with the yard: TALL rows above and below, AWAY columns
const TALL = 5, AWAY = 7;
function beside(b, x, y){
  const X = x - b.x, Y = y - b.y, { w, h, edge } = b; if (X >= 0 && X < w && Y >= 0 && Y < h && !(edge !== 'N' && Y === h - 1 && (edge === 'W' ? X < AWAY : X >= w - AWAY))) return 0;
  const end = d => (Y > h + 1 || d > 2 ? 0 : d === 1 ? Y === h - 1 || Y === h + 1 ? 2 : 1 : Y >= h ? 2 : 1), out = X < 0 ? -X : X >= w ? X - w + 1 : 0;      // d: how far past the fence's end
  if (edge === 'N') return out && (Y < h || out < 3) ? out > 2 ? 1 : end(out) : 0;
  const deep = edge === 'W' ? X : w - 1 - X, past = deep - w + 1;      // deep: from the map's edge inward; past: beyond the piece's other end
  if (deep < AWAY && Y >= -TALL && Y <= h - 1 + TALL) return Y === h - 1 ? 2 : 1;
  if (past > 0) return Y >= 0 && past < 3 && !(past === 2 && Y < h - 1) ? end(past) : Y === -1 && past === 1 ? 1 : 0;
  return Y === -1 ? 1 : 0;
}
// does a street run into those woods, or, where they end beside open ground, next to them?
const crowds = (b, road, N) => { const d = b.edge === 'N' ? 0 : 1; for (const c of road) if (nextTo(b, c % N - d, ((c/N) | 0) - d, c % N + d, ((c/N) | 0) + d)) return true; return false; };
const nextTo = (b, x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (beside(b, x, y)) return true; return false; };
// ways from a door's street end (three wide, top-left sx, sy) to a street: straight down, or down and across; with up, also
// across and back up beside the building, and from a building at the square's edge (far) from there across again
function sideStreets(road, N, sx, sy, up = false, far = MAX_STREET){
  const out = [], full = (x, y, w, h) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (!road.has((y + j)*N + x + i)) return false; return true; };
  const any = (x, y, w, h) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (road.has((y + j)*N + x + i)) return true; return false; };
  for (let d = 0; d <= far && sy + d < N - 1; d++) if (any(sx, sy + d, WIDE, 1)){ if (full(sx, sy + d, WIDE, 1)) out.push([d ? [[sx, sy, sx + WIDE - 1, sy + d - 1]] : [], d]); break; }
  for (const d of far > MAX_STREET ? LONG_DROPS : DROPS){
    if (sy + d + WIDE > N - EDGE || any(sx, sy, WIDE, d + WIDE)) break;
    for (const dir of [-1, 1]) for (let k = 1; k <= MAX_STREET; k++){
      const x = dir > 0 ? sx + WIDE - 1 + k : sx - k; if (x < 1 || x > N - 2) break;
      if (!any(x, sy + d, 1, WIDE)) continue;
      if (full(x, sy + d, 1, WIDE)) out.push([[[sx, sy, sx + WIDE - 1, sy + d + WIDE - 1], [Math.min(sx, x), sy + d, Math.max(sx + WIDE - 1, x), sy + d + WIDE - 1]], d + k]);
      break;
    }
  }
  // from a building at the square's edge (far) first down past the trees at its fence's end
  for (const d of !up ? [] : far > MAX_STREET ? [0, 3, 4, 5] : [0]){ const low = sy + d; if (low + WIDE > N - EDGE || any(sx, sy, WIDE, d + WIDE)) break;
    for (const dir of [-1, 1]) for (let k = WIDE + 1; k <= far; k++){
      const x = sx + dir*k; if (x < 1 || x + WIDE > N - 1 || any(x, low, WIDE, WIDE)) break;
      let y = low - 1; while (y > 0 && low - y <= far && !any(x, y, WIDE, 1)) y--;
      const foot = [[Math.min(sx, x), low, Math.max(sx, x) + WIDE - 1, low + WIDE - 1], ...(d ? [[sx, sy, sx + WIDE - 1, low - 1]] : [])];
      if (full(x, y, WIDE, 1)) out.push([[...foot, [x, y + 1, x + WIDE - 1, low - 1]], d + k + low - y]);
      // and on across to a street that ends short of there
      if (far > MAX_STREET) for (const on of [-1, 1]) for (let top = low - WIDE - 1; top > y; top--) for (let j = 1; j <= MAX_STREET; j++){
        const X = on > 0 ? x + WIDE - 1 + j : x - j; if (X < 1 || X > N - 2) break; if (!any(X, top, 1, WIDE)) continue;
        if (full(X, top, 1, WIDE)) out.push([[...foot, [x, top, x + WIDE - 1, low - 1], [Math.min(x, X), top, Math.max(x + WIDE - 1, X), top + WIDE - 1]], d + k + low - top + j]); break; }
    } }
  return out;
}
// a square with one way in: its main street stops at the last side street or door it serves. False when it serves none.
function trimEnd(road, built, N, sq, C){
  const [side, t] = Object.entries(sq.ports)[0], a = Math.min(N - 2 - WIDE, Math.max(2, t*C)), down = side === 'N' || side === 'S';
  const line = k => { const j = side === 'N' || side === 'W' ? k : N - 1 - k; return Array.from({ length:WIDE }, (_, i) => down ? [a + i, j] : [j, a + i]); };
  const has = ([x, y]) => road.has(y*N + x);
  let k = 0; while (k < N && line(k).every(has)) k++;
  for (k--; k > EDGE; k--){
    const cells = line(k), [i, j] = down ? [1, 0] : [0, 1];
    if (has([cells[0][0] - i, cells[0][1] - j]) || has([cells[2][0] + i, cells[2][1] + j])) return true;      // a side street joins here
    const [x, y] = line(k)[0]; if (!down && built.some(b => Math.abs(b.door[0] - x) <= 1 && y - b.door[1] === (b.front === 'grass' ? 2 : 1))) return true;
    for (const [X, Y] of cells) road.delete(Y*N + X);
  }
  return false;
}

// a tile of street that a building's door needs: it lies in front of it
const serves = (built, [x, y]) => built.some(b => x >= b.x - 1 && x <= b.x + b.w && y > b.door[1] && y - b.door[1] <= ({ grass:4, paving:7 }[b.front] || 3));
// what is left of a street that turned a corner towards such an opening: a dead end with no door goes too
// keep(c): a tile where a street may end
function trimStubs(road, built, N, keep = () => false){
  const has = (x, y) => road.has(y*N + x);
  for (let cut = true; cut;){ cut = false;
    for (const c of [...road]){ const x = c % N, y = (c/N) | 0;
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]){
        const [i, j] = dy ? [1, 0] : [0, 1], line = Array.from({ length:WIDE }, (_, k) => [x + i*k, y + j*k]);
        if (line.some(([X, Y]) => X < 1 || Y < 1 || X > N - 2 || Y > N - 2 || !has(X, Y) || has(X + dx, Y + dy))) continue;      // an end, inside the square
        if (has(x - i, y - j) || has(x + i*WIDE, y + j*WIDE)) continue;                                                  // as wide as one street
        if (line.some(([X, Y]) => keep(Y*N + X)) || !line.every(([X, Y]) => [1, 2, 3].every(k => has(X - dx*k, Y - dy*k))) || line.some(p => serves(built, p))) continue;
        for (const [X, Y] of line) road.delete(Y*N + X); cut = true; } } }
}
// the street running in from this opening, taken back from the edge to where something joins it
function trimEdge(road, built, N, t, side, C){
  const a = Math.min(N - 2 - WIDE, Math.max(2, t*C)), down = side === 'N' || side === 'S', has = ([x, y]) => road.has(y*N + x);
  const line = k => { const j = side === 'N' || side === 'W' ? k : N - 1 - k; return Array.from({ length:WIDE }, (_, i) => down ? [a + i, j] : [j, a + i]); };
  const [i, j] = down ? [1, 0] : [0, 1];
  let k = 0; while (k < N && !line(k).every(has)) k++;
  for (; k < N && line(k).every(has); k++){
    const cells = line(k); if (has([cells[0][0] - i, cells[0][1] - j]) || has([cells[2][0] + i, cells[2][1] + j])) return;
    if (cells.some(p => serves(built, p))) return;
    for (const [x, y] of cells) road.delete(y*N + x);
  }
}

const api = { layTown, beside, mainStreet, close, tidy, touches, aprons, next, trimStubs, hash, WIDE, GAP, GRASSY };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldTown = api;
})(typeof self !== 'undefined' ? self : this);
