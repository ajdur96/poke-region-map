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

const api = { FLAG, LIMITS, fnv, auditMetatiles, auditLayout, overlay };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.OWValidate = api;
})(typeof self !== 'undefined' ? self : this);
