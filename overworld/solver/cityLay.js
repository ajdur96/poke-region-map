// O8a cities: the streets, buildings and parks of a city of several squares, laid on one canvas and cut into squares after.
// The owner, 2026-12-24, on squares planned one by one: "you can tell that they are segmented into squares, can we make them
// look more integrated?"
//
//   streets    a main street and a cross street through the city's middle, more of them a block apart, and every way in
//              joined to them. The city's edges between squares play no part. A street that serves no door is taken back.
//   buildings  stand on a street with their door to it, the Center, the Mart and the gym by the middle, houses side by side
//              round them. None stands across an edge between squares, since a map holds a building whole.
//   parks      a fence with gates to the streets above and below, a path round a pond, streets along the sides that face
//              the city, so its houses look onto it
//   ground     what lies near a street, a building or a park is open, the rest of the squares is woods
// The canvas is a square of M tiles, so town.js's helpers work on it as they do on one square of N.
'use strict';
const DEEP = 9;                                 // tiles from the city's edge to where a tileset of its own begins (gates.js SEAM_BAND, and one)
const T = require('./town.js'), { paintCity } = require('./cityPaint.js'), { fillCity } = require('./cityFill.js'), { placeParks, plantBlocks, YARDS, DIRT, PATTERNS, WALKED:SOFT } = require('./cityParks.js');      // SOFT: walked through

const WIDE = T.WIDE, COLUMNS = 19;    // a street's width; from one street to the next across (down: ROWS in tryCity)
const NEAR = 3, CORE = 5, POCKET = 60;           // open ground round streets and buildings; further than CORE from both a city is wild; woods in the city smaller than this open too
const BETWEEN = 12;                              // woods between two streets this close open as well
const TRIES = 100, REACH = 15, LEAST = 8;                    // layouts tried; how far a street runs on past its last crossing, at most and at least
const OUT = { E:[1, 0], S:[0, 1], W:[-1, 0], N:[0, -1] };
const PATH = 14;                                  // a park's path runs this far to a street, at most
const FLOWER = 4, GARDEN = [7, 5], PER_GARDEN = 2;               // Emerald's General flowers; a fenced garden's size, and how many buildings to one
const SERVICES = ['pokemonCenter', 'gym', 'mart'], SIGHTS = ['fountain', 'tower', 'tanBlock'];      // placed first, and last

// city: { squares:[{ x, y, i, ports:{ side:t }, quiet, district, pond, built }] with x, y in squares from the canvas's corner,
//         buildings:[ids] }
// kit: solver.js townKit; clear(x, y): dry ground nothing else holds. Returns { road, grass, buildings, parks, open } in
// canvas tiles, or { why }.
function layCity(city, N, C, kit, ground, seed, used = new Set()){
  const M = N*Math.max(...city.squares.flatMap(q => [q.x + 1, q.y + 1])), at = new Map(city.squares.map(q => [`${q.x},${q.y}`, q]));
  const seen = new Int8Array(M*M), clear = (x, y) => { if (x < 0 || y < 0 || x >= M || y >= M) return false; const c = y*M + x; return (seen[c] || (seen[c] = ground(x, y) ? 1 : -1)) === 1; };      // asked for every tile of every layout tried
  const lane = v => Math.min(N - 2 - WIDE, Math.max(2, v*C));
  const ports = city.squares.flatMap(q => Object.entries(q.ports).filter(([s]) => !at.has(`${q.x + OUT[s][0]},${q.y + OUT[s][1]}`))
    .map(([side, t]) => ({ side, q, k:lane(t) + N*(side === 'N' || side === 'S' ? q.x : q.y), quiet:(q.quiet || []).includes(side) })));
  // the middle: the built-up squares pull it
  const pull = city.squares.map(q => q.district === 'park' ? 0.05 : q.built || 0.5), sum = pull.reduce((a, b) => a + b, 0);
  const middle = [0, 1].map(d => city.squares.reduce((n, q, k) => n + pull[k]*((d ? q.y : q.x) + 0.5)*N, 0)/sum);
  const parks = city.squares.filter(q => q.pond).map(q => parkAt(q, N, C, middle)).filter(p => { for (let y = p.y0; y <= p.y1; y++) for (let x = p.x0; x <= p.x1; x++) if (!clear(x, y) && !p.pool(x, y)) return false; return true; });
  let best = null, why = '';
  for (let t = 0; t < TRIES; t++){
    const r = tryCity({ N, M, at, ports, middle, parks, kit, clear, list:city.buildings }, (...k) => (T.hash(seed, t, ...k) % 1000)/1000);
    if (r.why){ why = r.why; continue; }
    if (!best || r.score < best.score) best = r;
  }
  if (best) best.decor = best.dress(used, city.number);                      // only the layout that is kept
  return best || { why:`city at (${city.squares[0].x}, ${city.squares[0].y}): ${why}` };
}

// a park's fence, path and gates, round its pond; the corner nearest the middle of the city
function parkAt(q, N, C, middle){
  const [px, py, pw, ph] = q.pond, X = q.x*N + px*C, Y = q.y*N + py*C, w = pw*C, h = ph*C, x0 = X - 7, y0 = Y - 7, x1 = X + w + 6, y1 = Y + h + 6;
  return { q, x0, y0, x1, y1, west:middle[0] < (x0 + x1)/2, north:middle[1] < (y0 + y1)/2, pool:(x, y) => x >= X - 2 && y >= Y - 2 && x <= X + w + 1 && y <= Y + h + 1,
    ring:[[X - 5, Y - 5, X + w + 4, Y - 3], [X - 5, Y + h + 2, X + w + 4, Y + h + 4], [X - 5, Y - 5, X - 3, Y + h + 4], [X + w + 2, Y - 5, X + w + 4, Y + h + 4]], cx:X + (w >> 1) - 1, cy:Y + (h >> 1) - 1 };
}

function tryCity({ N, M, at, ports, middle, parks, kit, clear, list }, rnd){
  // a paved city's streets have paving on both sides, and grass between that and a park's fence
  const P = kit.paved, off = P ? 3 : 1, side = P ? 3 : 1, ROWS = kit.museum ? 14 : P ? 12 : 10;      // the museum on its terrace is nine tiles high
  const inCity = (x, y) => x >= 0 && y >= 0 && at.has(`${Math.floor(x/N)},${Math.floor(y/N)}`), id = (x, y) => y*M + x;
  const inPark = (x, y, d = 0) => parks.some(p => x >= p.x0 - d && y >= p.y0 - d && x <= p.x1 + d && y <= p.y1 + d);
  // a look with a tileset of its own (kit.street) keeps to the inside: past the city's edge the game draws with the next map's tiles
  const S = kit.street, drawn = (x, y) => inCity(x, y) || !!(kit.beside && !kit.beside(Math.floor(x/N), Math.floor(y/N))), deep = (x, y) => [-DEEP, 0, DEEP].every(j => [-DEEP, 0, DEEP].every(i => drawn(x + i, y + j)));
  const ok = (x, y) => inCity(x, y) && clear(x, y) && !inPark(x, y) && (!S || deep(x, y));
  // a street keeps a tile of grass between it and the trees, the water and a park's fence
  const known = new Int8Array(M*M), paved = (x, y) => { if (x < 0 || y < 0 || x >= M || y >= M) return false; const c = id(x, y); if (!known[c]){ known[c] = 1; for (let j = -side; j <= side; j++) for (let i = -side; i <= side; i++) if (!ok(x + i, y + j)) known[c] = -1; } return known[c] === 1; };
  // ---- where streets run: those the ways in ask for, those along the parks, then more until the houses have room
  // a street just under the line between two squares would have no houses above it, so it moves to where they fit
  const fits = y => { const over = y % N; return y < N || over === 0 || over > 5 ? y : over < 4 ? y - over : y - over + 6; };
  const lines = down => {
    const set = [], add = (k, must) => { if (set.some(o => Math.abs(o - k) < (must ? 1 : down ? 9 : ROWS - 1))) return; set.push(k); };
    for (const p of parks) add(down ? (p.west ? p.x0 - WIDE - off : p.x1 + 1 + off) : p.north ? p.y0 - WIDE - off : p.y1 + 1 + off, true);
    // the street under a market lies low enough for it, and the next one below that
    const stalls = down ? null : Object.values(kit).find(b => b && b.plaza), at0 = Math.round(middle[down ? 0 : 1]) - 1, mid = stalls ? Math.max(at0, stalls.h + 6) : at0, own = ports.filter(p => (p.side === 'N' || p.side === 'S') === down).sort((a, b) => Math.abs(a.k - mid) - Math.abs(b.k - mid));
    for (const o of own) if ((stalls ? o.k >= mid && o.k <= mid + 1 : Math.abs(o.k - mid) < (down ? 12 : 9)) && !set.some(k => Math.abs(k - o.k) < (down ? 9 : ROWS - 1))) add(o.k, true);
    if (!set.length) add(mid + (stalls ? Math.floor(rnd(1, 0)*2) : Math.round(rnd(1, +down)*6 - 3)), true);
    const step = down ? COLUMNS : ROWS, from = set.slice().sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))[0], jig = k => Math.round(rnd(2, +down, k)*(down ? 6 : 2) - (down ? 3 : 0));
    const wide = at.has('1,0') || at.has('0,1') && at.has('1,1'), want = down ? (wide ? 3 : 1) : Math.max(2, Math.ceil(list.length/(S ? 4.5 : P ? 2.6 : wide ? 4 : 3.4)));
    for (let n = 1; n < 8 && set.length < want; n++) for (const s of mid > from || stalls ? [1, -1] : [-1, 1]){ const at = from + s*(n*step + jig(n*s)), k = down ? at : fits(at); if (set.length < want && k > 6 && k < M - 8) add(k); }
    return set.sort((a, b) => a - b);
  };
  const cols = lines(true).filter(x => count(M, y => [0, 1, 2].every(i => paved(x + i, y))) > 12), rows = lines(false).filter(y => count(M, x => [0, 1, 2, ...(kit.beside ? [3, 4] : [])].every(i => paved(x, y + i))) > 12);      // where the look may stand right to the end of the map, room for the trees there
  if (!cols.length || !rows.length) return { why:'no room for streets' };
  const strips = [], strip = (x0, y0, x1, y1) => { if (x1 >= x0 && y1 >= y0) strips.push([x0, y0, x1, y1]); };
  // a street from where it crosses the others, on both ways as far as it is wanted and the ground lets it
  const run = (from, to, line) => { let k = from; const s = Math.sign(to - from) || 1; while (k !== to && line(k + s)) k += s; return k; };
  const rowOk = y => x => [0, 1, 2].every(i => paved(x, y + i)), colOk = x => y => [0, 1, 2].every(i => paved(x + i, y));
  const crossed = new Set();
  rows.forEach((y, n) => {
    const on = cols.filter(x => [0, 1, 2].every(i => rowOk(y)(x + i))); if (!on.length) return;
    // columns joined to each other along this row, starting from the one nearest the middle
    const home = on.slice().sort((a, b) => Math.abs(a - middle[0]) - Math.abs(b - middle[0]))[0], lo = run(home, 1, rowOk(y)), hi = run(home, M - 2, rowOk(y)), met = on.filter(x => x >= lo && x + 2 <= hi);
    const skip = met.length > 1 && rows.length > 2 && rnd(3, n) < 0.25, kept = skip ? [home] : met;        // now and then a street stops short of the next, so blocks differ
    strip(Math.max(lo, Math.min(...kept) - Math.round(LEAST + rnd(4, n)*(REACH - LEAST))), y, Math.min(hi, Math.max(...kept) + 2 + Math.round(LEAST + rnd(5, n)*(REACH - LEAST))), y + WIDE - 1);
    for (const x of kept) crossed.add(`${x},${y}`);
  });
  for (const x of cols){ const ys = rows.filter(y => crossed.has(`${x},${y}`)); if (!ys.length) continue;
    for (let k = 0; k < ys.length - 1; k++) if (run(ys[k], ys[k + 1], colOk(x)) === ys[k + 1]) strip(x, ys[k], x + WIDE - 1, ys[k + 1] + WIDE - 1); }
  let road = new Set(); for (const [x0, y0, x1, y1] of strips) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) road.add(id(x, y));
  const inner = new Set(road);                             // the streets themselves, without the ways in and the parks' paths
  // every way in, straight to the nearest street it meets, or round one corner to one
  const ends = [], grass = new Set(), pathOf = p => { const v = p.side === 'N' || p.side === 'S', far = p.side === 'S' ? (p.q.y + 1)*N - 1 : p.side === 'E' ? (p.q.x + 1)*N - 1 : (v ? p.q.y : p.q.x)*N, s = p.side === 'N' || p.side === 'W' ? 1 : -1;
    const cell = (d, i, k = p.k) => v ? [k + i, far + s*d] : [far + s*d, k + i], all = road, free = (d, k) => [0, 1, 2].every(i => { const [x, y] = cell(d, i, k); return inCity(x, y) && clear(x, y) && !inPark(x, y, 1); });
    const hit = (d, k) => [0, 1, 2].every(i => all.has(id(...cell(d, i, k))));
    let found = null; const cells = [];
    for (let d = 0; d < M && (d < 2 || free(d, p.k)); d++){
      if (d > 1 && hit(d, p.k)){ if (!found || d < found.cost) found = { cost:d, way:cells.slice() }; break; }
      for (let i = 0; i < 3; i++) cells.push(cell(d, i));
      if (d > 5) for (const t of [-1, 1]) for (let e = 1; e < 44; e++){                            // a corner here: three tiles deep, d - 2 to d
        const k = t > 0 ? p.k + 2 + e : p.k - e, col = [0, 1, 2].map(j => v ? [k, far + s*(d - j)] : [far + s*(d - j), k]);
        if (col.every(c => all.has(id(...c)))){ const cost = d + e + 3; if (!found || cost < found.cost){ const side = []; for (let g = 1; g < e; g++) for (let j = 0; j < 3; j++){ const kk = t > 0 ? p.k + 2 + g : p.k - g; side.push(v ? [kk, far + s*(d - j)] : [far + s*(d - j), kk]); } found = { cost, way:[...cells, ...side] }; } break; }
        if (!col.every(([x, y]) => inCity(x, y) && clear(x, y) && !inPark(x, y)) || col.some(c => all.has(id(...c)))) break; }
    }
    return found; };
  for (const p of ports.slice().sort((a, b) => a.quiet - b.quiet)){ const f = pathOf(p); if (!f) return { why:`no way in from the ${p.side} side of (${p.q.x}, ${p.q.y})` };
    for (const c of f.way) (p.quiet ? grass : road).add(id(...c)); ends.push(p); }
  for (const c of grass) if (road.has(c)) grass.delete(c);
  // the parks' own paths: round the pond, and out to the streets beside them
  const fences = parks.map(p => dressPark(p, road, grass, id, ok, M));
  road = T.close(road, M); for (const c of road) if (!inCity(c % M, (c/M) | 0) || !clear(c % M, (c/M) | 0)) return { why:'a street runs into something' };
  if (!T.tidy(road, M)) return { why:'streets too close together' };
  // ---- buildings, each with its door on a street
  const built = [], plaza = new Set(), fence = new Set(fences.flatMap(f => [...f.keys()])), fronts = new Map(Object.keys(kit).filter(k => kit[k].door).map(k => { const all = T.aprons(kit, k), off = f => Math.abs(f[0] + (f[1] >> 1) - kit[k].door[0]); return [k, S ? all.sort((a, b) => off(a) - off(b)) : all]; }));      // Lilycove's fronts take a step anywhere: right under the door
  const order = [...SERVICES.filter(s => list.includes(s)), ...list.filter(b => (kit[b] || {}).plaza), ...list.filter(b => !SERVICES.includes(b) && !(kit[b] || {}).plaza && !SIGHTS.includes(b)), ...list.filter(b => SIGHTS.includes(b))]; let left = 0, spread = 0;
  // nothing stands across the line between two squares, or right on it
  const astride = (x, y, w, h) => Math.floor(x/N) !== Math.floor((x + w - 1)/N) || Math.floor(y/N) !== Math.floor((y + h - 1)/N) || x % N === 0 || y % N === 0 || (x + w) % N === 0 || (y + h) % N === 0;
  const gardens = [], clash = (x, y, w, h) => [...built, ...gardens].some(o => x < o.x + o.w + T.GAP && o.x < x + w + T.GAP && y < o.y + o.h + T.GAP && o.y < y + h + T.GAP);
  const bare = (x, y, w, h) => { for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) if ((j < h && road.has(id(x + i, y + j))) || grass.has(id(x + i, y + j)) || fence.has(id(x + i, y + j)) || (!road.has(id(x + i, y + j)) && !ok(x + i, y + j))) return false; return true; };
  for (const [k, what] of order.entries()){
    // a fenced garden takes a place on the street now and then, as a house would
    if (!P && !S && k % PER_GARDEN === PER_GARDEN - 1){ const [w, h] = GARDEN; let pick = null;
      for (const c of road){ const x = c % M, y = ((c/M) | 0) - h - 1; if (road.has(c - M) || !Array.from({ length:w }, (_, i) => c + i).every(d => road.has(d) && !road.has(d - M)) || y < 1 || astride(x, y, w, h) || clash(x, y, w, h) || !bare(x, y, w, h)) continue;
        const cost = Math.hypot(x + w/2 - middle[0], y + h - middle[1]) + 16*rnd(7, k, x, y); if (!pick || cost < pick.cost) pick = { cost, x, y, w, h }; }
      if (pick) gardens.push(pick); }
    const b = P ? P.pieces[what] : kit[what], [dx, dy] = b.door || [b.w >> 1, b.h - 1], lawn = !P && what === 'house' && k % T.GRASSY === 5; let pick = null;
    // a market is a wide place in the street: its floor is street, its stalls stand on it
    if (b.plaza){
      for (const c of road){ const x = c % M, y = ((c/M) | 0) - b.h; if (y < 1 || road.has(c - M) || astride(x, y, b.w, b.h) || clash(x, y, b.w, b.h) || !Array.from({ length:b.w }, (_, i) => c + i).every(d => road.has(d) && !road.has(d - M)) || !bare(x, y, b.w, b.h) || x % N < 3 || (x + b.w) % N > N - 3 || ![0, b.w - 1].every(i => [1, 2, 3].every(j => ok(x + i, y - j)))) continue;      // room for the trees behind it and at the next square
        const cost = Math.hypot(x + b.w/2 - middle[0], y + b.h/2 - middle[1]) + 12*rnd(6, k, x, y); if (!pick || cost < pick.cost) pick = { cost, x, y }; }
      if (!pick) return { why:'no place for the market' };
      for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++){ const c = id(pick.x + i, pick.y + j); road.add(c); plaza.add(c); }
      if (!T.tidy(road, M)) return { why:'streets too close together' };
      built.push({ id:what, x:pick.x, y:pick.y, w:b.w, h:b.h, front:'paving', blind:true, door:[pick.x + dx, pick.y + dy] }); continue; }
    // what nobody enters needs no street: it stands where there is room, near the middle
    if (!b.door){ let best = null;
      for (let y = 3; y < M - b.h - 3; y++) for (let x = 3; x < M - b.w - 3; x++){ const cost = Math.hypot(x + b.w/2 - middle[0], y + b.h/2 - middle[1]) + 14*rnd(6, k, x >> 2, y >> 2); if (best && cost >= best.cost) continue;
        if (astride(x, y, b.w, b.h) || clash(x, y, b.w, b.h) || !built.some(o => x < o.x + o.w + 7 && o.x < x + b.w + 7 && y < o.y + o.h + 7 && o.y < y + b.h + 7)) continue; let free = true;      // among the others, not on its own
        for (let j = -3; j < b.h + 3 && free; j++) for (let i = -3; i < b.w + 3; i++){ const c = id(x + i, y + j); if (!ok(x + i, y + j) || (i >= -1 && j >= -1 && i <= b.w && j <= b.h && (road.has(c) || grass.has(c)))){ free = false; break; } }
        if (free) best = { cost, me:{ id:what, x, y, w:b.w, h:b.h, front:'paving', cells:b.cells, blind:true, door:[x + dx, y + dy] } }; }
      if (best) built.push(best.me); else left++; continue; }
    // right on the street, or a tile back with dirt up to the door; now and then with grass before it, as in Petalburg City
    for (const [gap, notch] of P ? [[b.h - dy, null]] : lawn ? [[1, null]] : [[0, null], ...fronts.get(what).map(f => [1, f])])
    for (const c of road){ const sx = c % M, sy = (c/M) | 0; if (road.has(c - M) || plaza.has(c)) continue;             // the top edge of a street, under the door
      const x = sx - dx, y = P ? sy - 1 - b.h : sy - gap - b.h; if ((!P && dy !== b.h - 1) || y < 1 || x < 1) continue;
      if (astride(x, y, b.w, b.h)) continue;
      const cost = (P ? 0.8 : 0.7)*Math.hypot(x + b.w/2 - middle[0], (y + b.h - middle[1])*1.1) + (what === 'house' ? 0.35*T.next(built, x, y, b) + 5*rnd(6, k, x, y) - (lawn ? 4 : 0) : 3*rnd(6, k, x, y)) - (parks.some(p => Math.abs(sy - (p.y0 - 4)) < 3 && x > p.x0 && x < p.x1) ? 7 : 0);
      if (pick && cost >= pick.cost) continue;
      const me = { id:what, x, y, w:b.w, h:b.h, door:[x + dx, y + dy], front:P ? 'paving' : lawn ? 'grass' : 'dirt', ...(P ? { cells:b.cells, ...(b.door ? {} : { blind:true }) } : {}) }, step = notch ? Array.from({ length:notch[1] }, (_, i) => id(x + notch[0] + i, sy - 1)) : [];
      if (clash(x, y, b.w, b.h) || (built.length && !built.some(o => x < o.x + o.w + 12 && o.x < x + b.w + 12 && y < o.y + o.h + 12 && o.y < y + b.h + 12))) continue;      // close to another
      let free = true; for (let j = -side; j < b.h + (P ? 1 : gap) && free; j++) for (let i = -side; i < b.w + side; i++) if (road.has(id(x + i, y + j)) || grass.has(id(x + i, y + j)) || fence.has(id(x + i, y + j)) || !ok(x + i, y + j)){ free = false; break; }
      if (!free || ((lawn || P) && ![0, 1, 2].every(i => road.has(id(sx - 1 + i, sy)))) || (notch && !step.every(c => road.has(c + M) && !road.has(c)))) continue;
      if (!lawn && !P){ const all = notch ? new Set([...road, ...step]) : road; if (!T.touches(kit, me, all, M) || (notch && !T.tidy(all, M))) continue; }
      pick = { cost, me, step };
    }
    if (!pick){ if (SERVICES.includes(what)) return { why:`no place for the ${what}` }; left++; continue; }
    for (const c of pick.step) road.add(c); built.push(pick.me); spread += pick.cost;
  }
  if (!built.some(b => /house|tan/i.test(b.id))) return { why:'no place for a house' };
  // ---- ways nobody walks: towards a grass trail the street ends at its last door, and a street with no door left is taken back
  const before = new Set(road); T.trimStubs(road, built, M, c => !inCity(c % M, (c/M) | 0) || edgeCell(c, M, N, inCity)); if (!T.tidy(road, M)) return { why:'streets too close together' };
  if (!built.every(o => o.front !== 'dirt' ? P || o.blind || road.has(id(o.door[0], o.door[1] + 2)) : T.touches(kit, o, road, M))) return { why:'a street that ends at a door' };
  // what was street between a trail and the last door is part of the trail
  { const gone = new Set([...before].filter(c => !road.has(c))), next = c => [c - 1, c + 1, c - M, c + M], todo = [...grass]; for (const c of todo) for (const d of next(c)) if (gone.has(d) && !grass.has(d)){ grass.add(d); todo.push(d); } }
  for (const c of grass) if (road.has(c)) grass.delete(c);
  if (!whole(road, grass, ends, M, parks)) return { why:'a street cut off' };
  // the buildings stand close together: how far they are from their own middle, on average
  const heart = [0, 1].map(d => built.reduce((n, b) => n + (d ? b.y + b.h/2 : b.x + b.w/2), 0)/built.length), wide = built.reduce((n, b) => n + Math.hypot(b.x + b.w/2 - heart[0], b.y + b.h/2 - heart[1]), 0)/built.length;
  // and no long stretch of bare road between one part and the next
  const apart = [0, 1].reduce((n, d) => { const at = built.map(b => d ? b.y + b.h/2 : b.x + b.w/2).sort((a, b) => a - b); return n + at.slice(1).reduce((m, v, k) => Math.max(m, v - at[k] - 16), 0); }, 0);
  let ground = null;
  if (P){
    ground = paintCity({ find:kit.find, M, N, streets:new Set([...inner].filter(c => road.has(c))), road, buildings:built, P, room:(x, y) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (!ok(x + i, y + j)) return false; return true; }, legal:kit.legal, dirt:kit.dirt, grass:kit.grass, flower:kit.flower, rnd });
    if (ground.why) return ground;
    for (const c of ground.paint.keys()) grass.delete(c);
  }
  // the core: what is near a building, a park or a street between them. The rest of the squares is wild
  const core = new Uint8Array(M*M); { const near = (x0, y0, x1, y1, d) => { for (let y = Math.max(0, y0 - d); y <= Math.min(M - 1, y1 + d); y++) for (let x = Math.max(0, x0 - d); x <= Math.min(M - 1, x1 + d); x++) core[id(x, y)] = 1; };
    for (const b of built) near(b.x, b.y, b.x + b.w - 1, b.y + b.h - 1, CORE); for (const p of parks) near(p.x0, p.y0, p.x1, p.y1, 2); for (const c of inner) if (road.has(c)) near(c % M, (c/M) | 0, c % M, (c/M) | 0, CORE - 1); }
  // the streets in the city's own tiles, as far in as those may stand; the ways in stay the region's dirt
  if (S){
    const own = new Set([...road].filter(c => deep(c % M, (c/M) | 0))), on = (x, y) => road.has(id(x, y)), key = c => { const x = c % M, y = (c/M) | 0, [n, s, w, e] = [on(x, y - 1), on(x, y + 1), on(x - 1, y), on(x + 1, y)]; return [n && w, n && e, s && w, s && e].map(v => v ? 'B' : 'A').join(''); };
    const inside = c => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => road.has(c + j*M + i) ? 'B' : 'A').join('');      // a corner with street on both its sides
    const tile = c => { const set = own.has(c) ? S : kit.dirt, k = key(c); return k === 'BBBB' ? set.corners[inside(c)] ?? set.fill : set.corners[k]; };
    // the two meet only straight across a street: where a way in runs or turns right on that line, it stays dirt until it is past it
    const askew = c => [[0, c, c + 1], [0, c - 1, c], [1, c, c + M], [1, c - M, c]].filter(([d, a, b]) => road.has(a) && road.has(b) && !kit.legal(d, tile(a), tile(b)));
    for (const todo = [...own]; todo.length;){ const c = todo.pop(); if (!own.has(c) || !askew(c).some(([, a, b]) => !own.has(a) || !own.has(b))) continue;
      if (inner.has(c)) return { why:'a street that leaves the city askew' }; own.delete(c); todo.push(c - 1, c + 1, c - M, c + M); }
    if ([...own].some(c => askew(c).length)) return { why:'a street that leaves the city askew' };
    const paint = new Map([...own].map(c => [c, tile(c)]));
    ground = { paint, stone:own };
  }
  const open = openGround(); let parkGround = null, parkRects = null;
  return { M, road, grass, ...(ground || {}), buildings:built, parks, open, core, paved:!!P, dress(used, number){ const decor = decorate(open, used, number); this.held = parkGround; this.gardens = parkRects; return decor; }, score:left*80 + wide*6 + apart*4 + spread + road.size*0.05 + (before.size - road.size)*0.02 };

  // a park's path runs on to the street above or below it, a tile of grass short of it, where the ground between is free
  function joinPath({ x, y, way }, out, free){
    way.forEach((p, d) => { if (!p) return; const s = d ? 1 : -1, x0 = x + p.x, from = y + p.y, row = (k, a, b, f) => { for (let i = a; i < b; i++) if (!f(id(x0 + i, from + s*k))) return false; return true; }; let k = 1;
      while (k <= PATH && !row(k, 0, p.n, c => road.has(c))){ if (!row(k, k > 1 ? -1 : 0, p.n + (k > 1 ? 1 : 0), free)) return; k++; }
      if (k > PATH || k < 4) return;
      const put = (j, base) => { for (let i = 0; i < p.n; i++) out.set(id(x0 + i, from + s*j), DIRT[base + (i === 0 ? 0 : i === p.n - 1 ? 2 : 1)]); };
      for (let j = 0; j < k - 2; j++) put(j, 3); put(k - 2, d ? 6 : 0); });
  }

  // ---- what a street looks like anywhere in the city: the parks' fence, flower beds in the yards and by the streets, and
  // the fenced gardens. Returns a map of tile to metatile
  function decorate(open, used, number){
    const yards = used.yards = used.yards || { n:Math.floor(rnd(34)*YARDS.length) + (number || 0) };      // no two gardens alike either, till all have been used
    const out = new Map(fences.flatMap(f => [...f])), taken = new Uint8Array(M*M), hold = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (x >= 0 && y >= 0 && x < M && y < M) taken[id(x, y)] = 1; };
    for (const c of [...road, ...grass, ...out.keys()]) taken[c] = 1;
    for (const b of built) hold(b.x, b.y, b.x + b.w - 1, b.y + b.h - 1);
    const free = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (x < 0 || y < 0 || x >= M || y >= M || taken[id(x, y)] || !open[id(x, y)]) return false; return true; };
    const bed = (x, y, w, h) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) out.set(id(x + i, y + j), FLOWER); hold(x - 1, y - 1, x + w, y + h); };
    // gardens: a fence open towards the street, flowers inside
    for (const [k, { x, y, w, h }] of gardens.entries()){
      for (let i = 0; i < w; i++) for (let j = 0; j < h; j++){ const l = i === 0, r = i === w - 1, t = j === 0, b = j === h - 1; if (!l && !r && !t && !b) continue; if (b && i > 1 && i < w - 2) continue;
        out.set(id(x + i, y + j), t ? (l ? POST.tl : r ? POST.tr : POST.rail) : b ? (l ? POST.bl : r ? POST.br : POST.rail) : POST.post); }
      YARDS[(yards.n++) % YARDS.length].cells.forEach((t, i) => { if (t !== null) out.set(id(x + 1 + i % (w - 2), y + 1 + ((i/(w - 2)) | 0)), t); }); hold(x - 1, y - 1, x + w, y + h); }
    if (P) return furnish(out, taken, open, used, number);
    // a bed at the foot of a house, between it and the next, where there is one
    for (const [k, b] of built.entries()) if (b.id === 'house' && rnd(8, k) < 0.6){ const x = b.x + b.w, y = b.y + b.h - 1, below = [-1, 0, 1, 2].map(i => road.has(id(x + i, y + 1)));
      if (free(x, y, x + 1, y) && !astride(x, y, 2, 1) && !road.has(id(x + 2, y)) && !built.some(o => o.id !== 'house' && o.x === x + 2 && o.y <= y && y < o.y + o.h) && (below.every(v => v) || !below[1] && !below[2])) {      // no flower stands over the corner of a street, or against its side or a shop's wall
         out.set(id(x, y), FLOWER); out.set(id(x + 1, y), FLOWER); taken[id(x, y)] = taken[id(x + 1, y)] = 1; } }
    if (S) return furnish(out, taken, open, used, number);                                   // more varied pieces, and its pools, take that place
    // beds along the streets' lower side, and along the paths of the parks
    for (const c of [...road].sort((a, b) => a - b)){ const x = c % M, y = ((c/M) | 0) + 2; if (road.has(c + M) || rnd(9, (x/7) | 0, y) > 0.45 || x % 7 !== 2 || !free(x - 1, y - 1, x + 3, y + 2)) continue; bed(x, y, 3, 2); }
    return furnish(out, taken, open, used, number);
  }
  // ponds, trees and gardens wherever the ground is still bare
  function furnish(out, taken, open, used, number){
    if (ground) for (const c of ground.paint.keys()) taken[c] = 1;
    for (const [c, t] of fillCity({ M, astride, rnd, ponds:parks.length ? 0 : 2, mall:S && built.some(b => b.id === 'museum') ? built.find(b => b.id === 'museum').door : null, at:(x, y) => open[id(x, y)] && core[id(x, y)] && !taken[id(x, y)] })) out.set(c, t);
    // parks round the core, each with a way to the streets; one nobody could walk to is not set
    const wilds = c => inCity(c % M, (c/M) | 0) && clear(c % M, (c/M) | 0) && !taken[c] && !(out.has(c) && !SOFT.includes(out.get(c))), step = c => [c - 1, c + 1, c - M, c + M].filter(d => d >= 0 && d < M*M);
    const met = new Set([...road, ...grass]); for (const c of met) for (const d of step(c)) if (open[d] && wilds(d)) met.add(d);
    const by = (x, y) => inCity(x, y) && clear(x, y) && !taken[id(x, y)] && !out.has(id(x, y)), mine = new Set(); parkRects = [];
    for (const { cells, x, y, w, h, way, name } of placeParks({ M, N, middle, rnd, used, by, city:number, at:(x, y) => by(x, y) && !core[id(x, y)] })){
      const shut = c => cells.has(c) && cells.get(c) !== null && !SOFT.includes(cells.get(c)), from = new Map(); let end = -1;
      for (let i = -1; i <= w; i++) for (const c of [id(x + i, y - 1), id(x + i, y + h)]) from.set(c, -1);
      for (const c of from.keys()){ if (met.has(c)){ end = c; break; } for (const d of step(c)) if (!from.has(d) && wilds(d) && !shut(d) && Math.floor((d % M)/N) === Math.floor((c % M)/N) && Math.floor(((d/M) | 0)/N) === Math.floor(((c/M) | 0)/N)) from.set(d, c); }      // not over a line between two squares, which only opens where it is wide
      if (end < 0){ used.delete(name); continue; }
      for (const [c, t] of cells){ if (t !== null) out.set(c, t); mine.add(c); }
      for (let j = -1; j <= h + 1; j++) for (let i = -1; i <= w; i++){ const c = id(x + i, y + j); open[c] = 1; mine.add(c); }      // two rows below, for the crowns of the trees there
      parkRects.push({ name, x, y, w, h });
      joinPath({ x, y, way }, out, c => cells.get(c) === null || (wilds(c) && !out.has(c)));
      for (let c = end; c >= 0; c = from.get(c)) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++){ const d = c + j*M + i; if (wilds(d)){ open[d] = 1; met.add(d); } } }
    parkGround = mine;
    return out;
  }
  function openGround(){
    const open = new Uint8Array(M*M), grow = (x0, y0, x1, y1, d) => { for (let y = y0 - d; y <= y1 + d; y++) for (let x = x0 - d; x <= x1 + d; x++) if (inCity(x, y) && clear(x, y)) open[id(x, y)] = 1; };
    for (const c of road){ const x = c % M, y = (c/M) | 0; grow(x, y, x, y, NEAR); }
    for (const c of grass){ const x = c % M, y = (c/M) | 0; grow(x, y, x, y, 1); }
    for (const b of [...built, ...gardens]) grow(b.x, b.y, b.x + b.w - 1, b.y + b.h - 1, 2);
    for (const p of parks) grow(p.x0, p.y0, p.x1, p.y1, 3);
    if (ground) for (const c of ground.paint.keys()){ const x = c % M, y = (c/M) | 0; grow(x, y, x, y, 1); }
    // no woods or rock between two streets: a city is open from one side to the other
    const was = open.slice(), between = (c, step, n) => { for (const s of [-step, step]){ let k = 1; while (k <= n && inCity((c + s*k) % M, ((c + s*k)/M) | 0) && !was[c + s*k]) k++; if (k > n || !was[c + s*k]) return false; } return true; };
    for (let y = 0; y < M; y++) for (let x = 0; x < M; x++){ const c = id(x, y); if (!was[c] && inCity(x, y) && clear(x, y) && (between(c, 1, BETWEEN) || between(c, M, BETWEEN))) open[c] = 1; }
    // small woods between the streets open too
    const seen = new Uint8Array(M*M);
    for (let c0 = 0; c0 < M*M; c0++) if (!open[c0] && !seen[c0] && inCity(c0 % M, (c0/M) | 0)){ const part = [c0]; seen[c0] = 1; let rim = false;
      for (const c of part) for (const [dx, dy] of Object.values(OUT)){ const x = c % M + dx, y = ((c/M) | 0) + dy; if (!inCity(x, y)){ rim = true; continue; } const d = id(x, y); if (!open[d] && !seen[d]){ seen[d] = 1; part.push(d); } }
      if (!rim && part.length < POCKET) for (const c of part) if (clear(c % M, (c/M) | 0)) open[c] = 1; }
    // a way on from every square into the next one of its city, five tiles wide, where the streets leave none
    const roomy = (x, y) => { for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (!inCity(x + i, y + j) || !clear(x + i, y + j)) return false; return true; };
    let from = null;
    for (const q of at.values()) for (const [dx, dy] of [[1, 0], [0, 1]]) if (at.has(`${q.x + dx},${q.y + dy}`)){
      const line = Array.from({ length:N }, (_, k) => dx ? id((q.x + 1)*N - 1, q.y*N + k) : id(q.x*N + k, (q.y + 1)*N - 1)), step = dx ? 1 : M; let run = 0, most = 0; for (const c of line){ run = open[c] && open[c + step] ? run + 1 : 0; most = Math.max(most, run); }
      if (most > 5) continue;
      if (!from){ from = new Map(); for (let c = 0; c < M*M; c++) if (open[c]) from.set(c, [-1, 0]); for (const [c, [, n]] of from) for (const d of [c - 1, c + 1, c - M, c + M]) if (d >= 0 && d < M*M && !from.has(d) && roomy(d % M, (d/M) | 0)) from.set(d, [c, n + 1]); }
      const best = line.slice(2, -2).filter(c => from.has(c) && from.has(c + step) && roomy(c % M, (c/M) | 0) && roomy((c + step) % M, ((c + step)/M) | 0)).map(c => [from.get(c)[1] + from.get(c + step)[1], c]).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0]; if (!best) continue;
      for (let c of [best[1], best[1] + step]) for (; c >= 0; c = from.get(c)[0]) grow(c % M, (c/M) | 0, c % M, (c/M) | 0, 2); }
    // and no clearing nobody gets to
    const on = [...road, ...grass], met = new Set(on); for (const c of on) for (const [dx, dy] of Object.values(OUT)){ const x = c % M + dx, y = ((c/M) | 0) + dy, d = id(x, y); if (inCity(x, y) && open[d] && !met.has(d)){ met.add(d); on.push(d); } }
    for (let c = 0; c < M*M; c++) if (!met.has(c)) open[c] = 0;
    return open;
  }
}
const count = (n, f) => { let c = 0; for (let k = 0; k < n; k++) if (f(k)) c++; return c; };
const edgeCell = (c, M, N, inCity) => { const x = c % M, y = (c/M) | 0; return Object.values(OUT).some(([dx, dy]) => !inCity(x + dx, y + dy)); };
// Lays a park's paths into road and returns its fence: a map of tile to the piece that stands there. Vanilla's own fence, as
// round Route 117's fields and Slateport's market: posts down the sides, a rail along the top and the bottom.
const POST = { tl:312, rail:329, tr:313, post:320, bl:328, br:306 };
function dressPark(p, road, grass, id, ok, M){
  const paths = p.ring.slice();
  // a gate to a street above and one below, straight from the ring; Emerald has no end piece for a gap in the sides that fits open grass
  const out = [[0, -1, p.cx, p.y0], [0, 1, p.cx, p.y1]];
  for (const [, dy, x, y] of out) for (let d = 1; d <= 6; d++){ const line = [0, 1, 2].map(i => [x + i, y + dy*d]);
    if (line.every(c => road.has(id(...c)))){ const ring = dy < 0 ? p.ring[0][1] : p.ring[1][3], to = y + dy*(d - 1); paths.push([x, Math.min(ring, to), x + 2, Math.max(ring, to)]); break; }
    if (!line.every(c => ok(...c))) break; }
  for (const [x0, y0, x1, y1] of paths) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) road.add(id(x, y));
  const fence = new Map(), way = (x, y) => road.has(id(x, y)) || grass.has(id(x, y));
  for (let y = p.y0; y <= p.y1; y++) for (let x = p.x0; x <= p.x1; x++){
    const l = x === p.x0, r = x === p.x1, t = y === p.y0, b = y === p.y1; if (!l && !r && !t && !b) continue;
    if ([-1, 0, 1].some(d => l || r ? way(x, y + d) : way(x + d, y))) continue;
    fence.set(id(x, y), t ? (l ? POST.tl : r ? POST.tr : POST.rail) : b ? (l ? POST.bl : r ? POST.br : POST.rail) : POST.post); }
  return fence;
}
// every way in, every door and every park still joined
function whole(road, grass, ends, M, parks){
  const on = new Set([...road, ...grass]), todo = [[...on][0]], seen = new Set(todo);
  for (const c of todo) for (const d of [c - 1, c + 1, c - M, c + M]) if (on.has(d) && !seen.has(d)){ seen.add(d); todo.push(d); }
  return seen.size === on.size;
}

// One square's part of a laid city: { road, past, reserved, openings, buildings, walls, open }, in the square's own tiles.
// A side towards another square of the city is open wherever both squares are; openings of other sides are the caller's.
function cutSquare(plan, q, N, clear, stateOf, kit, has){
  const { M } = plan, X0 = q.x*N, Y0 = q.y*N, id = (x, y) => (Y0 + y)*M + X0 + x, own = c => { const x = c % M - X0, y = ((c/M) | 0) - Y0; return x >= 0 && y >= 0 && x < N && y < N ? y*N + x : -1; };
  const road = new Set(), reserved = new Uint8Array(N*N), openings = {}, walls = new Map(), paint = new Map(), stone = new Set(), buildings = [], open = new Uint8Array(N*N), wild = new Uint8Array(N*N);
  // is there street just past the square's edge? undefined where that is outside the city
  const past = (x, y) => has(Math.floor((X0 + x)/N), Math.floor((Y0 + y)/N)) ? plan.road.has(id(x, y)) : undefined;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++){ const c = y*N + x, g = id(x, y); open[c] = plan.open[g]; wild[c] = plan.core[g] || plan.held.has(g) ? 0 : 1;
    if (plan.grass.has(g)) reserved[c] = 2;
    if (plan.paint && plan.paint.has(g)){ const s = plan.paint.get(g); if (kit.walk(s)){ reserved[c] = 2; paint.set(c, s); } else walls.set(c, s); if (plan.stone.has(g)) stone.add(c); continue; }
    if (!plan.road.has(g)) continue;
    road.add(c); reserved[c] = 1; }
  for (const b of plan.buildings){ const at = own(b.y*M + b.x); if (at < 0) continue; const x = at % N, y = (at/N) | 0;
    { const { cells, blind, ...rest } = b; buildings.push({ ...rest, x, y, ...(blind ? { door:null } : { door:[b.door[0] - X0, b.door[1] - Y0] }) }); }
    if (plan.paved) continue;
    for (let j = -1; j <= b.h; j++) for (let i = -1; i <= b.w; i++){ const c = (y + j)*N + x + i; if (i >= 0 && j >= 0 && i < b.w && j < b.h){ const s = kit[b.id].cells[j*b.w + i]; if (s !== kit.grass) walls.set(c, s); else if (!reserved[c]) reserved[c] = 2; } else if (!reserved[c]) reserved[c] = 2; } }
  for (const [g, tile] of plan.decor){ const c = own(g); if (c >= 0) walls.set(c, stateOf(tile)); }
  const solid = g => (plan.decor.has(g) && !SOFT.includes(plan.decor.get(g))) || !!(plan.paint && plan.paint.has(g) && !kit.walk(plan.paint.get(g)));
  for (const [side, [dx, dy]] of Object.entries(OUT)) if (has(q.x + dx, q.y + dy)){
    // on the paving every tile is known: open where the player can walk on both sides
    const known = k => { const x = dx ? (dx > 0 ? N - 1 : 0) : k, y = dy ? (dy > 0 ? N - 1 : 0) : k, both = [id(x, y), id(x + dx, y + dy)]; return !!plan.paint && both.every(g => plan.paint.has(g)) && both.every(g => kit.walk(plan.paint.get(g))); };
    const free = k => { const x = dx ? (dx > 0 ? N - 1 : 0) : k, y = dy ? (dy > 0 ? N - 1 : 0) : k; return [[x, y], [x + dx, y + dy]].every(([a, b]) => plan.open[id(a, b)] && !solid(id(a, b)) && clear(X0 + a, Y0 + b) && clear(X0 + a, Y0 + b - 1)); };
    const cells = []; for (let k = 0; k < N; k++){ let a = k, b = k; if (!free(k)) continue; while (a > 0 && free(a - 1)) a--; while (b < N - 1 && free(b + 1)) b++; if (b - a >= 3 || known(k)) cells.push((dy ? (dy > 0 ? N - 1 : 0) : k)*N + (dx ? (dx > 0 ? N - 1 : 0) : k)); }
    if (cells.length) openings[side] = cells;
    const kept = new Set(cells); for (let k = 0; k < N; k++){ const c = (dy ? (dy > 0 ? N - 1 : 0) : k)*N + (dx ? (dx > 0 ? N - 1 : 0) : k); if (!kept.has(c)) open[c] = 0; } }
  const parks = plan.gardens.flatMap(p => { const at = own(p.y*M + p.x); return at < 0 ? [] : [{ ...p, x:at % N, y:(at/N) | 0 }]; });
  return { road, past, reserved, openings, buildings, walls, open, wild, paint, stone, parks };
}
module.exports = { layCity, cutSquare, plantBlocks, PATTERNS, POST, FLOWER, TALL:13 };
