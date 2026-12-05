// Read-only checks for generated overworld maps (replan step 1, "freeze and measure", decided 2026-12-05).
// Nothing here changes a map: it only reports, so the same checks can judge the legacy generator and the new solver.
//
//   auditMetatiles(maps, ctx) — technical legality of the real metatiles:
//       pairs  : each tile against its east and south neighbour (Emerald's adjacency, with counts, tileModel.js)
//       2×2/3×3: every window of metatile ids against every window Emerald draws (patternModel.js)
//       seams  : windows across the edge between two maps in the set count, read the way the game draws them
//                (the neighbour's ids drawn with this map's tileset); a neighbour's secondary metatile seen
//                through a different tileset is "foreign" (wrong art)
//   auditLayout(maps)         — layout shapes Emerald doesn't make (cliff stubs, stairs to nowhere, scraps, specks)
//
// maps: [{ x, y, N, ids (metatile id per tile), tileset, grid (layout class per tile, optional), role, town }]
// ctx : { rules(tileset) → { legalE(a, b), legalS(a, b) }, patterns (OW_PATTERNS) }
(function (root){
'use strict';
const FLAG = { pair:1, win2:2, win3:4, foreign:8 };

function fnv(ids){ let h = 0x811c9dc5 >>> 0;
  for (const m of ids) for (const b of [m & 0xff, m >> 8]){ h ^= b; h = Math.imul(h, 0x01000193) >>> 0; }
  return h; }

const patCache = new WeakMap();
function patternSets(P, tileset){
  let byP = patCache.get(P); if (!byP) patCache.set(P, byP = new Map());
  if (byP.has(tileset)) return byP.get(tileset);
  const load = (k, n) => new Set(((P.sets[k] || {})[n] || '').split(' ').filter(Boolean).map(s => parseInt(s, 36)));
  const g2 = load('general', '2'), g3 = load('general', '3'), s2 = load(tileset, '2'), s3 = load(tileset, '3');
  const r = { has2:h => g2.has(h) || s2.has(h), has3:h => g3.has(h) || s3.has(h) };
  byP.set(tileset, r); return r;
}

function auditMetatiles(maps, ctx){
  const at = new Map(maps.map(m => [m.x + ',' + m.y, m]));
  const out = { maps:[], totals:{ pairs:0, badPairs:0, win2:0, bad2:0, win3:0, bad3:0, foreign:0, tiles:0, badTiles:0 }, byTileset:{} };
  for (const m of maps){
    const N = m.N, R = ctx.rules(m.tileset), P = ctx.patterns ? patternSets(ctx.patterns, m.tileset) : null;
    // this map plus a 2-tile rim from its neighbours, as the game draws them (with this map's tileset)
    const E = N + 4, ext = new Int16Array(E*E).fill(-1), foreign = new Uint8Array(E*E);
    for (let y = -2; y < N + 2; y++) for (let x = -2; x < N + 2; x++){
      const sx = x < 0 ? -1 : x >= N ? 1 : 0, sy = y < 0 ? -1 : y >= N ? 1 : 0;
      const src = sx || sy ? at.get((m.x + sx) + ',' + (m.y + sy)) : m; if (!src) continue;
      const id = src.ids[(y - sy*N)*N + (x - sx*N)], k = (y + 2)*E + x + 2; ext[k] = id;
      if (src !== m && id >= 512 && src.tileset !== m.tileset) foreign[k] = 1; }
    const flags = new Uint8Array(N*N), own = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
    const mark = (x, y, f) => { if (own(x, y)) flags[y*N + x] |= f; };
    const s = { x:m.x, y:m.y, tileset:m.tileset, pairs:0, badPairs:0, win2:0, bad2:0, win3:0, bad3:0, foreign:0 };
    const g = (x, y) => ext[(y + 2)*E + x + 2];
    // pairs: every pair touching this map (pairs across an edge with a map to the west/north are counted by that map too)
    for (let y = -1; y < N; y++) for (let x = -1; x < N; x++){ const a = g(x, y); if (a < 0) continue;
      for (const [dx, dy, legal] of [[1, 0, R.legalE], [0, 1, R.legalS]]){ const bx = x + dx, by = y + dy, b = g(bx, by);
        if (b < 0 || !(own(x, y) || own(bx, by))) continue; s.pairs++;
        if (!legal(a, b)){ s.badPairs++; mark(x, y, FLAG.pair); mark(bx, by, FLAG.pair); } } }
    if (P) for (const n of [2, 3]) for (let y = 1 - n; y < N; y++) for (let x = 1 - n; x < N; x++){
      const w = []; let ok = true, mine = false;
      for (let dy = 0; dy < n && ok; dy++) for (let dx = 0; dx < n; dx++){ const v = g(x + dx, y + dy); if (v < 0){ ok = false; break; } w.push(v); if (own(x + dx, y + dy)) mine = true; }
      if (!ok || !mine) continue; const h = fnv(w);
      if (n === 2){ s.win2++; if (!P.has2(h)){ s.bad2++; for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) mark(x + dx, y + dy, FLAG.win2); } }
      else { s.win3++; if (!P.has3(h)){ s.bad3++; mark(x + 1, y + 1, FLAG.win3); } } }
    for (let y = -2; y < N + 2; y++) for (let x = -2; x < N + 2; x++) if (foreign[(y + 2)*E + x + 2]){ s.foreign++;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) mark(x + dx, y + dy, FLAG.foreign); }
    let badTiles = 0; for (let i = 0; i < N*N; i++) if (flags[i]) badTiles++;
    s.tiles = N*N; s.badTiles = badTiles; s.flags = flags; out.maps.push(s);
    const T = out.byTileset[m.tileset] || (out.byTileset[m.tileset] = { maps:0, pairs:0, badPairs:0, win2:0, bad2:0, win3:0, bad3:0, tiles:0, badTiles:0 });
    T.maps++; for (const k of ['pairs', 'badPairs', 'win2', 'bad2', 'win3', 'bad3', 'tiles', 'badTiles']){ T[k] += s[k]; out.totals[k] += s[k]; }
    out.totals.foreign += s.foreign; }
  return out;
}

// ---- layout shapes (class grid). Classes as overworldGen's TCLS: 'GHDQTWCPSRLKYB'
const CLS = 'GHDQTWCPSRLKYB', C = Object.fromEntries([...CLS].map((c, i) => [c, i]));
const WALK = new Set([C.G, C.H, C.D, C.P, C.S, C.R, C.B]);
function components(grid, N, pred){ const seen = new Int32Array(N*N).fill(-1), comps = [];
  for (let i = 0; i < N*N; i++){ if (seen[i] >= 0 || !pred(grid[i])) continue; const id = comps.length, st = [i], cells = []; seen[i] = id;
    while (st.length){ const k = st.pop(); cells.push(k); const x = k % N, y = (k/N) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        const j = ny*N + nx; if (seen[j] < 0 && pred(grid[j])){ seen[j] = id; st.push(j); } } }
    comps.push(cells); }
  return comps; }
const LIMITS = { cliffStub:4, waterSpeck:9, scrap:4, tallGrassScrap:4 };

function auditLayout(maps){
  const out = { maps:[], totals:{} }, add = (s, k, cells) => { s.issues.push({ kind:k, at:cells[0], size:cells.length }); s.counts[k] = (s.counts[k] || 0) + 1; out.totals[k] = (out.totals[k] || 0) + 1; for (const c of cells) s.flags[c] = 1; };
  for (const m of maps){ if (!m.grid) continue; const N = m.N, G = m.grid, s = { x:m.x, y:m.y, tileset:m.tileset, issues:[], counts:{}, flags:new Uint8Array(N*N) };
    const atEdge = cells => cells.some(k => { const x = k % N, y = (k/N) | 0; return x === 0 || y === 0 || x === N - 1 || y === N - 1; });
    for (const c of components(G, N, v => v === C.C)) if (c.length < LIMITS.cliffStub && !atEdge(c)) add(s, 'cliff stub', c);
    for (const c of components(G, N, v => v === C.W || v === C.Q)) if (c.length < LIMITS.waterSpeck && !atEdge(c)) add(s, 'water speck', c);
    for (const c of components(G, N, v => v === C.H)) if (c.length < LIMITS.tallGrassScrap && !atEdge(c)) add(s, 'tall-grass scrap', c);
    for (const v of [C.G, C.D, C.B]) for (const c of components(G, N, u => u === v)) if (c.length < LIMITS.scrap && !atEdge(c)) add(s, ({ [C.G]:'grass', [C.D]:'sand', [C.B]:'bare-ground' })[v] + ' scrap', c);
    for (const c of components(G, N, v => v === C.S)){   // a flight must have walkable ground off both ends (along its run)
      const xs = c.map(k => k % N), ys = c.map(k => (k/N) | 0), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const vertical = (y1 - y0) >= (x1 - x0) || x1 === x0;
      const ends = vertical ? [[x0, y0 - 1], [x0, y1 + 1]] : [[x0 - 1, y0], [x1 + 1, y0]];
      const ok = ends.every(([x, y]) => x < 0 || y < 0 || x >= N || y >= N || (WALK.has(G[y*N + x]) && G[y*N + x] !== C.S));
      if (!ok) add(s, 'stairs to nowhere', c); }
    if (m.role === 'town') add(s, 'town without a town layout', [((N/2) | 0)*N + ((N/2) | 0)]);
    if (m.tileset === 'mauville' && m.waterK){ let sea = 0; for (let i = 0; i < N*N; i++) if (G[i] === C.W && m.waterK[i] === 1) sea++; if (sea) add(s, 'sea in a desert square', [0]); }
    out.maps.push(s); }
  return out; }

// tint flagged tiles on an RGBA image drawn by templateRealRGBA (16-px tiles, window origin x0, y0)
function overlay(img, W, audits, win, N, TS = 16){
  const paint = (s, flags, rgb) => { const ox = (s.x - win.x0)*N*TS, oy = (s.y - win.y0)*N*TS;
    for (let i = 0; i < N*N; i++){ if (!flags[i]) continue; const lx = i % N, ly = (i/N) | 0;
      for (let py = 0; py < TS; py++) for (let px = 0; px < TS; px++){ if (px > 1 && py > 1 && px < TS - 2 && py < TS - 2 && !(px + py & 1)) continue;   // outline + checker, so the tile stays readable
        const d = ((oy + ly*TS + py)*W + ox + lx*TS + px)*4; img[d] = img[d]*0.35 + rgb[0]*0.65; img[d + 1] = img[d + 1]*0.35 + rgb[1]*0.65; img[d + 2] = img[d + 2]*0.35 + rgb[2]*0.65; } } };
  if (audits.layout) for (const s of audits.layout.maps) paint(s, s.flags, [255, 200, 0]);
  // red: a pair Emerald never draws, or a neighbour's tile in the wrong tileset (strict rules); pink: only a 2×2/3×3
  // window Emerald never draws (a guide, not a rule: real Emerald routes have many windows no other map shares)
  if (audits.tiles) for (const s of audits.tiles.maps){
    paint(s, s.flags.map(f => f & (FLAG.win2 | FLAG.win3) && !(f & (FLAG.pair | FLAG.foreign)) ? 1 : 0), [255, 150, 210]);
    paint(s, s.flags.map(f => f & (FLAG.pair | FLAG.foreign) ? 1 : 0), [255, 0, 60]); }
}

// ---- the plan check (replan step 2, "validate regional intent", 2026-12-05): read-only, on the region plan (4×4-tile
// cells) and the route plan, before any tiles. Hard rules make a plan unfit to build; warnings are worth a look.
//   town-footprint  each town square's central 5×5 cells (20×20 tiles, the size of Emerald's smallest towns: Littleroot,
//                   Oldale, Dewford, Lavaridge, Fallarbor, Verdanturf) are buildable: meadow or sand, no water or river,
//                   one level
//   sea-in-desert   (warning) sea water inside a desert (Mauville-tileset) square: a coastal desert — check how it looks
//   surf-crossing   (warning) a route enters a land square over water: the player needs Surf there
//   river-ends      every river touches water or the region's edge (else it's a fragment or has a gap)
//   route-connected in each route square the path and trails join every port and the junction; across every link both
//                   squares have a port at the same place on the same level
//   clearing        beats and junctions aren't on water, and
//                   nothing required sits on a river cell except a crossing
//   town-level      a town's squares are one level
//   purpose / dropped  the route planner's own issues (a path end with no purpose; beats it couldn't place)
// ctx: { tilesetOf(plan, sx, sy, role) }   (OverworldGen.squareTileset)
const PLAN_RULES = { 'town-footprint':'hard', 'sea-in-desert':'warn', 'surf-crossing':'warn', 'river-ends':'hard', 'route-connected':'hard', 'clearing':'hard',
  'town-level':'hard', purpose:'hard', dropped:'warn' };
const M = { MEADOW:0, FOREST:1, SAND:2, ROCK:3, WATER:4 }, FOOT = { lo:2, hi:6 };   // FOOT = OverworldGen.TOWN_CORE
function auditPlan(inp, plan, rp, ctx = {}){
  const per = plan.per, CW = plan.CW, CH = plan.CH, issues = [], cellAt = (sx, sy, cx, cy) => (sy*per + cy)*CW + sx*per + cx;
  const add = (rule, sq, cells, msg) => issues.push({ rule, level:PLAN_RULES[rule], sq, cells:cells || [], msg });
  const towns = rp.towns || [];
  // towns
  for (const t of towns){
    const lv = new Set();
    for (const q of t.squares){ const bad = [];
      for (let cy = 0; cy < per; cy++) for (let cx = 0; cx < per; cx++){ const i = cellAt(q.x, q.y, cx, cy); if (plan.mass[i] !== M.WATER && plan.level) lv.add(plan.level[i]);
        if (cx < FOOT.lo || cx > FOOT.hi || cy < FOOT.lo || cy > FOOT.hi) continue;
        if (plan.river[i] || (plan.mass[i] !== M.MEADOW && plan.mass[i] !== M.SAND)) bad.push(i); }
      if (bad.length){ const k = {}; for (const i of bad){ const n = plan.river[i] ? 'river' : ['meadow', 'forest', 'sand', 'rock', 'water'][plan.mass[i]]; k[n] = (k[n] || 0) + 1; }
        add('town-footprint', { x:q.x, y:q.y }, bad, `${t.name}: ${bad.length} of 25 core cells not buildable (${Object.entries(k).map(([a, b]) => b + ' ' + a).join(', ')})`); } }
    if (lv.size > 1) add('town-level', t.squares[0], [], `${t.name}: ${lv.size} levels (${[...lv].sort().join(', ')})`); }
  // sea in desert squares
  const sqs = [...rp.squares.map(q => ({ x:q.x, y:q.y, role:q.role })), ...towns.flatMap(t => t.squares.map(q => ({ x:q.x, y:q.y, role:'town' })))];
  if (ctx.tilesetOf) for (const q of sqs){ if (ctx.tilesetOf(plan, q.x, q.y, q.role) !== 'mauville') continue; const sea = [];
    for (let c = 0; c < per*per; c++){ const i = cellAt(q.x, q.y, c % per, (c/per) | 0); if (plan.mass[i] === M.WATER && plan.waterKind && plan.waterKind[i] === 1) sea.push(i); }
    if (sea.length) add('sea-in-desert', q, sea, `${sea.length} sea cells in a desert square`); }
  // rivers: each piece must reach water or the region's edge
  { const seen = new Uint8Array(CW*CH), dist = new Int16Array(CW*CH).fill(-1), q0 = [];   // distance (cells) to water or the edge
    for (let i = 0; i < CW*CH; i++){ const x = i % CW, y = (i/CW) | 0;   // beyond the edge counts as water one cell out
      if (plan.mass[i] === M.WATER && !plan.river[i]){ dist[i] = 0; q0.push(i); } }
    for (let i = 0; i < CW*CH; i++){ const x = i % CW, y = (i/CW) | 0; if (dist[i] < 0 && (x === 0 || y === 0 || x === CW - 1 || y === CH - 1)){ dist[i] = 1; q0.push(i); } }
    q0.sort((a, b) => dist[a] - dist[b]);
    for (let h = 0; h < q0.length; h++){ const k = q0[h], x = k % CW, y = (k/CW) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++){ const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= CW || ny >= CH) continue; const j = ny*CW + nx; if (dist[j] < 0){ dist[j] = dist[k] + 1; q0.push(j); } } }
    for (let i = 0; i < CW*CH; i++){ if (!plan.river[i] || seen[i]) continue; const comp = [], st = [i]; seen[i] = 1; let ok = false;
      while (st.length){ const k = st.pop(); comp.push(k); const x = k % CW, y = (k/CW) | 0; if (x === 0 || y === 0 || x === CW - 1 || y === CH - 1) ok = true;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++){ const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= CW || ny >= CH) continue; const j = ny*CW + nx;
          if (plan.river[j]){ if (!seen[j]){ seen[j] = 1; st.push(j); } } else if (plan.mass[j] === M.WATER) ok = true; } }
      if (!ok){ const k = comp[0], sx = ((k % CW)/per) | 0, sy = (((k/CW) | 0)/per) | 0; const gap = Math.min(...comp.map(c => dist[c])) - 1;
        add('river-ends', { x:sx, y:sy }, comp, `a river piece of ${comp.length} cells stops ${gap} cell${gap === 1 ? '' : 's'} short of water or the edge`); } } }
  // routes
  const at = new Map(rp.squares.map(q => [q.x + ',' + q.y, q]));
  for (const q of rp.squares){ const J = Array.isArray(q.junction) ? q.junction[1]*per + q.junction[0] : null;   // junction: [cx, cy]
    const net = new Set([...(q.path || []), ...(q.trail || [])]); if (J !== null) net.add(J);
    const need = [...(q.portCells || []), ...(J !== null ? [J] : [])];
    if (need.length > 1){ const reach = new Set([need[0]]), st = [need[0]];
      while (st.length){ const c = st.pop(), x = c % per, y = (c/per) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= per || ny >= per) continue; const d = ny*per + nx;
          if (net.has(d) && !reach.has(d)){ reach.add(d); st.push(d); } } }
      const miss = need.filter(c => !reach.has(c)); if (miss.length) add('route-connected', q, miss.map(c => cellAt(q.x, q.y, c % per, (c/per) | 0)), `${miss.length} of ${need.length} ports/junction not joined by the path`); }
    const sea = q.role === 'sea route';
    for (const e of q.cells || []){ const i = cellAt(q.x, q.y, e.c % per, (e.c/per) | 0);
      if (plan.mass[i] === M.WATER && !sea && e.beat !== 'crossing') add('clearing', q, [i], `${e.beat} on water`);
      else if (plan.river[i] && e.beat !== 'crossing') add('clearing', q, [i], `${e.beat} on a river`); }
    if (J !== null){ const i = cellAt(q.x, q.y, J % per, (J/per) | 0); if (plan.mass[i] === M.WATER || plan.river[i]) add('clearing', q, [i], 'junction on water'); }
    if (!sea) for (const c of q.portCells || []){ const i = cellAt(q.x, q.y, c % per, (c/per) | 0); if (plan.mass[i] === M.WATER) add('surf-crossing', q, [i], 'the route enters this land square over water (Surf needed)'); } }
  for (const l of inp.links || []){ let a = l.a, b = l.b; if (a.x > b.x || a.y > b.y) [a, b] = [b, a]; const qa = at.get(a.x + ',' + a.y), qb = at.get(b.x + ',' + b.y);
    if (!qa || !qb) continue; const horiz = a.y === b.y, ta = qa.ports && qa.ports[horiz ? 'E' : 'S'], tb = qb.ports && qb.ports[horiz ? 'W' : 'N'];
    if (ta === undefined || ta !== tb) add('route-connected', qa, [], `ports don't match across the edge with ${b.x},${b.y} (${ta} vs ${tb})`);
    else if (plan.level){ const ia = horiz ? cellAt(a.x, a.y, per - 1, ta) : cellAt(a.x, a.y, ta, per - 1), ib = horiz ? cellAt(b.x, b.y, 0, tb) : cellAt(b.x, b.y, tb, 0);
      if (plan.level[ia] >= 0 && plan.level[ib] >= 0 && plan.level[ia] !== plan.level[ib]) add('route-connected', qa, [ia, ib], `the port to ${b.x},${b.y} changes level across the edge`); } }
  for (const m of rp.issues || []) add('purpose', null, [], m);
  for (const m of rp.dropped || []) add('dropped', null, [], m);
  const totals = {}; for (const e of issues) totals[e.rule] = (totals[e.rule] || 0) + 1;
  return { issues, totals, hard:issues.filter(e => e.level === 'hard').length, ok:!issues.some(e => e.level === 'hard') }; }

// mark the cells of plan issues on a plan/route-plan window image (cellPx per cell)
function overlayPlan(img, W, audit, win, per, CW, cellPx){
  for (const e of audit.issues){ if (e.level !== 'hard') continue;
    for (const i of e.cells){ const cx = i % CW - win.x0*per, cy = ((i/CW) | 0) - win.y0*per; if (cx < 0 || cy < 0 || cx >= win.w*per || cy >= win.h*per) continue;
      for (let py = 0; py < cellPx; py++) for (let px = 0; px < cellPx; px++){ if (px > 1 && py > 1 && px < cellPx - 2 && py < cellPx - 2 && !(px + py & 1)) continue;
        const d = ((cy*cellPx + py)*W + cx*cellPx + px)*4; img[d] = img[d]*0.3 + 255*0.7; img[d + 1] = img[d + 1]*0.3; img[d + 2] = img[d + 2]*0.3 + 60*0.7; } } } }

const api = { FLAG, LIMITS, PLAN_RULES, fnv, auditMetatiles, auditLayout, auditPlan, overlay, overlayPlan };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.OWValidate = api;
})(typeof self !== 'undefined' ? self : this);
