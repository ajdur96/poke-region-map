// D4: floors of a power plant drawn as Emerald's New Mauville is (engine/newMauville): lit rooms in the dark, joined by narrow corridors, with coloured bars across them that floor buttons open and shut.
// Settings: overworld/dungeonStyles.json. Browser-loadable (OverworldMauville).
//
//   ground    columns of rooms side by side, each column a stack: two rooms share a wall one tile thick with a doorway in it, or lie apart with a passage between them. Corridors two tiles high run
//             west to east across the gap between two columns, and those alone get bars, as in Emerald
//   walls     drawn from the plan of the ground alone (roleOf): the cap of a room's north wall and its face stand above it, the south wall's cap lies over the last row of floor
//   buttons   a blue button opens the blue bars and shuts the green ones, a green button does the reverse, on all floors at once (switches.js picks where they go)
//   ways      in and out by the open stairs in the north wall of the first floor, as in Emerald; framed stairs join the floors
(function (root){
'use strict';
const Switches = typeof module !== 'undefined' && module.exports ? require('./switches.js') : root.OverworldSwitches;

const DRAWS = 4000;
const STEP = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function rng(seed){ let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; }

// What a tile is, by the ground round it: f(dx, dy) says whether that is floor. Null where Emerald shows no such place
function roleOf(f){
  const N = f(0, -1), S = f(0, 1), E = f(1, 0), W = f(-1, 0), NE = f(1, -1), NW = f(-1, -1), SE = f(1, 1), SW = f(-1, 1), S2 = f(0, 2), side = (e, w) => (e && w ? 'thin' : e ? 'west' : w ? 'east' : '');
  if (!f(0, 0)){
    if (N && S) return E && W ? null : `wall ${side(E || SE && !NE, W || SW && !NW)}`.trim();                                   // one tile thick, between two rooms
    if (N) return f(0, 2) ? null : `foot ${side(E || SE, W || SW)}`.trim();                             // under a room's last row
    if (S) return !E && NE && !SE || !W && NW && !SW ? null : `face ${side(E || NE, W || NW)}`.trim();
    if (S2) return f(0, -1) || !E && NE || !W && NW ? null : !E && !W && (SE || SW) ? (SE && SW ? null : `cap over ${side(SE, SW)}`) : `cap ${side(E, W)}`.trim();
    if (E || W){ if (E && !SE || W && !SW){ if (E && W) return SE || SW ? null : 'thin low'; return f(E ? 1 : -1, 2) ? `${side(E, W)} joined` : `${side(E, W)} low`; } return `side ${side(E, W)}`; }
    if (SE || SW) return `side ${side(SE, SW)}`;
    if (NE || NW) return NE && NW || f(1, 2) || f(-1, 2) ? null : `corner ${side(NE, NW)}`;
    if (f(1, 2) || f(-1, 2)) return f(0, 3) && !(f(1, 2) && f(-1, 2)) ? `top ${side(f(1, 2), f(-1, 2))} joined` : `top ${side(f(1, 2), f(-1, 2))}`;
    return 'black';
  }
  if (!S){          // the south wall's cap lies over it
    if (!N || W && SW && !S2 && !NW || !W && SW) return null;
    if (!W) return S2 && f(-1, 2) ? 'lip dark joined' : 'lip dark';
    if (SE && SW) return S2 ? null : 'lip post'; const e = SE || !S2 && f(1, 2) && !f(0, 2), w = SW || !S2 && f(-1, 2);
    if (e && w) return S2 ? null : 'lip post'; if (e) return S2 ? 'lip end' : 'lip side end'; if (w) return S2 ? 'lip start' : 'lip side start'; return 'lip';
  }
  if (!N) return !W ? 'floor shade corner' : SW ? NW ? 'floor shade start' : 'floor shade' : null;
  if (!W) return 'floor dark';
  if (!NW) return SW ? 'floor corner' : null;
  return SW ? 'floor' : 'floor notch';
}

function floor(L, style, k, seed){
  for (let n = 0; n < DRAWS; n++){ const f = draw(L, style, k, rng((seed + n*7919) >>> 0)); if (f){ f.draws = n + 1; return f; } }
  return null;
}

// The ground: columns of rooms and what joins them. -> { ground, corridors, rooms }
function plan(w, h, style, r, no){
  const int = (a, b) => a + Math.floor(r()*(b - a + 1)), pick = a => a[Math.floor(r()*a.length)], at = (x, y) => y*w + x, ground = new Uint8Array(w*h), fill = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) ground[at(x, y)] = 1; };
  const [minW, minH] = style.roomLeast, [maxW, maxH] = style.roomMost, rooms = [], columns = [], corridors = [];
  const many = int(...style.columns), gaps = Array.from({ length:many - 1 }, () => int(...style.gap)), wide = Array.from({ length:many }, () => minW); let left = w - 2 - many*minW - gaps.reduce((a, b) => a + b, 0); if (left < 0 || left > many*(maxW - minW)) return no('columns that do not fill the floor');
  while (left > 0){ const c = int(0, many - 1); if (wide[c] < maxW){ wide[c]++; left--; } } let x = 1; for (let c = 0; c < many; c++){ columns.push([x, x + wide[c] - 1]); x += wide[c] + (gaps[c] || 0); }
  for (const [c, [x0, x1]] of columns.entries()){
    let y = 2 + (r() < 0.5 ? 0 : int(2, 5)), last = null;
    while (h - 2 - y >= minH - 1){ const tall = Math.min(int(minH, maxH), h - 1 - y), shared = last && last.y1 === y - 2, narrow = !shared && x1 - x0 + 1 > minW + 1 && r() < 0.4, a = shared ? last.x0 : x0 + (narrow ? int(0, 2) : 0), b = shared ? last.x1 : x1 - (narrow ? int(0, 2) : 0);
      if (b - a + 1 < minW) return no('a room too narrow'); const room = { c, x0:a, x1:b, y0:y, y1:y + tall - 1 }; if (h - 1 - room.y1 > 0) { rooms.push(room); fill(a, room.y0, b, room.y1); }
      if (last){ const lo = Math.max(a, last.x0) + 1, hi = Math.min(b, last.x1) - 1, n = shared ? pick([1, 1, 2]) : 2; if (hi - lo + 1 < n + 1) return no('rooms with no place for a passage');
        if (shared || r() < style.passages){ const g = int(lo + 1, hi - n); if (hi - n < lo + 1) return no('rooms with no place for a passage'); fill(g, last.y1 + 1, g + n - 1, y - 1); } }
      last = room; y = room.y1 + (r() < style.shared ? 2 : int(4, 7)); }
    if (!last) return no('a column with no room');
  }
  // corridors: between rooms that face one another across a gap, level with the top of each or two tiles and more below it, and the same at the foot
  for (let c = 0; c + 1 < columns.length; c++){ const fits = (q, y) => y >= q.y0 && y + 1 <= q.y1 && (y + 1 === q.y1 || q.y1 - y - 1 >= 2), taken = [], all = []; let made = 0;
    for (const p of rooms.filter(q => q.c === c)) for (const q of rooms.filter(v => v.c === c + 1)){ const ys = []; for (let y = Math.max(p.y0, q.y0); y < Math.min(p.y1, q.y1); y++) if (fits(p, y) && fits(q, y)) ys.push(y); if (ys.length) all.push([p, q, ys]); }
    for (let n = all.length; n > 0; n--){ const [p, q, ys] = all.splice(int(0, n - 1), 1)[0], free = ys.filter(y => taken.every(t => Math.abs(t - y) >= 5)); if (!free.length || (made && r() > style.loops)) continue;
      const y = pick(free); taken.push(y); made++; fill(p.x1 + 1, y, q.x0 - 1, y + 1); corridors.push({ x0:p.x1 + 1, x1:q.x0 - 1, y }); }
    if (!made) return no('columns nothing joins'); }
  // a thin wall that hangs from a room's north wall
  const hung = []; for (const q of rooms) if (q.x1 - q.x0 >= 7 && q.y1 - q.y0 >= 4 && r() < style.thinWalls){ const x = int(q.x0 + 3, q.x1 - 3), y = q.y0 + int(1, q.y1 - q.y0 - 3); if ([-2, -1, 0, 1, 2].some(i => ground[at(x + i, q.y0 - 1)])) continue; for (let j = q.y0; j <= y; j++) ground[at(x, j)] = 0; hung.push([x, y]); }
  return { ground, rooms, corridors, hung };
}

function draw(L, style, k, r){
  const first = k === 0, last = k === style.floors.length - 1, [w, h] = style.floors[k], int = (a, b) => a + Math.floor(r()*(b - a + 1)), pick = a => a[Math.floor(r()*a.length)], no = why => { if (style.why) style.why(why); return null; };
  const at = (x, y) => y*w + x, on = (x, y) => x >= 0 && y >= 0 && x < w && y < h, p = plan(w, h, style, r, no); if (!p) return null;
  const F = (x, y) => on(x, y) && p.ground[at(x, y)] === 1, role = new Array(w*h), cells = new Array(w*h).fill(null), solid = (c, v) => { cells[c] = [v, 1, 0]; }, free = (c, v) => { cells[c] = [v, 0, 3]; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){ const q = roleOf((i, j) => F(x + i, y + j)); if (q === null || L.tile[q] === undefined) return no(`no tile for ${q}: ${[-2, -1, 0, 1, 2].map(j => [-1, 0, 1].map(i => (F(x + i, y + j) ? '.' : '#')).join('')).join('/')}`); role[at(x, y)] = q; (F(x, y) ? free : solid)(at(x, y), L.tile[q]); }
  const is = (x, y, q) => on(x, y) && role[at(x, y)] === q && cells[at(x, y)][0] === L.tile[q], walk = c => cells[c] && !cells[c][1];
  const keep = new Set(), guard = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (on(x, y)) keep.add(at(x, y)); };
  for (const { x0, x1, y } of p.corridors) guard(x0 - 1, y - 2, x1 + 1, y + 1);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (F(x, y) && !p.rooms.some(q => x >= q.x0 && x <= q.x1 && y >= q.y0 && y <= q.y1)) guard(x - 1, y - 1, x + 1, y + 1);          // passages and doorways

  // ways: stairs in the north wall of a room with nothing but the dark above it
  const wall = (x, y, n) => Array.from({ length:n }, (_, i) => i).every(i => is(x + i, y, 'cap') && is(x + i, y + 1, 'face') && !keep.has(at(x + i, y + 1)) && [2, 3, 4].every(j => F(x + i, y + j)));
  const wells = []; for (let y = 0; y < h - 5; y++) for (let x = 1; x < w - 4; x++) if (wall(x, y, 3) && is(x - 1, y, 'cap') && is(x + 3, y, 'cap')) wells.push([x, y]); if (wells.length < 2) return no('no wall for the stairs');
  const stairs = ([x, y], q) => { L.stairs[q].forEach((row, j) => row.forEach((v, i) => solid(at(x + i, y + j), v))); cells[at(x + 1, y + 1)] = [L.stairs[q][1][1], 0, 3]; guard(x - 1, y, x + 3, y + 4); return at(x + 1, y + 1); };
  const from = (s, shut) => { const d = new Map([[s, 0]]); for (const [c, n] of d) for (const [i, j] of STEP){ const q = c + i + j*w; if (walk(q) && !shut.has(q) && !d.has(q)) d.set(q, n + 1); } return d; };
  const ways = {}, start = ways[first ? 'out' : 'back'] = stairs(pick(wells), first ? 'out' : 'down'), dist = from(start, new Set()); for (let c = 0; c < w*h; c++) if (walk(c) && !dist.has(c)) return no('a room nobody can enter');
  let goal; if (last){ const ends = [...dist].filter(([c, n]) => n >= style.ladderSteps[k] && role[c] === 'floor' && !keep.has(c)); if (!ends.length) return no('the way on too near'); goal = pick(ends)[0]; ways.end = goal; const x = goal % w, y = (goal/w) | 0; guard(x - 1, y - 1, x + 1, y + 1); }
  else { const far = wells.filter(([x, y]) => wall(x, y, 3) && !keep.has(at(x, y + 2)) && !keep.has(at(x + 2, y + 2)) && dist.get(at(x + 1, y + 2)) >= style.ladderSteps[k]); if (!far.length) return no('the way on too near'); goal = ways.on = stairs(pick(far), 'up'); }

  // bars: one tile of a corridor, away from the walls it ends in
  const bars = p.corridors.map(({ x0, x1, y }) => ({ x:int(x0 + 1, x1 - 1), y:y - 2, w:1, h:4 })), across = new Set(bars.flatMap(b => [2, 3].map(j => at(b.x, b.y + j)))), roomOf = new Map(); let rooms = 0;
  if (bars.some(b => ['cap', 'face', 'floor shade', 'lip'].some((q, j) => !is(b.x, b.y + j, q)))) return no('bars with no wall to stand in');
  for (let c = 0; c < w*h; c++) if (walk(c) && !across.has(c) && !roomOf.has(c)){ for (const q of from(c, across).keys()) roomOf.set(q, rooms); rooms++; }
  const links = bars.map(b => [-1, 1].map(i => roomOf.get(at(b.x + i, b.y + 2)))), bare = (x, y) => on(x, y) && walk(at(x, y)) && !keep.has(at(x, y)), clear = (x, y) => bare(x, y) && role[at(x, y)] === 'floor', spots = new Map();
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) if (clear(x, y) && [-1, 0, 1].every(i => [-1, 0, 1].every(j => bare(x + i, y + j)))){ const q = roomOf.get(at(x, y)); if (!spots.has(q)) spots.set(q, []); spots.get(q).push([x, y]); }
  const best = Switches.choose({ rooms, links, able:[...spots.keys()], A:roomOf.get(start), B:roomOf.get(goal), style, r, buttons:true }); if (!best || best.presses[0] + best.presses[1] < style.presses[k]) return no('a puzzle too easy, or none');
  const after = [], run = (i, x, y) => { const c = at(x, y), was = s => [L.switch[s][i], L.switchShut[s][i], 3]; cells[c] = was(0); after.push([c, was(1)]); }, barriers = [], buttons = [];
  bars.forEach((b, i) => { const s = best.shut[i]; if (s === null) return; for (let j = 0; j < 4; j++) run(s*L.bar + j, b.x, b.y + j); barriers.push({ ...b, shut:s }); });
  for (const [q, sets] of best.switches) for (const s of [0, 1]) if (sets & (1 + s)){ const open = spots.get(q).filter(([x, y]) => !keep.has(at(x, y))); if (!open.length) return no('a room too small for its buttons'); const [x, y] = pick(open); run(2*L.bar + 1 - s, x, y); guard(x - 1, y - 1, x + 1, y + 1); buttons.push({ x, y, sets:s }); }

  // things: each is put down only if every room still hangs together, and nothing leaves a tile nobody can reach
  const whole = shut => { const seen = new Set(); let n = 0; for (const c of roomOf.keys()) if (walk(c) && !shut.has(c) && !seen.has(c)){ for (const q of from(c, new Set([...across, ...shut])).keys()) seen.add(q); n++; } return n === rooms; };
  const things = { machines:0, shelves:0, consoles:0, tables:0, crates:0 }, put = (x, y, rows) => rows.forEach((row, j) => row.forEach((v, i) => { if (v) (L.under.includes(v) ? free : solid)(at(x + i, y + j), v); })), free4 = (x, y, n, m) => { for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) if (!bare(x + i, y + j)) return false; return true; };
  const faces = []; for (let y = 0; y < h - 5; y++) for (let x = 1; x < w - 1; x++) if (is(x, y, 'cap') && is(x, y + 1, 'face')) faces.push([x, y]);
  const shaded = (x, y, n) => Array.from({ length:n }, (_, i) => x + i).every(i => ['cap', 'face', 'floor shade'].every((q, j) => is(i, y + j, q)) && !keep.has(at(i, y + 1)) && !keep.has(at(i, y + 2)));
  const set = (name, most, tries, one) => { for (let t = 0; t < tries && things[name] < most; t++) if (one()) things[name]++; };
  const over = (x, y, n, m) => new Set(Array.from({ length:n*m }, (_, i) => at(x + i % n, y + ((i/n) | 0))));
  if (faces.length){
    set('machines', style.generators[k], 60, () => { const [x, y] = pick(faces); if (!shaded(x, y, 3) || !free4(x - 1, y + 2, 5, 3) || ![0, 1, 2].every(i => is(x + i, y + 3, 'floor') && is(x + i, y + 4, 'floor')) || !whole(over(x, y + 2, 2, 2))) return false; put(x, y + 1, L.machine); guard(x - 1, y, x + 2, y + 5); return true; });
    set('shelves', style.shelves[k], 60, () => { const [x, y] = pick(faces); if (!shaded(x, y, 2) || !free4(x, y + 2, 2, 2)) return false; put(x, y, L.shelf); guard(x, y, x + 1, y + 2); return true; });
    set('consoles', style.consoles[k], 120, () => { const [x, y] = pick(faces), n = int(1, 3), q = pick(L.wallThings), row = r() < 0.6 ? Array.from({ length:n }, (_, i) => pick(L.consoles[i ? 'next' : 'first'])) : [q]; const wide = row === undefined ? 0 : row.length > 1 || row[0] !== q ? row.length : q[0].length;
      if (!shaded(x, y, wide) || !is(x - 1, y + 2, 'floor shade')) return false; if (row[0] === q) put(x, y + 1, q); else row.forEach((v, i) => put(x + i, y + 1, v)); guard(x, y, x + wide - 1, y + 2); return true; });
  }
  set('tables', style.tables[k], 80, () => { const x = int(2, w - 4), y = int(3, h - 5); if (![0, 1].every(i => [0, 1].every(j => is(x + i, y + j, 'floor'))) || !free4(x - 1, y - 1, 4, 4) || !whole(over(x, y, 2, 2))) return false; put(x, y, L.table); if (is(x + 1, y + 2, 'floor')) solid(at(x + 1, y + 2), L.chair); if (!whole(new Set())) free(at(x + 1, y + 2), L.tile.floor); guard(x - 1, y - 1, x + 2, y + 2); return true; });
  for (let t = 0; t < 900 && things.crates < style.crates[k]; t++){          // heaps, most of them against a wall
    const x = int(1, w - 2), y = int(2, h - 3), dark = q => role[at(...q)] === 'floor dark', fits = q => bare(...q) && ['floor', 'floor dark'].includes(role[at(...q)]) && cells[at(...q)][0] === L.tile[role[at(...q)]]; if (!fits([x, y]) || (!dark([x, y]) && r() < 0.8)) continue;
    const heap = [[x, y]], size = int(1, 5); for (let g = 0; g < 16 && heap.length < size; g++){ const [a, b] = pick(heap), [i, j] = pick(STEP), q = [a + i, b + j]; if (fits(q) && !heap.some(v => v[0] === q[0] && v[1] === q[1])) heap.push(q); }
    if (!whole(new Set(heap.map(q => at(...q))))) continue; for (const q of heap){ solid(at(...q), pick(dark(q) ? L.crate.dark : L.crate.lit)); things.crates++; } }
  for (let y = 1; y < h - 3; y++) for (let x = 2; x < w - 2; x += 1) if (x % 2 === 0 && is(x, y, 'lip') && is(x, y + 1, 'wall') && is(x - 1, y + 1, 'wall') && is(x + 1, y + 1, 'wall') && !keep.has(at(x, y))){ cells[at(x, y)][0] = L.window[0]; cells[at(x, y + 1)][0] = L.window[1]; }
  const steps = dist.get(goal) ?? dist.get(goal + w) + 1; if (!whole(new Set())) return no('a room cut in two');
  return { w, h, cells, ways, bridges:[], lakes:[], ledges:[], things, switches:{ buttons, barriers, presses:best.presses, after:after.map(([c, [m, q, z]]) => [c, m | (q << 10) | (z << 12)]) }, walked:cells.filter(v => !v[1]).length, steps, rooms };
}

function floors(L, style, seed){ const out = style.floors.map((_, k) => floor(L, style, k, (seed + k*1009) >>> 0)); return out.every(Boolean) ? out : null; }

const api = { floors, floor, roleOf };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldMauville = api;
})(typeof self !== 'undefined' ? self : this);
