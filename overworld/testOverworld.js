// Headless tests for overworldGen.js on a synthetic 3×3 window.
// Usage: node overworld/testOverworld.js [outDir]
// Checks: determinism, window independence, seam contracts, reachability; writes preview images as raw RGBA + JSON.
'use strict';
const fs = require('fs'), path = require('path');
const OG = require('./overworldGen.js');

const outDir = process.argv[2] || path.join(require('os').tmpdir(), 'overworldTest');
fs.mkdirSync(outDir, { recursive:true });

// Synthetic 5×5-square region (sub = 4 → 20×20 sub-cells), loosely Arlington-like:
// forest in the west, grassland/cropland in the middle, a river running north–south, hills and a mountain in the east,
// a lake in the south-east, built-up land in the north.
function makeRegion(){
  const gridW = 5, gridH = 5, sub = 4, SW = gridW*sub, SH = gridH*sub;
  const terrain = new Uint8Array(SW*SH).fill(1), cover = new Uint8Array(SW*SH), river = new Uint8Array(SW*SH), lake = new Uint8Array(SW*SH);
  const elev = new Float32Array(SW*SH);
  for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++){
    const i = y*SW + x;
    elev[i] = 50 + x*12 + Math.sin(y/3)*10;
    if (x < 7) cover[i] = 1;                       // forest
    else if (x < 12) cover[i] = (y % 8 < 4) ? 0 : 8; // grassland / cropland bands
    else cover[i] = 5;                             // shrubland
    if (y < 4 && x >= 6 && x < 14) cover[i] = 9;   // built-up
    if (x >= 15 && y >= 3 && y < 9){ terrain[i] = 2; elev[i] += 150; }  // hills
    if (x >= 16 && y >= 5 && y < 8){ terrain[i] = 3; elev[i] += 250; }  // mountain
    if (x >= 13 && x < 16 && y >= 14 && y < 18){ terrain[i] = 0; lake[i] = 1; }  // lake
  }
  for (let y = 0; y < SH; y++){ const x = 10 + Math.round(Math.sin(y/4)*1.5); river[y*SW + x] = 1; }  // meandering river
  // Route links: a north–south route through column 2 with a branch east at row 2 (a 3-port junction square),
  // and a branch west at row 1.
  const links = [];
  const L = (ax, ay, bx, by) => links.push({ a:{ x:ax, y:ay }, b:{ x:bx, y:by } });
  L(2, 0, 2, 1); L(2, 1, 2, 2); L(2, 2, 2, 3); L(2, 3, 2, 4);
  L(2, 2, 3, 2); L(3, 2, 4, 2);
  L(1, 1, 2, 1);
  // A real road: runs down through x≈2.6 and bends east at y≈2.5
  const roads = [{ w:2.5, pts:[{ x:2.62, y:0 }, { x:2.58, y:1.2 }, { x:2.55, y:2.45 }, { x:3.4, y:2.5 }, { x:5, y:2.55 }] },
                 { w:1.5, pts:[{ x:2.55, y:2.45 }, { x:2.5, y:3.6 }, { x:2.45, y:5 }] }];
  return { gridW, gridH, sub, terrain, cover, river, lake, elev, links, roads, kmPerSquare:2 };
}

const region = makeRegion();

const failures = [];
const check = (cond, msg) => { if (!cond) failures.push(msg); console.log((cond ? 'PASS ' : 'FAIL ') + msg); };

// composition step 3: route plan — every path has a purpose, beats placed, deterministic
{
  const inp = { ...region, seed:777, N:36, routes:[{ id:0, name:'Test route', squares:[...new Map((region.links || []).flatMap(l => [l.a, l.b]).map(q => [q.x + ',' + q.y, q])).values()] }] };
  const pm = OG.planMasses(inp), r1 = OG.planRoutes(inp, pm), r2 = OG.planRoutes(inp, pm);
  check(r1.stats.purposeIssues === 0, `every path and trail ends at a port, the junction or a beat (${r1.stats.squares} squares)`);
  check(r1.stats.beats > 0, `beats placed (${r1.stats.beats}; ${r1.stats.beatsDropped} didn't fit)`);
  check(JSON.stringify(r1.squares.map(q => [q.role, q.path, q.cells])) === JSON.stringify(r2.squares.map(q => [q.role, q.path, q.cells])), 'route plan is deterministic');
  { const byXY = new Map(r1.squares.map(q => [q.x + ',' + q.y, q])), step = { E:[1, 0], W:[-1, 0], S:[0, 1], N:[0, -1] }; let meets = 0, bad = 0;
    for (const q of r1.squares){ if (q.wild) continue;
      for (const [sd, t] of Object.entries(q.ports)){ const o = byXY.get((q.x + step[sd][0]) + ',' + (q.y + step[sd][1])); if (!o || !o.wild) continue; meets++;
        const pc = sd === 'E' ? t*9 + 8 : sd === 'W' ? t*9 : sd === 'S' ? 72 + t : t;
        if (q.path.includes(pc) || !q.cells.some(e => e.beat === 'trailhead landmark')) bad++; } }
    check(!bad, `paths end at a trailhead landmark where they meet a wild square (${meets} such edges)`); }
  check(r1.squares.every(q => q.cells.every(a => q.cells.every(b => a === b || Math.max(Math.abs(a.c % 9 - b.c % 9), Math.abs(((a.c/9) | 0) - ((b.c/9) | 0))) >= 2))), 'beats are never next to each other');
}
// composition step 4: templates fitted to the plan — deterministic, whole trees, beats reachable, path laid
{
  const A = require('./templateAtlas.js');
  const inp = { ...region, seed:777, N:36, routes:[{ id:0, name:'Test route', squares:[...new Map((region.links || []).flatMap(l => [l.a, l.b]).map(q => [q.x + ',' + q.y, q])).values()] }] };
  const pm = OG.planMasses(inp), rp = OG.planRoutes(inp, pm), f1 = OG.fitTemplates(inp, pm, rp, A), f2 = OG.fitTemplates(inp, pm, rp, A);
  check(f1.squares.length === rp.squares.length, `every route square fitted (${f1.squares.length})`);
  check(f1.squares.every((s, k) => s.grid.every((v, i) => v === f2.squares[k].grid[i])), 'template fitting is deterministic');
  check(f1.squares.every(s => s.grid.every(v => v >= 0)), 'every tile filled');
  check(f1.stats.partialTrees === 0, 'trees are whole Emerald route trees (1×2 columns)');
  check(f1.stats.beatsUnreachable === 0, 'every beat space can be walked to');
  const big = (f1.stats.tilesBySize['12x12'] || 0) + (f1.stats.tilesBySize['12x8'] || 0) + (f1.stats.tilesBySize['8x12'] || 0) + (f1.stats.tilesBySize['8x8'] || 0);
  check(big > (f1.stats.tilesBySize['4x4'] || 0), `large templates cover more ground than 4×4 fillers (${big} vs ${f1.stats.tilesBySize['4x4'] || 0} tiles)`);
  check(f1.squares.filter(s => s.role === 'wild').every(s => !s.grid.some(v => v === 7)), 'wild squares have no laid path (trails only)');
  check(f1.squares.filter(s => s.role !== 'wild' && s.role !== 'sea route').every(s => s.grid.some(v => v === 7)), 'non-wild squares have their path laid');
}
// composition step 5: tall grass in a few compact fields, details within budget and anchored
{
  const A = require('./templateAtlas.js');
  const inp = { ...region, seed:777, N:36, routes:[{ id:0, name:'Test route', squares:[...new Map((region.links || []).flatMap(l => [l.a, l.b]).map(q => [q.x + ',' + q.y, q])).values()] }] };
  const pm = OG.planMasses(inp), rp = OG.planRoutes(inp, pm), f = OG.fitTemplates(inp, pm, rp, A);
  let small = 0, fields = 0;
  for (const s of f.squares){ const seen = new Uint8Array(36*36);
    for (let i = 0; i < 36*36; i++){ if (s.grid[i] !== 1 || seen[i]) continue; fields++; let n = 0; const st = [i]; seen[i] = 1;
      while (st.length){ const c = st.pop(); n++; for (const d of [1, -1, 36, -36]){ const j = c + d; if (j < 0 || j >= 36*36 || (Math.abs(d) === 1 && ((j/36) | 0) !== ((c/36) | 0)) || seen[j] || s.grid[j] !== 1) continue; seen[j] = 1; st.push(j); } }
      if (n < 4*OG.FIELDS.minField) small++; } }
  check(fields > 0 && small <= Math.ceil(fields*0.25), `tall grass comes in fields, few small patches (${fields} fields, ${small} under ${OG.FIELDS.minField} blocks — trimmed by the path)`);
  check(f.squares.every(s => s.stats.details.flower <= OG.DETAILS.flowers.hi && s.stats.details.sign <= OG.DETAILS.signs.hi && s.stats.details.rock <= OG.DETAILS.rocks.hi), 'details stay within their budgets');
  check(f.squares.every(s => s.stats.fields <= OG.FIELDS.maxFields + 1), 'at most a few fields per square');
  check(f.squares.every(s => s.cells.filter(e => e.beat === 'berry patch').every(e => s.details.some(d => d.kind === 'soil' && Math.abs(d.i % 36 - (e.c % 9)*4 - 1.5) <= 1.5 && Math.abs(((d.i/36) | 0) - ((e.c/9) | 0)*4 - 1) <= 1))), 'every berry patch has soft soil');
  check(f.stats.partialTrees === 0 && f.stats.beatsUnreachable === 0, 'trees whole and beats reachable after step 5');
}
// composition step 6: relief — the path stays one connected network (stairs where it crosses a cliff), trees whole,
// ledges never seal anything, and cliffs agree across square edges
{
  const A = require('./templateAtlas.js');
  const inp = { ...region, seed:777, N:36, routes:[{ id:0, name:'Test route', squares:[...new Map((region.links || []).flatMap(l => [l.a, l.b]).map(q => [q.x + ',' + q.y, q])).values()] }] };
  const pm = OG.planMasses(inp), rp = OG.planRoutes(inp, pm), f = OG.fitTemplates(inp, pm, rp, A);
  check(f.stats.relief.cliffTiles > 0, `the plan's shelves become cliffs (${f.stats.relief.cliffTiles} cliff tiles, ${f.stats.relief.flights} flights of stairs, ${f.stats.relief.ledges} ledges)`);
  let broken = 0;
  for (const s of f.squares){ const g = s.grid, seen = new Uint8Array(36*36), st = []; let first = -1, total = 0;
    for (let i = 0; i < 36*36; i++) if (g[i] === 7){ total++; if (first < 0) first = i; }      // every path tile, reached over path and stairs
    if (first < 0) continue; seen[first] = 1; st.push(first); let n = 0;
    while (st.length){ const c = st.pop(); n++; for (const d of [1, -1, 36, -36]){ const j = c + d; if (j < 0 || j >= 36*36 || (Math.abs(d) === 1 && ((j/36) | 0) !== ((c/36) | 0)) || seen[j] || (g[j] !== 7 && g[j] !== 8)) continue; seen[j] = 1; st.push(j); } }
    let reachedP = 0; for (let i = 0; i < 36*36; i++) if (seen[i] && g[i] === 7) reachedP++;
    if (reachedP < total) broken++; }
  check(broken === 0, `the path and its stairs form one connected network in each square (${broken} squares broken)`);
  check(f.stats.partialTrees === 0 && f.stats.beatsUnreachable === 0, 'trees whole and beats reachable after relief');
  let mismatch = 0, pairs = 0; const byXY = new Map(f.squares.map(s => [s.x + ',' + s.y, s]));
  for (const s of f.squares){ const e = byXY.get((s.x + 1) + ',' + s.y); if (!e) continue;
    for (let y = 0; y < 36; y++){ pairs++; if ((s.level[y*36 + 35] < 0) !== (e.level[y*36] < 0) || Math.abs(s.level[y*36 + 35] - e.level[y*36]) > 1) mismatch++; } }
  check(mismatch === 0, `levels agree across square edges (${pairs} edge rows checked)`);
  check(f.squares.every(s => s.stats.relief.stairsInBand === 0), 'no stairs inside the 7-tile seam band');
  let ragged = 0; for (const s of f.squares){ const g = s.grid, seen = new Uint8Array(36*36);
    for (let i = 0; i < 36*36; i++){ if (g[i] !== 8 || seen[i]) continue; const st = [i], fl = [i]; seen[i] = 1;
      while (st.length){ const c = st.pop(); for (const d of [1, -1, 36, -36]){ const j = c + d; if (j < 0 || j >= 36*36 || (Math.abs(d) === 1 && ((j/36) | 0) !== ((c/36) | 0)) || seen[j] || g[j] !== 8) continue; seen[j] = 1; st.push(j); fl.push(j); } }
      const xs = fl.map(k => k % 36), ys = fl.map(k => (k/36) | 0); if ((Math.max(...xs) - Math.min(...xs) + 1)*(Math.max(...ys) - Math.min(...ys) + 1) !== fl.length) ragged++; } }
  check(ragged === 0, 'every flight of stairs is a clean rectangle');
  { const CW = 16, CH = 10, level = new Int8Array(CW*CH).fill(0); for (let y = 2; y < 8; y++) for (let x = 3; x < 13; x++) level[y*CW + x] = 1;
    let pyramids = 0; for (let sd = 1; sd <= 12; sd++){ const t = OG.tileLevels({ CW, CH, level }, OG.makeSeeds(sd, 'pyr')), w = y => { let n = 0; for (let x = 0; x < t.TW; x++) if (t.lv[y*t.TW + x] === 1) n++; return n; };
      if (w(12) + 8 <= w(28)) pyramids++; }
    check(pyramids >= 3 && pyramids <= 9, `about half the hills are pyramids, wide at the south (${pyramids} of 12 seeds)`); }
}
// composition step 7: tile rendering — a tileset per square, sea vs pond water, General tiles only in the seam band
{
  const A = require('./templateAtlas.js'); global.self = global; require('./tileModel.js'); const M = global.OW_TILE_MODEL;
  const inp = { ...region, seed:777, N:36, routes:[{ id:0, name:'Test route', squares:[...new Map((region.links || []).flatMap(l => [l.a, l.b]).map(q => [q.x + ',' + q.y, q])).values()] }] };
  const pm = OG.planMasses(inp), rp = OG.planRoutes(inp, pm), f = OG.fitTemplates(inp, pm, rp, A);
  check(f.squares.every(s => typeof s.tileset === 'string' && (s.tileset === 'petalburg' || M.sets[s.tileset])), `every square has a tileset with a model (${[...new Set(f.squares.map(s => s.tileset))].join(', ')})`);
  check(pm.waterKind.some(v => v === 1) || pm.waterKind.some(v => v === 2), 'water is split into sea and pond');
  const fake = n => ({ width:512, data:new Uint8ClampedArray(512*16*Math.ceil(n/32)*4) });
  const atlas = fake(700); atlas.sets = {}; for (const [k, v] of Object.entries(M.sets)) atlas.sets[k] = fake(Object.keys(v.slots).length + 32);
  const xs = f.squares.map(s => s.x), ys = f.squares.map(s => s.y), win = { x0:Math.min(...xs), y0:Math.min(...ys), w:Math.max(...xs) - Math.min(...xs) + 1, h:Math.max(...ys) - Math.min(...ys) + 1 };
  const img = OG.templateRealRGBA(f, M, atlas, { window:win });
  { const V = M.edge2, Lt = 'GHDQTWCPSCsewP'; const f2 = OG.fitTemplates(inp, pm, rp, A, { vocab:V }); let tot = 0, bad = 0;
    for (const s of f2.squares) for (let y = 0; y < 35; y++) for (let x = 0; x < 35; x++){ tot++; if (!V[Lt[s.grid[y*36 + x]] + Lt[s.grid[y*36 + x + 1]] + Lt[s.grid[(y + 1)*36 + x]] + Lt[s.grid[(y + 1)*36 + x + 1]]]) bad++; }
    check(bad/tot < 0.01, `under 1% of 2×2 spots are arrangements Emerald's routes never show (${(bad/tot*100).toFixed(2)}%, ${f2.stats.edgeRepairs} tiles repaired)`);
    check(f2.stats.partialTrees === 0 && f2.stats.beatsUnreachable === f.stats.beatsUnreachable, 'edge repair keeps trees whole and reaches the same beats'); }
  check(img.illegalPairs/img.allPairs < 0.03, `legal tiles only: under 3% of neighbour pairs are ones Emerald never shows (${(img.illegalPairs/img.allPairs*100).toFixed(2)}%; ${img.backtracked} backtracks)`);
  check(img.bandSecondary === 0, 'the 7-tile seam band is drawn with General tiles only where the neighbour uses another tileset');
  check(img.guess.every(g => g.vanillaMax === undefined || g.median <= g.vanillaMax + 0.02), 'guessed share within the vanilla range of each tileset (+2 points)');
}
// towns: their own beats, on the outer edge cells, none of the route-only kinds
{
  const l0 = region.links[0], tq = [l0.a, l0.b], isT = q => tq.some(t => t.x === q.x && t.y === q.y);
  const sq = [...new Map(region.links.flatMap(l => [l.a, l.b]).map(q => [q.x + ',' + q.y, q])).values()].filter(q => !isT(q));
  const inp = { ...region, seed:777, N:36, townSquares:tq, towns:[{ id:0, name:'Testville', squares:tq }], routes:[{ id:0, name:'Test route', squares:sq }] };
  const rp = OG.planRoutes(inp, OG.planMasses(inp)), t = rp.towns[0], cells = t.squares.flatMap(q => q.cells);
  check(cells.length >= 3, `town gets its own beats (${cells.length}: ${cells.map(e => e.beat).join(', ')})`);
  check(cells.every(e => ['hidden item', 'item', 'berry patch', 'field-move gate'].includes(e.beat)), 'town beats are only hidden items, item balls, berry patches and gates');
  check(cells.every(e => Math.max(Math.abs(e.c % 9 - 4), Math.abs(((e.c/9) | 0) - 4)) === 3), 'town beats sit on the edge cells, not the middle');
  check(cells.some(e => e.beat === 'field-move gate'), 'a 2-square town gets a field-move gate');
}
// composition step 2: region-wide mass plan — deterministic, whole region, coherent masses
{
  const p1 = OG.planMasses({ ...region, seed:777, N:36 }), p2 = OG.planMasses({ ...region, seed:777, N:36 });
  check(p1.CW === region.gridW*9 && p1.CH === region.gridH*9, `mass plan covers the whole region (${p1.CW}×${p1.CH} cells)`);
  check(p1.mass.every((v, k) => v === p2.mass[k]), 'mass plan is deterministic');
  check(p1.stats.edgeContinuity > 0.8, `masses continue across map edges (${Math.round(p1.stats.edgeContinuity*100)}%)`);
  const small = Object.entries(p1.stats.medianPatchCells).filter(([n, v]) => n !== 'water' && v > 0 && v < 8);
  check(!small.length, 'no mass made of fragments below the minimum size');
}
const digest = res => res.squares.map(s => `${s.x},${s.y}:` + OG.hash32(...s.tiles)).join('|');

for (const [N, block] of [[36, 4], [36, 3]]){
  const base = { ...region, seed:12345, N, terraceBlock:block, window:{ x0:1, y0:1, w:3, h:3 } };
  const t0 = Date.now(); const res = OG.generate(base); const ms = Date.now() - t0;
  const res2 = OG.generate(base);
  console.log(`\n== N=${N}: ${res.squares.length} squares, ${res.contracts.length} contracts, ${ms} ms`);
  console.log(JSON.stringify(res.report, null, 1));
  for (const s of res.squares) if (s.log.length) console.log(`  square ${s.x},${s.y}: ${s.log.join('; ')}`);
  for (const k of res.contracts) console.log(`  contract ${k.key} pos ${k.pos} path ${k.path} verge ${k.verge} (${k.source})${k.notes.length ? ' — ' + [...new Set(k.notes)].join('; ') : ''}`);
  check(digest(res) === digest(res2), `N=${N}: same seed gives identical maps`);
  // window independence: the centre square must be identical when generated in a shifted window
  const shifted = OG.generate({ ...base, window:{ x0:2, y0:2, w:3, h:3 } });
  const a = res.squares.find(s => s.x === 2 && s.y === 2), b = shifted.squares.find(s => s.x === 2 && s.y === 2);
  check(a && b && OG.hash32(...a.tiles) === OG.hash32(...b.tiles), `N=${N}: centre square identical in a shifted window`);
  check(res.report.seamFailures.length === 0, `N=${N}: no seam failures`);
  check(res.report.reciprocityFailures.length === 0, `N=${N}: every connection has a return connection`);
  check(res.report.unreachable.length === 0, `N=${N}: every port and junction reachable`);
  check(res.report.components === 1, `N=${N}: window's map graph is connected`);
  check(res.report.traps === 0, `N=${N}: no ledge traps (everywhere reachable can get back)`);
  check(res.scenery.every(sc => sc.blocked), `N=${N} block ${block}: scenery maps are fully blocked (${res.scenery.length})`);
  check(res.report.hardFailures.length === 0, `N=${N} block ${block}: every square passes every relief check (${res.report.stairFlights} flights, ${res.report.flightsPer100}/100 walkable; retries ${res.report.retries.join(' ') || 'none'})${res.report.hardFailures.length ? '\n    ' + res.report.hardFailures.join('\n    ') : ''}`);
  // band rule: inside the 7-tile band, only straight approaches (path/verge/bridge) or base terrain — the band at
  // each port must be exactly the contract width on both sides
  for (const k of res.contracts){
    const A = res.squares.find(s => s.x === k.a.x && s.y === k.a.y), B = res.squares.find(s => s.x === k.b.x && s.y === k.b.y);
    if (!A || !B) continue;
    let same = true;
    for (let d = 0; d < OG.BAND; d++) for (let t = k.pos - k.lo - k.verge; t <= k.pos + k.hi + k.verge; t++){
      const ia = k.horiz ? t*N + (N - 1 - d) : (N - 1 - d)*N + t, ib = k.horiz ? t*N + d : d*N + t;
      const isWay = t => t === OG.TILE.PATH || t === OG.TILE.BRIDGE || t === OG.TILE.STAIRS || t === OG.TILE.SIDE_STAIRS;
      const pa = isWay(A.tiles[ia]), pb = isWay(B.tiles[ib]);
      if (pa !== pb) same = false;
    }
    check(same, `N=${N}: seam approach ${k.key} path tiles mirror exactly across the edge`);
  }
  // different seed → different result
  const other = OG.generate({ ...base, seed:999 });
  check(digest(other) !== digest(res), `N=${N}: a different seed gives a different realization`);

  const img = OG.toRGBA(res, { showSeams:true });
  fs.writeFileSync(path.join(outDir, `preview_${N}_${block}.rgba`), Buffer.from(img.data.buffer));
  fs.writeFileSync(path.join(outDir, `preview_${N}_${block}.json`), JSON.stringify({ width:img.width, height:img.height, report:res.report }, null, 1));
}
// replan step 1: the read-only audits (overworld/validate.js) — clean Emerald is clean, broken tiles are caught
{
  const V = require('./validate.js'); global.self = global; require('./tileModel.js'); require('./patternModel.js'); const M = global.OW_TILE_MODEL, P = global.OW_PATTERNS;
  const rules = ts => OG.adjRules(M, ts !== 'petalburg' && M.sets[ts] || null), ctx = { rules, patterns:P };
  const pe = process.env.PE || '/home/claude/ext/pe', lay = path.join(pe, 'data/layouts/layouts.json');
  if (fs.existsSync(lay)){                       // needs the pokeemerald-expansion checkout (as the model builders do)
    const l = JSON.parse(fs.readFileSync(lay)).layouts.find(x => x.id === 'LAYOUT_ROUTE101'), b = fs.readFileSync(path.join(pe, l.blockdata_filepath)), n = 18;
    const ids = new Int16Array(n*n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) ids[y*n + x] = b.readUInt16LE(2*(y*l.width + x)) & 0x3ff;
    const clean = V.auditMetatiles([{ x:0, y:0, N:n, ids, tileset:'petalburg' }], ctx).totals;
    check(clean.badPairs === 0 && clean.bad2 === 0 && clean.bad3 === 0, `audit: a piece of Route 101 has no problems (${clean.badPairs}/${clean.bad2}/${clean.bad3})`);
    const broken = Int16Array.from(ids); broken[9*n + 9] = 1023;          // a metatile id Emerald never puts there
    const t = V.auditMetatiles([{ x:0, y:0, N:n, ids:broken, tileset:'petalburg' }], ctx);
    check(t.totals.badPairs >= 2 && (t.maps[0].flags[9*n + 9] & V.FLAG.pair), `audit: a wrong metatile is caught by pairs, 2×2 and 3×3 (${t.totals.badPairs}/${t.totals.bad2}/${t.totals.bad3})`);
    const left = { x:0, y:0, N:n, ids, tileset:'petalburg' }, right = { x:1, y:0, N:n, ids:Int16Array.from(ids).fill(1023), tileset:'petalburg' };
    const seam = V.auditMetatiles([left, right], ctx).maps[0];
    check(seam.badPairs > 0 && seam.flags[n - 1] > 0 && !seam.flags[0], 'audit: pairs across a seam are checked from both maps');
  } else console.log('SKIP audit vs Emerald (no pokeemerald-expansion checkout)');
  const N = 12, G = new Uint8Array(N*N).fill(0); G[5*N + 5] = 6; G[5*N + 6] = 6;     // two cliff tiles alone on grass
  G[2*N + 2] = 8;                                                                      // stairs with grass both ends
  G[8*N + 8] = 8; G[7*N + 8] = 4; G[9*N + 8] = 4;                                       // stairs into trees: nowhere
  const lay2 = V.auditLayout([{ x:0, y:0, N, grid:G, tileset:'petalburg', role:'traverse' }]).totals;
  check(lay2['cliff stub'] === 1 && lay2['stairs to nowhere'] === 1, `audit: layout finds a cliff stub and stairs to nowhere (${JSON.stringify(lay2)})`);
}
// replan step 2: the plan check — the test region's plan passes; broken plans are caught
{
  const V = require('./validate.js');
  const inp = { ...region, seed:777, N:36, routes:[{ id:0, name:'Test route', squares:[...new Map((region.links || []).flatMap(l => [l.a, l.b]).map(q => [q.x + ',' + q.y, q])).values()] }] };
  const pm = OG.planMasses(inp), rp = OG.planRoutes(inp, pm), ctx = { tilesetOf:OG.squareTileset }, a = V.auditPlan(inp, pm, rp, ctx);
  check(a.ok, `plan check: the test region's plan passes (${JSON.stringify(a.totals)})`);
  const q = rp.squares.find(s => (s.portCells || []).length >= 2 && (s.path || []).length > 4), per = pm.per, cellAt = (cx, cy) => (q.y*per + cy)*pm.CW + q.x*per + cx;
  const bad = { ...pm, mass:Uint8Array.from(pm.mass), river:Uint8Array.from(pm.river) };
  for (let c = 2; c <= 6; c++) bad.mass[cellAt(c, 4)] = 1;                       // a row of forest through a town's core
  const t = V.auditPlan(inp, bad, { ...rp, towns:[{ name:'Testtown', squares:[{ x:q.x, y:q.y, cells:[] }] }] }, ctx);
  check(t.totals['town-footprint'] === 1, 'plan check: forest in a town core is caught');
  let far = -1; for (let i = 0; i < pm.CW*pm.CH && far < 0; i++){ const x = i % pm.CW, y = (i/pm.CW) | 0; if (x < 3 || y < 3 || x > pm.CW - 4 || y > pm.CH - 4) continue;
    let near = false; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++){ const j = (y + dy)*pm.CW + x + dx; if (pm.mass[j] === 4 || pm.river[j]) near = true; } if (!near) far = i; }
  bad.river[far] = 1; bad.mass[far] = 4;                                          // a lone river cell, far from water
  const r = V.auditPlan(inp, bad, rp, ctx); check(r.totals['river-ends'] >= 1, 'plan check: a river piece that reaches nothing is caught');
  const pc = q.path.filter(c => !(q.portCells || []).includes(c));                // cut the path in the middle
  const cut = V.auditPlan(inp, pm, { ...rp, squares:rp.squares.map(s => s === q ? { ...s, path:s.path.filter(c => c !== pc[pc.length >> 1]), trail:[] } : s) }, ctx);
  check(cut.totals['route-connected'] >= 1, 'plan check: a path that no longer joins its ports is caught');
}
console.log(failures.length ? `\n${failures.length} FAILED` : '\nALL PASSED');
process.exitCode = failures.length ? 1 : 0;
