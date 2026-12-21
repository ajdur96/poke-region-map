// O6 solver: one square and a neighbour, built to PL-07 and overworld-architecture layer 4.
//
// Order, per square (overworld-architecture › The five layers, layer 4; PL-07):
//   1. Topology first. The route plan's path and trail sketch (legacy planRoutes, coarse 4×4-tile cells) becomes
//      chiseled walkable corridors: an anchor per coarse cell, a seeded least-cost walk between neighbouring anchors,
//      a brush of the plan's path or trail width. Ports open the border exactly where the plan put them.
//      The road piece: straight dirt rectangles along the path (Emerald's dirt path has no inner-corner tile, so every
//      patch is a rectangle), one grass tile between runs at bends, running off the map at ports so it crosses seams.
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
//   5. Retry ladder (overworld-architecture › Failure and retry): new sub-seeds, drop stamps, drop template bias,
//      plain interior (grass, trees, path), then reject with the rules that conflicted. Nothing is ever repaired.
//
// Output cells are state indices; blocks() packs them the way map.bin stores them (metatile | collision << 10 |
// elevation << 12). The gates (gates.js) check the result against the O4 KB, independently of this file.
(function (root){
'use strict';

const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];         // east, south, west, north
const SIDE_DIR = { E:0, S:1, W:2, N:3 };
const SEAM_DEPTH = 6;
const FLAT_ONLY_EXCLUDED = ['cliff corner', 'stairs', 'ledge end'];   // relief pieces: O8a terraces place them
const MAX_BACKTRACKS = 4000;
const TEMPLATE_STRIDE = 5, TEMPLATE_VOTE = 1.8;
const MICRO_FLOOR = 0.05;                      // weight of a legal 2×2 window the grassland routes never show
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
    clsOf:json.states.map(s => s.cls),
    micro:new Map((json.micro || []).map(([a, b, c, d, n]) => [((a*nS + b)*nS + c)*nS + d, n])),
  };
  return R;
}

// ---------- bitset helpers ----------
const popcount = v => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0x0F0F0F0F)*0x01010101) >>> 24; };
function forEachBit(b, fn){ for (let w = 0; w < b.length; w++){ let v = b[w]; while (v){ const t = v & -v; fn((w << 5) + 31 - Math.clz32(t)); v ^= t; } } }

// ---------- topology ----------
// Chiseled corridors along the plan's sketch. Returns { reserved:Uint8Array (1 path, 2 trail), openings:{side:[cells]} }.
function chisel(sq, fx, seed){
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
  const allowed = (x, y) => x >= 0 && y >= 0 && x < N && y < N && (inner(x, y) || openAt.has(y*N + x));
  const brush = (x, y, w, v) => { for (let dy = 0; dy < w; dy++) for (let dx = 0; dx < w; dx++){ const X = x + dx, Y = y + dy;
    if (allowed(X, Y)) reserved[Y*N + X] = Math.min(reserved[Y*N + X] || 9, v); } };
  const pathSet = new Set(sq.path), trailSet = new Set(sq.trail);
  const anchor = new Map();
  const anchorOf = (c, w) => {
    if (anchor.has(c)) return anchor.get(c);
    const cx = c % per, cy = (c/per) | 0, side = portOf.get(c), slack = C - w;
    let a;
    if (side && pathSet.has(c)) a = [cx*C, cy*C];             // a port's road reaches the edge through portRun()
    else if (side === 'E') a = [N - w, cy*C];
    else if (side === 'W') a = [0, cy*C];
    else if (side === 'S') a = [cx*C, N - w];
    else if (side === 'N') a = [cx*C, 0];
    else if (pathSet.has(c)) a = [cx*C, cy*C];                  // the road runs straight, on the ports' lattice
    else a = [Math.min(N - 1 - w, Math.max(1, cx*C + Math.floor(r()*(slack + 1)))), Math.min(N - 1 - w, Math.max(1, cy*C + Math.floor(r()*(slack + 1))))];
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
    walk(a, b, w, v, [x0, y0, x1, y1]);
  };
  const all = [...sq.path, ...sq.trail];
  for (const c of all){
    const cx = c % per, cy = (c/per) | 0;
    for (const [dx, dy] of [[1, 0], [0, 1]]){ const o = (cy + dy)*per + cx + dx; if (cx + dx >= per || cy + dy >= per) continue;
      if (pathSet.has(c) && pathSet.has(o)) link(c, o, fx.pathWidth, 1);
      else if ((trailSet.has(c) || trailSet.has(o)) && (pathSet.has(o) || trailSet.has(o)) && (pathSet.has(c) || trailSet.has(c))) link(c, o, fx.trailWidth, 2);
    }
  }
  for (const c of all) brush(...anchorOf(c, pathSet.has(c) ? fx.pathWidth : fx.trailWidth), pathSet.has(c) ? fx.pathWidth : fx.trailWidth, pathSet.has(c) ? 1 : 2);
  // from each port's anchor straight out to its edge
  for (const [c, side] of portOf){
    if (!pathSet.has(c)) continue;
    const w = fx.pathWidth, a = anchorOf(c, w), b = side === 'E' ? [N - w, a[1]] : side === 'W' ? [0, a[1]] : side === 'S' ? [a[0], N - w] : [a[0], 0];
    for (let y = Math.min(a[1], b[1]); y <= Math.max(a[1], b[1]); y++) for (let x = Math.min(a[0], b[0]); x <= Math.max(a[0], b[0]); x++) brush(x, y, w, 1);
    // the road's stub at the port: w + 1 long so it reads as a run, open on the edge side
    const st = side === 'E' ? [[N - w - 1, a[1]], [N - w, a[1]]] : side === 'W' ? [[0, a[1]], [1, a[1]]]
             : side === 'S' ? [[a[0], N - w - 1], [a[0], N - w]] : [[a[0], 0], [a[0], 1]];
    segs.push({ a:st[0], b:st[1], w });
  }
  return { reserved, openings, road:roadPiece(segs, N, openAt) };
}

// ---------- the road piece ----------
// Emerald's dirt path is corner-based with straight edges and outer corners only (no inner corner tile exists), so
// every dirt patch is a rectangle. The road is drawn as straight rectangles along the plan's path: colinear links
// merge, a vertical run stops one tile short of a horizontal one (grass between them at bends and junctions), and a
// run that reaches a port runs on past the map edge so the road continues across the seam. Returns rectangles
// { x0, y0, x1, y1, open:{ E, W, N, S } } in cells; corners() turns them into per-cell corner keys.
function roadPiece(segs, N, openAt){
  const rects = segs.map(({ a, b, w }) => ({ x0:Math.min(a[0], b[0]), y0:Math.min(a[1], b[1]), x1:Math.max(a[0], b[0]) + w - 1, y1:Math.max(a[1], b[1]) + w - 1 }))
    .filter(q => q.x1 - q.x0 !== q.y1 - q.y0 || q.x1 === q.x0);          // straight links only
  const horiz = q => q.x1 - q.x0 > q.y1 - q.y0;
  const merge = list => { let done = false;
    while (!done){ done = true;
      for (let i = 0; i < list.length && done; i++) for (let j = i + 1; j < list.length && done; j++){
        const p = list[i], q = list[j]; if (horiz(p) !== horiz(q)) continue;
        const same = horiz(p) ? p.y0 === q.y0 && p.y1 === q.y1 && p.x0 <= q.x1 + 1 && q.x0 <= p.x1 + 1
                              : p.x0 === q.x0 && p.x1 === q.x1 && p.y0 <= q.y1 + 1 && q.y0 <= p.y1 + 1;
        if (same){ list[i] = { x0:Math.min(p.x0, q.x0), y0:Math.min(p.y0, q.y0), x1:Math.max(p.x1, q.x1), y1:Math.max(p.y1, q.y1) }; list.splice(j, 1); done = false; }
      } }
    return list; };
  const H = merge(rects.filter(horiz)), V0 = merge(rects.filter(q => !horiz(q)));
  // cut vertical runs around horizontal ones, leaving one grass tile between
  let V = V0;
  for (const h of H){
    const next = [];
    for (const v of V){
      if (v.x1 < h.x0 - 1 || v.x0 > h.x1 + 1 || v.y1 < h.y0 - 1 || v.y0 > h.y1 + 1){ next.push(v); continue; }
      if (v.y0 < h.y0 - 1) next.push({ ...v, y1:h.y0 - 2 });
      if (v.y1 > h.y1 + 1) next.push({ ...v, y0:h.y1 + 2 });
    }
    V = next;
  }
  // a side on the map edge stays open only where every cell of it is an opening; otherwise it is clipped off the ring
  const edgeOpen = (q, side) => { const cells = [];
    if (side === 'W' || side === 'E') for (let y = q.y0; y <= q.y1; y++) cells.push(y*N + (side === 'W' ? 0 : N - 1));
    else for (let x = q.x0; x <= q.x1; x++) cells.push((side === 'N' ? 0 : N - 1)*N + x);
    return cells.every(c => openAt.has(c)); };
  const out = [];
  for (const r of [...H, ...V]){
    const q = { ...r, open:{} };
    // a closed side keeps one grass tile between the road's edge and the border ring (dirt edge never meets trees)
    for (const [side, at] of [['W', q.x0 <= 1], ['E', q.x1 >= N - 2], ['N', q.y0 <= 1], ['S', q.y1 >= N - 2]]){
      if (!at) continue;
      if ((side === 'W' ? q.x0 : side === 'E' ? q.x1 : side === 'N' ? q.y0 : q.y1) === (side === 'W' || side === 'N' ? 0 : N - 1) && edgeOpen(q, side)) q.open[side] = true;
      else if (side === 'W') q.x0 = 2; else if (side === 'E') q.x1 = N - 3; else if (side === 'N') q.y0 = 2; else q.y1 = N - 3;
    }
    if (q.x1 > q.x0 && q.y1 > q.y0) out.push(q);
  }
  // keep only rectangles that touch no other one (two touching rectangles would need an inner corner)
  return out.filter((q, i) => !out.some((p, j) => j !== i && p.x0 <= q.x1 + 1 && q.x0 <= p.x1 + 1 && p.y0 <= q.y1 + 1 && q.y0 <= p.y1 + 1 && (j < i)));
}
// per-cell corner keys (NW NE SW SE, 'A' grass, 'B' dirt) for the road's cells; vertices inside a rectangle are B
function roadCorners(rects, N){
  const cells = new Map();
  for (const q of rects){
    const vx0 = q.open.W ? q.x0 : q.x0 + 1, vx1 = q.open.E ? q.x1 + 1 : q.x1, vy0 = q.open.N ? q.y0 : q.y0 + 1, vy1 = q.open.S ? q.y1 + 1 : q.y1;
    const B = (vx, vy) => vx >= vx0 && vx <= vx1 && vy >= vy0 && vy <= vy1;
    for (let y = q.y0; y <= q.y1; y++) for (let x = q.x0; x <= q.x1; x++){
      const k = [B(x, y), B(x + 1, y), B(x, y + 1), B(x + 1, y + 1)].map(b => b ? 'B' : 'A').join('');
      if (k !== 'AAAA') cells.set(y*N + x, k);
    }
  }
  return cells;
}

// ---------- domains for one square ----------
function squareDomains(R, fx, sq, topo, step, seed){
  const N = fx.N, nW = R.words, dom = new Uint32Array(N*N*nW), base = step.plain ? R.plain : R.free;
  const locked = new Int32Array(N*N).fill(-1), bias = new Float32Array(N*N*4).fill(1);   // per cell: class bias for G H T P
  const openAt = new Set(Object.values(topo.openings).flat());
  for (let c = 0; c < N*N; c++){
    const x = c % N, y = (c/N) | 0, ring = x === 0 || y === 0 || x === N - 1 || y === N - 1;
    for (let w = 0; w < nW; w++){
      let v = base[w];
      if (topo.reserved[c]) v &= R.freeWalk[w];
      else if (ring && !openAt.has(c)) v &= R.freeBlock[w];
      v &= ~R.pathArt[w];                                       // path art only inside the road piece (a plan rule)
      dom[c*nW + w] = v;
    }
  }
  // soft templates: overlapping, jittered template class grids vote for classes (weights only); overlap keeps
  // the 8-tile lattice from showing as blocks
  if (step.templates && R.templates.length){
    const r = rng(hash32(seed, 0x7E3));
    for (let ty = -4; ty < N; ty += TEMPLATE_STRIDE) for (let tx = -4; tx < N; tx += TEMPLATE_STRIDE){
      const t = R.templates[Math.floor(r()*R.templates.length)], ox = Math.floor(r()*Math.max(1, t.w - 7)), oy = Math.floor(r()*Math.max(1, t.h - 7));
      const jx = tx + Math.floor(r()*5) - 2, jy = ty + Math.floor(r()*5) - 2;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++){
        const X = jx + x, Y = jy + y; if (X < 0 || Y < 0 || X >= N || Y >= N) continue;
        const j = 'GHTP'.indexOf(t.classes[(oy + y)*t.w + ox + x]);
        if (j >= 0) bias[(Y*N + X)*4 + j] *= TEMPLATE_VOTE;
      }
    }
  }
  // the road piece: its cells are locked to the dirt path edge set by their corners
  const road = [];
  if (R.road && !step.plain) for (const [c, k] of roadCorners(topo.road, N)){
    const st = k === 'BBBB' ? R.road.fillState : R.road.corners[k];
    if (st === undefined) continue;                            // cannot happen for rectangles; left grass if it did
    dom.fill(0, c*nW, c*nW + nW); dom[c*nW + (st >>> 5)] = 1 << (st & 31); locked[c] = st; road.push(c);
  }
  // hard stamps: seeded spots off the corridors and the ring, structure cells locked
  const placed = [];
  if (step.stamps){
    // cliff corners, stairs and ledges belong to relief; the O6 squares are flat, so only open-field pieces are placed
    const usable = R.stamps.filter(s => s.placeable && !FLAT_ONLY_EXCLUDED.includes(s.kind)), r = rng(hash32(seed, 0x57A));
    const busy = new Uint8Array(N*N);
    for (let c = 0; c < N*N; c++) if (topo.reserved[c]) busy[c] = 1;
    const want = 3 + Math.floor(r()*3);
    for (let tries = 0; tries < 60 && placed.length < want && usable.length; tries++){
      const s = usable[Math.floor(r()*usable.length)], x0 = 2 + Math.floor(r()*(N - s.w - 4)), y0 = 2 + Math.floor(r()*(N - s.h - 4));
      let ok = true;
      for (let y = -1; y <= s.h && ok; y++) for (let x = -1; x <= s.w && ok; x++) if (busy[(y0 + y)*N + x0 + x]) ok = false;
      if (!ok) continue;
      // keep the stamp only if the domains stay arc consistent with it (a stamp that can't fit is skipped, not forced)
      const trial = dom.slice();
      s.cells.forEach((st, i) => { if (st === null) return; const c = (y0 + ((i/s.w) | 0))*N + x0 + i % s.w;
        trial.fill(0, c*nW, c*nW + nW); trial[c*nW + (st >>> 5)] = 1 << (st & 31); });
      if (!solveGrid(R, N, N, trial.slice(), bias, 0, 0, true).ok) continue;
      dom.set(trial);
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

// ---------- one square or a seam-linked pair ----------
function solvePair(R, fx, opts = {}){
  const N = fx.N, nW = R.words, log = [];
  const topo = fx.squares.map((sq, i) => chisel(sq, fx, hash32(fx.seed, i, 0x70)));
  const seam = fx.seams[0];
  if (seam && seam.side !== 'E') throw new Error('O6 fixture seams run east–west');
  // seam contract: both sides open on the same rows
  if (seam){
    const a = topo[seam.a].openings.E || [], b = topo[seam.b].openings.W || [];
    const rowsA = a.map(c => (c/N) | 0).join(), rowsB = b.map(c => (c/N) | 0).join();
    if (rowsA !== rowsB) return { ok:false, log, reject:`seam openings disagree: A rows ${rowsA}, B rows ${rowsB}` };
  }
  let lastWhy = '';
  for (const step of opts.ladder || LADDER){
    const seed = hash32(fx.seed, step.seed, 0x5EED);
    const dd = fx.squares.map((sq, i) => squareDomains(R, fx, sq, topo[i], step, hash32(seed, i)));
    // the seam block first: SEAM_DEPTH columns of A's east edge + SEAM_DEPTH of B's west edge, one grid
    if (seam){
      const K = SEAM_DEPTH, BW = 2*K, bdom = new Uint32Array(BW*N*nW), bbias = new Float32Array(BW*N*4), bprio = new Uint8Array(BW*N);
      const A = dd[seam.a], B = dd[seam.b];
      for (let y = 0; y < N; y++) for (let x = 0; x < BW; x++){
        const [src, sx] = x < K ? [A, N - K + x] : [B, x - K], c = y*N + sx, b = y*BW + x;
        bdom.set(src.dom.subarray(c*nW, c*nW + nW), b*nW); bbias.set(src.bias.subarray(c*4, c*4 + 4), b*4); bprio[b] = src.prio[c];
      }
      // the seam's own two columns are the shared edge: outside the openings they stay closed on both sides
      const res = solveGrid(R, BW, N, bdom, bbias, hash32(seed, 0xB10C), MAX_BACKTRACKS, false, bprio);
      if (!res.ok){ lastWhy = `seam block: ${res.why}`; log.push(`${step.name}: ${lastWhy}`); continue; }
      for (let y = 0; y < N; y++) for (let x = 0; x < BW; x++){
        const [src, sx] = x < K ? [A, N - K + x] : [B, x - K], c = y*N + sx, s = res.cells[y*BW + x];
        src.dom.fill(0, c*nW, c*nW + nW); src.dom[c*nW + (s >>> 5)] = 1 << (s & 31);
      }
      log.push(`${step.name}: seam block solved (${res.backtracks} backtracks)`);
    }
    const out = []; let failed = false;
    for (let i = 0; i < fx.squares.length; i++){
      const res = solveGrid(R, N, N, dd[i].dom, dd[i].bias, hash32(seed, i, 0x50), MAX_BACKTRACKS, false, dd[i].prio);
      if (!res.ok){ lastWhy = `square ${i}: ${res.why}`; log.push(`${step.name}: ${lastWhy}`); failed = true; break; }
      log.push(`${step.name}: square ${i} solved (${res.backtracks} backtracks, stamps ${dd[i].placed.map(p => p.id).join(' ') || 'none'})`);
      out.push({ cells:res.cells, placed:dd[i].placed, backtracks:res.backtracks });
    }
    if (failed) continue;
    return { ok:true, step:step.name, log, squares:out.map((o, i) => ({ ...o, openings:topo[i].openings, reserved:topo[i].reserved })) };
  }
  return { ok:false, log, reject:`every rung of the retry ladder failed; last: ${lastWhy}` };
}

function blocks(R, cells){ return Array.from(cells, s => { const st = R.states[s]; return st.id | (st.coll << 10) | (st.elev << 12); }); }

const api = { loadRules, chisel, squareDomains, solveGrid, solvePair, blocks, LADDER, SEAM_DEPTH, DIRS, hash32 };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldSolver = api;
})(typeof self !== 'undefined' ? self : this);
