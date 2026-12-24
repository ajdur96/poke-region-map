// D4: floors of a mansion, drawn as FireRed's Pokemon Mansion is (engine/mansionHalls): rooms between walls one tile thick, and barriers in some doorways that a statue's switch opens and shuts.
// Settings: overworld/dungeonStyles.json. Browser-loadable (OverworldMansion).
//
//   walls     the plan of halls.js. The edge of a wall's top lies over the floor behind it, so the tile north of a wall is floor the player stands on
//   switches  pressing any statue opens every barrier that was shut and shuts every one that stood open, on all floors at once and for good, so a floor may be entered either way round.
//             Rooms and barriers are looked at as a graph, once for each way round: every room must be reached from every other, and the way on takes a press at the least from both ends
//   things    tables, plants, consoles, pillars along the rug, floor that has caved in, never where they would cut a room in two
//   ways      the first floor opens to the south at the end of a rug; FireRed's own stairs join the floors, walked into from the side
(function (root){
'use strict';
const Halls = typeof module !== 'undefined' && module.exports ? require('./halls.js') : root.OverworldHalls;

const DRAWS = 900, TRIES = 260;
const STEP = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function rng(seed){ let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; }

// links: [room, room, when it is shut: 0 or 1, null for never]; statues: rooms. Presses from every start (room, 0 or 1) to every room, or null where a room can't be reached or can't be left again, or a barrier never stands open to anybody
function solve(rooms, links, statues, starts, goalOf){
  const near = Array.from({ length:rooms }, () => []); links.forEach(([a, b, shut]) => { near[a].push([b, shut]); near[b].push([a, shut]); });
  const from = (room, s) => { const d = new Array(rooms*2).fill(-1), q = [[room*2 + s, 0]]; d[room*2 + s] = 0;
    for (let i = 0; i < q.length; i++){ const [k, n] = q[i]; if (d[k] !== n) continue; const a = k >> 1, t = k & 1;
      const go = (j, m) => { if (d[j] < 0 || d[j] > m){ d[j] = m; if (m === n) q.splice(i + 1, 0, [j, m]); else q.push([j, m]); } };
      for (const [b, shut] of near[a]) if (shut !== t) go(b*2 + t, n); if (statues.has(a)) go(a*2 + 1 - t, n + 1); }
    return d; };
  const whole = d => { for (let a = 0; a < rooms; a++) if (d[a*2] < 0 && d[a*2 + 1] < 0) return false; return true; };
  const all = new Map(), get = (a, t) => { const k = a*2 + t; if (!all.has(k)) all.set(k, from(a, t)); return all.get(k); }, out = [];
  for (const a of starts) for (const t of [0, 1]){ const d = get(a, t); if (!whole(d) || links.some(([p, , shut]) => shut !== null && d[p*2 + 1 - shut] < 0)) return null; for (let k = 0; k < rooms*2; k++) if (d[k] >= 0 && !whole(get(k >> 1, k & 1))) return null;
    const g = goalOf(a); out.push(Math.min(...[d[g*2], d[g*2 + 1]].filter(n => n >= 0))); }
  return out;
}

function floor(L, style, k, seed){
  for (let n = 0; n < DRAWS; n++){ const f = draw(L, style, k, rng((seed + n*7919) >>> 0)); if (f){ f.draws = n + 1; return f; } }
  return null;
}

function draw(L, style, k, r){
  const first = k === 0, last = k === style.floors.length - 1, [w, h] = style.floors[k], int = (a, b) => a + Math.floor(r()*(b - a + 1)), pick = a => a[Math.floor(r()*a.length)], no = why => { if (style.why) style.why(why); return null; };
  const at = (x, y) => y*w + x, on = (x, y) => x >= 0 && y >= 0 && x < w && y < h, below = first ? 0 : 2, H = h - below;          // an upper floor's south wall shows its face
  const p = Halls.plan(w, H, style, r, no); if (!p) return null;
  const K = (x, y) => (!on(x, y) ? '#' : y < H ? (first && y === H - 1 ? '#' : p.K(x, y)) : x === 0 || x === w - 1 ? 'T' : y === H ? 'C' : 'F'), T = (x, y) => K(x, y) === 'T', built = (x, y) => 'TCF'.includes(K(x, y));

  const cells = new Array(w*h).fill(null), solid = (c, v) => { cells[c] = [v, 1, 0]; }, free = (c, v) => { cells[c] = [v, 0, 3]; };
  const arms = (x, y) => (T(x - 1, y) ? 'W' : '') + (T(x + 1, y) ? 'E' : ''), crossed = (x, y) => T(x, y) && arms(x, y) !== '';          // a top that runs west or east
  const shaded = (x, y) => K(x, y - 1) === 'F' || built(x - 1, y) || K(x - 1, y - 1) === 'F';
  const E = w - 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){
    const m = K(x, y), c = at(x, y), foot = !first && y >= H - 1;
    if (m === '#'){ solid(c, L.black); continue; }
    if (x === 0 || x === E){ const q = x ? 'right' : 'left'; solid(c, foot ? L.foot[q][y - H + 1] : L.side[q][crossed(x ? x - 1 : 1, y) || T(x ? x - 1 : 1, y) ? 'wall' : T(x ? x - 1 : 1, y + 1) ? 'edge' : '']); continue; }
    if (m === 'T'){
      if (crossed(x, y + 1)){ if (crossed(x, y)) return no('two walls on one another'); solid(c, L.join[arms(x, y + 1)]); }
      else if (crossed(x, y)) solid(c, x === 1 && !T(x, y + 1) && !foot ? L.wall.first : x === E - 1 && !T(x, y + 1) && !foot ? L.wall.last : L.wall[arms(x, y) + (T(x, y + 1) ? 'S' : '')]);
      else solid(c, T(x, y + 1) || K(x, y + 1) === '#' ? L.wall.S : L.wall['']);
    } else if (m === 'C' || m === 'F'){
      const q = m === 'C' ? L.cap : L.face, W = built(x - 1, y), e = built(x + 1, y); solid(c, foot ? q[''] : x === 1 ? q.first : x === E - 1 ? q.last : !W && !e ? q.WE : !W ? q.W : !e ? q.E : q['']);
    } else if (T(x, y + 1)){          // floor behind a wall, under the edge of its top
      if (K(x, y - 1) === 'F') return no('a room one tile deep'); const a = arms(x, y + 1), dark = built(x - 1, y);
      if (dark && a !== 'WE') return no('a wall that starts at another\'s corner');
      free(c, x === 1 && a === 'WE' ? L.edge.first : x === E - 1 && a === 'WE' ? L.edge.last : dark ? L.edge.dark : L.edge[a]);
    } else free(c, K(x, y - 1) === 'F' && x === 1 ? L.floor.first : K(x, y - 1) === 'F' && x === E - 1 ? L.floor.last : shaded(x, y) ? L.floor.dark : L.floor['']);
  }
  const id = (x, y) => cells[at(x, y)][0], walk = c => cells[c] && !cells[c][1];
  const keep = new Set(), guard = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (on(x, y)) keep.add(at(x, y)); };
  for (const d of p.doors) guard(d.x - 1, d.y - 1, d.x + d.w, d.y + d.h + (d.h === 1 ? 3 : 0));

  // ways
  const plain = (x, y) => id(x, y) === L.cap[''] && id(x, y + 1) === L.face[''], room = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (K(x, y) !== '.' || T(x, y + 1) || keep.has(at(x, y))) return false; return true; };
  const ups = [], downs = [];
  for (let y = 1; y < H - 7; y++) for (let x = 1; x < E - 3; x++){ if (![0, 1, 2].every(i => K(x + i, y) === 'C')) continue;
    if (x > 1 && [0, 1].every(i => plain(x + i, y)) && [0, 1, 2, 3].every(j => built(x + 3, y + j)) && T(x + 3, y) && room(x - 1, y + 2, x + 2, y + 5)) ups.push([x, y]);
    if ([0, 1, 2].every(i => plain(x + i, y)) && room(x - 1, y + 2, x + 3, y + 5)) downs.push([x, y]); }
  const stairs = ([x, y], q) => { L.stairs[q].forEach((row, j) => row.forEach((v, i) => { if (v) (L.stairs.open.includes(v) ? free : solid)(at(x + i, y + j), v); })); guard(x - 1, y, x + 3, y + 5); return q === 'up' ? at(x, y + 2) : at(x + 2, y + 2); };
  const ways = {}; let start;
  if (first){ const y = H - 2, spots = []; for (let x = 4; x < w - 5; x++){ let t = y; while (t > 0 && [0, 1, 2].every(i => K(x + i, t) === '.')) t--; if ([0, 1, 2].every(i => K(x + i, t) === 'F') && y - t >= 5 && Array.from({ length:y - t }, (_, j) => t + 1 + j).every(j => K(x - 1, j) === '.' && K(x + 3, j) === '.') && ![0, 1, 2].some(i => Array.from({ length:y - t }, (_, j) => keep.has(at(x + i, t + 1 + j))).some(Boolean))) spots.push([x, t + 1]); }
    if (!spots.length) return no('no place for the way in'); const [x, t] = pick(spots); for (let j = t; j <= y; j++) for (const i of [0, 1, 2]) free(at(x + i, j), j === y ? L.way[i] : L.rug[i]); [0, 1, 2].forEach(i => solid(at(x + i, y + 1), L.wayUnder[i])); guard(x, t, x + 2, y); ways.out = start = at(x + 1, y); ways.rug = [x, t, y]; }
  else { if (!downs.length) return no('no wall for the stairs down'); ways.back = start = stairs(pick(downs), 'down'); }
  const rug = ways.rug; delete ways.rug;
  const flood = (s, shut) => { const d = new Map([[s, 0]]); for (const [c, n] of d) for (const [i, j] of STEP){ const q = c + i + j*w; if (walk(q) && !shut.has(q) && !d.has(q)) d.set(q, n + 1); } return d; };
  const dist = flood(start, new Set()); for (let c = 0; c < w*h; c++) if (walk(c) && !dist.has(c)) return no('a room nobody can enter');
  let goal;
  if (last){ const ends = [...dist].filter(([c, n]) => n >= style.ladderSteps[k] && id(c % w, (c/w) | 0) === L.floor[''] && !keep.has(c)); if (!ends.length) return no('the way on too near'); goal = pick(ends)[0]; ways.end = goal; guard(goal % w - 1, ((goal/w) | 0) - 1, goal % w + 1, ((goal/w) | 0) + 1); }
  else { const far = ups.filter(([x, y]) => (dist.get(at(x, y + 2)) || 0) >= style.ladderSteps[k] && room(x - 1, y + 2, x + 2, y + 5) && [0, 1].every(i => plain(x + i, y))); if (!far.length) return no('the way on too near'); goal = ways.on = stairs(pick(far), 'up'); }

  // barriers: a doorway through a wall that runs west to east is shut across its face, one through a wall that runs north to south by poles between the wall's ends
  const bars = p.doors.filter((d, i) => p.doors.findIndex(q => q.x === d.x && q.y === d.y) === i).flatMap(({ x, y, w:W, h:q }) => (W === 3 ? (y + 2 < H && [x - 1, x + 3].every(i => [0, 1, 2].every(j => built(i, y + j))) ? [{ x, y:y + 1, w:3, h:2, from:0 }] : [])
    : q === 5 && T(x, y - 1) && !arms(x, y - 1) && T(x, y + 5) && !arms(x, y + 5) && K(x, y) === 'C' && !built(x - 1, y) && !built(x + 1, y) && [-1, 1].every(i => [0, 1, 2, 3, 4].every(j => K(x + i, y + j) === '.')) ? [{ x, y, w:1, h:5, from:6 }] : []));
  if (bars.length < 4) return no('too few doorways for barriers');
  const across = new Set(bars.flatMap(b => Array.from({ length:b.w*b.h }, (_, i) => at(b.x + i % b.w, b.y + ((i/b.w) | 0))))), roomOf = new Map(); let rooms = 0;
  for (let c = 0; c < w*h; c++) if (walk(c) && !across.has(c) && !roomOf.has(c)){ for (const q of flood(c, across).keys()) roomOf.set(q, rooms); rooms++; }
  const links = bars.map(b => (b.w === 3 ? [roomOf.get(at(b.x + 1, b.y - 1)), roomOf.get(at(b.x + 1, b.y + 2))] : [roomOf.get(at(b.x - 1, b.y + 3)), roomOf.get(at(b.x + 1, b.y + 3))]));
  const clear = (x, y) => on(x, y) && id(x, y) === L.floor[''] && !keep.has(at(x, y)), spots = new Map();
  for (let y = 3; y < H - 3; y++) for (let x = 2; x < E - 2; x++) if ([-1, 0, 1].every(i => [-2, -1, 0, 1].every(j => clear(x + i, y + j)))){ const q = roomOf.get(at(x, y)); if (!spots.has(q)) spots.set(q, []); spots.get(q).push([x, y]); }
  const A = roomOf.get(start), B = roomOf.get(goal), able = [...spots.keys()]; if (A === B || able.length < style.statues[0]) return no('no puzzle to be had here');
  let best = null;
  for (let t = 0; t < TRIES; t++){ const n = Math.min(able.length, int(...style.statues)), pool = able.slice(), statues = new Set(); while (statues.size < n) statues.add(pool.splice(int(0, pool.length - 1), 1)[0]);
    const shut = links.map(([a, b]) => (a !== b && r() < style.barriers ? int(0, 1) : null)); if (shut.filter(v => v !== null).length < 3 || ![0, 1].every(v => shut.includes(v))) continue;
    const presses = solve(rooms, links.map((q, i) => [...q, shut[i]]), statues, [A, B], a => (a === A ? B : A)); if (!presses || Math.min(...presses) < 1) continue;
    const score = presses[0] + presses[1] + 0.5*(presses[2] + presses[3]) - 0.6*n + 0.15*shut.filter(v => v !== null).length + r()*0.5; if (!best || score > best.score) best = { score, shut, statues, presses }; }
  if (!best || best.presses[0] + best.presses[1] < style.presses[k]) return no('a puzzle too easy, or none');
  const after = [], run = (i, x, y, j) => { const on1 = s => [L.switch[s][i], L.switchShut[s][i], 3]; cells[at(x, y)] = on1(0); after.push([at(x, y), on1(1)]); return j; }, barriers = [];
  bars.forEach((b, i) => { const s = best.shut[i]; if (s === null) return; for (let j = 0; j < b.w*b.h; j++) run(s*L.bar + b.from + j, b.x + j % b.w, b.y + ((j/b.w) | 0)); barriers.push({ x:b.x, y:b.y, w:b.w, h:b.h, shut:s }); });
  const statues = [];
  for (const q of best.statues){ const [x, y] = pick(spots.get(q)); run(2*L.bar, x, y - 1); solid(at(x, y), L.statue); free(at(x + 1, y), L.dark.right); free(at(x, y + 1), L.dark.under); free(at(x + 1, y + 1), L.dark.corner); guard(x - 1, y - 1, x + 1, y + 1); statues.push({ x, y }); }

  // things: each is put down only if every room still hangs together
  const roomy = shut => { const seen = new Set(); let n = 0; for (const c of roomOf.keys()) if (walk(c) && !shut.has(c) && !seen.has(c)){ for (const q of flood(c, new Set([...across, ...shut])).keys()) seen.add(q); n++; } return n === rooms; };
  if (!roomy(new Set())) return no('a statue in the way');
  const things = { pillars:0, tables:0, plants:0, consoles:0, rubble:0 }, all = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!clear(x, y)) return false; return true; }, box = (x0, y0, x1, y1) => { const s = new Set(); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) s.add(at(x, y)); return s; };
  const put = (x, y, rows) => rows.forEach((row, j) => row.forEach((v, i) => { if (v) (L.open.includes(v) ? free : solid)(at(x + i, y + j), v); }));
  const pillar = (x, y) => { if (!all(x - 1, y - 1, x + 1, y + 4) || !roomy(box(x, y + 1, x, y + 3))) return; put(x, y, L.pillar); guard(x - 1, y - 1, x + 1, y + 4); things.pillars++; };
  if (rug) for (let y = rug[1] + 2; y < rug[2] - 3; y += 5) for (const x of [rug[0] - 2, rug[0] + 4]) pillar(x, y);
  for (let t = 0; t < 600 && things.tables < style.tables[k]; t++){ const x = int(2, w - 6), y = int(4, H - 6); if (!all(x - 1, y - 1, x + 3, y + 4) || !roomy(box(x, y + 1, x + 2, y + 2))) continue;
    put(x, y, L.table); if (r() < 0.6) free(at(x - 1, y + int(1, 2)), L.chair.W); if (r() < 0.6) free(at(x + 3, y + int(1, 2)), L.chair.E); guard(x - 1, y - 1, x + 3, y + 4); things.tables++; }
  for (let t = 0; t < 200 && things.rubble < style.rubble[k]; t++){          // two pieces of caved-in floor laid over one another
    const a = [int(3, 6), int(3, 5)], b = [int(3, 5), int(3, 5)], x = int(2, w - 10), y = int(3, H - 9), dx = int(-1, a[0] - 2), dy = int(-1, a[1] - 2), inA = (i, j) => (i >= 0 && j >= 0 && i < a[0] && j < a[1]) || (i >= dx && j >= dy && i < dx + b[0] && j < dy + b[1]), own = [];
    for (let j = -2; j < 12; j++) for (let i = -2; i < 12; i++) if (inA(i, j)) own.push([i, j]);
    if (!own.every(([i, j]) => clear(x + i, y + j))) continue;
    const put2 = own.map(([i, j]) => { const q = (!inA(i, j - 1) ? 'N' : '') + (!inA(i, j + 1) ? 'S' : '') + (!inA(i - 1, j) ? 'W' : '') + (!inA(i + 1, j) ? 'E' : ''), d = q ? '' : ['NW', 'NE', 'SW', 'SE'].filter(v => !inA(i + (v[1] === 'E' ? 1 : -1), j + (v[0] === 'S' ? 1 : -1))).map(v => `in${v}`).join(' '); return [i, j, q || d]; });
    if (put2.some(([, , q]) => q && L.torn[q] === undefined)) continue; const heap = new Set(put2.filter(([, , q]) => !q).map(([i, j]) => at(x + i, y + j))); if (!roomy(heap)) continue;
    for (const [i, j, q] of put2){ if (q) free(at(x + i, y + j), L.torn[q]); else solid(at(x + i, y + j), r() < 0.35 ? L.rubble[0] : L.rubble[1]); keep.add(at(x + i, y + j)); } things.rubble++; }
  for (let t = 0; t < 400 && things.plants < style.plants[k]; t++){ const n = int(2, 5), x = int(2, w - 8), y = int(4, H - 5); if (!all(x - 1, y - 1, x + n, y + 2) || !roomy(box(x, y + 1, x + n - 1, y + 1))) continue;
    for (let i = 0; i < n; i++){ free(at(x + i, y), L.plant[0]); solid(at(x + i, y + 1), L.plant[1]); } guard(x - 1, y - 1, x + n, y + 2); things.plants++; }
  const faces = []; for (let y = 1; y < H - 5; y++) for (let x = 2; x < E - 1; x++) if (K(x, y) === 'C' && plain(x, y)) faces.push([x, y]);
  for (let t = 0; t < 200 && things.consoles < style.consoles[k]; t++){ const [x, y] = pick(faces), n = int(1, 3), wall = Array.from({ length:n }, (_, i) => x + i); if (!wall.every(i => K(i, y) === 'C' && plain(i, y) && id(i, y + 2) === L.floor.dark && !keep.has(at(i, y + 2)))) continue;
    if (r() < 0.3){ if (!roomy(new Set(wall.map(i => at(i, y + 2))))) continue; for (const i of wall){ solid(at(i, y + 1), L.potted[0]); solid(at(i, y + 2), L.potted[1]); keep.add(at(i, y + 2)); } }
    else for (const i of wall){ const q = pick(L.consoles); solid(at(i, y), q[0]); solid(at(i, y + 1), q[1]); free(at(i, y + 2), q[2]); keep.add(at(i, y + 2)); }
    things.consoles += n; }
  for (let x = 4; x < E - 2; x += 6) if ([0, 1].every(i => plain(x + i, 1))) [0, 1].forEach(i => { solid(at(x + i, 1), L.window[0][i]); solid(at(x + i, 2), L.window[1][i]); });

  return { w, h, cells, ways, bridges:[], lakes:[], ledges:[], things, sides:Object.fromEntries(Object.entries({ on:'E', back:'W' }).filter(([q]) => q in ways)),
    switches:{ statues, barriers, presses:best.presses, after:after.map(([c, [m, q, z]]) => [c, m | (q << 10) | (z << 12)]) }, walked:cells.filter(v => !v[1]).length, steps:dist.get(goal), rooms };
}

function floors(L, style, seed){ const out = style.floors.map((_, k) => floor(L, style, k, (seed + k*1009) >>> 0)); return out.every(Boolean) ? out : null; }

const api = { floors, floor, solve };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldMansion = api;
})(typeof self !== 'undefined' ? self : this);
