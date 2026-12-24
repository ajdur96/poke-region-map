// D4: the floors of ruins drawn as FireRed's Tanoby chambers are (engine/tanobyChambers): stone walls one tile thick between small square rooms and long
// passages two tiles wide, a front of brick to the north. Settings: overworld/dungeonStyles.json. Browser-loadable (OverworldChambers).
//
//   plan      cells of two by two tiles with a wall's room between them. Square rooms are set apart first; passages that would rather run straight
//             fill the rest, one way from any cell to any other; then doors and a few more ways round
//   walls     what the plan leaves standing, drawn joint by joint: a strip of its top, which the player walks behind, over its face
//   slabs     on every floor but the lowest one room's floor gives way (ice.js); the floor below has a room right under it
//   ways      the first floor opens to the south; ladders join the floors
(function (root){
'use strict';

const Ice = typeof module !== 'undefined' && module.exports ? require('./ice.js') : root.OverworldIce;
const DRAWS = 600, PITCH = 3;                                // tiles from one wall to the next
const ANY = { has:() => true };

function rng(seed){ let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; }

function floor(L, style, k, seed, under){
  for (let n = 0; n < DRAWS; n++){ const f = draw(L, style, k, rng((seed + n*7919) >>> 0), (seed + n*7919) >>> 0, under); if (f){ f.draws = n + 1; return f; } }
  return null;
}

// under: the room, in cells, that has to lie below one that gives way on the floor above
function draw(L, style, k, r, seed, under){
  const first = k === 0, last = k === style.floors.length - 1, [W, H] = style.floors[k], int = (a, b) => a + Math.floor(r()*(b - a + 1)), no = why => { if (style.why) style.why(why); return null; };
  const cell = (x, y) => y*W + x, cells = W*H, room = new Int16Array(cells).fill(-1), rooms = [], pick = a => a[Math.floor(r()*a.length)];

  // rooms, a cell or more apart
  const put = (x, y, w, h, own = {}) => { rooms.push({ x, y, w, h, doors:[], ...own }); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) room[cell(x + i, y + j)] = rooms.length - 1; };
  const fits = (x, y, w, h) => rooms.every(o => x > o.x + o.w || o.x > x + w || y > o.y + o.h || o.y > y + h);
  if (under) put(under.x, under.y, under.w, under.h, { under:true });
  const next = last ? null : style.floors[k + 1];
  for (let t = 0; t < 200 && rooms.length < style.rooms[k]; t++){ const n = pick(style.roomCells), slabs = next && !rooms.some(o => o.slabs), x = int(0, (slabs ? Math.min(W, next[0]) : W) - n), y = int(slabs ? 1 : 0, (slabs ? Math.min(H, next[1]) : H) - n); if (fits(x, y, n, n)) put(x, y, n, n, slabs ? { slabs:true } : {}); }
  if (rooms.length < 3 || (next && !rooms.some(o => o.slabs))) return no('too few rooms');

  // open: the sides of a cell with no wall, E 1 and S 2
  const open = new Uint8Array(cells), STEP = [[1, 0], [-1, 0], [0, 1], [0, -1]], on = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const through = (x, y, i, j) => { const c = i < 0 || j < 0 ? cell(x + i, y + j) : cell(x, y); open[c] |= i ? 1 : 2; }, isOpen = (x, y, i, j) => (open[i < 0 || j < 0 ? cell(x + i, y + j) : cell(x, y)] & (i ? 1 : 2)) > 0;
  for (const o of rooms) for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++){ if (x < o.x + o.w - 1) through(x, y, 1, 0); if (y < o.y + o.h - 1) through(x, y, 0, 1); }
  // passages
  const part = new Int16Array(cells).fill(-1); let parts = 0;
  for (let c0 = 0; c0 < cells; c0++) if (room[c0] < 0 && part[c0] < 0){ part[c0] = parts; const way = [[c0, null]];
    while (way.length){ const at = pickTip(way), [c, from] = way[at], x = c % W, y = (c/W) | 0, free = STEP.filter(([i, j]) => on(x + i, y + j) && room[cell(x + i, y + j)] < 0 && part[cell(x + i, y + j)] < 0); if (!free.length){ way.splice(at, 1); continue; }
      const on1 = from && free.find(([i, j]) => i === from[0] && j === from[1]), s = on1 && r() < style.straight ? on1 : pick(free), n = cell(x + s[0], y + s[1]); through(x, y, ...s); part[n] = parts; way.push([n, s]); }
    parts++; }
  function pickTip(way){ return way.length - 1; }
  // doors: every room and every stretch of passages joined into one, a room by one or two doors, the one that gives way by a door from the south or the north
  const id = c => (room[c] >= 0 ? parts + room[c] : part[c]), join = Array.from({ length:parts + rooms.length }, (_, i) => i), top = v => (join[v] === v ? v : (join[v] = top(join[v]))), sides = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (const [i, j] of [[1, 0], [0, 1]]) if (on(x + i, y + j) && id(cell(x, y)) !== id(cell(x + i, y + j))) sides.push([x, y, i, j]);
  for (let i = sides.length - 1; i > 0; i--){ const j = int(0, i); [sides[i], sides[j]] = [sides[j], sides[i]]; }
  const roomsOf = ([x, y, i, j]) => [room[cell(x, y)], room[cell(x + i, y + j)]].filter(v => v >= 0).map(v => rooms[v]), door = s => { const [x, y, i, j] = s; through(x, y, i, j); join[top(id(cell(x, y)))] = top(id(cell(x + i, y + j))); for (const o of roomsOf(s)) o.doors.push(s); };
  for (const s of sides) if (top(id(cell(s[0], s[1]))) !== top(id(cell(s[0] + s[2], s[1] + s[3]))) && roomsOf(s).every(o => o.doors.length < (o.slabs ? 1 : 3))) door(s);
  if (new Set(join.map((_, i) => top(i))).size > 1) return no('rooms that stay apart');
  for (const s of sides) if (roomsOf(s).every(o => !o.slabs && o.doors.length < 2) && r() < style.moreDoors) door(s);
  // ways round: walls inside the passages taken out again
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (const [i, j] of [[1, 0], [0, 1]]) if (on(x + i, y + j) && room[cell(x, y)] < 0 && room[cell(x + i, y + j)] < 0 && !isOpen(x, y, i, j) && r() < style.loops) through(x, y, i, j);

  // tiles. Cell (x, y) lies at (3x + 1, 3y + 2), two by two; a wall across has its top on the row above its face
  const w = PITCH*W + 1, h = PITCH*H + 2, at = (x, y) => y*w + x, ids = new Uint16Array(w*h), T = L.tiles, blocked = new Uint8Array(w*h), wall = new Map(), dry = new Set();
  // the arms of each corner between cells, the outer walls' not among them
  const arm = (i, j) => { const o = {}; if (j > 0 && i > 0 && i < W && !isOpen(i - 1, j - 1, 1, 0)) o.N = 1; if (j < H && i > 0 && i < W && !isOpen(i - 1, j, 1, 0)) o.S = 1; if (i < W && j > 0 && j < H && !isOpen(i, j - 1, 0, 1)) o.E = 1; if (i > 0 && j > 0 && j < H && !isOpen(i - 1, j - 1, 0, 1)) o.W = 1; return o; };
  const name = o => ['E', 'N', 'S', 'W'].filter(d => o[d]).join(''), worn = v => (T.worn[v] && r() < style.worn ? pick(T.worn[v]) : v), set = (x, y, v, solid) => { ids[at(x, y)] = v; if (solid) blocked[at(x, y)] = 1; };
  const throws = new Set();                                   // what casts a shadow: every wall tile but the strips across
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++){ const o = arm(i, j), n = name(o), x = PITCH*i, y = PITCH*j; if (!n) continue;
    if (i > 0 && i < W && j > 0 && j < H){ wall.set(at(x, y), n); if (o.N || (o.S && !o.E)) throws.add(at(x, y)); wall.set(at(x, y + 1), o.S ? 'NS' : 'f' + (o.E && o.W ? '' : o.E ? 'E' : o.W ? 'W' : 'N')); throws.add(at(x, y + 1)); }
    if (o.S){ if (!j) wall.set(at(x, 2), 'NS'), throws.add(at(x, 2)); else wall.set(at(x, y + 2), 'NS'), throws.add(at(x, y + 2)); }
    if (o.N && j === H) wall.set(at(x, y), 'NS'), throws.add(at(x, y));
    if (o.E) for (const q of [1, 2]){ wall.set(at(x + q, y), 'EW'); wall.set(at(x + q, y + 1), 'f'); throws.add(at(x + q, y + 1)); } }
  const cap = L.caps[(seed >>> 3) % L.caps.length], foot = h - 1, stands = (x, y) => throws.has(at(x, y));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){
    if (x === 0 || x === w - 1){ set(x, y, y === 0 ? L.corner[x ? 1 : 0] : y === foot ? L.foot[x ? 2 : 0] : L.side[x ? 1 : 0], 1); continue; }
    if (y < 2){ const west = x === 1, east = x === w - 2, pillar = x % PITCH === 0; set(x, y, y ? (west ? L.bricks[0] : east ? L.bricks[2] : pillar ? cap.pillar : L.bricks[1]) : west ? cap.west : east ? cap.east : pillar ? cap.pillarTop : cap.mid, 1); continue; }
    if (y === foot){ set(x, y, x === 1 ? L.footWest : L.foot[1], 1); continue; }
    const v = wall.get(at(x, y));
    if (v && v[0] === 'f'){ set(x, y, worn(T['face' + v.slice(1)]), 1); continue; }
    if (v && /[NS]/.test(v)){ set(x, y, worn(T[v]), 1); continue; }
    const tl = x === 1 || stands(x - 1, y - 1) || stands(x, y - 1) || y === 2, tr = stands(x, y - 1) || y === 2, bl = x === 1 || stands(x - 1, y), s = (tl ? '0' : '') + (tr ? '1' : '') + (bl ? '2' : '');
    if (v){ const dark = bl; set(x, y, dark ? T[v + 'dark'] ?? T[v] : worn(T[v]), 0); continue; }
    if (y === 2){ set(x, y, x === 1 ? L.under[0] : x === w - 2 ? L.under[4] : L.under[x % PITCH === 0 ? 2 : x % PITCH === 1 ? 3 : 1], 0); continue; }
    if (x === 1){ set(x, y, L.floors['0123'], 0); continue; }
    set(x, y, L.floors[s] ?? L.floors[tl ? '0' : ''], 0); dry.add(at(x, y));
  }

  // ways: out at the foot of the first floor, ladders in cells far apart, never in the room that gives way
  const ways = {}, spots = []; for (let y = 1; y < H; y++) for (let x = 0; x < W; x++){ const c = at(PITCH*x + 2, PITCH*y + 3), o = rooms[room[cell(x, y)]]; if ((!o || (!o.slabs && !o.under)) && ids[c] === L.floors[''] ) spots.push(c); }
  if (first){ const x = PITCH*int(1, W - 2) + 2, c = at(x, foot - 1); if (wall.has(c)) return no('nowhere to come in'); ways.out = c; ids[c] = L.out; ids[c + w] = L.outLight; }
  else { if (!spots.length) return no('nowhere for a ladder'); ways.back = pick(spots); ids[ways.back] = L.up; }
  const start = ways.out ?? ways.back, dist = new Int32Array(w*h).fill(-1), todo = [start]; dist[start] = 0;
  for (const c of todo) for (const d of [1, -1, w, -w]) if (c + d >= 0 && c + d < w*h && !blocked[c + d] && dist[c + d] < 0){ dist[c + d] = dist[c] + 1; todo.push(c + d); }
  for (let c = 0; c < w*h; c++) if (!blocked[c] && dist[c] < 0) return no('ground cut off');
  const far = spots.filter(c => c !== start && dist[c] >= style.ladderSteps[k]).sort((a, b) => dist[b] - dist[a]); if (!far.length) return no('the way on too near');
  const goal = far[int(0, Math.min(3, far.length - 1))]; if (last) ways.end = goal; else { ways.on = goal; ids[goal] = L.down; }

  const f = { w, h, cells:Array.from(ids, (m, c) => (blocked[c] ? [m, 1, 0] : [m, 0, 3])), ways, bridges:[], lakes:[], ledges:[], rooms:rooms.map(({ x, y, w, h }) => [PITCH*x + 1, PITCH*y + 2, PITCH*(x + w) - 1, PITCH*(y + h)]), walked:todo.length, steps:dist[goal] };
  const slabs = rooms.find(o => o.slabs); if (slabs){ // only where its floor is bare: not in a wall's shadow nor under the strip of the wall to the south
    f.thinRoom = [PITCH*slabs.x + 2, PITCH*slabs.y + 3, PITCH*(slabs.x + slabs.w) - 1, PITCH*(slabs.y + slabs.h) - 1]; if (!Ice.thinIce(f, { low:L.floors[''], thin:L.thin, deep:2, legal:[ANY, ANY] }, (seed + 0x7418) >>> 0)) return no('slabs nobody gets back over'); f.under = { x:slabs.x, y:slabs.y, w:slabs.w, h:slabs.h }; }
  return f;
}

// goes down; a floor's room that gives way has one right below it
function floors(L, style, seed){ const out = []; for (let k = 0; k < style.floors.length; k++){ const f = floor(L, style, k, (seed + k*1009) >>> 0, k ? out[k - 1].under : null); if (!f) return null; out.push(f); } return out; }

const api = { floors, floor };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldChambers = api;
})(typeof self !== 'undefined' ? self : this);
