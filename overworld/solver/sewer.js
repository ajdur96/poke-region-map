// D4: the floors of a sewer, drawn as Emerald's Aqua Hideout is (engine/sewer): a maze of corridors three tiles wide with no rooms in it, some of them dry and
// some of them water to surf on. Settings: overworld/dungeonStyles.json. Browser-loadable (OverworldSewer).
//
//   maze      cells of three tiles by three, one way from any to any other, then a few ways round; it would rather turn than go straight
//   water     stretches of corridor off the way on, and on some floors a stretch across it; what lies beyond one only a surfer gets to
//   walls     a white top one tile wide; those across have a grey face two tiles high under it, and the player walks behind their tops
//   ways      the first floor opens to the south; stairs set in the walls' faces join the floors
// The second look is Team Aqua's brick (engine/brickSewer): the same maze between brick faces three tiles high with black behind them, water that a ledge
// drops to, a ladder up and steps down, and pipes, lamps, drains and trash along the walls.
(function (root){
'use strict';

const DRAWS = 400, WIDE = 4;                                 // tiles from one wall to the next; from north to south the look says
const STEP = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function rng(seed){ let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; }

function floor(L, style, k, seed){
  for (let n = 0; n < DRAWS; n++){ const f = draw(L, style, k, rng((seed + n*7919) >>> 0)); if (f){ f.draws = n + 1; return f; } }
  return null;
}

function draw(L, style, k, r){
  const first = k === 0, last = k === style.floors.length - 1, [W, H] = style.floors[k], all = W*H, int = (a, b) => a + Math.floor(r()*(b - a + 1)), pick = a => a[Math.floor(r()*a.length)], no = why => { if (style.why) style.why(why); return null; };
  const on = (x, y) => x >= 0 && y >= 0 && x < W && y < H, open = new Uint8Array(all);          // the sides of a cell with no wall: E 1, S 2
  const side = (c, n) => (Math.abs(n - c) === 1 ? [Math.min(c, n), 1] : [Math.min(c, n), 2]), joined = (c, n) => { const [a, b] = side(c, n); return (open[a] & b) > 0; }, link = (c, n) => { const [a, b] = side(c, n); open[a] |= b; };
  const near = c => STEP.filter(([i, j]) => on(c % W + i, ((c/W) | 0) + j)).map(([i, j]) => c + i + j*W), next = c => near(c).filter(n => joined(c, n));

  // the maze
  const seen = new Uint8Array(all), way = [[int(0, all - 1), 0]]; seen[way[0][0]] = 1;
  while (way.length){ const [c, from] = way[way.length - 1], free = near(c).filter(n => !seen[n]); if (!free.length){ way.pop(); continue; }
    const on1 = free.includes(c + from) && from, turns = free.filter(n => n !== c + from), n = on1 && (!turns.length || r() < style.straight) ? c + from : pick(turns); seen[n] = 1; link(c, n); way.push([n, n - c]); }
  // a way round never opens the last side of a square of four cells: with no wall left between them they would be a room
  const room = (c, n) => STEP.some(([i, j]) => { const d = i + j*W, across = Math.abs(n - c) === 1 ? j : i; return across && near(c).includes(c + d) && joined(c, c + d) && joined(n, n + d) && joined(c + d, n + d); });
  for (let c = 0; c < all; c++) for (const n of [c + 1, c + W]) if (near(c).includes(n) && !joined(c, n) && !room(c, n) && r() < style.loops) link(c, n);

  // ways: stairs need a wall to the north. The way out is at the foot of the first floor
  const walled = c => c < W || !joined(c, c - W), route = (from, ok = () => true) => { const back = new Map([[from, -1]]); for (const [c] of back) for (const n of next(c)) if (!back.has(n) && ok(n)) back.set(n, c); return back; };
  const starts = [...Array(all).keys()].filter(c => (first ? c >= all - W && c % W > 0 && c % W < W - 1 : walled(c))), start = pick(starts), paths = route(start), length = c => { let n = 0; for (let a = c; a !== start; a = paths.get(a)) n++; return n; };
  const ends = [...Array(all).keys()].filter(c => c !== start && walled(c) && length(c) >= style.corridorSteps[k]).sort((a, b) => length(b) - length(a)); if (!ends.length) return no('the way on too near');
  const goal = ends[int(0, Math.min(4, ends.length - 1))], path = []; for (let c = goal; c !== start; c = paths.get(c)) path.push(c); path.push(start); path.reverse();

  // water: a stretch across the way on, then stretches anywhere else
  const water = new Set(), across = r() < style.surfWays[k], dryWay = new Set(path);
  if (across){ const n = int(2, 4), a = int(2, Math.max(2, path.length - n - 3)); for (const c of path.slice(a, a + n)) water.add(c); if (route(start, c => !water.has(c)).has(goal)) return no('a way round the water'); }
  for (let t = 0; t < 400 && water.size < style.water*all; t++){ let c = int(0, all - 1); for (let n = int(...style.stretch); n > 0 && c !== undefined && !dryWay.has(c) && !water.has(c); n--){ water.add(c); c = pick(next(c).filter(n => !water.has(n) && !dryWay.has(n))); } }
  let foot, bodies; for (;;){          // each stretch has a shore the player gets to on foot; one that has none is dry after all
    foot = route(start, c => !water.has(c)); bodies = []; const done = new Set(); let dried = false;
    for (const c0 of water) if (!done.has(c0)){ const own = [c0]; done.add(c0); for (const c of own) for (const n of next(c)) if (water.has(n) && !done.has(n)){ done.add(n); own.push(n); }
      const shores = own.flatMap(c => next(c).filter(n => foot.has(n)).map(n => [c, n])); if (!shores.length){ for (const c of own) water.delete(c); dried = true; } else bodies.push({ own, shore:pick(shores) }); }
    if (!dried) break; }
  if (across !== !foot.has(goal) || water.size < 0.6*style.water*all) return no('too little water');

  // tiles: cell (x, y) lies at (4x + 1, 6y + 2), three by three; below it the top of the wall to the south, that wall's face, and the next cell. In brick at (4x + 1, 7y + 3),
  // and the wall behind it is black
  const brick = L.look === 'brick', TALL = brick ? 7 : 6, own4 = brick ? 2 : 3, w = WIDE*W + 1, h = TALL*H + (brick ? 1 : 2), at = (x, y) => y*w + x, cells = new Array(w*h).fill(null), T = L.tiles, corner = c => [WIDE*(c % W) + 1, TALL*((c/W) | 0) + TALL - 4], wet = new Uint8Array(w*h), dry = new Uint8Array(w*h);
  const lay = (m, x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) m[at(x, y)] = 1; };
  const boxes = c => { const [x, y] = corner(c), out = [[x, y, x + 2, y + own4]]; for (const [n, box] of [[c + 1, [x + 3, y, x + 3, y + 2]], [c + W, [x, y + own4 + 1, x + 2, y + TALL - 1]]]) if (near(c).includes(n) && joined(c, n)) out.push([n, box]); return out; };
  for (let c = 0; c < all; c++){ const [own, ...ways] = boxes(c); lay(water.has(c) ? wet : dry, ...own); for (const [n, box] of ways) lay(water.has(c) && water.has(n) ? wet : dry, ...box); }
  // where wet meets dry south of a cell, that cell's fourth row is the ground's
  if (!brick) for (const c of water) if (near(c).includes(c + W) && joined(c, c + W) && !water.has(c + W)){ const [x, y] = corner(c); for (let i = 0; i < 3; i++){ wet[at(x + i, y + 3)] = 0; dry[at(x + i, y + 3)] = 1; } }
  const solid = (x, y, v) => { cells[at(x, y)] = [v, 1, 0]; }, free = (x, y) => x >= 0 && y >= 0 && x < w && y < h && (wet[at(x, y)] || dry[at(x, y)]);
  const ways = {};
  if (brick) paintBrick(); else { const why = paintHideout(); if (why) return no(why); }

  // what only a surfer gets to, as boxes: a cell of ground each, and the openings between them
  const beyond = [...Array(all).keys()].filter(c => !water.has(c) && !foot.has(c)), hidden = c => beyond.includes(c), shut = []; for (const c of beyond) shut.push(boxes(c)[0], ...boxes(c).slice(1).map(([n, [x0, y0, x1, y1]]) => [x0, y0, x1, n === c + 1 ? y1 + 3 : y1]));          // with the wall's top at the foot of an opening
  if (across && !last) shut.push([ways.on % w, (ways.on/w) | 0, ways.on % w, (ways.on/w) | 0]);
  for (const c of water) for (const [n, box] of boxes(c).slice(1)) if (!water.has(n) && hidden(n)) shut.push([box[0], box[1], box[2], n === c + 1 ? box[3] + 3 : box[3]]); for (const c of water) if (near(c).includes(c + W) && joined(c, c + W) && hidden(c + W)){ const [x, y] = corner(c); shut.push([x, y + 3, x + 2, y + 3]); }
  bodies.sort((a, b) => (across ? path.findIndex(c => a.own.includes(c)) < 0 : 0) - (across ? path.findIndex(c => b.own.includes(c)) < 0 : 0));
  const lakes = bodies.map(({ own, shore:[c, n] }, i) => { const [x, y] = corner(c), d = n - c, [wx, wy, dx, dy] = d === 1 ? [x + 2, y + 1, 1, 0] : d === -1 ? [x, y + 1, -1, 0] : d === W ? [x + 1, y + 2, 0, 1] : [x + 1, y, 0, -1];
    const far = own.flatMap(next).find(n => hidden(n)); return { x:wx, y:wy, from:[wx + dx, wy + dy], size:own.length, ...(far !== undefined ? { alcove:boxes(far)[0] } : {}), ...(i ? {} : { more:shut }) }; });
  return { w, h, cells, ways, bridges:[], lakes, ledges:[], ...(across ? { surfWay:true } : {}), walked:cells.filter(v => !v[1]).length, steps:path.length, wet:water.size/all };

  function paintHideout(){
    const across1 = (i, j) => i >= 0 && i < W && (j === 0 || j === H || !joined((j - 1)*W + i, j*W + i)), along = (i, j) => j >= 0 && j < H && (i === 0 || i === W || !joined(j*W + i - 1, j*W + i));
    // a wall's south end stands in what lies on both sides of it, and the shore runs on behind it
    const end = (x, y) => { const [a, b] = [x - 1, x + 1].map(q => wet[at(q, y)]); if ((!a && !b) || dry[at(x, y - 1)]){ dry[at(x, y)] = 1; return T.end; } return a ? (b ? T.endWet : T.endEast) : b ? T.endWest : T.end; };
    for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++){ const x = WIDE*i, y = TALL*j, N = along(i, j - 1), S = along(i, j), E = across1(i, j), Wst = across1(i - 1, j);
      if (E && Wst && !N && !S){ if (y) lay(wet[at(x, y - 2)] ? wet : dry, x, y - 1, x, y - 1); solid(x, y, T.face); solid(x, y + 1, T.faceBelow); }
      else if (N || S || E || Wst){ if (y) solid(x, y - 1, N ? (E || Wst || !S ? T.joint : T.side) : end(x, y - 1));
        solid(x, y, S ? (N && !E && !Wst ? T.side : T.postOn) : T.post); solid(x, y + 1, S ? T.side : T.postBelow); }
      if (S) for (let q = 2; q < TALL - 1; q++) solid(x, y + q, T.side);
      if (E) for (let q = 1; q < WIDE; q++){ solid(x + q, y, T.face); solid(x + q, y + 1, T.faceBelow); } }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){ const c = at(x, y); if (cells[c]) continue; if (!free(x, y)) return 'a hole in the plan';
      const wall = c => (cells[c] && cells[c][1] ? cells[c] : null), over = wall(c - w), left = wall(c - 1), shade = !!over || !!left, top = cells[c + w] && cells[c + w][0] === T.face;
      const v = dry[c] ? (top ? (shade ? T.topShade : T.top) : over && over[0] === T.postBelow ? T.foot : shade ? T.shade : T.floor)
        : (top ? (shade ? L.water.topShade : L.water.top) : (shade ? L.water.shade : L.water.open))[(dry[c - w] ? 'N' : dry[c + w] ? 'S' : '') + (dry[c - 1] ? 'W' : dry[c + 1] ? 'E' : '')];
      if (v === undefined) return 'water with no tile'; cells[c] = [v, 0, dry[c] ? 3 : 1]; }
    const stairs = (c, kind) => { const [x, y] = corner(c); for (let i = 0; i < 3; i++){ solid(x + i, y - 2, L.stairs[kind][i]); solid(x + i, y - 1, L.stairs[kind][3 + i]); } cells[at(x + 1, y - 1)] = [L.stairs[kind][4], 0, 3]; cells[at(x, y)][0] = T.stairsWest; cells[at(x + 2, y)][0] = T.stairsEast; return at(x + 1, y - 1); };
    if (first){ const [x, y] = corner(start), c = at(x + 1, y + 3); cells[c] = [L.out, 0, 3]; solid(x + 1, y + 4, L.outLight); solid(x + 1, y + 5, L.black); ways.out = c; } else ways.back = stairs(start, 'up');
    if (last){ const [x, y] = corner(goal); ways.end = at(x + 1, y + 1); } else ways.on = stairs(goal, 'down');
    return null;
  }

  function paintBrick(){
    const n = L.names, put = (x, y, name, collision = 1, elevation = 0) => { cells[at(x, y)] = [n[name], collision, elevation]; }, ab = () => (r() < 0.5 ? 'a' : 'b'), foot = new Uint8Array(w*h);
    // a face three tiles high over whatever is open, black behind it
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!free(x, y)){ const k = [1, 2, 3].find(k => free(x, y + k)); if (k === 1) foot[at(x, y)] = 1; put(x, y, !k ? 'black' : k === 1 ? 'brick, foot' : `brick ${ab()}`); }
    const ledge = (x, y) => free(x, y) && wet[at(x, y)] && y > 0 && dry[at(x, y - 1)];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (free(x, y)){ const under = foot[at(x, y - 1)];
      if (dry[at(x, y)]) put(x, y, `floor${under ? ', in shadow' : ''} ${'ab'[x % 2]}`, 0, 3);
      else put(x, y, ledge(x, y) ? `water, ledge ${!ledge(x - 1, y) ? 'W' : !ledge(x + 1, y) ? 'E' : r() < L.drains ? 'drain' : 'ab'[x % 2]}` : under || ledge(x, y - 1) ? 'water, in shadow' : 'water', 0, 1); }

    const taken = new Uint8Array(w*h), column = (x, y, names) => names.forEach((name, j) => { if (name) put(x, y - 2 + j, name); });          // y: the foot of the wall
    if (first){ const [x, y] = corner(start), c = at(x + 1, y + 2); cells[c] = [n['way out'], 0, 3]; put(x + 1, y + 3, 'way out, light'); ways.out = c; }
    else { const [x, y] = corner(start); column(x + 1, y - 1, ['ladder 0', 'ladder 1', 'ladder 2']); ways.back = at(x + 1, y - 1); cells[ways.back] = [n['ladder 2'], 0, 3]; for (let i = 0; i < 3; i++) taken[at(x + i, y - 1)] = 1; }
    if (last){ const [x, y] = corner(goal); ways.end = at(x + 1, y + 1); }
    else { const [x, y] = corner(goal); for (let i = -1; i <= 3; i++) if (foot[at(x + i, y - 1)]){ taken[at(x + i, y - 1)] = 1; column(x + i, y - 1, [i < 0 || i > 2 ? null : `arch 0 ${i + 1}`, `arch 1 ${i + 1}`, i === 1 ? 'steps down' : `arch 2 ${i + 1}`]); } ways.on = at(x + 1, y - 1); cells[ways.on] = [n['steps down'], 0, 3]; }

    // what stands along the walls, from west to east. Only the row right under a wall is ever blocked, so two tiles of the corridor stay open
    const under = (x, y) => (dry[at(x, y + 1)] ? 'dry' : 'wet'), clear = (x, y, wide) => { for (let i = 0; i < wide; i++) if (x + i >= w || !foot[at(x + i, y)] || taken[at(x + i, y)] || under(x + i, y) !== under(x, y)) return false; return true; };
    const block = (x, y, name) => put(x, y + 1, name), things = {
      arch:{ wide:() => 5, on:'any', draw:(x, y) => { for (let i = 0; i < 5; i++) column(x + i, y, [i % 4 ? `arch 0 ${i}` : null, i === 2 ? 'arch lamp' : `arch 1 ${i}`, `arch 2 ${i}`]); } },
      pipes:{ wide:() => int(4, 8), on:'any', draw:(x, y, wide) => { const tee = wide > 6 ? wide >> 1 : -1; for (let i = 0; i < wide; i++) column(x + i, y, i === 0 || i === wide - 1 ? ['pipe, top', 'pipe, upright', `pipe, corner ${i ? 'E' : 'W'}`] : i === tee ? ['pipe, top', 'pipe, upright', 'pipe, T'] : [null, null, i % 2 ? 'pipe, across, ring' : 'pipe, across']); } },
      upright:{ wide:() => 1, on:'any', draw:(x, y) => { column(x, y, ['pipe, top', 'pipe, upright', 'pipe, upright']); block(x, y, under(x, y) === 'dry' ? 'pipe, foot' : 'pipe, foot in water'); } },
      outlet:{ wide:() => 3, on:'any', draw:(x, y) => { const flows = under(x, y) === 'wet' ? ', flowing' : ''; for (let i = 0; i < 3; i++) column(x + i, y, [`outlet 0 ${i}`, `outlet 1 ${i}${i === 1 ? flows : ''}`, `outlet 2 ${i}${i === 1 ? flows : ''}`]); if (flows) cells[at(x + 1, y + 1)] = [n.splash, 0, 1]; } },
      lamp:{ wide:() => 1, on:'any', draw:(x, y) => column(x, y, [null, 'lamp', null]) }, valve:{ wide:() => 1, on:'any', draw:(x, y) => column(x, y, [null, 'valve', null]) },
      barrel:{ wide:() => 1, on:'dry', draw:(x, y) => { column(x, y, [null, null, 'barrel, top']); block(x, y, 'barrel'); } },
      can:{ wide:() => 1, on:'dry', draw:(x, y) => { column(x, y, [null, null, 'trash can, top']); block(x, y, 'trash can'); } }, bag:{ wide:() => 1, on:'dry', draw:(x, y) => block(x, y, 'trash bag') } };
    const lots = Object.entries(L.things).flatMap(([k, count]) => Array(count).fill(k));
    for (let y = 0; y < h; y++) for (let x = int(0, 2); x < w; x++){ if (!foot[at(x, y)]) continue; const t = things[pick(lots)], wide = t.wide(); if (!clear(x, y, wide) || (t.on === 'dry' && under(x, y) !== 'dry')) continue; t.draw(x, y, wide); x += wide - 1 + int(...L.gap); }
    for (let c = 0; c < all; c++) if (!water.has(c) && r() < L.grates){ const [x, y] = corner(c), g = at(x + 1, y + 1); if (g !== ways.end) cells[g] = [n.grate, 0, 3]; }
  }
}

function floors(L, style, seed){ const out = style.floors.map((_, k) => floor(L, style, k, (seed + k*1009) >>> 0)); return out.every(Boolean) ? out : null; }

const api = { floors, floor };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldSewer = api;
})(typeof self !== 'undefined' ? self : this);
