/* Region Map Forge — overworld map generator (prototype "ow-proto-5").
 *
 * Turns region-map squares into walkable tile maps, one map per square, joined by seamless connections.
 * Design and decisions: the project's "Overworld Maps — Decisions Log" (claude/overworld-map-decisions.md).
 *
 * Stages:
 *   1. Base terrain for the whole window (plus a margin), keyed by global tile position, so the seam strips and
 *      corner blocks on both sides of every edge come from one region-level raster and always match.
 *      Each land cover class has a wall density (forest mostly trees with glades, grassland with scattered clumps,
 *      rocky land with outcrops), so most land stays open to explore.
 *   2. Water is structural: lakes/sea from the terrain grid and 2-tile river channels.
 *   3. Cellular automata (8 neighbours; wall opens below 4 wall neighbours, open walls at 5 or more; 3 passes).
 *   4. Relief (proto-6, object-first): cliffs only from real elevation plus a mountain boost; narrow plateaus merge
 *      away before cliffs are drawn; cliffs are 1 tile thick, 2–3 on rugged ground, continuous by construction.
 *      Per square, stair flights are placed as whole prefabs (set into a straight cliff, flanked, full depth, 2 tiles of
 *      landing at both ends) by a plateau graph: fewest flights joining the ports and junction, then extras. Ledges are
 *      a separate layer on flat ground, each run kept only if nothing gets trapped. Read-only checks per square; a
 *      square that fails is regenerated with a new attempt seed and simpler relief, never patched.
 *   5. Edge contracts: one per linked edge (port position, path width, verge width), shared by both squares.
 *   6. Paths: straight approaches through the 7-tile seam band; inside, a winding least-cost path through 1–3
 *      seeded waypoints drawn to interesting spots (water's edge, clearings, high ground); path + verge widths from
 *      local land cover (Option C); bridges over rivers; stairs where the path climbs a cliff.
 *   7. Validation: reachability that understands one-way ledges (every port reaches every other and back), A* repair
 *      through walls on one level, relief checks by structure ID, region-wide checks, and an off-path exploration share.
 *
 * Tiles are abstract classes (see TILE). Picking real metatiles comes in a later step.
 * Pure functions, no DOM: runs in the browser (window.OverworldGen) and in Node (module.exports) for tests.
 */
(function (root) {
'use strict';

const VERSION = 'ow-proto-7';
const BAND = 7;                                    // seam band depth in metatiles (pokeemerald MAP_OFFSET = 7)
const PAD = 8;                                     // raster margin around the window so results don't depend on it

// ----- Tile classes -----
const TILE = { OPEN:0, PATH:1, VERGE:2, TREE:3, ROCK:4, WATER:5, BRIDGE:6, CLIFF:7,
               LEDGE_S:8, LEDGE_E:9, LEDGE_W:10, STAIRS:11, SIDE_STAIRS:12, TALL_GRASS:13, LONG_GRASS:14, LEDGE_CORNER:15, ROCK_CLIMB:16 };
const NTILE = 17;
const WALKABLE = [1, 1, 1, 0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0];
const PASSABLE = [1, 1, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0];   // walkable, or crossable with Surf (water); Rock Climb walls need the move
const LEDGE_DIR = { [TILE.LEDGE_S]:[0, 1], [TILE.LEDGE_E]:[1, 0], [TILE.LEDGE_W]:[-1, 0] };
const isWall = t => t === TILE.TREE || t === TILE.ROCK;
const isCliffish = t => t === TILE.CLIFF || t === TILE.ROCK_CLIMB || t === TILE.LEDGE_S || t === TILE.LEDGE_E || t === TILE.LEDGE_W || t === TILE.LEDGE_CORNER;
const isPathish = t => t === TILE.PATH || t === TILE.BRIDGE || t === TILE.STAIRS || t === TILE.SIDE_STAIRS;
const FACE = { N:0, S:1, E:2, W:3, NONE:255 };    // direction a cliff faces (toward the lower side)

// ----- Land cover classes (0–9 are the Forge's C codes; 10–11 come from its terrain grid) -----
const CLS = { GRASS:0, FOREST:1, WETLAND:2, DESERT:3, SNOW:4, DRY:5, MANGROVE:6, TUNDRA:7, CROP:8, URBAN:9, ROCKY:10, WATER:11 };
const NCLS = 12;
// path / verge widths (Option C, decided 2026-11-25), path cost, wall density and wall type.
// Starting values (Claude's judgment); to tune in testing.
// grassMax: the most tall grass the class can carry (at high NDVI); ndviGuess: greenness assumed without NDVI data;
// natural: counts toward a "wild" square (no defined path).
const PROFILE = [
  { name:'grassland', path:6, verge:4, cost:1.0, wallFrac:0.10, wall:'TREE', grassMax:0.50, ndviGuess:0.55, natural:false },
  { name:'forest',    path:3, verge:1, cost:2.5, wallFrac:0.70, wall:'TREE', grassMax:0.15, ndviGuess:0.75, natural:true },
  { name:'wetland',   path:3, verge:1, cost:2.0, wallFrac:0.15, wall:'TREE', grassMax:0.60, ndviGuess:0.60, natural:true },
  { name:'desert',    path:5, verge:3, cost:1.3, wallFrac:0.10, wall:'ROCK', grassMax:0.05, ndviGuess:0.10, natural:true },
  { name:'snow',      path:4, verge:2, cost:1.5, wallFrac:0.12, wall:'ROCK', grassMax:0.00, ndviGuess:0.05, natural:true },
  { name:'shrubland', path:4, verge:2, cost:1.2, wallFrac:0.22, wall:'TREE', grassMax:0.35, ndviGuess:0.35, natural:false },
  { name:'mangrove',  path:3, verge:1, cost:3.0, wallFrac:0.65, wall:'TREE', grassMax:0.10, ndviGuess:0.70, natural:true },
  { name:'tundra',    path:5, verge:3, cost:1.2, wallFrac:0.12, wall:'ROCK', grassMax:0.25, ndviGuess:0.30, natural:true },
  { name:'cropland',  path:5, verge:3, cost:1.1, wallFrac:0.04, wall:'TREE', grassMax:0.30, ndviGuess:0.55, natural:false },
  { name:'built-up',  path:4, verge:1, cost:1.0, wallFrac:0.10, wall:'TREE', grassMax:0.10, ndviGuess:0.30, natural:false },
  { name:'rocky',     path:3, verge:1, cost:3.0, wallFrac:0.42, wall:'ROCK', grassMax:0.10, ndviGuess:0.20, natural:true },
  { name:'water',     path:3, verge:1, cost:Infinity, wallFrac:0, wall:null, grassMax:0, ndviGuess:0, natural:false }
];
const LIMITS = { pathMin:3, pathMax:6, vergeMin:1, vergeMax:4 };
const COST = { corner:25, roadFactor:0.3, slopeK:2, noiseM:1.5, noiseScale:4, turn:0.1, reuse:2, cliff:5, riverCrossing:8, surf:2, peak:12,
               repairWall:6, repairRiver:10 };
// Relief (proto-7). mtnBoost: extra levels on rugged ground (not from the contours); mtnShelves / shelfScale: a finer
// noise octave (amplitude in levels, scale in tiles) adds narrow shelves on rugged ground; morphLow / morphMtn: closing+opening radius in tiles (lowland
// plateaus at least 2r+1 wide; mountain shelves only lose 1-tile specks); straightShare: share of hills with straight
// sides (the rest are pyramids); faceLow / faceMtn: height of south faces and east/west sides (north rims are 1);
// ruggedMin: rugged share that switches to mountain mode and lifts the stair cap to 12; steepSlope: grade that counts
// as fully rugged. Starting values (Claude's judgment).
const RELIEF = { minStepM:12, stepDivisor:3, compress:1.5, noise:0.25, mtnBoost:2.5, mtnShelves:2, shelfScale:14, morphLow:4, morphMtn:2,
                 straightShare:0.5, faceLow:2, faceMtn:3, ruggedMin:0.4, steepSlope:0.3 };
const STAIRS = { per100:1, cap:8, capRugged:12, gap:4, minNew:8 };
// Rock Climb walls (owner, 2026-11-27: both roles): reward shelves reachable only by Rock Climb, and shortcuts beside
// a longer stair route. Per square at most `rewards` and `shortcuts`; a shortcut joins shelves `minHops`+ flights apart.
const ROCK_CLIMB = { rewards:2, shortcuts:1, shortcutChance:0.5, minHops:2, minShelf:8 };
const STAIR_WIDTH = { 1:1, 6:1, 2:1, 3:3, 9:3 };
// Ledges (Emerald's routes): ledge tiles per 100 walkable tiles by land cover; runs of 3+ tiles; turn chance; share
// allowed with no wall at either end.
const LEDGES = { density:{ 0:5, 8:5, 5:4, 10:5, 4:3, 7:3, 3:1.2, 2:1, 1:0.4, 6:0.3, 9:0 }, maxExtra:9, turnChance:0.4, openBothEnds:0.15, tries:300 };
// Retry ladder: each attempt gets a new seed; later ones simplify (fewer extra flights, fewer ledges). Shared edge
// contracts never change between attempts.
const ATTEMPTS = [{ name:'full', extras:1, ledges:1 }, { name:'full, new seed', extras:1, ledges:1 }, { name:'fewer extras', extras:0.5, ledges:0.5 },
                  { name:'essential crossings only', extras:0, ledges:0 },
                  { name:'simpler interior relief (radius 2)', extras:0.5, ledges:0.5, simplify:2 },
                  { name:'simpler interior relief (radius 4)', extras:0, ledges:0, simplify:4 },
                  { name:'simpler interior relief (radius 7)', extras:0, ledges:0, simplify:7 },
                  { name:'flat interior with lead-ins', extras:0, ledges:0.5, simplify:1, flat:true }];
// What a cliff run becomes, by the land cover on its high side (starting values; Claude's judgment): the chance a
// straight run carries a ledge, the chance it gets a flight of stairs, and the stairs' look (a palette, not new shapes).
const CROSSING = {
  [0]:{ ledge:0.55, stair:0.2, style:'stone' },  [8]:{ ledge:0.55, stair:0.2, style:'stone' },  [5]:{ ledge:0.4, stair:0.2, style:'stone' },
  [1]:{ ledge:0.25, stair:0.3, style:'dirt' },   [6]:{ ledge:0.2, stair:0.3, style:'dirt' },    [2]:{ ledge:0.3, stair:0.2, style:'dirt' },
  [3]:{ ledge:0.45, stair:0.2, style:'sand' },   [7]:{ ledge:0.35, stair:0.2, style:'snow' },   [4]:{ ledge:0.35, stair:0.2, style:'snow' },
  [10]:{ ledge:0.15, stair:0.35, style:'stone' }, [9]:{ ledge:0.2, stair:0.5, style:'stone' }
};
const STAIR_STYLES = ['none', 'stone', 'dirt', 'sand', 'snow'];
const WAYPOINTS = { min:1, max:3, candidates:48, spacing:6 };
const WILD = { naturalShare:0.6, path:2, verge:1, extraNoise:1.6, minWaypoints:2 };
const CONTENT = { offPathTarget:0.8, maxSpurs:8, minPocket:4, gapShare:0.5, loopChance:0.5, wildLoopChance:0.7,
                  pockets:[1, 3], pondsPerWetland:3, pondsPerOpen:0.8, thicketCap:0.2, thicketMinTree:0.85,
                  border:[2, 5] };
const HUMID_KG = new Set([1, 2, 3, 4, 9, 10, 15]);  // Köppen Af, Am, As, Aw, Cfa, Cfb, Cwa (Forge climate codes)
const FORGE_T = { SEA:0, LAND:1, HILL:2, MTN:3, PEAK:4 };

// ----- Hashing and seeds (never Math.random) -----
function hash32(...vals){
  let h = 0x811c9dc5 | 0;
  for (const v of vals){
    h = Math.imul(h ^ (v | 0), 0x01000193);
    h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  }
  return h >>> 0;
}
function strHash(s){ let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
const rand01 = (...vals) => hash32(...vals) / 4294967296;
function mulberry32(a){
  return function(){ a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
function makeSeeds(regionSeed, version){
  const sRegion = hash32(regionSeed >>> 0, strHash(version));
  return {
    region: sRegion,
    square: (x, y) => hash32(sRegion, strHash('square'), x, y),
    edge: (idA, idB) => hash32(sRegion, strHash('edge'), Math.min(idA, idB), Math.max(idA, idB)),
    layer: (name) => hash32(sRegion, strHash(name)),
    attempt: (sSquare, n) => hash32(sSquare, strHash('attempt'), n)
  };
}
// Smooth value noise (0–1) at a scale of `L` tiles, keyed by global tile position.
function smoothNoise(seed, gx, gy, L){
  const fx = gx / L, fy = gy / L, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
  const sx = tx*tx*(3 - 2*tx), sy = ty*ty*(3 - 2*ty);
  const a = rand01(seed, x0, y0), b = rand01(seed, x0 + 1, y0), c = rand01(seed, x0, y0 + 1), d = rand01(seed, x0 + 1, y0 + 1);
  return (a*(1 - sx) + b*sx)*(1 - sy) + (c*(1 - sx) + d*sx)*sy;
}

// ----- Binary heap -----
class MinHeap {
  constructor(){ this.k = []; this.p = []; this.seq = []; this.n = 0; this.c = 0; }
  get size(){ return this.n; }
  push(key, pri){
    let i = this.n++; this.k[i] = key; this.p[i] = pri; this.seq[i] = this.c++;
    while (i > 0){ const j = (i - 1) >> 1; if (this.less(j, i)) break; this.swap(i, j); i = j; }
  }
  pop(){
    const top = this.k[0]; this.n--;
    if (this.n > 0){ this.k[0] = this.k[this.n]; this.p[0] = this.p[this.n]; this.seq[0] = this.seq[this.n]; let i = 0;
      for (;;){ const l = 2*i + 1, r = l + 1; let m = i;
        if (l < this.n && this.less(l, m)) m = l; if (r < this.n && this.less(r, m)) m = r;
        if (m === i) break; this.swap(i, m); i = m; } }
    return top;
  }
  less(a, b){ return this.p[a] < this.p[b] || (this.p[a] === this.p[b] && this.seq[a] < this.seq[b]); }
  swap(a, b){ [this.k[a], this.k[b]] = [this.k[b], this.k[a]]; [this.p[a], this.p[b]] = [this.p[b], this.p[a]]; [this.seq[a], this.seq[b]] = [this.seq[b], this.seq[a]]; }
}

// ----- Input sampling -----
// The region data is a sub-grid (`sub` cells per square side). Each tile blends the four nearest sub-cells.
function makeSampler(inp){
  const SW = inp.gridW*inp.sub, SH = inp.gridH*inp.sub, N = inp.N;
  const subClass = new Uint8Array(SW*SH), peak = new Uint8Array(SW*SH), hillSub = new Uint8Array(SW*SH);
  const PSEUDO_ELEV = [0, 20, 150, 400, 700];      // used only when the region has no elevation data
  const elevSub = new Float32Array(SW*SH);
  for (let i = 0; i < SW*SH; i++){
    const t = inp.terrain[i];
    if (t === FORGE_T.SEA || (inp.lake && inp.lake[i])) subClass[i] = CLS.WATER;
    else if (t === FORGE_T.MTN || t === FORGE_T.PEAK) { subClass[i] = CLS.ROCKY; peak[i] = t === FORGE_T.PEAK ? 1 : 0; }
    else subClass[i] = Math.min(inp.cover ? inp.cover[i] : 0, 9);
    elevSub[i] = inp.elev ? (inp.elev[i] || 0) : PSEUDO_ELEV[t] || 0;
    if (t === FORGE_T.HILL) hillSub[i] = 1;
  }
  const clampS = (v, hi) => v < 0 ? 0 : v > hi ? hi : v;
  const weights = (gx, gy) => {                    // four sub-cells and their bilinear weights
    const u = (gx + 0.5)/N*inp.sub - 0.5, v = (gy + 0.5)/N*inp.sub - 0.5;
    const x0 = Math.floor(u), y0 = Math.floor(v), tx = u - x0, ty = v - y0, out = [];
    for (const [dx, dy, w] of [[0, 0, (1 - tx)*(1 - ty)], [1, 0, tx*(1 - ty)], [0, 1, (1 - tx)*ty], [1, 1, tx*ty]])
      out.push([clampS(y0 + dy, SH - 1)*SW + clampS(x0 + dx, SW - 1), w]);
    return out;
  };
  // terrace step height for the whole region: a quarter of the 75th-percentile relief inside a square
  const reliefs = [];
  for (let sy = 0; sy < inp.gridH; sy++) for (let sx = 0; sx < inp.gridW; sx++){
    let lo = Infinity, hi = -Infinity;
    for (let y = 0; y < inp.sub; y++) for (let x = 0; x < inp.sub; x++){
      const i = (sy*inp.sub + y)*SW + sx*inp.sub + x; if (subClass[i] === CLS.WATER) continue;
      lo = Math.min(lo, elevSub[i]); hi = Math.max(hi, elevSub[i]);
    }
    if (hi > lo) reliefs.push(hi - lo);
  }
  reliefs.sort((a, b) => a - b);
  const p75 = reliefs.length ? reliefs[Math.floor(reliefs.length*0.75)] : 0;
  const stepM = Math.max(RELIEF.minStepM, p75/RELIEF.stepDivisor);
  let elevMin = Infinity; for (let i = 0; i < SW*SH; i++) if (subClass[i] !== CLS.WATER) elevMin = Math.min(elevMin, elevSub[i]);
  if (!isFinite(elevMin)) elevMin = 0;
  // land-only elevation (water cells at the lowest land height) for slopes, so sea-floor depths never look like steep ground
  const elevLandSub = elevSub.map((e, i) => subClass[i] === CLS.WATER ? elevMin : e);
  return {
    SW, SH, subClass, peak, stepM, elevMin,
    shares(gx, gy){ const s = new Float64Array(NCLS); for (const [i, w] of weights(gx, gy)) s[subClass[i]] += w; return s; },
    elev(gx, gy){ let e = 0; for (const [i, w] of weights(gx, gy)) e += w*elevSub[i]; return e; },
    elevLand(gx, gy){ let e = 0; for (const [i, w] of weights(gx, gy)) e += w*elevLandSub[i]; return e; },
    sub:inp.sub, SW, SH,
    isWater(gx, gy){ const sx = Math.floor(gx/N*inp.sub), sy = Math.floor(gy/N*inp.sub);
      return sx >= 0 && sy >= 0 && sx < SW && sy < SH ? subClass[sy*SW + sx] === CLS.WATER : true; },
    hill(gx, gy){ let e = 0; for (const [i, w] of weights(gx, gy)) e += w*hillSub[i]; return e; },
    ndvi(gx, gy){ if (!inp.ndvi) return null; let v = 0, w = 0;
      for (const [i, wt] of weights(gx, gy)) if (inp.ndvi[i]){ v += wt*(inp.ndvi[i] - 1)/254; w += wt; }
      return w > 0.25 ? v/w : null; },
    climate(gx, gy){ if (!inp.climate) return 0; const sx = Math.floor(gx/N*inp.sub), sy = Math.floor(gy/N*inp.sub);
      return sx >= 0 && sy >= 0 && sx < SW && sy < SH ? inp.climate[sy*SW + sx] : 0; },
    isPeak(gx, gy){ const sx = Math.floor(gx/N*inp.sub), sy = Math.floor(gy/N*inp.sub);
      return sx >= 0 && sy >= 0 && sx < SW && sy < SH ? peak[sy*SW + sx] === 1 : false; }
  };
}
// Path and verge widths from cover shares (water ignored), before clamping.
function widthsFromShares(s){
  let land = 0, p = 0, v = 0;
  for (let c = 0; c < NCLS; c++){ if (c === CLS.WATER || !s[c]) continue; land += s[c]; p += s[c]*PROFILE[c].path; v += s[c]*PROFILE[c].verge; }
  if (land <= 0) return { p:LIMITS.pathMin, v:LIMITS.vergeMin };
  return { p:p/land, v:v/land };
}
const clampWidth = (p, v) => ({
  p:Math.min(LIMITS.pathMax, Math.max(LIMITS.pathMin, Math.round(p))),
  v:Math.min(LIMITS.vergeMax, Math.max(LIMITS.vergeMin, Math.round(v)))
});
function dominantLand(s){ let best = CLS.GRASS, bw = -1; for (let c = 0; c < NCLS; c++) if (c !== CLS.WATER && s[c] > bw){ bw = s[c]; best = c; } return best; }
const wallTile = c => PROFILE[c].wall === 'ROCK' ? TILE.ROCK : TILE.TREE;
const stairsFor = face => face === FACE.E || face === FACE.W ? TILE.SIDE_STAIRS : TILE.STAIRS;

// ----- Main entry -----
// inp: { seed, N, gridW, gridH, sub, terrain, cover, lake?, river?, elev?, kmPerSquare?, links:[{a:{x,y},b:{x,y}}],
//        active?:[{x,y}], roads?:[{w, pts:[{x,y}]}] (fractional square coords), window?:{x0,y0,w,h} }
function generate(inp){
  const N = inp.N, version = inp.version || VERSION, seeds = makeSeeds(inp.seed || 0, version);
  if (N - 2*BAND < LIMITS.pathMin) throw new Error(`Square size ${N} is too small for a ${BAND}-tile seam band`);
  const win = inp.window || { x0:0, y0:0, w:inp.gridW, h:inp.gridH };
  const sampler = makeSampler(inp);
  const sqId = (x, y) => y*inp.gridW + x;
  const inWin = (x, y) => x >= win.x0 && y >= win.y0 && x < win.x0 + win.w && y < win.y0 + win.h;
  const log = [`terrace step ${sampler.stepM.toFixed(0)} m`];

  // --- Topology: links (deduplicated, orthogonal only) and active squares ---
  const linkMap = new Map(), active = new Map();
  const addActive = (x, y) => { if (x >= 0 && y >= 0 && x < inp.gridW && y < inp.gridH) active.set(sqId(x, y), { x, y }); };
  for (const l of inp.links || []){
    const { a, b } = l; if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) !== 1) continue;
    const ia = sqId(a.x, a.y), ib = sqId(b.x, b.y), key = Math.min(ia, ib) + ':' + Math.max(ia, ib);
    if (!linkMap.has(key)) linkMap.set(key, { a:ia < ib ? a : b, b:ia < ib ? b : a });
    addActive(a.x, a.y); addActive(b.x, b.y);
  }
  for (const s of inp.active || []) addActive(s.x, s.y);
  const winSquares = [...active.values()].filter(s => inWin(s.x, s.y)).sort((p, q) => sqId(p.x, p.y) - sqId(q.x, q.y));

  // --- 1–4. Region-level raster (window + margin): base terrain, water, cellular automata, relief ---
  const RX0 = win.x0*N - PAD, RY0 = win.y0*N - PAD, RW = win.w*N + 2*PAD, RH = win.h*N + 2*PAD;
  const tiles = new Uint8Array(RW*RH), cls = new Uint8Array(RW*RH), river = new Uint8Array(RW*RH), water = new Uint8Array(RW*RH);
  const lev = new Int16Array(RW*RH), face = new Uint8Array(RW*RH).fill(FACE.NONE);
  const ri = (gx, gy) => (gy - RY0)*RW + (gx - RX0);
  const inR = (gx, gy) => gx >= RX0 && gy >= RY0 && gx < RX0 + RW && gy < RY0 + RH;
  const sBase = seeds.layer('base'), sBlob = seeds.layer('blob'), sWater = seeds.layer('water'), sWall = seeds.layer('wall');
  const sLev = seeds.layer('levels'), sLedge = seeds.layer('ledges'), sStair = seeds.layer('stairs');
  for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++){
    const gx = RX0 + x, gy = RY0 + y, s = sampler.shares(gx, gy), i = y*RW + x;
    if (s[CLS.WATER] > 0.5 + 0.3*(smoothNoise(sWater, gx, gy, 4) - 0.5)){ water[i] = 1; cls[i] = CLS.WATER; continue; }
    let land = 0; for (let c = 0; c < NCLS; c++) if (c !== CLS.WATER) land += s[c];
    const r = Math.min(0.999, Math.max(0, 0.65*smoothNoise(sBlob, gx, gy, 5) + 0.35*rand01(sBase, gx, gy)))*land;
    let acc = 0, pick = CLS.GRASS;
    for (let c = 0; c < NCLS; c++){ if (c === CLS.WATER) continue; acc += s[c]; if (r < acc){ pick = c; break; } }
    cls[i] = pick;
  }
  // rivers: 2-tile channels joining the centres of neighbouring river sub-cells (and running into lakes/sea)
  if (inp.river){
    const SW = sampler.SW, SH = sampler.SH, sub = inp.sub, cell = N/sub;
    const isRiv = (sx, sy) => sx >= 0 && sy >= 0 && sx < SW && sy < SH && inp.river[sy*SW + sx] && sampler.subClass[sy*SW + sx] !== CLS.WATER;
    const isWat = (sx, sy) => sx >= 0 && sy >= 0 && sx < SW && sy < SH && sampler.subClass[sy*SW + sx] === CLS.WATER;
    const ctr = v => Math.floor((v + 0.5)*cell);
    const mark = (gx, gy) => { for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++){ const x = gx + dx, y = gy + dy;
      if (inR(x, y)){ const i = ri(x, y); river[i] = 1; water[i] = 1; cls[i] = CLS.WATER; } } };
    const sx0 = Math.max(0, Math.floor(RX0/cell) - 1), sx1 = Math.min(SW - 1, Math.ceil((RX0 + RW)/cell) + 1);
    const sy0 = Math.max(0, Math.floor(RY0/cell) - 1), sy1 = Math.min(SH - 1, Math.ceil((RY0 + RH)/cell) + 1);
    for (let sy = sy0; sy <= sy1; sy++) for (let sx = sx0; sx <= sx1; sx++){
      if (!isRiv(sx, sy)) continue;
      let linked = 0;
      for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]){
        const nx = sx + dx, ny = sy + dy;
        if (!isRiv(nx, ny) && !isWat(nx, ny)) continue;
        linked++;
        if ((dx < 0 || dy < 0) && isRiv(nx, ny)) continue;      // draw each river–river link once
        const ax = ctr(sx), ay = ctr(sy), bx = ctr(nx), by = ctr(ny);
        if (ax === bx) for (let y = Math.min(ay, by); y <= Math.max(ay, by); y++) mark(ax, y);
        else for (let x = Math.min(ax, bx); x <= Math.max(ax, bx); x++) mark(x, ay);
      }
      for (const dx of [-1, 1]){                                 // diagonal steps: an L-shaped channel
        const nx = sx + dx, ny = sy + 1;
        if (!isRiv(nx, ny) || isRiv(nx, sy) || isRiv(sx, ny)) continue;
        linked++;
        const ax = ctr(sx), ay = ctr(sy), bx = ctr(nx), by = ctr(ny);
        for (let x = Math.min(ax, bx); x <= Math.max(ax, bx); x++) mark(x, ay);
        for (let y = Math.min(ay, by); y <= Math.max(ay, by); y++) mark(bx, y);
      }
      if (!linked){
        let up = false; for (const dx of [-1, 1]) if (isRiv(sx + dx, sy - 1) && !isRiv(sx + dx, sy) && !isRiv(sx, sy - 1)) up = true;
        if (!up) mark(ctr(sx), ctr(sy));                         // isolated river cell: a small pool
      }
    }
  }
  // water smoothing: one majority pass (5 of 9) on lake/sea water only; river channels stay as drawn
  { const copy = water.slice();
    for (let y = 1; y < RH - 1; y++) for (let x = 1; x < RW - 1; x++){
      const i = y*RW + x; if (river[i]) continue;
      let n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) n += copy[i + dy*RW + dx];
      const w = n >= 5 ? 1 : 0;
      if (w !== water[i]){ water[i] = w; cls[i] = w ? CLS.WATER : dominantLand(sampler.shares(RX0 + x, RY0 + y)); }
    } }
  // land tiles: each class has its own wall density; smooth noise keeps walls in clumps
  for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++){
    const i = y*RW + x; if (water[i]){ tiles[i] = TILE.WATER; continue; }
    const gx = RX0 + x, gy = RY0 + y, n = 0.75*smoothNoise(sWall, gx, gy, 3) + 0.25*rand01(sWall, gx, gy);
    tiles[i] = n < PROFILE[cls[i]].wallFrac ? wallTile(cls[i]) : TILE.OPEN;
  }
  // cellular automata on land only (walls vs open); water counts as open and is never changed
  for (let it = 0; it < 3; it++){
    const copy = tiles.slice();
    for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++){
      const i = y*RW + x; if (copy[i] === TILE.WATER) continue;
      let walls = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++){
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= RW || ny >= RH){ walls++; continue; }
        if (isWall(copy[ny*RW + nx])) walls++;
      }
      if (isWall(copy[i]) && walls < 4) tiles[i] = TILE.OPEN;
      else if (!isWall(copy[i]) && walls >= 5) tiles[i] = wallTile(cls[i]);
    }
  }
  // relief (proto-7): cliffs come only from real elevation, plus a mountain boost. Two modes, by ruggedness:
  //  · lowland — broad plateaus (narrower ones merge away), few cliffs;
  //  · mountain — more levels and narrow shelves (2–4 tiles), like Emerald's Routes 112, 114, 115.
  // Two hill shapes, both decided (2026-11-27): straight-sided hills (levels taken per B×B block) and pyramid hills
  // (levels per tile, so sides step inward going north). A smooth seeded mask mixes them across the region.
  // Face height (decided): south faces and east/west sides are `h` tiles (2, or 3 on the region's mountain levels);
  // north edges are a 1-tile rim. h depends only on the level of the high side, so a cliff keeps one height along
  // its whole length. All of this is computed on a grid with a wide margin, so it never depends on the window.
  const B = inp.terraceBlock === 3 ? 3 : 4, LM = 28;
  const EX0 = RX0 - LM, EY0 = RY0 - LM, EW = RW + 2*LM, EH = RH + 2*LM;
  const sMtn = seeds.layer('mountain'), sShape = seeds.layer('hillShape'), sShelf = seeds.layer('shelves');
  const mpt = (inp.kmPerSquare || 1)*1000/N;
  const ruggedParts = (gx, gy) => {
    const s = sampler.shares(gx, gy), cls3 = s[CLS.ROCKY] + s[CLS.SNOW] + s[CLS.TUNDRA] + sampler.hill(gx, gy);
    const ex = sampler.elevLand(gx + 2, gy) - sampler.elevLand(gx - 2, gy), ey = sampler.elevLand(gx, gy + 2) - sampler.elevLand(gx, gy - 2);
    const slope = Math.hypot(ex, ey)/(4*mpt);
    return [Math.min(1, cls3), Math.min(1, slope/RELIEF.steepSlope)];
  };
  const rugged = (gx, gy) => { const [a, b] = ruggedParts(gx, gy); return Math.max(a, b); };   // 0–1: rugged cover/terrain, or steep real ground
  // continuous height in level units: log-compressed elevation, mountain boost, and more levels on rugged ground
  const heightAt = (gx, gy) => {
    const R = rugged(gx, gy);
    const e = sampler.elev(gx, gy) + RELIEF.noise*sampler.stepM*(2*smoothNoise(sLev, gx, gy, 7) - 1);
    const d = Math.max(0, (e - sampler.elevMin)/sampler.stepM);
    const base = RELIEF.compress*Math.log2(1 + d/RELIEF.compress) + RELIEF.mtnBoost*R*smoothNoise(sMtn, gx, gy, 10);
    // mountain shelves: a finer noise octave adds extra contour rings on rugged ground (never a multiplier on absolute
    // height, which would turn changes in ruggedness into walls)
    const m = Math.max(0, Math.min(1, (R - RELIEF.ruggedMin)/0.3));
    return { h:base + m*RELIEF.mtnShelves*smoothNoise(sShelf, gx, gy, RELIEF.shelfScale), mtn:R >= RELIEF.ruggedMin };
  };
  let elev2 = new Int16Array(EW*EH); const mtnMask = new Uint8Array(EW*EH);
  const blockH = new Map();
  for (let y = 0; y < EH; y++) for (let x = 0; x < EW; x++){
    const gx = EX0 + x, gy = EY0 + y;
    const straight = smoothNoise(sShape, gx, gy, 24) < RELIEF.straightShare;
    let hv;
    if (straight){ const bx = Math.floor(gx/B), by = Math.floor(gy/B), key = bx + ',' + by;
      if (!blockH.has(key)) blockH.set(key, heightAt(bx*B + B/2, by*B + B/2)); hv = blockH.get(key); }
    else hv = heightAt(gx, gy);
    elev2[y*EW + x] = Math.floor(hv.h); mtnMask[y*EW + x] = hv.mtn ? 1 : 0;
  }
  // grey-scale closing then opening; radius by mode (lowland: broad plateaus; mountain: only 1-tile specks go)
  const morph = (src, useMax) => { const out = new Int16Array(EW*EH);
    for (let y = 0; y < EH; y++) for (let x = 0; x < EW; x++){
      const r = mtnMask[y*EW + x] ? RELIEF.morphMtn : RELIEF.morphLow;
      let v = useMax ? -32768 : 32767;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++){
        const xx = Math.min(EW - 1, Math.max(0, x + dx)), yy = Math.min(EH - 1, Math.max(0, y + dy)), w = src[yy*EW + xx];
        v = useMax ? Math.max(v, w) : Math.min(v, w); }
      out[y*EW + x] = v; }
    return out; };
  elev2 = morph(morph(elev2, true), false);
  elev2 = morph(morph(elev2, false), true);
  for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++) lev[y*RW + x] = elev2[(y + LM)*EW + x + LM];
  // the region's mountain levels: the median level of rugged land (whole region, so the same for every window)
  const mtnLevel = (() => {
    const SN = N/sampler.sub, vals = []; let land = 0;
    for (let sy = 0; sy < sampler.SH; sy++) for (let sx = 0; sx < sampler.SW; sx++){
      const gx = (sx + 0.5)*SN, gy = (sy + 0.5)*SN; if (sampler.isWater(gx, gy)) continue; land++;
      const hv = heightAt(gx, gy); if (hv.mtn) vals.push(Math.floor(hv.h)); }
    if (vals.length < 0.1*land || !vals.length) return Infinity;
    vals.sort((a, b) => a - b); return vals[vals.length >> 1];
  })();
  const faceH = L => L >= mtnLevel ? RELIEF.faceMtn : RELIEF.faceLow;
  const baseTiles = tiles.slice();
  const depth = new Uint8Array(RW*RH), corner = new Uint8Array(RW*RH);
  const FD = [[FACE.S, 0, 1], [FACE.E, 1, 0], [FACE.W, -1, 0], [FACE.N, 0, -1]];
  // A land tile is cliff when lower land lies within its face box: h tiles south, east and west, 1 tile north. It
  // faces the one straight direction with lower land within reach; two directions, or only diagonal lower land, make
  // it a corner piece (never stairs, never a flank). depth = how far the lower land is along the face.
  const computeCliffs = () => {
    tiles.set(baseTiles); face.fill(FACE.NONE); depth.fill(0); corner.fill(0);
    const lower = (x, y, L) => { if (x < 0 || y < 0 || x >= RW || y >= RH) return false; const j = y*RW + x; return !water[j] && lev[j] < L; };
    for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++){
      const i = y*RW + x; if (water[i]) continue;
      const L = lev[i], h = faceH(L);
      let any = false;
      for (let dy = -1; dy <= h && !any; dy++) for (let dx = -h; dx <= h; dx++) if (lower(x + dx, y + dy, L)){ any = true; break; }
      if (!any) continue;
      tiles[i] = TILE.CLIFF;
      let nf = 0, f = FACE.NONE, k0 = 0;
      for (const [fc, dx, dy] of FD){
        const reach = fc === FACE.N ? 1 : h;
        for (let k = 1; k <= reach; k++){ const nx = x + dx*k, ny = y + dy*k; if (nx < 0 || ny < 0 || nx >= RW || ny >= RH) break;
          const j = ny*RW + nx; if (water[j]) break;
          if (lev[j] < L){ nf++; f = fc; k0 = k; break; } }
      }
      if (nf === 1){ face[i] = f; depth[i] = k0; } else corner[i] = 1;
    }
  };
  computeCliffs();
  const globalCorner = corner;
  const baseWater = (gx, gy) => water[ri(gx, gy)];

  // --- Wild squares: no real road through them, not a town, and mostly natural cover → no defined path ---
  const townSet = new Set((inp.townSquares || []).map(q => sqId(q.x, q.y)));
  const roadInSquare = (x, y) => (inp.roads || []).some(road => road.pts.some((p0, k) => {
    const p1 = road.pts[Math.min(k + 1, road.pts.length - 1)], steps = Math.max(1, Math.ceil(Math.hypot(p1.x - p0.x, p1.y - p0.y)*8));
    for (let s2 = 0; s2 <= steps; s2++){ const fx = p0.x + (p1.x - p0.x)*s2/steps, fy = p0.y + (p1.y - p0.y)*s2/steps;
      if (fx >= x && fx < x + 1 && fy >= y && fy < y + 1) return true; }
    return false; }));
  const wildSet = new Set();
  for (const s of active.values()){
    if (townSet.has(sqId(s.x, s.y)) || roadInSquare(s.x, s.y)) continue;
    let nat = 0, land = 0;
    for (let y = 0; y < inp.sub; y++) for (let x = 0; x < inp.sub; x++){
      const c = sampler.subClass[(s.y*inp.sub + y)*sampler.SW + s.x*inp.sub + x]; if (c === CLS.WATER) continue;
      land++; if (PROFILE[c].natural) nat++; }
    if (land && nat/land >= WILD.naturalShare) wildSet.add(sqId(s.x, s.y));
  }

  // --- 5. Edge contracts ---
  const rng = (s) => mulberry32(s);
  const contracts = [];
  const contractOf = new Map();                    // `${sqId}:${side}` → contract; side 0=E 1=W 2=S 3=N
  const sideWidth = (x, y, side) => {              // widths from the seam-band strip on this square's side of the edge
    const acc = new Float64Array(NCLS);
    for (let d = 0; d < BAND; d += 2) for (let t = 0; t < N; t += 2){
      const lx = side === 0 ? N - 1 - d : side === 1 ? d : t, ly = side === 2 ? N - 1 - d : side === 3 ? d : t;
      const s = sampler.shares(x*N + lx, y*N + ly); for (let c = 0; c < NCLS; c++) acc[c] += s[c];
    }
    const w = widthsFromShares(acc); return clampWidth(w.p, w.v);
  };
  for (const [key, l] of [...linkMap.entries()].sort((p, q) => p[0] < q[0] ? -1 : 1)){
    const a = l.a, b = l.b, horiz = a.y === b.y;           // horiz: a is west of b (shared vertical edge)
    if (!inWin(a.x, a.y) && !inWin(b.x, b.y)) continue;
    const sideA = horiz ? 0 : 2, sideB = horiz ? 1 : 3;
    const wa = sideWidth(a.x, a.y, sideA), wb = sideWidth(b.x, b.y, sideB);
    const wildEdge = wildSet.has(sqId(a.x, a.y)) && wildSet.has(sqId(b.x, b.y));
    let p = wildEdge ? WILD.path : Math.min(wa.p, wb.p), v = wildEdge ? WILD.verge : Math.min(wa.v, wb.v);
    const notes = wildEdge ? ['wild on both sides: a narrow natural trail'] : [];
    while (p + 2*v > N - 2*BAND){                          // keep the corridor out of the corner blocks
      if (v > LIMITS.vergeMin) v--; else if (p > LIMITS.pathMin) p--; else break;
      notes.push('narrowed to fit between corner blocks');
    }
    if (p + 2*v > N - 2*BAND) v = 0;
    const lo = (p - 1) >> 1, hi = p - 1 - lo;                // path tiles: [c - lo, c + hi]
    const cMin = BAND + v + lo, cMax = N - 1 - BAND - v - hi;
    let c = null, source = 'seeded';
    const edgeX = horiz ? b.x : null, edgeY = horiz ? null : b.y;
    for (const road of (inp.roads || [])){
      const pts = road.pts;
      for (let k = 0; k < pts.length - 1; k++){
        const p0 = pts[k], p1 = pts[k + 1];
        let t, along;
        if (horiz){ if ((p0.x - edgeX)*(p1.x - edgeX) > 0 || p0.x === p1.x) continue; t = (edgeX - p0.x)/(p1.x - p0.x); along = p0.y + t*(p1.y - p0.y) - a.y; }
        else { if ((p0.y - edgeY)*(p1.y - edgeY) > 0 || p0.y === p1.y) continue; t = (edgeY - p0.y)/(p1.y - p0.y); along = p0.x + t*(p1.x - p0.x) - a.x; }
        if (t < 0 || t > 1 || along < 0 || along >= 1) continue;
        const cand = Math.floor(along*N), score = (road.w || 1)*100 - Math.abs(cand - N/2);
        if (c === null || score > c.score) c = { pos:cand, score };
      }
    }
    if (c !== null){ c = c.pos; source = 'road'; }
    else { const r = rng(seeds.edge(sqId(a.x, a.y), sqId(b.x, b.y))); c = Math.round(N/2 - 0.5 + (r() + r() - 1)*(cMax - cMin)/2*0.6); }
    let clamped = Math.min(cMax, Math.max(cMin, c));
    if (clamped !== c) notes.push(`port moved ${c} → ${clamped} to stay clear of corners`);
    const approachCells = (pos, fn) => {
      for (const [sq, side] of [[a, sideA], [b, sideB]]) for (let d = 0; d <= BAND; d++) for (let t = pos - lo; t <= pos + hi; t++){
        const lx = side === 0 ? N - 1 - d : side === 1 ? d : t, ly = side === 2 ? N - 1 - d : side === 3 ? d : t;
        const gx = sq.x*N + lx, gy = sq.y*N + ly; if (inR(gx, gy) && fn(ri(gx, gy))) return true;
      }
      return false;
    };
    // an approach stays on one level: slide to dry land with no cliff across it (road ports only a little)
    const lakeAt = pos => approachCells(pos, i => (water[i] && !river[i]) || tiles[i] === TILE.CLIFF);
    if (lakeAt(clamped)){
      for (let off = 1; off <= (source === 'road' ? 3 : cMax - cMin); off++){
        const cand = [clamped - off, clamped + off].find(q => q >= cMin && q <= cMax && !lakeAt(q));
        if (cand !== undefined){ notes.push(`port moved ${clamped} → ${cand} to keep the approach on dry land and on one level`); clamped = cand; break; }
      }
    }
    let lo2 = lo, hi2 = hi;
    const bridge = approachCells(clamped, i => river[i] === 1), otherWater = approachCells(clamped, i => water[i] && !river[i]);
    if (bridge && p !== 3 && !wildEdge){ p = 3; lo2 = 1; hi2 = 1; notes.push('river in the approach: path narrowed to the 3-wide bridge'); }
    if (otherWater) notes.push('lake or sea water in the approach (crossed by Surf)');
    const k = { id:contracts.length, key, a, b, horiz, pos:clamped, lo:lo2, hi:hi2, path:p, verge:v, source, notes, bridge, wild:wildEdge };
    contracts.push(k);
    contractOf.set(sqId(a.x, a.y) + ':' + sideA, k); contractOf.set(sqId(b.x, b.y) + ':' + sideB, k);
  }
  // approaches stay on one level: where a cliff still crosses a port's approach (both sides, path + verge + a margin,
  // through the seam band and a few tiles past it), that rectangle takes its most common level and cliffs are redrawn.
  // Region-level and position-keyed, so both sides of the seam agree.
  // Approaches near the same corner can overlap, so overlapping rectangles are levelled together as one group.
  let flattened = 0;
  const rects = contracts.map(k => {
    const sideA = k.horiz ? 0 : 2, sideB = k.horiz ? 1 : 3, m = k.verge + 3, cells = [];
    for (const [sq, side] of [[k.a, sideA], [k.b, sideB]]) for (let d = 0; d <= BAND + 4; d++) for (let t = k.pos - k.lo - m; t <= k.pos + k.hi + m; t++){
      if (t < 0 || t >= N) continue;
      const lx = side === 0 ? N - 1 - d : side === 1 ? d : t, ly = side === 2 ? N - 1 - d : side === 3 ? d : t;
      const gx = sq.x*N + lx, gy = sq.y*N + ly; if (inR(gx, gy)) cells.push(ri(gx, gy)); }
    return { k, cells, set:new Set(cells) }; });
  const grp = rects.map((_, i) => i), gf = a => { while (grp[a] !== a) a = grp[a] = grp[grp[a]]; return a; };
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++)
    if (rects[i].cells.some(c => rects[j].set.has(c))) grp[gf(i)] = gf(j);
  for (let pass = 0; pass < 3; pass++){
    let changed = false;
    const groups = new Map(); rects.forEach((r, i) => { const g = gf(i); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(r); });
    for (const rs of groups.values()){
      const cells = [...new Set(rs.flatMap(r => r.cells))];
      if (!cells.some(i => tiles[i] === TILE.CLIFF)) continue;
      const cnt = new Map(); for (const i of cells) if (!water[i]) cnt.set(lev[i], (cnt.get(lev[i]) || 0) + 1);
      let best = null; for (const [v, n] of cnt) if (!best || n > best[1] || (n === best[1] && v < best[0])) best = [v, n];
      if (!best) continue;
      for (const i of cells) lev[i] = best[0];
      for (const r of rs) if (!r.k.notes.includes('approach levelled (a cliff crossed it)')) r.k.notes.push('approach levelled (a cliff crossed it)');
      flattened++; changed = true;
    }
    if (!changed) break;
    computeCliffs();
  }

  // --- 6. Per-square paths ---
  const roadTilesFor = (sx, sy) => {
    const set = new Set();
    for (const road of (inp.roads || [])){
      const pts = road.pts;
      for (let k = 0; k < pts.length - 1; k++){
        const p0 = pts[k], p1 = pts[k + 1], steps = Math.max(1, Math.ceil(Math.hypot(p1.x - p0.x, p1.y - p0.y)*N*2));
        for (let s = 0; s <= steps; s++){
          const lx = Math.floor((p0.x + (p1.x - p0.x)*s/steps - sx)*N), ly = Math.floor((p0.y + (p1.y - p0.y)*s/steps - sy)*N);
          if (lx >= 0 && ly >= 0 && lx < N && ly < N) set.add(ly*N + lx);
        }
      }
    }
    return set;
  };
  // --- Borders (B), corners (D) and scenery maps (C) ---
  // B: each map's border block (the pattern the engine repeats wherever no map is connected) suits the square:
  // water for mostly-water squares, rock for rocky/dry/cold ones, trees otherwise.
  const borderType = (x, y) => {
    let w = 0, rock = 0, n = 0;
    for (let yy = 0; yy < inp.sub; yy++) for (let xx = 0; xx < inp.sub; xx++){
      const sxx = x*inp.sub + xx, syy = y*inp.sub + yy; if (sxx < 0 || syy < 0 || sxx >= sampler.SW || syy >= sampler.SH) continue;
      const c = sampler.subClass[syy*sampler.SW + sxx]; n++;
      if (c === CLS.WATER) w++; else if (c === CLS.ROCKY || c === CLS.DESERT || c === CLS.SNOW || c === CLS.TUNDRA) rock++; }
    return n && w/n > 0.5 ? 'water' : n && rock/Math.max(1, n - w) > 0.4 ? 'rock' : 'trees';
  };
  const borderOf = new Map(); const btype = (x, y) => { const k = sqId(x, y); if (!borderOf.has(k)) borderOf.set(k, borderType(x, y)); return borderOf.get(k); };
  // D: the corner between four squares is filled with one filler, chosen from the squares around it
  const cornerFiller = (cx, cy) => { const v = [[cx - 1, cy - 1], [cx, cy - 1], [cx - 1, cy], [cx, cy]]
      .filter(([x, y]) => x >= 0 && y >= 0 && x < inp.gridW && y < inp.gridH).map(([x, y]) => btype(x, y));
    return v.filter(t => t === 'rock').length > v.filter(t => t === 'trees').length ? 'rock' : 'trees'; };
  // C: where a river or a cliff runs off a square through an edge with no connected map, the empty neighbour becomes an
  // unenterable scenery map (every tile blocked), connected for looks only, so the feature visibly continues
  const sceneryEdges = new Map();                   // neighbour sqId → [{ from, side }]
  for (const sq of winSquares){
    for (let side = 0; side < 4; side++){
      if (contractOf.get(sqId(sq.x, sq.y) + ':' + side)) continue;
      const nx = sq.x + [1, -1, 0, 0][side], ny = sq.y + [0, 0, 1, -1][side];
      if (nx < 0 || ny < 0 || nx >= inp.gridW || ny >= inp.gridH || active.has(sqId(nx, ny)) || !inWin(nx, ny)) continue;
      let rivers = 0, cliffs = 0;
      for (let t = 0; t < N; t++){
        const lx = side === 0 ? N - 1 : side === 1 ? 0 : t, ly = side === 2 ? N - 1 : side === 3 ? 0 : t, i = ri(sq.x*N + lx, sq.y*N + ly);
        if (river[i]) rivers++; if (isCliffish(tiles[i]) || tiles[i] === TILE.STAIRS || tiles[i] === TILE.SIDE_STAIRS) cliffs++;
      }
      if (rivers >= 1 || cliffs >= 2){ const k = sqId(nx, ny); if (!sceneryEdges.has(k)) sceneryEdges.set(k, []);
        sceneryEdges.get(k).push({ from:{ x:sq.x, y:sq.y }, side, why:rivers ? 'river' : 'cliff' }); }
    }
  }
  const scenery = [];
  for (const [k, list] of [...sceneryEdges.entries()].sort((p, q) => p[0] - q[0])){
    const x = k % inp.gridW, y = Math.floor(k/inp.gridW), T = new Uint8Array(N*N), K = new Uint8Array(N*N), Lv = new Int16Array(N*N);
    for (let ly = 0; ly < N; ly++) for (let lx = 0; lx < N; lx++){ const i = ri(x*N + lx, y*N + ly), j = ly*N + lx; T[j] = tiles[i]; K[j] = cls[i]; Lv[j] = lev[i]; }
    scenery.push({ x, y, N, tiles:T, cls:K, level:Lv, blocked:true, border:btype(x, y), seenFrom:list.map(e => `${e.from.x},${e.from.y} (${e.why})`) });
  }

  const results = [];
  const sBorder = seeds.layer('border'), sRag = seeds.layer('ragged'), sGrass = seeds.layer('grass'), sGrass2 = seeds.layer('grass2');
  // tall grass share at a tile: NDVI (or a per-class guess) scaled into the class's maximum; position-keyed placement
  const grassAt = (gx, gy, c) => {
    const nd = sampler.ndvi(gx, gy), ndvi = nd === null ? PROFILE[c].ndviGuess : nd;
    const share = Math.min(1, Math.max(0, (ndvi - 0.2)/0.5))*PROFILE[c].grassMax;
    // smooth noise bunches near 0.5; stretching it ×2.2 makes the covered fraction match `share` (checked: 0.2 → 17%, 0.35 → 36%)
    const n = Math.min(1, Math.max(0, (smoothNoise(sGrass, gx, gy, 4) - 0.5)*2.2 + 0.5));
    return 0.7*n + 0.3*rand01(sGrass2, gx, gy) < share;
  };
  const squareRugged = (x, y) => { let r = 0, n = 0;
    for (let ly = 2; ly < N; ly += 4) for (let lx = 2; lx < N; lx += 4){ r += rugged(x*N + lx, y*N + ly); n++; } return r/n; };
  const buildSquare = (sq, attempt) => {
    const sx = sq.x, sy = sq.y, id = sqId(sx, sy), sLog = [], wild = wildSet.has(id);
    const T = new Uint8Array(N*N), K = new Uint8Array(N*N), L = new Int16Array(N*N), F = new Uint8Array(N*N), RV = new Uint8Array(N*N), D = new Uint8Array(N*N);
    const protectedMask = new Uint8Array(N*N), trail = new Uint8Array(N*N);   // trail: the main route (path tiles, or natural ground in wild squares)
    for (let ly = 0; ly < N; ly++) for (let lx = 0; lx < N; lx++){
      const i = ri(sx*N + lx, sy*N + ly), j = ly*N + lx;
      T[j] = tiles[i]; K[j] = cls[i]; L[j] = lev[i]; F[j] = face[i]; RV[j] = river[i]; D[j] = depth[i];
    }
    const inBand = (lx, ly) => lx < BAND || ly < BAND || lx >= N - BAND || ly >= N - BAND;
    const corner = new Uint8Array(N*N);
    for (let ly = 0; ly < N; ly++) for (let lx = 0; lx < N; lx++) corner[ly*N + lx] = globalCorner[ri(sx*N + lx, sy*N + ly)];
    // later retries simplify the relief inside the square: levels more than 3 tiles inside the seam band get a
    // closing + opening of the given radius, and cliffs are redrawn inside the band by the same face rules. The band
    // and the 3-tile ring next to it keep their levels, so the band's cliffs (and the seams) never change.
    const simplifyR = ATTEMPTS[Math.min(attempt, ATTEMPTS.length - 1)].simplify || 0;
    if (simplifyR){
      const inner = (x, y) => x >= BAND + 3 && y >= BAND + 3 && x < N - BAND - 3 && y < N - BAND - 3;
      const wl = j => RV[j] || baseWater(sx*N + j % N, sy*N + ((j/N) | 0));
      const filt = (src, useMax) => { const out = src.slice();
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++){ if (!inner(x, y)) continue; let v = useMax ? -32768 : 32767;
          for (let dy = -simplifyR; dy <= simplifyR; dy++) for (let dx = -simplifyR; dx <= simplifyR; dx++){
            const xx = Math.min(N - 1, Math.max(0, x + dx)), yy = Math.min(N - 1, Math.max(0, y + dy)), w = src[yy*N + xx];
            v = useMax ? Math.max(v, w) : Math.min(v, w); }
          out[y*N + x] = v; }
        return out; };
      let L2 = filt(filt(L, true), false); L2 = filt(filt(L2, false), true); L.set(L2);
      if (ATTEMPTS[Math.min(attempt, ATTEMPTS.length - 1)].flat){
        // last resort: the inner area takes one level; a lead-in in front of each port keeps that port's level, so each
        // level change is one straight cliff across the end of a lead-in, wide enough for a flight with both landings
        const leads = [];
        for (let side = 0; side < 4; side++){ const k = contractOf.get(id + ':' + side); if (!k) continue;
          const cell = (d, t) => side <= 1 ? [side === 0 ? N - 1 - d : d, t] : [t, side === 2 ? N - 1 - d : d];
          const [gx0, gy0] = cell(BAND, k.pos); leads.push({ side, k, cell, lv:L[gy0*N + gx0] }); }
        const Lstar = leads.length ? leads[0].lv : L[(N >> 1)*N + (N >> 1)];
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (inner(x, y) && !wl(y*N + x)) L[y*N + x] = Lstar;
        for (const ld of leads){ const m = ld.k.verge + 3;
          for (let d = BAND + 3; d <= BAND + 10; d++) for (let t = ld.k.pos - ld.k.lo - m; t <= ld.k.pos + ld.k.hi + m; t++){
            if (t < 0 || t >= N) continue; const [x, y] = ld.cell(d, t); if (inner(x, y) && !wl(y*N + x)) L[y*N + x] = ld.lv; } }
      }
      for (let y = BAND; y < N - BAND; y++) for (let x = BAND; x < N - BAND; x++){
        const j = y*N + x, gi = ri(sx*N + x, sy*N + y); if (wl(j)) continue;
        T[j] = baseTiles[gi]; F[j] = FACE.NONE; D[j] = 0; corner[j] = 0;
        const Lj = L[j], h = faceH(Lj), lower = (xx, yy) => { if (xx < 0 || yy < 0 || xx >= N || yy >= N) return false; const k = yy*N + xx; return !wl(k) && L[k] < Lj; };
        let any = false;
        for (let dy = -1; dy <= h && !any; dy++) for (let dx = -h; dx <= h; dx++) if (lower(x + dx, y + dy)){ any = true; break; }
        if (!any) continue;
        T[j] = TILE.CLIFF; let nf = 0, f = FACE.NONE, k0 = 0;
        for (const [fc, dx, dy] of FD){ const reach = fc === FACE.N ? 1 : h;
          for (let k = 1; k <= reach; k++){ const nx = x + dx*k, ny = y + dy*k; if (nx < 0 || ny < 0 || nx >= N || ny >= N || wl(ny*N + nx)) break;
            if (L[ny*N + nx] < Lj){ nf++; f = fc; k0 = k; break; } } }
        if (nf === 1){ F[j] = f; D[j] = k0; } else corner[j] = 1;
      }
      sLog.push(ATTEMPTS[Math.min(attempt, ATTEMPTS.length - 1)].flat ? 'interior flattened, with a lead-in at each port' : `relief simplified inside the square (radius ${simplifyR})`);
    }
    const wallFor = i => (K[i] === CLS.DESERT || K[i] === CLS.TUNDRA || K[i] === CLS.SNOW || K[i] === CLS.ROCKY) ? TILE.ROCK : TILE.TREE;
    const border = btype(sx, sy), borderWall = border === 'trees' ? TILE.TREE : TILE.ROCK;
    const sceneryLinks = [];
    const ports = [];
    for (let side = 0; side < 4; side++){
      const k = contractOf.get(id + ':' + side);
      const cell = (d, t) => side <= 1 ? { lx:side === 0 ? N - 1 - d : d, ly:t } : { lx:t, ly:side === 2 ? N - 1 - d : d };
      if (!k){                                     // unlinked edge: a wavy 2–5-tile border in the square's border filler
        const nx = sx + [1, -1, 0, 0][side], ny = sy + [0, 0, 1, -1][side];
        if (sceneryEdges.has(sqId(nx, ny)) && sceneryEdges.get(sqId(nx, ny)).some(e => e.from.x === sx && e.from.y === sy))
          sceneryLinks.push({ direction:['right', 'left', 'down', 'up'][side], to:{ x:nx, y:ny }, offset:0, scenery:true });
        for (let t = 0; t < N; t++){
          const along = side <= 1 ? sy*N + t : sx*N + t, line = side === 0 ? sx + 1 : side === 1 ? sx : side === 2 ? sy + 1 : sy;
          const th = CONTENT.border[0] + Math.floor((CONTENT.border[1] - CONTENT.border[0] + 0.999)*smoothNoise(hash32(sBorder, line, side <= 1 ? 1 : 2), along, 0, 5));
          for (let d = 0; d < th; d++){ const { lx, ly } = cell(d, t), i = ly*N + lx;
            if (T[i] === TILE.WATER){ if (RV[i]) T[i] = TILE.ROCK; }          // rocks in the river: nothing leaves this way
            else if (T[i] !== TILE.CLIFF) T[i] = borderWall; }                   // cliffs run on through the border to the map edge
        }
        continue;
      }
      for (let d = 0; d <= BAND; d++){
        // the path stays straight and exact (it must match the neighbour); the verge edge is ragged
        const gx0 = cell(d, 0), rag = k => Math.round(1.6*(smoothNoise(sRag, sx*N + gx0.lx + d*7, sy*N + gx0.ly + k*13, 3) - 0.5));
        const vL = Math.max(0, k.verge + rag(1)), vR = Math.max(0, k.verge + rag(2));
        for (let a = k.pos - k.lo - vL; a <= k.pos + k.hi + vR; a++){
          if (a < 0 || a >= N) continue;
          const { lx, ly } = cell(d, a), i = ly*N + lx, isPath = a >= k.pos - k.lo && a <= k.pos + k.hi;
          if (T[i] === TILE.WATER){ if (isPath && a >= k.pos - 1 && a <= k.pos + 1 && RV[i]) { T[i] = TILE.BRIDGE; trail[i] = 1; } }
          else if (T[i] === TILE.CLIFF){ /* approaches are levelled region-wide; a leftover cliff is reported by the checks */ }
          else if (isPath){ T[i] = k.wild ? TILE.OPEN : TILE.PATH; trail[i] = 1; }
          else T[i] = TILE.VERGE;
          if (d < BAND) protectedMask[i] = 1;
        }
      }
      ports.push({ side, contract:k.id, pos:k.pos, path:k.path, verge:k.verge, gate:cell(BAND, k.pos), edgeTile:cell(0, k.pos),
                   neighbour:k.a.x === sx && k.a.y === sy ? k.b : k.a });
    }
    for (let i = 0; i < N*N; i++) if (inBand(i % N, (i/N) | 0)) protectedMask[i] = 1;
    // D: corner tips (the diagonal neighbour is never drawn by the engine) blend into one shared filler
    for (const [cx, cy] of [[sx, sy], [sx + 1, sy], [sx, sy + 1], [sx + 1, sy + 1]]){
      const fill = cornerFiller(cx, cy) === 'rock' ? TILE.ROCK : TILE.TREE, px = cx*N, py = cy*N;
      for (let ly = 0; ly < N; ly++) for (let lx = 0; lx < N; lx++){
        const gx = sx*N + lx, gy = sy*N + ly, d = Math.hypot(gx + 0.5 - px, gy + 0.5 - py);
        if (d > 3 + 1.5*smoothNoise(sBorder, gx, gy, 3)) continue;
        const i = ly*N + lx; if (T[i] === TILE.WATER){ if (RV[i]) T[i] = TILE.ROCK; } else if (T[i] !== TILE.CLIFF) T[i] = fill;   // cliffs run on through
      }
    }

    const sSq = attempt ? seeds.attempt(seeds.square(sx, sy), attempt) : seeds.square(sx, sy), sNoise = hash32(sSq, strHash('noise')), sWay = hash32(sSq, strHash('waypoints'));
    const rSq = mulberry32(hash32(sSq, strHash('content')));
    const roadTiles = roadTilesFor(sx, sy);
    const used = new Uint8Array(N*N);
    const tileCost = (lx, ly) => {
      const i = ly*N + lx, gx = sx*N + lx, gy = sy*N + ly;
      if (T[i] === TILE.WATER) return RV[i] ? COST.riverCrossing : COST.surf;
      let c = PROFILE[K[i]].cost;
      if (sampler.isPeak(gx, gy)) c = COST.peak;
      if (isWall(T[i])) c += 1;
      if (isCliffish(T[i])) return Infinity;      // cliffs are crossed only by placed flights
      const ex = sampler.elev(gx + 1, gy) - sampler.elev(gx - 1, gy), ey = sampler.elev(gx, gy + 1) - sampler.elev(gx, gy - 1);
      const slope = Math.min(1, Math.hypot(ex, ey)/(2*mpt)/0.3);
      c *= (1 + COST.slopeK*slope)*(1 + COST.noiseM*(wild ? WILD.extraNoise : 1)*smoothNoise(sNoise, gx, gy, COST.noiseScale));
      if (roadTiles.has(i)) c *= COST.roadFactor;
      if (used[i]) c *= 1 + COST.reuse;
      return c;
    };
    const lo = BAND, hi = N - 1 - BAND;
    const inInterior = (lx, ly) => lx >= lo && ly >= lo && lx <= hi && ly <= hi;
    const astar = (from, to, costFn) => {
      const NS = N*N*5, g = new Float64Array(NS).fill(Infinity), prev = new Int32Array(NS).fill(-1), closed = new Uint8Array(NS);
      const heap = new MinHeap(), s0 = (from.ly*N + from.lx)*5 + 4; g[s0] = 0; heap.push(s0, 0);
      const goal = to.ly*N + to.lx; let end = -1;
      while (heap.size){
        const s = heap.pop(); if (closed[s]) continue; closed[s] = 1;
        const cell = (s/5) | 0, dir = s % 5; if (cell === goal){ end = s; break; }
        const x = cell % N, y = (cell/N) | 0;
        for (let nd = 0; nd < 4; nd++){
          const nx = x + [1, -1, 0, 0][nd], ny = y + [0, 0, 1, -1][nd];
          if (!inInterior(nx, ny)) continue;
          let c = costFn(nx, ny); if (!isFinite(c)) continue;
          if (dir !== 4 && dir !== nd) c += COST.turn;
          const ns = (ny*N + nx)*5 + nd, ng = g[s] + c;
          if (ng < g[ns]){ g[ns] = ng; prev[ns] = s; heap.push(ns, ng + 0.5*(Math.abs(nx - to.lx) + Math.abs(ny - to.ly))); }
        }
      }
      if (end < 0) return null;
      const out = []; for (let s = end; s !== -1; s = prev[s]){ const cell = (s/5) | 0; out.push({ lx:cell % N, ly:(cell/N) | 0 }); }
      const pts = out.reverse(); return pts.filter((p, i) => i === 0 || p.lx !== pts[i - 1].lx || p.ly !== pts[i - 1].ly);
    };
    const interest = (lx, ly) => {
      const i = ly*N + lx; if (!WALKABLE[T[i]]) return -Infinity;
      let waterNear = 0, open = 0, higher = 0;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++){
        const x = lx + dx, y = ly + dy; if (x < 0 || y < 0 || x >= N || y >= N) continue; const j = y*N + x;
        if (T[j] === TILE.WATER) waterNear = 1; else if (WALKABLE[T[j]]) open++;
        if (L[j] > L[i]) higher++;
      }
      return 0.8*waterNear + open/49 + (higher === 0 ? 0.4 : 0);
    };
    const pickWaypoints = (A, B, legSeed) => {
      const r = mulberry32(legSeed), lo2 = wild ? WILD.minWaypoints : WAYPOINTS.min;
      const want = lo2 + Math.floor(r()*(WAYPOINTS.max - lo2 + 1));
      const count = roadTiles.size ? Math.min(1, want) : want;      // real roads already shape the route
      const dx = B.lx - A.lx, dy = B.ly - A.ly, len = Math.hypot(dx, dy) || 1, cands = [];
      for (let k2 = 0; k2 < WAYPOINTS.candidates; k2++){
        const lx = lo + Math.floor(r()*(hi - lo + 1)), ly = lo + Math.floor(r()*(hi - lo + 1)), sc = interest(lx, ly);
        if (!isFinite(sc)) continue;
        const off = Math.abs((lx - A.lx)*dy - (ly - A.ly)*dx)/len, t = ((lx - A.lx)*dx + (ly - A.ly)*dy)/(len*len);
        if (t < 0.1 || t > 0.9) continue;
        cands.push({ lx, ly, t, score:sc + Math.min(off, 8)/8 + 0.3*r() });
      }
      cands.sort((p, q) => q.score - p.score);
      const chosen = [];
      for (const c2 of cands){ if (chosen.length >= count) break;
        if (chosen.every(o => Math.abs(o.lx - c2.lx) + Math.abs(o.ly - c2.ly) >= WAYPOINTS.spacing)) chosen.push(c2); }
      return chosen.sort((p, q) => p.t - q.t);
    };
    const routeVia = (A, B, legSeed) => {
      const stops = [A, ...pickWaypoints(A, B, legSeed), B], pts = [];
      for (let k2 = 0; k2 < stops.length - 1; k2++){
        const seg = astar(stops[k2], stops[k2 + 1], tileCost); if (!seg) return null;
        for (const q of seg) used[q.ly*N + q.lx] = 1;
        pts.push(...(k2 ? seg.slice(1) : seg));
      }
      return { pts, waypoints:stops.length - 2 };
    };
    let junction = null, junctionSource = null;
    if (ports.length >= 3 || ports.length === 1){
      const gates = ports.map(p => p.gate);
      const cx = Math.round(gates.reduce((s, g) => s + g.lx, 0)/gates.length), cy = Math.round(gates.reduce((s, g) => s + g.ly, 0)/gates.length);
      junction = ports.length === 1 ? { lx:Math.round(N/2), ly:Math.round(N/2) } : { lx:cx, ly:cy };
      junctionSource = ports.length === 1 ? 'dead end (square centre)' : 'centroid of gates';
      if (ports.length >= 3 && roadTiles.size){
        const counts = new Map();
        for (const road of (inp.roads || [])){ const seen = new Set();
          for (let k2 = 0; k2 < road.pts.length - 1; k2++){ const p0 = road.pts[k2], p1 = road.pts[k2 + 1], steps = Math.max(1, Math.ceil(Math.hypot(p1.x - p0.x, p1.y - p0.y)*N*2));
            for (let s = 0; s <= steps; s++){ const lx = Math.floor((p0.x + (p1.x - p0.x)*s/steps - sx)*N), ly = Math.floor((p0.y + (p1.y - p0.y)*s/steps - sy)*N);
              if (inInterior(lx, ly)) seen.add(ly*N + lx); } }
          for (const t of seen) counts.set(t, (counts.get(t) || 0) + 1); }
        let best = null;
        for (const [t, n] of counts) if (n >= 2){ const lx = t % N, ly = (t/N) | 0, d = Math.abs(lx - cx) + Math.abs(ly - cy);
          if (!best || d < best.d || (d === best.d && t < best.t)) best = { t, d, lx, ly }; }
        if (best){ junction = { lx:best.lx, ly:best.ly }; junctionSource = 'road intersection'; }
      }
      junction.lx = Math.min(hi, Math.max(lo, junction.lx)); junction.ly = Math.min(hi, Math.max(lo, junction.ly));
      // the junction must stand on ground (not a cliff or water): nearest interior ground tile
      if (T[junction.ly*N + junction.lx] === TILE.CLIFF || T[junction.ly*N + junction.lx] === TILE.WATER){
        let best = null;
        for (let y = lo; y <= hi; y++) for (let x = lo; x <= hi; x++){ const t = T[y*N + x]; if (t === TILE.CLIFF || t === TILE.WATER) continue;
          const d = Math.abs(x - junction.lx) + Math.abs(y - junction.ly); if (!best || d < best.d) best = { d, x, y }; }
        if (best){ junction = { lx:best.x, ly:best.y }; junctionSource += ', moved off a cliff or water'; }
      }
    }

    // --- Relief objects: stair flights (proto-6) ---
    // A flight is one prefab: straight, on a straight cliff segment, set into the cliff with cliff on both flanks for every
    // row, the full depth of the cliff, and 2 clear tiles of ground straight out at both ends (its landings). Nothing is
    // ever patched: a flight is placed whole or not at all, and every tile it uses is claimed in the reservation grid.
    // A plateau graph picks the fewest flights that join everything the route needs, then extras by what they add, up to
    // 1 flight per 100 walkable tiles (cap 8, or 12 on rugged ground).
    const RES = new Uint8Array(N*N);                 // 0 free · 1 stair · 2 landing · 3 ledge
    const flightList = [];
    const plan = ATTEMPTS[Math.min(attempt, ATTEMPTS.length - 1)];
    const isLand = i => T[i] !== TILE.WATER && T[i] !== TILE.CLIFF && !LEDGE_DIR[T[i]] && T[i] !== TILE.LEDGE_CORNER;
    // plateaus: interior ground at one level; water joins whatever it touches (Surf)
    const pid = new Int32Array(N*N).fill(-1), pSize = [];
    for (let i0 = 0; i0 < N*N; i0++){
      const x0 = i0 % N, y0 = (i0/N) | 0;
      if (pid[i0] >= 0 || !inInterior(x0, y0) || T[i0] === TILE.CLIFF) continue;
      const id = pSize.length, q = [i0]; pid[i0] = id; let n = 0;
      while (q.length){ const c = q.pop(), x = c % N, y = (c/N) | 0; if (T[c] !== TILE.WATER) n++;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const nx = x + dx, ny = y + dy; if (!inInterior(nx, ny)) continue;
          const ni = ny*N + nx; if (pid[ni] >= 0 || T[ni] === TILE.CLIFF) continue;
          if (T[c] === TILE.WATER || T[ni] === TILE.WATER || L[ni] === L[c]){ pid[ni] = id; q.push(ni); } } }
      pSize.push(n);
    }
    const widthFor = c => STAIR_WIDTH[c] || 2;
    const FV = { [FACE.S]:[0, 1], [FACE.N]:[0, -1], [FACE.E]:[1, 0], [FACE.W]:[-1, 0] };
    const cands = [];
    const at = (x, y) => (x >= 0 && y >= 0 && x < N && y < N) ? y*N + x : -1;
    for (let y = lo; y <= hi; y++) for (let x = lo; x <= hi; x++){
      const e = y*N + x; if (T[e] !== TILE.CLIFF || F[e] === FACE.NONE || D[e] !== 1) continue;   // an edge tile of a straight face
      const f = F[e], [dx, dy] = FV[f], ax = dy ? 1 : 0, ay = dy ? 0 : 1;   // dx,dy: downhill · ax,ay: along the cliff
      const wl = widthFor(K[e]);
      for (let w = wl; w >= 1; w--){
        const cols = []; let ok = true, dep = -1;
        for (let u = 0; u < w && ok; u++){
          const cx = x + ax*u, cy = y + ay*u, c0 = at(cx, cy);
          if (c0 < 0 || T[c0] !== TILE.CLIFF || F[c0] !== f || D[c0] !== 1){ ok = false; break; }
          const col = [c0]; let k = 1;
          while (true){ const j = at(cx - dx*k, cy - dy*k); if (j < 0 || T[j] !== TILE.CLIFF || F[j] !== f) break; col.push(j); k++; }
          if (dep < 0) dep = col.length; else if (col.length !== dep){ ok = false; break; }
          if (dep > 6){ ok = false; break; }
          cols.push({ cx, cy, col });
        }
        if (!ok) continue;
        const tilesF = cols.flatMap(c => c.col), land = [];
        // flanks: straight cliff of the same face beside every row (never a corner, never the end of a segment)
        for (const u of [-1, w]) for (let r = 0; r < dep && ok; r++){
          const j = at(x + ax*u - dx*r, y + ay*u - dy*r); if (j < 0 || T[j] !== TILE.CLIFF || F[j] !== f || corner[j]) ok = false; }
        if (!ok) continue;
        let lowLev = null, highLev = null;
        for (const c of cols) for (const [sgn, base] of [[1, 0], [-1, dep - 1]]){
          for (let k = 1; k <= 2 && ok; k++){
            const lx = c.cx + sgn*dx*(sgn > 0 ? k : base + k), ly = c.cy + sgn*dy*(sgn > 0 ? k : base + k), j = at(lx, ly);
            if (j < 0 || !inInterior(lx, ly) || !isLand(j) || RES[j] === 1){ ok = false; break; }
            if (sgn > 0){ if (lowLev === null) lowLev = L[j]; else if (L[j] !== lowLev) ok = false; }
            else { if (highLev === null) highLev = L[j]; else if (L[j] !== highLev) ok = false; }
            land.push(j);
          }
        }
        if (!ok || highLev <= lowLev || tilesF.some(j => !inInterior(j % N, (j/N) | 0))) continue;
        const lowP = pid[at(x + dx, y + dy)], highP = pid[at(x - dx*dep, y - dy*dep)];
        if (lowP < 0 || highP < 0 || lowP === highP) continue;
        cands.push({ f, w, dep, tiles:tilesF, land, lowP, highP, x, y, cls:K[e], preferred:w === wl });
      }
    }
    // spacing: no other flight within `gap` tiles (Emerald: median 8 tiles apart). The knight's-move rule (gap 1) is the
    // hard minimum; a required crossing falls back to it only when no well-spaced site exists.
    const fits = (c, gap = STAIRS.gap) => c.tiles.every(j => RES[j] === 0) && c.land.every(j => RES[j] !== 1) &&
      c.tiles.every(j => { const x = j % N, y = (j/N) | 0;
        for (let dy = -gap; dy <= gap; dy++) for (let dx = -gap; dx <= gap; dx++){ const k = at(x + dx, y + dy); if (k >= 0 && RES[k] === 1) return false; }
        return true; }) &&
      c.land.every(j => { const x = j % N, y = (j/N) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const k = at(x + dx, y + dy); if (k >= 0 && RES[k] === 1 && !c.tiles.includes(k)) return false; }
        return true; });
    const uf = pSize.map((_, i) => i), ufFind = a => { while (uf[a] !== a){ uf[a] = uf[uf[a]]; a = uf[a]; } return a; };
    const place = c => { const id = flightList.length;
      for (const j of c.tiles){ RES[j] = 1; T[j] = stairsFor(c.f); }
      for (const j of c.land){ if (!RES[j]) RES[j] = 2; if (isWall(T[j])) T[j] = TILE.OPEN; }
      uf[ufFind(c.lowP)] = ufFind(c.highP);
      flightList.push({ id, face:c.f, width:c.w, depth:c.dep, tiles:c.tiles, land:c.land, x:c.x, y:c.y, lowP:c.lowP, highP:c.highP,
                        style:(CROSSING[c.cls] || { style:'stone' }).style, why:c.why }); };
    const rSt = mulberry32(hash32(sSq, strHash('stairs')));
    const reqP = [...new Set(ports.map(p => pid[p.gate.ly*N + p.gate.lx]).concat(junction ? [pid[junction.ly*N + junction.lx]] : []))].filter(p => p >= 0);
    const planIssues = [];
    // 1. required: join the plateaus of every port (and the junction) with the fewest flights (BFS over plateaus)
    for (let guard = 0; guard < 20; guard++){
      const root = reqP.length ? ufFind(reqP[0]) : -1;
      const missing = reqP.filter(p => ufFind(p) !== root); if (!missing.length) break;
      const adj = new Map();
      for (const c of cands){ if (!fits(c, 1)) continue; const a = ufFind(c.lowP), b = ufFind(c.highP); if (a === b) continue;
        for (const [p, q] of [[a, b], [b, a]]){ if (!adj.has(p)) adj.set(p, []); adj.get(p).push([q, c]); } }
      const prev = new Map([[root, null]]), queue = [root]; let goal = -1;
      const wanted = new Set(missing.map(ufFind));
      while (queue.length && goal < 0){ const p = queue.shift();
        for (const [q, c] of (adj.get(p) || [])) if (!prev.has(q)){ prev.set(q, [p, c]); if (wanted.has(q)){ goal = q; break; } queue.push(q); } }
      if (goal < 0){ planIssues.push(`PLAN: no stair site joins the plateau of a port or the junction`); break; }
      const steps = []; for (let q = goal; prev.get(q); q = prev.get(q)[0]) steps.push(prev.get(q));
      for (const [p, cFirst] of steps.reverse()){
        // among all fitting sites between these two plateau groups, prefer the land-cover width, then a seeded pick
        const a = ufFind(cFirst.lowP), b = ufFind(cFirst.highP);
        const near = cands.filter(c => fits(c, 1) && ((ufFind(c.lowP) === a && ufFind(c.highP) === b) || (ufFind(c.lowP) === b && ufFind(c.highP) === a)));
        const spaced = near.filter(c => fits(c)), opts = spaced.length ? spaced : near;
        const pref = opts.filter(c => c.preferred), pool = pref.length ? pref : opts;
        const c = pool[Math.floor(rSt()*pool.length)] || cFirst; c.why = 'required'; place(c);
      }
    }
    sLog.push(`stair sites: ${cands.length} (${cands.filter(fits).length} still free)`);
    // 2. extras, scored by what they add: a new plateau to explore (more for a bigger one), else a loop
    let walkable = 0; for (let i = 0; i < N*N; i++) if (T[i] !== TILE.WATER && T[i] !== TILE.CLIFF && !isWall(T[i])) walkable++;
    const ruggedVal = squareRugged(sx, sy), ruggedSq = ruggedVal >= RELIEF.ruggedMin;
    const target = Math.min(ruggedSq ? STAIRS.capRugged : STAIRS.cap, Math.round(walkable*STAIRS.per100/100)*plan.extras);
    for (let guard = 0; flightList.length < target && guard < 40; guard++){
      const root = reqP.length ? ufFind(reqP[0]) : -1;
      let best = null, bestS = -Infinity;
      for (const c of cands){ if (!fits(c)) continue;
        // an extra flight must open something new: one end on ground the player can already reach, the other not
        const a = ufFind(c.lowP), b = ufFind(c.highP); if ((a === root) === (b === root)) continue;
        const other = a === root ? c.highP : c.lowP; if (pSize[other] < STAIRS.minNew) continue;
        let s = 2 + Math.min(1, pSize[other]/150) - (c.preferred ? 0 : 0.3);
        for (const fl of flightList) if (Math.abs(fl.x - c.x) + Math.abs(fl.y - c.y) < 5) s -= 0.4;   // spread them out
        s += 0.5*rSt();
        if (s > bestS){ bestS = s; best = c; } }
      if (!best || bestS < 0) break;
      best.why = 'extra'; place(best);
    }
    // 3. Rock Climb walls: the same prefab geometry on a south or north face (a straight climb), tiles = ROCK_CLIMB.
    //    reward: opens a shelf nothing else reaches · shortcut: joins two reachable shelves that are 2+ flights apart.
    const climbList = [];
    const hops = (from, to) => {                      // flights between two plateau groups over placed flights only
      const adj = new Map(); for (const fl of flightList){ const a = fl.lowP, b = fl.highP;
        for (const [p, q] of [[a, b], [b, a]]){ if (!adj.has(p)) adj.set(p, []); adj.get(p).push(q); } }
      const dist = new Map([[from, 0]]), q = [from];
      while (q.length){ const p = q.shift(); if (p === to) return dist.get(p); for (const r of adj.get(p) || []) if (!dist.has(r)){ dist.set(r, dist.get(p) + 1); q.push(r); } }
      return Infinity; };
    const climbable = cands.filter(c => (c.f === FACE.S || c.f === FACE.N) && c.w <= 2 && fits(c));
    const rootNow = () => reqP.length ? ufFind(reqP[0]) : -1;
    for (let n = 0; n < ROCK_CLIMB.rewards; n++){
      const root = rootNow(), opts = climbable.filter(c => fits(c) && ((ufFind(c.lowP) === root) !== (ufFind(c.highP) === root)) &&
        pSize[ufFind(c.lowP) === root ? c.highP : c.lowP] >= ROCK_CLIMB.minShelf && !climbList.some(k => k.lowP === c.lowP || k.highP === c.highP));
      if (!opts.length) break;
      const c = opts[Math.floor(rSt()*opts.length)]; c.why = 'Rock Climb (reward)';
      for (const j of c.tiles){ RES[j] = 1; T[j] = TILE.ROCK_CLIMB; }
      for (const j of c.land){ if (!RES[j]) RES[j] = 2; if (isWall(T[j])) T[j] = TILE.OPEN; }
      climbList.push(c);
    }
    for (let n = 0; n < ROCK_CLIMB.shortcuts; n++){
      if (rSt() >= ROCK_CLIMB.shortcutChance) break;
      const root = rootNow(), opts = climbable.filter(c => fits(c) && ufFind(c.lowP) === root && ufFind(c.highP) === root && hops(c.lowP, c.highP) >= ROCK_CLIMB.minHops);
      if (!opts.length) break;
      const c = opts[Math.floor(rSt()*opts.length)]; c.why = 'Rock Climb (shortcut)';
      for (const j of c.tiles){ RES[j] = 1; T[j] = TILE.ROCK_CLIMB; }
      for (const j of c.land){ if (!RES[j]) RES[j] = 2; if (isWall(T[j])) T[j] = TILE.OPEN; }
      climbList.push(c);
    }
    for (const c of climbList) flightList.push({ id:flightList.length, face:c.f, width:c.w, depth:c.dep, tiles:c.tiles, land:c.land, x:c.x, y:c.y,
                                                 style:'rock climb', why:c.why, climb:true, lowP:c.lowP, highP:c.highP });
    const legs = [];
    if (ports.length === 2){ const r = routeVia(ports[0].gate, ports[1].gate, hash32(sWay, 0)); legs.push({ ends:[0, 1], pts:r && r.pts, waypoints:r ? r.waypoints : 0 }); }
    else if (junction) ports.forEach((p, k2) => { const r = routeVia(p.gate, junction, hash32(sWay, k2 + 1));
      legs.push({ ends:[k2, null], pts:r && r.pts, waypoints:r ? r.waypoints : 0 }); });
    const failedLegs = legs.filter(l => !l.pts);
    if (failedLegs.length) sLog.push(`${failedLegs.length} path leg(s) found no route; repair will handle it`);

    // carving with round stamps: path (or natural ground in wild squares), stairs on cliffs, bridges on rivers,
    // and a ragged verge that clears walls around it. kind: 'main' (the route), 'side' (spurs, loops: natural ground)
    const carveDisc = (cx, cy, p, v, kind) => {
      const off = p % 2 ? 0 : 0.5, rp = (p - 1)/2 + 0.35, reach = Math.ceil(rp + v + 1);
      for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++){
        const x = cx + dx, y = cy + dy; if (!inInterior(x, y)) continue;
        const i = y*N + x, d = Math.hypot(dx - off, dy - off);
        const jitter = 1.4*(smoothNoise(sRag, sx*N + x, sy*N + y, 3) - 0.5);
        const inPath = d <= rp, inVerge = !inPath && v > 0 && d <= rp + v + jitter;
        if (!inPath && !inVerge) continue;
        if (T[i] === TILE.WATER){ if (inPath && d <= 1.5 && RV[i]){ T[i] = TILE.BRIDGE; if (kind === 'main') trail[i] = 1; } continue; }
        if (T[i] === TILE.BRIDGE || T[i] === TILE.STAIRS || T[i] === TILE.SIDE_STAIRS){ if (inPath && kind === 'main') trail[i] = 1; continue; }
        if (isCliffish(T[i])) continue;              // stamps never touch cliffs; only placed flights cross them
        if (inPath){
          if (kind === 'main'){ T[i] = wild ? TILE.OPEN : TILE.PATH; trail[i] = 1; }
          else if (!isPathish(T[i]) && !trail[i]) T[i] = TILE.OPEN;
        } else if (!isPathish(T[i]) && !trail[i]) T[i] = kind === 'main' ? TILE.VERGE : (isWall(T[i]) ? TILE.OPEN : T[i]);
      }
    };
    let waypointCount = 0;
    const mainPts = [];
    for (const leg of legs){
      if (!leg.pts) continue;
      waypointCount += leg.waypoints;
      const pts = leg.pts, n = pts.length; mainPts.push(pts);
      const raw = pts.map(q => widthsFromShares(sampler.shares(sx*N + q.lx, sy*N + q.ly)));
      const sm = raw.map((_, i) => { let p = 0, v = 0, c = 0;
        for (let j = Math.max(0, i - 3); j <= Math.min(n - 1, i + 3); j++){ p += raw[j].p; v += raw[j].v; c++; } return { p:p/c, v:v/c }; });
      const startK = ports[leg.ends[0]], endK = leg.ends[1] !== null ? ports[leg.ends[1]] : null;
      pts.forEach((q, i) => {
        let { p, v } = sm[i];
        const blend = (k2, dist) => { if (k2 && dist < 7){ const u = dist/7; p = k2.path*(1 - u) + p*u; v = k2.verge*(1 - u) + v*u; } };
        blend(startK, i); blend(endK, n - 1 - i);
        if (wild){ carveDisc(q.lx, q.ly, WILD.path, WILD.verge, 'main'); return; }
        const w = clampWidth(p, v); carveDisc(q.lx, q.ly, w.p, w.v, 'main');
      });
    }
    // soften the verge's outer edge: lone wall notches open up, verge tiles boxed in by walls grow back
    { const copy = T.slice();
      for (let y = lo; y <= hi; y++) for (let x = lo; x <= hi; x++){
        const i = y*N + x; if (trail[i] || isPathish(copy[i])) continue;
        let walls = 0, verge = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++){ if (!dx && !dy) continue; const t = copy[(y + dy)*N + x + dx];
          if (isWall(t)) walls++; else if (t === TILE.VERGE) verge++; }
        if (isWall(copy[i]) && verge >= 4 && walls <= 3) T[i] = TILE.VERGE;
        else if (copy[i] === TILE.VERGE && walls >= 6) T[i] = wallFor(i);
      } }

    // --- Off-path content ---
    const content = { thicketTiles:0, ponds:0, pockets:[], spurs:{ gap:0, trail:0 }, loops:0 };
    const interiorArea = (hi - lo + 1)**2;
    // jungle thickets: dense humid forest becomes 2×2 trees with single walkable gaps (period 3), in 8×8 chunks
    for (let cy = lo; cy <= hi; cy += 8) for (let cx = lo; cx <= hi; cx += 8){
      const gx = sx*N + cx + 4, gy = sy*N + cy + 4, sh = sampler.shares(gx, gy), kg = sampler.climate(gx, gy);
      if (inp.climate && !HUMID_KG.has(kg)) continue;
      const chance = Math.min(1, Math.max(0, (sh[CLS.FOREST] + sh[CLS.MANGROVE] - CONTENT.thicketMinTree)/(1 - CONTENT.thicketMinTree)));
      if (!(rSq() < chance) || content.thicketTiles > CONTENT.thicketCap*interiorArea) continue;
      for (let y = cy; y < Math.min(hi + 1, cy + 8); y++) for (let x = cx; x < Math.min(hi + 1, cx + 8); x++){
        const i = y*N + x; if (T[i] !== TILE.TREE || trail[i]) continue;
        const gx2 = sx*N + x, gy2 = sy*N + y;
        if (gx2 % 3 === 2 || gy2 % 3 === 2){ T[i] = TILE.OPEN; content.thicketTiles++; }
      }
    }
    // ponds: small water in wetland and open land, away from the route
    { let wet = 0, open = 0; for (let i = 0; i < N*N; i++){ if (K[i] === CLS.WETLAND) wet++; else if (K[i] === CLS.GRASS || K[i] === CLS.CROP || K[i] === CLS.DRY) open++; }
      const nP = Math.floor(rSq()*(CONTENT.pondsPerWetland*wet/(N*N) + CONTENT.pondsPerOpen*open/(N*N)) + 0.3);
      for (let k2 = 0; k2 < nP; k2++){
        const cx = lo + 2 + Math.floor(rSq()*(hi - lo - 3)), cy = lo + 2 + Math.floor(rSq()*(hi - lo - 3)), rad = 1.5 + rSq()*1.3;
        let clear = true; for (let dy = -4; dy <= 4 && clear; dy++) for (let dx = -4; dx <= 4; dx++){ const x = cx + dx, y = cy + dy;
          if (x >= 0 && y >= 0 && x < N && y < N && (trail[y*N + x] || isPathish(T[y*N + x]))){ clear = false; break; } }
        if (!clear) continue;
        for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++){ const x = cx + dx, y = cy + dy; if (!inInterior(x, y)) continue;
          const i = y*N + x; if (Math.hypot(dx, dy) + 0.8*(smoothNoise(sRag, sx*N + x, sy*N + y, 2) - 0.5) <= rad && !isCliffish(T[i]) && !RES[i]) T[i] = TILE.WATER; }
        content.ponds++;
      } }
    // reachability helpers (one-way ledges understood)
    const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    let passable = i => PASSABLE[T[i]] === 1;
    const flood = (start, reverse) => {
      const seen = new Uint8Array(N*N); if (!passable(start)) return seen;
      const q = [start]; seen[start] = 1;
      while (q.length){ const c = q.pop(), x = c % N, y = (c/N) | 0;
        for (const [dx, dy] of DIRS){
          const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
          const ni = ny*N + nx;
          if (passable(ni)){ if (!seen[ni]){ seen[ni] = 1; q.push(ni); } continue; }
          const ld = LEDGE_DIR[T[ni]]; if (!ld) continue;
          const fx = nx + dx, fy = ny + dy; if (fx < 0 || fy < 0 || fx >= N || fy >= N) continue;
          const fi = fy*N + fx; if (!passable(fi) || seen[fi]) continue;
          if ((!reverse && ld[0] === dx && ld[1] === dy) || (reverse && ld[0] === -dx && ld[1] === -dy)){ seen[fi] = 1; q.push(fi); }
        }
      }
      return seen;
    };
    const startI = ports.length ? ports[0].edgeTile.ly*N + ports[0].edgeTile.lx : (junction ? junction.ly*N + junction.lx : -1);
    const offShare = () => { if (startI < 0) return 1; const fw = flood(startI, false); let reach = 0, on = 0;
      for (let i = 0; i < N*N; i++) if (fw[i] && WALKABLE[T[i]]){ reach++; if (trail[i] || isPathish(T[i])) on++; }
      return reach ? (reach - on)/reach : 0; };
    // dead-end pockets: small clearings carved into walls a few tiles from reachable ground (places for items later)
    { const nPk = CONTENT.pockets[0] + Math.floor(rSq()*(CONTENT.pockets[1] - CONTENT.pockets[0] + 1)) + (wild ? 1 : 0);
      for (let k2 = 0, tries = 0; k2 < nPk && tries < 60; tries++){
        const cx = lo + 1 + Math.floor(rSq()*(hi - lo - 1)), cy = lo + 1 + Math.floor(rSq()*(hi - lo - 1)), i = cy*N + cx;
        if (!isWall(T[i])) continue;
        let walls = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (inInterior(cx + dx, cy + dy) && isWall(T[(cy + dy)*N + cx + dx])) walls++;
        if (walls < 18) continue;                    // pockets hide inside thick walls
        const rad = 1.3 + rSq()*1.1;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++){ const x = cx + dx, y = cy + dy;
          if (inInterior(x, y) && Math.hypot(dx, dy) <= rad && isWall(T[y*N + x])) T[y*N + x] = TILE.OPEN; }
        content.pockets.push({ lx:cx, ly:cy }); k2++;
      } }
    // side trails: join unreached open ground (glades, plateaus, pockets) to the route, most of them hidden
    // ('gap' = a single-tile gap through trees or rock; 'trail' = a 2-wide natural trail). Stops at the off-path target.
    if (startI >= 0){
      for (let spur = 0; spur < CONTENT.maxSpurs && offShare() < CONTENT.offPathTarget; spur++){
        const fw = flood(startI, false), comp = new Int32Array(N*N).fill(-1), comps = [];
        for (let i = 0; i < N*N; i++){
          if (fw[i] || !WALKABLE[T[i]] || comp[i] >= 0) continue;
          const x0 = i % N, y0 = (i/N) | 0; if (!inInterior(x0, y0)) continue;
          const list = [i], q = [i]; comp[i] = comps.length;
          while (q.length){ const c = q.pop(), x = c % N, y = (c/N) | 0;
            for (const [dx, dy] of DIRS){ const nx = x + dx, ny = y + dy; if (!inInterior(nx, ny)) continue; const ni = ny*N + nx;
              if (comp[ni] < 0 && !fw[ni] && WALKABLE[T[ni]]){ comp[ni] = comps.length; list.push(ni); q.push(ni); } } }
          comps.push(list);
        }
        const big = comps.filter(c => c.length >= CONTENT.minPocket).sort((p, q) => q.length - p.length || p[0] - q[0]);
        if (!big.length) break;
        const target = big[Math.floor(rSq()*Math.min(3, big.length))];
        // nearest reached interior tile to this component
        let best = null;
        for (const c of target){ const x = c % N, y = (c/N) | 0;
          for (let i = 0; i < N*N; i++){ if (!fw[i] || !WALKABLE[T[i]]) continue; const x2 = i % N, y2 = (i/N) | 0; if (!inInterior(x2, y2)) continue;
            const d = Math.abs(x - x2) + Math.abs(y - y2); if (!best || d < best.d) best = { d, from:{ lx:x, ly:y }, to:{ lx:x2, ly:y2 } }; } }
        if (!best) break;
        const type = rSq() < CONTENT.gapShare ? 'gap' : 'trail';
        const spurCost = (lx, ly) => { const i = ly*N + lx; if (T[i] === TILE.WATER) return RV[i] ? 6 : COST.surf;
          if (isCliffish(T[i])) return Infinity; if (isWall(T[i])) return 3; return 1; };
        const pts = astar(best.from, best.to, spurCost);
        if (!pts) break;
        for (const q of pts){ carveDisc(q.lx, q.ly, type === 'gap' ? 1 : 2, 0, 'side'); }
        content.spurs[type]++;
      }
      // loops: a second, natural way between two far-apart points of the route
      if (mainPts.length && rSq() < (wild ? CONTENT.wildLoopChance : CONTENT.loopChance)){
        const pts = mainPts[0]; let pair = null;
        for (let tries = 0; tries < 40 && !pair; tries++){
          const i = Math.floor(rSq()*pts.length), j = Math.floor(rSq()*pts.length);
          if (Math.abs(i - j) < 25) continue;
          const d = Math.abs(pts[i].lx - pts[j].lx) + Math.abs(pts[i].ly - pts[j].ly);
          if (d >= 6 && d <= 14) pair = [pts[i], pts[j]];
        }
        if (pair){
          const loopCost = (lx, ly) => { const i = ly*N + lx; if (trail[i]) return 8; if (T[i] === TILE.WATER) return RV[i] ? 6 : COST.surf;
            if (isCliffish(T[i])) return Infinity; if (isWall(T[i])) return 2.5; return 1 + smoothNoise(sNoise, sx*N + lx + 99, sy*N + ly, 3); };
          const lp = astar(pair[0], pair[1], loopCost);
          if (lp){ for (const q of lp){ carveDisc(q.lx, q.ly, 2, 0, 'side'); } content.loops++; }
        }
      }
    }
    // --- Ledges (proto-6): their own layer, on flat ground within one terrace ---
    // Straight runs (3+ tiles) facing S (59%), W (24%) or E (17%) as in Emerald, sometimes with a right-angle turn (a ledge
    // corner, which can't be jumped). Never on the route, never within a tile of a cliff, stairs or a landing, usually with
    // one end against trees or rock. Density by land cover (Emerald's routes). Each run is placed whole and kept only if
    // the top is reachable, every required place stays reachable both ways and nothing traps the player.
    const required = ports.map(p => ({ name:`port ${'EWSN'[p.side]}`, i:p.edgeTile.ly*N + p.edgeTile.lx, gate:p.gate }));
    if (junction) required.push({ name:'junction', i:junction.ly*N + junction.lx, gate:junction });
    const reqOk = () => { if (!required.length) return { ok:true }; const fw = flood(required[0].i, false), bw = flood(required[0].i, true);
      let traps = 0; for (let i = 0; i < N*N; i++) if (fw[i] && !bw[i]) traps++;
      return { ok:required.every(r => fw[r.i] && bw[r.i]) && !traps, fw }; };
    let ledgeRuns = 0, ledgeTilesPlaced = 0;
    if (plan.ledges > 0 && required.length && reqOk().ok){
      const fw0 = flood(required[0].i, false), byCls = new Float64Array(NCLS), pool = [];
      for (let i = 0; i < N*N; i++) if (fw0[i] && WALKABLE[T[i]]){ byCls[K[i]]++; if ((T[i] === TILE.OPEN || T[i] === TILE.VERGE) && !trail[i]) pool.push(i); }
      let want = 0; for (let c = 0; c < NCLS; c++) want += byCls[c]*(LEDGES.density[c] || 0)/100;
      want *= plan.ledges;
      const rL = mulberry32(hash32(sSq, strHash('ledges')));
      const ledgeOf = f => f === FACE.S ? TILE.LEDGE_S : f === FACE.E ? TILE.LEDGE_E : TILE.LEDGE_W;
      const clearAround = j => { const x = j % N, y = (j/N) | 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++){ const k = at(x + dx, y + dy); if (k < 0) return false;
          const t = T[k]; if (t === TILE.CLIFF || t === TILE.STAIRS || t === TILE.SIDE_STAIRS || t === TILE.ROCK_CLIMB || RES[k] === 1 || RES[k] === 2) return false;
          if ((LEDGE_DIR[t] || t === TILE.LEDGE_CORNER) && RES[k] === 3) return false; }
        return true; };
      const groundOk = j => j >= 0 && inInterior(j % N, (j/N) | 0) && (T[j] === TILE.OPEN || T[j] === TILE.VERGE) && !trail[j] && RES[j] === 0 && clearAround(j);
      const sideOk = (j, lv) => j >= 0 && WALKABLE[T[j]] && T[j] !== TILE.STAIRS && T[j] !== TILE.SIDE_STAIRS && L[j] === lv;
      // one straight segment: tiles along the line, each with its take-off (uphill) and landing (downhill) tiles
      const segment = (x, y, f, n) => {
        const [dx, dy] = FV[f], ax = dy ? 1 : 0, ay = dy ? 0 : 1, lv = L[y*N + x], out = [];
        for (let u = 0; u < n; u++){ const tx = x + ax*u, ty = y + ay*u, j = at(tx, ty);
          if (!groundOk(j) || L[j] !== lv || !sideOk(at(tx - dx, ty - dy), lv) || !sideOk(at(tx + dx, ty + dy), lv)) return null;
          out.push(j); }
        return { tiles:out, ends:[at(x - ax, y - ay), at(x + ax*n, y + ay*n)], ax, ay };
      };
      for (let tries = 0; tries < LEDGES.tries && ledgeTilesPlaced < want && pool.length; tries++){
        const s0 = pool[Math.floor(rL()*pool.length)], x = s0 % N, y = (s0/N) | 0, r = rL();
        const f = r < 0.59 ? FACE.S : r < 0.83 ? FACE.W : FACE.E;
        const n = 3 + Math.floor(rL()*rL()*LEDGES.maxExtra);              // 3+ tiles, most 3–6, a few long ones
        const seg = segment(x, y, f, n); if (!seg) continue;
        const wallEnds = seg.ends.filter(j => j >= 0 && isWall(T[j])).length;
        if (!wallEnds && rL() >= LEDGES.openBothEnds) continue;          // usually one end against trees or rock
        const placed = seg.tiles.map(j => [j, ledgeOf(f)]);
        // a right-angle turn (S runs only): a ledge corner at an open end, then a W/E ledge running back uphill
        if (f === FACE.S && rL() < LEDGES.turnChance){
          const endIdx = seg.ends.findIndex(j => j >= 0 && !isWall(T[j]));
          if (endIdx >= 0){
            const cj = seg.ends[endIdx], cx = cj % N, cy = (cj/N) | 0, fT = endIdx ? FACE.E : FACE.W;
            const m = 2 + Math.floor(rL()*3);
            const up = []; let ok2 = groundOk(cj) && L[cj] === L[s0];
            for (let k = 1; k <= m && ok2; k++){ const j = at(cx, cy - k), [ddx] = FV[fT];
              if (!groundOk(j) || L[j] !== L[s0] || !sideOk(at(cx - ddx, cy - k), L[s0]) || !sideOk(at(cx + ddx, cy - k), L[s0])) ok2 = false; else up.push(j); }
            if (ok2){ placed.push([cj, TILE.LEDGE_CORNER]); for (const j of up) placed.push([j, ledgeOf(fT)]); }
          }
        }
        const old = placed.map(([j]) => [j, T[j]]);
        for (const [j, t] of placed){ T[j] = t; RES[j] = 3; }
        const chk = reqOk(), top = at(x - FV[f][0], y - FV[f][1]);
        if (!chk.ok || !chk.fw[top]){ for (const [j, t] of old){ T[j] = t; RES[j] = 0; } continue; }
        ledgeRuns++; ledgeTilesPlaced += placed.filter(([, t]) => t !== TILE.LEDGE_CORNER).length;
      }
    }

    // tall grass (long grass in wetland) on open ground and verges, off the route; position-keyed so seams match
    for (let ly = 0; ly < N; ly++) for (let lx = 0; lx < N; lx++){
      const i = ly*N + lx; if (trail[i] || (T[i] !== TILE.OPEN && T[i] !== TILE.VERGE)) continue;
      if (grassAt(sx*N + lx, sy*N + ly, K[i])) T[i] = K[i] === CLS.WETLAND ? TILE.LONG_GRASS : TILE.TALL_GRASS;
    }

    // --- 7. Reachability with one-way ledges, and repair (a repair only carves through walls on one level) ---
    let repairs = 0, fallback = false, trapFixes = 0;
    const repairCost = (lx, ly) => { const i = ly*N + lx;
      if (T[i] === TILE.WATER) return RV[i] ? COST.repairRiver : COST.surf;
      if (isCliffish(T[i])) return Infinity;
      return isWall(T[i]) ? COST.repairWall*(sampler.isPeak(sx*N + lx, sy*N + ly) ? 2 : 1) : 1; };
    const ok = () => { if (required.length < 2) return true; const fw = flood(required[0].i, false), bw = flood(required[0].i, true);
      return required.every(r => fw[r.i] && bw[r.i]); };
    for (let tryN = 0; tryN < 3 && !ok(); tryN++){
      const fw = flood(required[0].i, false), bw = flood(required[0].i, true);
      for (const m of required.filter(r => !(fw[r.i] && bw[r.i]))){
        let target = null, bd = Infinity;
        for (let i = 0; i < N*N; i++){ if (!(fw[i] && bw[i])) continue; const x = i % N, y = (i/N) | 0; if (!inInterior(x, y)) continue;
          const d = Math.abs(x - m.gate.lx) + Math.abs(y - m.gate.ly); if (d < bd){ bd = d; target = { lx:x, ly:y }; } }
        if (!target) target = required[0].gate;
        const pts = astar(m.gate, target, repairCost);
        if (pts){ for (const q of pts){ carveDisc(q.lx, q.ly, 3, 0, 'main'); } repairs++; sLog.push(`repair ${repairs}: carved a 3-wide corridor from ${m.name} (${pts.length} tiles)`); }
      }
    }
    let fw = required.length ? flood(required[0].i, false) : null, bw = required.length ? flood(required[0].i, true) : null;
    const ledgesHidden = 0;
    let traps = 0; if (fw) for (let i = 0; i < N*N; i++) if (fw[i] && !bw[i]) traps++;
    const unreachable = fw ? required.filter(r => !(fw[r.i] && bw[r.i])).map(r => r.name) : [];

    let needsSurf = false;
    if (required.length > 1){ passable = i => WALKABLE[T[i]] === 1;
      const land = flood(required[0].i, false); needsSurf = required.some(q => !land[q.i]); passable = i => PASSABLE[T[i]] === 1; }
    if (needsSurf) sLog.push('needs Surf: some ports are joined only across water');
    let reach = 0, onPath = 0, ledges = 0, stairs = 0, cliffs = 0, bridges = 0, grass = 0;
    for (let i = 0; i < N*N; i++){
      const t = T[i];
      if (fw && fw[i] && WALKABLE[t]){ reach++; if (trail[i] || isPathish(t)) onPath++; if (t === TILE.TALL_GRASS || t === TILE.LONG_GRASS) grass++; }
      if (LEDGE_DIR[t]) ledges++; if (t === TILE.STAIRS || t === TILE.SIDE_STAIRS) stairs++; if (t === TILE.CLIFF) cliffs++; if (t === TILE.BRIDGE) bridges++;
    }
    content.pockets = content.pockets.filter(p => fw && fw[p.ly*N + p.lx]).length + ' reachable of ' + content.pockets.length;
    // --- Checks (read-only; zero tolerance). Each issue names the structure it belongs to. ---
    const issues = [...planIssues];
    const isSt = t => t === TILE.STAIRS || t === TILE.SIDE_STAIRS;
    const flightOf = new Int16Array(N*N).fill(-1);
    for (const fl of flightList) for (const j of fl.tiles) flightOf[j] = fl.id;
    const P = (j) => `(${j % N}, ${(j/N) | 0})`;
    for (let j = 0; j < N*N; j++) if ((isSt(T[j]) || T[j] === TILE.ROCK_CLIMB) && flightOf[j] < 0) issues.push(`STAIR_?: stray stair or Rock Climb tile at ${P(j)}`);
    for (const fl of flightList){
      const id = `STAIR_${String(fl.id).padStart(3, '0')}`, [dx, dy] = FV[fl.face], ax = dy ? 1 : 0, ay = dy ? 0 : 1;
      const want = fl.climb ? TILE.ROCK_CLIMB : stairsFor(fl.face);
      if (fl.tiles.some(j => T[j] !== want)) issues.push(`${id}: a tile is not ${fl.climb ? 'a Rock Climb wall' : want === TILE.STAIRS ? 'stairs' : 'side stairs'}`);
      if (fl.tiles.some(j => inBand(j % N, (j/N) | 0))) issues.push(`${id}: inside the seam band`);
      for (const j of fl.land) if (!WALKABLE[T[j]] || isSt(T[j])) issues.push(`${id}: landing blocked at ${P(j)}`);
      if (fl.climb && flightList.filter(o => o.climb).length > ROCK_CLIMB.rewards + ROCK_CLIMB.shortcuts) issues.push(`${id}: too many Rock Climb walls`);
      for (const j of fl.tiles){ const x = j % N, y = (j/N) | 0;
        for (const [sx2, sy2] of [[ax, ay], [-ax, -ay]]){ const k = at(x + sx2, y + sy2);
          if (k >= 0 && flightOf[k] !== fl.id && T[k] !== TILE.CLIFF) issues.push(`${id}: flank open at ${P(k)}`); }
        for (let ddy = -1; ddy <= 1; ddy++) for (let ddx = -1; ddx <= 1; ddx++){ const k = at(x + ddx, y + ddy);
          if (k >= 0 && flightOf[k] >= 0 && flightOf[k] !== fl.id) issues.push(`${id}: touches STAIR_${String(flightOf[k]).padStart(3, '0')} (knight's-move rule)`); }
      }
    }
    // cliff continuity: two walkable neighbours on different levels must be joined by a flight, along its climb
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++){ const i = y*N + x;
      for (const [dx, dy] of [[1, 0], [0, 1]]){ const j = at(x + dx, y + dy); if (j < 0) continue;
        if (!WALKABLE[T[i]] || !WALKABLE[T[j]] || L[i] === L[j] || T[i] === TILE.BRIDGE || T[j] === TILE.BRIDGE) continue;
        const s = isSt(T[i]) ? i : isSt(T[j]) ? j : -1;
        if (s < 0){ issues.push(`CLIFF: gap between levels at ${P(i)}–${P(j)}`); continue; }
        const vertical = T[s] === TILE.STAIRS;
        if (vertical !== (dy === 1)) issues.push(`STAIR_${String(flightOf[s]).padStart(3, '0')}: stepped onto from the side at ${P(s)}`);
      } }
    // ledges: away from cliffs and stairs, take-off and landing on the same level
    for (let j = 0; j < N*N; j++){ const ld = LEDGE_DIR[T[j]]; if (!ld) continue; const x = j % N, y = (j/N) | 0;
      for (let ddy = -1; ddy <= 1; ddy++) for (let ddx = -1; ddx <= 1; ddx++){ const k = at(x + ddx, y + ddy);
        if (k >= 0 && (T[k] === TILE.CLIFF || isSt(T[k]))) { issues.push(`LEDGE: beside a cliff or stairs at ${P(j)}`); ddy = 2; break; } }
      const a = at(x - ld[0], y - ld[1]), b = at(x + ld[0], y + ld[1]);
      if (a < 0 || b < 0 || L[a] !== L[b]) issues.push(`LEDGE: take-off and landing on different levels at ${P(j)}`);
    }
    for (const r of required) if (!(fw && fw[r.i] && bw[r.i])) issues.push(`ROUTE: ${r.name} not reachable both ways`);
    if (traps) issues.push(`LEDGE: ${traps} tile(s) can be reached but not left`);
    // stair looks: one style per flight, from the land cover where it stands (flights never touch, so colours never do)
    const stairStyle = new Uint8Array(N*N);
    for (const fl of flightList) for (const j of fl.tiles) stairStyle[j] = STAIR_STYLES.indexOf(fl.style);
    let lmin = Infinity, lmax = -Infinity; for (let i = 0; i < N*N; i++) if (T[i] !== TILE.WATER){ lmin = Math.min(lmin, L[i]); lmax = Math.max(lmax, L[i]); }
    const walkAll = (() => { let n = 0; for (let i = 0; i < N*N; i++) if (WALKABLE[T[i]]) n++; return n; })();
    return { x:sx, y:sy, N, wild, border, stairStyle, flights:flightList.length, flightList:flightList.map(f => ({ id:f.id, face:'NSEW'[[FACE.N, FACE.S, FACE.E, FACE.W].indexOf(f.face)], width:f.width, depth:f.depth, x:f.x, y:f.y, style:f.style, why:f.why })),
             faceMap:F, depthMap:D, rugged:ruggedVal, rockClimbs:climbList.map(c => c.why), plateaus:pSize.length, ruggedParts:(() => { let a = 0, b = 0, n = 0; for (let ly = 2; ly < N; ly += 6) for (let lx = 2; lx < N; lx += 6){ const q = ruggedParts(sx*N + lx, sy*N + ly); a += q[0]; b += q[1]; n++; } return [+(a/n).toFixed(2), +(b/n).toFixed(2)]; })(), stairTarget:target, issues, attempt, ledgeRuns,
             tiles:T, cls:K, level:L, trail, protectedMask, ports, junction, junctionSource, bridges, repairs, fallback,
             unreachable, traps, trapFixes, needsSurf, waypoints:waypointCount, ledges, stairs, cliffs, content, walkable:walkAll,
             levels:isFinite(lmin) ? lmax - lmin + 1 : 0, offPathShare:reach && required.length ? (reach - onPath)/reach : null, grassShare:reach ? grass/reach : 0,
             ndvi:inp.ndvi ? 'NDVI' : 'estimated from land cover',
             log:sLog, connections:[...ports.map(p => ({ direction:['right', 'left', 'down', 'up'][p.side], to:p.neighbour, offset:0 })), ...sceneryLinks] };
  };
  // each square: up to ATTEMPTS.length tries, each with a new attempt seed and simpler relief; the first that passes
  // every check is kept. If none passes, the last try is kept and reported as a hard failure (never exported).
  for (const sq of winSquares){
    let res = null;
    for (let a = 0; a < ATTEMPTS.length; a++){ res = buildSquare(sq, a); if (!res.issues.length) break; }
    res.hardFailure = res.issues.length > 0;
    if (res.attempt && !res.hardFailure) res.log.push(`passed on attempt ${res.attempt + 1} (${ATTEMPTS[res.attempt].name})`);
    results.push(res);
  }

  // --- Region-wide checks ---
  const bySq = new Map(results.map(r => [sqId(r.x, r.y), r]));
  const seamIssues = [], seamInfo = [];
  for (const k of contracts){
    const A = bySq.get(sqId(k.a.x, k.a.y)), B = bySq.get(sqId(k.b.x, k.b.y));
    if (!A || !B) continue;
    const pa = A.ports.find(p => p.contract === k.id), pb = B.ports.find(p => p.contract === k.id);
    if (!pa || !pb || pa.pos !== pb.pos || pa.path !== pb.path || pa.verge !== pb.verge){ seamIssues.push(`contract ${k.key}: the two sides disagree`); continue; }
    let blocked = 0, mismatch = 0;
    for (let t = 0; t < N; t++){
      const ia = k.horiz ? t*N + (N - 1) : (N - 1)*N + t, ib = k.horiz ? t*N : t;
      const wa = PASSABLE[A.tiles[ia]], wb = PASSABLE[B.tiles[ib]];
      if (t >= k.pos - k.lo && t <= k.pos + k.hi && !(wa && wb)) blocked++;
      if (wa !== wb) mismatch++;
    }
    if (blocked) seamIssues.push(`contract ${k.key}: ${blocked} path tile(s) blocked at the seam`);
    if (mismatch) seamInfo.push(`contract ${k.key}: ${mismatch} edge tile(s) passable on one side only (a wall meets open ground or water)`);
  }
  const reciprocal = [];
  for (const r of results) for (const c of r.connections){
    if (c.scenery) continue;                       // scenery maps are look-only: never entered, so no way back is needed
    const o = bySq.get(sqId(c.to.x, c.to.y)); if (!o) continue;
    if (!o.connections.some(oc => oc.to.x === r.x && oc.to.y === r.y)) reciprocal.push(`${r.x},${r.y} → ${c.to.x},${c.to.y} has no return connection`);
  }
  const parent = new Map(results.map(r => [sqId(r.x, r.y), sqId(r.x, r.y)]));
  const find = a => { while (parent.get(a) !== a){ parent.set(a, parent.get(parent.get(a))); a = parent.get(a); } return a; };
  for (const k of contracts){ const ia = sqId(k.a.x, k.a.y), ib = sqId(k.b.x, k.b.y); if (parent.has(ia) && parent.has(ib)) parent.set(find(ia), find(ib)); }
  const components = new Set([...parent.keys()].map(find)).size;
  const avg = f => results.length ? results.reduce((s, r) => s + f(r), 0)/results.length : 0;

  const report = {
    version, seed:inp.seed || 0, N, band:BAND, squares:results.length, contracts:contracts.length, terraceStepM:Math.round(sampler.stepM),
    seamFailures:seamIssues, seamNotes:seamInfo, reciprocityFailures:reciprocal, components,
    unreachable:results.filter(r => r.unreachable.length).map(r => `${r.x},${r.y}: ${r.unreachable.join(', ')}`),
    traps:results.reduce((s, r) => s + r.traps, 0), trapFixes:results.reduce((s, r) => s + r.trapFixes, 0),
    repairs:results.reduce((s, r) => s + r.repairs, 0), fallbacks:results.filter(r => r.fallback).length,
    firstPassReachable:results.filter(r => !r.repairs && !r.fallback).length,
    bridgeTiles:results.reduce((s, r) => s + r.bridges, 0), needSurf:results.filter(r => r.needsSurf).map(r => `${r.x},${r.y}`),
    waypoints:results.reduce((s, r) => s + r.waypoints, 0), ledgeTiles:results.reduce((s, r) => s + r.ledges, 0),
    stairTiles:results.reduce((s, r) => s + r.stairs, 0), meanLevels:+avg(r => r.levels).toFixed(1),
    offPathShare:+(() => { const v = results.map(r => r.offPathShare).filter(x => x !== null); return v.length ? v.reduce((p, q) => p + q, 0)/v.length : 1; })().toFixed(2), grassShare:+avg(r => r.grassShare).toFixed(2),
    wild:results.filter(r => r.wild).map(r => `${r.x},${r.y}`),
    spursGap:results.reduce((s, r) => s + r.content.spurs.gap, 0), spursTrail:results.reduce((s, r) => s + r.content.spurs.trail, 0),
    loops:results.reduce((s, r) => s + r.content.loops, 0), ponds:results.reduce((s, r) => s + r.content.ponds, 0),
    thicketTiles:results.reduce((s, r) => s + r.content.thicketTiles, 0), grassSource:inp.ndvi ? 'NDVI' : 'land cover estimate',
    terraceBlock:B, stairFlights:results.reduce((s, r) => s + r.flights, 0), rockClimbs:results.reduce((s, r) => s + r.rockClimbs.length, 0),
    flightsPer100:+(results.reduce((s, r) => s + r.flights, 0)/Math.max(1, results.reduce((s, r) => s + r.walkable, 0))*100).toFixed(2),
    flightsPerSquare:results.map(r => `${r.x},${r.y}:${r.flights}/${r.stairTarget}${r.rugged >= RELIEF.ruggedMin ? 'R' : ''}`),
    ledgeTilesPer100:+(results.reduce((s, r) => s + r.ledges, 0)/Math.max(1, results.reduce((s, r) => s + r.walkable, 0))*100).toFixed(2),
    retries:results.filter(r => r.attempt > 0).map(r => `${r.x},${r.y}:${r.attempt + 1}`),
    hardFailures:results.filter(r => r.hardFailure).map(r => `${r.x},${r.y}: ${[...new Set(r.issues)].slice(0, 6).join('; ')}`),
    scenery:scenery.map(s2 => `${s2.x},${s2.y} (seen from ${s2.seenFrom.join(', ')})`),
    borders:results.map(r => `${r.x},${r.y}:${r.border}`)
  };
  report.ok = !seamIssues.length && !reciprocal.length && !report.unreachable.length && !report.traps && !report.hardFailures.length;
  return { version, N, band:BAND, window:win, squares:results, scenery, contracts, report, log };
}

// ----- Preview colours (RGBA image of the window; inactive squares are dimmed; higher levels are lighter) -----
const COLORS = {
  [TILE.OPEN]:[120, 200, 80], [TILE.PATH]:[232, 176, 96], [TILE.VERGE]:[164, 220, 110], [TILE.TREE]:[40, 112, 56],
  [TILE.ROCK]:[150, 120, 90], [TILE.WATER]:[72, 160, 224], [TILE.BRIDGE]:[176, 120, 64], [TILE.CLIFF]:[96, 78, 70],
  [TILE.ROCK_CLIMB]:[168, 104, 64], [TILE.LEDGE_S]:[196, 168, 112], [TILE.LEDGE_E]:[196, 168, 112], [TILE.LEDGE_W]:[196, 168, 112],
  [TILE.STAIRS]:[250, 246, 236], [TILE.SIDE_STAIRS]:[250, 236, 214], [TILE.TALL_GRASS]:[56, 150, 64], [TILE.LONG_GRASS]:[40, 128, 96], [TILE.LEDGE_CORNER]:[172, 146, 98]
};
// walkability view: walk / wall / surf / ledge
const WALK_COLORS = { walk:[206, 232, 176], wall:[58, 60, 72], surf:[72, 160, 224], ledge:[240, 150, 40], climb:[200, 90, 200] };
const STAIR_COLORS = [null, [214, 214, 222], [196, 146, 96], [240, 214, 156], [236, 244, 255]];   // stone, dirt, sand, snow
const BORDER_COLORS = { trees:[[34, 96, 48], [46, 118, 58]], rock:[[120, 96, 74], [140, 114, 88]], water:[[60, 140, 210], [84, 164, 228]] };
const walkClass = t => LEDGE_DIR[t] ? 'ledge' : t === TILE.WATER ? 'surf' : t === TILE.ROCK_CLIMB ? 'climb' : WALKABLE[t] ? 'walk' : 'wall';
const OPEN_TINT = { [CLS.DESERT]:[228, 208, 152], [CLS.SNOW]:[232, 240, 248], [CLS.TUNDRA]:[180, 188, 156], [CLS.WETLAND]:[112, 176, 144],
  [CLS.CROP]:[200, 204, 96], [CLS.URBAN]:[176, 172, 180], [CLS.DRY]:[168, 200, 96], [CLS.ROCKY]:[176, 160, 128] };
// opts.scale = pixels per tile. At 4 or more, tiles get glyphs: ledges show a dark lip and an arrow on the side you
// jump toward, stairs are striped across the climb (side stairs striped the other way), cliffs have a light top edge,
// bridges show planks, trees a dark rim.
const TILE_NAMES = ['open ground', 'path', 'verge', 'trees', 'rock', 'water', 'bridge', 'cliff',
  'ledge (jump south)', 'ledge (jump east)', 'ledge (jump west)', 'stairs', 'side stairs', 'tall grass', 'long grass (no running)', 'ledge corner (can\'t be jumped)', 'Rock Climb wall'];
function toRGBA(res, opts = {}){
  const N = res.N, S = Math.max(1, opts.scale | 0 || 1), W = res.window.w*N*S, H = res.window.h*N*S, img = new Uint8ClampedArray(W*H*4);
  for (let i = 0; i < W*H; i++){ img[i*4] = 40; img[i*4 + 1] = 44; img[i*4 + 2] = 60; img[i*4 + 3] = 255; }
  const put = (x, y, c) => { const o = (y*W + x)*4; img[o] = c[0]; img[o + 1] = c[1]; img[o + 2] = c[2]; };
  const mul = (c, k) => [c[0]*k, c[1]*k, c[2]*k];
  const LIP = [70, 52, 40];
  // border blocks: what the engine shows beyond an edge with no connected map (within the 7 tiles the camera can see)
  const drawn = new Set([...res.squares, ...(res.scenery || [])].map(q => q.x + ',' + q.y));
  for (const s of res.squares){
    const pal = BORDER_COLORS[s.border || 'trees'];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){
      const nx = s.x + dx, ny = s.y + dy;
      if (drawn.has(nx + ',' + ny) || nx < res.window.x0 || ny < res.window.y0 || nx >= res.window.x0 + res.window.w || ny >= res.window.y0 + res.window.h) continue;
      const ox = (nx - res.window.x0)*N, oy = (ny - res.window.y0)*N;
      for (let ly = 0; ly < N; ly++) for (let lx = 0; lx < N; lx++){
        const dist = dx === 1 ? lx : dx === -1 ? N - 1 - lx : dy === 1 ? ly : N - 1 - ly;
        if (dist >= BAND) continue;
        const c = pal[((lx >> 1) + (ly >> 1)) & 1];
        for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) put((ox + lx)*S + px, (oy + ly)*S + py, opts.mode === 'walk' ? WALK_COLORS.wall : c);
      }
    }
  }
  for (const s of [...res.squares, ...(res.scenery || [])]){
    const ox = (s.x - res.window.x0)*N, oy = (s.y - res.window.y0)*N;
    let lmin = Infinity; for (let i = 0; i < N*N; i++) lmin = Math.min(lmin, s.level[i]);
    for (let ly = 0; ly < N; ly++) for (let lx = 0; lx < N; lx++){
      const i = ly*N + lx, t = s.tiles[i];
      const walkMode = opts.mode === 'walk';
      let c = COLORS[t]; if ((t === TILE.OPEN || t === TILE.VERGE) && OPEN_TINT[s.cls[i]]) c = OPEN_TINT[s.cls[i]].map((v, k) => t === TILE.VERGE ? (v + COLORS[TILE.VERGE][k])/2 : v);
      if (t === TILE.OPEN && s.trail && s.trail[i]) c = c.map((v, k) => v*0.7 + COLORS[TILE.PATH][k]*0.3);   // a wild square's unmarked trail
      if ((t === TILE.STAIRS || t === TILE.SIDE_STAIRS) && s.stairStyle && s.stairStyle[i]) c = STAIR_COLORS[s.stairStyle[i]];
      if (s.blocked) c = c.map(v => v*0.55 + 30);   // scenery map: look-only, every tile blocked
      if (walkMode) c = s.blocked ? WALK_COLORS.wall : WALK_COLORS[walkClass(t)];
      // gentle shading by terrace level; paths, stairs and bridges stay unshaded so the route always reads clearly
      let k = walkMode || t === TILE.WATER || isPathish(t) ? 1 : Math.min(1.25, 0.8 + 0.1*(s.level[i] - lmin));   // higher terraces are lighter
      if (opts.showBand && s.protectedMask && s.protectedMask[i] && !isPathish(t) && t !== TILE.VERGE) k *= 0.85;
      const base = mul(c, k), ld = LEDGE_DIR[t];
      for (let py = 0; py < S; py++) for (let px = 0; px < S; px++){
        let col = base;
        if (S >= 4){
          const m = (S - 1)/2;
          if (ld){
            const along = ld[1] ? py : ld[0] > 0 ? px : S - 1 - px;           // distance toward the jump side
            const across = ld[1] ? px : py;
            if (along >= S - Math.max(1, Math.round(S/4))) col = LIP;            // the lip you jump over
            else if (along >= Math.round(S/4) && Math.abs(across - m) <= (S - 1 - along - Math.round(S/4))*0.6 && along < S - Math.round(S/4)) col = mul(base, 0.6);  // arrow
          } else if (walkMode) col = base;
          else if (s.blocked && (px + py) % 4 === 0) col = mul(base, 0.75);
          else if (t === TILE.STAIRS) col = py % 2 ? mul(base, 0.72) : base;
          else if (t === TILE.TALL_GRASS || t === TILE.LONG_GRASS) col = (px % 2 === 0 && py % 3 !== 2) ? mul(base, 0.72) : base;
          else if (t === TILE.SIDE_STAIRS) col = px % 2 ? mul(base, 0.72) : base;
          else if (t === TILE.CLIFF){
            // cliffs show which way they drop: a south face is a rock wall, lit at the top and in shadow at its foot;
            // east/west sides darken toward the drop; a north edge is a thin rim with a dark line on its north side
            const f = s.faceMap ? s.faceMap[i] : FACE.NONE, dep = s.depthMap ? s.depthMap[i] : 1;
            if (f === FACE.S) col = mul(base, (py % 3 === 0 ? 0.8 : 1)*(dep === 1 ? 0.75 + 0.25*(1 - py/S) : 1.15 - 0.1*(dep - 2)));
            else if (f === FACE.E) col = mul(base, 1.15 - 0.45*(px/S));
            else if (f === FACE.W) col = mul(base, 0.7 + 0.45*(px/S));
            else if (f === FACE.N) col = py < Math.max(1, S/4) ? mul(base, 0.55) : mul(base, 1.45);
            else col = (px + py) % 3 === 0 ? mul(base, 0.7) : mul(base, 1.05);
          }
          else if (t === TILE.ROCK_CLIMB) col = (px % 3 === 1 && py % 2 === 0) ? [250, 230, 200] : base;
          else if (t === TILE.LEDGE_CORNER) col = (py >= S - Math.max(1, Math.round(S/4)) || px >= S - Math.max(1, Math.round(S/4))) ? LIP : base;
          else if (t === TILE.BRIDGE) col = (px + py) % 3 === 0 ? mul(base, 0.7) : base;
          else if (t === TILE.TREE) col = (px === 0 || py === S - 1 || px === S - 1) ? mul(base, 0.75) : base;
        }
        put((ox + lx)*S + px, (oy + ly)*S + py, col);
      }
    }
  }
  if (opts.showSeams) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){
    if (x % (N*S) && y % (N*S)) continue; const o = (y*W + x)*4; img[o] = img[o]*0.6 + 102; img[o + 1] = img[o + 1]*0.6; img[o + 2] = img[o + 2]*0.6;
  }
  return { width:W, height:H, data:img, scale:S };
}
// ===================== Composition step 2: region-wide mass plan =====================
// A light semantic grid over the whole region at the 4×4-tile cell size (9×9 cells per 36×36 square). It holds broad
// features only — which mass each cell belongs to (forest, meadow, sand, rock, water), rivers, relief mode and biome —
// so a forest crossing a square edge is one forest. Masses are grown from the data, not traced: a raw pick per cell,
// then majority smoothing, then fragments below a minimum size merge into their neighbours. Water from the coast,
// lakes and rivers is kept as is. Computed for the whole region every time, so it never depends on the window.
const TOWN_CORE = { lo:2, hi:6 };                  // cells of a square kept open for a town (20×20 tiles)
const MASS = { MEADOW:0, FOREST:1, SAND:2, ROCK:3, WATER:4 };
const MASS_NAMES = ['meadow', 'forest', 'sand / bare ground', 'rock / high ground', 'water'];
const MASS_COLORS = [[150, 205, 110], [40, 110, 60], [235, 215, 150], [150, 125, 110], [70, 140, 220]];
const RELIEF_MODE_NAMES = ['lowland', 'foothills', 'mountain'];
const PLAN = { cell:4, smoothPasses:3, minCells:[8, 8, 5, 8, 1], foothills:0.3, mountain:0.6, rawNoise:0.08, seaCells:600 };
// step 6 relief on the cell grid: local relief (elevation minus the mean within `radius` cells) in units of the
// region's terrace step × stepScale; a hill needs `lowHill` (lowland) or `footHill` (foothills) of it; mountains get
// up to `mtnShelves` shelves above their base. Shelves smaller than minCells[mode] merge away.
const RELIEF6 = { radius:6, stepScale:1, noise:0.25, lowHill:1.5, footHill:0.5, mtnShelves:2, minCells:[10, 8, 4],
                  faceLow:2, faceMtn:3, mtnLevel:3, jitter:0.3, levelCost:4, straightShare:0.5, pyramidSlope:2, minShelfTiles:60, pruneStairs:true,
                  ledges:{ maxPerSquare:2, minLen:3, maxLen:6, nearPath:3 } };
function planMasses(inp){
  const N = inp.N || 36, C = PLAN.cell, per = N/C, CW = inp.gridW*per, CH = inp.gridH*per;
  const sampler = makeSampler(inp), seeds = makeSeeds(inp.seed || 0, inp.version || VERSION);
  const sNoise = seeds.layer('massPlan'), mpt = (inp.kmPerSquare || 1)*1000/N;
  const raw = new Uint8Array(CW*CH), river = new Uint8Array(CW*CH), mode = new Uint8Array(CW*CH), biome = new Uint8Array(CW*CH), grass = new Float32Array(CW*CH);
  const ruggedAt = (gx, gy) => {
    const s = sampler.shares(gx, gy), cls3 = s[CLS.ROCKY] + s[CLS.SNOW] + s[CLS.TUNDRA] + sampler.hill(gx, gy);
    const ex = sampler.elevLand(gx + 4, gy) - sampler.elevLand(gx - 4, gy), ey = sampler.elevLand(gx, gy + 4) - sampler.elevLand(gx, gy - 4);
    return Math.min(1, Math.max(cls3, Math.hypot(ex, ey)/(8*mpt)/RELIEF.steepSlope));
  };
  for (let cy = 0; cy < CH; cy++) for (let cx = 0; cx < CW; cx++){
    const gx = cx*C + C/2, gy = cy*C + C/2, s = sampler.shares(gx, gy), i = cy*CW + cx;
    if (s[CLS.WATER] > 0.5){ raw[i] = MASS.WATER; continue; }
    const n = () => PLAN.rawNoise*(rand01(sNoise, cx, cy) - 0.5);
    const score = [
      s[CLS.GRASS] + s[CLS.CROP] + s[CLS.DRY] + s[CLS.WETLAND] + s[CLS.URBAN] + n(),        // meadow
      s[CLS.FOREST] + s[CLS.MANGROVE] + n(),                                               // forest
      s[CLS.DESERT] + (s[CLS.WATER] > 0.2 ? 0.35 : 0) + n(),                               // sand: desert, or a beach by the water
      s[CLS.ROCKY] + s[CLS.SNOW] + 0.6*s[CLS.TUNDRA] + n() ];                              // rock / high ground
    let best = 0; for (let k = 1; k < 4; k++) if (score[k] > score[best]) best = k;
    raw[i] = best;
    let bc = CLS.GRASS, bv = -1; for (let c = 0; c < NCLS; c++) if (c !== CLS.WATER && s[c] > bv){ bv = s[c]; bc = c; }
    biome[i] = bc;
    { const nd = sampler.ndvi(gx, gy), v = nd === null ? PROFILE[bc].ndviGuess : nd;    // how much of the cell wants tall grass (step 5)
      grass[i] = Math.min(1, Math.max(0, (v - 0.2)/0.5))*PROFILE[bc].grassMax; }
    const R = ruggedAt(gx, gy); mode[i] = R >= PLAN.mountain ? 2 : R >= PLAN.foothills ? 1 : 0;
  }
  // rivers: cell-scale lines between the centres of neighbouring river sub-cells (as the tile generator does), kept
  if (inp.river){
    const SW = sampler.SW, SH = sampler.SH, sub = inp.sub, cpp = per/sub;      // cells per sub-cell
    const isRiv = (sx, sy) => sx >= 0 && sy >= 0 && sx < SW && sy < SH && inp.river[sy*SW + sx] && sampler.subClass[sy*SW + sx] !== CLS.WATER;
    const isWat = (sx, sy) => sx >= 0 && sy >= 0 && sx < SW && sy < SH && sampler.subClass[sy*SW + sx] === CLS.WATER;
    const ctr = v => Math.min(Math.floor((v + 0.5)*cpp), Math.floor(v*cpp + cpp - 1));
    const mark = (x, y) => { if (x >= 0 && y >= 0 && x < CW && y < CH){ river[y*CW + x] = 1; } };
    for (let sy = 0; sy < SH; sy++) for (let sx = 0; sx < SW; sx++){
      if (!isRiv(sx, sy)) continue;
      for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]){
        const nx = sx + dx, ny = sy + dy; if (!isRiv(nx, ny) && !isWat(nx, ny)) continue;
        if ((dx < 0 || dy < 0) && isRiv(nx, ny)) continue;
        const ax = ctr(sx), ay = ctr(sy), bx = ctr(nx), by = ctr(ny);
        if (ax === bx) for (let y = Math.min(ay, by); y <= Math.max(ay, by); y++) mark(ax, y);
        else for (let x = Math.min(ax, bx); x <= Math.max(ax, bx); x++) mark(x, ay);
      }
      mark(ctr(sx), ctr(sy));
      // rivers stay whole (replan step 2, 2026-12-05; the plan check found pieces): a diagonal step between river
      // sub-cells is joined with an L, and a river at the region's edge runs out to it
      for (const dx of [-1, 1]){ const nx = sx + dx, ny = sy + 1; if (!isRiv(nx, ny) || isRiv(nx, sy) || isRiv(sx, ny)) continue;
        const ax = ctr(sx), ay = ctr(sy), bx = ctr(nx), by = ctr(ny);
        for (let x = Math.min(ax, bx); x <= Math.max(ax, bx); x++) mark(x, ay); for (let y = ay; y <= by; y++) mark(bx, y); }
      const ax = ctr(sx), ay = ctr(sy);
      if (sx === 0) for (let x = 0; x <= ax; x++) mark(x, ay); if (sx === SW - 1) for (let x = ax; x < CW; x++) mark(x, ay);
      if (sy === 0) for (let y = 0; y <= ay; y++) mark(ax, y); if (sy === SH - 1) for (let y = ay; y < CH; y++) mark(ax, y);
    }
  }
  // grow masses: majority smoothing (land only; water and rivers are fixed)
  let mass = raw.slice();
  for (let pass = 0; pass < PLAN.smoothPasses; pass++){
    const out = mass.slice(), r = pass === 0 ? 1 : 2;
    for (let cy = 0; cy < CH; cy++) for (let cx = 0; cx < CW; cx++){
      const i = cy*CW + cx; if (mass[i] === MASS.WATER) continue;
      const cnt = [0, 0, 0, 0, 0];
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++){
        const x = cx + dx, y = cy + dy; if (x < 0 || y < 0 || x >= CW || y >= CH) continue;
        const m = mass[y*CW + x]; if (m !== MASS.WATER) cnt[m] += (dx || dy) ? 1 : 1.5; }
      let b = mass[i]; for (let k = 0; k < 4; k++) if (cnt[k] > cnt[b]) b = k;
      out[i] = b; }
    mass = out;
  }
  // fragments below a minimum size merge into the neighbouring mass they touch most (lakes and ponds are kept)
  let merged = 0;
  for (let round = 0; round < 4; round++){
    const comp = new Int32Array(CW*CH).fill(-1); let changed = false;
    for (let i0 = 0; i0 < CW*CH; i0++){
      if (comp[i0] >= 0 || mass[i0] === MASS.WATER) continue;
      const m = mass[i0], q = [i0], cells = [], touch = [0, 0, 0, 0, 0]; comp[i0] = i0;
      while (q.length){ const c = q.pop(); cells.push(c); const x = c % CW, y = (c/CW) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= CW || ny >= CH) continue; const j = ny*CW + nx;
          if (mass[j] === m){ if (comp[j] < 0){ comp[j] = i0; q.push(j); } } else touch[mass[j]]++; } }
      if (cells.length >= PLAN.minCells[m]) continue;
      let b = -1; for (let k = 0; k < 4; k++) if (k !== m && touch[k] && (b < 0 || touch[k] > touch[b])) b = k;
      if (b < 0) continue;
      for (const c of cells) mass[c] = b; merged += cells.length; changed = true;
    }
    if (!changed) break;
  }
  for (let i = 0; i < CW*CH; i++) if (river[i]) mass[i] = MASS.WATER;
  // relief mode and biome: smoothed the same way so they read as regions, not speckle
  const smoothCat = (src, k, passes) => { let a = src.slice();
    for (let p = 0; p < passes; p++){ const out = a.slice();
      for (let cy = 0; cy < CH; cy++) for (let cx = 0; cx < CW; cx++){ const i = cy*CW + cx; if (raw[i] === MASS.WATER) continue;
        const cnt = new Float64Array(k);
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++){ const x = cx + dx, y = cy + dy;
          if (x < 0 || y < 0 || x >= CW || y >= CH || raw[y*CW + x] === MASS.WATER) continue; cnt[a[y*CW + x]]++; }
        let b = a[i]; for (let c = 0; c < k; c++) if (cnt[c] > cnt[b]) b = c; out[i] = b; }
      a = out; }
    return a; };
  const modeS = smoothCat(mode, 3, 2), biomeS = smoothCat(biome, NCLS, 2);
  // --- step 6: shelf levels per cell, region-wide (so a cliff that crosses a square edge is one cliff). Elevation
  // decides where shelves go but contours are never traced: lowland stays level 0 except a rare isolated hill;
  // foothills get a few broad hills (+1); mountains start one level up with up to two stacked shelves on top.
  const level = new Int8Array(CW*CH).fill(-1), ev = new Float32Array(CW*CH), R6 = RELIEF6;
  for (let cy = 0; cy < CH; cy++) for (let cx = 0; cx < CW; cx++){ const i = cy*CW + cx; if (raw[i] !== MASS.WATER) ev[i] = sampler.elevLand(cx*C + C/2, cy*C + C/2); }
  { const sum = new Float64Array((CW + 1)*(CH + 1)), cnt = new Float64Array((CW + 1)*(CH + 1)), I = (x, y) => y*(CW + 1) + x;   // box means of land elevation
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++){ const i = y*CW + x, l = raw[i] !== MASS.WATER ? 1 : 0;
      sum[I(x + 1, y + 1)] = sum[I(x, y + 1)] + sum[I(x + 1, y)] - sum[I(x, y)] + l*ev[i]; cnt[I(x + 1, y + 1)] = cnt[I(x, y + 1)] + cnt[I(x + 1, y)] - cnt[I(x, y)] + l; }
    const r = R6.radius, step = sampler.stepM*R6.stepScale, sLv = seeds.layer('shelves');
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++){ const i = y*CW + x; if (raw[i] === MASS.WATER || river[i]) continue;
      const x0 = Math.max(0, x - r), y0 = Math.max(0, y - r), x1 = Math.min(CW, x + r + 1), y1 = Math.min(CH, y + r + 1);
      const n = cnt[I(x1, y1)] - cnt[I(x0, y1)] - cnt[I(x1, y0)] + cnt[I(x0, y0)], mean = (sum[I(x1, y1)] - sum[I(x0, y1)] - sum[I(x1, y0)] + sum[I(x0, y0)])/Math.max(1, n);
      const rel = (ev[i] - mean)/step + R6.noise*(2*smoothNoise(sLv, x, y, 3) - 1), md = modeS[i];
      level[i] = md === 0 ? (rel > R6.lowHill ? 1 : 0) : md === 1 ? (rel > R6.footHill ? 1 : 0) : 1 + Math.max(0, Math.min(R6.mtnShelves, Math.floor(rel + 1))); } }
  { // merge small shelves into their surroundings, then keep neighbouring cells within one level (stacked, not sheer)
    for (let pass = 0; pass < 2; pass++){ const seen = new Uint8Array(CW*CH);
      for (let i0 = 0; i0 < CW*CH; i0++){ if (level[i0] < 0 || seen[i0]) continue; const comp = [i0], L = level[i0]; seen[i0] = 1;
        for (let k = 0; k < comp.length; k++){ const c = comp[k], x = c % CW, y = (c/CW) | 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const nx = x + dx, ny = y + dy, j = ny*CW + nx; if (nx < 0 || ny < 0 || nx >= CW || ny >= CH || seen[j] || level[j] !== L) continue; seen[j] = 1; comp.push(j); } }
        if (comp.length >= R6.minCells[modeS[i0]]) continue;
        const nb = new Map(); for (const c of comp){ const x = c % CW, y = (c/CW) | 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const nx = x + dx, ny = y + dy, j = ny*CW + nx; if (nx < 0 || ny < 0 || nx >= CW || ny >= CH || level[j] < 0 || level[j] === L) continue; nb.set(level[j], (nb.get(level[j]) || 0) + 1); } }
        let best = -1, bn = 0; for (const [v, n] of nb) if (n > bn){ bn = n; best = v; } if (best >= 0) for (const c of comp) level[c] = best; } }
    for (let changed = true, guard = 0; changed && guard < 20; guard++){ changed = false;
      for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++){ const i = y*CW + x; if (level[i] < 0) continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= CW || ny >= CH) continue; const v = level[ny*CW + nx];
          if (v >= 0 && level[i] > v + 1){ level[i] = v + 1; changed = true; } } } }
    // towns are built on one level: all of a town's squares take the town's most common level (buildings come later)
    const townGroups = (inp.towns && inp.towns.length) ? inp.towns.map(t => t.squares) : (inp.townSquares || []).map(t => [t]);
    for (const sqs of townGroups){ const n = new Map();
      for (const t of sqs) for (let y = 0; y < per; y++) for (let x = 0; x < per; x++){ const v = level[(t.y*per + y)*CW + t.x*per + x]; if (v >= 0) n.set(v, (n.get(v) || 0) + 1); }
      let best = -1, bn = 0; for (const [v, c] of n) if (c > bn){ bn = c; best = v; }
      if (best >= 0) for (const t of sqs) for (let y = 0; y < per; y++) for (let x = 0; x < per; x++){ const i = (t.y*per + y)*CW + t.x*per + x; if (level[i] >= 0) level[i] = best; } }
    // rivers run in the valley: a river cell takes the lowest land level beside it
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i < CW*CH; i++){ if (!river[i]) continue; const x = i % CW, y = (i/CW) | 0; let lo = 99;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= CW || ny >= CH) continue; const v = level[ny*CW + nx]; if (v >= 0) lo = Math.min(lo, v); }
      if (lo < 99) level[i] = lo; } }
  // a town's ground is cleared (replan step 2, 2026-12-05): each town square's central 5×5 cells (20×20 tiles, the size of
  // Emerald's smallest towns) are open ground in the plan — forest and rock there become meadow. Water and rivers stay
  // (the plan check reports them: the town needs moving in the Forge, or a bridge)
  for (const t of (inp.townSquares || [])) for (let cy = TOWN_CORE.lo; cy <= TOWN_CORE.hi; cy++) for (let cx = TOWN_CORE.lo; cx <= TOWN_CORE.hi; cx++){
    const i = (t.y*per + cy)*CW + t.x*per + cx; if (!river[i] && (mass[i] === MASS.FOREST || mass[i] === MASS.ROCK)) mass[i] = MASS.MEADOW; }
  // metrics
  let kept = 0, land = 0; for (let i = 0; i < CW*CH; i++) if (raw[i] !== MASS.WATER){ land++; if (raw[i] === mass[i]) kept++; }
  const patches = [0, 0, 0, 0, 0], sizes = [[], [], [], [], []]; { const seen = new Uint8Array(CW*CH);
    for (let i0 = 0; i0 < CW*CH; i0++){ if (seen[i0]) continue; const m = mass[i0], q = [i0]; seen[i0] = 1; let n = 0;
      while (q.length){ const c = q.pop(); n++; const x = c % CW, y = (c/CW) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= CW || ny >= CH) continue;
          const j = ny*CW + nx; if (!seen[j] && mass[j] === m){ seen[j] = 1; q.push(j); } } }
      patches[m]++; sizes[m].push(n); } }
  let edgePairs = 0, edgeSame = 0;      // across square edges: how often the mass continues on the other side
  for (let cy = 0; cy < CH; cy++) for (let cx = 0; cx < CW; cx++){
    if ((cx + 1) % per === 0 && cx + 1 < CW){ edgePairs++; if (mass[cy*CW + cx] === mass[cy*CW + cx + 1]) edgeSame++; }
    if ((cy + 1) % per === 0 && cy + 1 < CH){ edgePairs++; if (mass[cy*CW + cx] === mass[(cy + 1)*CW + cx]) edgeSame++; } }
  const med = a => a.length ? a.slice().sort((x, y) => x - y)[a.length >> 1] : 0;
  // sea or pond (step 7): river cells and enclosed lakes draw as pond water, water reaching the region's edge or
  // larger than PLAN.seaCells as sea
  const waterKind = new Uint8Array(CW*CH);
  { const seen = new Uint8Array(CW*CH);
    for (let i0 = 0; i0 < CW*CH; i0++){ if (seen[i0] || mass[i0] !== MASS.WATER) continue; const comp = [i0]; seen[i0] = 1; let edge = false;
      for (let k = 0; k < comp.length; k++){ const c = comp[k], x = c % CW, y = (c/CW) | 0; if (x === 0 || y === 0 || x === CW - 1 || y === CH - 1) edge = true;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const nx = x + dx, ny = y + dy, j = ny*CW + nx; if (nx < 0 || ny < 0 || nx >= CW || ny >= CH || seen[j] || mass[j] !== MASS.WATER) continue; seen[j] = 1; comp.push(j); } }
      const sea = edge || comp.length > PLAN.seaCells; for (const c of comp) waterKind[c] = river[c] ? 2 : sea ? 1 : 2; } }
  return { CW, CH, per, cell:C, N, mass, raw, river, mode:modeS, biome:biomeS, grass, level, waterKind, ndviSource:inp.ndvi ? 'NDVI' : 'land cover estimate',
    stats:{ cells:CW*CH, keptFromData:land ? kept/land : 1, fragmentsMerged:merged, edgeContinuity:edgePairs ? edgeSame/edgePairs : 1,
            patches:Object.fromEntries(MASS_NAMES.map((n, k) => [n, patches[k]])), medianPatchCells:Object.fromEntries(MASS_NAMES.map((n, k) => [n, med(sizes[k])])) } };
}
// draws the plan: region view (whole region, cellPx per cell, window outlined) or window view (cells of one 3×3 window,
// square borders, the exact 7-tile seam band shaded, relief mode as hatching, rivers lighter)
function massPlanRGBA(plan, opts = {}){
  const win = opts.window, px = opts.cellPx || (win ? 16 : 3);
  const x0 = win ? win.x0*plan.per : 0, y0 = win ? win.y0*plan.per : 0, cw = win ? win.w*plan.per : plan.CW, ch = win ? win.h*plan.per : plan.CH;
  const W = cw*px, H = ch*px, img = new Uint8ClampedArray(W*H*4), tpx = px/plan.cell;
  for (let cy = 0; cy < ch; cy++) for (let cx = 0; cx < cw; cx++){
    const i = (y0 + cy)*plan.CW + x0 + cx, m = plan.mass[i], md = plan.mode[i];
    let col = plan.river[i] ? [110, 175, 240] : MASS_COLORS[m];
    if (opts.raw) col = MASS_COLORS[plan.raw[i]];
    for (let y = 0; y < px; y++) for (let x = 0; x < px; x++){
      let c = col;
      if (!opts.raw && m !== MASS.WATER && md && ((x + y) % (md === 2 ? 4 : 7) === 0)) c = c.map(v => v*0.6);   // relief hatching
      if (win && opts.showBand){ const tx = ((x0 + cx)*plan.cell + Math.floor(x/tpx)) % plan.N, ty = ((y0 + cy)*plan.cell + Math.floor(y/tpx)) % plan.N;
        if (tx < BAND || ty < BAND || tx >= plan.N - BAND || ty >= plan.N - BAND) c = c.map(v => v*0.8 + 30); }
      const o = ((cy*px + y)*W + cx*px + x)*4; img[o] = c[0]; img[o + 1] = c[1]; img[o + 2] = c[2]; img[o + 3] = 255; }
  }
  const line = (x, y, col) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const o = (y*W + x)*4; img[o] = col[0]; img[o + 1] = col[1]; img[o + 2] = col[2]; };
  const sq = plan.per*px;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x % sq === 0 || y % sq === 0) line(x, y, win ? [200, 60, 60] : [90, 90, 90]);
  if (!win && opts.outline){ const o = opts.outline;
    for (let x = o.x0*sq; x <= (o.x0 + o.w)*sq; x++){ line(x, o.y0*sq, [255, 255, 0]); line(x, (o.y0 + o.h)*sq - 1, [255, 255, 0]); }
    for (let y = o.y0*sq; y <= (o.y0 + o.h)*sq; y++){ line(o.x0*sq, y, [255, 255, 0]); line((o.x0 + o.w)*sq - 1, y, [255, 255, 0]); } }
  return { width:W, height:H, data:img };
}
// ===================== Composition step 3: route missions, square roles, route skeleton =====================
// For every region route: a mission (the beats it offers, decided 2026-11-27), spread over its squares. For every
// square on a route: a role, port cells, a junction for 3+ ports, the main path on the 9×9 cell grid (A* through the
// mass plan, preferring real roads), and the beats placed in cells that suit them, each reached by a trail or hidden
// with none. Rule: every path ends at a port, a junction or a beat. Off-path share is estimated from the cells.
const BEAT = { TRAINER:'trainer', ITEM:'item', HIDDEN_ITEM:'hidden item', BERRY:'berry patch', VIEW:'viewpoint', CROSSING:'crossing',
  LOOP:'detour / loop', CLIMB:'Rock Climb reward', GATE:'field-move gate', HUNT:'tall-grass hunting ground', POCKET:'hidden pocket',
  BASE:'Secret Base spot', CAVE:'cave entrance', LANDMARK:'trailhead landmark' };
const BEAT_GLYPH = { trainer:'T', item:'I', 'hidden item':'i', 'berry patch':'B', viewpoint:'V', crossing:'X', 'detour / loop':'L',
  'Rock Climb reward':'R', 'field-move gate':'G', 'tall-grass hunting ground':'H', 'hidden pocket':'P', 'Secret Base spot':'S', 'cave entrance':'C', 'trailhead landmark':'M' };
const ROUTE_PLAN = { pathWidth:[3, 2, 4, 2, 3], walkTiles:[16, 4, 16, 6, 0], maxBeatsPerSquare:7, cost:[1, 2.5, 1.2, 4, 10], meander:0.6,
  // Rock Climb rewards per route: 1 if hilly; 2 if more than half its squares are mountain land; 3 if that and long
  climb:{ hillyShare:0.25, mtnSquareCells:0.5, mtnRouteShare:0.5, longRoute:6 },
  // towns: their own small mission, in the edge cells (buildings take the middle); no trainers, Secret Bases, caves or hunting grounds
  town:{ hiddenPerSquare:1, itemBalls:1, berryGreenCells:20, gateMinSquares:2, ring:3 } };
function planRoutes(inp, plan){
  const N = inp.N || 36, per = plan.per, CW = plan.CW, seeds = makeSeeds(inp.seed || 0, inp.version || VERSION);
  const sqId = (x, y) => y*inp.gridW + x, cellAt = (sx, sy, cx, cy) => (sy*per + cy)*CW + sx*per + cx;
  const links = new Map(), ports = new Map();       // sqId → {side: cell index along that edge}
  const townSetP = new Set((inp.townSquares || []).map(q => q.y*inp.gridW + q.x));
  const addPort = (sq, side, t) => { const k = sqId(sq.x, sq.y); if (!ports.has(k)) ports.set(k, {}); ports.get(k)[side] = t; };
  const roadCross = (a, b, horiz) => {              // where a real road crosses the shared edge, in cells along it
    for (const road of inp.roads || []) for (let k = 0; k + 1 < road.pts.length; k++){
      const p0 = road.pts[k], p1 = road.pts[k + 1];
      if (horiz){ const ex = b.x; if ((p0.x - ex)*(p1.x - ex) > 0 || p0.x === p1.x) continue;
        const y = p0.y + (p1.y - p0.y)*(ex - p0.x)/(p1.x - p0.x); if (y >= a.y && y < a.y + 1) return Math.min(per - 1, Math.floor((y - a.y)*per)); }
      else { const ey = b.y; if ((p0.y - ey)*(p1.y - ey) > 0 || p0.y === p1.y) continue;
        const x = p0.x + (p1.x - p0.x)*(ey - p0.y)/(p1.y - p0.y); if (x >= a.x && x < a.x + 1) return Math.min(per - 1, Math.floor((x - a.x)*per)); }
    }
    return -1; };
  for (const l of inp.links || []){
    let a = l.a, b = l.b; if (a.x > b.x || a.y > b.y) [a, b] = [b, a];
    const key = sqId(a.x, a.y) + ':' + sqId(b.x, b.y); if (links.has(key)) continue; links.set(key, { a, b });
    const horiz = a.y === b.y, road = roadCross(a, b, horiz);
    const r = mulberry32(seeds.edge(sqId(a.x, a.y), sqId(b.x, b.y)))();
    const t = road >= 0 ? Math.min(per - 3, Math.max(2, road)) : 2 + Math.floor(r*(per - 4));   // keep ports off the corners
    if (horiz){ addPort(a, 'E', t); addPort(b, 'W', t); } else { addPort(a, 'S', t); addPort(b, 'N', t); }
    // a level landing where the route crosses the edge: the cells within 2 of the edge, a row either side of the port,
    // share the lower level, so no stairs land in the 7-tile seam band (step 6). This edits the shared plan once.
    if (plan.level){ const lv = (x, y) => plan.level[y*CW + x];
      const ex = horiz ? b.x*per : a.x*per + t, ey = horiz ? a.y*per + t : b.y*per;      // first cell on b's side (global)
      const ax = horiz ? ex - 1 : ex, ay = horiz ? ey : ey - 1, L = [lv(ax, ay), lv(ex, ey)].filter(v => v >= 0);
      // a town keeps its level: then only the route's side is brought to it
      const tA = townSetP.has(sqId(a.x, a.y)), tB = townSetP.has(sqId(b.x, b.y));
      if (L.length){ const lo = tA && lv(ax, ay) >= 0 ? lv(ax, ay) : tB && lv(ex, ey) >= 0 ? lv(ex, ey) : Math.min(...L);
        for (let d = -2; d < 2; d++) for (let w = -1; w <= 1; w++){ const x = horiz ? ex + d : ex + w, y = horiz ? ey + w : ey + d;
          if ((d < 0 ? tA : tB) || x < 0 || y < 0 || x >= CW || y >= plan.CH || plan.level[y*CW + x] < 0) continue;
          if (tA || tB ? plan.level[y*CW + x] !== lo : plan.level[y*CW + x] > lo) plan.level[y*CW + x] = lo; } } }
  }
  const townSet = new Set((inp.townSquares || []).map(q => sqId(q.x, q.y)));
  const routeOf = new Map(); for (const r of inp.routes || []) for (const q of r.squares) if (!routeOf.has(sqId(q.x, q.y))) routeOf.set(sqId(q.x, q.y), r);
  // square facts from the mass plan
  const facts = (sx, sy) => { const f = { mass:[0, 0, 0, 0, 0], mode:[0, 0, 0], river:0, road:false };
    for (let cy = 0; cy < per; cy++) for (let cx = 0; cx < per; cx++){ const i = cellAt(sx, sy, cx, cy); f.mass[plan.mass[i]]++; f.mode[plan.mode[i]]++; if (plan.river[i]) f.river++; }
    f.road = (inp.roads || []).some(road => road.pts.some(p => p.x >= sx && p.x < sx + 1 && p.y >= sy && p.y < sy + 1));
    return f; };
  // --- missions: beats per route, spread over its squares by fit ---
  const squares = new Map();                       // sqId → square plan
  for (const [k, pt] of ports){ const sx = k % inp.gridW, sy = Math.floor(k/inp.gridW); if (townSet.has(k)) continue;
    squares.set(k, { x:sx, y:sy, ports:pt, facts:facts(sx, sy), beats:[], route:routeOf.get(k) || null }); }
  const missions = [], dropped = [], moved = [];
  const climbCount = sqs => { const C = ROUTE_PLAN.climb, L = sqs.length;
    const mtnSq = sqs.filter(q => q.facts.mode[2] > C.mtnSquareCells*per*per).length;
    if (mtnSq > C.mtnRouteShare*L) return L >= C.longRoute ? 3 : 2;
    return sqs.reduce((a, q) => a + q.facts.mode[1] + q.facts.mode[2], 0) >= C.hillyShare*L*per*per ? 1 : 0; };
  // a beat that doesn't fit its route goes to the nearest square (any route) with room, rather than being dropped
  const sqDist = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  const roomy = q => q.beats.length < ROUTE_PLAN.maxBeatsPerSquare;
  for (const r of inp.routes || []){
    const sqs = r.squares.map(q => squares.get(sqId(q.x, q.y))).filter(Boolean); if (!sqs.length) continue;
    const L = sqs.length, rnd = mulberry32(hash32(seeds.layer('mission'), r.id));
    const sum = k => sqs.reduce((a, q) => a + q.facts.mass[k], 0), modeSum = k => sqs.reduce((a, q) => a + q.facts.mode[k], 0);
    const want = [[BEAT.TRAINER, Math.max(1, Math.round(L*1.2))], [BEAT.ITEM, Math.ceil(L*0.5)], [BEAT.HIDDEN_ITEM, Math.ceil(L*0.5)],
      [BEAT.BERRY, sum(0) > 20 ? Math.max(1, Math.floor(L/4)) : 0], [BEAT.VIEW, 1], [BEAT.LOOP, Math.max(1, Math.floor(L/3))],
      [BEAT.CLIMB, climbCount(sqs)], [BEAT.GATE, Math.ceil(L/3)], [BEAT.HUNT, sum(0) > 30 ? 1 : 0],
      [BEAT.POCKET, Math.ceil(L/2)], [BEAT.BASE, sum(1) + sum(3) > 20 ? Math.max(1, Math.floor(L/3)) : 0], [BEAT.CAVE, modeSum(2) > 30 ? 1 : 0]];
    const crossings = sqs.filter(q => q.facts.river > 0).length; if (crossings) want.push([BEAT.CROSSING, crossings]);
    const fit = (q, b) => { const m = q.facts.mass, md = q.facts.mode;
      return b === BEAT.HUNT || b === BEAT.BERRY ? m[0] : b === BEAT.CLIMB ? md[1] + 2*md[2] : b === BEAT.CAVE ? md[2] + m[3]
           : b === BEAT.BASE ? m[1] + m[3] : b === BEAT.CROSSING ? q.facts.river*10 : b === BEAT.VIEW ? md[1] + md[2] + m[4] : 10; };
    const counts = {};
    for (const [b, n] of want){ counts[b] = n;
      for (let j = 0; j < n; j++){
        let best = null, bs = -Infinity;
        for (const q of sqs){ const load = q.beats.length; if (load >= ROUTE_PLAN.maxBeatsPerSquare) continue;
          if (b === BEAT.CROSSING && (!q.facts.river || q.beats.includes(b))) continue;
          const sc = fit(q, b) - 6*load - 8*q.beats.filter(x => x === b).length + 4*rnd(); if (sc > bs){ bs = sc; best = q; } }
        if (!best && b !== BEAT.CROSSING){ let bd = Infinity;
          for (const q of squares.values()){ if (!roomy(q)) continue; const d = Math.min(...sqs.map(o => sqDist(o, q))); if (d < bd){ bd = d; best = q; } }
          if (best) moved.push(`${r.name || 'route ' + (r.id + 1)}: ${b} → square ${best.x},${best.y}`); }
        if (best) best.beats.push(b); else dropped.push(`${r.name || 'route ' + (r.id + 1)}: ${b}`);
      } }
    const weather = r.weather && !['sunny', 'clouds', 'shade'].includes(r.weather) ? r.weather : null;
    if (weather) for (const q of sqs) q.weather = weather;
    missions.push({ route:r.id, name:r.name || `route ${r.id + 1}`, squares:L, beats:counts, weather });
  }
  // --- per square: role, junction, main path, beats in cells, trails ---
  const issues = [], misfits = [];
  function placeBeat(q, b){
    const { path, trail, cellOf, rs } = q.ctx, onPath = c => path.has(c) || trail.has(c), spine = path.size ? path : trail;
    const near = (c, set) => { const cx = c % per, cy = (c/per) | 0; let d = Infinity; for (const p of set){ d = Math.min(d, Math.abs(p % per - cx) + Math.abs(((p/per) | 0) - cy)); } return d; };
    {
      let best = null, bs = -Infinity;
      for (let cy = 1; cy < per - 1; cy++) for (let cx = 1; cx < per - 1; cx++){
        const c = cy*per + cx, i = cellOf(cx, cy), m = plan.mass[i], md = plan.mode[i], d = spine.size ? near(c, spine) : 3;
        if (q.cells.some(e => e.c === c) || m === 4 && b !== BEAT.CROSSING) continue;   // viewpoints too stand on land (replan step 2)
        // spread beats out: never next to another beat, and trainers at least 3 cells apart (their sightlines)
        if (q.cells.some(e => Math.max(Math.abs(e.c % per - cx), Math.abs(((e.c/per) | 0) - cy)) <= (b === BEAT.TRAINER && e.beat === BEAT.TRAINER ? 2 : 1))) continue;
        let sc = rs()*0.5;
        if (b === BEAT.TRAINER) sc += onPath(c) ? 3 : d === 1 ? 2 : -5;                        // beside or on the path, in its line of sight
        else if (b === BEAT.BERRY){ const nextTo = mm => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => plan.mass[cellOf(cx + dx, cy + dy)] === mm);
          sc += (m === 0 ? 2 : -3) + (nextTo(1) || nextTo(3) ? 3 : 0) + (d >= 2 && d <= 3 ? 1 : d === 1 ? 0 : -2); }   // by forest or rock, off the path
        else if (b === BEAT.CROSSING) sc += plan.river[i] && onPath(c) ? 6 : plan.river[i] ? 2 : -9;
        else if (b === BEAT.HUNT) sc += (m === 0 ? 3 : -3) + (d >= 1 && d <= 3 ? 1 : 0);
        else if (b === BEAT.CLIMB) sc += md*2 + (m === 3 ? 2 : 0) + (d >= 2 ? 1 : -2);
        else if (b === BEAT.CAVE) sc += (md === 2 ? 3 : 0) + (m === 3 ? 3 : -2) + (d >= 2 ? 1 : 0);
        else if (b === BEAT.BASE) sc += (m === 1 || m === 3 ? 3 : -2) + (d >= 2 ? 1 : 0);
        else if (b === BEAT.VIEW) sc += md*1.5 + (m === 3 ? 1 : 0) + (d >= 2 ? 1.5 : 0);
        else sc += (d >= 2 && d <= 4 ? 3 : d > 4 ? 1 : -4) + (m === 1 || m === 3 ? 0.5 : 0);   // items, pockets, gates, loops: off the path
        if (sc > bs){ bs = sc; best = c; } }
      if (best === null) return false;
      q.cells.push({ c:best, beat:b }); return true;
    }
  }

  const isSea = f => f.mass[4] >= 0.6*per*per, isWild = f => !isSea(f) && !f.road && (f.mass[1] + f.mass[2] + f.mass[3]) >= 0.6*(per*per - f.mass[4]);
  const sideStep = { E:[1, 0], W:[-1, 0], S:[0, 1], N:[0, -1] };
  for (const q of squares.values()){
    const { x:sx, y:sy } = q, f = q.facts, rs = mulberry32(seeds.square(sx, sy));
    const sides = Object.keys(q.ports), cellOf = (cx, cy) => cellAt(sx, sy, cx, cy);
    const portCell = s => { const t = q.ports[s]; return s === 'E' ? [per - 1, t] : s === 'W' ? [0, t] : s === 'S' ? [t, per - 1] : [t, 0]; };
    const sea = isSea(f);                            // mostly water: crossed by Surf
    const wild = isWild(f);
    const total = per*per - f.mass[4], mtn = f.mode[1] + f.mode[2];
    const pm = sides.map(s => { const [cx, cy] = portCell(s); return plan.mass[cellOf(cx, cy)]; });
    q.role = sea ? 'sea route' : wild ? 'wild' : sides.length >= 3 ? 'junction' : f.river > 0 ? 'river crossing' : mtn > 0.5*total ? 'climb'
           : (pm.length === 2 && pm[0] !== pm[1]) ? 'transition' : 'traverse';
    q.wild = wild;
    const cost = (cx, cy) => { const i = cellOf(cx, cy), m = plan.mass[i];
      let c = plan.river[i] ? (q.beats.includes(BEAT.CROSSING) ? 3 : 10) : ROUTE_PLAN.cost[m];
      if (plan.mode[i] === 2) c += 1.5;
      return c + ROUTE_PLAN.meander*smoothNoise(seeds.layer('routeMeander'), sx*per + cx, sy*per + cy, 3); };
    const astar = (from, to, extra) => {           // 4-neighbour A* on the 9×9 cells
      const D = new Float64Array(per*per).fill(Infinity), P = new Int16Array(per*per).fill(-1), open = [[0, from[1]*per + from[0]]];
      D[from[1]*per + from[0]] = 0;
      while (open.length){ open.sort((a, b) => a[0] - b[0]); const [, c] = open.shift(); const cx = c % per, cy = (c/per) | 0;
        if (cx === to[0] && cy === to[1]) break;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= per || ny >= per) continue;
          const lc = plan.level && plan.level[cellOf(nx, ny)] !== plan.level[cellOf(cx, cy)] ? RELIEF6.levelCost*(ny === cy ? 2 : 1) : 0;   // stairs are a cost; crossing an east/west face (no side stairs) twice as much
          const n = ny*per + nx, nd = D[c] + cost(nx, ny) + lc + (extra ? extra(nx, ny) : 0);
          if (nd < D[n]){ D[n] = nd; P[n] = c; open.push([nd + Math.abs(nx - to[0]) + Math.abs(ny - to[1]), n]); } } }
      const out = []; let c = to[1]*per + to[0]; if (D[c] === Infinity) return out;
      while (c >= 0){ out.push(c); c = P[c]; }
      return out.reverse(); };
    // junction: 3+ ports meet at the cheapest open cell near the centre
    let junction = null;
    if (sides.length >= 3){ let best = Infinity;
      for (let cy = 2; cy <= per - 3; cy++) for (let cx = 2; cx <= per - 3; cx++){ const c = cost(cx, cy) + 0.6*(Math.abs(cx - 4) + Math.abs(cy - 4)); if (c < best){ best = c; junction = [cx, cy]; } } }
    const path = new Set(), trail = new Set();
    // a path never just stops where a wild square begins: it ends at a trailhead landmark a few cells in from that
    // edge (a cave mouth on rock or mountain, ruins on sand, a great tree in forest, a big rock with a sign on meadow),
    // and a trail carries on from the landmark into the wild square
    q.landmarks = [];
    const wildSide = sd => { const [dx, dy] = sideStep[sd], o = squares.get(sqId(sx + dx, sy + dy)); return !!(o && isWild(o.facts)); };
    const ends = [];                                 // where the path runs to: ports, or trailheads standing in for wild ports
    if (!wild && !sea) for (const sd of sides){
      if (!wildSide(sd)){ ends.push(portCell(sd)); continue; }
      const [px, py] = portCell(sd), [dx, dy] = sideStep[sd]; let th = null;
      for (let k = 2; k <= 3 && !th; k++) for (const off of [0, 1, -1, 2, -2]){ const tx = px - dx*k + (dy ? off : 0), ty = py - dy*k + (dx ? off : 0);
        if (tx < 1 || ty < 1 || tx > per - 2 || ty > per - 2 || plan.mass[cellOf(tx, ty)] === 4) continue; th = [tx, ty]; break; }
      if (!th) th = [px - dx*2, py - dy*2];
      const i = cellOf(th[0], th[1]), m = plan.mass[i], md = plan.mode[i];
      const kind = m === 3 || md === 2 ? 'cave mouth' : m === 2 ? 'ruins' : m === 1 ? 'great tree' : 'big rock with a sign';
      q.landmarks.push({ c:th[1]*per + th[0], beat:BEAT.LANDMARK, kind, side:sd });
      ends.push(th);
      for (const c of astar(th, [px, py])) trail.add(c);
    }
    else for (const sd of sides) ends.push(portCell(sd));
    if (ends.length >= 3 && !junction){ let best = Infinity;
      for (let cy = 2; cy <= per - 3; cy++) for (let cx = 2; cx <= per - 3; cx++){ const c = cost(cx, cy) + 0.6*(Math.abs(cx - 4) + Math.abs(cy - 4)); if (c < best){ best = c; junction = [cx, cy]; } } }
    if (ends.length < 3) junction = null;
    const spineSet = wild ? trail : path;
    if (ends.length === 2){ for (const c of astar(ends[0], ends[1])) spineSet.add(c); }
    else if (ends.length >= 3){ for (const e of ends) for (const c of astar(e, junction)) spineSet.add(c); }   // wild: trails meet, no spine
    else if (ends.length === 1 && sides.length === 1 && !q.landmarks.length){ const [cx, cy] = ends[0]; let end = [Math.min(per - 3, Math.max(2, cx)), Math.min(per - 3, Math.max(2, cy))];
      { let bd = Infinity, pick = null;             // the reward stands on land: the nearest dry cell (replan step 2, 2026-12-05)
        for (let y = 2; y <= per - 3; y++) for (let x = 2; x <= per - 3; x++){ const i = cellAt(q.x, q.y, x, y); if (plan.mass[i] === MASS.WATER || plan.river[i]) continue;
          const d = Math.abs(x - end[0]) + Math.abs(y - end[1]); if (d < bd){ bd = d; pick = [x, y]; } }
        if (pick) end = pick; }
      for (const c of astar(ends[0], end)) spineSet.add(c); q.deadEnd = end; }
    for (const e of q.landmarks) path.has(e.c) || trail.has(e.c) || (wild ? trail : path).add(e.c);
    q.ctx = { path, trail, junction, sides, portCell, cellOf, rs, astar };
    q.cells = [...q.landmarks];
    for (const b of q.beats) if (!placeBeat(q, b)) misfits.push({ q, b });
  }
  // beats with no cell in their square move to the next square along the route with room, else the nearest square
  for (const { q, b } of misfits){
    const rq = q.route ? q.route.squares.map(o => squares.get(sqId(o.x, o.y))).filter(Boolean) : [];
    const at = rq.indexOf(q), order = [];
    for (let k = 1; k < rq.length; k++){ if (at + k < rq.length) order.push(rq[at + k]); if (at - k >= 0) order.push(rq[at - k]); }
    order.push(...[...squares.values()].filter(o => o !== q && !rq.includes(o)).sort((a, c) => sqDist(a, q) - sqDist(c, q)));
    const to = b === BEAT.CROSSING ? null : order.find(o => o.cells.length < ROUTE_PLAN.maxBeatsPerSquare && placeBeat(o, b));
    if (to){ to.beats.push(b); q.beats.splice(q.beats.indexOf(b), 1); moved.push(`${q.x},${q.y}: ${b} → square ${to.x},${to.y}`); }
    else { issues.push(`${q.x},${q.y}: no cell for ${b}`); dropped.push(`${q.x},${q.y}: ${b}`); }
  }
  for (const q of squares.values()){
    const { x:sx, y:sy } = q, { path, trail, junction, sides, portCell, astar, cellOf } = q.ctx;
    const onPath = c => path.has(c) || trail.has(c), spine = path.size ? path : trail;
    // a square with one exit: its path is a deliberate dead end, so the end gets a reward (an item) if no beat is there
    if (q.deadEnd){ const ec = q.deadEnd[1]*per + q.deadEnd[0];
      if (!q.cells.some(e => e.c === ec)){ for (let k = q.cells.length - 1; k >= 0; k--){ const e = q.cells[k];
          if (Math.max(Math.abs(e.c % per - q.deadEnd[0]), Math.abs(((e.c/per) | 0) - q.deadEnd[1])) <= 1) q.cells.splice(k, 1); }
        q.cells.push({ c:ec, beat:BEAT.ITEM, deadEnd:true }); } }
    // trails to beats that sit off the path (hidden ones get none); a loop rejoins the path further along
    for (const e of q.cells){
      if (onPath(e.c) || !spine.size) continue;
      if (e.beat === BEAT.HIDDEN_ITEM || e.beat === BEAT.POCKET){ e.hidden = true; continue; }
      let best = null, bd = Infinity; for (const p of spine){ const d = Math.abs(p % per - e.c % per) + Math.abs(((p/per) | 0) - ((e.c/per) | 0)); if (d < bd){ bd = d; best = p; } }
      const tr = astar([best % per, (best/per) | 0], [e.c % per, (e.c/per) | 0], (nx, ny) => path.has(ny*per + nx) ? 3 : 0);
      for (const c of tr) if (!path.has(c)) trail.add(c);
      if (e.beat === BEAT.LOOP){ let far = null, fd = -1;
        for (const p of spine){ const d = Math.abs(p % per - best % per) + Math.abs(((p/per) | 0) - ((best/per) | 0)); if (d > fd && d <= 6){ fd = d; far = p; } }
        if (far !== null) for (const c of astar([e.c % per, (e.c/per) | 0], [far % per, (far/per) | 0], (nx, ny) => path.has(ny*per + nx) || trail.has(ny*per + nx) ? 3 : 0)) if (!path.has(c)) trail.add(c);
      }
    }
    // path purpose: every end of the path and trail network is a port, the junction or a beat
    const net = new Set([...path, ...trail]), ends = [];
    const portCells = new Set(sides.map(s => { const [cx, cy] = portCell(s); return cy*per + cx; }));
    for (const c of net){ let deg = 0; const cx = c % per, cy = (c/per) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const nx = cx + dx, ny = cy + dy; if (nx >= 0 && ny >= 0 && nx < per && ny < per && net.has(ny*per + nx)) deg++; }
      if (deg <= 1 && !portCells.has(c) && !(junction && c === junction[1]*per + junction[0]) && !q.cells.some(e => e.c === c)) ends.push(c); }
    for (const c of ends) issues.push(`${sx},${sy}: path ends at cell ${c % per},${(c/per) | 0} with no purpose`);
    // off-path share, estimated from land cells: path tiles = path cells × width × 4 (water is surfed, so left out)
    let walk = 0, pathT = 0;
    for (let cy = 0; cy < per; cy++) for (let cx = 0; cx < per; cx++){ const c = cy*per + cx, i = cellOf(cx, cy), m = plan.mass[i];
      if (m === 4) continue;
      walk += net.has(c) ? 16 : ROUTE_PLAN.walkTiles[m];
      if (path.has(c)) pathT += ROUTE_PLAN.pathWidth[m]*4; }
    q.path = [...path]; q.trail = [...trail]; q.junction = junction; q.portCells = [...portCells];
    q.offPath = walk >= 32 ? Math.max(0, 1 - pathT/walk) : null; q.ends = ends;
  }
  const list = [...squares.values()], offs = list.map(q => q.offPath).filter(v => v !== null).sort((a, b) => a - b);
  for (const q of list) delete q.ctx;
  // --- towns: hidden items, an item ball, a berry patch near green land, a field-move gate in bigger towns ---
  const TP = ROUTE_PLAN.town, towns = [];
  let townGroups = (inp.towns || []).map(t => ({ id:t.id, name:t.name, squares:t.squares }));
  if (!townGroups.length && (inp.townSquares || []).length){        // no grouping given: join adjacent town squares
    const left = [...townSet]; while (left.length){ const g = [left.pop()];
      for (let k = 0; k < g.length; k++){ const gx = g[k] % inp.gridW, gy = (g[k]/inp.gridW) | 0;
        for (let j = left.length - 1; j >= 0; j--){ const lx = left[j] % inp.gridW, ly = (left[j]/inp.gridW) | 0;
          if (Math.abs(lx - gx) + Math.abs(ly - gy) === 1) g.push(left.splice(j, 1)[0]); } }
      townGroups.push({ id:townGroups.length, name:`town ${townGroups.length + 1}`, squares:g.map(k => ({ x:k % inp.gridW, y:(k/inp.gridW) | 0 })) }); } }
  for (const t of townGroups){
    const tsq = t.squares.map(o => { const k = sqId(o.x, o.y), pt = ports.get(k) || {};
      const inner = new Set(t.squares.filter(u => Math.abs(u.x - o.x) + Math.abs(u.y - o.y) === 1).map(u => u.x > o.x ? 'E' : u.x < o.x ? 'W' : u.y > o.y ? 'S' : 'N'));
      return { x:o.x, y:o.y, ports:pt, inner, facts:facts(o.x, o.y), cells:[], rs:mulberry32(hash32(seeds.square(o.x, o.y), 77)) }; });
    const n = tsq.length, green = tsq.reduce((a, q) => a + q.facts.mass[0] + q.facts.mass[1], 0);
    const want = [[BEAT.HIDDEN_ITEM, Math.round(TP.hiddenPerSquare*n)], [BEAT.ITEM, TP.itemBalls],
                  [BEAT.BERRY, green > TP.berryGreenCells ? 1 : 0], [BEAT.GATE, n >= TP.gateMinSquares ? 1 : 0]];
    const placeTown = (q, b) => { let best = null, bs = -Infinity; const C = (per - 1) >> 1;
      const portCs = Object.entries(q.ports).map(([sd, v]) => sd === 'E' ? [per - 2, v] : sd === 'W' ? [1, v] : sd === 'S' ? [v, per - 2] : [v, 1]);
      for (let cy = 1; cy < per - 1; cy++) for (let cx = 1; cx < per - 1; cx++){
        const c = cy*per + cx, ring = Math.max(Math.abs(cx - C), Math.abs(cy - C)), i = cellAt(q.x, q.y, cx, cy);
        if (ring !== TP.ring || plan.mass[i] === 4) continue;
        // the outer edge only: not the side facing another square of the same town, and clear of where routes come in
        const side = cx === 1 ? 'W' : cx === per - 2 ? 'E' : cy === 1 ? 'N' : 'S'; if (q.inner.has(side)) continue;
        if (portCs.some(([px, py]) => Math.max(Math.abs(px - cx), Math.abs(py - cy)) <= 1)) continue;
        if (q.cells.some(e => Math.max(Math.abs(e.c % per - cx), Math.abs(((e.c/per) | 0) - cy)) <= 1)) continue;
        const corner = (cx === 1 || cx === per - 2) && (cy === 1 || cy === per - 2);
        let sc = q.rs()*0.5 + (b === BEAT.HIDDEN_ITEM && corner ? 2 : 0) + (b === BEAT.BERRY ? (plan.mass[i] <= 1 ? 3 : -2) : 0) + (b === BEAT.GATE && plan.mass[i] === 1 ? 2 : 0);
        if (sc > bs){ bs = sc; best = c; } }
      if (best === null) return false;
      q.cells.push({ c:best, beat:b, hidden:b === BEAT.HIDDEN_ITEM }); return true; };
    const counts = {};
    for (const [b, k] of want){ counts[b] = k;
      for (let j = 0; j < k; j++){ const order = [...tsq].sort((a, c) => a.cells.length - c.cells.length);
        if (!order.some(q => placeTown(q, b))){ dropped.push(`${t.name}: ${b}`); } } }
    for (const q of tsq) delete q.rs;
    towns.push({ id:t.id, name:t.name, squares:tsq.map(q => ({ x:q.x, y:q.y, cells:q.cells })), beats:counts });
  }
  return { per, squares:list, towns, missions, issues, dropped, moved,
    stats:{ squares:list.length, roles:list.reduce((a, q) => (a[q.role] = (a[q.role] || 0) + 1, a), {}), beats:list.reduce((a, q) => a + q.cells.length, 0),
            purposeIssues:issues.filter(s => s.includes('no purpose')).length, offPathMedian:offs.length ? offs[offs.length >> 1] : null,
            offPathAtTarget:offs.filter(v => v >= 0.8).length, offPathMeasured:offs.length, beatsDropped:dropped.length, beatsMoved:moved.length,
            townBeats:towns.reduce((a, t) => a + t.squares.reduce((b, q) => b + q.cells.length, 0), 0) } };
}
// draws the route plan over the mass plan for a window: path cells (orange), trails (pale), ports, junction, beats
function routePlanRGBA(plan, rp, opts = {}){
  const base = massPlanRGBA(plan, opts), win = opts.window, px = opts.cellPx || 16, W = base.width, img = base.data, per = plan.per, labels = [];
  const fill = (gx, gy, col, inset) => { const ox = (gx - win.x0*per)*px, oy = (gy - win.y0*per)*px;
    if (ox < 0 || oy < 0 || ox >= W || oy >= base.height) return;
    for (let y = inset; y < px - inset; y++) for (let x = inset; x < px - inset; x++){ const o = ((oy + y)*W + ox + x)*4; img[o] = col[0]; img[o + 1] = col[1]; img[o + 2] = col[2]; } };
  for (const q of rp.squares){
    if (q.x < win.x0 || q.y < win.y0 || q.x >= win.x0 + win.w || q.y >= win.y0 + win.h) continue;
    const gx0 = q.x*per, gy0 = q.y*per, at = c => [gx0 + c % per, gy0 + ((c/per) | 0)];
    for (const c of q.trail){ const [gx, gy] = at(c); fill(gx, gy, [250, 235, 170], 5); }
    for (const c of q.path){ const [gx, gy] = at(c); fill(gx, gy, [235, 140, 40], 3); }
    for (const c of q.portCells){ const [gx, gy] = at(c); fill(gx, gy, [200, 40, 40], 5); }
    if (q.junction){ fill(gx0 + q.junction[0], gy0 + q.junction[1], [120, 40, 160], 4); }
    for (const c of q.ends){ const [gx, gy] = at(c); fill(gx, gy, [255, 0, 255], 2); }
    for (const e of q.cells){ const [gx, gy] = at(e.c); labels.push({ x:(gx - win.x0*per)*px + px/2, y:(gy - win.y0*per)*px + px/2, text:BEAT_GLYPH[e.beat] || '?', hidden:!!e.hidden }); }
    labels.push({ x:(q.x - win.x0)*per*px + 4, y:(q.y - win.y0)*per*px + 12, text:`${q.role}${q.weather ? ' · ' + q.weather : ''}${q.offPath === null ? '' : ` · off-path ~${Math.round(q.offPath*100)}%`}`, role:true });
  }
  for (const t of rp.towns || []) for (const q of t.squares){
    if (q.x < win.x0 || q.y < win.y0 || q.x >= win.x0 + win.w || q.y >= win.y0 + win.h) continue;
    for (const e of q.cells){ const gx = q.x*per + e.c % per, gy = q.y*per + ((e.c/per) | 0);
      labels.push({ x:(gx - win.x0*per)*px + px/2, y:(gy - win.y0*per)*px + px/2, text:BEAT_GLYPH[e.beat] || '?', hidden:!!e.hidden }); }
    labels.push({ x:(q.x - win.x0)*per*px + 4, y:(q.y - win.y0)*per*px + 12, text:`town · ${t.name}`, role:true });
  }
  return { ...base, labels };
}
// Real-tile preview (proto-7): draws each map with real Emerald metatiles (General + Petalburg for now), chosen by the
// model that tools/build_tile_model.py learns from the vanilla routes. Each tile gets a class; the metatile is picked
// from what Emerald uses for that class given which neighbours share it and the metatiles already placed to the west
// and north, falling back to coarser contexts when an exact one was never seen. `approx` counts tiles that had to fall
// back past the neighbour-shape level (a sign the shape has no real-tile equivalent).
const REAL_CLASS = { [TILE.OPEN]:'G', [TILE.VERGE]:'G', [TILE.PATH]:'P', [TILE.TREE]:'T', [TILE.ROCK]:'C', [TILE.WATER]:'W',
  [TILE.BRIDGE]:'P', [TILE.CLIFF]:'C', [TILE.LEDGE_S]:'s', [TILE.LEDGE_E]:'e', [TILE.LEDGE_W]:'w', [TILE.STAIRS]:'S',
  [TILE.SIDE_STAIRS]:'S', [TILE.TALL_GRASS]:'H', [TILE.LONG_GRASS]:'H', [TILE.LEDGE_CORNER]:'C', [TILE.ROCK_CLIMB]:'C' };
// opts.allow(i, m): may metatile m go at tile i (e.g. General only in the seam band); opts.consistent: when only a
// coarse context is known (level 3+), prefer a metatile this map already uses for that class, so one map doesn't mix
// two kinds of tree, water or rock (step 7)
function placeRealTiles(cl, W, H, model, salt, opts = {}){
  const out = new Int16Array(W*H), lv = new Uint8Array(W*H), allow = opts.allow, usedBy = {}, R = opts.adj || null;
  let illegal = 0, backtracks = 0;
  const keysAt = (i, x, y, c) => { let mask = 0, bit = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++){
      if (!dx && !dy) continue; const nx = x + dx, ny = y + dy;
      const same = nx < 0 || ny < 0 || nx >= W || ny >= H ? true : cl[ny*W + nx] === c;
      if (same) mask |= 1 << bit; bit++; }
    const wid = x > 0 ? out[i - 1] : -1, nid = y > 0 ? out[i - W] : -1;
    return [`${c}${mask}|${wid}|${nid}`, `${c}${mask}|${wid}|`, `${c}${mask}||${nid}`, `${c}${mask}`, c]; };
  // legal-only (step 7, adjacency rules): a metatile may go here only if Emerald puts it east of the tile to the west
  // and below the tile to the north, and if something of the right class can still legally follow it to the east
  // (also fitting under the tile to the north-east) and to the south
  let look = 2;                                       // how far to look ahead: 2 east and south, 1 east only, 0 none
  const okNb = (i, m) => { if (!R) return true; const x = i % W, y = (i/W) | 0;
    if (x > 0 && !R.legalE(out[i - 1], m)) return false;
    if (y > 0 && !R.legalS(out[i - W], m)) return false;
    if (look >= 1 && x < W - 1 && !R.canE(m, cl[i + 1], y > 0 ? out[i - W + 1] : -1)) return false;
    if (look >= 2 && y < H - 1 && !R.canS(m, cl[i + W])) return false;
    // a run of one class must be able to end in what comes after it: e.g. a kind of tall grass that Emerald only ever
    // continues with itself can't start a field that has grass below it
    if (look >= 2){ const c = cl[i];
      if (y < H - 1 && cl[i + W] === c){ let k = i + W; while (k < W*H && cl[k] === c && k < i + 8*W) k += W; if (k < W*H && cl[k] !== c && !R.canS2(m, c, cl[k])) return false; }
      if (x < W - 1 && cl[i + 1] === c){ let k = i + 1, n = 0; while (n < 8 && (k % W) && cl[k] === c){ k++; n++; } if ((k % W) && cl[k] !== c && !R.canE2(m, c, cl[k])) return false; } }
    return true; };
  const pickW = (e, x, y) => { let tot = 0; for (const [, n] of e) tot += n; let r = hash32(salt, x, y) % Math.max(1, tot);
    for (const [m, n] of e){ if (r < n) return m; r -= n; } return e[0][0]; };
  const choose = (i, exclude) => { const x = i % W, y = (i/W) | 0, c = cl[i];
    if (opts.fixed && opts.fixed[i] >= 0 && !(exclude && exclude.has(opts.fixed[i])) && (!allow || allow(i, opts.fixed[i])) && okNb(i, opts.fixed[i])){ out[i] = opts.fixed[i]; lv[i] = 0; return true; }
    const keys = keysAt(i, x, y, c);
    for (let k = 0; k < 5; k++){ let e = model.levels[k][keys[k]] || (opts.fallback && opts.fallback.levels[k][keys[k]]); if (!e) continue;   // a tileset's own routes first, then Petalburg's
      e = e.filter(([m]) => (!allow || allow(i, m)) && !(exclude && exclude.has(m)) && okNb(i, m)); if (!e.length) continue;
      if (opts.consistent && k >= 3 && usedBy[c]){ const seen = e.filter(([m]) => usedBy[c].has(m)); if (seen.length && hash32(salt, x, y, 5) % 100 < 85) e = seen; }
      out[i] = pickW(e, x, y); lv[i] = k; return true; }
    if (R){ // nothing the context model suggests is legal: any metatile of this class that is, weighted by how often
      // Emerald puts it next to these neighbours
      const pool = [];
      for (const m of R.classIds(c)){ if ((allow && !allow(i, m)) || (exclude && exclude.has(m)) || !okNb(i, m)) continue;
        const w = (x > 0 ? (R.E.get(out[i - 1]) || new Map()).get(m) || 0 : 0) + (y > 0 ? (R.S.get(out[i - W]) || new Map()).get(m) || 0 : 0);
        pool.push([m, 1 + w]); }
      if (pool.length){ out[i] = pickW(pool, x, y); lv[i] = 2; return true; } }   // informed by its neighbours, not a guess
    return false; };
  const fallbackPick = i => { const x = i % W, y = (i/W) | 0, c = cl[i], keys = keysAt(i, x, y, c); out[i] = 1; lv[i] = 5;
    for (let k = 0; k < 5; k++){ let e = model.levels[k][keys[k]] || (opts.fallback && opts.fallback.levels[k][keys[k]]); if (!e) continue;
      if (allow){ e = e.filter(([m]) => allow(i, m)); if (!e.length) continue; }
      out[i] = pickW(e, x, y); lv[i] = k; break; } };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){
    const i = y*W + x, c = cl[i];
    look = 2; let ok = choose(i, null);
    if (!ok){
      if (R && x > 0){ // back up one tile: try other legal choices for the tile to the west that leave this one a legal option
        const was = out[i - 1], wasLv = lv[i - 1], tried = new Set([was]);
        for (let t = 0; t < 8 && !ok; t++){ look = 0; const got = choose(i - 1, tried); look = 2; if (!got) break; tried.add(out[i - 1]); if (choose(i, null)){ ok = true; backtracks++; } }
        if (!ok){ out[i - 1] = was; lv[i - 1] = wasLv; } }
      for (look = 1; look >= 0 && !ok; look--) ok = choose(i, null);   // then relax the look-ahead
      look = 2;
      if (!ok){ fallbackPick(i); if (R) illegal++; } }
    if (opts.consistent){ (usedBy[c] || (usedBy[c] = new Set())).add(out[i]); }
  }
  return { ids:out, level:lv, illegal, backtracks };
}
// legal tiles, period (step 7, owner): every neighbour pair must be one Emerald shows. A small constraint solver per
// map: each tile's possible metatiles start as every metatile of its class (or the template's own one), are pruned so
// each keeps a legal partner on all four sides (arc consistency), and are then chosen in reading order — most likely
// first by the context model — propagating after every choice and backing up when a choice leaves a tile no options.
// Where the class layout itself is impossible (no metatiles can fit), those tiles may borrow a metatile from another
// class that walks the same way (grass ↔ sand ↔ path, tree ↔ rock …), which is counted; only if the search runs out
// does it fall back to the old placement, and those pairs are reported.
const WALK_GROUP = { G:0, H:0, D:0, P:0, Q:0, S:0, T:1, C:1, W:2, O:2, s:3, e:4, w:5 };
const shape3Cache = new WeakMap();
function shape3Set(TM){ if (!shape3Cache.has(TM)) shape3Cache.set(TM, new Set((TM.shape3 || '').split(' '))); return shape3Cache.get(TM); }
function solveLegalTiles(cl, W, H, model, salt, opts){
  const R = opts.adj, allow = opts.allow, n = W*H, MAXID = 1024;
  const alive = new Uint8Array(n*MAXID), size = new Int32Array(n), dom = new Array(n), widened = new Uint8Array(n);
  const classDom = new Map();
  const baseIds = (i, classes) => { const out = [];
    for (const c of classes){ const key = c + '|' + (allow ? (allow(i, 600) ? 1 : 0) : 1); let ids = classDom.get(key);
      if (!ids){ ids = [...R.classIds(c)].filter(m => m < MAXID && (!allow || allow(i, m))).slice(0, opts.topK || 400); classDom.set(key, ids); }   // the most used ones
      for (const m of ids) out.push(m); }
    return [...new Set(out)]; };
  const sameGroup = c => Object.keys(WALK_GROUP).filter(k => WALK_GROUP[k] === WALK_GROUP[c]);
  const init = () => { alive.fill(0);
    for (let i = 0; i < n; i++){ let ids;
      if (opts.fixed && opts.fixed[i] >= 0 && (!allow || allow(i, opts.fixed[i])) && !widened[i]) ids = [opts.fixed[i]];
      else ids = baseIds(i, widened[i] === 2 ? Object.keys(WALK_GROUP) : widened[i] === 1 ? sameGroup(cl[i]) : [cl[i]]);
      dom[i] = ids; size[i] = 0; for (const m of ids){ alive[i*MAXID + m] = 1; size[i]++; } } };
  // revise: drop values of cell a that have no legal partner left in neighbour b (dir: b is east/south/west/north of a)
  let trail = [];
  const supported = (v, b, T) => { const m = T.get(v); if (!m) return false; const base = b*MAXID; for (const u of m.keys()) if (u < MAXID && alive[base + u]) return true; return false; };
  const revise = (a, b, T) => { let changed = false; const base = a*MAXID;
    for (const v of dom[a]){ if (!alive[base + v]) continue; if (!supported(v, b, T)){ alive[base + v] = 0; size[a]--; trail.push(a*MAXID + v); changed = true; } }
    return changed; };
  const nbrs = i => { const x = i % W, y = (i/W) | 0, out = [];
    if (x < W - 1) out.push([i + 1, R.E, R.Wr]); if (x > 0) out.push([i - 1, R.Wr, R.E]);
    if (y < H - 1) out.push([i + W, R.S, R.Nr]); if (y > 0) out.push([i - W, R.Nr, R.S]); return out; };
  // propagate; in `collect` mode a tile that runs out of options is recorded and then ignored (a wildcard), so one
  // pass finds every trouble spot instead of stopping at the first
  let frozen = null;
  const propagate = (start, collect) => { const q = [...start], inq = new Uint8Array(n), fails = []; for (const i of q) inq[i] = 1;
    while (q.length){ const j = q.pop(); inq[j] = 0; if (frozen && frozen[j]) continue;
      for (const [k, Tkj] of nbrs(j).map(([k, T, Tback]) => [k, Tback])){     // k's values need a partner in j
        if (frozen && frozen[k]) continue;
        if (revise(k, j, Tkj)){ if (size[k] === 0){ if (!collect) return k; frozen[k] = 1; fails.push(k); continue; } if (!inq[k]){ inq[k] = 1; q.push(k); } } } }
    return collect ? fails : -1; };
  const undo = mark => { while (trail.length > mark){ const t = trail.pop(); alive[t] = 1; size[(t/MAXID) | 0]++; } };
  // 1. make the layout solvable: widen tiles where pruning empties a domain
  let classBorrowed = 0, bad = -1;
  for (let round = 0; round < (opts.borrow ? 4 : 0); round++){ init(); trail = []; frozen = new Uint8Array(n); const fails = propagate([...Array(n).keys()], true); frozen = null;
    if (!fails.length){ bad = -1; break; } bad = fails[0];
    for (const f of fails){ const x = f % W, y = (f/W) | 0;                 // widen around every trouble spot at once
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++){ const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; widened[ny*W + nx] = 1; } } }
  // whatever is still impossible is left as a wildcard: those few tiles take their best pick and the pairs around
  // them are the only illegal ones (counted); everything else is solved legally
  init(); trail = []; frozen = new Uint8Array(n); const stillBad = propagate([...Array(n).keys()], true);
  if (opts.findOnly) return stillBad;                       // just the spots no metatile choice can make legal
  for (const f of stillBad){ dom[f] = baseIds(f, [cl[f]]); for (const m of dom[f]) alive[f*MAXID + m] = 1; size[f] = dom[f].length; }
  trail = [];
  // 2. choose in reading order, most likely first, propagating; back up when stuck
  const out = new Int16Array(n).fill(-1), lv = new Uint8Array(n), choiceMark = new Array(n), tried = new Array(n);
  const order = i => { const x = i % W, y = (i/W) | 0, c = cl[i], keys = [];
    let mask = 0, bit = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++){ if (!dx && !dy) continue; const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || cl[ny*W + nx] === c) mask |= 1 << bit; bit++; }
    const wid = x > 0 ? out[i - 1] : -1, nid = y > 0 ? out[i - W] : -1;
    keys.push(`${c}${mask}|${wid}|${nid}`, `${c}${mask}|${wid}|`, `${c}${mask}||${nid}`, `${c}${mask}`, c);
    const wt = new Map(); let lvl = 5;
    for (let k = 0; k < 5; k++){ const e = model.levels[k][keys[k]] || (opts.fallback && opts.fallback.levels[k][keys[k]]); if (!e) continue;
      for (const [m, cnt] of e) if (!wt.has(m)) wt.set(m, cnt*(5 - k)*10); if (lvl === 5) lvl = k; }
    const cand = []; const base = i*MAXID;
    for (const m of dom[i]){ if (!alive[base + m]) continue;
      const adj = (wid >= 0 ? ((R.E.get(wid) || new Map()).get(m) || 0) : 0) + (nid >= 0 ? ((R.S.get(nid) || new Map()).get(m) || 0) : 0);
      const w = (wt.get(m) || 0) + adj + 1 + (R.classOf(m) === c ? 1000 : 0);    // its own class first
      cand.push([m, w*(0.5 + (hash32(salt, i, m) % 1000)/2000), wt.has(m) ? lvl : 2]); }
    cand.sort((a, b) => b[1] - a[1]); return cand; };
  let i = 0, steps = 0, backs = 0; const backsAt = new Int32Array(n);
  while (i < n){
    if (steps++ > 200000){ if (opts.why) opts.why.push('steps'); return null; }
    if (!tried[i]){ tried[i] = order(i); choiceMark[i] = trail.length; }
    let placed = false;
    if (frozen[i]){ const [m, , l] = tried[i][0] || [dom[i][0] || 1, 0, 5]; out[i] = m; lv[i] = l; i++; continue; }
    while (tried[i].length){ const [m, , l] = tried[i].shift(); const base = i*MAXID; if (!alive[base + m]) continue;
      const mark = trail.length;
      for (const v of dom[i]) if (v !== m && alive[base + v]){ alive[base + v] = 0; size[i]--; trail.push(base + v); }
      if (propagate([i]) < 0){ out[i] = m; lv[i] = l; placed = true; break; }
      undo(mark); }
    if (placed){ i++; continue; }
    // back up: undo this tile's choice point and retry the previous tile with its next option; after too many
    // back-ups around one tile, it becomes a wildcard instead
    undo(choiceMark[i]); tried[i] = null; backs++; backsAt[i]++;
    if (i === 0 || backsAt[i] > 6){ frozen[i] = 1; for (const m of dom[i]) if (!alive[i*MAXID + m]){ alive[i*MAXID + m] = 1; size[i]++; } tried[i] = order(i); continue; }
    i--; undo(choiceMark[i]); out[i] = -1;
    // the previous tile's remaining options were computed before; its trail is rewound to its own choice point
  }
  // final repair (min-conflicts): any tile still in an illegal pair may switch to the metatile — its own class first,
  // else one that walks the same way — that leaves the fewest illegal pairs around it
  const badAt = (k, m) => { const x = k % W, y = (k/W) | 0; let b = 0;
    if (x > 0 && !R.legalE(out[k - 1], m)) b++; if (x < W - 1 && !R.legalE(m, out[k + 1])) b++;
    if (y > 0 && !R.legalS(out[k - W], m)) b++; if (y < H - 1 && !R.legalS(m, out[k + W])) b++; return b; };
  for (let pass = 0; pass < 4; pass++){ let changed = 0;
    for (let k = 0; k < n; k++){ const cur = badAt(k, out[k]); if (!cur) continue;
      let best = out[k], bb = cur, bOwn = R.classOf(out[k]) === cl[k];
      for (const c of [cl[k], ...(opts.borrow ? Object.keys(WALK_GROUP).filter(g => g !== cl[k] && WALK_GROUP[g] === WALK_GROUP[cl[k]]) : [])]){
        for (const m of baseIds(k, [c])){ const b = badAt(k, m), own = c === cl[k];
          if (b < bb || (b === bb && own && !bOwn)){ bb = b; best = m; bOwn = own; } }
        if (bb === 0) break; }
      if (best !== out[k]){ out[k] = best; lv[k] = 2; changed++; } }
    if (!changed) break; }
  let borrowed = 0, wild = 0; for (let k = 0; k < n; k++){ if (R.classOf(out[k]) !== cl[k]) borrowed++; if (frozen[k]) wild++; }
  return { ids:out, level:lv, illegal:wild, backtracks:backs, borrowed };
}
// atlas: { width, data } RGBA pixels of the model's atlas (decoded by the caller). 16 px per tile.
function toRealRGBA(res, model, atlas, opts = {}){
  const N = res.N, TS = 16, W = res.window.w*N*TS, H = res.window.h*N*TS, img = new Uint8ClampedArray(W*H*4);
  for (let i = 0; i < W*H; i++){ img[i*4] = 40; img[i*4 + 1] = 44; img[i*4 + 2] = 60; img[i*4 + 3] = 255; }
  const blit = (m, ox, oy, dim, tint) => { const ax = (m % model.cols)*TS, ay = Math.floor(m/model.cols)*TS;
    for (let py = 0; py < TS; py++) for (let px = 0; px < TS; px++){
      const s = ((ay + py)*atlas.width + ax + px)*4, d = ((oy + py)*W + ox + px)*4;
      let r = atlas.data[s], g = atlas.data[s + 1], b = atlas.data[s + 2];
      if (tint){ r = r*0.6 + tint[0]*0.4; g = g*0.6 + tint[1]*0.4; b = b*0.6 + tint[2]*0.4; }
      if (dim){ r = r*0.55 + 20; g = g*0.55 + 20; b = b*0.55 + 30; }
      img[d] = r; img[d + 1] = g; img[d + 2] = b; } };
  let approx = 0, total = 0;
  for (const s of [...res.squares, ...(res.scenery || [])]){
    const cl = Array.from(s.tiles, t => REAL_CLASS[t] || 'G');
    const pl = placeRealTiles(cl, N, N, model, hash32(s.x, s.y, 99));
    const ox = (s.x - res.window.x0)*N*TS, oy = (s.y - res.window.y0)*N*TS;
    for (let ly = 0; ly < N; ly++) for (let lx = 0; lx < N; lx++){
      const i = ly*N + lx; if (!s.blocked){ total++; if (pl.level[i] >= 3) approx++; }
      const tint = s.tiles[i] === TILE.ROCK_CLIMB ? [210, 80, 210] : (opts.showApprox && pl.level[i] >= 3 ? [255, 0, 0] : null);
      blit(pl.ids[i], ox + lx*TS, oy + ly*TS, !!s.blocked, tint);
    }
  }
  if (opts.showSeams) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){
    if (x % (N*TS) && y % (N*TS)) continue; const o = (y*W + x)*4; img[o] = img[o]*0.6 + 102; img[o + 1] = img[o + 1]*0.6; img[o + 2] = img[o + 2]*0.6; }
  return { width:W, height:H, data:img, scale:TS, approxShare:total ? approx/total : 0 };
}
// What is at a pixel of the preview (for hover tooltips)
function describeAt(res, px, py, scale){
  const N = res.N, S = scale || 1, gx = Math.floor(px/S), gy = Math.floor(py/S);
  const sx = res.window.x0 + Math.floor(gx/N), sy = res.window.y0 + Math.floor(gy/N), lx = gx % N, ly = gy % N;
  const sq = res.squares.find(q => q.x === sx && q.y === sy), sc = (res.scenery || []).find(q => q.x === sx && q.y === sy);
  if (sc) return `square ${sx},${sy}: scenery map (look-only, nothing walkable) · ${TILE_NAMES[sc.tiles[(gy % N)*N + gx % N]]}`;
  if (!sq) return `square ${sx},${sy}: no route or town (border blocks shown where the camera would see them)`;
  const i = ly*N + lx;
  const st = (sq.tiles[i] === TILE.STAIRS || sq.tiles[i] === TILE.SIDE_STAIRS) && sq.stairStyle[i] ? ` (${STAIR_STYLES[sq.stairStyle[i]]})` : '';
  return `square ${sx},${sy}${sq.wild ? ' (wild)' : ''} · border ${sq.border} · tile ${lx},${ly} · ${TILE_NAMES[sq.tiles[i]]}${st}${sq.trail[i] ? ' · main route' : ''} · level ${sq.level[i]}${sq.protectedMask[i] ? ' · seam band' : ''}`;
}

// ---------------------------------------------------------------------------------------------------------------
// Composition step 4 — fit Gen 3 templates (Emerald + FRLG) to the plan. Per square, on the 9×9 grid of 4×4-tile
// cells: the route skeleton is laid first as an anchor (path 2-4 tiles wide, trails, beat spaces), then large chunks
// (12×12, 12×8, 8×12, 8×8) are fitted where their 4×4 blocks match the planned masses, then 4×4 fillers, each picked
// to agree with what is already placed along shared edges. Trees stay whole: clearing a tree clears its 2×2 block.
// Output is a class grid per square (G grass, H tall grass, D sand/bare, Q shallow water, T tree, W water, C rock,
// P path) plus where every tile came from. Relief (cliffs, stairs, ledges) joins in step 6.
const FIT = { sizes:[[12, 12], [12, 8], [8, 12], [8, 8]], mismatch:{ '12x12':1, '12x8':0, '8x12':0, '8x8':0 },
              socketW:4, countW:0.4, reuseW:2.5, noise:0.3, trailWidth:2, minPatch:4, alignedW:1.5, ownTilesW:0.5 };   // step 7: prefer templates whose trees sit on our lattice and that carry Emerald's own tiles
// step 5 — tall grass as a few deliberate fields, and details only where something anchors them
const FIELDS = { blocksPerField:5.5, perMeadowTile:7/1000, maxFields:8, minField:3, huntingField:14, gap:2, templateBonus:1.5, compact:2, noise:0.8 };
const DETAILS = { flowers:{ chance:0.19, lo:6, hi:15 }, signs:{ chance:0.81, lo:2, hi:5 }, rocks:{ chance:1, lo:0, hi:3 }, flowersPerAnchor:3 };
const DETAIL_GLYPH = { flower:[240, 120, 170], sign:[150, 100, 50], rock:[150, 150, 160], cave:[20, 20, 25], ruins:[180, 160, 130], bigRock:[120, 120, 130], soil:[120, 80, 60] };
const TCLS = 'GHDQTWCPSRLKYB', TC = { G:0, H:1, D:2, Q:3, T:4, W:5, C:6, P:7, S:8, R:9, L:10, K:11, Y:12, B:13 };   // B bare rocky ground (drawn as Emerald's dirt)   // S stairs, R Rock Climb wall, ledges: L jump south, K jump east, Y jump west
const TCLS_COLORS = [[120, 200, 110], [50, 140, 70], [240, 225, 160], [140, 200, 240], [30, 100, 50], [70, 150, 230], [110, 90, 80], [235, 150, 50], [250, 220, 120], [200, 90, 200], [240, 150, 40], [240, 120, 40], [240, 180, 40], [190, 170, 130]];
const blockMass = (g, w, x0, y0) => { const n = [0, 0, 0, 0, 0];
  for (let y = y0; y < y0 + 4; y++) for (let x = x0; x < x0 + 4; x++){ const c = g[y*w + x];
    n[c === 'T' ? MASS.FOREST : c === 'D' ? MASS.SAND : c === 'C' ? MASS.ROCK : c === 'W' || c === 'Q' ? MASS.WATER : MASS.MEADOW]++; }
  let b = 0; for (let k = 1; k < 5; k++) if (n[k] > n[b]) b = k;
  return n[b] >= 8 ? b : MASS.MEADOW; };
let fitLib = null;
function prepTemplates(atlas){
  if (fitLib && fitLib.atlas === atlas) return fitLib;
  const lib = { atlas, sizes:{} };
  for (const [key, list] of Object.entries(atlas.sizes)){ const [w, h] = key.split('x').map(Number);
    const dec = b64 => { if (!b64) return null; const bin = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('binary');
      const a = new Uint16Array(bin.length >> 1); for (let k = 0; k < a.length; k++) a[k] = bin.charCodeAt(2*k) | (bin.charCodeAt(2*k + 1) << 8); return a; };
    lib.sizes[key] = list.map(([g, count, src, ids, sec], id) => { const sig = [];
      for (let by = 0; by < h/4; by++) for (let bx = 0; bx < w/4; bx++) sig.push(blockMass(g, w, bx*4, by*4));
      // does its tree pattern sit on our 2×2 lattice as it is? (then snapping leaves it alone and its own tiles survive)
      let mixed = 0; for (let y = 0; y + 1 < h; y += 2) for (let x = 0; x + 1 < w; x += 2){ let n = 0; for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (g[(y + dy)*w + x + dx] === 'T') n++; if (n && n < 4) mixed++; }
      return { id:key + ':' + id, key, w, h, g:Uint8Array.from(g, ch => TC[ch]), sig, count, src, ids:dec(ids), sec:sec || null, aligned:mixed === 0 }; });
    if (key === '4x4'){ lib.byMass = [[], [], [], [], []]; for (const t of lib.sizes[key]) lib.byMass[t.sig[0]].push(t); } }
  return (fitLib = lib);
}
// shelf level of every tile in the region, built once per plan and cached on it: the cell levels, their borders
// eroded on the 2×2 lattice (bays, never one-block bumps), then half the hills (chosen per shelf) trimmed into
// pyramids — wide at the south, narrowing to the north by one tile on each side for every `pyramidSlope` rows.
function tileLevels(plan, seeds){
  if (plan._tileLv) return plan._tileLv;
  const CW = plan.CW, CH = plan.CH, TW = CW*4, TH = CH*4, base = new Int8Array(TW*TH), sEdge = seeds.layer('shelfEdge');
  for (let gy = 0; gy < TH; gy++) for (let gx = 0; gx < TW; gx++){ const cx = gx >> 2, cy = gy >> 2; let v = plan.level[cy*CW + cx];
    if (v >= 0){ const bx = gx >> 1, by = gy >> 1;
      if (hash32(sEdge, bx, by) % 1000 < RELIEF6.jitter*1000){ const nx = cx + ((gx & 3) >= 2 ? 1 : -1), ny = cy + ((gy & 3) >= 2 ? 1 : -1);
        const alt = [[nx, cy], [cx, ny]][hash32(bx, by, 7) & 1];
        if (alt[0] >= 0 && alt[1] >= 0 && alt[0] < CW && alt[1] < CH){ const a = plan.level[alt[1]*CW + alt[0]]; if (a >= 0 && a < v) v = a; } } }
    base[gy*TW + gx] = v; }
  // which shelves are pyramids: label same-level cell components, pick by a hash of each one's first cell
  const comp = new Int32Array(CW*CH).fill(-1), pyr = []; let nc = 0;
  for (let i0 = 0; i0 < CW*CH; i0++){ if (comp[i0] >= 0 || plan.level[i0] < 1) continue; const st = [i0], L = plan.level[i0]; comp[i0] = nc;
    while (st.length){ const c = st.pop(), x = c % CW, y = (c/CW) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const nx = x + dx, ny = y + dy, j = ny*CW + nx; if (nx < 0 || ny < 0 || nx >= CW || ny >= CH || comp[j] >= 0 || plan.level[j] !== L) continue; comp[j] = nc; st.push(j); } }
    pyr.push(hash32(seeds.layer('pyramid'), i0) % 1000 >= RELIEF6.straightShare*1000); nc++; }
  const lv = Int8Array.from(base), S = RELIEF6.pyramidSlope, CAP = 40;
  for (let gy = 0; gy < TH; gy++) for (let gx = 0; gx < TW; gx++){ const i = gy*TW + gx, L = base[i]; if (L < 1) continue;
    const c = comp[(gy >> 2)*CW + (gx >> 2)]; if (c < 0 || !pyr[c]) continue;
    let sd = 0; while (sd < CAP && gy + sd < TH && base[(gy + sd)*TW + gx] >= L) sd++;            // rows down to the south face
    let e = 0; while (e < CAP && gx + e < TW && base[gy*TW + gx + e] >= L) e++;
    let w = 0; while (w < CAP && gx - w >= 0 && base[gy*TW + gx - w] >= L) w++;
    if (Math.min(e, w) <= Math.floor((sd - 1)/S)) lv[i] = L - 1; }                                // trimmed: one step down
  // tidy the trimmed edges: a tile with fewer than 2 of its 4 neighbours at its level or above steps down (no specks)
  for (let pass = 0; pass < 3; pass++) for (let gy = 1; gy < TH - 1; gy++) for (let gx = 1; gx < TW - 1; gx++){ const i = gy*TW + gx, L = lv[i]; if (L < 1) continue;
    const n = (lv[i - 1] >= L) + (lv[i + 1] >= L) + (lv[i - TW] >= L) + (lv[i + TW] >= L); if (n < 2) lv[i] = L - 1; }
  { // and lone scraps of a shelf (under 12 tiles, nothing higher on them) join the ground around them
    const seen = new Uint8Array(TW*TH);
    for (let i0 = 0; i0 < TW*TH; i0++){ if (seen[i0] || lv[i0] < 1) continue; const L = lv[i0], st = [i0], cmp = [i0]; seen[i0] = 1; let higher = false, lower = -1;
      while (st.length){ const c = st.pop(), x = c % TW, y = (c/TW) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= TW || ny >= TH) continue; const j = ny*TW + nx, v = lv[j];
          if (v === L){ if (!seen[j]){ seen[j] = 1; st.push(j); cmp.push(j); } } else if (v > L) higher = true; else if (v >= 0) lower = Math.max(lower, v); } }
      if (cmp.length < 12 && !higher && lower >= 0) for (const c of cmp) lv[c] = lower; } }
  return (plan._tileLv = { TW, TH, lv });
}
function fitTemplates(inp, plan, rp, atlas, opts = {}){
  const N = plan.N, per = plan.per, CW = plan.CW, seeds = makeSeeds(inp.seed || 0, inp.version || VERSION), lib = prepTemplates(atlas);
  const win = opts.window, inWin = q => !win || (q.x >= win.x0 && q.y >= win.y0 && q.x < win.x0 + win.w && q.y < win.y0 + win.h);
  const cellAt = (sx, sy, cx, cy) => (sy*per + cy)*CW + sx*per + cx;
  const todo = [...rp.squares.map(q => ({ q, town:null })), ...(rp.towns || []).flatMap(t => t.squares.map(q => ({ q, town:t })))].filter(e => inWin(e.q));
  const out = [], townSet = new Set((inp.townSquares || []).map(t => t.y*inp.gridW + t.x));
  // which Emerald tileset draws a square (step 7): by its main land cover; sea routes use the sea routes' own set.
  // Worked out for every route and town square (not just the window) so an edge can compare with its neighbour.
  const tsOf = (sx, sy, role) => squareTileset(plan, sx, sy, role);
  const tilesets = new Map();
  for (const q of rp.squares) tilesets.set(q.x + ',' + q.y, tsOf(q.x, q.y, q.role));
  for (const t of rp.towns || []) for (const q of t.squares) tilesets.set(q.x + ',' + q.y, tsOf(q.x, q.y, 'town'));
  for (const { q, town } of todo){
    const sx = q.x, sy = q.y, rnd = mulberry32(hash32(seeds.square(sx, sy), strHash('templates')));
    const G = new Int8Array(N*N).fill(-1), from = new Int16Array(N*N).fill(-1), used = [], useCount = new Map(), cellFree = new Uint8Array(per*per).fill(1);
    const tplId = new Int16Array(N*N).fill(-1), tplCls = new Int8Array(N*N).fill(-1);      // each tile's original Emerald metatile and class (step 7)
    const target = []; for (let cy = 0; cy < per; cy++) for (let cx = 0; cx < per; cx++) target.push(plan.mass[cellAt(sx, sy, cx, cy)]);
    // socket agreement: how many tiles along the template's edges match what is already placed next to them
    const socket = (t, ox, oy) => { let same = 0, seen = 0;
      const cmp = (tx, ty, nx, ny) => { if (nx < 0 || ny < 0 || nx >= N || ny >= N) return; const v = G[ny*N + nx]; if (v < 0) return; seen++; if (v === t.g[ty*t.w + tx]) same++; };
      for (let x = 0; x < t.w; x++){ cmp(x, 0, ox + x, oy - 1); cmp(x, t.h - 1, ox + x, oy + t.h); }
      for (let y = 0; y < t.h; y++){ cmp(0, y, ox - 1, oy + y); cmp(t.w - 1, y, ox + t.w, oy + y); }
      return seen ? same/seen : 0.5; };
    const put = (t, ox, oy) => { const k = used.length; used.push({ id:t.id, src:t.src, x:ox, y:oy, w:t.w, h:t.h, sec:t.sec });
      useCount.set(t.id, (useCount.get(t.id) || 0) + 1);
      for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++){ const i = (oy + y)*N + ox + x; G[i] = t.g[y*t.w + x]; from[i] = k; tplCls[i] = t.g[y*t.w + x]; tplId[i] = t.ids ? t.ids[y*t.w + x] : -1; }
      for (let y = 0; y < t.h/4; y++) for (let x = 0; x < t.w/4; x++) cellFree[(oy/4 + y)*per + ox/4 + x] = 0; };
    // 1. large chunks where the planned masses agree (water never swaps with land)
    for (const [w, h] of FIT.sizes){
      const key = `${w}x${h}`, cw = w/4, ch = h/4, allow = FIT.mismatch[key], list = lib.sizes[key] || [];
      const pos = []; for (let cy = 0; cy + ch <= per; cy++) for (let cx = 0; cx + cw <= per; cx++) pos.push([cx, cy, rnd()]);
      pos.sort((a, b) => a[2] - b[2]);
      for (const [cx, cy] of pos){
        let free = true; for (let y = 0; y < ch && free; y++) for (let x = 0; x < cw; x++) if (!cellFree[(cy + y)*per + cx + x]){ free = false; break; }
        if (!free) continue;
        const want = []; for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) want.push(target[(cy + y)*per + cx + x]);
        let best = null, bs = -Infinity;
        for (const t of list){ let mis = 0, bad = false;
          for (let k = 0; k < want.length; k++) if (t.sig[k] !== want[k]){ if (t.sig[k] === MASS.WATER || want[k] === MASS.WATER){ bad = true; break; } if (++mis > allow){ bad = true; break; } }
          if (bad) continue;
          const sc = -3*mis + FIT.socketW*socket(t, cx*4, cy*4) + FIT.countW*Math.log(t.count) - FIT.reuseW*(useCount.get(t.id) || 0) + FIT.noise*rnd() + (t.aligned ? FIT.alignedW : 0) + (t.ids ? FIT.ownTilesW : 0);
          if (sc > bs){ bs = sc; best = t; } }
        if (best) put(best, cx*4, cy*4);
      } }
    // 2. 4×4 fillers for the remaining cells, in reading order so most have placed neighbours to agree with
    let authored = 0;
    for (let cy = 0; cy < per; cy++) for (let cx = 0; cx < per; cx++){ if (!cellFree[cy*per + cx]) continue;
      const list = lib.byMass[target[cy*per + cx]]; let best = null, bs = -Infinity;
      for (const t of list){ const sc = FIT.socketW*socket(t, cx*4, cy*4) + FIT.countW*0.5*Math.log(t.count) - FIT.reuseW*(useCount.get(t.id) || 0) + FIT.noise*rnd() + (t.aligned ? FIT.alignedW : 0) + (t.ids ? FIT.ownTilesW : 0); if (sc > bs){ bs = sc; best = t; } }
      if (best) put(best, cx*4, cy*4);
      else { authored++; const c = [TC.G, TC.T, TC.D, TC.C, TC.W][target[cy*per + cx]]; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) G[(cy*4 + y)*N + cx*4 + x] = c; cellFree[cy*per + cx] = 0; } }
    // trees as whole Emerald route trees (owner, Dec 5): a tree is 1 tile wide and 2 tall (canopy over trunk), stacking
    // down in forests, so trees sit in 1×2 pairs on even rows. A pair with one tree tile becomes a tree if a tree pair
    // stands beside it, else open ground.
    let snapped = 0;
    for (let y = 0; y < N; y += 2) for (let x = 0; x < N; x++){ const a = y*N + x, b = a + N, t = (G[a] === TC.T) + (G[b] === TC.T); if (t !== 1) continue; snapped++;
      const side = [x - 1, x + 1].some(nx => nx >= 0 && nx < N && G[y*N + nx] === TC.T && G[(y + 1)*N + nx] === TC.T);
      if (side){ G[a] = TC.T; G[b] = TC.T; } else { const o = G[a] === TC.T ? G[b] : G[a]; G[a] = o; G[b] = o; } }
    // every other ground class onto the same lattice too, then tiny scraps (under FIT.minPatch blocks) of grass, tall
    // grass, sand, shallow water, rock or water join what surrounds them: neighbouring templates disagree on exactly
    // where an edge runs, which reads as speckle. Trees are already whole; rivers are left alone.
    const L2 = N >> 1, blk = (bx, by) => [by*2*N + bx*2, by*2*N + bx*2 + 1, (by*2 + 1)*N + bx*2, (by*2 + 1)*N + bx*2 + 1];
    const kind = new Int8Array(L2*L2).fill(-1);
    for (let by = 0; by < L2; by++) for (let bx = 0; bx < L2; bx++){ const ks = blk(bx, by); if (ks.some(k => G[k] === TC.T)) continue;
      const n = new Array(8).fill(0); for (const k of ks) n[G[k]]++; let b = 0; for (let c = 1; c < 8; c++) if (n[c] > n[b]) b = c;
      kind[by*L2 + bx] = b; for (const k of ks) G[k] = b; }
    let scraps = 0;
    const riverBlock = b => plan.river[cellAt(sx, sy, ((b % L2)*2/4) | 0, (((b/L2) | 0)*2/4) | 0)];
    for (let pass = 0; pass < 2; pass++){ const comp = new Int32Array(L2*L2).fill(-1), sizes = [];
      for (let b = 0; b < L2*L2; b++){ if (kind[b] < 0 || comp[b] >= 0) continue; const id = sizes.length, st = [b]; comp[b] = id; let n = 0;
        while (st.length){ const c = st.pop(); n++; const x = c % L2, y = (c/L2) | 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const nx = x + dx, ny = y + dy, j = ny*L2 + nx; if (nx < 0 || ny < 0 || nx >= L2 || ny >= L2 || comp[j] >= 0 || kind[j] !== kind[b]) continue; comp[j] = id; st.push(j); } }
        sizes.push(n); }
      for (let b = 0; b < L2*L2; b++){ if (kind[b] < 0 || sizes[comp[b]] >= FIT.minPatch || (kind[b] === TC.W && riverBlock(b))) continue;
        const x = b % L2, y = (b/L2) | 0, nb = new Array(8).fill(0);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]){ const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= L2 || ny >= L2) continue; const v = kind[ny*L2 + nx]; if (v >= 0 && v !== kind[b]) nb[v]++; }
        let o = -1; for (let c = 0; c < 8; c++) if (nb[c] && (o < 0 || nb[c] > nb[o])) o = c; if (o < 0) continue;
        kind[b] = o; scraps++; for (const k of blk(x, y)) G[k] = o; } }
    // water as Emerald draws it (owner, Dec 5): ponds, rivers and sea at least 3 tiles across in both directions (Emerald
    // never runs pond water 1–2 wide), widened into the land beside it, or filled in if it can't widen; and never right
    // against a tree — a tree touching water (also diagonally) is cleared, leaving a shore
    let waterWidened = 0, shoreTrees = 0;
    const isWat = v => v === TC.W;
    for (let pass = 0; pass < 3; pass++) for (const [dx, dy] of [[1, 0], [0, 1]]){
      for (let i = 0; i < N*N; i++){ if (!isWat(G[i])) continue; const x = i % N, y = (i/N) | 0;
        if (dx ? (x > 0 && isWat(G[i - 1])) : (y > 0 && isWat(G[i - N]))) continue;             // start of a run
        let len = 0; while ((dx ? x + len < N : y + len < N) && isWat(G[i + len*(dx ? 1 : N)])) len++;
        const atEdge = dx ? (x === 0 || x + len >= N) : (y === 0 || y + len >= N); if (len >= 3 || atEdge) continue;
        for (let k = 0; len < 3 && k < 2; k++){                                              // widen: after the run, then before it
          const j = k === 0 ? i + len*(dx ? 1 : N) : i - (dx ? 1 : N); if (j < 0 || j >= N*N || (dx && ((j % N) !== (k === 0 ? x + len : x - 1)))) continue;
          if (G[j] === TC.T){ const yy = ((j/N) | 0) & ~1; for (const t of [yy*N + j % N, (yy + 1)*N + j % N]) if (t < N*N && G[t] === TC.T) G[t] = TC.G; }
          G[j] = TC.W; from[j] = -2; waterWidened++; len++; if (k === 1) k = 0; } } }
    for (let i = 0; i < N*N; i++){ if (G[i] !== TC.T) continue; const x = i % N, y = (i/N) | 0; let wet = false;
      for (let ddy = -1; ddy <= 1 && !wet; ddy++) for (let ddx = -1; ddx <= 1; ddx++){ const nx = x + ddx, ny = y + ddy; if (nx >= 0 && ny >= 0 && nx < N && ny < N && (G[ny*N + nx] === TC.W || G[ny*N + nx] === TC.Q)){ wet = true; break; } }
      if (wet){ const yy = y & ~1; for (const t of [yy*N + x, (yy + 1)*N + x]) if (t < N*N && G[t] === TC.T){ G[t] = TC.G; from[t] = -2; } shoreTrees++; } }
    // template rock (step 7): Gen 3 rock-mass templates are cliff mazes drawn for their own maps' heights; here the
    // plan's shelves make the cliffs, so template rock becomes bare rocky ground (small rocks come with the details)
    for (let i = 0; i < N*N; i++) if (G[i] === TC.C){ G[i] = target[(((i/N) | 0) >> 2)*per + ((i % N) >> 2)] === MASS.SAND ? TC.D : TC.B; }   // sand in sand, dirt elsewhere
    // relief (composition step 6): the plan's shelf levels per tile (cell levels, their borders jittered on the 2×2
    // lattice so hills aren't square), then cliff faces on the upper side of every drop: 2 tiles deep facing south, east
    // and west (3 at mountain levels), a 1-tile rim facing north. Read in global tile coordinates, so both squares at
    // an edge draw the same cliff.
    const TL = tileLevels(plan, seeds), M6 = 4, LW = N + 2*M6, LV = new Int8Array(LW*LW);
    for (let y = 0; y < LW; y++) for (let x = 0; x < LW; x++){ const gx = sx*N + x - M6, gy = sy*N + y - M6;
      LV[y*LW + x] = gx < 0 || gy < 0 || gx >= TL.TW || gy >= TL.TH ? -1 : TL.lv[gy*TL.TW + gx]; }
    const lvT = (x, y) => LV[(y + M6)*LW + x + M6];
    const cliff = new Uint8Array(N*N), level = new Int8Array(N*N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++){ const i = y*N + x, L = lvT(x, y); level[i] = L; if (L < 0 || G[i] === TC.W) continue;
      const h = L >= RELIEF6.mtnLevel ? RELIEF6.faceMtn : RELIEF6.faceLow; let drop = false;
      for (let dy = -1; dy <= h && !drop; dy++) for (let dx = -h; dx <= h; dx++){ const v = lvT(x + dx, y + dy); if (v >= 0 && v < L){ drop = true; break; } }
      if (drop){ cliff[i] = 1; G[i] = TC.C; from[i] = -2; } }
    let cliffTiles = 0; for (let i = 0; i < N*N; i++) if (cliff[i]) cliffTiles++;
    for (let y = 0; y < N; y += 2) for (let x = 0; x < N; x++){ const a = y*N + x, b = a + N;   // trees cut by a cliff go whole
      if ((G[a] === TC.T) !== (G[b] === TC.T)){ if (G[a] === TC.T) G[a] = TC.G; if (G[b] === TC.T) G[b] = TC.G; } }
    // 3. the route skeleton on top: path (P), trails and beat spaces (cleared ground); trees go whole
    const lockP = new Uint8Array(N*N), clear = new Uint8Array(N*N);
    const isRoute = !town, path = new Set(isRoute ? q.path : []), trail = new Set(isRoute ? q.trail : []), widthOf = c => ROUTE_PLAN.pathWidth[target[c]] || 3;
    const span = w => w === 2 ? [1, 2] : w === 3 ? [1, 3] : [0, 3];      // tiles across a cell for a path w wide, centred
    const stampLine = (set, mask, wFn) => { for (const c of set){ const cx = c % per, cy = (c/per) | 0, w = wFn(c), [a, b] = span(w);
        const box = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (x >= 0 && y >= 0 && x < N && y < N) mask[y*N + x] = 1; };
        box(cx*4 + a, cy*4 + a, cx*4 + b, cy*4 + b);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const nx = cx + dx, ny = cy + dy, nIn = nx >= 0 && ny >= 0 && nx < per && ny < per;
          const goes = nIn ? set.has(ny*per + nx) : (q.portCells || []).includes(c);       // toward a neighbour, or out through a port
          if (!goes) continue;
          if (dx) box(dx > 0 ? cx*4 + b : cx*4, cy*4 + a, dx > 0 ? cx*4 + 3 : cx*4 + a, cy*4 + b);
          else box(cx*4 + a, dy > 0 ? cy*4 + b : cy*4, cx*4 + b, dy > 0 ? cy*4 + 3 : cy*4 + a); } } };
    stampLine(path, lockP, widthOf);
    stampLine(trail, clear, () => FIT.trailWidth);
    for (const e of q.cells || []){ const cx = e.c % per, cy = (e.c/per) | 0; for (let y = 1; y <= 2; y++) for (let x = 1; x <= 2; x++) clear[(cy*4 + y)*N + cx*4 + x] = 1; }
    let bridges = 0, treesCleared = 0, gaps = 0; const cellOfTile = i => (((i/N) | 0) >> 2)*per + ((i % N) >> 2);
    const clearTree = i => { const x = i % N, y = ((i/N) | 0) & ~1;          // a whole tree: its 1×2 pair
      for (let yy = y; yy < y + 2 && yy < N; yy++){ const j = yy*N + x; if (G[j] === TC.T){ G[j] = TC.G; from[j] = -2; } } treesCleared++; };
    for (let i = 0; i < N*N; i++) if ((lockP[i] || clear[i]) && G[i] === TC.T) clearTree(i);
    for (let i = 0; i < N*N; i++){
      // over a cliff the path takes stairs — except inside the 7-tile seam band, where no stairs go: there the cliff
      // just has a gap (Emerald's cliffs are collision, not elevation, so a gap is a way through)
      const inBand = (i % N) < BAND || ((i/N) | 0) < BAND || (i % N) >= N - BAND || ((i/N) | 0) >= N - BAND;
      const climbNear = cliff[i] && (q.cells || []).some(e => e.beat === BEAT.CLIMB && Math.max(Math.abs(e.c % per - ((i % N) >> 2)), Math.abs(((e.c/per) | 0) - (((i/N) | 0) >> 2))) <= 1);
      if (lockP[i]){ if (G[i] === TC.W){ if (q.role === 'sea route') continue; bridges++; } G[i] = cliff[i] && !inBand ? TC.S : TC.P; if (cliff[i] && inBand) gaps++; from[i] = -2; }   // at sea the route is surfed
      else if (clear[i] && cliff[i]){ if (trail.has(cellOfTile(i))){ G[i] = climbNear ? TC.R : inBand ? TC.G : TC.S; if (inBand && !climbNear) gaps++; from[i] = -2; } }   // trails: stairs, a gap in the band, Rock Climb up to a Rock Climb reward
      else if (clear[i] && (G[i] === TC.C || G[i] === TC.W && !plan.river[cellAt(sx, sy, ((i % N)/4) | 0, ((i/N/4)) | 0)])){ G[i] = TC.G; from[i] = -2; } }
    // a beat space the trails don't reach (hidden items, pockets) gets a 2-wide gap cut through the trees to it;
    // water is not crossed here (Surf), and the cut is counted
    const isWalk = v => v === TC.G || v === TC.H || v === TC.D || v === TC.B || v === TC.Q || v === TC.P || v === TC.S || v === TC.R;   // Rock Climb counts (with the move)
    const reachFrom = () => { const seen = new Uint8Array(N*N), st = [];
      for (let i = 0; i < N*N; i++) if ((G[i] === TC.P || (clear[i] && !path.size)) && isWalk(G[i])){ seen[i] = 1; st.push(i); }
      if (!st.length){ const i = (N >> 1)*N + (N >> 1); if (isWalk(G[i])){ seen[i] = 1; st.push(i); } }
      while (st.length){ const i = st.pop(), x = i % N, y = (i/N) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const nx = x + dx, ny = y + dy, j = ny*N + nx; if (nx < 0 || ny < 0 || nx >= N || ny >= N || seen[j] || !isWalk(G[j])) continue; seen[j] = 1; st.push(j); } }
      return seen; };
    let cuts = 0;
    for (const e of q.cells || []){ const seen = reachFrom(), bx = (e.c % per)*4 + 1, by = ((e.c/per) | 0)*4 + 1; if (seen[by*N + bx]) continue;
      // Dijkstra on the 2×2 lattice from the beat out to reached ground: trees cost more, water and rock can't be cut
      const L = N >> 1, D = new Float64Array(L*L).fill(Infinity), P = new Int32Array(L*L).fill(-1), open = [[0, (by >> 1)*L + (bx >> 1)]]; D[open[0][1]] = 0; let goal = -1;
      while (open.length){ open.sort((a, b) => a[0] - b[0]); const [d, c] = open.shift(); if (d > D[c]) continue; const lx = c % L, ly = (c/L) | 0;
        if (d > 0 && [0, 1, N, N + 1].some(o => seen[ly*2*N + lx*2 + o])){ goal = c; break; }
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const nx = lx + dx, ny = ly + dy; if (nx < 0 || ny < 0 || nx >= L || ny >= L) continue;
          const ks = [0, 1, N, N + 1].map(o => ny*2*N + nx*2 + o); if (ks.some(k => G[k] === TC.W || G[k] === TC.C && !cliff[k])) continue;
          const nd = d + (ks.some(k => cliff[k]) ? 6 : ks.some(k => G[k] === TC.T) ? 3 : 1), n = ny*L + nx; if (nd < D[n]){ D[n] = nd; P[n] = c; open.push([nd, n]); } } }
      if (goal < 0) continue;
      cuts++; const up = e.beat === BEAT.CLIMB ? TC.R : TC.S, bandT = k => (k % N) < BAND || ((k/N) | 0) < BAND || (k % N) >= N - BAND || ((k/N) | 0) >= N - BAND;           // a Rock Climb reward is reached by Rock Climb, anything else by stairs
      for (let c = goal; c >= 0; c = P[c]){ const lx = c % L, ly = (c/L) | 0; for (const o of [0, 1, N, N + 1]){ const k = ly*2*N + lx*2 + o;
        if (G[k] === TC.T){ G[k] = TC.G; from[k] = -2; } if (cliff[k] && G[k] === TC.C){ G[k] = up === TC.S && bandT(k) ? TC.G : up; from[k] = -2; } clear[k] = 1; } } }
    // stairs (step 6), shaped and checked:
    //  (a) every flight a clean rectangle straight across its cliff face, with open landings above and below it;
    //  (b) only where it opens something: a flight off the path whose removal leaves every reached tile and every beat
    //      still reached goes back to cliff;
    //  (c) extra flights up onto unreached shelves of at least RELIEF6.minShelfTiles open tiles, within the ceiling of 1
    //      flight per 100 walkable tiles, 2 tiles wide, never in the seam band, south faces first (Emerald's habit).
    const inBandT = k => (k % N) < BAND || ((k/N) | 0) < BAND || (k % N) >= N - BAND || ((k/N) | 0) >= N - BAND;
    const flightsNow = () => { const seenS = new Uint8Array(N*N), out = [];
      for (let i = 0; i < N*N; i++){ if (seenS[i] || G[i] !== TC.S) continue; const f = [i], st = [i]; seenS[i] = 1;
        while (st.length){ const c = st.pop(), x = c % N, y = (c/N) | 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const nx = x + dx, ny = y + dy, j = ny*N + nx; if (nx < 0 || ny < 0 || nx >= N || ny >= N || seenS[j] || G[j] !== TC.S) continue; seenS[j] = 1; st.push(j); f.push(j); } }
        out.push(f); }
      return out; };
    for (const f of flightsNow()){                                                         // (a)
      let x0 = N, y0 = N, x1 = -1, y1 = -1; for (const k of f){ const x = k % N, y = (k/N) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++){ const k = y*N + x; if (cliff[k] && G[k] === TC.C && !inBandT(k)){ G[k] = TC.S; from[k] = -2; } }
      for (let y = y0 - 1; y <= y1 + 1; y++) for (let x = x0 - 1; x <= x1 + 1; x++){ if (x < 0 || y < 0 || x >= N || y >= N) continue; const k = y*N + x;
        if (G[k] === TC.T) clearTree(k); else if (G[k] === TC.C && !cliff[k]){ G[k] = TC.G; from[k] = -2; } } }
    // side crossings (owner, Dec 4): Emerald has no side stairs, so where a path or trail crosses an east/west cliff
    // face the cliff just gets a gap (cliffs are collision, not elevation). Each spot is recorded so side-stair art
    // (approved new art) can replace the gap later.
    const sideStairSpots = [];
    for (const f of flightsNow()){ let ns = 0, ew = 0;
      for (const k of f){ const x = k % N, y = (k/N) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue; const v = G[ny*N + nx];
          if (v !== TC.S && isWalk(v)){ if (dx) ew++; else ns++; } } }
      if (ew <= ns) continue;
      sideStairSpots.push(f[0]);
      for (const k of f){ G[k] = lockP[k] ? TC.P : TC.G; cliff[k] = 0; from[k] = -2; } }
    // every flight runs right through its cliff (no stairs ending into rock) and stands between cliff flanks
    for (const f of flightsNow()){
      let x0 = N, y0 = N, x1 = -1, y1 = -1; for (const k of f){ const x = k % N, y = (k/N) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const vertical = (y1 - y0) >= (x1 - x0) || f.some(k => cliff[k - N] || cliff[k + N]);
      if (vertical){
        for (let x = x0; x <= x1; x++){ for (let y = y1 + 1; y < N && cliff[y*N + x] && G[y*N + x] === TC.C && !inBandT(y*N + x); y++){ G[y*N + x] = TC.S; from[y*N + x] = -2; }
          for (let y = y0 - 1; y >= 0 && cliff[y*N + x] && G[y*N + x] === TC.C && !inBandT(y*N + x); y--){ G[y*N + x] = TC.S; from[y*N + x] = -2; } }
        for (let y = y0; y <= y1; y++){ let x = x0; while (x > 0 && G[y*N + x - 1] === TC.P && G[y*N + x] === TC.S){ G[y*N + x - 1] = TC.S; from[y*N + x - 1] = -2; x--; }   // the whole path width climbs
          x = x1; while (x < N - 1 && G[y*N + x + 1] === TC.P && G[y*N + x] === TC.S){ G[y*N + x + 1] = TC.S; from[y*N + x + 1] = -2; x++; } }
        for (let y = y0; y <= y1 + 3 && y < N; y++){ const row = []; for (let x = Math.max(0, x0 - 3); x <= Math.min(N - 1, x1 + 3); x++) if (G[y*N + x] === TC.S) row.push(x);   // Emerald's flights are 1–3 wide
          if (row.length > 3){ const mid = row[row.length >> 1], keep = new Set([mid - 1, mid, mid + 1]); for (const x of row) if (!keep.has(x)){ G[y*N + x] = TC.C; cliff[y*N + x] = 1; from[y*N + x] = -2; } } }
        for (let y = 0; y < N; y++){ const row = []; for (let x = 0; x < N; x++) if (G[y*N + x] === TC.S && x >= x0 - 3 && x <= x1 + 3) row.push(x); if (!row.length) continue;
          for (const x of [Math.min(...row) - 1, Math.max(...row) + 1]){ if (x < 0 || x >= N) continue; const k = y*N + x;
            if ((G[k] === TC.G || G[k] === TC.B || G[k] === TC.D || G[k] === TC.H) && !clear[k] && !lockP[k]){ G[k] = TC.C; cliff[k] = 1; from[k] = -2; } } } }
      else for (let x = 0; x < N; x++){ const col = []; for (let y = y0; y <= y1; y++) if (G[y*N + x] === TC.S) col.push(y); if (!col.length) continue;   // side stairs: flanks above and below
        for (const y of [Math.min(...col) - 1, Math.max(...col) + 1]){ if (y < 0 || y >= N) continue; const k = y*N + x;
          if ((G[k] === TC.G || G[k] === TC.B || G[k] === TC.D || G[k] === TC.H) && !clear[k] && !lockP[k]){ G[k] = TC.C; cliff[k] = 1; from[k] = -2; } } } }
    const reachCount = () => { const r = reachFrom(); let n = 0; for (let i = 0; i < N*N; i++) if (r[i]) n++; return [n, r]; };
    const beatsIn = r => (q.cells || []).filter(e => e.beat !== BEAT.CROSSING && r[(((e.c/per) | 0)*4 + 1)*N + (e.c % per)*4 + 1]).length;
    let stairsRemoved = 0, stairsAdded = 0;
    { let [n0, r0] = reachCount(), b0 = beatsIn(r0);                                       // (b)
      for (const f of flightsNow()){
        const onPath = f.some(k => { const x = k % N, y = (k/N) | 0; return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const nx = x + dx, ny = y + dy; return nx >= 0 && ny >= 0 && nx < N && ny < N && G[ny*N + nx] === TC.P; }); });
        if (onPath || !RELIEF6.pruneStairs) continue;
        for (const k of f) G[k] = TC.C;
        const [n1, r1] = reachCount();
        if (n1 >= n0 - f.length && beatsIn(r1) >= b0){ stairsRemoved++; n0 = n1; } else for (const k of f) G[k] = TC.S; } }
    { let walkN = 0; for (let i = 0; i < N*N; i++) if (isWalk(G[i])) walkN++;              // (c)
      let budget = Math.floor(walkN/100) - flightsNow().length;
      for (let tries = 0; tries < 4 && budget > 0; tries++){
        const r = reachFrom(), seenU = new Uint8Array(N*N); let bestComp = null;
        for (let i0 = 0; i0 < N*N; i0++){ if (r[i0] || seenU[i0] || !isWalk(G[i0]) || G[i0] === TC.S) continue; const comp = [i0], st = [i0]; seenU[i0] = 1;
          while (st.length){ const c = st.pop(), x = c % N, y = (c/N) | 0;
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const nx = x + dx, ny = y + dy, j = ny*N + nx; if (nx < 0 || ny < 0 || nx >= N || ny >= N || seenU[j] || r[j] || !isWalk(G[j])) continue; seenU[j] = 1; st.push(j); comp.push(j); } }
          if (comp.length >= RELIEF6.minShelfTiles && (!bestComp || comp.length > bestComp.length)) bestComp = comp; }
        if (!bestComp) break;
        // a straight 2-wide crossing out of the shelf through a cliff face onto reached ground
        let best = null;
        for (const t of bestComp){ const tx = t % N, ty = (t/N) | 0;
          for (const [dx, dy, pref] of [[0, 1, 0], [1, 0, 2], [-1, 0, 2], [0, -1, 3]]){
            const px = dy ? 1 : 0, py = dx ? 1 : 0, cells = []; let ok = false;
            for (let k = 1; k <= RELIEF6.faceMtn + 1; k++){ const ax = tx + dx*k, ay = ty + dy*k, bx = ax + px, by = ay + py;
              if (bx < 0 || by < 0 || ax < 0 || ay < 0 || bx >= N || by >= N || ax >= N || ay >= N) break;
              const a = ay*N + ax, b = by*N + bx;
              if (cliff[a] && cliff[b] && G[a] === TC.C && G[b] === TC.C && !inBandT(a) && !inBandT(b)){ cells.push(a, b); continue; }
              ok = cells.length > 0 && r[a] && r[b] && isWalk(G[a]) && isWalk(G[b]); break; }
            if (ok && isWalk(G[(ty + py)*N + tx + px]) && (!best || pref + cells.length/2 < best.score)) best = { cells, score:pref + cells.length/2 }; } }
        if (!best){ for (const t of bestComp) r[t] = 1; break; }
        for (const k of best.cells){ G[k] = TC.S; from[k] = -2; } stairsAdded++; budget--; } }
    // 5. tall grass as deliberate fields (composition step 5). Template tall grass only hints where fields go; how much
    // grass the square gets comes from the plan (NDVI and land cover), and it grows as a few compact fields on the 2×2
    // lattice, preferring the path's sides (Gen 3 grass makes you walk through it) and the hunting ground.
    const L5 = N >> 1, hint = new Uint8Array(L5*L5), inField = new Int8Array(L5*L5).fill(-1), b4 = b => blk(b % L5, (b/L5) | 0);
    for (let b = 0; b < L5*L5; b++){ const ks = b4(b); if (ks.some(k => G[k] === TC.H)) hint[b] = 1; for (const k of ks) if (G[k] === TC.H) G[k] = TC.G; }
    const cellOfBlock = b => (((b/L5) | 0) >> 1)*per + ((b % L5) >> 1);
    const hunt = (q.cells || []).find(e => e.beat === BEAT.HUNT);
    const beatBlocks = new Set((q.cells || []).filter(e => e !== hunt).map(e => (((e.c/per) | 0)*2)*L5 + (e.c % per)*2 + L5 + 1));   // the cleared middle of each beat cell
    const nearWater = k => { const x = k % N, y = (k/N) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++){ const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < N && ny < N && (G[ny*N + nx] === TC.W || G[ny*N + nx] === TC.Q)) return true; } return false; };
    const okBlock = b => !beatBlocks.has(b) && b4(b).every(k => G[k] === TC.G && !nearWater(k)) && target[cellOfBlock(b)] === MASS.MEADOW;   // tall grass never at the water's edge
    let want = 0; for (let c = 0; c < per*per; c++) if (target[c] === MASS.MEADOW) want += plan.grass[cellAt(sx, sy, c % per, (c/per) | 0)]*4;   // blocks
    want = Math.round(want); if (hunt) want = Math.max(want, FIELDS.huntingField);
    const nearPath = b => { const x = b % L5, y = (b/L5) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++){ const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < L5 && ny < L5 && b4(ny*L5 + nx).some(k => G[k] === TC.P)) return 1; } return 0; };
    const fields = []; let grassBlocks = 0;
    let meadowHere = 0; for (let c = 0; c < per*per; c++) if (target[c] === MASS.MEADOW) meadowHere += 16;
    const nFields = want < FIELDS.minField ? 0 : Math.min(FIELDS.maxFields, Math.max(1, Math.round(meadowHere*FIELDS.perMeadowTile)));
    for (let f = 0; f < nFields + (hunt ? 1 : 0) && f < FIELDS.maxFields + 1; f++){
      const size = f === 0 && hunt ? FIELDS.huntingField : Math.max(FIELDS.minField, Math.round((want - (hunt ? FIELDS.huntingField : 0))/Math.max(1, nFields)));
      if (grassBlocks >= want) break;
      let seed = -1, ss = -Infinity;
      if (f === 0 && hunt){ const hb = (((hunt.c/per) | 0)*2)*L5 + (hunt.c % per)*2; for (const b of [hb, hb + 1, hb + L5, hb + L5 + 1]) if (okBlock(b)){ seed = b; break; } }
      if (seed < 0) for (let b = 0; b < L5*L5; b++){ if (!okBlock(b) || inField[b] >= 0) continue;
        const x = b % L5, y = (b/L5) | 0; if (fields.some(fl => fl.some(o => Math.max(Math.abs(o % L5 - x), Math.abs(((o/L5) | 0) - y)) <= FIELDS.gap))) continue;
        const sc = FIELDS.templateBonus*hint[b] + 1.2*nearPath(b) + rnd(); if (sc > ss){ ss = sc; seed = b; } }
      if (seed < 0) break;
      const fl = [seed]; inField[seed] = f;
      while (fl.length < size){ let best = -1, bs = -Infinity;
        for (const o of fl){ const x = o % L5, y = (o/L5) | 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const nx = x + dx, ny = y + dy, b = ny*L5 + nx; if (nx < 0 || ny < 0 || nx >= L5 || ny >= L5 || inField[b] >= 0 || !okBlock(b)) continue;
            if (fields.some(fo => fo.some(o2 => Math.max(Math.abs(o2 % L5 - nx), Math.abs(((o2/L5) | 0) - ny)) < FIELDS.gap))) continue;
            let nn = 0; for (const [ex, ey] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const mx = nx + ex, my = ny + ey; if (mx >= 0 && my >= 0 && mx < L5 && my < L5 && inField[my*L5 + mx] === f) nn++; }
            const sc = FIELDS.compact*nn + FIELDS.templateBonus*hint[b] + 0.6*nearPath(b) + FIELDS.noise*rnd(); if (sc > bs){ bs = sc; best = b; } } }
        if (best < 0) break; fl.push(best); inField[best] = f; }
      fields.push(fl); grassBlocks += fl.length;
      for (const b of fl) for (const k of b4(b)) G[k] = TC.H; }
    // 6. details only where something anchors them, each family within a budget: flowers at path bends and in clearings,
    // a sign at the junction, at each trailhead and where the route enters a town, small rocks at the foot of rock;
    // the trailhead landmarks get their objects (cave mouth, ruins, great tree, big rock with a sign)
    const details = [], taken = new Set(), dcount = { flower:0, sign:0, rock:0 }, junction = q.junction;
    const draw = d => rnd() < d.chance ? d.lo + Math.floor(rnd()*(d.hi - d.lo + 1)) : 0;
    const cap = { flower:draw(DETAILS.flowers), sign:draw(DETAILS.signs), rock:draw(DETAILS.rocks) };
    const freeG = i => i >= 0 && i < N*N && G[i] === TC.G && !taken.has(i) && !lockP[i];
    const addD = (i, kind) => { details.push({ i, kind }); taken.add(i); };
    const besideP = i => { const x = i % N, y = (i/N) | 0; return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const nx = x + dx, ny = y + dy; return nx >= 0 && ny >= 0 && nx < N && ny < N && G[ny*N + nx] === TC.P; }); };
    const ring = (cx, cy, r) => { const out = []; for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if (x >= 0 && y >= 0 && x < N && y < N) out.push(y*N + x); return out; };
    for (const e of q.landmarks || []){ const cx = e.c % per, cy = (e.c/per) | 0;
      // the landmark takes the nearest 2×2 block beside its cell's path end that keeps clear of path, trail and water
      // (it stands beside the way on, never on it); a whole tree there makes way for it
      let spot = null, sd = Infinity; const mx = cx*4 + 1.5, my = cy*4 + 1.5;
      for (let by = Math.max(0, cy*2 - 2); by <= Math.min(L5 - 1, cy*2 + 3); by++) for (let bx = Math.max(0, cx*2 - 2); bx <= Math.min(L5 - 1, cx*2 + 3); bx++){
        const ks = blk(bx, by); if (!ks.every(k => G[k] !== TC.P && G[k] !== TC.W && !clear[k] && !lockP[k] && !taken.has(k))) continue;
        if (!ks.some(k => { const x = k % N, y = (k/N) | 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++){ const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < N && ny < N && (G[ny*N + nx] === TC.P || clear[ny*N + nx])) return true; } return false; })) continue;   // within 2 tiles of the way on
        const d = Math.hypot(bx*2 + 0.5 - mx, by*2 + 0.5 - my); if (d < sd){ sd = d; spot = ks; } }
      if (!spot) continue;
      if (e.kind === 'great tree'){ for (const k of spot) G[k] = TC.T; }
      else { const kind = e.kind === 'cave mouth' ? 'cave' : e.kind === 'ruins' ? 'ruins' : 'bigRock'; for (const k of spot){ G[k] = TC.C; addD(k, kind); } }
      e.objectAt = spot[0];
      if (e.kind !== 'cave mouth' && dcount.sign < cap.sign){ const s1 = ring(spot[0] % N, (spot[0]/N) | 0, 2).find(i => freeG(i) && besideP(i)) ?? ring(spot[0] % N, (spot[0]/N) | 0, 2).find(freeG); if (s1 !== undefined){ addD(s1, 'sign'); dcount.sign++; } } }
    if (junction && dcount.sign < cap.sign){ const s1 = ring(junction[0]*4 + 1, junction[1]*4 + 1, 3).find(i => freeG(i) && besideP(i)); if (s1 !== undefined){ addD(s1, 'sign'); dcount.sign++; } }
    for (const [sd, t] of Object.entries(q.ports || {})){ if (dcount.sign >= cap.sign) break;
      const [dx, dy] = { E:[1, 0], W:[-1, 0], S:[0, 1], N:[0, -1] }[sd]; if (!townSet.has((sy + dy)*inp.gridW + sx + dx)) continue;
      const px = sd === 'E' ? N - 9 : sd === 'W' ? 8 : t*4 + 1, py = sd === 'S' ? N - 9 : sd === 'N' ? 8 : t*4 + 1;
      const s1 = ring(px, py, 3).find(i => freeG(i) && besideP(i)); if (s1 !== undefined){ addD(s1, 'sign'); dcount.sign++; } }
    // berry soil: a row of 2 soft-soil tiles in the middle of each berry-patch beat
    for (const e of q.cells || []) if (e.beat === BEAT.BERRY){ const cx = e.c % per, cy = (e.c/per) | 0, i0 = (cy*4 + 1)*N + cx*4 + 1;
      for (const i of [i0, i0 + 1]) if (G[i] === TC.G && !taken.has(i)) addD(i, 'soil'); }
    // flowers: beside tree edges, near the square's edge first (measured anchors on the vanilla routes)
    const anchors = [];
    for (let b = 0; b < L5*L5; b++){ const x = b % L5, y = (b/L5) | 0; if (!b4(b).every(k => G[k] === TC.G)) continue;
      let t = 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < L5 && ny < L5 && G[ny*2*N + nx*2] === TC.T) t++; }
      const edge = x < 2 || y < 2 || x >= L5 - 2 || y >= L5 - 2;          // within 4 tiles of the square's edge
      if (t >= 1) anchors.push([x*2, y*2, rnd() - (edge ? 0.5 : 0) - 0.2*t]); }
    anchors.sort((a, b) => a[2] - b[2]);
    for (const [ax, ay] of anchors){ if (dcount.flower >= cap.flower) break; let n = 0;
      const spots = ring(ax, ay, 2).filter(i => freeG(i) && !besideP(i)).map(i => [i, rnd()]).sort((a, b) => a[1] - b[1]);
      for (const [i] of spots){ if (n >= cap.flowerPerAnchor || dcount.flower >= cap.flower) break; addD(i, 'flower'); n++; dcount.flower++; } }
    // small rocks where open ground meets rock
    for (let i = 0; i < N*N && dcount.rock < cap.rock; i++){ if (!freeG(i) || rnd() > 0.15) continue; const x = i % N, y = (i/N) | 0;
      if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const nx = x + dx, ny = y + dy; return nx >= 0 && ny >= 0 && nx < N && ny < N && G[ny*N + nx] === TC.C && !taken.has(ny*N + nx); })) continue;
      if (details.some(d => d.kind === 'rock' && Math.abs(d.i % N - x) + Math.abs(((d.i/N) | 0) - y) < 6)) continue;
      // never in a gap: the walkable tiles around it must stay joined around it (so no way through is closed)
      const rg = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]].map(([dx, dy]) => { const nx = x + dx, ny = y + dy; return nx >= 0 && ny >= 0 && nx < N && ny < N && G[ny*N + nx] !== TC.T && G[ny*N + nx] !== TC.C && G[ny*N + nx] !== TC.W; });
      let runs = 0; for (let k = 0; k < 8; k++){ if (!rg[k] || rg[(k + 7) % 8]) continue;      // each run of open ring tiles…
        let e = false; for (let j = k; rg[j % 8] && j < k + 8; j++) if (j % 2) e = true; if (e) runs++; }   // …that holds a side neighbour
      if (runs > 1 || rg.every(Boolean) === false && runs === 0) continue;
      addD(i, 'rock'); G[i] = TC.C; dcount.rock++; }
    // ledges (step 6): one-way drops on flat open ground within a few tiles of the path, never beside a cliff, stairs
    // or another ledge, open at both ends so there is always a way back round; kept only if nothing becomes unreachable.
    // A ledge jumps *toward* the path: path to the south → a row you jump down (south); to the east or west → a
    // column you jump sideways. (Emerald has no north ledges.)
    let ledges = 0; const LG = RELIEF6.ledges, ledgeDirs = { s:0, e:0, w:0 };
    const isLedge = v => v === TC.L || v === TC.K || v === TC.Y;
    if (!town && path.size){ const isOpenW = v => v === TC.G || v === TC.D || v === TC.B;   // ledges stand in plain ground: never against the path or tall grass (Emerald never does)
      const nearRelief = i => ring(i % N, (i/N) | 0, 2).some(j => cliff[j] || G[j] === TC.S || G[j] === TC.R || isLedge(G[j]));
      const pathSide = (ks) => { let bx = 0, by = 0; for (const k of ks){ bx += k % N; by += (k/N) | 0; } bx /= ks.length; by /= ks.length;
        let best = null, bd = Infinity; for (const j of ring(Math.round(bx), Math.round(by), LG.nearPath + 1)) if (G[j] === TC.P){ const d = Math.hypot(j % N - bx, ((j/N) | 0) - by); if (d < bd){ bd = d; best = j; } }
        if (!best) return null; const dx = best % N - bx, dy = ((best/N) | 0) - by;
        return Math.abs(dy) >= Math.abs(dx) ? (dy > 0 ? 's' : null) : (dx > 0 ? 'e' : 'w'); };
      const nearP = i => ring(i % N, (i/N) | 0, 1).some(j => G[j] === TC.P || G[j] === TC.H || G[j] === TC.S);
      const okTile = (i, across) => G[i] === TC.G && !taken.has(i) && !clear[i] && !lockP[i] && !nearP(i) && isOpenW(G[i - across]) && isOpenW(G[i + across]) &&
        level[i] === level[i - across] && level[i] === level[i + across] && !nearRelief(i);
      const runs = [];
      for (let y = BAND; y < N - BAND; y++){ let x0 = -1;                  // rows (south ledges)
        for (let x = BAND; x <= N - BAND; x++){ const ok = x < N - BAND && okTile(y*N + x, N);
          if (ok && x0 < 0) x0 = x; if (!ok && x0 >= 0){ if (x - x0 >= LG.minLen) runs.push({ ks:Array.from({ length:Math.min(LG.maxLen, x - x0) }, (_, k) => y*N + x0 + k), dir:'s', r:rnd() }); x0 = -1; } } }
      for (let x = BAND; x < N - BAND; x++){ let y0 = -1;                  // columns (east / west ledges)
        for (let y = BAND; y <= N - BAND; y++){ const ok = y < N - BAND && okTile(y*N + x, 1);
          if (ok && y0 < 0) y0 = y; if (!ok && y0 >= 0){ if (y - y0 >= LG.minLen) runs.push({ ks:Array.from({ length:Math.min(LG.maxLen, y - y0) }, (_, k) => (y0 + k)*N + x), dir:'ew', r:rnd() }); y0 = -1; } } }
      runs.sort((a, b) => a.r - b.r);
      const countReach = () => { const r = reachFrom(); let n = 0; for (let i = 0; i < N*N; i++) if (r[i]) n++; return n; };
      let base = countReach();
      for (const run of runs){ if (ledges >= LG.maxPerSquare) break; const ks = run.ks;
        const side = pathSide(ks); if (!side || (run.dir === 's') !== (side === 's')) continue;
        const first = ks[0], last = ks[ks.length - 1], step = run.dir === 's' ? 1 : N;           // open at both ends
        if (!isOpenW(G[first - step]) || !isOpenW(G[last + step])) continue;
        if (ks.some(k => G[k] !== TC.G || nearRelief(k))) continue;          // an earlier ledge may now be close
        const cls = side === 's' ? TC.L : side === 'e' ? TC.K : TC.Y;
        for (const k of ks) G[k] = cls;
        const after = countReach();
        if (after < base - ks.length){ for (const k of ks) G[k] = TC.G; continue; }   // it sealed something off: undo
        base = after; ledges++; ledgeDirs[side]++; for (const k of ks){ taken.add(k); from[k] = -2; } } }
    let stairTiles = 0, climbTiles = 0, stairsInBand = 0, flights = 0; { const seenS = new Uint8Array(N*N);
      for (let i = 0; i < N*N; i++){ if (G[i] === TC.R) climbTiles++; if (G[i] !== TC.S) continue; stairTiles++;
        const x = i % N, y = (i/N) | 0; if (x < BAND || y < BAND || x >= N - BAND || y >= N - BAND) stairsInBand++;
        if (seenS[i]) continue; flights++; const st = [i]; seenS[i] = 1;
        while (st.length){ const c = st.pop(), cx = c % N, cy = (c/N) | 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const nx = cx + dx, ny = cy + dy, j = ny*N + nx; if (nx < 0 || ny < 0 || nx >= N || ny >= N || seenS[j] || G[j] !== TC.S) continue; seenS[j] = 1; st.push(j); } } } }
    let tallTiles = 0, meadowTiles = 0; for (let i = 0; i < N*N; i++){ if (G[i] === TC.H) tallTiles++; }
    for (let c = 0; c < per*per; c++) if (target[c] === MASS.MEADOW) meadowTiles += 16;
    // edge cleanup (step 7): shallow water is fringed by sand, as on Emerald's beaches; then any 2×2 arrangement of
    // classes that Emerald's routes never show is repaired by changing one unprotected ground tile (grass, tall
    // grass, sand, bare ground) to the class that makes the most windows around it ordinary — kept only if nothing
    // becomes unreachable
    for (let ring = 0; ring < 2; ring++){ const next = [];                // a sand shore 2 tiles wide (a 1-tile strip can't be drawn)
      for (let i = 0; i < N*N; i++){ if (G[i] !== TC.G || taken.has(i) || clear[i]) continue; const x = i % N, y = (i/N) | 0;
        if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const nx = x + dx, ny = y + dy; return nx >= 0 && ny >= 0 && nx < N && ny < N && (G[ny*N + nx] === TC.Q || (ring && G[ny*N + nx] === TC.D)); })) next.push(i); }
      for (const i of next){ G[i] = TC.D; from[i] = -2; } }
    // the path never runs right along pond water: pond tiles touching the path become a grass shore (rivers it crosses stay)
    for (let i = 0; i < N*N; i++){ if (G[i] !== TC.W) continue; const x = i % N, y = (i/N) | 0;
      if (plan.river[cellAt(sx, sy, x >> 2, y >> 2)]) continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const nx = x + dx, ny = y + dy; return nx >= 0 && ny >= 0 && nx < N && ny < N && G[ny*N + nx] === TC.P; })){ G[i] = TC.G; from[i] = -2; } }
    let edgeRepairs = 0, oddEdges = 0;
    const V = opts.vocab;
    if (V){ const LET = 'GHDQTWCPSCsewP', key = (x, y) => LET[G[y*N + x]] + LET[G[y*N + x + 1]] + LET[G[(y + 1)*N + x]] + LET[G[(y + 1)*N + x + 1]];
      const oddAt = i => { const x = i % N, y = (i/N) | 0; let n = 0; for (let dy = -1; dy <= 0; dy++) for (let dx = -1; dx <= 0; dx++){ const wx = x + dx, wy = y + dy; if (wx < 0 || wy < 0 || wx >= N - 1 || wy >= N - 1) continue; if (!V[key(wx, wy)]) n++; } return n; };
      const soft = v => v === TC.G || v === TC.H || v === TC.D || v === TC.B;
      const before = reachFrom(); let n0 = 0; for (let i = 0; i < N*N; i++) if (before[i]) n0++;
      const saved = Int8Array.from(G), savedFrom = Int16Array.from(from);
      for (let pass = 0; pass < 2; pass++) for (let y = 0; y < N - 1; y++) for (let x = 0; x < N - 1; x++){ if (V[key(x, y)]) continue;
        let best = null, bestN = Infinity;
        for (const i of [y*N + x, y*N + x + 1, (y + 1)*N + x, (y + 1)*N + x + 1]){ if (!soft(G[i]) || taken.has(i) || clear[i] || lockP[i]) continue;
          const was = G[i], cur = oddAt(i);
          for (const c of [TC.G, TC.B, TC.D, TC.C, TC.H]){ if (c === was) continue; G[i] = c; const n = oddAt(i); if (n < cur && n < bestN){ bestN = n; best = [i, c]; } }
          G[i] = was; }
        if (best){ G[best[0]] = best[1]; from[best[0]] = -2; edgeRepairs++; } }
      const after = reachFrom(); let n1 = 0; for (let i = 0; i < N*N; i++) if (after[i]) n1++;
      if (n1 < n0 - edgeRepairs || (q.cells || []).some(e => { const k = (((e.c/per) | 0)*4 + 1)*N + (e.c % per)*4 + 1; return before[k] && !after[k]; })){ G.set(saved); from.set(savedFrom); edgeRepairs = 0; }
      for (let y = 0; y < N - 1; y++) for (let x = 0; x < N - 1; x++) if (!V[key(x, y)]) oddEdges++; }
    // Emerald's beaches never meet grass side by side (sand sits below a rock edge — Routes 104, 109): grass beside
    // or above sand becomes rock; grass below sand stays. Kept only if nothing becomes unreachable
    if (opts.beachRock !== false){ const cR = () => { const r = reachFrom(); let n = 0; for (let i = 0; i < N*N; i++) if (r[i]) n++; return n; }, r0 = cR(), savedB = Int8Array.from(G); let nB = 0;
      for (let i = 0; i < N*N; i++){ if ((G[i] !== TC.G && G[i] !== TC.H && G[i] !== TC.T) || taken.has(i) || lockP[i]) continue; const x = i % N, y = (i/N) | 0;
        const d = (dx, dy) => { const nx = x + dx, ny = y + dy; return nx >= 0 && ny >= 0 && nx < N && ny < N && G[ny*N + nx] === TC.D; };
        if (!(d(1, 0) || d(-1, 0) || d(0, 1))) continue;
        if (G[i] === TC.T){ const yy = y & ~1; for (const t of [yy*N + x, (yy + 1)*N + x]) if (t < N*N && G[t] === TC.T) G[t] = TC.C; }   // a whole tree becomes rock
        else { G[i] = TC.C; nB++; } }
      if (cR() < r0 - nB){ G.set(savedB); } else for (let i = 0; i < N*N; i++) if (G[i] !== savedB[i]) from[i] = -2; }
    // tileability (step 7, zero illegal tiles): find the spots where no choice of Emerald metatiles can be legal (the
    // solver's arc consistency empties them) and reshape the layout there — each such tile, and its unprotected
    // neighbours, takes the class that makes the 3×3 shapes around it ones Emerald shows. Looks and collision change
    // together. Repeated until none are left (or 6 rounds); undone if anything becomes unreachable.
    let reshaped = 0, untileable = -1;
    // experimental, opt-in (opts.reshape): about 1 s per square
    if (opts.reshape && opts.tileModel && opts.tileModel.adjGeneral){ const TM = opts.tileModel, tsName0 = tsOf(sx, sy, q.role || 'town'), setM = tsName0 !== 'petalburg' && TM.sets && TM.sets[tsName0];
      const R = adjRules(TM, setM), S3 = shape3Set(TM);
      const other = (dx, dy) => { const t = tilesets.get((sx + dx) + ',' + (sy + dy)); return t !== undefined && t !== tsName0; };
      const oW = other(-1, 0), oE = other(1, 0), oN = other(0, -1), oS = other(0, 1);
      const bandT = i => { const x = i % N, y = (i/N) | 0; return (x < BAND && oW) || (x >= N - BAND && oE) || (y < BAND && oN) || (y >= N - BAND && oS); };
      const allowT = (i, m) => m < 512 ? true : !bandT(i) && (!setM || setM.slots[m] !== undefined) && (setM || m < 512 + 144);
      const wk = i => plan.waterKind[cellAt(sx, sy, (i % N) >> 2, ((i/N) | 0) >> 2)] === 1;
      const letter = (v, i) => v === TC.W ? (wk(i) ? 'W' : 'O') : TPL_REAL[v];
      const letters = () => Array.from(G, (v, i) => letter(v, i));
      const isProt = i => lockP[i] || clear[i] || taken.has(i) || [TC.T, TC.P, TC.S, TC.R, TC.L, TC.K, TC.Y].includes(G[i]);
      const unseenAround = (L, i) => { const x = i % N, y = (i/N) | 0; let u = 0;
        for (let oy = y - 2; oy <= y; oy++) for (let ox = x - 2; ox <= x; ox++){ if (ox < 0 || oy < 0 || ox > N - 3 || oy > N - 3) continue;
          let k = ''; for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) k += L[(oy + dy)*N + ox + dx]; if (!S3.has(k)) u++; } return u; };
      const before = reachFrom(); let n0 = 0; for (let i = 0; i < N*N; i++) if (before[i]) n0++;
      const savedG = Int8Array.from(G), savedFrom = Int16Array.from(from);
      for (let round = 0; round < (opts.reshapeRounds ?? 6); round++){
        const L = letters(), fails = solveLegalTiles(L, N, N, setM || TM, 1, { adj:R, allow:allowT, findOnly:true }) || [];
        untileable = fails.length; if (!fails.length) break;
        // try changing one unprotected tile near each failing spot to each class, judged by a small local solve
        // (9×9 around the spot): keep the change that leaves the fewest untileable tiles there
        const localFails = (L, cx, cy) => { const x0 = Math.max(0, Math.min(N - 9, cx - 4)), y0 = Math.max(0, Math.min(N - 9, cy - 4)), sub = [];
          for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) sub.push(L[(y0 + y)*N + x0 + x]);
          const fl = solveLegalTiles(sub, 9, 9, setM || TM, 1, { adj:R, allow:(k, m) => allowT((y0 + ((k/9) | 0))*N + x0 + k % 9, m), findOnly:true }) || [];
          return fl.filter(k => Math.abs(k % 9 + x0 - cx) <= 2 && Math.abs(((k/9) | 0) + y0 - cy) <= 2).length; };
        let changedThisRound = 0;
        for (const f of fails){ const fx = f % N, fy = (f/N) | 0; let base = localFails(L, fx, fy); if (!base) continue;
          let best = null, bestN = base;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++){ const nx = fx + dx, ny = fy + dy; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue; const i = ny*N + nx;
            if (isProt(i)) continue; const was = G[i];
            for (const c of [TC.G, TC.D, TC.B, TC.C, TC.W, TC.Q, TC.H]){ if (c === was) continue; L[i] = letter(c, i); const nf = localFails(L, fx, fy) + (isWalk(c) !== isWalk(was) ? 0.5 : 0);
              if (nf < bestN){ bestN = nf; best = [i, c]; } }
            L[i] = letter(was, i); }
          if (best){ G[best[0]] = best[1]; L[best[0]] = letter(best[1], best[0]); from[best[0]] = -2; reshaped++; changedThisRound++; } }
        if (!changedThisRound) break; }
      const after = reachFrom(); let n1 = 0; for (let i = 0; i < N*N; i++) if (after[i]) n1++;
      if (n1 < n0 - reshaped || (q.cells || []).some(e => { const k = (((e.c/per) | 0)*4 + 1)*N + (e.c % per)*4 + 1; return before[k] && !after[k]; })){ G.set(savedG); from.set(savedFrom); reshaped = 0; }
      if (untileable !== 0){ const L = letters(), fl = solveLegalTiles(L, N, N, setM || TM, 1, { adj:R, allow:allowT, findOnly:true }) || []; untileable = fl.length;
        if (opts.troubleLog) for (const f of fl){ const x = f % N, y = (f/N) | 0; let k = ''; for (let dy = -1; dy <= 1; dy++){ for (let dx = -1; dx <= 1; dx++){ const nx = x + dx, ny = y + dy; k += nx < 0 || ny < 0 || nx >= N || ny >= N ? '#' : L[ny*N + nx]; } k += dy < 1 ? '/' : ''; }
          opts.troubleLog.push(k + (isProt(f) ? ' prot' : '') + (bandT(f) ? ' band' : '')); } } }
    // 4. measure: whole trees, reachable ground, off-path share, beats reachable
    let partial = 0;
    for (let y = 0; y < N; y += 2) for (let x = 0; x < N; x++){ if ((G[y*N + x] === TC.T) !== (G[(y + 1)*N + x] === TC.T)) partial++; }   // half a tree
    const walk = isWalk, seen = new Uint8Array(N*N), stack = [];
    for (let i = 0; i < N*N; i++) if ((G[i] === TC.P || (clear[i] && !path.size)) && walk(G[i])){ seen[i] = 1; stack.push(i); }
    if (!stack.length){ const i = (N >> 1)*N + (N >> 1); if (walk(G[i])){ seen[i] = 1; stack.push(i); } }
    while (stack.length){ const i = stack.pop(), x = i % N, y = (i/N) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const nx = x + dx, ny = y + dy, j = ny*N + nx; if (nx < 0 || ny < 0 || nx >= N || ny >= N || seen[j] || !walk(G[j])) continue; seen[j] = 1; stack.push(j); } }
    let reach = 0, onPath = 0, walkable = 0; for (let i = 0; i < N*N; i++){ if (walk(G[i])) walkable++; if (seen[i]){ reach++; if (G[i] === TC.P) onPath++; } }
    const beatsOff = (q.cells || []).filter(e => e.beat !== BEAT.CROSSING).filter(e => { const cx = e.c % per, cy = (e.c/per) | 0; return !seen[(cy*4 + 1)*N + cx*4 + 1]; }).length;
    const bySize = {}; for (const u of used) bySize[`${u.w}x${u.h}`] = (bySize[`${u.w}x${u.h}`] || 0) + u.w*u.h;
    const tileset = tsOf(sx, sy, q.role);
    // Gen 3's own tiles as strong examples (step 7): a tile keeps its template's original metatile when it and all 8
    // neighbours still have the template's classes from the same placement (the shape survived every later step),
    // and the metatile is General or from this square's own tileset. Water is left to the model (sea vs pond).
    const fixed = new Int16Array(N*N).fill(-1); let fixedN = 0;
    for (let i = 0; i < N*N; i++){ const k = from[i], m = tplId[i]; if (k < 0 || m < 0 || G[i] !== tplCls[i] || G[i] === TC.W) continue;
      if (m >= 512 && used[k].sec !== tileset) continue;
      const x = i % N, y = (i/N) | 0; let ok = true;
      for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++){ const nx = x + dx, ny = y + dy; if (!dx && !dy) continue;
        if (nx < 0 || ny < 0 || nx >= N || ny >= N){ ok = false; break; } const j = ny*N + nx; if (from[j] !== k || G[j] !== tplCls[j]){ ok = false; break; } }
      if (ok){ fixed[i] = m; fixedN++; } }
    const waterK = new Uint8Array(N*N); for (let i = 0; i < N*N; i++) waterK[i] = plan.waterKind[cellAt(sx, sy, (i % N) >> 2, ((i/N) | 0) >> 2)] || 2;
    out.push({ x:sx, y:sy, town:town ? town.name : null, role:q.role || 'town', tileset, waterK, fixed, grid:G, from, used, cells:q.cells || [], details, level,
      stats:{ waterWidened, shoreTrees, reshaped, untileable, sideStairSpots:sideStairSpots.length, fromTemplateTiles:fixedN, edgeRepairs, oddEdges, relief:{ cliffTiles, stairTiles, flights, climbTiles, ledges, ledgeDirs, stairsInBand, gaps, stairsAdded, stairsRemoved, levels:[...new Set(level)].filter(v => v >= 0).sort() }, tilesBySize:bySize, templates:used.length, treeBlocksSnapped:snapped, grassScraps:scraps, tallGrassWanted:want*4, tallGrass:tallTiles, fields:fields.length, meadowTiles, details:{ ...dcount, landmarks:(q.landmarks || []).filter(e => e.objectAt !== undefined).length }, accessCuts:cuts, distinct:useCount.size, maxReuse:Math.max(0, ...useCount.values()), authoredCells:authored,
              partialTrees:partial, treesCleared, bridges, reachable:reach, walkable, sealed:walkable - reach,
              offPath:reach >= 64 && path.size ? 1 - onPath/reach : null, beatsUnreachable:beatsOff } });
  }
  const sum = k => out.reduce((a, o) => a + (o.stats[k] || 0), 0), offs = out.map(o => o.stats.offPath).filter(v => v !== null).sort((a, b) => a - b);
  const tiles = {}; for (const o of out) for (const [k, v] of Object.entries(o.stats.tilesBySize)) tiles[k] = (tiles[k] || 0) + v;
  return { N, per, squares:out, tilesets, stats:{ squares:out.length, tilesBySize:tiles, authoredCells:sum('authoredCells'), partialTrees:sum('partialTrees'),
    relief:['cliffTiles', 'stairTiles', 'flights', 'climbTiles', 'ledges', 'stairsInBand', 'gaps', 'stairsAdded', 'stairsRemoved'].reduce((o, k) => (o[k] = out.reduce((a, q) => a + q.stats.relief[k], 0), o), {}),
    edgeRepairs:sum('edgeRepairs'), oddEdges:sum('oddEdges'), reshaped:sum('reshaped'), untileable:out.reduce((a, o) => a + Math.max(0, o.stats.untileable), 0),
    beatsUnreachable:sum('beatsUnreachable'), accessCuts:sum('accessCuts'), sealedShare:sum('sealed')/Math.max(1, sum('walkable')), offPathMedian:offs.length ? offs[offs.length >> 1] : null,
    maxReuse:Math.max(0, ...out.map(o => o.stats.maxReuse)) } };
}
// draws the fitted templates for a window: one pixel block per tile, trees as whole 2×2 blobs, beats as letters
function templateRGBA(fit, opts = {}){
  const win = opts.window, N = fit.N, px = opts.tilePx || 4, W = win.w*N*px, H = win.h*N*px, img = new Uint8ClampedArray(W*H*4), labels = [];
  for (let i = 0; i < W*H; i++){ img[i*4] = 40; img[i*4 + 1] = 40; img[i*4 + 2] = 52; img[i*4 + 3] = 255; }
  for (const s of fit.squares){
    if (s.x < win.x0 || s.y < win.y0 || s.x >= win.x0 + win.w || s.y >= win.y0 + win.h) continue;
    const ox = (s.x - win.x0)*N*px, oy = (s.y - win.y0)*N*px;
    for (let ty = 0; ty < N; ty++) for (let tx = 0; tx < N; tx++){ const v = s.grid[ty*N + tx]; if (v < 0) continue;
      let col = TCLS_COLORS[v];
      const lv = s.level ? s.level[ty*N + tx] : 0; if (lv > 0 && v !== TC.W) col = col.map(c => Math.min(255, c + 14*lv));   // higher shelves lighter
      if (v === TC.T){ const lx = tx & 1, ly = ty & 1; if (!lx && !ly) col = [40, 125, 60]; }       // a highlight on each whole tree
      if (opts.showSource && s.from[ty*N + tx] === -2 && v !== TC.P) col = col.map(c => c*0.6 + 100);
      for (let y = 0; y < px; y++) for (let x = 0; x < px; x++){ const o = ((oy + ty*px + y)*W + ox + tx*px + x)*4; img[o] = col[0]; img[o + 1] = col[1]; img[o + 2] = col[2]; } }
    for (const d of s.details || []){ const col = DETAIL_GLYPH[d.kind]; if (!col) continue; const tx = d.i % N, ty = (d.i/N) | 0;
      for (let y = 0; y < px; y++) for (let x = 0; x < px; x++){ const o = ((oy + ty*px + y)*W + ox + tx*px + x)*4; img[o] = col[0]; img[o + 1] = col[1]; img[o + 2] = col[2]; } }
    if (opts.showChunks) for (const u of s.used){ if (u.w === 4) continue;
      for (let k = 0; k < u.w*px; k++) for (const yy of [u.y*px, (u.y + u.h)*px - 1]){ const o = ((oy + yy)*W + ox + u.x*px + k)*4; img[o] = 255; img[o + 1] = 230; img[o + 2] = 0; }
      for (let k = 0; k < u.h*px; k++) for (const xx of [u.x*px, (u.x + u.w)*px - 1]){ const o = ((oy + u.y*px + k)*W + ox + xx)*4; img[o] = 255; img[o + 1] = 230; img[o + 2] = 0; } }
    for (const e of s.cells){ const cx = e.c % fit.per, cy = (e.c/fit.per) | 0; labels.push({ x:ox + (cx*4 + 2)*px, y:oy + (cy*4 + 2)*px, text:BEAT_GLYPH[e.beat] || '?', hidden:!!e.hidden }); }
    labels.push({ x:ox + 4, y:oy + 12, text:s.town ? `town · ${s.town}` : s.role, role:true });
  }
  if (opts.showSeams !== false) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){ if (x % (N*px) && y % (N*px)) continue; const o = (y*W + x)*4; img[o] = 200; img[o + 1] = 40; img[o + 2] = 40; }
  return { width:W, height:H, data:img, labels };
}

// the fitted templates drawn with real Gen 3 tiles by the learned tile model. The model knows General + Petalburg,
// which have no sand or shallow water, so those borrow path and water tiles and are marked as guessed.
const TPL_REAL = ['G', 'H', 'D', 'Q', 'T', 'W', 'C', 'P', 'S', 'C', 's', 'e', 'w', 'P'];     // sand and shallow water have their own tiles now; water → sea or pond per tile
// land cover → the Emerald tileset whose routes look most like it (step 7)
// a square's Emerald tileset, by the main land cover of its land cells (sea routes: Mossdeep). Shared by the fitter and
// the plan check (validate.js)
function squareTileset(plan, sx, sy, role){ const per = plan.per, cov = new Array(NCLS).fill(0);
  for (let c = 0; c < per*per; c++){ const k = (sy*per + ((c/per) | 0))*plan.CW + sx*per + c % per; if (plan.mass[k] === MASS.WATER) continue; cov[plan.biome[k]]++; }
  let top = 0; for (let k = 1; k < NCLS; k++) if (cov[k] > cov[top]) top = k;
  return role === 'sea route' ? 'mossdeep' : TILESET_OF[top] || 'petalburg'; }
const TILESET_OF = { [CLS.GRASS]:'petalburg', [CLS.CROP]:'petalburg', [CLS.URBAN]:'petalburg', [CLS.FOREST]:'rustboro', [CLS.WETLAND]:'fortree',
  [CLS.MANGROVE]:'fortree', [CLS.DESERT]:'mauville', [CLS.DRY]:'fallarbor', [CLS.ROCKY]:'lavaridge', [CLS.SNOW]:'lavaridge', [CLS.TUNDRA]:'fallarbor', [CLS.WATER]:'mossdeep' };
// details drawn with fixed tiles from the General tileset (atlas indices in tileModel.js); a 2×2 object lists its
// tiles top-left, top-right, bottom-left, bottom-right. Cave mouths and ruins are placeholders until relief (step 6)
// and authored art; the model's own random flowers are replaced by plain grass so flowers only appear where anchored.
const DETAIL_TILES = { flower:4, sign:27, rock:197, cave:[124, 417, 124, 433], ruins:[173, 173, 173, 173], bigRock:[197, 197, 197, 197], soil:268 };
const MODEL_FLOWER = 4, MODEL_GRASS = 1;
// Emerald's round 2×2 trees (General metatiles, identified by eye): never mixed into a map of column trees (owner, Dec 5)
const ROUND_TREE = new Set([468, 469, 470, 471, 476, 477, 484, 485, 486, 487, 492, 493, 498, 499, 500, 501]);
// atlas: { width, data } RGBA of the main atlas (General + Petalburg), with .sets[name] = { width, data } for the
// other tilesets' own tiles (decoded by the caller). Each square is drawn with its own tileset's model; the seam band
// takes General tiles only; guessed share is compared with that tileset's vanilla guess rate.
// adjacency rules (step 7): which metatile Emerald puts east of / below which, with counts. A tileset's rules are
// the General–General pairs from every outdoor map plus the pairs with its own tiles from its own maps.
const adjCache = new WeakMap();
function adjRules(model, set){
  const key = set || model; if (adjCache.has(key)) return adjCache.get(key);
  const E = new Map(), S = new Map();
  const load = (packs) => { if (!packs) return; [E, S].forEach((T, d) => { for (const [a, list] of Object.entries(packs[d] || {})){ let m = T.get(+a); if (!m) T.set(+a, m = new Map());
      for (const e of list.split(',')){ const [b, n] = e.split(':'); m.set(+b, (m.get(+b) || 0) + +n); } } }); };
  load(model.adjGeneral); load(set ? set.adj : model.adj);
  const Wr = new Map(), Nr = new Map();                // reverse: what Emerald puts west of / above a metatile
  for (const [T, Rv] of [[E, Wr], [S, Nr]]) for (const [a, m] of T) for (const [b, n] of m){ let r = Rv.get(b); if (!r) Rv.set(b, r = new Map()); r.set(a, n); }
  const cls = new Map(), byClass = {};                 // every metatile's class (look-ahead), General from the main model
  for (const src of [model.idClassGeneral || {}, (set ? set.idClass : model.idClass) || {}, model.classIds || {}, (set && set.classIds) || {}]) for (const [c, ids] of Object.entries(src)) for (const m of ids){
    if (!cls.has(m)) cls.set(m, c); (byClass[c] || (byClass[c] = new Set())).add(m); }
  const legalE = (a, b) => !!(E.get(a) && E.get(a).has(b)), legalS = (a, b) => !!(S.get(a) && S.get(a).has(b)), canSc = new Map();
  const freq = new Map(); for (const [a, m] of E){ let t = 0; for (const v of m.values()) t += v; freq.set(a, t); }
  const sortedBy = {}; for (const [c, set] of Object.entries(byClass)) sortedBy[c] = [...set].sort((a, b) => (freq.get(b) || 0) - (freq.get(a) || 0));
  const r = { E, S, Wr, Nr, legalE, legalS, freq, classOf:m => cls.get(m), classIds:c => sortedBy[c] || [],
    canE:(m, c, ne) => { const nx = E.get(m); if (!nx) return false; for (const b of nx.keys()) if (cls.get(b) === c && (ne < 0 || legalS(ne, b))) return true; return false; },
    canS:(m, c) => { const k = m*64 + c.charCodeAt(0); if (canSc.has(k)) return canSc.get(k); const nx = S.get(m); let ok = false;
      if (nx) for (const b of nx.keys()) if (cls.get(b) === c){ ok = true; break; } canSc.set(k, ok); return ok; } };
  // can a run of class c starting with m (going south / east) end in class end: m itself, or a same-class tile it leads to
  const reach2 = (T, m, c, end, memo) => { const k = m*4096 + c.charCodeAt(0)*64 + end.charCodeAt(0); if (memo.has(k)) return memo.get(k);
    const nx = T.get(m); let ok = false;
    if (nx){ for (const b of nx.keys()) if (cls.get(b) === end){ ok = true; break; }
      if (!ok) for (const b of nx.keys()){ if (cls.get(b) !== c) continue; const nb = T.get(b); if (nb) for (const d of nb.keys()) if (cls.get(d) === end){ ok = true; break; } if (ok) break; } }
    memo.set(k, ok); return ok; };
  const mS = new Map(), mE = new Map();
  r.canS2 = (m, c, end) => reach2(S, m, c, end, mS); r.canE2 = (m, c, end) => reach2(E, m, c, end, mE);
  adjCache.set(key, r); return r;
}
function templateRealRGBA(fit, model, atlas, opts = {}){
  const win = opts.window, N = fit.N, TS = 16, W = win.w*N*TS, H = win.h*N*TS, img = new Uint8ClampedArray(W*H*4), labels = [];
  for (let i = 0; i < W*H; i++){ img[i*4] = 40; img[i*4 + 1] = 44; img[i*4 + 2] = 60; img[i*4 + 3] = 255; }
  const placedMaps = []; let approx = 0, total = 0, bandSecondary = 0, illegalPairs = 0, allPairs = 0, stuck = 0, backtracked = 0, solved = 0, unsolved = 0, borrowedT = 0; const byTs = {}, secByTs = {}, tplShare = [];
  for (const s of fit.squares){
    if (s.x < win.x0 || s.y < win.y0 || s.x >= win.x0 + win.w || s.y >= win.y0 + win.h) continue;
    const tsName = s.tileset || 'petalburg', set = tsName !== 'petalburg' && model.sets && model.sets[tsName], m6 = set || model;
    const satlas = set && atlas.sets && atlas.sets[tsName];
    const cl = Array.from(s.grid, (v, i) => v === TC.W ? (s.waterK && s.waterK[i] === 1 ? 'W' : 'O') : TPL_REAL[v] || 'G');
    // the seam band takes General tiles only where the map next door uses a different tileset (the game draws the
    // neighbour's edge with this map's tiles); next to a map with the same tileset, or none, the band is free
    const other = (dx, dy) => { const t = fit.tilesets && fit.tilesets.get((s.x + dx) + ',' + (s.y + dy)); return t !== undefined && t !== tsName; };
    const oW = other(-1, 0), oE = other(1, 0), oN = other(0, -1), oS = other(0, 1);
    const inBand = i => { const x = i % N, y = (i/N) | 0; return (x < BAND && oW) || (x >= N - BAND && oE) || (y < BAND && oN) || (y >= N - BAND && oS); };
    const allow = (i, m) => ROUND_TREE.has(m) ? false : m < 512 ? true : !inBand(i) && (!set || set.slots[m] !== undefined) && (set || m < 512 + 144);
    const R6 = model.adjGeneral && opts.legalOnly !== false ? adjRules(model, set) : null;
    let pl = R6 && opts.solver === true ? solveLegalTiles(cl, N, N, m6, hash32(s.x, s.y, 99), { allow, fallback:set ? model : null, fixed:s.fixed, adj:R6, why:opts.why, borrow:!!opts.borrow }) : null;
    if (pl){ solved++; borrowedT += pl.borrowed; } else { pl = placeRealTiles(cl, N, N, m6, hash32(s.x, s.y, 99), { allow, consistent:true, fallback:set ? model : null, fixed:s.fixed, adj:R6 }); if (R6) unsolved++; }
    let fixedUsed = 0; if (s.fixed) for (let i = 0; i < N*N; i++) if (s.fixed[i] >= 0 && pl.ids[i] === s.fixed[i]) fixedUsed++;
    let secN = 0; for (let i = 0; i < N*N; i++) if (pl.ids[i] >= 512) secN++;
    // no sprinkle: the model's random flowers, and odd ground tiles in the middle of open grass, become this map's
    // own plain grass — the grass tile it uses most (General grass on Petalburg routes, ash grass on Fallarbor's...)
    const gCount = new Map(); for (let i = 0; i < N*N; i++) if (s.grid[i] === TC.G && pl.ids[i] !== MODEL_FLOWER) gCount.set(pl.ids[i], (gCount.get(pl.ids[i]) || 0) + 1);
    let baseG = MODEL_GRASS, bgN = 0; for (const [m, n] of gCount) if (n > bgN && (m < 512 || true)){ bgN = n; baseG = m; }
    for (let i = 0; i < N*N; i++){ if (s.grid[i] !== TC.G) continue; const x = i % N, y = (i/N) | 0;
      if (pl.ids[i] === MODEL_FLOWER){ pl.ids[i] = allow(i, baseG) ? baseG : MODEL_GRASS; continue; }
      if (pl.ids[i] === baseG || pl.ids[i] === MODEL_GRASS || pl.ids[i] === 2) continue;
      let inner = true; for (let dy = -1; dy <= 1 && inner; dy++) for (let dx = -1; dx <= 1; dx++){ const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < N && ny < N && s.grid[ny*N + nx] !== TC.G){ inner = false; break; } }
      if (inner) pl.ids[i] = allow(i, baseG) ? baseG : MODEL_GRASS; }
    for (const d of s.details || []){ const t = DETAIL_TILES[d.kind]; if (t === undefined) continue;
      pl.ids[d.i] = Array.isArray(t) ? t[((d.i/N) & 1)*2 + (d.i % N & 1)] : t; pl.level[d.i] = 0; }
    if (model.adjGeneral){ const R = adjRules(model, set); let bad = 0, pairs = 0;          // illegal neighbour pairs in this square
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++){ const a = pl.ids[y*N + x];
        if (x < N - 1){ pairs++; if (!R.legalE(a, pl.ids[y*N + x + 1])){ bad++; if (opts.pairLog){ const k = cl[y*N + x] + '>' + cl[y*N + x + 1]; opts.pairLog[k] = (opts.pairLog[k] || 0) + 1; } } }
        if (y < N - 1){ pairs++; if (!R.legalS(a, pl.ids[(y + 1)*N + x])){ bad++; if (opts.pairLog){ const k = cl[y*N + x] + 'v' + cl[(y + 1)*N + x]; opts.pairLog[k] = (opts.pairLog[k] || 0) + 1; } } } }
      illegalPairs += bad; allPairs += pairs; stuck += pl.illegal || 0; backtracked += pl.backtracks || 0; }
    placedMaps.push({ x:s.x, y:s.y, N, ids:pl.ids, tileset:tsName, grid:s.grid, waterK:s.waterK, role:s.role, town:s.town });   // for the read-only audits (validate.js)
    const ox = (s.x - win.x0)*N*TS, oy = (s.y - win.y0)*N*TS; let sqGuess = 0;
    for (let ly = 0; ly < N; ly++) for (let lx = 0; lx < N; lx++){
      const i = ly*N + lx, m = pl.ids[i], guess = pl.level[i] >= 3; total++; if (guess){ approx++; sqGuess++; }
      if (m >= 512 && inBand(i)) bandSecondary++;
      let A = atlas, slot = m, cols = model.cols;
      if (m >= 512 && set){ A = satlas; slot = set.slots[m]; }
      if (!A || slot === undefined){ A = atlas; slot = MODEL_GRASS; }
      const tint = opts.showApprox && guess ? [255, 0, 0] : null, ax = (slot % cols)*TS, ay = Math.floor(slot/cols)*TS;
      for (let py = 0; py < TS; py++) for (let px = 0; px < TS; px++){
        const so = ((ay + py)*A.width + ax + px)*4, d = ((oy + ly*TS + py)*W + ox + lx*TS + px)*4;
        let r = A.data[so], g = A.data[so + 1], b = A.data[so + 2];
        if (tint){ r = r*0.6 + tint[0]*0.4; g = g*0.6 + tint[1]*0.4; b = b*0.6 + tint[2]*0.4; }
        img[d] = r; img[d + 1] = g; img[d + 2] = b; } }
    (byTs[tsName] || (byTs[tsName] = [])).push(sqGuess/(N*N)); (secByTs[tsName] = secByTs[tsName] || []).push(secN/(N*N)); tplShare.push(fixedUsed/(N*N));
    for (const e of s.cells){ const cx = e.c % fit.per, cy = (e.c/fit.per) | 0; labels.push({ x:ox + cx*4*TS + 10, y:oy + cy*4*TS + 10, text:BEAT_GLYPH[e.beat] || '?', hidden:!!e.hidden }); }   // in the cell's corner, so what's drawn there stays visible
    labels.push({ x:ox + 6, y:oy + 14, text:(s.town ? `town · ${s.town}` : s.role) + ` · ${tsName} tiles`, role:true });
  }
  if (opts.showSeams !== false) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){ if (x % (N*TS) && y % (N*TS)) continue; const o = (y*W + x)*4; img[o] = img[o]*0.6 + 102; img[o + 1] = img[o + 1]*0.6; img[o + 2] = img[o + 2]*0.6; }
  const guess = Object.entries(byTs).map(([k, v]) => { v.sort((a, b) => a - b); const vm = (k === 'petalburg' ? model.guess : model.sets && model.sets[k] && model.sets[k].guess) || {};
    const sv = (secByTs[k] || []).sort((a, b) => a - b);
    return { tileset:k, squares:v.length, median:v[v.length >> 1], vanillaMedian:vm.median, vanillaMax:vm.max, ownTiles:sv[sv.length >> 1] || 0 }; });
  tplShare.sort((a, b) => a - b);
  return { width:W, height:H, data:img, labels, approxShare:total ? approx/total : 0, guess, bandSecondary, fromTemplates:tplShare[tplShare.length >> 1] || 0, illegalPairs, allPairs, stuck, backtracked, solved, unsolved, borrowed:borrowedT, maps:placedMaps };
}

const __setRelief = o => Object.assign(RELIEF6, o);   // test hook: try relief settings
const api = { __setRelief, squareTileset, TOWN_CORE, RELIEF6, VERSION, BAND, TILE, TILE_NAMES, CLS, PROFILE, LIMITS, COST, RELIEF, WAYPOINTS, WILD, CONTENT, generate, toRGBA, toRealRGBA, placeRealTiles, describeAt, planMasses, massPlanRGBA, planRoutes, routePlanRGBA, fitTemplates, tileLevels, templateRGBA, templateRealRGBA, adjRules, FIT, FIELDS, DETAILS, DETAIL_GLYPH, TCLS, TCLS_COLORS, BEAT, BEAT_GLYPH, MASS, MASS_NAMES, MASS_COLORS, PLAN, makeSeeds, hash32, mulberry32 };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldGen = api;
})(typeof self !== 'undefined' ? self : this);
