// D4: the floors of a cave. Rooms and passages are carved out of solid rock, then drawn with one of Emerald's own cave looks
// (rules-cave.json, from tools/overworld/buildCaveRules.py). How big, how winding, how many terraces and bridges: each kind of
// dungeon has its own numbers in overworld/dungeonStyles.json. Only neighbour pairs Emerald shows; a draw that needs another is
// thrown away and drawn anew, never repaired. Browser-loadable (OverworldCave).
//
//   ground    low floor, and terraces one level up that stairs lead to
//   bridges   Victory Road's, from terrace to terrace, always two walls up; the player walks over them and, on the low floor, under them
//   lakes     deep water to surf on, in a cove of its own; 'surfWay' puts the way on beyond one, in its alcove
//   walls     rock stands one level above what it borders, with a second and third wall behind the first here and there
//   ways      the first floor opens to the south, where the player came in; ladders join the floors, and the ladder on lies
//             far from the way in
(function (root){
'use strict';

const DRAWS = 6000, MARGIN = 4;            // least rock kept round a floor for its outer walls
const LOW = 0, HIGH = 1;

function rng(seed){ let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; }

// One floor's numbers out of a style.
function spec(style, k, goes){
  const pick = v => (Array.isArray(v) ? v[k] : v), [w, h] = style.floors[k];
  return { ...style, w, h, rooms:pick(style.rooms), bridges:pick(style.bridges), beaches:pick(style.beaches), machines:pick(style.machines || 0), lakes:pick(style.lakes || 0), surfWay:pick(style.surfWays || 0), steps:pick(style.ladderSteps), goes, entrance:k === 0, last:k === style.floors.length - 1 };
}

// One floor: { w, h, cells:[metatile, collision, elevation] by tile, ways:{ out, back, on, end }, bridges, walked } or null. ways: the
// tile of the way outside (first floor), of the ladder back and of the ladder on, or the far end of the last floor.
function floor(L, s, seed){
  const legal = L.legal || (L.legal = [L.east, L.south].map(p => new Set(p.map(([a, b]) => a*1024 + b))));
  for (let n = 0; n < DRAWS; n++){ const f = draw(L, s, rng((seed + n*7919) >>> 0), legal); if (f){ f.draws = n + 1; return f; } }
  return null;
}

function draw(L, spec, r, legal){
  const { w, h } = spec, no = why => { if (spec.why) spec.why(why); return null; };
  const int = (a, b) => a + Math.floor(r()*(b - a + 1)), at = (x, y) => y*w + x, N8 = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
  const mask = () => new Uint8Array(w*h), has = (m, x, y, out) => (x < 0 || y < 0 || x >= w || y >= h ? out : m[at(x, y)]), even = v => v & ~1;
  // what a block of 4 by 3 (or 3 by 3) fits into: drops every sliver a wall can't be drawn round
  const open = (m, bw) => { const o = mask(); for (let y = -2; y < h; y++) for (let x = 1 - bw; x < w; x++){ let ok = 1; for (let j = 0; j < 3 && ok; j++) for (let i = 0; i < bw && ok; i++) ok = has(m, x + i, y + j, 1); if (ok) for (let j = 0; j < 3; j++) for (let i = 0; i < bw; i++) if (has(m, x + i, y + j, 0)) o[at(x + i, y + j)] = 1; } return o; };
  const inner = (m, keep) => { const o = mask(); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o[at(x, y)] = m[at(x, y)] && N8.every(([i, j]) => has(m, x + i, y + j, 1)) && (!keep || keep[at(x, y)]) ? 1 : 0; return open(o, 3); };

  // everything starts and ends on an even column, so a wall never steps sideways by a single tile: Emerald's rims don't
  const air = mask(), high = mask(), tall = mask(), rooms = [], steps = int(...spec.wallHeight), edge = Math.max(MARGIN, even(steps + 2)), left = edge, right = even(w - edge) - 1, top = edge, foot = h - edge - 1;
  const carve = (x0, y0, x1, y1, m = air, v = 1) => { for (let y = Math.max(top, y0); y <= Math.min(foot, y1); y++) for (let x = Math.max(left, even(x0)); x <= Math.min(right, x1 | 1); x++) m[at(x, y)] = v; };
  const place = (bw, bh, gap) => { for (let t = 0; t < 80; t++){ const a = { w:bw, h:bh, x:even(int(left, right - bw + 1)), y:int(top, foot - bh + 1) }; if (a.x + bw - 1 > right || a.y + bh - 1 > foot || a.y < top) return null;
    if (rooms.every(b => a.x >= b.x + b.w + gap || b.x >= a.x + a.w + gap || a.y >= b.y + b.h + gap || b.y >= a.y + a.h + gap)) return a; } return null; };

  // a bridge's place: two terraces, each two walls high, with a gully between them and low ground all round. One may have no stairs
  const bridges = [];
  for (let k = 0; k < (L.bridge ? spec.bridges : 0); k++){
    const wide = [even(int(8, 11)), even(int(4, 9)), even(int(8, 11))], deep = int(6, 7), a = place(wide[0] + wide[1] + wide[2] + 4, deep + 5, 3); if (!a) return no('no room for a bridge');
    carve(a.x, a.y, a.x + a.w - 1, a.y + a.h - 1); const y0 = a.y + 2, wx = a.x + 2, bx = wx + wide[0], ex = bx + wide[1];
    for (const m of [high, tall]){ carve(wx, y0, bx - 1, y0 + deep - 1, m); carve(ex, y0, ex + wide[2] - 1, y0 + deep - 1, m); }
    bridges.push({ x0:bx - 1, x1:ex, rows:[y0 + 1, y0 + deep - 4], alone:r() < 0.6 ? (r() < 0.5 ? 'west' : 'east') : null, west:[wx + 3, y0 + 2], east:[ex + 3, y0 + 2] });
    rooms.push({ ...a, cx:bx + (wide[1] >> 1), cy:a.y + a.h - 2, fixed:true });
  }
  // coves for beaches: a box open to the north only
  const coves = [];
  for (let k = 0; k < (L.sand ? spec.beaches : 0); k++){
    const sea = L.deep && r() < (spec.deepPools || 0), n = even(sea ? int(12, 19) : int(8, 13)), t = sea ? int(8, 11) : int(5, 7), a = place(n, t + 4, 4); if (!a) return no('no room for a beach');
    a.deep = sea;
    carve(a.x, a.y, a.x + n - 1, a.y + a.h - 1); coves.push(a); rooms.push({ ...a, cx:a.x + (n >> 1), cy:a.y + 1, fixed:true, cove:true });
  }
  // coves for lakes, some with a neck narrower than the water
  const lakes = [];
  const overWater = !!L.lake && spec.surfWay > 0 && r() < spec.surfWay;                // the way on lies beyond the first lake
  if (L.lake) for (let k = Math.max(overWater ? 1 : 0, Math.floor(spec.lakes) + (r() < spec.lakes % 1 ? 1 : 0)); k > 0; k--){
    // with an alcove: dry ground north of the water, behind rock, that only a surfing player gets to
    const far = overWater && !lakes.length, hid = far || r() < (spec.alcoves || 0), n = even(far ? int(14, 19) : hid ? int(12, 17) : int(8, 15)), t = int(5, 8), up = hid ? 9 : 4, a = place(n, t + up, 4); if (!a) return no('no room for a lake');
    carve(a.x, a.y, a.x + n - 1, a.y + a.h - 1); const y0 = a.y + up, lake = { ...a, y0 }; let cx = a.x + (n >> 1);
    if (hid){ const west = r() < 0.5, m = even(far ? int(6, n - 8) : int(4, n - 7)), ax = west ? a.x : a.x + n - m, nx = west ? a.x + m + 4 : a.x, nw = n - m - 4;      // alcove, 4 of rock, neck
      carve(west ? a.x : a.x + nw, a.y + 3, west ? a.x + m + 3 : a.x + n - 1, y0 - 1, air, 0); carve(ax, y0 - 3, ax + m - 1, y0 - 1); lake.alcove = [ax, y0 - 3, ax + m - 1, y0 - 1]; cx = nx + (nw >> 1); }
    else { const step = int(2, 3); for (const [x, on] of [[a.x, r() < 0.5], [a.x + n - 2, n > 10 && r() < 0.5]]) if (on) carve(x, a.y, x + 1, y0 + step - 1, air, 0); }
    lakes.push(lake); coves.push({ ...a, lake:true }); rooms.push({ ...a, cx, cy:a.y + 1, fixed:true, cove:true });
  }
  for (let k = rooms.length; k < spec.rooms; k++){
    const a = place(even(int(...spec.roomWidth) + 1), int(...spec.roomHeight), 3); if (!a) break;
    a.cx = a.x + (a.w >> 1); a.cy = a.y + (a.h >> 1); carve(a.x, a.y, a.x + a.w - 1, a.y + a.h - 1);
    // most of a rough cave's rooms lose a corner or grow a bay
    if (r() < spec.roughness) for (let i = int(1, 2); i > 0; i--){ const q = int(0, 3), cw = even(int(2, Math.max(2, a.w >> 1))), ch = int(1, Math.max(1, a.h >> 1)), east = q & 1, south = q & 2;
      if (r() < 0.5) carve(east ? a.x + a.w - cw : a.x, south ? a.y + a.h - ch : a.y, (east ? a.x + a.w : a.x + cw) - 1, (south ? a.y + a.h : a.y + ch) - 1, air, 0);
      else carve(east ? a.x + a.w - 2 : a.x - cw + 2, a.y + int(0, 1), east ? a.x + a.w + cw - 3 : a.x + 1, a.y + a.h - 1 - int(0, 1)); }
    rooms.push(a);
  }
  if (rooms.length < 4) return no('too few rooms');
  // each room joined to the nearest one before it by a passage with a bend, and a few more passages for ways round
  const keep = mask(); for (const a of coves) for (let y = a.y + 3; y < a.y + a.h + 3; y++) for (let x = a.x - 3; x < a.x + a.w + 3; x++) if (y < h && x >= 0 && x < w) keep[at(x, y)] = 1;
  const was = air.slice();
  const cost = legs => { let n = 0; for (const [x0, y0, x1, y1] of legs) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) n += has(keep, x, y, 1) + has(high, x, y, 0); return n; };
  const join = (a, b) => { const t = Math.max(1, int(...spec.passageWidth) - 1), up = a.cove || b.cove ? t - 1 : 0, first = r() < 0.5;      // to a cove along its north side
    const legs = across => { const x = even(across ? b.cx : a.cx), y = (across ? a.cy : b.cy) - up; return [[even(Math.min(a.cx, b.cx)), y, Math.max(a.cx, b.cx) + 1, y + t], [x, Math.min(a.cy, b.cy) - up, x + t, Math.max(a.cy, b.cy) + 1]]; };
    const one = legs(first), two = legs(!first); for (const l of cost(two) < cost(one) ? two : one) carve(...l); };
  const far = (a, b) => Math.abs(a.cx - b.cx) + Math.abs(a.cy - b.cy), order = rooms.slice(); for (let i = order.length - 1; i > 0; i--){ const j = int(0, i); [order[i], order[j]] = [order[j], order[i]]; }
  const joined = [order.shift()];
  while (order.length){ let best = null; for (const a of order) for (const b of joined) if (!best || far(a, b) < best[2]) best = [a, b, far(a, b)]; join(best[0], best[1]); joined.push(best[0]); order.splice(order.indexOf(best[0]), 1); }
  for (let k = Math.round(spec.loops*rooms.length); k > 0; k--){ const a = rooms[int(0, rooms.length - 1)], near = rooms.filter(b => b !== a).sort((p, q) => far(a, p) - far(a, q)); join(a, near[int(1, Math.min(3, near.length - 1))]); }
  for (let c = 0; c < w*h; c++) if (keep[c]) air[c] = was[c];
  // terraces: a room or a part of one, a level up
  if (L.stairs) for (const a of rooms) if (!a.fixed && a.h >= 5 && r() < spec.terraces){ const part = a.w >= 10 && r() < 0.6 ? even(int(4, a.w - 4)) : 0, west = r() < 0.5; carve(a.x + (west ? 0 : part) - 2, a.y - 1, a.x + a.w - 1 - (west ? part : 0) + (part ? 0 : 2), a.y + a.h - int(2, 3), high); }

  const rock = open(air.map(v => 1 - v), 4), up1 = mask();
  for (let c = 0; c < w*h; c++) up1[c] = rock[c] || high[c] ? 1 : 0;
  const R1 = open(up1, 4), R2 = inner(R1, rock.map((v, c) => v | tall[c])), levels = [R1, R2], low = R1.map(v => 1 - v);
  while (levels.length < steps) levels.push(inner(levels[levels.length - 1], rock));     // the outer walls, a step further back each time

  // the walls: every tile of a level that borders ground below it
  const cand = new Array(w*h).fill(null), part = new Array(w*h).fill(null);
  for (let k = 0; k < levels.length; k++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){
    const m = levels[k]; if (!m[at(x, y)]) continue;
    const o = (i, j) => !has(m, x + i, y + j, 1), N = o(0, -1), S = o(0, 1), W = o(-1, 0), E = o(1, 0); if ((N && S) || (E && W)) return no('a wall too thin');
    const p = S ? (E ? 'SE' : W ? 'SW' : 'S') : N ? (W ? 'NW' : E ? 'NE' : 'N') : E ? 'E' : W ? 'W' : o(1, 1) ? 'inSE' : o(-1, 1) ? 'inSW' : o(1, -1) || o(-1, -1) ? 'inN' : null;
    if (!p) continue; if (part[at(x, y)]) return no('two walls on one tile');
    part[at(x, y)] = p + (k + 1); cand[at(x, y)] = L.wall[p];
  }
  // bridges from wall to wall, two tiles deep, over low ground that goes on to the north and south
  const terrace = c => !part[c] && R1[c] && (R2[c] ? tall[c] : 1), span = new Map(), stair = new Set(), fixed = new Map();
  for (const b of bridges){
    const [west, mid, east] = [0, 1, 2].map(i => L.bridge.map(row => row[i])), tiles = [west, west, mid, east, east], xs = [b.x0 - 1, b.x0, null, b.x1, b.x1 + 1];
    // the rows where both ends stand in walls that Emerald sets a bridge beside
    const good = y => ['E2', 'E1', null, 'W1', 'W2'].every((p, i) => !p || [0, 1].every(j => part[at(xs[i], y + j)] === p) && (cand[at(xs[i], y - 1)] || []).some(v => legal[1].has(v*1024 + tiles[i][0])) && (cand[at(xs[i], y + 2)] || []).some(v => legal[1].has(tiles[i][1]*1024 + v)))
      && [0, 1].every(j => terrace(at(b.x0 - 2, y + j)) && terrace(at(b.x1 + 2, y + j)));
    const rows = []; for (let y = b.rows[0]; y <= b.rows[1]; y++) if (good(y)) rows.push(y); if (!rows.length) return no('a bridge without its banks');
    b.y = rows[int(0, rows.length - 1)];
    for (const j of [0, 1]) for (let x = b.x0 - 1; x <= b.x1 + 1; x++){ const i = x < b.x0 ? 0 : x === b.x0 ? 1 : x < b.x1 ? 2 : x === b.x1 ? 3 : 4, c = at(x, b.y + j);
      if (i === 2 && !(low[at(x, b.y - 1)] && low[c] && low[at(x, b.y + 2)])) return no('no way under a bridge'); fixed.set(c, tiles[i][j]); span.set(c, i === 2 ? 'over' : 'bank'); }
  }
  // stairs: in a straight front of every terrace that has one, but for the one a bridge alone leads to
  // none out of an alcove: it is a surfer's own
  const pocket = c => lakes.some(l => l.alcove && c % w >= l.alcove[0] && c % w <= l.alcove[2] && Math.floor(c/w) >= l.alcove[1] && Math.floor(c/w) <= l.alcove[3]);
  const seen = new Int32Array(w*h), groups = [];
  for (let c = 0; c < w*h; c++) if (terrace(c) && !seen[c]){ const g = [c]; seen[c] = groups.length + 1; for (const d of g) for (const e of [d - 1, d + 1, d - w, d + w]) if (terrace(e) && !seen[e]){ seen[e] = seen[c]; g.push(e); } groups.push(g); }
  const alone = new Set(bridges.filter(b => b.alone).map(b => seen[at(...b[b.alone])]));
  for (const [i, g] of groups.entries()){
    const up = tall[g[0]] ? 2 : 1; if (!L.stairs || g.length < (up > 1 ? 6 : 12) || alone.has(i + 1)) continue;
    const spots = g.map(c => c + w).filter(c => [-1, 0, 1].every(i => part[c + i] === `S${up}` && part[c + i + (up - 1)*w] === 'S1') && low[c + up*w] && low[c + (up + 1)*w] && !pocket(c + up*w));
    if (!spots.length) continue;                                             // nobody gets up there: plain rock
    const c = spots[int(0, spots.length - 1)]; for (let k = 0; k < up; k++) stair.add(c + k*w);
  }
  // who gets where: on the low ground, on terraces, by stairs between them, over and under bridges. A place is a tile and a height
  const lvl = (c, wet) => (wet && water.has(c) ? [LOW] : span.get(c) === 'over' ? [LOW, HIGH] : span.get(c) === 'bank' ? [HIGH] : stair.has(c) ? [LOW, HIGH] : low[c] ? [LOW] : terrace(c) ? [HIGH] : []);
  const walk = (from, height, wet = false) => { const d = new Int32Array(w*h*2).fill(-1), q = [from*2 + height]; d[q[0]] = 0;
    for (const s of q){ const c = s >> 1, v = s & 1; for (const e of [c - 1, c + 1, c - w, c + w]){ const st = stair.has(c) || stair.has(e); if (st && Math.abs(e - c) !== w) continue; for (const u of lvl(e, wet)) if (d[e*2 + u] < 0 && (u === v || stair.has(c))){ d[e*2 + u] = d[s] + 1; q.push(e*2 + u); } } } return d; };
  const near = (d, c) => { const a = d[c*2], b = d[c*2 + 1]; return a < 0 ? b : b < 0 ? a : Math.min(a, b); };
  // the water of the lakes: no floor any more. South of it the rim that Emerald sets there, from wall to wall
  const water = new Map(), wet = [], hidden = new Set();
  for (const a of lakes){
    const y1 = a.y + a.h - 1, own = []; for (let y = a.y0; y <= y1; y++) for (let x = a.x; x < a.x + a.w; x++) if (low[at(x, y)]) own.push(at(x, y));
    const is = new Set(own), dry = c => !is.has(c);
    for (const c of own){ const N = dry(c - w), W = dry(c - 1), E = dry(c + 1); if ((W && !part[c - 1]) || (E && !part[c + 1]) || (N && !part[c - w] && !low[c - w])) return no('a lake without its walls');
      water.set(c, L.lake[N ? (W ? 'NW' : E ? 'NE' : 'N') : W ? 'W' : E ? 'E' : dry(c - w - 1) ? 'inNW' : dry(c - w + 1) ? 'inNE' : 'mid']); }
    for (let x = a.x - 1; x <= a.x + a.w; x++){ const c = at(x, y1 + 1), side = x < a.x || x >= a.x + a.w; if (part[c] !== (side ? 'inN1' : 'N1')) return no('a lake without its rim'); cand[c] = [side || x === a.x || x === a.x + a.w - 1 ? L.lake.rimEnd : L.lake.rim]; }
    const [hx0, hy0, hx1, hy1] = a.alcove || [1, 1, 0, 0], inside = c => c % w >= hx0 && c % w <= hx1 && Math.floor(c/w) >= hy0 && Math.floor(c/w) <= hy1;
    for (let y = hy0; y <= hy1; y++) for (let x = hx0; x <= hx1; x++){ if (!low[at(x, y)]) return no('an alcove without its ground'); hidden.add(at(x, y)); }
    const bank = own.filter(c => low[c - w] && !is.has(c - w)), shore = bank.filter(c => !inside(c - w)); if (!shore.length) return no('a lake without a shore');
    wet.push({ own, shore, ...(a.alcove ? { alcove:a.alcove } : {}) });
  }
  for (const c of water.keys()) low[c] = 0;
  const lows = []; for (let c = 0; c < w*h; c++) if (low[c]) lows.push(c);
  if (lows.length < 90) return no('too little floor');
  const all = walk(lows.find(c => !hidden.has(c)), LOW), reach = c => near(all, c) >= 0; if (lows.some(c => (all[c*2] < 0) !== hidden.has(c))) return no('ground cut off');
  for (const c of span.keys()) if (all[c*2 + 1] < 0) return no('a bridge nobody gets onto');
  const mid = new Array(w*h).fill(0);
  for (let c = 0; c < w*h; c++) mid[c] = water.has(c) ? water.get(c) : stair.has(c) ? L.stairs : fixed.has(c) ? fixed.get(c) : cand[c] ? 0 : low[c] ? L.low : terrace(c) && reach(c) ? L.high : L.top;

  // the way outside: a gap of light in the rim south of the low floor, as far south as there is one
  const ways = {}; let start = null;
  if (spec.entrance){
    const gaps = lows.filter(c => [0, -1, 1].every(i => part[c + w + i] === 'N1' && low[c + i] && !span.has(c + i) && !hidden.has(c + i)) && low[c - w] && !keep[c]); if (!gaps.length) return no('nowhere to come in');
    const y = Math.max(...gaps.map(c => Math.floor(c/w))), row = gaps.filter(c => Math.floor(c/w) === y); start = row[int(0, row.length - 1)];
    [0, 1, 2].forEach(i => { cand[start + w - 1 + i] = [L.exit[i]]; }); mid[start] = L.exitFloor; ways.out = start;
  }
  // ladders: with floor on every side
  const clear = c => reach(c) && c !== start && N8.concat([[0, 0]]).every(([i, j]) => { const e = c + j*w + i; return !span.has(e) && !stair.has(e) && (low[c] ? low[e] : terrace(e)) && mid[e] !== L.exitFloor; });
  const spots = lows.concat(L.stairs ? [].concat(...groups) : []).filter(clear); if (spots.length < 6) return no('nowhere for a ladder');
  const holds = (c, dir) => L[dir][low[c] ? 'low' : 'high'] !== undefined, ladder = (c, dir) => { mid[c] = L[dir][low[c] ? 'low' : 'high']; return c; };
  const back = spec.goes === 'up' ? 'down' : 'up', can = spots.filter(c => holds(c, back)); if (!spec.entrance && !can.length) return no('nowhere for a ladder');
  let dist = null, byFar = [];
  for (let t = spec.entrance ? 1 : 8; t > 0 && !byFar.length; t--){
    if (!spec.entrance) start = can[int(0, can.length - 1)];
    dist = walk(start, low[start] ? LOW : HIGH); byFar = spots.filter(c => c !== start && near(dist, c) >= spec.steps && (spec.last || holds(c, spec.goes)));
  }
  if (overWater){                                                              // in the alcove of the first lake, for a surfing player
    const [x0, y0, x1, y1] = lakes[0].alcove; dist = walk(start, low[start] ? LOW : HIGH, true); byFar = [];
    for (let y = y0 + 1; y < y1; y++) for (let x = x0 + 1; x < x1; x++) if (near(dist, at(x, y)) >= spec.steps && mid[at(x, y)] === L.low && (spec.last || holds(at(x, y), spec.goes))) byFar.push(at(x, y));
  }
  if (!byFar.length) return no('the way on too near'); if (!spec.entrance) ways.back = ladder(start, back);
  byFar.sort((a, b) => near(dist, b) - near(dist, a)); const end = byFar[int(0, Math.min(5, byFar.length - 1))];
  if (!spec.last) ways.on = ladder(end, spec.goes); else ways.end = end;                  // the last floor has a far end, for what waits there

  // a beach across the south end of each cove, wall to wall, with a pool of shallow water in it, and strips of sand two tiles deep:
  // Emerald's sand meets bare rock floor to its west and east only at its corners
  const deep = new Set(), plain = c => low[c] && mid[c] === L.low && !hidden.has(c), lay = (T, X, Y, W2, H2, under) => { for (let j = 0; j < H2; j++) for (let i = 0; i < W2; i++) mid[at(X + i, Y + j)] = T[(j === 0 ? 0 : j === H2 - 1 && under ? 2 : 1)*3 + (i === 0 ? 0 : i === W2 - 1 ? 2 : 1)]; };
  const free = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!plain(at(x, y))) return false; return true; };
  for (const a of coves) if (!a.lake){
    const y1 = a.y + a.h - 1, t = a.h - 4, y0 = y1 - t + 1; if (!free(a.x, y0, a.x + a.w - 1, y1)) return no('a ladder on a beach');
    for (let i = 0; i < a.w; i++) if (part[at(a.x + i, y1 + 1)] !== 'N1') return no('a beach without its walls');
    for (let y = y0; y <= y1; y++) if (part[at(a.x - 1, y)] !== 'E1' || part[at(a.x + a.w, y)] !== 'W1') return no('a beach without its walls');
    lay(L.sand, a.x, y0, a.w, t, false); lay(L.pool, a.x + 2, y0 + 2, a.w - 4, t - 2, false);
    // the pool's deep middle, shallows all round it
    if (a.deep){ const dw = a.w - 6, dh = t - 4; for (let j = 0; j < dh; j++) for (let i = 0; i < dw; i++){ const c = at(a.x + 3 + i, y0 + 3 + j), k = (j === 0 ? 0 : j === dh - 1 ? 2 : 1)*3 + (i === 0 ? 0 : i === dw - 1 ? 2 : 1); mid[c] = L.deep[k]; if (k < 6) deep.add(c); }
      wet.push({ own:[...deep].filter(c => c % w >= a.x && c % w < a.x + a.w && Math.floor(c/w) >= y0 && Math.floor(c/w) <= y1), shore:Array.from({ length:dw }, (_, i) => at(a.x + 3 + i, y0 + 3)) }); }
  }
  if (L.sand) for (let t = 0, n = 0; t < 200 && n < spec.sandStrips; t++){ const sw = int(3, 8), c = lows[int(0, lows.length - 1)], x = c % w, y = Math.floor(c/w); if (!free(x - 1, y - 1, x + sw, y + 2)) continue; lay(L.sand, x, y, sw, 2, true); n++; }

  // every wall tile the first of its kind that Emerald sets beside what already stands
  for (let c = 0; c < w*h; c++) if (cand[c] && !stair.has(c) && !fixed.has(c)) mid[c] = -1;
  const ok = (d, a, b) => a === -1 || b === -1 || legal[d].has(a*1024 + b);
  const fits = (c, v) => { const x = c % w, y = Math.floor(c/w); return (x === 0 || ok(0, mid[c - 1], v)) && (x === w - 1 || ok(0, v, mid[c + 1])) && (y === 0 || ok(1, mid[c - w], v)) && (y === h - 1 || ok(1, v, mid[c + w])); };
  for (let c = 0; c < w*h; c++) if (mid[c] === -1){ const v = cand[c].find(v => fits(c, v)); if (v === undefined) return no(`${part[c]} between ${mid[c - 1]}, ${mid[c + 1]}, ${mid[c - w]}, ${mid[c + w]}`); mid[c] = v; }
  for (let c = 0; c < w*h; c++) if (!fits(c, mid[c])) return no(`${mid[c]} between ${mid[c - 1]}, ${mid[c + 1]}, ${mid[c - w]}, ${mid[c + w]}`);
  // gems in the side walls
  if (L.gems) for (let t = 0, n = 0; t < spec.gems*30 && n < spec.gems; t++){ const c = int(0, w*h - 1), k = Object.keys(L.gems).find(id => +id === mid[c]); if (!k) continue; const v = L.gems[k][int(0, L.gems[k].length - 1)]; if (fits(c, v)){ mid[c] = v; n++; } }
  // the rock's own top closes the map's edge
  for (let x = 0; x < w; x++) for (const y of [0, h - 1]) if (mid[at(x, y)] !== L.top) return no('a wall on the edge');
  for (let y = 0; y < h; y++) for (const x of [0, w - 1]) if (mid[at(x, y)] !== L.top) return no('a wall on the edge');

  const inBox = (c, x0, y0, x1, y1) => c % w >= x0 && c % w <= x1 && Math.floor(c/w) >= y0 && Math.floor(c/w) <= y1;
  // machines, each whole, with open floor all round it
  const solid = new Set();
  for (let t = 0, n = 0; L.machines && t < spec.machines*30 && n < spec.machines; t++){
    const m = L.machines[int(0, L.machines.length - 1)], c = lows[int(0, lows.length - 1)], x = c % w, y = Math.floor(c/w); if (!free(x - 1, y - 1, x + m[0].length, y + m.length) || (ways.end !== undefined && inBox(ways.end, x - 1, y - 1, x + m[0].length, y + m.length))) continue;
    m.forEach((row, j) => row.forEach((v, i) => { mid[at(x + i, y + j)] = v; solid.add(at(x + i, y + j)); })); n++;
  }
  // loose rocks, where nobody has to go round them
  const RING = [-w - 1, -w, -w + 1, 1, w + 1, w, w - 1, -1];
  for (let t = 0, n = 0; L.rocks.length && t < spec.rocks*10 && n < spec.rocks; t++){
    const c = lows[int(0, lows.length - 1)], v = L.rocks[int(0, L.rocks.length - 1)]; if (!plain(c) || !fits(c, v)) continue;
    // its open neighbours, taken round it, must hang together in one stretch
    const ring = RING.map(d => (low[c + d] && !solid.has(c + d) ? 1 : 0)), turns = ring.filter((v, i) => v !== ring[(i + 7) % 8]).length;
    if (turns !== 2 || RING.some(d => stair.has(c + d) || span.has(c + d)) || Object.values(ways).some(k => Math.abs(k % w - c % w) < 3 && Math.abs(Math.floor(k/w) - Math.floor(c/w)) < 3)) continue;
    mid[c] = v; solid.add(c); n++;
  }

  const cells = mid.map((v, c) => (water.has(c) || deep.has(c) ? [v, 0, 1] : span.has(c) ? [v, 0, span.get(c) === 'over' ? 15 : 4] : stair.has(c) ? [v, 0, 0] : solid.has(c) ? [v, 1, 0] : low[c] ? [v, 0, 3] : terrace(c) && reach(c) ? [v, 0, 4] : [v, 1, 0]));
  return { w, h, cells, ways, ...(overWater ? { surfWay:true } : {}), walked:cells.filter((c, i) => !c[1] && c[2] !== 1 && !hidden.has(i)).length, steps:near(dist, end), stairs:stair.size, bridges:bridges.map(b => ({ x0:b.x0, x1:b.x1, y:b.y })),
    lakes:wet.map(l => { const c = l.shore[l.shore.length >> 1]; return { x:c % w, y:Math.floor(c/w), size:l.own.length, ...(l.alcove ? { alcove:l.alcove } : {}) }; }) };      // where to step onto the water, from the north
}

// The three floors of a cave, top to bottom or bottom to top: 'up' or 'down' as the Forge says.
function floors(L, style, goes, seed){
  const out = style.floors.map((_, k) => floor(L, spec(style, k, goes), (seed + k*1009) >>> 0));
  return out.some(f => !f) ? null : out;
}

const api = { floor, floors, spec };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldCave = api;
})(typeof self !== 'undefined' ? self : this);
