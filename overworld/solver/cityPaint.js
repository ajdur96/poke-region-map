// O8a a paved city: the ground under a city laid by cityLay.js, in Rustboro's paving and stone streets instead of grass and dirt.
// The owner, 2026-12-24, on cities of Petalburg houses: "wayy too many houses to realistically create the interior for", and "the
// monotony of it all". Emerald's cities have two to five houses each and fill the rest with buildings, plazas and fountains.
//
//   paving     round the streets and buildings, PAVED tiles past them, with Rustboro's own edge to the grass. No strip of it, and no
//              gap in it, is narrower than two tiles.
//   streets    stone on the paving. Where a street leaves the paving it goes on as the dirt road of the region.
//   dressing   lamps along the streets, a railing behind a building, green plots with flowers where the paving is wide
// Every tile is checked against the pair rules before the layout is taken, so a layout that needs a pair nobody approved is never used.
'use strict';

const PAVED = 2, NOTCH = 10;                     // paving past a street or building; gaps in it up to this wide are paved over
const LAMPS = 7, APART = 7;                      // tiles from one pair of lamps to the next, and between the middles of two green plots
// green plots: size, round trees (left column) and flowers (x0, y0, x1, y1), with a tile of paving's edge and one of grass round them
const PLOTS = [[12, 7, [2, 8], [5, 2, 6, 4]], [10, 7, [2, 6], null], [9, 7, [2], [5, 2, 6, 4]], [6, 7, [2], null], [7, 6, [], [2, 2, 4, 3]], [6, 6, [], [2, 2, 3, 3]], [4, 5, [1], null, 1], [5, 5, [], [2, 2, 2, 2]], [4, 4, [], [1, 1, 2, 2]]];
const TREE = [462, 463, 470, 471, 486, 487];
const SIDES = [[0, -1], [0, 1], [-1, 0], [1, 0]];

// plan: { M, streets:Set (stone where paved), road:Set (every street and way), buildings } in canvas tiles; P: rules.paved;
// room(x, y): ground that may be paved, with a tile to spare round it; legal(d, a, b): may state b stand east (0) or south (1) of a;
// dirt: rules.road; grass, flower: states. Returns { paint:Map(tile → state), stone:Set } or { why }.
function paintCity({ find, M, N, streets, road, buildings, P, room, legal, dirt, grass, flower, rnd }){
  const id = (x, y) => y*M + x, at = c => [c % M, (c/M) | 0], paved = new Uint8Array(M*M), never = new Uint8Array(M*M), must = new Set();
  const grow = (x0, y0, x1, y1, d) => { for (let y = y0 - d; y <= y1 + d; y++) for (let x = x0 - d; x <= x1 + d; x++) if (room(x, y)) paved[id(x, y)] = 1; };
  for (const c of streets){ const [x, y] = at(c); grow(x, y, x, y, PAVED); }
  for (const b of buildings){ grow(b.x, b.y, b.x + b.w - 1, b.y + b.h - 1, PAVED); for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) must.add(id(x, y)); }
  const has = (x, y) => x >= 0 && y >= 0 && x < M && y < M && paved[id(x, y)] === 1;
  // Narrow gaps are paved over, strips one tile wide are not paved. A street is stone where it has paving on both sides, or streets; the rest
  // of it is dirt, and nothing is paved right beside that.
  const across = (x, y) => { for (const [dx, dy] of [[1, 0], [0, 1]]){ const run = [[x, y]]; for (const s of [-1, 1]) for (let k = 1; k < 4 && road.has(id(x + s*k*dx, y + s*k*dy)); k++) run.push([x + s*k*dx, y + s*k*dy]); if (run.length === 3) return run; } return []; };      // the street's three tiles from side to side
  const earth = (x, y) => road.has(id(x, y)) && !has(x, y);
  const bare = (x, y) => { const [n, s, w, e] = SIDES.map(([dx, dy]) => earth(x + dx, y + dy)); return road.has(id(x, y)) ? across(x, y).some(([X, Y]) => earth(X, Y)) || SIDES.some(([dx, dy]) => !road.has(id(x + dx, y + dy)) && !has(x + dx, y + dy)) : n || s || w || e; };
  for (let round = 0, more = true; more && round < 60; round++){ more = false;
    for (let y = 1; y < M - 1; y++) for (let x = 1; x < M - 1; x++){ const c = id(x, y);
      if (!paved[c] && !never[c] && room(x, y)) for (const [dx, dy] of [[1, 0], [0, 1]]){ let a = 1, b = 1; while (a <= NOTCH && !has(x + a*dx, y + a*dy)) a++; while (a <= NOTCH && b <= NOTCH && !has(x - b*dx, y - b*dy)) b++; if (a + b - 1 <= NOTCH){ paved[c] = 1; more = true; break; } }
      if (paved[c] && ((!has(x - 1, y) && !has(x + 1, y)) || (!has(x, y - 1) && !has(x, y + 1)) || bare(x, y))){ paved[c] = 0; never[c] = 1; more = true; } } }
  for (const c of must) if (!paved[c]) return { why:'no room for the paving round a building' };
  const key = (x, y, on) => { const [n, s, w, e] = SIDES.map(([dx, dy]) => on(x + dx, y + dy)); return [n && w, n && e, s && w, s && e].map(v => v ? 'B' : 'A').join(''); };
  const tile = (set, k) => k === 'BBBB' ? set.fill : set.corners[k], paint = new Map(), stone = new Set(), onRoad = (x, y) => road.has(id(x, y));
  for (let c = 0; c < M*M; c++) if (paved[c]){ const [x, y] = at(c), street = road.has(c), s = street ? tile(P.stone, key(x, y, onRoad)) : tile(P.paving, key(x, y, has));
    if (s === undefined) return { why:'a corner the paving has no tile for' };
    if (street) stone.add(c); paint.set(c, s); }
  const plain = c => paint.get(c) === P.paving.fill && !must.has(c);
  for (const b of buildings) b.cells.forEach((s, i) => paint.set(id(b.x + i % b.w, b.y + ((i/b.w) | 0)), s));
  // the tile that stands at c, as far as it is known; next to the paving there is plain grass
  const stands = c => paint.get(c) ?? (road.has(c) ? tile(dirt, key(...at(c), onRoad)) : grass);
  const fits = cells => { for (const c of cells){ const me = stands(c); if (me === undefined || !legal(0, me, stands(c + 1)) || !legal(0, stands(c - 1), me) || !legal(1, me, stands(c + M)) || !legal(1, stands(c - M), me)) return c; } return -1; };
  const wrong = fits([...paint.keys()]); if (wrong >= 0) return { why:`the paving fits nothing at (${at(wrong)}): ${[wrong, wrong + 1, wrong - 1, wrong + M, wrong - M].map(stands)}` };
  // ---- dressing: each piece is set down only where all of it stands on plain paving, off the lines between squares, and every pair is legal
  const put = cells => { if (!cells.every(([c]) => plain(c) && ![0, N - 1].includes(c % M % N) && ![0, N - 1].includes(((c/M) | 0) % N))) return false; const was = cells.map(([c]) => paint.get(c)); for (const [c, s] of cells) paint.set(c, s);
    if (fits(cells.map(([c]) => c)) < 0) return true; cells.forEach(([c], i) => paint.set(c, was[i])); return false; };
  // a railing behind a building that has open paving at its back
  for (const [k, b] of buildings.entries()) if (b.h > 3 && rnd(11, k) < 0.85 && [-1, 0, 1].every(j => Array.from({ length:b.w + 2 }, (_, i) => id(b.x - 1 + i, b.y - 2 + j)).every(plain)))
    put(Array.from({ length:b.w }, (_, i) => [id(b.x + i, b.y - 2), i === 0 ? P.railing.left : i === b.w - 1 ? P.railing.right : P.railing.mid]));
  // green plots: grass let into the paving, with trees and flowers; the large ones first, while there is room
  const plots = [], tree = TREE.map(find);
  for (const [k, [pw, ph, trunks, bed, up = 2]] of PLOTS.entries()){ const spots = [];
  for (let y = 2; y < M - ph - 2; y++) for (let x = 2; x < M - pw - 2; x++) spots.push([rnd(12 + k, x, y), x, y]);
  for (const [, x, y] of spots.sort((a, b) => a[0] - b[0])){
    if (plots.some(p => Math.hypot(p[0] - x - pw/2, p[1] - y - ph/2) < APART)) continue;
    const box = []; for (let j = -1; j <= ph; j++) for (let i = -1; i <= pw; i++) box.push([i, j]); if (!box.every(([i, j]) => plain(id(x + i, y + j)))) continue;
    const fill = (i, j) => { const t = trunks.find(a => i === a || i === a + 1); return t !== undefined && j >= up && j < up + 3 ? tree[(j - up)*2 + i - t] : bed && i >= bed[0] && j >= bed[1] && i <= bed[2] && j <= bed[3] ? flower : grass; };
    const inside = (X, Y) => X >= x + 1 && Y >= y + 1 && X < x + pw - 1 && Y < y + ph - 1, on = (X, Y) => !inside(X, Y), was = new Map(paint), cells = [];
    for (let j = 0; j < ph; j++) for (let i = 0; i < pw; i++){ const X = x + i, Y = y + j, c = id(X, Y); cells.push(c);
      paint.set(c, inside(X, Y) ? fill(i, j) : tile(P.paving, key(X, Y, on))); }
    if (cells.some(c => paint.get(c) === undefined) || fits(cells) >= 0){ paint.clear(); for (const [c, s] of was) paint.set(c, s); continue; }
    plots.push([x + pw/2, y + ph/2]); } }
  const lamp = (x, y) => put([[id(x, y), P.pieces.lamp.cells[0]], [id(x, y + 1), P.pieces.lamp.cells[1]]]);
  for (const c of [...stone].sort((a, b) => a - b)){ const [x, y] = at(c); if (stone.has(c - 1) || y % LAMPS !== 2 || ![0, 1].every(j => [0, 1, 2].every(i => stone.has(c + i + j*M)) && !stone.has(c - 1 + j*M) && !stone.has(c + 3 + j*M))) continue;
    if (lamp(x - 1, y)) lamp(x + 3, y); }
  for (const c of [...stone].sort((a, b) => a - b)){ const [x, y] = at(c); if (!stone.has(c + M) && x % LAMPS === 4) lamp(x, y + 1); }      // and under a street that runs across
  return { paint, stone };
}
module.exports = { paintCity };
