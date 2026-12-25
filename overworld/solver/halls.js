// D4: floors of a building with thin walls, drawn as FireRed's Power Plant is (engine/powerPlant): one large floor cut into rooms by walls one tile thick, whose faces are two tiles high.
// Settings: overworld/dungeonStyles.json. Browser-loadable (OverworldHalls).
//
//   rooms     the floor is cut in two again and again; every cut leaves a doorway, and some a second one, so there are ways round
//   walls     drawn from a plan of their tops alone: two tiles of face stand below every top with none south of it, and floor is in shadow right of a wall and below a face
//   things    rubble, rows of barrels, generators and consoles, never where they would cut a place off
//   buttons   as in Emerald's New Mauville: a blue button on the floor opens the blue bars across doorways and shuts the green ones, a green button does the reverse, on all floors at once (switches.js)
//   ways      the first floor opens to the south over a mat; stairs set in the walls' faces join the floors
(function (root){
'use strict';

const Switches = typeof module !== 'undefined' && module.exports ? require('./switches.js') : root.OverworldSwitches;

const DRAWS = 4000, FACE = 2;                       // tiles of face below a wall's top
const STEP = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function rng(seed){ let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; }

function floor(L, style, k, seed){
  for (let n = 0; n < DRAWS; n++){ const f = draw(L, style, k, rng((seed + n*7919) >>> 0)); if (f){ f.draws = n + 1; return f; } }
  return null;
}

// The walls of a floor: a plan of their tops, with a doorway through every cut, and what stands where below them. Null where they come too close to one another; the mansion's walls are laid out by it too (mansion.js)
function plan(w, h, style, r, no){
  const int = (a, b) => a + Math.floor(r()*(b - a + 1)), pick = a => a[Math.floor(r()*a.length)], at = (x, y) => y*w + x, on = (x, y) => x >= 0 && y >= 0 && x < w && y < h, [minW, minH] = style.roomLeast, [maxW, maxH] = style.roomMost;
  const top = new Uint8Array(w*h), cuts = [], doors = [];
  for (let x = 0; x < w; x++) top[at(x, 0)] = top[at(x, h - 1)] = 1;
  for (let y = 0; y < h; y++) top[at(0, y)] = top[at(w - 1, y)] = 1;
  const cut = (x0, y0, x1, y1) => {          // the ground within a wall all round, faces included
    const W = x1 - x0 + 1, H = y1 - y0 + 1, wide = W >= 2*minW + 1, tall = H >= 2*(minH + FACE) + 1; if (!wide && !tall) return;
    if (W <= maxW && H <= maxH + FACE && r() < style.halls) return;
    if (wide && (!tall || r() < W/(W + 1.4*H))){ const x = int(x0 + minW, x1 - minW); for (let y = y0; y <= y1; y++) top[at(x, y)] = 1; cuts.push({ x, y0, y1 }); cut(x0, y0, x - 1, y1); cut(x + 1, y0, x1, y1); }
    else { const y = int(y0 + minH + FACE, y1 - minH - FACE); for (let x = x0; x <= x1; x++) top[at(x, y)] = 1; cuts.push({ y, x0, x1 }); cut(x0, y0, x1, y - 1); cut(x0, y + 1, x1, y1); }
  };
  cut(1, 1, w - 2, h - 2);

  // a doorway through every cut, clear of the walls that meet it
  const open = c => {
    const spots = [];
    if (c.x !== undefined){ const g = FACE + style.doorHeight; for (let y = c.y0; y + g - 1 <= c.y1; y++){ if (y !== c.y0 && y - c.y0 < 3) continue; if (y + g - 1 !== c.y1 && c.y1 - (y + g - 1) < 2) continue;
      let ok = true; for (let j = y - 1; j <= y + g && ok; j++) if (j > c.y0 - 1 && j <= c.y1) for (const i of [-1, 1]) if (top[at(c.x + i, j)] || (j >= y && j < y + FACE && y !== c.y0 && top[at(c.x + i, j - FACE)])) ok = false;
      if (ok) spots.push(() => { for (let j = y; j < y + g; j++) top[at(c.x, j)] = 0; doors.push({ x:c.x, y, w:1, h:g }); }); } }
    else { const g = style.doorWidth; for (let x = c.x0; x + g - 1 <= c.x1; x++){ if (x !== c.x0 && x - c.x0 < 2) continue; if (x + g - 1 !== c.x1 && c.x1 - (x + g - 1) < 2) continue;
      let ok = true; for (let i = x - 1; i <= x + g && ok; i++) if (i >= c.x0 && i <= c.x1 && (top[at(i, c.y - 1)] || top[at(i, c.y + 1)])) ok = false;
      if (ok) spots.push(() => { for (let i = x; i < x + g; i++) top[at(i, c.y)] = 0; doors.push({ x, y:c.y, w:g, h:1 }); }); } }
    if (!spots.length) return false; pick(spots)(); return true;
  };
  for (const c of cuts){ if (!open(c)) return no('a wall with no place for a door'); if (r() < style.loops) open(c); }

  // what stands where: T a top, C and F the two tiles of face, a dot the floor
  const kind = Array.from({ length:w*h }, (_, c) => (top[c] ? 'T' : c >= w && top[c - w] ? 'C' : c >= 2*w && top[c - 2*w] ? 'F' : '.')), K = (x, y) => (on(x, y) ? kind[at(x, y)] : '#');
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++){ const m = K(x, y);
    if (m === 'C' && (K(x, y + 1) !== 'F' || K(x, y + 2) !== '.' || K(x, y + 3) !== '.')) return no('a wall too close to another');
    if (m === 'C' && K(x + 1, y) === 'F' || m === 'F' && K(x + 1, y) === 'C') return no('faces of two heights side by side'); }
  return { top, cuts, doors, kind, K };
}

function draw(L, style, k, r){
  const first = k === 0, last = k === style.floors.length - 1, [w, h] = style.floors[k], int = (a, b) => a + Math.floor(r()*(b - a + 1)), pick = a => a[Math.floor(r()*a.length)], no = why => { if (style.why) style.why(why); return null; };
  const at = (x, y) => y*w + x, on = (x, y) => x >= 0 && y >= 0 && x < w && y < h;
  const p = plan(w, h, style, r, no); if (!p) return null;
  const { top, cuts, kind, K } = p;

  const cells = new Array(w*h).fill(null), solid = (c, v) => { cells[c] = [v, 1, 0]; }, free = (c, v) => { cells[c] = [v, 0, 3]; }, T = (x, y) => K(x, y) === 'T';
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (T(x, y)){
    const arms = [['N', 0, -1], ['E', 1, 0], ['S', 0, 1], ['W', -1, 0]].filter(([, i, j]) => T(x + i, y + j)).map(([q]) => q).join(''), edge = (x === 0 ? 'l' : x === w - 1 ? 'r' : '') + (y === 0 ? 't' : y === h - 1 ? 'b' : ''), v = L.tops[arms + (edge ? ` ${edge}` : '')];
    if (v === undefined) return no(`no tile for a wall ${arms} ${edge}`); solid(at(x, y), y === 1 && x === 0 ? L.first.l : y === 1 && x === w - 1 ? L.first.r : y === 1 ? L.under : v); }
  // faces, run by run
  for (let y = 1; y < h; y++) for (let x = 1; x < w - 1; x++) if (K(x, y) === 'C' && K(x - 1, y) !== 'C'){
    let e = x; while (K(e + 1, y) === 'C') e++;
    const W = T(x - 1, y), E = T(e + 1, y), n = e - x + 1, outer = y === 1, row = (q, j) => (n === 1 && !W && !E ? q.EW : j === x && !W ? q.W : j === e && !E ? q.E : q['']);
    if (n === 1 && W !== E) return no('a face one tile wide');
    for (let j = x; j <= e; j++){ solid(at(j, y), row(L.cap, j)); solid(at(j, y + 1), row(L.face, j)); }
    const set = (x0, rows) => rows.forEach((q, j) => q.forEach((v, i) => solid(at(x0 + i, y + j), v)));
    if (outer){ if (n < 2) return no('a face one tile wide');
      if (W){ set(x, L.pillars.W.slice(0, 2).map(v => [v])); cells[at(x, 0)][0] = L.topWest; } if (E){ set(e, L.pillars.E.slice(0, 2).map(v => [v])); cells[at(e, 0)][0] = L.topEast; }
      if (n >= 8){ if (W) set(x + 1, L.braces.outerW); if (E) set(e - 2, L.braces.outerE); } }
    else if (n >= 9){ if (W) set(x, L.braces.W); if (E) set(e - 1, L.braces.E); } }
  const shadeOf = (x, y) => (K(x, y - 1) === 'F' ? 'N' : '') + ('CF'.includes(K(x - 1, y)) || (T(x - 1, y) && T(x - 1, y - 1)) ? 'W' : '');
  const ground = (x, y) => { const s = shadeOf(x, y), up = y === 3 && cells[at(x, 2)][0];
    return up === L.pillars.W[1] ? L.pillars.W[2] : up === L.pillars.E[1] ? L.pillars.E[2] : s ? L.floor[s] : K(x - 1, y - 1) === 'F' && K(x - 1, y) === '.' ? L.floor.corner : L.floor['']; };
  for (let c = 0; c < w*h; c++) if (kind[c] === '.') free(c, ground(c % w, (c/w) | 0));

  // ways. Stairs stand in a face three tiles wide with nothing else on it
  const walk = c => cells[c] && !cells[c][1], from = s => { const d = new Map([[s, 0]]); for (const [c, n] of d) for (const [i, j] of STEP){ const q = c + i + j*w; if (walk(q) && !d.has(q)) d.set(q, n + 1); } return d; };
  const plain = (x, y) => cells[at(x, y)][0] === L.cap[''] && cells[at(x, y + 1)][0] === L.face[''], keep = new Set(), guard = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (on(x, y)) keep.add(at(x, y)); };
  const wells = []; for (let y = 1; y < h - 4; y++) for (let x = 1; x < w - 3; x++) if ([-1, 0, 1, 2, 3].every(i => K(x + i, y) === 'C') && [0, 1, 2].every(i => plain(x + i, y))) wells.push([x, y]);
  if (wells.length < 2) return no('no wall for the stairs');
  const ways = {}, stairs = ([x, y], q) => { for (let i = 0; i < 3; i++){ solid(at(x + i, y), L.stairs[q][i]); solid(at(x + i, y + 1), L.stairs[q][3 + i]); } cells[at(x + 1, y + 1)][2] = 3; cells[at(x + 1, y + 1)][1] = 0; guard(x - 1, y, x + 3, y + 4); return at(x + 1, y + 1); };
  for (let x = 1; x < w - 1; x++) if ([L.pillars.W[2], L.pillars.E[2]].includes(cells[at(x, 3)][0])) keep.add(at(x, 3));          // nothing lies at the foot of a pillar
  let start;
  if (first){ const spots = []; for (let x = 3; x < w - 4; x++) if ([-2, -1, 0, 1, 2].every(i => [1, 2, 3].every(j => K(x + i, h - 1 - j) === '.' && shadeOf(x + i, h - 1 - j) === ''))) spots.push(x); if (!spots.length) return no('no place for the way in');
    const x = pick(spots), y = h - 2; for (let i = -2; i <= 2; i++) for (const j of [0, 1]) free(at(x + i, y - j), L.mat); [0, 1, 2].forEach(i => { free(at(x - 1 + i, y), L.way[i]); solid(at(x - 1 + i, y + 1), L.wayUnder[i]); });
    solid(at(x - 2, y + 1), L.tops['W b']); solid(at(x + 2, y + 1), L.tops['E b']); ways.out = start = at(x, y); guard(x - 2, y - 3, x + 2, y); }
  else ways.back = start = stairs(wells.splice(int(0, wells.length - 1), 1)[0], 'down');
  const dist = from(start); if (kind.some((q, c) => q === '.' && !dist.has(c))) return no('a room nobody can enter');
  const foot = ([x, y]) => dist.get(at(x + 1, y + 2)), far = wells.filter(q => foot(q) >= style.ladderSteps[k] && !keep.has(at(q[0] + 1, q[1] + 1))).sort((a, b) => foot(b) - foot(a));
  let goal; if (last){ const ends = [...dist].filter(([c, n]) => n >= style.ladderSteps[k] && kind[c] === '.' && !keep.has(c)); if (!ends.length) return no('the way on too near'); goal = pick(ends)[0]; ways.end = goal; guard(goal % w - 1, ((goal/w) | 0) - 1, goal % w + 1, ((goal/w) | 0) + 1); }
  else { if (!far.length) return no('the way on too near'); goal = ways.on = stairs(pick(far.slice(0, 5)), 'up'); }

  // bars: across a doorway three tiles wide, or from the cap to the last row of floor of one in a wall from north to south
  const id = (x, y) => (on(x, y) ? cells[at(x, y)][0] : -1), lit = L.floor[''], stands = (x, y) => on(x, y) && walk(at(x, y)), bars = [];
  for (const { x, y, w:wide, h:q } of p.doors.filter((d, i) => p.doors.findIndex(o => o.x === d.x && o.y === d.y) === i)){
    if (wide === 3){ if ([1, 2].every(j => id(x, y + j) === L.floor.W && id(x + 1, y + j) === lit && id(x + 2, y + j) === lit && !stands(x - 1, y + j) && !stands(x + 3, y + j))) bars.push({ x, y:y + 1, w:3, h:2, tiles:[0, 1, 2, 3, 4, 5] }); }
    else if (q === 5 && T(x, y + 5) && id(x, y + 2) === L.floor.N && id(x, y + 3) === lit && id(x, y + 4) === lit && [-1, 1].every(i => [2, 3, 4].every(j => stands(x + i, y + j)))){ const v = ['', 'EW'].findIndex(o => id(x, y) === L.cap[o] && id(x, y + 1) === L.face[o]); if (v >= 0) bars.push({ x, y, w:1, h:5, tiles:[6 + 2*v, 7 + 2*v, 10, 11, 12] }); } }
  const own = b => b.tiles.map((_, i) => at(b.x + i % b.w, b.y + ((i/b.w) | 0))), across = new Set(bars.flatMap(own)), flood = (s, shut) => { const d = new Set([s]); for (const c of d) for (const [i, j] of STEP){ const q = c + i + j*w; if (walk(q) && !shut.has(q)) d.add(q); } return d; }, roomOf = new Map(); let rooms = 0;
  for (let c = 0; c < w*h; c++) if (walk(c) && !across.has(c) && !roomOf.has(c)){ for (const q of flood(c, across)) roomOf.set(q, rooms); rooms++; }
  const links = bars.map(b => (b.w === 3 ? [at(b.x + 1, b.y - 1), at(b.x + 1, b.y + 2)] : [at(b.x - 1, b.y + 3), at(b.x + 1, b.y + 3)]).map(c => roomOf.get(c)));
  if (across.has(goal)) return no('the way on under a bar'); for (const b of bars) guard(b.x - 1, b.y - 1, b.x + b.w, b.y + b.h);

  // things: each is put down only if every room still hangs together
  const whole = blocked => { const seen = new Set(); let n = 0; for (const c of roomOf.keys()) if (walk(c) && !blocked.has(c) && !seen.has(c)){ for (const q of flood(c, new Set([...across, ...blocked]))) seen.add(q); n++; } return n === rooms; };
  const bare = (x, y) => on(x, y) && kind[at(x, y)] === '.' && walk(at(x, y)) && !keep.has(at(x, y)), things = { machines:0, consoles:0, barrels:0, rubble:0 };
  const doorway = new Set(); for (const c of cuts) for (let i = c.x ?? c.x0; i <= (c.x ?? c.x1); i++) for (let j = c.y ?? c.y0; j <= (c.y ?? c.y1); j++) if (kind[at(i, j)] !== 'T') for (let a = -1; a <= 1; a++) for (let b = -1; b <= 3; b++) if (on(i + a, j + b)) doorway.add(at(i + a, j + b));
  const clear = (x, y) => bare(x, y) && !doorway.has(at(x, y));
  const spots = new Map(); for (let y = 3; y < h - 2; y++) for (let x = 2; x < w - 2; x++) if (clear(x, y) && id(x, y) === lit && [-1, 0, 1].every(i => [-1, 0, 1].every(j => bare(x + i, y + j)))){ const q = roomOf.get(at(x, y)); if (!spots.has(q)) spots.set(q, []); spots.get(q).push([x, y]); }
  const best = Switches.choose({ rooms, links, able:[...spots.keys()], A:roomOf.get(start), B:roomOf.get(goal), style, r, buttons:true }); if (!best || best.presses[0] + best.presses[1] < style.presses[k]) return no('a puzzle too easy, or none');
  const after = [], run = (i, c) => { const was = s => [L.switch[s][i], L.switchShut[s][i], 3]; cells[c] = was(0); after.push([c, was(1)]); }, barriers = [], buttons = [];
  for (const [q, sets] of best.switches) for (const s of [0, 1]) if (sets & (1 + s)){ const left = spots.get(q).filter(([x, y]) => !keep.has(at(x, y))); if (!left.length) return no('a room too small for its buttons'); const [x, y] = pick(left); run(2*L.bar + 1 - s, at(x, y)); guard(x - 1, y - 1, x + 1, y + 1); buttons.push({ x, y, sets:s }); }
  const faces = []; for (let y = 1; y < h - 5; y++) for (let x = 1; x < w - 1; x++) if (K(x, y) === 'C') faces.push([x, y]);
  for (let t = 0; t < 200 && things.machines < style.generators[k]; t++){ const [x, y] = pick(faces); if (![-1, 0, 1, 2, 3].every(i => K(x + i, y) === 'C') || ![0, 1, 2].every(i => plain(x + i, y) && [2, 3, 4].every(j => clear(x + i, y + j)) && walk(at(x + i, y + 5))) || !clear(x - 1, y + 2) || !clear(x + 3, y + 2)) continue;
    const own = new Set([0, 1, 2].flatMap(i => [2, 3].map(j => at(x + i, y + j)))); if (!whole(own)) continue; L.machine.forEach((q, j) => q.forEach((v, i) => (j < 3 ? solid : free)(at(x + i, y + 1 + j), v))); guard(x - 1, y, x + 3, y + 4); things.machines++; }
  for (let t = 0; t < 300 && things.consoles < style.consoles[k]; t++){ const [x, y] = pick(faces), n = int(1, 3); if (!Array.from({ length:n + 2 }, (_, i) => K(x + i - 1, y) === 'C').every(Boolean)) continue;
    if (!Array.from({ length:n }, (_, i) => plain(x + i, y) && clear(x + i, y + 2)).every(Boolean)) continue;
    for (let i = 0; i < n; i++){ const q = pick(L.consoles); solid(at(x + i, y), q[0]); solid(at(x + i, y + 1), q[1]); free(at(x + i, y + 2), q[2]); keep.add(at(x + i, y + 2)); things.consoles++; } }
  for (let t = 0; t < 40; t++){ const [x, y] = pick(faces); if (r() < 0.25 && plain(x, y)){ solid(at(x, y), L.box[0]); solid(at(x, y + 1), L.box[1]); } }
  const barrels = new Set();
  for (let t = 0; t < 300 && things.barrels < style.barrels[k]; t++){ const x = int(2, w - 8), y = int(3, h - 5), n = int(3, 9), deep = int(1, 2), own = new Set(); let ok = true;
    for (let i = 0; i < n && ok; i++) for (let j = -1; j <= deep && ok; j++){ ok = clear(x + i, y + j) && !shadeOf(x + i, y + j).includes('W') && !barrels.has(at(x + i, y + j)) && (j < 0 || shadeOf(x + i, y + j) === ''); if (j >= 0 && j < deep) own.add(at(x + i, y + j)); }
    if (!ok || !whole(own)) continue;
    for (let i = 0; i < n; i++) for (let j = -1; j < deep; j++){ const c = at(x + i, y + j); if (j < 0) free(c, shadeOf(x + i, y + j) === 'N' ? L.barrel.topShade : L.barrel.top); else solid(c, j === deep - 1 ? L.barrel.low : L.barrel.mid); barrels.add(c); keep.add(c); } things.barrels += n; }
  for (let t = 0; t < 2000 && things.rubble < style.rubble[k]; t++){          // heaps, most of them against a wall
    const x = int(1, w - 2), y = int(3, h - 2); if (!clear(x, y) || (!shadeOf(x, y) && r() < 0.75)) continue;
    const heap = [[x, y]], size = int(2, 7); for (let g = 0; g < 20 && heap.length < size; g++){ const [a, b] = pick(heap), [i, j] = pick(STEP); if (clear(a + i, b + j) && !heap.some(([p, q]) => p === a + i && q === b + j)) heap.push([a + i, b + j]); }
    if (!whole(new Set(heap.map(q => at(...q))))) continue; for (const [a, b] of heap){ solid(at(a, b), L.rubble[shadeOf(a, b)]); things.rubble++; } }
  const n = from(start).get(goal); if (n === undefined || !whole(new Set())) return no('the way on is cut off');
  bars.forEach((b, i) => { const s = best.shut[i]; if (s === null) return; own(b).forEach((c, j) => run(s*L.bar + b.tiles[j], c)); barriers.push({ x:b.x, y:b.y, w:b.w, h:b.h, shut:s }); });
  return { w, h, cells, ways, bridges:[], lakes:[], ledges:[], things, switches:{ buttons, barriers, presses:best.presses, after:after.map(([c, [m, q, z]]) => [c, m | (q << 10) | (z << 12)]) }, walked:cells.filter(v => !v[1]).length, steps:n, rooms };
}

function floors(L, style, seed){ const out = style.floors.map((_, k) => floor(L, style, k, (seed + k*1009) >>> 0)); return out.every(Boolean) ? out : null; }

const api = { floors, floor, plan };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldHalls = api;
})(typeof self !== 'undefined' ? self : this);
