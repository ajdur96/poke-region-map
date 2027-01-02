// O6 solver: one square and a neighbour, built to PL-07 and overworld-architecture layer 4.
//
// Order, per square (overworld-architecture › The five layers, layer 4; PL-07):
//   1. Topology first. The route plan's path and trail sketch (legacy planRoutes, coarse 4×4-tile cells) becomes
//      chiseled walkable corridors: an anchor per coarse cell, a seeded least-cost walk between neighbouring anchors,
//      a brush of the plan's path or trail width. Ports open the border exactly where the plan put them.
//      The road piece: one joined dirt road along the path, turning in steps and meeting at junctions the way
//      Route 117's does, running off the map at ports so it crosses seams.
//   2. Domains. Every cell starts as the rule set's free states (rules-<secondary>.json). Between two free states
//      only pairs the grassland routes show are used. Reserved corridor cells keep
//      only walkable states at the field level, so the route stays connected whatever the solver picks (the
//      connectivity constraint). The border ring outside the openings keeps only non-walkable states (the seam
//      contract: a square is entered only through its ports). Road cells are locked to the dirt edge set by corners;
//      path art appears nowhere else.
//      Hard stamps lock their structure cells.
//   3. Solve. Arc-consistent propagation of the pair rules, most constrained cell first, Emerald-derived weights
//      (state counts, pair counts, 2×2 micro-pattern counts, soft-template class bias), backtracking on a dead end with a change trail.
//   4. The neighbour. The two squares' seam is solved first as one overlapping block (SEAM_DEPTH columns each side)
//      and locked, then each interior is solved against it.
//   Scenery (O7): with fx.border, the edges the player sees past the region are planned too, so no tree is cut there
//      (scenery below).
//      Where a river leaves the region, a look-only map stands behind the edge (sceneryMaps.js).
//   Water and forest (O8a): rivers, lakes and bridges are laid on the region grid first (water.js), locked like stamps;
//      corridors and roads keep off them. Where the plan says forest, trees are favoured and templates stay out.
//   Relief (O8a): with fx.relief, some squares get a hill and some get ledges (relief.js), locked like stamps.
//   5. Retry ladder (overworld-architecture › Failure and retry): new sub-seeds, drop stamps, drop template bias,
//      plain interior (grass, trees, path), then reject with the rules that conflicted. Nothing is ever repaired.
//
// Output cells are state indices; blocks() packs them the way map.bin stores them (metatile | collision << 10 |
// elevation << 12). The gates (gates.js) check the result against the O4 KB, independently of this file.
(function (root){
'use strict';

const Water = typeof module !== 'undefined' && module.exports ? require('./water.js') : root.OverworldWater;
const Open = typeof module !== 'undefined' && module.exports ? require('./open.js') : root.OverworldOpen;
const Town = typeof module !== 'undefined' && module.exports ? require('./town.js') : root.OverworldTown;
const Landmark = typeof module !== 'undefined' && module.exports ? require('./landmark.js') : root.OverworldLandmark;
const CityLay = typeof module !== 'undefined' && module.exports ? require('./cityLay.js') : root.OverworldCityLay;
const Lots = typeof module !== 'undefined' && module.exports ? require('./lots.js') : root.OverworldLots;
const TownCave = typeof module !== 'undefined' && module.exports ? require('./townCave.js') : root.OverworldTownCave;
const Mountain = typeof module !== 'undefined' && module.exports ? require('./mountain.js') : root.OverworldMountain;
const Pit = typeof module !== 'undefined' && module.exports ? require('./pit.js') : root.OverworldPit;
const Range = typeof module !== 'undefined' && module.exports ? require('./range.js') : root.OverworldRange;
const Relief = typeof module !== 'undefined' && module.exports ? require('./relief.js') : root.OverworldRelief;
const Deck = typeof module !== 'undefined' && module.exports ? require('./deck.js') : root.OverworldDeck;
const Sheer = typeof module !== 'undefined' && module.exports ? require('./sheer.js') : root.OverworldSheer;
const Gorge = typeof module !== 'undefined' && module.exports ? require('./gorge.js') : root.OverworldGorge;
const Beyond = typeof module !== 'undefined' && module.exports ? require('./sceneryMaps.js') : root.OverworldSceneryMaps;
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];         // east, south, west, north
const SIDE_DIR = { E:0, S:1, W:2, N:3 };
const SEAM_DEPTH = 6;
const SEAM_MARGIN = 8;                          // context cells around a seam block, solved but not locked (X4)
const CORNER_W = 6, CORNER_H = 6;               // scenery patch in each square at a four-square corner (O7)
const FLAT_ONLY_EXCLUDED = ['cliff corner', 'stairs', 'ledge end'];   // relief pieces: O8a terraces place them
const MAX_BACKTRACKS = 4000;
const CLASHES = 8;                              // new tries for the seams across a seam line that clashes with them
const REDRAWS = 3;                              // whole new drawings of a region no rung of the ladder can finish
const PAST = 14;                                // tiles a mountain may run on past the region's edge; the screen shows 8
const GAPS = 0.68;                              // where the noise there is above this, woods stand between the mountains
const SHORES = 4;                               // how often boulders are set along the shore and the closed ground is tried again
const REDRAWN = 12;                             // how often the range is drawn again round a spot nothing fits
const RIM = 2;                                  // tiles along the region's edge that stay with the trees
const CAVE_PLANS = 3;                           // and round each place for a cave's second door
const CITY_EDGE = 3;                            // tiles of trees along a city's outer edges
const BESIDE = 2;                              // and of those with the Cycling Road over it: the next shape of the road may leave it more room
const TOWN_TRIES = 12;                          // street plans tried when a town's buildings don't all fit
const SIGN = 3;                                 // General's signpost: a landmark's square has only the landmark's own
const DIRT_BRIDGE = 0.5;                        // share of the roads' bridges the dirt runs up to
const NEAR_BRIDGE = 4;                          // a road ending this close to a bridge runs on to its planks
const TEMPLATE_STRIDE = 5, TEMPLATE_VOTE = 1.8;
const MICRO_FLOOR = 0.05;                      // weight of a legal 2×2 window the grassland routes never show
const FOREST_BIAS = [0.12, 0.5, 6, 1], MEADOW_BIAS = [1, 1, 0.75, 1];   // class weights G H T P where the plan gives a mass
const LADDER = [
  { name:'sub-seed 0', seed:0, stamps:true, templates:true },
  { name:'sub-seed 1', seed:1, stamps:true, templates:true },
  { name:'sub-seed 2', seed:2, stamps:true, templates:true },
  { name:'drop decoration (stamps)', seed:3, stamps:false, templates:true },
  { name:'simpler composition (no template bias)', seed:4, stamps:false, templates:false },
  { name:'plain interior', seed:5, stamps:false, templates:false, plain:true },
];

// ---------- seeded randomness (same hash family as overworldGen.js) ----------
function hash32(...vals){
  let h = 0x811c9dc5;
  for (const v of vals){ h = Math.imul(h ^ (v | 0), 0x01000193); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; }
  return h >>> 0;
}
function rng(seed){
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; };
}

// ---------- rules ----------
function loadRules(json){
  const nS = json.states.length, words = (nS + 31) >>> 5;
  const bits = () => new Uint32Array(words);
  const set = (b, s) => { b[s >>> 5] |= 1 << (s & 31); };
  const compat = DIRS.map(() => Array.from({ length:nS }, bits));
  const pairW = DIRS.map(() => new Map());
  // Between two free states only pairs the grassland routes actually show are used: a pair the KB attests elsewhere
  // can carry context the open field lacks (General 2 is a pond's south bank; vanilla puts it under pond water only,
  // but the KB also has it under grass). Pairs that touch a stamp state keep the KB's legality (stamps are validated).
  const use = (a, b, n) => n > 0 || !(json.states[a].free && json.states[b].free);
  for (const [a, b, n] of json.east) if (use(a, b, n)){ set(compat[0][a], b); set(compat[2][b], a); pairW[0].set(a*nS + b, n); pairW[2].set(b*nS + a, n); }
  for (const [a, b, n] of json.south) if (use(a, b, n)){ set(compat[1][a], b); set(compat[3][b], a); pairW[1].set(a*nS + b, n); pairW[3].set(b*nS + a, n); }
  const mask = pred => { const b = bits(); json.states.forEach((s, i) => { if (pred(s, i)) set(b, i); }); return b; };
  const lv = json.level, fieldElev = lv.G[1];
  const R = {
    json, nS, words, compat, pairW, states:json.states, stamps:json.stamps, templates:json.templates,
    free:mask(s => s.free),
    freeWalk:mask(s => s.free && s.walk && (s.elev === fieldElev || s.elev === 0 || s.elev === 15)),
    freeBlock:mask(s => s.free && !s.walk),
    plain:mask(s => s.free && 'GTP'.includes(s.cls)),
    pathArt:mask(s => (json.pathArt || []).includes(s.id) || s.cls === 'P'),
    road:json.road ? { fillState:json.road.fillState, corners:json.road.corners } : null,
    buildings:json.buildings || null, looks:json.landmarks || null, relief:json.relief || null, volcano:json.volcano || null, water:json.water || null, bridge:json.bridge || null, raised:json.raised || null, sheer:json.sheer || null, deck:json.deck || null, paved:json.paved || null, cityLooks:json.cityLooks || {},
    clsOf:json.states.map(s => s.cls),
    micro:new Map((json.micro || []).map(([a, b, c, d, n]) => [((a*nS + b)*nS + c)*nS + d, n])),
  };
  // land right below water: the field states plus the bank's own tiles
  const bank = new Set(json.water ? json.water.bank : []);
  R.landBelow = mask((s, i) => s.free || bank.has(i));
  const edgeOnly = new Set(json.water ? json.water.edgeOnly : []);
  R.edgeOnly = mask((s, i) => edgeOnly.has(i));                 // a bank the player can't step on: closed map edges only
  R.tall = mask(s => s.cls === 'H'); R.strewn = mask(s => s.id === 4 || s.id === 224);      // a lone flower, a boulder
  R.primary = mask(s => s.id < 512);                            // General tiles, whatever the secondary
  R.walkable = mask(s => s.walk); R.blocking = mask(s => !s.walk);
  return R;
}

// ---------- bitset helpers ----------
const popcount = v => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0x0F0F0F0F)*0x01010101) >>> 24; };
function forEachBit(b, fn){ for (let w = 0; w < b.length; w++){ let v = b[w]; while (v){ const t = v & -v; fn((w << 5) + 31 - Math.clz32(t)); v ^= t; } } }

// ---------- topology ----------
// Chiseled corridors along the plan's sketch. Returns { reserved:Uint8Array (1 path, 2 trail), openings:{side:[cells]} }.
function chisel(sq, fx, seed, water = null){
  const N = fx.N, C = fx.cell, per = fx.per, reserved = new Uint8Array(N*N), r = rng(hash32(seed, 0xC41));
  const openings = {};
  const inner = (x, y) => x >= 1 && y >= 1 && x <= N - 2 && y <= N - 2;
  const openAt = new Set();
  const portOf = new Map();                                // coarse cell -> side
  for (const [side, t] of Object.entries(sq.ports)){
    // an opening is the road plus one grass tile each side, so the road's edge never meets the border trees
    const w = fx.pathWidth, cells = [];
    for (let k = -1; k <= w; k++){
      const a = t*C + k, [x, y] = side === 'E' ? [N - 1, a] : side === 'W' ? [0, a] : side === 'S' ? [a, N - 1] : [a, 0];
      cells.push(y*N + x); openAt.add(y*N + x);
    }
    openings[side] = cells;
    const [cx, cy] = side === 'E' ? [per - 1, t] : side === 'W' ? [0, t] : side === 'S' ? [t, per - 1] : [t, 0];
    portOf.set(cy*per + cx, side);
  }
  const wetIn = (x, y, w) => { if (water && water.any) for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) if (!water.dry(x + i, y + j)) return true; return false; };
  const spans = new Map();                                 // coarse cells of a crossing -> its lane is straight
  for (const x of sq.crossings || []) for (const c of x.cells) for (const d of x.dir === 'NS' ? [-per, 0, per] : [-1, 0, 1]) spans.set(c + d, x);
  const crossed = new Set((sq.crossings || []).flatMap(x => x.cells));
  const allowed = (x, y) => !(water && water.any && !water.dry(x, y)) && x >= 0 && y >= 0 && x < N && y < N && (inner(x, y) || openAt.has(y*N + x));
  const brush = (x, y, w, v) => { for (let dy = 0; dy < w; dy++) for (let dx = 0; dx < w; dx++){ const X = x + dx, Y = y + dy;
    if (allowed(X, Y)) reserved[Y*N + X] = Math.min(reserved[Y*N + X] || 9, v); } };
  const pathSet = new Set(sq.path), trailSet = new Set(sq.trail);
  const anchor = new Map();
  const anchorOf = (c, w) => {
    if (anchor.has(c)) return anchor.get(c);
    const cx = c % per, cy = (c/per) | 0, side = portOf.get(c), slack = C - w;
    // the road keeps one grass tile off the border ring, so a path along the outer cells runs 2 tiles in
    const off = v => Math.min(N - 2 - w, Math.max(2, v*C));
    let a;
    if (side && pathSet.has(c)) a = [off(cx), off(cy)];         // a port's road goes straight out to the edge below
    else if (side === 'E') a = [N - w, cy*C];
    else if (side === 'W') a = [0, cy*C];
    else if (side === 'S') a = [cx*C, N - w];
    else if (side === 'N') a = [cx*C, 0];
    else if (pathSet.has(c)) a = [off(cx), off(cy)];            // the road runs straight, on the ports' lattice
    else if (spans.has(c)) a = [off(cx), off(cy)];              // a trail's bridge lies on the road lane too
    else {
      a = [Math.min(N - 1 - w, Math.max(1, cx*C + Math.floor(r()*(slack + 1)))), Math.min(N - 1 - w, Math.max(1, cy*C + Math.floor(r()*(slack + 1))))];
      for (let k = 0; k < 9 && wetIn(...a, w); k++) a = [Math.min(N - 1 - w, Math.max(1, cx*C + k % 3)), Math.min(N - 1 - w, Math.max(1, cy*C + ((k/3) | 0)))];
    }
    anchor.set(c, a); return a;
  };
  // least-cost 4-way walk from anchor a to anchor b inside the two coarse cells' box, seeded noise for meander
  const walk = (a, b, w, v, box) => {
    const [x0, y0, x1, y1] = box, BW = x1 - x0 + 1, BH = y1 - y0 + 1, cost = new Float64Array(BW*BH).fill(Infinity), prev = new Int32Array(BW*BH).fill(-1);
    const noise = i => 1 + 0.6*((hash32(seed, i, 0x9e37) & 1023)/1023);
    const idx = (x, y) => (y - y0)*BW + (x - x0);
    const open = [[0, a[0], a[1]]]; cost[idx(a[0], a[1])] = 0;
    while (open.length){
      let bi = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
      const [d, x, y] = open[bi]; open[bi] = open[open.length - 1]; open.pop();
      if (d > cost[idx(x, y)]) continue;
      if (x === b[0] && y === b[1]) break;
      for (const [dx, dy] of DIRS){ const X = x + dx, Y = y + dy; if (X < x0 || Y < y0 || X > x1 || Y > y1) continue;
        if (wetIn(X, Y, w)) continue;
        const nd = d + noise(Y*N + X), j = idx(X, Y); if (nd < cost[j]){ cost[j] = nd; prev[j] = idx(x, y); open.push([nd, X, Y]); } }
    }
    let j = idx(b[0], b[1]);
    while (j >= 0){ brush(x0 + j % BW, y0 + ((j/BW) | 0), w, v); j = prev[j]; }
  };
  const segs = [];
  const link = (c1, c2, w, v) => {
    const a = anchorOf(c1, w), b = anchorOf(c2, w);
    if (v === 1) segs.push({ a, b, w });
    const x0 = Math.min(a[0], b[0]), y0 = Math.min(a[1], b[1]), x1 = Math.max(a[0], b[0]), y1 = Math.max(a[1], b[1]);
    if (crossed.has(c1) || crossed.has(c2)){ for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) brush(x, y, w, v); return; }   // straight over the bridge
    walk(a, b, w, v, [x0, y0, x1, y1]);
  };
  const all = [...sq.path, ...sq.trail];
  for (const c of all){
    const cx = c % per, cy = (c/per) | 0;
    for (const [dx, dy] of [[1, 0], [0, 1]]){ if (crossed.has(c) || crossed.has((cy + dy)*per + cx + dx)){      // only along the bridge
        const x = spans.get(crossed.has(c) ? c : (cy + dy)*per + cx + dx); if ((x.dir === 'EW') !== (dx === 1)) continue; }
      const o = (cy + dy)*per + cx + dx; if (cx + dx >= per || cy + dy >= per) continue;
      if (pathSet.has(c) && pathSet.has(o)) link(c, o, fx.pathWidth, 1);
      else if ((trailSet.has(c) || trailSet.has(o)) && (pathSet.has(o) || trailSet.has(o)) && (pathSet.has(c) || trailSet.has(c))) link(c, o, fx.trailWidth, 2);
    }
  }
  // where a sea route lands: a strip two tiles wide from the cell's far side to the water
  for (const { cell:c, side } of sq.landings || []) for (let k = 0; k < C; k++) for (const j of [1, 2]){
    const x = (c % per)*C + (side === 'E' || side === 'W' ? k : j), y = ((c/per) | 0)*C + (side === 'E' || side === 'W' ? j : k); if (allowed(x, y)) reserved[y*N + x] = reserved[y*N + x] || 2; }
  for (const c of all) brush(...anchorOf(c, pathSet.has(c) ? fx.pathWidth : fx.trailWidth), pathSet.has(c) ? fx.pathWidth : fx.trailWidth, pathSet.has(c) ? 1 : 2);
  // from each port's anchor straight out to its edge
  for (const [c, side] of portOf){
    if (!pathSet.has(c)) continue;
    const w = fx.pathWidth, a = anchorOf(c, w), b = side === 'E' ? [N - w, a[1]] : side === 'W' ? [0, a[1]] : side === 'S' ? [a[0], N - w] : [a[0], 0];
    for (let y = Math.min(a[1], b[1]); y <= Math.max(a[1], b[1]); y++) for (let x = Math.min(a[0], b[0]); x <= Math.max(a[0], b[0]); x++) brush(x, y, w, 1);
    segs.push({ a, b, w });
  }
  const road = roadPiece(segs, N, openAt, rng(hash32(seed, 0x20AD)), water && water.any ? (x, y) => water.near(x, y, 1) : () => false);
  const bridged = water && water.any ? toBridges(road, sq, fx, water, seed) : new Set();
  return { reserved, openings, road, bridged };
}
// The road keeps a tile off the water, but at some bridges it runs right up to the planks (owner: a variety). Its last
// tile there is only as wide as the planks, two, since the bank beside them is grass. Adds to the road; returns the
// bridge's cells, which count as road when the road's tiles are chosen, so its edge stays open towards the planks.
function toBridges(road, sq, fx, water, seed){
  const N = fx.N, per = fx.per, w = fx.pathWidth, lane = v => Math.min(N - 2 - w, Math.max(2, v*fx.cell)), bridged = new Set();
  for (const c of sq.crossings || []){
    const mid = c.cells[c.cells.length >> 1], ns = c.dir === 'NS', cx = mid % per, cy = (mid/per) | 0;
    const at = (along, across) => ns ? [lane(cx) + across, along] : [along, lane(cy) + across], from = (ns ? cy : cx)*fx.cell;
    const deck = k => k >= 0 && k < N && water.span(...at(k, 0)); if (!deck(from)) continue;
    if (hash32(seed, mid, 0xB21D) % 1000 >= DIRT_BRIDGE*1000) continue;                       // this one stays on grass
    let a = from, b = from; while (deck(a - 1)) a--; while (deck(b + 1)) b++;
    for (const [end, step] of [[a - 1, -1], [b + 1, 1]]){
      const line = k => Array.from({ length:w }, (_, i) => at(k, i)).filter((p, i) => !(k === end && i > 1)).map(([x, y]) => y*N + x);
      let k = end; while (k > 0 && k < N - 1 && Math.abs(k - end) <= NEAR_BRIDGE && !line(k).every(c => road.has(c))) k += step;
      if (k <= 0 || k >= N - 1 || Math.abs(k - end) > NEAR_BRIDGE) continue;                 // no road on this side: a trail's bridge
      for (let j = end; j !== k; j += step) for (const c of line(j)) road.add(c);
      for (let i = 0; i < w; i++){ const [x, y] = at(end - step, i); if (water.span(x, y)) bridged.add(y*N + x); }
    }
  }
  return bridged;
}

// ---------- the road piece ----------
// Emerald's dirt path has straight edges and outer corners but no inner-corner tile. Where a path turns or meets
// another (Route 117), the cell in the crook is plain dirt, and turns are cut into steps. So the road is any set of
// cells, and a cell's tile follows from which of its four neighbours are road too. The set is built from the plan's
// path links, all joined up: strips as wide as the path, one-tile grass slits between them closed, then at each turn
// the outer corner stepped off and the crook filled, one or two tiles deep. Returns a Set of cells.
const inRoad = (road, N, x, y, open) => {
  // past the map edge the road goes on wherever it runs off through an opening
  const X = Math.max(0, Math.min(N - 1, x)), Y = Math.max(0, Math.min(N - 1, y));
  return X === x && Y === y ? road.has(y*N + x) : road.has(Y*N + X) && open.has(Y*N + X);
};
function roadPiece(segs, N, openAt, r, wetNear = () => false){
  let road = new Set();
  const inner = (x, y) => x >= 2 && y >= 2 && x <= N - 3 && y <= N - 3 && !wetNear(x, y);     // one grass tile before the border ring, and before a bank
  // each edge's opening without its two grass tiles: the only place the road may run to the edge
  const lane = new Map();
  for (const c of openAt){ const x = c % N, y = (c/N) | 0;
    const side = x === 0 ? 'W' : x === N - 1 ? 'E' : y === 0 ? 'N' : 'S', k = side === 'W' || side === 'E' ? y : x;
    const q = lane.get(side) || [N, -1]; lane.set(side, [Math.min(q[0], k), Math.max(q[1], k)]); }
  const onLane = (x, y) => [['W', x < 2, y], ['E', x > N - 3, y], ['N', y < 2, x], ['S', y > N - 3, x]]
    .every(([side, out, k]) => !out || (lane.has(side) && k > lane.get(side)[0] && k < lane.get(side)[1]));
  for (const { a, b, w } of segs)
    for (let y = Math.min(a[1], b[1]); y < Math.max(a[1], b[1]) + w; y++) for (let x = Math.min(a[0], b[0]); x < Math.max(a[0], b[0]) + w; x++)
      if (x >= 0 && y >= 0 && x < N && y < N && !wetNear(x, y) && (inner(x, y) || onLane(x, y))) road.add(y*N + x);
  const has = (x, y) => inRoad(road, N, x, y, openAt);
  for (let grew = true; grew;){ grew = false;
    for (let y = 2; y < N - 2; y++) for (let x = 2; x < N - 2; x++)
      if (!has(x, y) && !wetNear(x, y) && ((has(x - 1, y) && has(x + 1, y)) || (has(x, y - 1) && has(x, y + 1)))){ road.add(y*N + x); grew = true; } }
  road = threeWide(road, N, openAt);
  // turns: find every outer corner and crook first, then step them, so one turn can't feed another
  const turns = [];
  for (let y = 2; y < N - 2; y++) for (let x = 2; x < N - 2; x++) for (const dx of [-1, 1]) for (const dy of [-1, 1]){
    const run = (sx, sy, ox, oy, on) => { let n = 0; while (n < 6 && has(x + sx*n, y + sy*n) === on && has(x + sx*n + ox, y + sy*n + oy) !== on) n++; return n; };
    if (has(x, y) && !has(x - dx, y) && !has(x, y - dy)){                      // outer corner, long sides only (not a road's end)
      if (run(dx, 0, 0, -dy, true) >= 4 && run(0, dy, -dx, 0, true) >= 4) turns.push([x, y, dx, dy, false]);
    } else if (!has(x, y) && has(x - dx, y) && has(x, y - dy)){                // crook: grass with road on two sides
      if (run(dx, 0, 0, -dy, false) >= 4 && run(0, dy, -dx, 0, false) >= 4) turns.push([x, y, dx, dy, true]);
    }
  }
  const deep = r() < 0.5 ? 1 : 2;                                               // one depth per square, so a turn keeps its width
  for (const [x, y, dx, dy, fill] of turns) for (let j = 0; j < deep; j++) for (let i = 0; i + j < deep; i++){
    const X = x + dx*i, Y = y + dy*j; if (!inner(X, Y)) continue;
    if (fill) road.add(Y*N + X); else road.delete(Y*N + X);
  }
  return road;
}
// keep only cells that lie in some 3×3 block of road: a thinner strip has edge tiles back to back and no plain dirt
function threeWide(road, N, open){
  const keep = new Set(), has = (x, y) => inRoad(road, N, x, y, open);
  for (let y = -2; y < N; y++) for (let x = -2; x < N; x++){
    let all = true;
    for (let j = 0; j < 3 && all; j++) for (let i = 0; i < 3 && all; i++) if (!has(x + i, y + j)) all = false;
    if (!all) continue;
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) if (road.has((y + j)*N + x + i) && x + i >= 0 && x + i < N) keep.add((y + j)*N + x + i);
  }
  return keep;
}
// per-cell corner keys (NW NE SW SE, 'A' grass, 'B' dirt): a corner is dirt where both sides next to it are road
function roadCorners(road, N, open, bridged = new Set(), past = () => undefined){      // past: a city's streets go on into its next square, and run along its edges
  const cells = new Map();
  for (const c of road){
    const x = c % N, y = (c/N) | 0, [n, s, w, e] = [[0, -1], [0, 1], [-1, 0], [1, 0]].map(([dx, dy]) => (past(x + dx, y + dy) ?? inRoad(road, N, x + dx, y + dy, open)) || bridged.has((y + dy)*N + x + dx));
    cells.set(c, [n && w, n && e, s && w, s && e].map(b => b ? 'B' : 'A').join(''));
  }
  return cells;
}

// ---------- scenery past the edge ----------
// The game draws the map the player is in, a strip of each connected map, and the 2×2 border block everywhere else
// (src/fieldmap.c). So past a free edge the border block is the neighbour, and near a corner where four squares meet
// the square diagonally across is drawn as the border block too. Returns a map of ring cells to the states facing them
// (free edges: [direction, state]) and the cells that must hold the border's own pattern (corners), where all four
// squares then show the same trees whichever one the player stands in. Corridors, and the tile beside a road, win over the pattern.
function borderStates(R, border){
  return border.map(row => row.map(id => { const s = R.states.findIndex(t => t.id === id && t.free && !t.walk);
    if (s < 0) throw new Error(`border metatile ${id} is not a blocking field state of this rule set`); return s; }));
}
function scenery(R, fx, i, rivers = []){
  const N = fx.N, facing = [], patch = new Map();
  if (!fx.border) return { facing, patch };
  if (N % 2) throw new Error('scenery: the 2×2 border pattern only lines up across squares of even size');
  const B = borderStates(R, fx.border), q = fx.squares[i];
  if (q.look) return { facing, patch, border:B };                             // its far edges are never seen
  const has = (dx, dy) => fx.squares.some(o => o.x === q.x + dx && o.y === q.y + dy);
  const drawn = new Set((fx.diagonals || []).map(d => { const a = fx.squares[d.a]; return `${a.x + (d.side === 'SE')},${a.y + 1}`; }));
  for (let k = 0; k < N; k++){
    const past = side => rivers.some(r => r.square === i && r.side === side && Beyond.besideRiver(r, k));   // a scenery map's own tiles
    if (!has(1, 0) && !past('E')) facing.push([k*N + N - 1, 0, B[k % 2][0]]);
    if (!has(0, 1) && !past('S')) facing.push([(N - 1)*N + k, 1, B[0][k % 2]]);
    if (!has(-1, 0) && !past('W')) facing.push([k*N, 2, B[k % 2][1]]);
    if (!has(0, -1) && !past('N')) facing.push([k, 3, B[1][k % 2]]);
  }
  for (const dx of [-1, 1]) for (const dy of [-1, 1]){
    // four squares meet, or three round a missing one: some square here is seen as the border block from another
    if (has(dx, 0) + has(0, dy) + has(dx, dy) < 2) continue;
    if (drawn.has(`${q.x + (dx > 0)},${q.y + (dy > 0)}`)) continue;            // a wet corner: the squares across it are drawn
    for (let y = 0; y < CORNER_H; y++) for (let x = 0; x < CORNER_W; x++){
      const X = dx < 0 ? x : N - 1 - x, Y = dy < 0 ? y : N - 1 - y;
      patch.set(Y*N + X, B[Y % 2][X % 2]);
    }
  }
  return { facing, patch };
}

// Closed edges block on both sides. A bank's corner on the edge has no blocking tile, though, so where the water ends right
// at an edge one side may stay walkable: the one that faces water, or a square nobody enters, or else the side the water
// is on, with the tile across blocking. Returns those cells of square i's ring.
function looseRing(fx, i, water){
  const N = fx.N, q = fx.squares[i], out = new Set(), shut = new Set();       // shut: a corner lies on two edges, and both must let it
  if (q.look || !fx.diagonals || !water[i].any) return out;                   // plans made by fromPlan.js
  const own = (j, x, y) => { for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (x + a >= 0 && y + b >= 0 && x + a < N && y + b < N && water[j].wet(x + a, y + b)) return true; return false; };
  const beside = (j, x, y) => DIRS.some(([a, b]) => water[j].wet(x + a, y + b));                      // water in any square
  for (const [dx, dy] of DIRS){
    const j = fx.squares.findIndex(o => o.x === q.x + dx && o.y === q.y + dy);
    for (let k = 0; k < N; k++){
      const [x, y] = dx ? [dx > 0 ? N - 1 : 0, k] : [k, dy > 0 ? N - 1 : 0], X = dx ? N - 1 - x : x, Y = dy ? N - 1 - y : y;
      const loose = j < 0 ? false : fx.squares[j].look ? water[i].near(x, y, 2) : water[j].wet(X, Y) || (own(i, x, y) && !own(j, X, Y)) || (beside(i, x, y) && !beside(j, X, Y) && !own(j, X, Y));
      (loose ? out : shut).add(y*N + x);
    }
  }
  for (const c of shut) out.delete(c);
  return out;
}

// ---------- domains for one square ----------
function squareDomains(R, fx, sq, topo, step, seed, edge = { facing:[], patch:new Map() }, water = null){
  const N = fx.N, nW = R.words, dom = new Uint32Array(N*N*nW), base = step.plain ? R.plain : R.free;
  const locked = new Int32Array(N*N).fill(-1), bias = new Float32Array(N*N*4).fill(1);   // per cell: class bias for G H T P
  const openAt = new Set(Object.values(topo.openings).flat());
  const W = water && water.any ? water : null, ground = topo.ground || null, look = !!sq.look;     // look: a square past the edge, only seen
  for (let c = 0; c < N*N; c++){
    const x = c % N, y = (c/N) | 0, ring = x === 0 || y === 0 || x === N - 1 || y === N - 1, below = W && W.wet(x, y - 1);
    for (let w = 0; w < nW; w++){
      let v = below ? R.landBelow[w] : base[w];
      if (topo.reserved[c] || openAt.has(c)) v &= below ? R.walkable[w] : R.freeWalk[w];   // an opening is walkable across its whole width
      else if (ring && !look && !openAt.has(c) && !(edge.loose && edge.loose.has(c)) && !(below && (topo.reserved[c + N] || openAt.has(c + N)))) v &= R.blocking[w];      // no trunk fits between a bank and an opening
      if ((edge.solid && edge.solid.has(c)) || (topo.beside && topo.beside.get(c))) v &= R.blocking[w];
      if (!ring && !look) v &= ~R.edgeOnly[w];
      if (look) v &= R.primary[w];                              // any neighbour's tileset may draw it
      if (ground && ground[c] === Open.OPEN && !topo.reserved[c]) v &= below ? R.walkable[w] : R.freeWalk[w];
      else if (ground && ground[c] === Open.CLOSED) v &= R.blocking[w];
      else if (ground && ground[c] === Open.APART) v &= ~R.tall[w];      // no tall grass out of reach
      if (sq.town) v &= topo.beds && topo.beds[c] && ground[c] === Open.OPEN ? R.tall[w] : ~R.tall[w] & (topo.wild ? ~R.strewn[w] : -1);      // Emerald's towns have no tall grass; the green round a city's core has it in planted blocks
      v &= ~R.pathArt[w];                                       // path art only inside the road piece (a plan rule)
      dom[c*nW + w] = v;
    }
  }
  const lock = (d, c, s) => { d.fill(0, c*nW, c*nW + nW); d[c*nW + (s >>> 5)] = 1 << (s & 31); };
  const wetCell = c => W !== null && W.wet(c % N, (c/N) | 0);
  if (W) for (let c = 0; c < N*N; c++) if (wetCell(c) || W.rock(c % N, (c/N) | 0)){ const s = W.state(c % N, (c/N) | 0); lock(dom, c, s); locked[c] = s; }
  if (look && edge.border) for (let c = 0; c < N*N; c++){ const x = c % N, y = (c/N) | 0; if (!(W && W.near(x, y, Beyond.NEAR)) && !(topo.byRock && topo.byRock.has(c))) lock(dom, c, edge.border[y & 1][x & 1]); }
  for (const [c, d, s] of edge.facing) if (!wetCell(c)) for (let w = 0; w < nW; w++) dom[c*nW + w] &= R.compat[(d + 2) & 3][s][w];
  const byRoad = c => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (topo.road.has(c + dy*N + dx)) return true; return false; };
  for (const [c, s] of edge.patch) if (!topo.reserved[c] && !openAt.has(c) && !byRoad(c) && !(W && W.near(c % N, (c/N) | 0, 2))) lock(dom, c, s);   // dirt never meets a trunk
  // the plan's masses: forest and meadow weigh the classes differently
  const massAt = c => look ? 1 : sq.mass ? +sq.mass[(((c/N) | 0)/fx.cell | 0)*fx.per + ((c % N)/fx.cell | 0)] : -1;
  if (sq.mass) for (let c = 0; c < N*N; c++){ const m = massAt(c), k = m === 1 ? FOREST_BIAS : MEADOW_BIAS; for (let j = 0; j < 4; j++) bias[c*4 + j] *= k[j];
    if (ground && ground[c] === Open.OPEN && m === 1) bias[c*4] *= 4;                         // a clearing is part grass, part tall grass
    if (ground && ground[c] === Open.FREE) bias[c*4 + 2] *= 4; }                              // clumps and the edge of the trees
  // soft templates: overlapping, jittered template class grids vote for classes (weights only); overlap keeps
  // the 8-tile lattice from showing as blocks
  if (step.templates && R.templates.length){
    const r = rng(hash32(seed, 0x7E3));
    for (let ty = -4; ty < N; ty += TEMPLATE_STRIDE) for (let tx = -4; tx < N; tx += TEMPLATE_STRIDE){
      const t = R.templates[Math.floor(r()*R.templates.length)], ox = Math.floor(r()*Math.max(1, t.w - 7)), oy = Math.floor(r()*Math.max(1, t.h - 7));
      const jx = tx + Math.floor(r()*5) - 2, jy = ty + Math.floor(r()*5) - 2;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++){
        const X = jx + x, Y = jy + y; if (X < 0 || Y < 0 || X >= N || Y >= N) continue;
        if (massAt(Y*N + X) === 1) continue;                                  // forest keeps its own weights
        const j = 'GHTP'.indexOf(t.classes[(oy + y)*t.w + ox + x]);
        if (j >= 0) bias[(Y*N + X)*4 + j] *= TEMPLATE_VOTE;
      }
    }
  }
  // the road piece: its cells are locked to the dirt path edge set by their corners
  const road = [];
  if (R.road && !step.plain) for (const [c, k] of roadCorners(topo.road, N, openAt, topo.bridged, topo.past)){
    const st = k === 'BBBB' ? R.road.fillState : R.road.corners[k];
    if (st === undefined) throw new Error(`road cell (${c % N}, ${(c/N) | 0}) has no tile for corners ${k}`);
    dom.fill(0, c*nW, c*nW + nW); dom[c*nW + (st >>> 5)] = 1 << (st & 31); locked[c] = st; road.push(c);
  }
  // a paved city's ground
  if (topo.paint) for (const [c, s] of topo.paint){ lock(dom, c, s); locked[c] = s; }
  // a town's buildings, a landmark's look
  if (topo.walls) for (const [c, s] of topo.walls){ lock(dom, c, s); locked[c] = s; }
  // hard stamps: seeded spots off the corridors and the ring, structure cells locked
  const placed = [];
  if (step.stamps){
    // cliff corners, stairs and ledges belong to relief; the O6 squares are flat, so only open-field pieces are placed
    const usable = R.stamps.filter(s => s.placeable && !FLAT_ONLY_EXCLUDED.includes(s.kind) && !(topo.wild && s.cells.some(c => c !== null && [SIGN, 4, 224].includes(R.states[c].id))) && !(sq.landmark && s.cells.some(c => c !== null && R.states[c].id === SIGN))), r = rng(hash32(seed, 0x57A));
    const busy = new Uint8Array(N*N), stood = new Set();                      // stood: tiles the stamps so far block
    for (let c = 0; c < N*N; c++) if (topo.reserved[c] || topo.road.has(c) || (topo.walls && topo.walls.has(c)) || (topo.hold && topo.hold.has(c)) || (topo.beds && topo.beds[c]) || edge.patch.has(c) || (W && W.near(c % N, (c/N) | 0, 1)) || massAt(c) === 1) busy[c] = 1;
    const want = 3 + Math.floor(r()*3);
    for (let tries = 0; tries < 60 && placed.length < want && usable.length; tries++){
      const s = usable[Math.floor(r()*usable.length)], x0 = 2 + Math.floor(r()*(N - s.w - 4)), y0 = 2 + Math.floor(r()*(N - s.h - 4));
      let ok = true;
      const shut = new Set(ground ? s.cells.flatMap((st, i) => st === null || R.states[st].walk ? [] : [(y0 + ((i/s.w) | 0))*N + x0 + i % s.w]) : []);
      if (ground && ([...shut].some(c => ground[c] === Open.APART) || !Open.staysJoined(ground, N, new Set([...stood, ...shut])))) continue;
      for (let y = -1; y <= s.h && ok; y++) for (let x = -1; x <= s.w && ok; x++) if (busy[(y0 + y)*N + x0 + x]) ok = false;
      if (!ok) continue;
      // keep the stamp only if the domains stay arc consistent with it (a stamp that can't fit is skipped, not forced)
      const trial = dom.slice();
      s.cells.forEach((st, i) => { if (st === null) return; const c = (y0 + ((i/s.w) | 0))*N + x0 + i % s.w;
        trial.fill(0, c*nW, c*nW + nW); trial[c*nW + (st >>> 5)] = 1 << (st & 31); });
      if (!solveGrid(R, N, N, trial.slice(), bias, 0, 0, true).ok) continue;
      dom.set(trial); for (const c of shut) stood.add(c);
      for (let y = -1; y <= s.h; y++) for (let x = -1; x <= s.w; x++) busy[(y0 + y)*N + x0 + x] = 1;
      s.cells.forEach((st, i) => { if (st !== null) locked[(y0 + ((i/s.w) | 0))*N + x0 + i % s.w] = st; });
      placed.push({ id:s.id, x:x0, y:y0 });
    }
  }
  const prio = Uint8Array.from(topo.reserved, v => v === 1 ? 1 : 0);
  return { dom, bias, locked, placed, prio, road };
}

// ---------- the WFC core on any W×H grid ----------
// dom: Uint32Array W*H*words (modified in place); bias: per cell G/H/T/P multipliers. Returns { ok, cells, backtracks, why }.
function solveGrid(R, W, H, dom, bias, seed, maxBacktracks = MAX_BACKTRACKS, checkOnly = false, prio = null){
  const nW = R.words, nS = R.nS, cells = new Int32Array(W*H).fill(-1), r = rng(seed);
  const trail = [];                                         // [cell, ...old words]
  const stamp = new Int32Array(W*H).fill(-1);               // decision level that last saved this cell
  const decisions = [];                                     // { cell, state, trailLen }
  let level = 0, backtracks = 0;
  const save = c => { if (stamp[c] === level) return; trail.push([c, stamp[c], dom.slice(c*nW, c*nW + nW)]); stamp[c] = level; };
  const count = c => { let n = 0; for (let w = 0; w < nW; w++) n += popcount(dom[c*nW + w]); return n; };
  const allowed = new Uint32Array(nW);
  const propagate = queue => {
    const inQ = new Uint8Array(W*H); for (const c of queue) inQ[c] = 1;
    while (queue.length){
      const c = queue.pop(); inQ[c] = 0;
      const x = c % W, y = (c/W) | 0;
      for (let d = 0; d < 4; d++){
        const X = x + DIRS[d][0], Y = y + DIRS[d][1]; if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        allowed.fill(0);
        forEachBit(dom.subarray(c*nW, c*nW + nW), s => { const m = R.compat[d][s]; for (let w = 0; w < nW; w++) allowed[w] |= m[w]; });
        const n = Y*W + X; let changed = false, empty = true;
        for (let w = 0; w < nW; w++){ const v = (dom[n*nW + w] & allowed[w]) >>> 0; if (v !== dom[n*nW + w]){ if (!changed){ save(n); changed = true; } dom[n*nW + w] = v; } if (v) empty = false; }
        if (empty) return n;
        if (changed && !inQ[n]){ inQ[n] = 1; queue.push(n); }
      }
    }
    return -1;
  };
  const undoTo = len => { while (trail.length > len){ const [c, st, old] = trail.pop(); dom.set(old, c*nW); stamp[c] = st; } };
  const single = n => { if (count(n) !== 1) return -1; let t = -1; forEachBit(dom.subarray(n*nW, n*nW + nW), q => { t = q; }); return t; };
  const weightOf = (c, s) => {
    const st = R.states[s], x = c % W, y = (c/W) | 0, j = 'GHTP'.indexOf(st.cls);
    let w = Math.sqrt(st.count + 1)*(j >= 0 ? bias[c*4 + j] : 1);
    for (let d = 0; d < 4; d++){
      const X = x + DIRS[d][0], Y = y + DIRS[d][1]; if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
      const n = Y*W + X; if (count(n) !== 1) continue;
      let t = -1; forEachBit(dom.subarray(n*nW, n*nW + nW), q => { t = q; });
      w *= (R.pairW[(d + 2) & 3].get(t*nS + s) || 0) + 0.25;   // how often t's neighbour in direction d+2 is s
    }
    // 2×2 micro-patterns: every window around c whose other three cells are decided
    for (const [ox, oy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]){
      const x0 = x + ox, y0 = y + oy; if (x0 < 0 || y0 < 0 || x0 + 1 >= W || y0 + 1 >= H) continue;
      const q = [y0*W + x0, y0*W + x0 + 1, (y0 + 1)*W + x0, (y0 + 1)*W + x0 + 1].map(n => n === c ? s : single(n));
      if (q.includes(-1)) continue;
      w *= (R.micro.get(((q[0]*nS + q[1])*nS + q[2])*nS + q[3]) || 0) + MICRO_FLOOR;
    }
    return w;
  };
  let bad = propagate([...Array(W*H).keys()]);
  if (bad >= 0) return { ok:false, why:`initial domains conflict at (${bad % W}, ${(bad/W) | 0})`, backtracks, at:bad };
  if (checkOnly) return { ok:true, backtracks };
  for (;;){
    // most constrained undecided cell; seeded tie-break
    // cells with a higher priority go first (the path corridor, so the road is laid as one piece)
    let best = -1, bestN = Infinity, bestT = 0, bestP = -1;
    for (let c = 0; c < W*H; c++){ const n = count(c); if (n <= 1) continue; const p = prio ? prio[c] : 0, t = hash32(seed, c);
      if (p > bestP || (p === bestP && (n < bestN || (n === bestN && t > bestT)))){ best = c; bestN = n; bestT = t; bestP = p; } }
    if (best < 0) break;
    const opts = []; let tot = 0;
    forEachBit(dom.subarray(best*nW, best*nW + nW), s => { const w = weightOf(best, s); opts.push([s, w]); tot += w; });
    let pickR = r()*tot, s = opts[opts.length - 1][0];
    for (const [q, w] of opts){ pickR -= w; if (pickR <= 0){ s = q; break; } }
    level++; decisions.push({ cell:best, state:s, trailLen:trail.length });
    save(best); dom.fill(0, best*nW, best*nW + nW); dom[best*nW + (s >>> 5)] = 1 << (s & 31);
    bad = propagate([best]);
    while (bad >= 0){
      // dead end: undo the last decision and forbid its choice; climb further while that empties the cell
      if (++backtracks > maxBacktracks || !decisions.length) return { ok:false, why:`gave up after ${backtracks} backtracks near (${bad % W}, ${(bad/W) | 0})`, backtracks, at:bad };
      const dcs = decisions.pop(); undoTo(dcs.trailLen); level--;
      save(dcs.cell); dom[dcs.cell*nW + (dcs.state >>> 5)] &= ~(1 << (dcs.state & 31));
      bad = count(dcs.cell) ? propagate([dcs.cell]) : dcs.cell;
    }
  }
  for (let c = 0; c < W*H; c++){ let t = -1; forEachBit(dom.subarray(c*nW, c*nW + nW), q => { t = q; }); cells[c] = t; }
  return { ok:true, cells, backtracks };
}

// ---------- squares joined by seams (O6 pair, X4 2×2 and 3×3) ----------
// fx.squares carry their region position (x, y); fx.seams are { a, b, side:'E' | 'S' } (b is east of or below a).
// Seams are solved first as overlapping blocks (overworld-architecture › Gameplay and seams; seamBlocks below), then
// each interior against its locked seams. A block copies the squares' domains in, solves, and locks its core back.
function blockFrom(dd, nW, W, H, at){
  const dom = new Uint32Array(W*H*nW), bias = new Float32Array(W*H*4), prio = new Uint8Array(W*H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){
    const [sq, c] = at(x, y), b = y*W + x, src = dd[sq];
    dom.set(src.dom.subarray(c*nW, c*nW + nW), b*nW); bias.set(src.bias.subarray(c*4, c*4 + 4), b*4); prio[b] = src.prio[c];
  }
  return { dom, bias, prio };
}
function lockBlock(dd, nW, B, cells){
  for (let y = 0; y < B.H; y++) for (let x = 0; x < B.W; x++){
    if (!B.core(x, y)) continue;
    const [sq, c] = B.at(x, y), s = cells[y*B.W + x], d = dd[sq].dom;
    d.fill(0, c*nW, c*nW + nW); d[c*nW + (s >>> 5)] = 1 << (s & 31);
  }
}
// Seam lines. All the seams on one boundary between two columns of squares (or two rows) are solved as one block,
// the whole length of the region: tree rows and columns carry their pattern along a seam, so a seam solved square by
// square (or a corner solved alone) can lock a cell the far end of the line can't follow. East–west lines first, then
// north–south lines, whose crossing cells are already locked. Each block has SEAM_MARGIN cells of context on both
// sides, solved but not locked, so a locked cell always has a follow-up in the interior next to it.
// Squares need region positions (x, y). A region may have any shape: a boundary with gaps gives one block for each run of
// joined squares.
function seamBlocks(fx){
  const N = fx.N, K = SEAM_DEPTH, M = SEAM_MARGIN, D = K + M, out = [];
  const at = new Map(fx.squares.map((q, i) => [`${q.x},${q.y}`, i]));
  const xs = fx.squares.map(q => q.x), ys = fx.squares.map(q => q.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const seamSet = new Set();
  for (const sm of fx.seams){
    const A = fx.squares[sm.a], B = fx.squares[sm.b];
    if (sm.side === 'E' && !(B.x === A.x + 1 && B.y === A.y) || sm.side === 'S' && !(B.y === A.y + 1 && B.x === A.x) || !'ES'.includes(sm.side))
      throw new Error(`seam ${sm.a}${sm.side}${sm.b}: b must be the square east (E) or south (S) of a`);
    seamSet.add(`${sm.a}${sm.side}${sm.b}`);
  }
  // the squares joined over one boundary, in runs: a run ends where a square is missing or two neighbours aren't joined
  const runs = (from, to, pair) => {
    const all = []; let run = null;
    for (let k = from; k <= to; k++){ const p = pair(k); if (p){ if (!run) all.push(run = []); run.push(p); } else run = null; }
    return all;
  };
  const joined = (a, side, b) => a !== undefined && b !== undefined && seamSet.has(`${a}${side}${b}`) ? [a, b] : null;
  for (let x = x0; x < x1; x++) for (const rows of runs(y0, y1, y => joined(at.get(`${x},${y}`), 'E', at.get(`${x + 1},${y}`))))
    out.push({ name:`seam line x ${x}|${x + 1}`, W:2*D, H:rows.length*N, core:xx => xx >= M && xx < M + 2*K,
      at:(xx, yy) => { const [a, b] = rows[(yy/N) | 0], r = yy % N; return xx < D ? [a, r*N + N - D + xx] : [b, r*N + xx - D]; } });
  for (let y = y0; y < y1; y++) for (const cols of runs(x0, x1, x => joined(at.get(`${x},${y}`), 'S', at.get(`${x},${y + 1}`))))
    out.push({ name:`seam line y ${y}/${y + 1}`, W:cols.length*N, H:2*D, core:(xx, yy) => yy >= M && yy < M + 2*K,
      at:(xx, yy) => { const [a, b] = cols[(xx/N) | 0], c = xx % N; return yy < D ? [a, (N - D + yy)*N + c] : [b, (yy - D)*N + c]; } });
  return out;
}

// The road crosses a seam only where both squares run it off the same edge cells; a run open on one side only would
// leave dirt facing grass across the seam. Such a run is pulled back to one grass tile before the border instead (a
// topology choice made before any tile is picked; the corridor underneath stays). Changes topo[i].road in place.
function agreeRoads(fx, topo){
  const N = fx.N;
  for (const sm of fx.seams){
    const A = topo[sm.a], B = topo[sm.b], east = sm.side === 'E'; if (A.shared && A.shared.includes(sm.side)) continue;      // laid as one
    const edge = (t, far, k) => t.road.has(east ? k*N + (far ? N - 1 : 0) : (far ? N - 1 : 0)*N + k);
    let same = true;
    for (let k = 0; k < N; k++) if (edge(A, true, k) !== edge(B, false, k)) same = false;
    if (same) continue;
    for (const [t, far] of [[A, true], [B, false]]){
      for (const c of (t.stubs || {})[far ? sm.side : east ? 'W' : 'N'] || []) t.road.delete(c);      // a short end of dirt below the Cycling Road comes from next door or not at all
      for (let k = 0; k < N; k++) for (let d = 0; d < 2; d++){ const e = far ? N - 1 - d : d; t.road.delete(east ? k*N + e : e*N + k); }
      if (!t.shared) t.road = threeWide(t.road, N, new Set(Object.values(t.openings).flat()));
    }
  }
}
// Where no tree fits a corner of the closed ground, the plan lets those few tiles go either way, before any tile is
// chosen: the domains are checked for conflicts, and the closed tiles nearest a conflict are set free. The gate still
// counts what the player can't reach.
function setFree(ground, N, at, reach){
  if (!ground || at === undefined) return;
  for (let y = -reach; y <= reach; y++) for (let x = -reach; x <= reach; x++){ const X = at % N + x, Y = ((at/N) | 0) + y;
    if (X >= 0 && Y >= 0 && X < N && Y < N && ground[Y*N + X] === Open.CLOSED) ground[Y*N + X] = Open.APART; }
}
// Where the player would run into an invisible wall in square i: land beside water nobody may surf on (past the region's edge, or behind its
// rocks), and edge tiles that may stay walkable though nobody can go on. 'under': those right under a bank, which trees close themselves
function offLimits(fx, i, topo, edge, water){
  const N = fx.N, q = fx.squares[i], out = new Set(); out.under = new Set(); if (!water.any) return out;
  const past = (x, y) => { const X = q.x + Math.floor(x/N), Y = q.y + Math.floor(y/N); return (X !== q.x || Y !== q.y) && fx.squares.some(o => o.look && o.x === X && o.y === Y); };
  for (let c = 0; c < N*N; c++){ const x = c % N, y = (c/N) | 0; if (water.wet(x, y)) continue;
    if (DIRS.some(([a, b]) => water.shut(x + a, y + b) || (past(x + a, y + b) && (water.wet(x + a, y + b) || edge.loose.has(c))))) (water.wet(x, y - 1) && !topo.reserved[c] ? out.under : out).add(c); }
  return out;
}
// Where the player still gets to shut water, on foot or with Surf, a boulder stands in it; where they get to land past the region's edge, that
// tile is solid. Before any tile is chosen, so the way is taken to be open wherever it may be. Returns how many boulders it set.
function shoreRocks(R, fx, land, topo, edges, water){
  const N = fx.N, nS = R.nS, at = new Map(fx.squares.map((q, i) => [`${q.x},${q.y}`, i])), seen = fx.squares.map(() => new Uint8Array(N*N)), todo = [];
  if (!land.any || !topo.some(t => t.ground)) return 0;
  const open = topo.map(t => new Set(Object.values(t.openings).flat())), name = ['pond', 'sea'].map((kind, k) => new Map(Object.entries((k ? R.water.ocean : R.water.shapes) || {}).map(([n, s]) => [s, [kind, n]])));
  const wet = (i, c) => water[i].wet(c % N, (c/N) | 0) && !water[i].deck(c % N, (c/N) | 0), rock = (i, c) => water[i].rock(c % N, (c/N) | 0), shut = (i, c) => !!fx.squares[i].look || water[i].shut(c % N, (c/N) | 0);
  const may = (i, c) => {
    const x = c % N, y = (c/N) | 0, t = topo[i]; if (fx.squares[i].look || rock(i, c)) return false; if (wet(i, c)) return !shut(i, c);
    if (open[i].has(c) || t.reserved[c]) return true;
    if (t.walls && t.walls.has(c)) return R.states[t.walls.get(c)].coll === 0;
    if (edges[i].solid && edges[i].solid.has(c)) return false;
    if ((x === 0 || y === 0 || x === N - 1 || y === N - 1) && !(edges[i].loose && edges[i].loose.has(c)) && !(water[i].wet(x, y - 1) && (t.reserved[c + N] || open[i].has(c + N)))) return false;
    return !t.ground || t.ground[c] !== Open.CLOSED;
  };
  const has = (d, a, b) => (R.compat[d][a][b >>> 5] >>> (b & 31)) & 1, wall = new Map(), enter = (i, c) => { if (!seen[i][c]){ seen[i][c] = 1; todo.push([i, c]); } };
  open.forEach((s, i) => { if (!fx.squares[i].look) for (const c of s) enter(i, c); });
  while (todo.length){
    const [i, c] = todo.pop(), q = fx.squares[i];
    for (const [dx, dy] of DIRS){
      const X = c % N + dx, Y = ((c/N) | 0) + dy, sx = Math.floor(X/N), sy = Math.floor(Y/N), j = sx || sy ? at.get(`${q.x + sx},${q.y + sy}`) : i; if (j === undefined) continue;
      const d = (Y - sy*N)*N + X - sx*N;
      if (may(j, d)) enter(j, d); else if (!rock(j, d) && (wet(j, d) ? shut(j, d) : fx.squares[j].look)) wall.set(j*N*N + d, [j, d, i, c]);
    }
  }
  const boulder = (j, d) => {
    const x = d % N, y = (d/N) | 0, at = `${(fx.squares[j].x - land.x0)*N + x},${(fx.squares[j].y - land.y0)*N + y}`, [kind, shape] = name[0].get(water[j].state(x, y)) || name[1].get(water[j].state(x, y)) || [];
    const s = kind && R.water.rocks.boulder[kind][shape]; if (s === undefined || rock(j, d)) return false;
    const next = (X, Y) => X < 0 || Y < 0 || X >= N || Y >= N ? -1 : water[j].wet(X, Y) || water[j].rock(X, Y) ? water[j].state(X, Y) : -1;
    if (DIRS.some(([a, b], k) => { const n = next(x + a, y + b); return n >= 0 && !has(k, s, n); })) return false;
    land.rocks.set(at, s); land.shut.add(at); return true;
  };
  let set = 0;
  for (const [j, d, i, c] of wall.values()){
    const x = d % N, y = (d/N) | 0;
    if (!wet(j, d)){                                          // nothing solid stands right under a bank, so the tile across the edge closes instead
      const [e, f] = !water[j].wet(x, y - 1) ? [j, d] : [i, c], own = edges[e]; if (water[e].wet(f % N, ((f/N) | 0) - 1) || topo[e].reserved[f] || (own.never && own.never.has(f))) continue;
      own.solid = own.solid || new Set(); if (!own.solid.has(f)){ own.solid.add(f); set++; } continue;
    }
    // the map's last land with scenery water past it: a tree or rock on that land closes it, not a row of boulders in the water (owner, 2026-12-24)
    if (fx.squares[j].look && !wet(i, c) && !topo[i].reserved[c] && !open[i].has(c) && !(edges[i].never && edges[i].never.has(c)) && !water[i].wet(c % N, ((c/N) | 0) - 1)){
      const own = edges[i]; own.solid = own.solid || new Set(); if (!own.solid.has(c)){ own.solid.add(c); set++; } continue;
    }
    if (boulder(j, d) || (wet(i, c) && boulder(i, c))) set++;            // a corner of the shore takes none: the water beside it does
  }
  return set;
}
function loosen(R, fx, topo, edges, water, blocksToSolve){
  const N = fx.N, nW = R.words, bare = { stamps:false, templates:false };
  const views = [...fx.squares.map((q, i) => ({ W:N, H:N, at:(x, y) => [i, y*N + x] })), ...blocksToSolve], tries = new Map();
  // the hedge that keeps the player off an invisible wall opens last, as do the rows of trees that wind the way below the Cycling Road
  const guard = (i, c) => { const off = edges[i].off; if (topo[i].hedge && topo[i].hedge.has(c)) return true; return !!off && (off.under.has(c) || off.has(c - 1) || off.has(c + 1) || off.has(c - N) || off.has(c + N)); };
  let freed = 0; const stuck = new Map(), where = [];                                   // views no freeing helps: the solve will say why
  // only what changed is looked at again: a view whose squares are as they were when it passed passes still
  const dd = fx.squares.map(() => null), changed = new Set(fx.squares.keys()), sees = views.map(B => { const t = new Set(); for (const y of [0, B.H - 1]) for (let x = 0; x < B.W; x++) t.add(B.at(x, y)[0]); for (const x of [0, B.W - 1]) for (let y = 0; y < B.H; y++) t.add(B.at(x, y)[0]); return t; }), due = new Set(views.keys());
  for (let round = 0; round < 200; round++){
    for (const i of changed) dd[i] = squareDomains(R, fx, fx.squares[i], topo[i], bare, 0, edges[i], water[i]);
    changed.clear(); let clean = true;
    for (const vi of [...due].sort((a, b) => a - b)){
      const B = views[vi]; if (stuck.has(vi)) continue;
      const res = solveGrid(R, B.W, B.H, blockFrom(dd, nW, B.W, B.H, B.at).dom, new Float32Array(B.W*B.H*4).fill(1), 0, 0, true);
      if (res.ok){ due.delete(vi); continue; }
      clean = false;
      const k = `${B.W}:${res.at}`, reach = 1 + (tries.get(k) || 0), bx = res.at % B.W, by = (res.at/B.W) | 0; tries.set(k, reach);
      for (let y = Math.max(0, by - reach); y <= Math.min(B.H - 1, by + reach); y++) for (let x = Math.max(0, bx - reach); x <= Math.min(B.W - 1, bx + reach); x++){
        const [i, c] = B.at(x, y), g = topo[i].ground, e = edges[i]; if (reach > 2 && e.solid && e.solid.delete(c)){ (e.never = e.never || new Set()).add(c); changed.add(i); }
        if (g && g[c] === Open.CLOSED && (reach < 3 ? !guard(i, c) : Math.max(Math.abs(x - bx), Math.abs(y - by)) <= reach - 2 || !guard(i, c))){ g[c] = Open.APART; freed++; changed.add(i); } }
      if (reach > 6) where.push(B.at(bx, by)), stuck.set(vi, `no way to close it near (${bx}, ${by}) of ${vi < fx.squares.length ? `square (${fx.squares[vi].x}, ${fx.squares[vi].y})` : B.name}`);
    }
    if (clean) break;
    sees.forEach((t, vi) => { for (const i of changed) if (t.has(i)) due.add(vi); });
  }
  return { text:`open ground: ${freed} closed tiles set free${[...stuck.values()].map(w => `; ${w}`).join('')}`, stuck:where };
}
const LOT_PLANS = 48;                             // plans of a town looked at for room for its parking lot
// what town.js needs to know of the tiles: the buildings, a street's top edge, and what may stand right above it
function townKit(R){
  const c = R.road.corners;
  return { ...R.buildings, legal:(d, a, b) => a !== undefined && b !== undefined && ((R.compat[d][a][b >>> 5] >>> (b & 31)) & 1) === 1, find:id => R.states.findIndex(s => s.id === id && (s.id !== CityLay.TALL || s.free)),
    // a tile of a drawing laid whole: the state of a structure's cell, which may have every neighbour Emerald shows, where there is one
    laid:id => { const k = R.states.findIndex(s => s.id === id && s.cls === 'M' && s.elev === 3); return k >= 0 ? k : R.states.findIndex(s => s.id === id && (s.id !== CityLay.TALL || s.free)); }, top:{ left:c.AAAB, mid:c.AABB, right:c.AABA }, under:(a, b) => !!((R.compat[1][a][b >>> 5] >>> (b & 31)) & 1) };
}
// a town square: the openings of any square, but its streets and buildings come from town.js
function townTopo(R, fx, sq, seed, water, edge, free = () => true, tries = TOWN_TRIES){      // free(x, y): what else its houses and streets keep off
  const N = fx.N, topo = chisel({ ...sq, path:[], trail:[], crossings:[] }, fx, seed, water), shut = nearScenery(edge.patch, N);
  if (!R.buildings) return { why:`the ${R.json.secondary} rule set has no buildings` };
  const clear = (x, y) => x >= 1 && y >= 1 && x < N - 1 && y < N - 1 && free(x, y) && !shut(y*N + x) && !(water && water.any && water.near(x, y, 1));
  const lay = (clear, from = 0, to = tries) => { let t = null; for (let k = from; k < to && (!t || t.why); k++) t = Town.layTown(sq, N, fx.cell, townKit(R), clear, k ? hash32(seed, 0x7043, k) : hash32(seed, 0x7043)); return t; };
  let t = null, cave = null;
  if (sq.landmark){                                         // a dungeon's second door finds its place first, then the town is laid round it, with as many buildings as it can keep
    const legal = (d, a, b) => ((R.compat[d][a][b >>> 5] >>> (b & 31)) & 1) === 1, grass = R.states.findIndex(s => s.free && s.id === 1), main = new Set(Town.mainStreet(sq, N, fx.cell).flatMap(([x0, y0, x1, y1]) => { const s = []; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) s.push(y*N + x); return s; }));
    for (const look of TownCave.looks({ townLedge:'ledge', townSmash:'smash', townSurf:'surf' }[sq.landmark.look] || 'rock', R, legal, grass, hash32(seed, 0xCA7E))){
      const spots = TownCave.spots(look, N, (i, j) => clear(i, j) && !main.has(j*N + i), hash32(seed, 0xCA7F));
      for (let k = 0; k < CAVE_PLANS && !t; k++) for (const [x, y] of spots){      // one street plan at every spot before the next
        const n = lay((i, j) => clear(i, j) && !(i >= x - 1 && i <= x + look.w && j >= y - 1 && j <= y + look.h + 1), k, k + 1); if (n.why) continue;
        if (!t || n.buildings.length > t.buildings.length){ t = n; cave = { look, x, y }; } if (t.buildings.length === sq.town.buildings.length) break; }
      if (t) break;
    }
  }
  const doorless = !!sq.landmark && !cave;                  // no room beside the houses: the town keeps them, and the dungeon its one door
  if (!t) t = lay(clear);
  if (t.why) return t;
  // room for the town's parking lot (lots.js): of the first plans with every building the first plan has, one that leaves some
  const spare = (t, cave) => { const near = (b, x, y, d) => x >= b.x - d && y >= b.y - d && x < b.x + b.w + d && y < b.y + b.h + d + 1;
    const roof = t.buildings.find(b => R.buildings[b.id].top), beside = (x, y) => clear(x, y) && !(roof && Town.beside(roof, x, y)) && !t.buildings.some(b => near(b, x, y, 1)) && !(cave && near({ x:cave.x, y:cave.y, w:cave.look.w, h:cave.look.h }, x, y, 1));
    return Lots.room(N, (x, y) => beside(x, y) && !topo.reserved[y*N + x] && !t.road.has(y*N + x) && !(t.grass && t.grass.has(y*N + x)), (hash32(seed, 0x107) % 1000)/1000, beside); };
  let lot = spare(t, cave);
  for (let k = 1; !lot && !cave && k <= LOT_PLANS; k++){ const n = lay(clear, k, k + 1); if (n.why || n.buildings.length < t.buildings.length) continue; lot = spare(n, null); if (lot) t = n; }
  if (lot) for (let y = lot.y; y < lot.y + lot.h; y++) for (let x = lot.x; x < lot.x + lot.w; x++) topo.reserved[y*N + x] = topo.reserved[y*N + x] || 2;
  topo.road = t.road; for (const c of t.road) topo.reserved[c] = 1; for (const c of t.grass || []) topo.reserved[c] = 2;
  topo.buildings = t.buildings; topo.walls = new Map(); topo.doorless = doorless;
  for (const b of t.buildings){
    const kit = R.buildings[b.id];
    for (let y = -1; y <= b.h; y++) for (let x = -1; x <= b.w; x++){ const c = (b.y + y)*N + b.x + x;
      if (x >= 0 && y >= 0 && x < b.w && y < b.h) topo.walls.set(c, kit.cells[y*b.w + x]); else if (!topo.reserved[c]) topo.reserved[c] = 2; }
    if (!kit.top) continue;                                   // woods at both sides of a yard that runs off the top
    // the last tree by the fence stands a tile lower, its top beside it
    topo.beside = new Map(); for (let y = 0; y <= b.h + 1; y++) for (let x = 0; x < N; x++) if (Town.beside(b, x, y)){ const c = y*N + x, rim = x === b.x - 1 || x === b.x + b.w; topo.reserved[c] = 0; topo.beside.set(c, rim ? y !== b.h - 1 && y <= b.h : y < b.h); }      // true: closed, else whatever the trees need
  }
  if (cave){
    const { look:l, x:x0, y:y0 } = cave, body = new Map(), ring = [];
    for (let y = -1; y <= l.h; y++) for (let x = -1; x <= l.w; x++){ const c = (y0 + y)*N + x0 + x, s = x >= 0 && y >= 0 && x < l.w && y < l.h ? l.cells[y*l.w + x] : null; if (s !== null) body.set(c, s); else if (!topo.reserved[c]) ring.push(c); }
    if (sq.rocky && !l.oneWay){                              // the mountain may grow into the range, so a way to its door is kept from the street
      const way = Uint8Array.from({ length:N*N }, (_, c) => t.road.has(c) ? 1 : 0), start = [x0 + l.door[0] - 1, y0 + l.h];
      if (Landmark.approach({ body, hold:new Set(topo.walls.keys()), start }, way, N, (x, y) => !shut(y*N + x) && !(water && water.any && water.near(x, y, 1)))){
        way.forEach((v, c) => { if (v === 2) topo.reserved[c] = topo.reserved[c] || 2; }); topo.peak = { body:[...body.keys()], ring:ring.filter(c => !topo.reserved[c]), door:[x0 + l.door[0], y0 + l.door[1]] }; }
    }
    for (const c of ring) topo.reserved[c] = topo.reserved[c] || 2;
    for (const [c, s] of body) topo.walls.set(c, s);
    topo.landmark = { look:sq.landmark.look, kind:sq.landmark.kind, x:x0, y:y0, w:l.w, h:l.h, door:[x0 + l.door[0], y0 + l.door[1]], ...(l.oneWay ? { oneWay:[x0 + l.sill[0], y0 + l.sill[1]] } : {}), ...(l.behind ? { behind:l.behind, foot:[x0 + l.foot[0], y0 + l.foot[1]] } : {}), ...(l.rocks ? { rocks:l.rocks.map(([x, y]) => [x0 + x, y0 + y]) } : {}) };
  }
  return topo;
}
// what cityPaint.js needs besides
function pavedKit(R){
  return { paved:R.paved, dirt:{ fill:R.road.fillState, corners:R.road.corners },
    grass:R.states.findIndex(s => s.free && s.id === 1), flower:R.states.findIndex(s => s.free && s.id === CityLay.FLOWER) };
}
// a city in a tileset of its own (Lilycove's, Slateport's): its streets on grass, where that tileset may be drawn
function lookKit(R, look){
  const { street, pieces } = R.cityLooks[look], c = street.corners, grass = R.states.findIndex(s => s.free && s.id === 1);
  return { ...Object.fromEntries(Object.entries(pieces).map(([n, p]) => [n, { ...p, cells:p.cells.map(s => s ?? grass) }])), top:{ left:c.AAAB, mid:c.AABB, right:c.AABA }, street,
    grass, dirt:{ fill:R.road.fillState, corners:R.road.corners } };
}
// the squares of a city of several, laid as one (cityLay.js): a map from square to its topology, or { why }
function cityTopos(R, fx, water, edges){
  const N = fx.N, out = new Map(), groups = new Map(), used = new Set(fx.parks);      // the parks the region has already, those of cities solved apart from these (fx.parks) with them: no two alike
  fx.squares.forEach((q, i) => { if (q.town && q.town.city !== undefined) groups.set(q.town.city, [...(groups.get(q.town.city) || []), i]); });
  for (const ids of groups.values()){
    if (!R.buildings) return { why:`the ${R.json.secondary} rule set has no buildings` };
    const x0 = Math.min(...ids.map(i => fx.squares[i].x)), y0 = Math.min(...ids.map(i => fx.squares[i].y)), at = new Map(ids.map(i => [`${fx.squares[i].x - x0},${fx.squares[i].y - y0}`, i])), has = (x, y) => at.has(`${x},${y}`);
    const shut = new Map(ids.map(i => [i, new Set([...edges[i].patch.keys()].flatMap(c => [c, c - N, c + N, ...(c % N ? [c - 1] : []), ...(c % N < N - 1 ? [c + 1] : [])]))])), seed = hash32(fx.seed, ids[0], 0xC17), look = fx.squares[ids[0]].town.look, kit = { ...townKit(R), walk:s => R.states[s].walk, ...(look === 'paved' && R.paved ? pavedKit(R) : R.cityLooks[look] ? { ...lookKit(R, look), ...(look === 'market' ? { beside:(x, y) => fx.squares.some(q => q.x === x + x0 && q.y === y + y0) } : {}) } : {}) };
    const squares = ids.map(i => { const q = fx.squares[i]; return { x:q.x - x0, y:q.y - y0, i, ports:q.ports, quiet:q.quiet, district:q.town.district, built:q.town.built, pond:q.town.pond }; });
    // ground a street or a building may have: dry, off the border trees, and off the region's other squares but for the ways in
    const lane = t => Math.min(N - 2 - fx.pathWidth, Math.max(2, t*fx.cell)), clear = (X, Y) => { const sx = Math.floor(X/N), sy = Math.floor(Y/N), i = at.get(`${sx},${sy}`); if (i === undefined) return false;
      const x = X - sx*N, y = Y - sy*N, w = water[i], q = fx.squares[i]; if (shut.get(i).has(y*N + x) || (w && w.any && w.near(x, y, 1))) return false;
      for (const [s, d, k, ox, oy] of [['N', y, x, 0, -1], ['S', N - 1 - y, x, 0, 1], ['W', x, y, -1, 0], ['E', N - 1 - x, y, 1, 0]]) if (d < CITY_EDGE && !has(sx + ox, sy + oy) && !(q.ports[s] !== undefined && k >= lane(q.ports[s]) - 1 && k <= lane(q.ports[s]) + fx.pathWidth)) return false;
      return true; };
    const plan = CityLay.layCity({ squares, number:fx.squares[ids[0]].town.city, buildings:ids.flatMap(i => fx.squares[i].town.buildings) }, N, fx.cell, kit, clear, seed, used); if (plan.why) return { why:plan.why };
    for (const q of squares){
      const sq = fx.squares[q.i], topo = chisel({ ...sq, path:[], trail:[], crossings:[] }, fx, hash32(fx.seed, q.i, 0x70), water[q.i]), mine = CityLay.cutSquare(plan, q, N, clear, kit.laid, kit, has);
      const shared = Object.keys(sq.ports).filter(s => has(q.x + { E:1, W:-1, N:0, S:0 }[s], q.y + { E:0, W:0, N:-1, S:1 }[s]));
      if (shared.some(s => !mine.openings[s])) return { why:`square (${sq.x}, ${sq.y}): no way on into the rest of its city` };
      Object.assign(topo, { road:mine.road, past:mine.past, buildings:mine.buildings, walls:mine.walls, paint:mine.paint, bridged:mine.stone, open:mine.open, wild:mine.wild, parks:mine.parks, shared, doorless:false }); mine.reserved.forEach((v, c) => { if (v) topo.reserved[c] = v; }); Object.assign(topo.openings, mine.openings);
      out.set(q.i, topo);
    }
  }
  return out;
}
// a square with a landmark: its look finds a place first (landmark.js), then the corridor is cut round it
function landmarkTopo(R, fx, sq, seed, water, edge){
  const N = fx.N, shut = nearScenery(edge.patch, N);
  if (['mountain', 'pit', 'volcano'].includes(sq.landmark.look)) return caveTopo(R, fx, sq, seed, water, shut);
  return lookTopo(R, fx, sq, seed, water, shut, (R.looks || {})[sq.landmark.look]);
}
// a mountain or a pit is drawn for its square: the largest that leaves the route room, a few shapes of each size
function caveTopo(R, fx, sq, seed, water, shut){
  const red = sq.landmark.look === 'volcano', up = red || sq.landmark.look === 'mountain', kit = up ? Mountain : Pit, legal = (d, a, b) => ((R.compat[d][a][b >>> 5] >>> (b & 31)) & 1) === 1, grass = R.states.findIndex(s => s.free && s.id === 1);
  let res = { why:`square (${sq.x}, ${sq.y}): no ${sq.landmark.look} holds together` };
  // a mountain runs off the top of the region where nothing is mapped to its north, and stands whole in its square elsewhere; a volcano always does, its tileset may not reach the square's edge
  const edge = up && !red && sq.ports.N === undefined && !fx.squares.some(q => q.x === sq.x && q.y === sq.y - 1);
  for (const [draw, sizes, salt] of up ? [...(edge ? [['mountain', kit.SIZES, 0x3071]] : []), ['peak', kit.PEAKS, 0x3072]] : [['pit', kit.SIZES, 0x3071]])
    for (const [k, size] of sizes.entries()) for (let n = 0; n < 3; n++){
      const look = kit[draw](red ? R.volcano : R.relief, ...size, hash32(seed, salt, k, n), legal, grass); if (!look) continue; if (red) look.secondary = R.volcano.secondary;
      res = lookTopo(R, fx, sq, seed, water, shut, look); if (!res.why) return res;
    }
  return res;
}
function lookTopo(R, fx, sq, seed, water, shut, look){
  const N = fx.N;
  if (!look) return { why:`square (${sq.x}, ${sq.y}): the ${R.json.secondary} rule set has no landmark look "${sq.landmark.look}"` };
  const clear = (x, y) => x >= 1 && y >= 1 && x < N - 1 && y < N - 1 && !shut(y*N + x) && !(water && water.any && water.near(x, y, 1));
  const foreign = s => R.states[s].id >= 512;
  const at = look.sea ? Landmark.placeAtSea(sq, fx, look, foreign, (x, y) => !!(water && water.any && R.water.ocean) && water.wet(x, y) && water.state(x, y) === R.water.ocean.fill && !water.shut(x, y), seed)
    : Landmark.placeLandmark(sq, fx, look, foreign, clear, (x, y) => !(water && water.any && !water.dry(x, y)), seed);
  if (at.why) return at;
  const topo = chisel({ ...sq, path:at.path, trail:at.trail }, fx, seed, water);
  for (const c of at.body.keys()) if (topo.reserved[c] || topo.road.has(c)) return { why:`square (${sq.x}, ${sq.y}): its route runs into its landmark` };
  if (at.start && !Landmark.approach(at, topo.reserved, N, clear)) return { why:`square (${sq.x}, ${sq.y}): no way to its landmark's door` };
  if (sq.landmark.look === 'mountain' && !look.offTop) topo.peak = { body:[...at.body.keys()], ring:[...at.ring].filter(c => !topo.reserved[c]), door:[at.x + look.door[0], at.y + look.door[1]] };
  for (const c of at.ring) topo.reserved[c] = topo.reserved[c] || 2;
  topo.walls = at.body; topo.hold = at.hold;
  topo.landmark = { look:sq.landmark.look, kind:sq.landmark.kind, x:at.x, y:at.y, w:look.w, h:look.h, ...(look.door ? { door:[at.x + look.door[0], at.y + look.door[1]] } : {}), ...(look.secondary ? { secondary:look.secondary } : {}), ...(look.sea ? { sea:true } : {}), ...(look.up ? { up:[at.x + look.up[0], at.y + look.up[1]], reward:[at.x + look.reward[0], at.y + look.reward[1]] } : {}), ...(look.offTop ? { offTop:true } : {}) };
  return topo;
}
// a square whose way crosses its river on a raised bridge (gorge.js), or null where it keeps the flat one. Changes the region's bridges when it fits
function raisedTopo(R, fx, sq, seed, land, water, edge){
  const N = fx.N, shut = nearScenery(edge.patch, N), clear = (x, y) => x >= Relief.ROOM && y >= Relief.ROOM && x < N - Relief.ROOM && y < N - Relief.ROOM && !shut(y*N + x), near = (x, y) => !shut(y*N + x) && !water.wet(x, y);
  const legal = (d, a, b) => ((R.compat[d][a][b >>> 5] >>> (b & 31)) & 1) === 1;
  const got = Gorge.raise(R, fx, sq, water, clear, legal, R.states.findIndex(s => s.free && s.id === 1), seed, at => {
    const topo = chisel({ ...sq, path:at.path, trail:[], crossings:[] }, fx, seed, water), hold = new Set(), { reserved } = topo;
    for (const c of at.body.keys()) if (reserved[c] || topo.road.has(c)) return null;
    // each side's trail openings and the foot of its stairs, all joined: a trail two tiles wide in from the middle of every opening
    for (const [k, start] of at.starts.entries()){
      const mine = c => k ? c % N > at.east : c % N < at.west, ends = Object.entries(topo.openings).filter(([, cells]) => mine(cells[1])); if (!ends.length) return null;
      const trails = ends.filter(([, cells]) => !cells.some(c => topo.road.has(c))), lay = ([side, cells]) => { const c = cells[1], x = c % N, y = (c/N) | 0, at = side === 'W' ? [0, y] : side === 'E' ? [N - 3, y] : side === 'N' ? [x, 0] : [x, N - 3], [w, h] = side === 'W' || side === 'E' ? [3, 2] : [2, 3];
        const own = []; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) own.push((at[1] + j)*N + at[0] + i); return { own, from:side === 'W' ? [1, y] : side === 'E' ? [N - 3, y] : side === 'N' ? [x, 1] : [x, N - 3] }; };
      if (trails.length === ends.length) for (const c of lay(trails.shift()).own) reserved[c] = 2;
      const way = start => [2, 1].some(wide => Landmark.approach({ start, body:at.body, hold }, reserved, N, near, wide));           // a tile wide where the river leaves no more
      if (!way(start)) return null;
      for (const e of trails){ const { own, from } = lay(e); if (!way(from)) return null; for (const c of own) reserved[c] = reserved[c] || 2; }
    }
    return { topo, at, hold };
  });
  if (!got) return null; const { topo, at, hold } = got;
  for (const c of at.ring) topo.reserved[c] = topo.reserved[c] || 2;
  topo.walls = at.body; topo.hold = hold; topo.hill = at.hill; topo.raised = { ...at.at, secondary:R.raised.secondary };
  const ox = (sq.x - land.x0)*N, oy = (sq.y - land.y0)*N, key = c => `${ox + c % N},${oy + ((c/N) | 0)}`;
  for (let c = 0; c < N*N; c++) land.bridges.delete(key(c)); for (const [c, s] of at.deck) land.bridges.set(key(c), s);
  return topo;
}
// a square with a hill: like a landmark's look, with the trail to its stairs; null where none fits
function hillTopo(R, fx, sq, seed, water, edge){
  const N = fx.N, shut = nearScenery(edge.patch, N), clear = (x, y) => x >= Relief.ROOM && y >= Relief.ROOM && x < N - Relief.ROOM && y < N - Relief.ROOM && !shut(y*N + x) && !(water && water.any && water.near(x, y, 1));
  const at = Relief.placeHill(R.relief, fx, sq, clear, (x, y) => !(water && water.any && !water.dry(x, y)), hash32(seed, 0x4111),
    (d, a, b) => ((R.compat[d][a][b >>> 5] >>> (b & 31)) & 1) === 1, R.states.findIndex(s => s.free && s.id === 1)); if (!at) return null;
  const topo = chisel({ ...sq, path:at.path, trail:at.trail }, fx, seed, water);
  for (const c of at.body.keys()) if (topo.reserved[c] || topo.road.has(c)) return null;
  if (!Landmark.approach(at, topo.reserved, N, (x, y) => !shut(y*N + x) && !(water && water.any && water.near(x, y, 1)))) return null;
  for (const c of at.ring) topo.reserved[c] = topo.reserved[c] || 2;
  topo.walls = at.body; topo.hold = at.hold;
  topo.hill = { x:at.x, y:at.y, w:at.look.w, h:at.look.h, tiers:at.look.tiers, stairs:[at.x + at.look.door[0], at.y + at.look.door[1]], top:[at.x + at.look.top[0], at.y + at.look.top[1]] };
  return topo;
}
// a square with a sheer cliff (sheer.js): its ways go round it, and a trail leads to the foot of its holds
function sheerTopo(R, fx, sq, seed, water, at){
  const N = fx.N, body = new Map([...at.body].map(([c, k]) => [c, R.sheer.tiles[k]])), topo = chisel({ ...sq, path:at.path, trail:at.trail, ...(at.landings ? { landings:at.landings } : {}) }, fx, seed, water);
  for (const c of body.keys()) if (topo.reserved[c] || topo.road.has(c)) return { why:`square (${sq.x}, ${sq.y}): its route runs into its cliff` };
  if (!Landmark.approach({ start:at.start, body, hold:at.hold }, topo.reserved, N, (x, y) => !(water && water.any && water.wet(x, y)))) return { why:`square (${sq.x}, ${sq.y}): no way to the foot of its cliff` };
  for (const c of at.ring) topo.reserved[c] = topo.reserved[c] || 2;
  topo.walls = body; topo.hold = at.hold; topo.sheer = { ...at.about, secondary:R.sheer.secondary };
  return topo;
}
// The Cycling Road's deck over squares joined west to east, or north to south where they say so (deck:'down'), by deck.js: Map square -> topology
function deckTopos(R, fx, log, water, edges, roomy = ROOMY, decks = DECKS, least = fx.bends || 0){
  const out = new Map();
  for (const row of R.deck ? Deck.roadsOf(fx.squares, fx.seams) : []){
    const turned = row.some(i => fx.squares[i].turn), long = fx.squares[row[0]].deck === 'down' || row.length > 2 || row.some(i => !openLand(fx, i)), t = turned ? turnedDeck(R, fx, row, water, edges, log, roomy, decks) : long ? longDeck(R, fx, row, water, edges, log, roomy, decks, least) : pairDeck(R, fx, row, log); if (t.why) return t;
    for (const [i, o] of t) out.set(i, o); }
  return out;
}
// A road that turns from square to square, in legs (deck.js): each is laid as a road of its own that goes on where the one before it left off. Where the
// next has no room from there, the leg before it is laid another way
const AGAIN = 4, LAID = 8;      // ways tried for one leg, and for each leg of the whole road together
function turnedDeck(R, fx, row, water, edges, log, roomy, decks){
  const q = i => fx.squares[i], legs = [[row[0]]]; for (let k = 1; k < row.length; k++){ if (q(row[k]).deck === q(row[k-1]).deck && (q(row[k]).deck === 'down' || q(row[k]).x !== q(row[k-1]).x)) legs[legs.length - 1].push(row[k]); else legs.push([row[k]]); }
  const parts = legs.reduce((n, l, k) => (q(l[0]).deck !== 'down' && (n < 0 || l.length > legs[n].length) ? k : n), -1);      // the road forks once at most, in the longest leg from west to east
  const open = i => openLand(fx, i), swim = row.some(i => q(i).swim), cost = []; let left = LAID*legs.length, why = null, steps = 0, kept = 0, houses = 0;
  const lay = (n, col) => {
    if (n === legs.length){ const lacks = cost.reduce((a, t) => a + t.spare, 0) < 0 && !swim; if (lacks) why = 'the way below stays too short'; return lacks ? null : []; }
    const leg = legs[n].slice().sort((a, b) => q(a).x - q(b).x || q(a).y - q(b).y), down = q(leg[0]).deck === 'down', was = n ? legs[n-1][legs[n-1].length - 1] : -1, next = n < legs.length - 1 ? legs[n+1][0] : -1, side = o => down ? (q(o).y < q(leg[0]).y ? 0 : 1) : q(o).x === q(leg[0]).x ? 0 : 1, from = was < 0 ? -1 : side(was), to = next < 0 ? -1 : side(next);      // the leg's end it is reached by, and the one it is left by: 0 west or north
    const ends = [0, 1].map(e => e !== from && e !== to ? null : { ...(down ? {} : { side:q(leg[e ? leg.length - 1 : 0]).turn }), ...(e === from ? { col } : {}) }), beside = [was, next].filter(i => i >= 0 && open(i));
    for (let k = 0; k < AGAIN && left > 0; k++){ left--;
      const t = longDeck(R, fx, leg, water, edges, [], roomy, decks, 0, { road:row, ends, beside, k, fork:n === parts }); if (t.why){ why = t.why; if (!k) return null; break; }
      cost.push(t); const rest = lay(n + 1, to < 0 ? null : t.cols[to]); if (rest) return [...t.out, ...rest]; cost.pop(); }
    return null;
  };
  const all = lay(0, null); if (!all) return { why:why || 'no place for the Cycling Road round its corners' };
  for (const t of cost){ steps += t.steps; kept += t.kept; houses += t.houses; }
  log.push(`square (${q(row[0]).x}, ${q(row[0]).y}): the Cycling Road over ${row.length} squares and round ${row.filter(i => q(i).turn).length} corners, ${steps + legs.length - 1} steps long, with ${kept} of ${houses} buildings beside it; the way below winds over ${row.filter(open).length} of them`);
  return new Map(all);
}
// no town and no water: there the way below the deck has to wind (owner, 2026-12-29: easier to ride than to walk below)
const openLand = (fx, i) => !fx.squares[i].town && !/1/.test(fx.squares[i].water || '');
// over two squares of open land, which deck.js plans whole: the way below winds
function pairDeck(R, fx, [a, b], log){
  const N = fx.N, out = new Map(), A = fx.squares[a], B = fx.squares[b];
  const rows = t => Array.from({ length:fx.pathWidth + 2 }, (_, k) => t*fx.cell - 1 + k);      // as chisel opens a port
  const at = Deck.place(hash32(fx.seed, a, 0xDEC), { W:rows(A.ports.W), E:rows(B.ports.E), seam:rows(A.ports.E) }); if (!at) return { why:`square (${A.x}, ${A.y}): no place for the Cycling Road` };
  at.squares.forEach((t, i) => { const walls = new Map([...t.walls].map(([c, v]) => [c, R.deck.tiles[v.name]])), reserved = new Uint8Array(N*N), road = new Set(), under = new Set([...t.walls.keys()]);
    for (const side of ['W', 'E']) for (const c of t.openings[side]){ const inward = side === 'W' ? 1 : -1; for (let d = 0; d < 3; d++) reserved[c + inward*d] = 2; }
    // the dirt road runs from the square's outer side and stops in the grass before the ramp
    const out0 = t.openings[i ? 'E' : 'W'].slice(1, -1), foot = t.deck.ramp.foot[0]; for (const c of out0) for (let x = i ? N - 1 : 0; i ? x > foot + 3 : x < foot - 2; x += i ? -1 : 1){ const k = c - c % N + x; if (under.has(k)) break; road.add(k); reserved[k] = 1; }
    out.set(i ? b : a, { reserved, openings:t.openings, road, walls, hold:new Set(), ground:t.ground, laid:true, deck:{ ...t.deck, secondary:R.deck.secondary } }); });
  log.push(`square (${A.x}, ${A.y}): the Cycling Road over the seam to (${B.x}, ${B.y}), ${at.ride} steps long; the way below ${at.walk}`);
  return out;
}
// over any row of squares, some of them towns, some with a river: a shape that keeps off the streets and the water's corners, then each square laid out round it
const SPARE = 14;      // steps a town may lack, for the bends of the deck above it are longer than its street: the open land next to it makes up for them
const CLEAR = 8;      // how far into its square a corner's bend stays from the seam its road comes in by
const STUB = 5;      // how far a side road comes in below the deck
const DECKS = 58, QUICK = 14, ROOMY = 8, QUAY = 6, NEIGHBOUR = 4;                      // shapes tried, and how many of them for one that leaves the towns all their houses; QUICK: tried where only its fit is asked for; rows between the rocks a river ends in and the deck; NEIGHBOUR: rows between the deck and a square above or below it
// The squares of a road laid end to end: its own size, a square's cell c on it, the square a tile lies in, and that tile there
const laidOut = (N, count, down) => ({ wide:down ? N : count*N, tall:down ? count*N : N, cell:(n, c) => down ? n*N*N + c : ((c/N) | 0)*count*N + n*N + c % N, square:(x, y) => ((down ? y : x)/N) | 0, own:(x, y) => down ? [x, y % N] : [x % N, y], on:(n, x, y) => down ? [x, n*N + y] : [n*N + x, y] });
const endOf = (n, count, d) => n === 0 && (count > 1 || d.ramps[0]) ? 0 : n + 1 === count ? 1 : -1;      // a leg of one square has its ramp at either end
// what one square has of the deck itself: its ramp, where it goes over a seam, and its trainer
const deckOf = (R, d, L, n, people, end) => { const spot = p => L.own(...p); return { ...(d.down ? { down:true, seam:[1, 2, 3].map(k => Deck.linkAt(d, n*L.wide + L.wide - 1) + k) } : { seam:Deck.runsAt(d, (n + 1)*L.tall - 1).flatMap(y => [y, y + 1]) }), secondary:R.deck.secondary,
  ...(d.turns && d.turns[end] ? { turn:{ side:d.turns[end].side, seam:[1, 2, 3].map(k => L.own(d.turns[end].col + k, 0)[0]) } } : {}), ...(end < 0 || !d.ramps[end] ? {} : { ramp:{ foot:spot(d.ramps[end].foot), landing:d.ramps[end].landing.map(spot), top:d.ramps[end].top.map(spot) } }), ...Deck.ridersOf(people, n) }; };
// does a square bring a tileset of its own: for its landmark, its city, a bridge or a cliff
const ownTiles = (R, q) => !!((q.landmark && R.looks && (R.looks[q.landmark.look] || {}).secondary) || (q.town && q.town.city !== undefined) || q.raised || q.sheer || (q.crossings && q.crossings.length));
// leg: this is one leg of a road that turns: { road: all its squares, ends: its two ends, null for a ramp or { side, col } (deck.js), beside: the open squares it goes on in, k: which way of several }
function longDeck(R, fx, row, water, edges, log, roomy, decks, least, leg = null){
  // the street of a town with one way in runs on past the ramp of a deck from north to south, for its houses stand behind it
  const past = q => fx.squares[row[0]].deck === 'down' && q.town && !q.junction && ['N', 'S'].includes(Object.keys(q.ports).join('')) ? { ...q, junction:[fx.per >> 1, q.ports.N === undefined ? 2 : fx.per - 2] } : q;
  const N = fx.N, sq = row.map(i => past(fx.squares[i])), name = `square (${sq[0].x}, ${sq[0].y})`, count = row.length, down = sq[0].deck === 'down', L = laidOut(N, count, down), { wide, tall } = L;
  if (sq.some(q => q.landmark || (q.town && q.town.city !== undefined))) return { why:`${name}: the Cycling Road can't cross a landmark or a city yet` };
  const seeds = row.map(i => hash32(fx.seed, i, 0x70)), plain = sq.map((q, n) => chisel(q.town ? { ...q, path:[], trail:[], crossings:[] } : q, fx, seeds[n], water[row[n]])), held = new Uint8Array(wide*tall);
  // streets and roads with a tile of grass round them, the openings, and the border's own trees
  sq.forEach((q, n) => { const main = q.town ? new Set(Town.mainStreet(q, N, fx.cell).flatMap(([x0, y0, x1, y1]) => { const l = []; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) l.push(y*N + x); return l; })) : plain[n].road, patch = edges[row[n]].patch;
    const hold = (c, r) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++){ const x = (down ? 0 : n*N) + c % N + i, y = (down ? n*N : 0) + ((c/N) | 0) + j; if (x >= 0 && y >= 0 && x < wide && y < tall) held[y*wide + x] = 1; } };
    for (const c of main) hold(c, 1); for (const c of Object.values(plain[n].openings).flat()) hold(c, 1); for (const c of patch.keys()) hold(c, 1); });
  const names = R.water ? new Map(Object.entries(R.water.shapes).map(([k, s]) => [s, { fill:'f', w:'w', e:'e', ...(down ? { n:'n' } : {}) }[k] || '?'])) : new Map();
  const lies = (x, y) => { const w = x < 0 || y < 0 || x >= wide || y >= tall ? null : water[row[L.square(x, y)]]; if (!w || !w.any) return null; const [X, Y] = L.own(x, y); return w.wet(X, Y) || w.rock(X, Y) ? w.rock(X, Y) || w.span(X, Y) || w.shut(X, Y) ? '?' : names.get(w.state(X, Y)) || '?' : down && Y && w.wet(X, Y - 1) ? 's' : null; };
  // its tiles keep off the edges other tilesets draw; where the region ends only the trees that close it are left
  const beyond = (dx, dy) => sq.some(q => fx.squares.some(o => !o.look && !(leg ? leg.road : row).includes(fx.squares.indexOf(o)) && (dy ? o.y === q.y + dy && Math.abs(o.x - q.x) < 2 : o.x === q.x + dx && Math.abs(o.y - q.y) < 2))), margin = (dx, dy) => beyond(dx, dy) ? Deck.SEAM : Open.EDGE + 1;
  // a road from west to east that has to bend needs more rows, so there each square is looked at on its own: a neighbour without a tileset of its own is drawn with the deck's, so the deck may come closer to it
  const room = [-1, 1].map(dy => sq.map(q => { const next = fx.squares.filter(o => !o.look && o.y === q.y + dy && Math.abs(o.x - q.x) < 2); return down || !least ? margin(0, dy) : next.some(o => ownTiles(R, o)) ? Deck.SEAM : next.length ? NEIGHBOUR : Open.EDGE + 1; }));
  const top = Math.min(...room[0]), foot = N - 1 - Math.min(...room[1]), quay = row.some(i => water[i].any) ? QUAY : 0;
  let tried = 0, why = 'no shape fits', best = null; const houses = sq.reduce((n, q) => n + (q.town ? q.town.buildings.length : 0), 0), shapes = leg && leg.k ? hash32(fx.seed, row[0], leg.k, 0xDEC) : hash32(fx.seed, row[0], 0xDEC);
  const rims = row.map(i => nearScenery(edges[i].patch, N)), shut = (x, y) => { const [X, Y] = L.own(x, y); return rims[L.square(x, y)](Y*N + X); };      // the border's own trees and what stands next to them
  // stretches of open land: [first, last]; and where the ways come into each square
  const open = row.map(i => openLand(fx, i)), lands = open.flatMap((o, n) => o && !open[n - 1] ? [[n, (open.indexOf(false, n) + 1 || count + 1) - 2]] : []), ports = plain.map(t => Object.fromEntries(Object.entries(t.openings).map(([s, l]) => [s, l.map(c => s === 'W' || s === 'E' ? (c/N) | 0 : c % N)])));
  const view = { count, least, top, foot, quay, lies, shut:(x, y) => held[y*wide + x] === 1 || (least > 0 && (y < room[0][L.square(x, y)] || y > N - 1 - room[1][L.square(x, y)])), known:k => R.deck.tiles[k] !== undefined, ...(down ? { left:margin(-1, 0), right:N - 1 - margin(1, 0), towns:sq.map(q => !!q.town) } : lands.length ? { middle:Deck.MIDDLE } : {}), ...(!down && sq.slice(1, -1).some(q => q.town) ? { past:true } : {}),
    ...(!down && decks > QUICK ? { snake:sq.map((q, n) => open[n]), fork:!leg || leg.fork } : {}), ...(!leg ? {} : down ? { through:leg.ends } : { turns:leg.ends, columns:[[margin(-1, 0) + 2, N - 6], [CLEAR, N - 1 - margin(1, 0)]] }) };
  // shapes that are the same over a square leave it the same town
  const before = new Map(), round = (n, i, at) => { const { d, tiles, people } = at, key = JSON.stringify([n, Deck.ridersOf(people, n), d.ramps[endOf(n, count, d)], d.turns, d.hedges, [...tiles].filter(([q]) => { const a = down ? (q/wide) | 0 : q % wide; return a >= n*N - 1 && a <= n*N + N; }).map(([q, v]) => [q, v.name, v.elev, v.coll])]);
    if (!before.has(key)) before.set(key, roundDeck(R, fx, sq[n], seeds[n], water[i], edges[i], at)); return before.get(key); };
  for (const shape of (down ? Deck.shapesDown : Deck.shapes)(shapes, view)){
    if (tried++ >= (best ? roomy : decks) || (best && !down && (!shape.snaking === !best.d.snaking ? !shape.snaking && shape.bends.length < best.d.bends.length : !shape.snaking))) break;      // bends before houses
    // the towns and rivers first: the open land takes much longer, and is laid only under a shape they have room for
    if (lands.length){ const { d, tiles } = Deck.wooded(shape, []), under = (x, y) => tiles.has(y*wide + x), people = Deck.riders(d, shapes); let bad = null; for (const [n, i] of row.entries()) if (!open[n] && !bad) bad = round(n, i, { d, L, tiles, n, count, under, people }).why; if (bad){ why = bad; continue; } }
    const spare = SPARE*(count - open.filter(Boolean).length)/lands.length, wind = ([a, b], more) => Deck.wind(shape, shapes, a, b, ports, shut, more), wound = []; for (const l of lands){ const w = wind(l, spare); if (!w) break; wound.push(w); }
    // a single square between a town and a river has no room to wind: the longest stretch makes up for it
    const lacks = wound.reduce((n, w) => n + w.short, 0), long = lands.reduce((k, [a, b], n) => (b - a > lands[k][1] - lands[k][0] ? n : k), 0);
    if (lacks && lands.length > 1 && wound.length === lands.length && !wound[long].short){ const w = wind(lands[long], spare + lacks); if (w && !w.short){ wound[long] = w; for (const o of wound) o.short = 0; } }
    // a way that needs Surf is hard enough to come by; any other has to wind
    if (wound.length < lands.length || ((!leg || shape.snaking) && !sq.some(q => q.swim) && wound.some(w => w.short > 0))){ why = 'the way below stays too short'; continue; }
    const { d, tiles } = Deck.wooded(shape, wound), under = (x, y) => tiles.has(y*wide + x), people = Deck.riders(d, shapes), out = new Map(); why = null;
    for (const [n, i] of row.entries()){ const t = open[n] ? overLand(R, fx, sq[n], plain[n], { d, L, tiles, n, count, people, land:wound.find(w => n*N >= w.from && n*N < w.to), joined:[open[n - 1], open[n + 1]], beside:leg && leg.beside.map(b => fx.squares[b]) }) : round(n, i, { d, L, tiles, n, count, under, people }); if (t.why){ why = t.why; break; } out.set(i, t); }
    if (why) continue;
    const kept = [...out.values()].reduce((n, t) => n + (t.buildings ? t.buildings.length : 0), 0); if (!best || kept > best.kept) best = { d, out, kept, spare:wound.reduce((a, w) => a + w.spare, 0) - SPARE*(count - open.filter(Boolean).length) }; if (kept === houses || roomy < 2) break;
  }
  if (best && leg) return { ...best, steps:Deck.rideOf(best.d), houses, cols:[0, 1].map(e => !leg.ends[e] ? null : down ? best.d.links[e ? best.d.links.length - 1 : 0] : best.d.turns[e].col % N) };
  if (best){ log.push(`${name}: the Cycling Road over ${count} squares, ${Deck.rideOf(best.d)} steps long, with ${best.kept} of ${houses} buildings beside it${lands.length ? `; the way below winds over ${open.filter(Boolean).length} of them` : ''}`); return best.out; }
  return { why:`${name}: no place for the Cycling Road (${why})` };
}
// one square of open land under a long deck, whose ground deck.js has planned. A dirt road comes in from a square with roads and stops in the grass
function overLand(R, fx, sq, plain, { d, L, tiles, n, count, people, land:{ ground, hedges, bars = [] }, joined, beside }){
  const N = fx.N, wide = d.wide, walls = new Map(), solid = new Set(), reserved = new Uint8Array(N*N), road = new Set(), stubs = {}, end = endOf(n, count, d), at = c => L.cell(n, c), deck = deckOf(R, d, L, n, people, end), { ramp } = deck, [BACK, ON] = d.down ? 'NS' : 'WE';
  for (const [q, v] of tiles) if (L.square(q % wide, (q/wide) | 0) === n){ const [x, y] = L.own(q % wide, (q/wide) | 0), c = y*N + x; walls.set(c, R.deck.tiles[v.name]); if (v.coll || v.elev === Deck.HIGH || v.elev === 0) solid.add(c); }      // solid: nobody walks there from below
  for (const [side, l] of Object.entries(plain.openings)){ const inward = { W:1, E:-1, N, S:-N }[side], bare = (side === BACK && joined[0]) || (side === ON && joined[1]) || (beside && beside.some(o => o.x === sq.x + { W:-1, E:1, N:0, S:0 }[side] && o.y === sq.y + { W:0, E:0, N:-1, S:1 }[side])), outer = ramp && !d.down && side === 'WE'[end];
    for (const c of l) for (let k = 0; k < Open.EDGE + 1; k++) reserved[c + inward*k] = 2;
    if (!bare) for (let k = 0; outer ? Math.abs(l[0] % N + inward*k - ramp.foot[0] - (end ? 1 : 0)) > 2 : k < STUB; k++){
      const lane = l.map(c => c + inward*k); if (lane.some(q => walls.has(q) || walls.has(q + inward) || ground[at(q)] !== Open.OPEN)) break; for (const q of lane.slice(1, -1)){ road.add(q); reserved[q] = 1; (stubs[side] = stubs[side] || []).push(q); } } }
  return { reserved, openings:plain.openings, road, stubs, walls, hold:new Set(), laid:true, ground:Uint8Array.from({ length:N*N }, (_, c) => solid.has(c) ? Open.CLOSED : ground[at(c)]),
    hedge:new Set(Array.from({ length:N*N }, (_, c) => c).filter(c => ground[at(c)] === Open.CLOSED && hedges.some(h => { const a = d.down ? (at(c)/wide) | 0 : at(c) % wide; return a >= h && a < h + 4; }) || bars.some(b => ((at(c)/wide) | 0) >= b.y && ((at(c)/wide) | 0) < b.y + 4 && ((b.col/N) | 0) === n))), deck };
}
// one square of a long deck: its own streets, houses, paths and shores, with the deck's tiles over them and a way from the ramp to the rest
function roundDeck(R, fx, sq, seed, water, edge, { d, L, tiles, n, count, under, people }){
  const N = fx.N, wide = d.wide, own = new Map(), body = new Set(), near = (x, y) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (x + i >= 0 && x + i < N && y + j >= 0 && y + j < N && under(...L.on(n, x + i, y + j))) return true; return false; };
  const topo = sq.town ? townTopo(R, fx, sq, seed, water, edge, (x, y) => !near(x, y), BESIDE) : chisel(sq, fx, seed, water); if (topo.why) return topo;
  for (const [q, v] of tiles) if (L.square(q % wide, (q/wide) | 0) === n){ const [x, y] = L.own(q % wide, (q/wide) | 0), c = y*N + x; own.set(c, v); if (v.coll || v.elev === Deck.HIGH || v.elev === 0) body.add(c); }
  topo.walls = topo.walls || new Map(); topo.hold = new Set([...(topo.hold || []), ...body]);
  const shut = nearScenery(edge.patch, N), rim = d.down ? 0 : Open.EDGE, clear = (x, y) => x >= rim && x < N - rim && !shut(y*N + x) && !(water.any && water.wet(x, y)), solid = { body:new Set([...topo.walls.keys(), ...body]), hold:new Set() }, deck = deckOf(R, d, L, n, people, endOf(n, count, d)), { ramp } = deck;
  if (ramp && !Landmark.approach({ ...solid, start:ramp.foot }, topo.reserved, N, clear)) return { why:'a ramp nobody gets to' };
  // the ground beneath, and in its shadow, is open, but for the trees that close the edges
  const mine = new Set(); for (const [c, v] of own){ const x = c % N, dry = !(water.any && water.wet(x, (c/N) | 0));
    if (v.name === '28' && (x === 0 || x === N - 1 || (d.down && d.hedges.some(h => { const y = n*N + ((c/N) | 0); return y >= h && y < h + 4; })) || (deck.turn && (deck.turn.side === 'N' ? c < 2*N : c >= (N - 2)*N)))) continue;
    topo.walls.set(c, R.deck.tiles[v.name]); if (!body.has(c) && dry && !topo.reserved[c]) mine.add(c); }
  // and so is the tile south of the deck's own, for a tree there would have its top cut off by it
  for (const [c, v] of own){ const k = c + N, x = k % N, y = (k/N) | 0; if (v.name !== '28' && y < N - Open.EDGE && x >= Open.EDGE && x < N - Open.EDGE && !own.has(k) && !topo.reserved[k] && !topo.walls.has(k) && !shut(k) && !(water.any && water.near(x, y, 1))) mine.add(k); }
  // each part of it that no way comes to gets one; shade that none can come to is left to the trees
  const beside = c => [c % N ? c - 1 : -1, c % N < N - 1 ? c + 1 : -1, c - N, c + N].filter(k => k >= 0 && k < N*N);
  while (mine.size){
    const part = [mine.values().next().value]; mine.delete(part[0]); let joined = false;
    for (const c of part) for (const k of beside(c)){ if (mine.delete(k)) part.push(k); else if (topo.reserved[k] && !body.has(k)) joined = true; }
    if (!joined) joined = part.some(c => Landmark.approach({ ...solid, start:[c % N, (c/N) | 0] }, topo.reserved, N, clear));
    if (joined) for (const c of part) topo.reserved[c] = topo.reserved[c] || 2;
    else if (part.every(c => !own.has(c) || own.get(c).name === '28')) for (const c of part) topo.walls.delete(c);
    else return { why:'ground under the deck that nobody gets to' };
  }
  topo.beneath = new Set([...own.keys()].filter(c => topo.reserved[c] && !body.has(c)));      // clearings grow on from it
  topo.deck = deck;
  return topo;
}
// Rock over the closed ground of the rocky squares, drawn as one field so it runs on over the seams (range.js), before any other tile is chosen
function layRange(R, fx, topo, edges, water, avoid = []){
  const N = fx.N, xs = fx.squares.map(q => q.x), ys = fx.squares.map(q => q.y), x0 = Math.min(...xs), y0 = Math.min(...ys), W = (Math.max(...xs) - x0 + 1)*N, H = (Math.max(...ys) - y0 + 1)*N;
  const legal = (d, a, b) => ((R.compat[d][a][b >>> 5] >>> (b & 31)) & 1) === 1, K = Range.kit(R.relief, legal, R.states.findIndex(s => s.free && s.id === 1));
  const rocky = fx.squares.map((q, i) => i).filter(i => fx.squares[i].rocky && (topo[i].ground || fx.squares[i].look)), at = new Map(rocky.map(i => [`${fx.squares[i].x},${fx.squares[i].y}`, i])), all = new Map(fx.squares.map((q, i) => [`${q.x},${q.y}`, i]));
  const has = (q, dx, dy) => fx.squares.some(o => (!o.look || o.rocky) && o.x === q.x + dx && o.y === q.y + dy), alone = new Set();       // alone: a mountain that found no way into the range
  for (;;){
    const ground = new Uint8Array(W*H), bare = new Uint8Array(W*H), doors = [], owner = new Map();
    for (const [i, q] of fx.squares.entries()){ if (q.look) continue;      // every square, for rock may end right above one that isn't rocky
      const t = topo[i];
      const open = new Set(Object.values(t.openings).flat());
      for (let c = 0; c < N*N; c++){ const x = c % N, y = (c/N) | 0, k = (q.y - y0)*N*W + (y - 1)*W + (q.x - x0)*N + x; if (k >= 0 && (x === 0 || y === 0 || x === N - 1 || y === N - 1) && !open.has(c) && !t.reserved[c]) bare[k] = 1; }      // edges stay shut
    }
    // past the region's edge, as far as PAST tiles from a rocky square: nobody walks there, so a mountain is cut off by the screen, not by the map
    const lie = fx.squares.filter(q => q.rocky && !q.look);
    for (const i of rocky) if (fx.squares[i].look){ const q = fx.squares[i];
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!(water[i].any && water[i].near(x, y, 2)) && Range.noise(fx.seed, q.x*N + x + 4096, q.y*N + y + 4096, 9) < GAPS && lie.some(o => { const X = (q.x - o.x)*N + x, Y = (q.y - o.y)*N + y; return Math.max(-X, X - N + 1) <= PAST && Math.max(-Y, Y - N + 1) <= PAST; })) ground[((q.y - y0)*N + y)*W + (q.x - x0)*N + x] = 1; }
    for (const i of rocky){ if (fx.squares[i].look) continue;
      const q = fx.squares[i], t = topo[i], near = nearScenery(edges[i].patch, N), peak = !alone.has(i) && t.peak, body = new Set(peak ? peak.body : []), walls = t.walls || new Map();
      const by = (x, y, r, on) => { for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (x + a >= 0 && y + b >= 0 && x + a < N && y + b < N && on((y + b)*N + x + a)) return true; return false; };
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++){ const c = y*N + x;
        if (t.ground[c] === Open.OPEN || t.ground[c] === Open.APART || t.reserved[c] || near(c) || edges[i].patch.has(c)) continue;
        if ((x < RIM && !has(q, -1, 0)) || (y < RIM && !has(q, 0, -1)) || (x >= N - RIM && !has(q, 1, 0)) || (y >= N - RIM && !has(q, 0, 1))) continue;       // the border's trees
        if ((water[i].any && water[i].near(x, y, 2)) || by(x, y, 1, k => (walls.has(k) && !body.has(k)) || (t.hold && t.hold.has(k))) || by(x, y, 2, k => t.road.has(k))) continue;
        ground[(q.y - y0)*N*W + y*W + (q.x - x0)*N + x] = 1; }
      if (peak){ const d = [(q.x - x0)*N + peak.door[0], (q.y - y0)*N + peak.door[1]]; doors.push(d); owner.set(d, i); }
    }
    for (const [x, y] of avoid) for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++){ const X = x + a - x0*N, Y = y + b - y0*N; if (X >= 0 && Y >= 0 && X < W && Y < H) ground[Y*W + X] = 0; }
    const { faces, lost } = Range.range(K, W, H, ground, doors, bare, hash32(fx.seed, 0x4A6E));
    if (lost.length){ for (const d of lost) alone.add(owner.get(d)); continue; }
    for (const i of rocky) if (topo[i].peak && !alone.has(i)) for (const c of topo[i].peak.body) topo[i].walls.delete(c);
    let over = 0; const full = new Set(), split = c => { const X = c % W, Y = (c/W) | 0; return [at.get(`${((X/N) | 0) + x0},${((Y/N) | 0) + y0}`), (Y % N)*N + X % N]; };
    for (const [c, f] of faces){ const [i, k] = split(c); (topo[i].walls = topo[i].walls || new Map()).set(k, f.state); full.add(i);
      for (const [dx, dy] of DIRS){ const X = c % W + dx, Y = ((c/W) | 0) + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const [j, m] = split(Y*W + X); if (j === undefined) continue;
        if (faces.has(Y*W + X)){ if (j > i) over++; } else if (topo[j].ground && topo[j].ground[m] === Open.CLOSED) topo[j].ground[m] = Open.APART; } }       // beside the rock a tree or grass, whichever fits
    // round the rock: scenery that isn't the border's own trees, and where a tile that fits nothing is the range's doing
    for (const c of faces.keys()) for (let b = -Beyond.NEAR; b <= Beyond.NEAR; b++) for (let a = -Beyond.NEAR; a <= Beyond.NEAR; a++){ const X = c % W + a, Y = ((c/W) | 0) + b; if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
      const j = all.get(`${((X/N) | 0) + x0},${((Y/N) | 0) + y0}`); if (j !== undefined) (topo[j].byRock = topo[j].byRock || new Set()).add((Y % N)*N + X % N); }
    return `range: ${faces.size} tiles of rock in ${full.size} of ${rocky.length} rocky squares, ${over} of them on over a seam${alone.size ? `; ${alone.size} mountains stand alone` : ''}`;
  }
}
// the scenery's trees need a tile above for their crown and one below for their trunk
function nearScenery(patch, N){
  return c => [0, -N, N, -1, 1].some(d => patch.has(c + d));
}
// seam contract: both sides open on the same rows (E) or columns (S)
function seamContracts(fx, topo){
  const N = fx.N;
  for (const sm of fx.seams){
    const [sa, sb, key] = sm.side === 'E' ? ['E', 'W', c => (c/N) | 0] : ['S', 'N', c => c % N];
    const a = (topo[sm.a].openings[sa] || []).map(key).join(), b = (topo[sm.b].openings[sb] || []).map(key).join();
    if (a !== b) return `seam openings disagree: square ${sm.a} ${sm.side === 'E' ? 'rows' : 'columns'} ${a}, square ${sm.b} ${b}`;
  }
  return null;
}

// The whole region; when the ladder runs out, the corridors, open ground, hills and ledges are all drawn anew from another seed,
// REDRAWS times. A plan that can't be built at all is refused at once.
// Flowers side by side, as in Emerald's towns; the rules are read off its routes, which have them one by one. Only regions with a city use it
function withBeds(R){
  const f = R.states.findIndex(s => s.free && s.id === CityLay.FLOWER), compat = R.compat.map(d => d.slice()); if (f < 0) return R;
  for (const d of compat){ d[f] = d[f].slice(); d[f][f >>> 5] |= 1 << (f & 31); }
  return { ...R, compat };
}
function solveRegion(R, fx, opts = {}){
  if (fx.squares.some(q => q.town && q.town.city !== undefined)) R = withBeds(R);
  let res = null, log = [];
  for (let k = 0; k <= (opts.ladder ? 0 : REDRAWS); k++){
    res = solveOnce(R, k ? { ...fx, seed:hash32(fx.seed, 0xD4A, k) } : fx, opts);
    if (k) log.push(`the region is drawn anew (${k})`); log = log.concat(res.log);
    if (res.ok || !res.spent) break;
  }
  return { ...res, log };
}
function solveOnce(R, fx, opts){
  const nW = R.words, log = [];
  // sheer cliffs first: they stand in the water, and the ways go round them
  const sheer = new Map(); fx.squares.forEach((sq, i) => { if (!sq.sheer || !R.sheer) return; const at = Sheer.place(fx, sq, hash32(fx.seed, i, 0x5E3)); if (at) sheer.set(i, at);
    log.push(`square (${sq.x}, ${sq.y}): ${at ? `a sheer cliff ${at.look.w} wide and ${at.look.h} deep` : 'no room for a sheer cliff'}`); });
  const land = Water.layWater(R, fx, new Map([...sheer].map(([i, at]) => [i, at.body])));
  if (land.why) return { ok:false, log, reject:land.why };
  const water = fx.squares.map(sq => Water.squareWater(land, fx, sq, R));
  const rivers = Beyond.openRivers(fx, water), cannot = Beyond.refuse(fx, rivers);
  if (cannot) return { ok:false, log, reject:cannot };
  const edges = fx.squares.map((sq, i) => ({ ...scenery(R, fx, i, rivers), loose:looseRing(fx, i, water) })), topo = [], hills = new Map();
  if (fx.relief && !R.relief) return { ok:false, log, reject:`the ${R.json.secondary} rule set has no relief` };
  if (opts.deckOnly){ const decks = deckTopos(R, fx, log, water, edges, 1, opts.deckOnly === 'all' ? DECKS : QUICK, opts.bends); return decks.why ? { ok:false, log, reject:decks.why } : { ok:true, log, decks }; }      // does the Cycling Road fit? (cyclingPlan.js)
  const raised = new Map(); fx.squares.forEach((sq, i) => { if (!sq.raised || !R.raised || !fx.relief) return; const t = raisedTopo(R, fx, sq, hash32(fx.seed, i, 0x4B1D), land, water[i], edges[i]); if (t) raised.set(i, t);
    log.push(`square (${sq.x}, ${sq.y}): ${t ? 'its bridge runs from hill to hill' : 'no room for hills on both banks, so its bridge stays flat'}`); });
  if (fx.relief){                                           // the highest ground first, until enough squares have one
    const turn = Relief.order(fx, 0x4E1).filter(i => !fx.squares[i].deck), want = Math.max(1, Math.round(Relief.HILLS*turn.length)), full = [];
    // some run on over an edge first
    const legal = (d, a, b) => ((R.compat[d][a][b >>> 5] >>> (b & 31)) & 1) === 1, plainSquare = new Map();
    const crossed = Relief.crossHills(R.relief, fx, Math.round(Relief.CROSS*want), i => { const q = fx.squares[i]; if (raised.has(i) || q.flat || q.town || q.look || q.sea || q.swim || q.landmark || !q.mass) return null;
      if (!plainSquare.has(i)) plainSquare.set(i, chisel(q, fx, hash32(fx.seed, i, 0x70), water[i])); return plainSquare.get(i); },
      i => { const shut = nearScenery(edges[i].patch, fx.N); return (x, y) => !shut(y*fx.N + x) && !(water[i] && water[i].any && water[i].near(x, y, 1)); }, legal, R.states.findIndex(s => s.free && s.id === 1));
    for (const [i, t] of crossed) hills.set(i, t);
    for (const i of turn) if (hills.size < want && !hills.has(i) && !raised.has(i) && !fx.squares[i].flat && !fx.squares[i].landmark){ const t = hillTopo(R, fx, fx.squares[i], hash32(fx.seed, i, 0x70), water[i], edges[i]); if (t) hills.set(i, t); else full.push(i); }
    log.push(`relief: ${hills.size} hills of ${want} wanted, ${crossed.size/2} of them over an edge${full.length ? `; no room in ${full.map(i => `(${fx.squares[i].x}, ${fx.squares[i].y})`).join(' ')}` : ''}`);
  }
  const decks = deckTopos(R, fx, log, water, edges); if (decks.why) return { ok:false, log, reject:decks.why };
  const cities = cityTopos(R, fx, water, edges); if (cities.why) return { ok:false, log, reject:cities.why };
  for (const [i, sq] of fx.squares.entries()){
    const seed = hash32(fx.seed, i, 0x70), t = decks.has(i) ? decks.get(i) : cities.has(i) ? cities.get(i) : sq.town ? townTopo(R, fx, sq, seed, water[i], edges[i]) : sq.landmark ? landmarkTopo(R, fx, sq, seed, water[i], edges[i]) : sheer.has(i) ? sheerTopo(R, fx, sq, seed, water[i], sheer.get(i)) : hills.get(i) || raised.get(i) || chisel(sq, fx, seed, water[i]);
    if (t.why) return { ok:false, log, reject:t.why };
    if (t.doorless) log.push(`square (${sq.x}, ${sq.y}): no place in town for the second door of the dungeon at (${sq.landmark.exitOf}), which keeps one`);
    topo.push(t);
  }
  const disagree = seamContracts(fx, topo);
  if (!disagree) agreeRoads(fx, topo);
  if (disagree) return { ok:false, log, reject:disagree };
  const blocksToSolve = seamBlocks(fx);
  const shutIn = i => { const near = nearScenery(edges[i].patch, fx.N), { walls, hold, beneath } = topo[i]; return c => near(c) || !!(water[i].any && water[i].rock(c % fx.N, (c/fx.N) | 0)) || !!(walls && walls.has(c) && !(beneath && beneath.has(c))) || !!(hold && hold.has(c)); };
  // in rocky squares a cave's mountain gives up the grass round it, to grow into the range
  fx.squares.forEach((sq, i) => { if (!sq.rocky) delete topo[i].peak; else if (topo[i].peak) for (const c of topo[i].peak.ring) topo[i].reserved[c] = 0; });
  // squares that carry the plan's masses have their open ground planned; the O6 and X4 grass fixtures don't
  fx.squares.forEach((sq, i) => { if (!sq.mass || sq.look) return; edges[i].off = offLimits(fx, i, topo[i], edges[i], water[i]);
    if (!topo[i].laid) topo[i].ground = Open.openGround(sq, fx, topo[i], shutIn(i), water[i], hash32(fx.seed, i, 0x09E2), edges[i].off);
    if (topo[i].beside && topo[i].ground) for (const [c, shut] of topo[i].beside) topo[i].ground[c] = shut ? Open.CLOSED : Open.APART; });
  // Where rock leaves a spot no tile fits, it is drawn again and keeps off that spot, REDRAWN times
  const plain = topo.map(t => ({ ...t, ground:t.ground && t.ground.slice(), walls:t.walls && new Map(t.walls) })), avoid = [];
  for (let k = 0; ; k++){
    if (k) plain.forEach((t, i) => { topo[i] = { ...t, ground:t.ground && t.ground.slice(), walls:t.walls && new Map(t.walls) }; });
    const lines = [];
    if (fx.squares.some(q => q.rocky)) lines.push(layRange(R, fx, topo, edges, water, avoid));
    if (fx.relief){
      const turn = Relief.order(fx, 0x1ED), want = Math.round(Relief.LEDGES*turn.length); let n = 0;
      for (const i of turn){ if (n >= want) break; const all = Relief.placeLedges(fx, topo[i], hash32(fx.seed, i, 0x1ED6), water[i]); if (!all.length) continue;
        n++; topo[i].ledges = all; topo[i].walls = new Map([...(topo[i].walls || []), ...all.flatMap(l => Relief.ledgeCells(R.relief, l, fx.N))]); }
    }
    let { text, stuck } = topo.some(t => t.ground) ? loosen(R, fx, topo, edges, water, blocksToSolve) : { stuck:[] }, set = 0; if (text) lines.push(text);
    for (let n = 0, more; n < SHORES && !stuck.length && (more = shoreRocks(R, fx, land, topo, edges, water)); n++){ set += more; ({ text, stuck } = loosen(R, fx, topo, edges, water, blocksToSolve)); lines.push(text); }
    if (set) lines.push(`shores: ${set} boulders where the player gets to shut water`);
    const bad = stuck.filter(([i, c]) => topo[i].byRock && topo[i].byRock.has(c));
    if (!bad.length || k === REDRAWN){ log.push(...lines); if (k) log.push(`range: drawn again ${k} times, off ${avoid.length} spots`); break; }
    for (const [i, c] of bad) avoid.push([fx.squares[i].x*fx.N + c % fx.N, fx.squares[i].y*fx.N + ((c/fx.N) | 0)]);
  }
  // tall grass in a city is planted, in a pattern no other square near it has (cityParks.js)
  const beds = CityLay.PATTERNS.slice((hash32(fx.seed, 0xBED) + 3*((fx.squares.find(q => q.town && q.town.city !== undefined) || { town:{ city:0 } }).town.city)) % CityLay.PATTERNS.length).concat(CityLay.PATTERNS); beds.length = CityLay.PATTERNS.length;
  fx.squares.forEach((q, i) => { const t = topo[i]; if (!t.wild || !t.ground) return; const shut = new Set(Object.values(t.openings).flat());
    const lawn = c => t.ground[c] === Open.OPEN && !t.walls.has(c) && !t.paint.has(c) && !t.road.has(c) && !edges[i].patch.has(c), free = c => t.wild[c] && lawn(c) && !t.reserved[c] && !shut.has(c);
    // of the half used longest ago, the one that covers most of this square
    const best = beds.slice(0, beds.length/2).map((p, k) => { const b = CityLay.plantBlocks(fx.N, p, c => free(c) && [-1, 0, 1].every(j => [-1, 0, 1].every(k => lawn(c + j*fx.N + k)))); return { b, k, n:b.reduce((a, v) => a + v, 0) }; }).reduce((a, o) => o.n > a.n ? o : a);
    t.beds = best.b; if (best.n) beds.push(...beds.splice(best.k, 1));
    for (const [c, s] of t.walls) if (R.states[s].id === CityLay.TALL) t.beds[c] = 1; });
  // Retry only what failed: every square stands on its own rung of the ladder, every seam block and scenery strip has its own
  // sub-seed. A failure moves up the squares it touches; everything else comes out as before (and out of the cache).
  const ladder = opts.ladder || LADDER, rung = fx.squares.map(() => 0), shake = blocksToSolve.map(() => 0), seedOf = k => hash32(fx.seed, (ladder[k] || { seed:k }).seed, 0x5EED);
  const touching = blocksToSolve.map(B => { const t = new Set(); for (let y = 0; y < B.H; y += fx.N/2) for (let x = 0; x < B.W; x++) t.add(B.at(x, y)[0]); for (let x = 0; x < B.W; x += fx.N/2) for (let y = 0; y < B.H; y++) t.add(B.at(x, y)[0]); return t; });
  const cache = new Map(), cached = (key, dom, bias, prio, W, H, seed) => {
    const mark = `${key}:${seed}:${digest(dom)}:${digest(new Uint32Array(bias.buffer, bias.byteOffset, bias.length))}`;
    if (!cache.has(mark)) cache.set(mark, solveGrid(R, W, H, dom, bias, seed, MAX_BACKTRACKS, false, prio));
    return cache.get(mark);
  };
  let lastWhy = '';
  // a seam block that conflicts before any choice is made clashes with the seams already locked across it: those get new
  // sub-seeds, and the closed tiles there more room, CLASHES times before the square itself moves up
  const clashes = new Map();
  const clashed = (bi, i, c, why) => {
    const n = (clashes.get(bi) || 0) + 1; if (n > CLASHES || !/^initial/.test(why)) return false;
    clashes.set(bi, n); setFree(topo[i].ground, fx.N, c, 2 + n); touching.forEach((t, b) => { if (b < bi && t.has(i)) shake[b]++; });
    log.push(`${ladder[rung[i]].name}: ${blocksToSolve[bi].name}: ${why}; the seams across it are solved again`); return true;
  };
  // the squares a few tiles from a conflict on a seam: a stamp over the edge can be what clashes
  const nearby = (B, at) => { const t = new Set(); for (const y of [-4, 0, 4]) for (const x of [-4, 0, 4]){ const X = at % B.W + x, Y = ((at/B.W) | 0) + y; if (X >= 0 && Y >= 0 && X < B.W && Y < B.H) t.add(B.at(X, Y)[0]); } return t; };
  const failed = (name, why, i, blocks, also = []) => {
    lastWhy = `${name}: ${why}`; log.push(`${ladder[rung[i]].name}: ${lastWhy}`);
    for (const j of new Set([i, ...also])) if (j === i || rung[j] < ladder.length - 1) rung[j]++;
    for (const b of blocks) shake[b]++;
  };
  // a square's domains are worked out again only when its rung or its open ground changed
  const known = new Map(), domainsOf = (sq, i, seed) => {
    const mark = `${rung[i]}:${topo[i].ground ? digest(topo[i].ground) : ''}`; let k = known.get(i);
    if (!k || k.mark !== mark) known.set(i, k = { mark, d:squareDomains(R, fx, sq, topo[i], ladder[rung[i]], hash32(seed, i), edges[i], water[i]) });
    return { ...k.d, dom:k.d.dom.slice() };                 // the seams lock tiles in it
  };
  while (rung.every(k => k < ladder.length)){
    const top = Math.max(...rung), seeds = rung.map(seedOf), dd = fx.squares.map((sq, i) => domainsOf(sq, i, seeds[i]));
    const beyond = rivers.map((r, k) => Beyond.strip(R, fx, r, dd[r.square], water[r.square], borderStates(R, fx.border), solveGrid, hash32(seeds[r.square], 0xBE1, k)));
    const stuck = beyond.findIndex(b => b.why); if (stuck >= 0){ failed('scenery', beyond[stuck].why, rivers[stuck].square, []); continue; }
    for (const b of beyond) for (const [c, s] of b.locks){ const d = dd[b.square].dom; d.fill(0, c*nW, c*nW + nW); d[c*nW + (s >>> 5)] = 1 << (s & 31); }
    const done = [];
    let stop = false;
    for (let bi = 0; bi < blocksToSolve.length && !stop; bi++){
      const B = blocksToSolve[bi], { dom, bias, prio } = blockFrom(dd, nW, B.W, B.H, B.at), seed = seedOf(shake[bi]);
      // the pair's single seam keeps its O6 seed so the O6 fixture's maps don't change
      const res = cached(`b${bi}`, dom, bias, prio, B.W, B.H, blocksToSolve.length === 1 ? hash32(seed, 0xB10C) : hash32(seed, 0xB10C, bi));
      if (!res.ok){ const [i, c] = B.at((res.at || 0) % B.W, ((res.at || 0)/B.W) | 0);
        if (clashed(bi, i, c, res.why)){ stop = true; break; }
        setFree(topo[i].ground, fx.N, c, 2);
        failed(B.name, res.why, i, [bi], nearby(B, res.at || 0)); stop = true; break; }
      lockBlock(dd, nW, B, res.cells);
      done.push(`${B.name} solved (${res.backtracks} backtracks)`);
    }
    if (stop) continue;
    // every square is tried, so one round finds all that fail
    const out = [];
    for (let i = 0; i < fx.squares.length; i++){
      const res = cached(`s${i}`, dd[i].dom, dd[i].bias, dd[i].prio, fx.N, fx.N, hash32(seeds[i], i, 0x50));
      if (!res.ok){ setFree(topo[i].ground, fx.N, res.at, 2);      // the next rung may go either way there
        failed(`square ${i}`, res.why, i, touching.flatMap((t, b) => t.has(i) ? [b] : [])); stop = true; continue; }
      done.push(`square ${i} solved (${res.backtracks} backtracks, stamps ${dd[i].placed.map(p => p.id).join(' ') || 'none'})`);
      out.push({ cells:res.cells, placed:dd[i].placed, backtracks:res.backtracks });
    }
    if (stop) continue;
    for (const d of done) log.push(`${ladder[top].name}: ${d}`);
    return { ok:true, step:ladder[top].name, log, scenery:beyond, squares:out.map((o, i) => ({ ...o, openings:topo[i].openings, reserved:topo[i].reserved, shut:shutWater(water[i], fx.N), ...(topo[i].buildings ? { buildings:topo[i].buildings } : {}), ...(topo[i].parks ? { parks:topo[i].parks } : {}), ...(topo[i].landmark ? { landmark:topo[i].landmark } : {}), ...(topo[i].hill ? { hill:topo[i].hill } : {}), ...(topo[i].raised ? { raised:topo[i].raised } : {}), ...(topo[i].sheer ? { sheer:topo[i].sheer } : {}), ...(topo[i].deck ? { deck:topo[i].deck } : {}), ...(topo[i].over ? { over:topo[i].over } : {}), ...(topo[i].ledges ? { ledges:topo[i].ledges } : {}) })) };
  }
  return { ok:false, spent:true, log, reject:`every rung of the retry ladder failed; last: ${lastWhy}` };
}
// the square's water tiles nobody may enter (water.js rocks)
function shutWater(water, N){ const out = []; if (water.any) for (let c = 0; c < N*N; c++) if (water.shut(c % N, (c/N) | 0)) out.push(c); return out; }
function digest(a){ let h = 0x811c9dc5, g = 0x9E3779B9; for (let i = 0; i < a.length; i++){ h = Math.imul(h ^ a[i], 0x01000193); g = Math.imul(g ^ (a[i] + i), 0x5bd1e995); g ^= g >>> 15; } return `${h >>> 0}.${g >>> 0}`; }
const solvePair = solveRegion;          // O6 name: one square and its neighbour is the smallest region

function blocks(R, cells){ return Array.from(cells, s => { const st = R.states[s]; return st.id | (st.coll << 10) | (st.elev << 12); }); }

const api = { loadRules, chisel, squareDomains, solveGrid, solvePair, solveRegion, seamBlocks, agreeRoads, scenery, townKit, blocks, LADDER, SEAM_DEPTH, DIRS, hash32 };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldSolver = api;
})(typeof self !== 'undefined' ? self : this);
