// D4: the floors of a cemetery, a maze of gravestones drawn the way the inside of Mt. Pyre is: a tiled floor, a wall two tiles high to the
// north, black beyond. Only neighbour pairs Mt. Pyre shows (rules-cave.json, 'graves'). How big, how many shrines: overworld/dungeonStyles.json.
// Browser-loadable (OverworldGraves).
//
//   maze      passages one tile wide between gravestones, one way from any place to any other but for a few loops
//   bands     a wall right across the floor, with one flight of steps through it
//   shrines   a pale gravestone in a nook of its own, which only one passage leads to
//   ways      the first floor opens to the south, down a hallway; stairs in the walls join the floors
(function (root){
'use strict';

const DRAWS = 3000, HALL = 5, SHRINE = [5, 4];            // the hallway's length; a shrine's size, its gravestones included

function rng(seed){ let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; }

// One floor: { w, h, cells:[metatile, collision, elevation] by tile, ways, shrines, walked, steps } or null
function floor(L, style, k, seed){
  const legal = L.legal || (L.legal = [L.east, L.south].map(p => new Set(p.map(([a, b]) => a*1024 + b))));
  for (let n = 0; n < DRAWS; n++){ const f = draw(L, style, k, rng((seed + n*7919) >>> 0), legal); if (f){ f.draws = n + 1; return f; } }
  return null;
}

function draw(L, style, k, r, legal){
  const first = k === 0, last = k === style.floors.length - 1, [w, rows] = style.floors[k], parts = style.bands[k] + 1, int = (a, b) => a + Math.floor(r()*(b - a + 1)), no = why => { if (style.why) style.why(why); return null; };
  const pickFrom = a => a[Math.floor(r()*a.length)];
  // places of the maze lie on every other tile, gravestones between them and all down the west side
  const rooms = []; let y = 0; for (let n = 0; n < parts; n++){ const h = Math.floor(((rows - 2*parts)/parts - 1)/2)*2 + 1; rooms.push({ wall:y, top:y + 2, h }); y += 2 + h; }
  const h = y + (first ? HALL : 0), at = (x, y) => y*w + x, open = new Uint8Array(w*h), kept = new Uint8Array(w*h);          // kept: nothing the maze may change
  const bad = (x, y) => x < 0 || x >= w || y < 0 || y >= h;

  // where the ways are: the first floor's hallway below, stairs in two different walls where there are two
  const spot = (a, b) => 2*int(Math.ceil((a - 1)/2), Math.floor((b - 1)/2)) + 1, ways = {}, stairs = [];
  const hall = first ? spot(2, w - 3) : null, on = last ? null : { x:spot(3, w - 3), room:first ? 0 : int(0, parts - 1) }, back = first ? null : { x:spot(3, w - 3), room:int(0, parts - 1) };
  if (on && back && on.room === back.room && Math.abs(on.x - back.x) < w/2) return no('its stairs too close together');
  for (const [name, s, tiles] of [['on', on, L.up], ['back', back, L.down]]) if (s) stairs.push({ ...s, name, tiles });
  for (const s of stairs){ const R = rooms[s.room]; ways[s.name] = at(s.x, R.wall + 1); for (const j of [0, 1]) for (const i of [-1, 0, 1]){ open[at(s.x + i, R.top + j)] = 1; kept[at(s.x + i, R.top + j)] = 1; } }
  // steps through each band
  const gaps = []; for (let n = 1; n < parts; n++){ let x = 0; for (let t = 0; t < 40 && !x; t++){ const a = spot(3, w - 3); if (stairs.every(s => s.room !== n || Math.abs(s.x - a) > 3)) x = a; } if (!x) return no('no room for steps'); gaps.push({ x, y:rooms[n].wall }); }

  // shrines, on places of the maze: gravestones round a pale one, open to the south
  const shrines = [], [sw, sh] = SHRINE;
  for (let t = 0; t < 200 && shrines.length < style.shrines[k]; t++){ const R = pickFrom(rooms), x = 2*int(1, (w - sw - 2) >> 1) + 1, y = R.top + 2*int(1, (R.h - sh - 1) >> 1);
    let ok = y + sh < R.top + R.h; for (let j = -1; ok && j <= sh; j++) for (let i = -1; ok && i <= sw; i++) if (!bad(x + i, y + j) && kept[at(x + i, y + j)]) ok = false;
    if (!ok || shrines.some(s => Math.abs(s.x - x) < sw + 4 && Math.abs(s.y - y) < sh + 4)) continue;
    for (let j = 0; j < sh; j++) for (let i = 0; i < sw; i++) kept[at(x + i, y + j)] = 1;
    for (const [i, j] of [[1, 1], [3, 1], [1, 2], [2, 2], [3, 2], [2, 3]]) open[at(x + i, y + j)] = 1;
    shrines.push({ x, y, stone:[x + 2, y + 1], front:at(x + 2, y + 2), door:[x + 2, y + sh] }); }

  // the maze of each chamber: from place to place until every one is joined, then a few loops
  for (const R of rooms){ const inside = (x, y) => x > 0 && x < w && y >= R.top && y < R.top + R.h, place = (x, y) => inside(x, y) && !shrines.some(s => x >= s.x && x < s.x + sw && y >= s.y && y < s.y + sh), step = [[2, 0], [-2, 0], [0, 2], [0, -2]];
    const start = at(spot(1, w - 1), R.top); if (!place(start % w, (start/w) | 0)) return no('no place to start');
    const seen = new Set([start]), way = [start]; open[start] = 1; const free = (x, y, i, j) => place(x + i, y + j) && !shrines.some(s => x + i/2 >= s.x && x + i/2 < s.x + sw && y + j/2 >= s.y && y + j/2 < s.y + sh);
    while (way.length){ const c = way[way.length - 1], x = c % w, y = (c/w) | 0, next = step.filter(([i, j]) => free(x, y, i, j) && !seen.has(at(x + i, y + j))); if (!next.length){ way.pop(); continue; }
      const [i, j] = pickFrom(next), n = at(x + i, y + j); open[at(x + i/2, y + j/2)] = 1; open[n] = 1; seen.add(n); way.push(n); }
    for (const c of seen) for (const [i, j] of [[2, 0], [0, 2]]) if (free(c % w, (c/w) | 0, i, j) && r() < style.loops) open[at(c % w + i/2, ((c/w) | 0) + j/2)] = 1;
  }
  for (const s of shrines) if (!open[at(...s.door)]) return no('a shrine nobody gets to');
  if (first){ ways.out = at(hall, h - 1); for (let y = h - HALL - 1; y < h; y++) for (const i of [0, 1]) open[at(hall + i, y)] = 1; }
  for (const { x, y } of gaps) for (const j of [-1, 0, 1, 2]) open[at(x, y + j)] = 1;

  // tiles
  const id = new Uint16Array(w*h).fill(L.black), T = L.wall, foot = h - (first ? HALL : 0);
  for (const [n, R] of rooms.entries()){
    for (let x = 0; x < w; x++){ const near = (a, n) => Math.abs(a.x - x) <= n, post = (x % 6 === 3 || x === w - 1) && !stairs.some(s => s.room === n && near(s, 1)) && !(n && near(gaps[n - 1], 2)); id[at(x, R.wall)] = post ? T.post[0] : T.plain[0]; id[at(x, R.wall + 1)] = post ? T.post[1] : T.plain[1]; }
    for (let y = R.top; y < R.top + R.h; y++) for (let x = 0; x < w; x++){ const dark = y === R.top || x === 0; id[at(x, y)] = open[at(x, y)] ? (dark ? L.shade : L.floor) : dark ? L.graveShade : L.grave; }
    if (n){ const g = gaps[n - 1]; for (const j of [0, 1]){ id[at(g.x - 1, g.y + j)] = T.gapW[j]; id[at(g.x, g.y + j)] = L.steps; id[at(g.x + 1, g.y + j)] = T.post[j]; } }
  }
  for (const s of stairs){ const R = rooms[s.room]; for (const j of [0, 1]) for (const i of [0, 1, 2]) id[at(s.x - 1 + i, R.wall + j)] = s.tiles[j][i]; id[at(s.x - 1, R.top)] = L.beside[0]; id[at(s.x + 1, R.top)] = L.beside[1]; }
  for (const s of shrines) id[at(...s.stone)] = L.pale;
  if (first) for (let y = foot; y < h; y++) for (const i of [0, 1]) id[at(hall + i, y)] = y === h - 1 ? L.mat[i] : i ? L.floor : L.shade;
  const solid = new Set([L.black, L.grave, L.graveShade, L.pale, ...T.post, ...T.plain, ...T.gapW, ...L.up.flat(), ...L.down.flat()]); for (const t of [L.up, L.down]) solid.delete(t[1][1]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){ const a = id[at(x, y)]; if (x < w - 1 && !legal[0].has(a*1024 + id[at(x + 1, y)])) return no(`${a} beside ${id[at(x + 1, y)]}`); if (y < h - 1 && !legal[1].has(a*1024 + id[at(x, y + 1)])) return no(`${a} over ${id[at(x, y + 1)]}`); }

  const start = ways.out ?? ways.back, dist = new Int32Array(w*h).fill(-1), todo = [start]; dist[start] = 0;
  for (const c of todo) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const x = c % w + i, y = ((c/w) | 0) + j; if (bad(x, y) || solid.has(id[at(x, y)]) || dist[at(x, y)] >= 0) continue; dist[at(x, y)] = dist[c] + 1; todo.push(at(x, y)); }
  if (id.some((v, c) => !solid.has(v) && dist[c] < 0)) return no('ground cut off');
  if (last) ways.end = shrines.map(s => s.front).sort((a, b) => dist[b] - dist[a])[0] ?? todo[todo.length - 1];
  const goal = ways.on ?? ways.end; if (dist[goal] < style.steps[k]) return no('the way on too near');
  return { w, h, cells:Array.from(id, m => (solid.has(m) ? [m, 1, m === L.pale ? 3 : 0] : [m, 0, 3])), ways, bridges:[], lakes:[], ledges:[], shrines:shrines.map(s => s.stone), walked:todo.length, steps:dist[goal] };
}

function floors(L, style, seed){ const out = style.floors.map((_, k) => floor(L, style, k, (seed + k*1009) >>> 0)); return out.every(Boolean) ? out : null; }

const api = { floors };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldGraves = api;
})(typeof self !== 'undefined' ? self : this);
