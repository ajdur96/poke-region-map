/*
 * Encounter zone profiles (wild encounters, build step 3).
 *
 * One encounter zone per region-map square that a route or town covers — the same squares the overworld
 * generator turns into maps. Squares on one route share its name with a number ("Route 3 – 2").
 *
 * Each zone gets an environmental profile from data the Forge already has:
 *   land cover   ESA WorldCover 11-class shares, counted at forge time (state.zoneLc; see ZLC_FIELDS)
 *   water        sea / lake / other fresh water shares; land near fresh water (riverside, water's edge) and near sea (beach)
 *   relief       terrain class shares (land, hill, mountain, peak, sea) and elevation (m) from the sub-cells
 *   climate      Köppen-Geiger class (majority of land sub-cells, plus the mix)
 *   greenness    NDVI (MODIS, mid-summer) mean
 * and a match score (0–1) for every habitat label in the crosswalk (claude/habitat-landcover-crosswalk.md):
 *   cover labels (Forest, Prairie, Desert, …), water labels (Lake, Ocean), qualifier labels (Mountain, Town,
 *   Riverside, Beach) — kept separate because species use qualifiers by soft multiply (decided 2026-11-24),
 *   and the FRLG habitats.
 * Weights inside the matches are the crosswalk's placeholders (Claude's judgment, to calibrate in testing).
 *
 * Not available yet (score 0 and listed in notes): Cave / Cave Water (cave profiles come with dungeons),
 * Mine and Ruins (OSM point features), real river lines thinner than the land cover pixels.
 *
 * Pure functions, no DOM: runs in the browser (window.ZoneProfiles) and in Node (module.exports) for tests.
 */
(function (root) {
'use strict';

const VERSION = 'zones-v0';

// Per-square land cover record saved by the Forge (state.zoneLc.data, 0–255 = share × 255 of the square's samples)
const WC_CODES = [10, 20, 30, 40, 50, 60, 70, 80, 90, 95, 100];
const WC_NAMES = { 10:'tree', 20:'shrub', 30:'grass', 40:'crop', 50:'builtUp', 60:'bare', 70:'snowIce', 80:'water',
                   90:'wetland', 95:'mangrove', 100:'mossLichen' };
const ZLC_FIELDS = [...WC_CODES.map(c => WC_NAMES[c]),
  'seaWater',      // water samples in sea sub-cells (or WorldCover water touching the sea)
  'lakeWater',     // WorldCover water in lake sub-cells
  'freshWater',    // other WorldCover water (rivers, ponds, reservoirs too small to be lakes)
  'riverside',     // land within RIVERSIDE_M of fresh water that is not a lake
  'beach',         // land within BEACH_M of the sea
  'waterEdge'];    // land within RIVERSIDE_M of any fresh water (lakes included)
const NZ = ZLC_FIELDS.length;
// Buffer distances (decided 2026-11-24: fine-resolution share inside each square; starting values, to calibrate)
const RIVERSIDE_M = 100, BEACH_M = 50;

const T = { SEA:0, LAND:1, HILL:2, MTN:3, PEAK:4 };

// Köppen helpers (codes as strings)
const kgArid = k => /^B/.test(k), kgDesert = k => /^BW/.test(k), kgPolar = k => /^E/.test(k);
const kgHumidWarm = k => ['Af', 'Am', 'Cfa', 'Cwa'].includes(k);
const kgMediterranean = k => ['Csa', 'Csb'].includes(k);
const kgCold = k => kgPolar(k) || ['Dfc', 'Dfd', 'Dwc', 'Dwd', 'Dsc', 'Dsd'].includes(k);

const clamp01 = v => Math.max(0, Math.min(1, v));
const r3 = v => Math.round(v*1000)/1000;

/* Crosswalk matches for one zone. s = shares (0–1) by ZLC field; t = terrain shares; kg = majority Köppen code.
   Returns { cover, water, qualifier, frlg }, each label → 0–1. */
function habitatMatch(s, t, kg){
  const relief = clamp01(0.5*t.hill + t.mountain + t.peak);    // share of the square's land that is hilly or higher
  const arid = kgArid(kg), polar = kgPolar(kg), cold = kgCold(kg);
  const cover = {
    Forest: s.tree + 0.5*s.mangrove,
    Bamboo: s.tree*(kgHumidWarm(kg) ? 1 : 0.4),                       // generalized to dense humid forest (decided)
    Prairie: s.grass + 0.6*s.crop + 0.3*s.shrub,                       // cropland counts at 0.6 (decided)
    Flower: 0.8*s.grass + 0.4*s.crop,                                  // no flower layer; OSM meadows/gardens later
    Olive: (0.6*s.crop + 0.5*s.shrub)*(kgMediterranean(kg) ? 1 : 0.5), // generalized to orchards (decided)
    Desert: (s.bare + 0.5*s.shrub)*(arid ? 1 : 0.3),                   // arid Köppen needed for full score
    Wasteland: s.bare*(arid ? 0.3 : 1),                                // non-arid bare ground
    Rocky: (s.bare + 0.4*s.shrub)*(0.6 + 0.4*relief),
    Snowfield: (s.snowIce + 0.6*s.mossLichen)*(polar || cold ? 1 : 0.6),
    Swamp: s.wetland + s.mangrove,
  };
  const water = {
    Lake: s.lakeWater + 0.5*s.freshWater,      // small water bodies count half toward Lake (they also feed Riverside)
    Ocean: s.seaWater,
    'Cave Water': 0,
  };
  const qualifier = {
    Mountain: relief,
    Town: s.builtUp,
    Riverside: s.riverside + s.freshWater,
    Beach: s.beach,
    Cave: 0, Mine: 0, Ruins: 0,
  };
  const frlg = {
    Grassland: s.grass + 0.6*s.crop + 0.4*s.shrub,
    Forest: s.tree + 0.5*s.mangrove,
    "Water's-edge": s.wetland + s.waterEdge,
    Sea: s.seaWater,
    Cave: 0,
    Mountain: relief,
    'Rough-terrain': (s.bare + 0.6*s.shrub)*(arid ? 1 : 0.7 + 0.3*relief),
    Urban: s.builtUp,
  };
  const fix = o => { for (const k in o) o[k] = r3(clamp01(o[k])); return o; };
  return { cover:fix(cover), water:fix(water), qualifier:fix(qualifier), frlg:fix(frlg) };
}

/* Zones: which squares, in what order, with what names.
   inp.routes: [{ id, name, squares:[{x,y}] }] in route order; inp.towns: [{ id, name, squares }].
   Town squares belong to the town; a square on several routes goes to the first route that reaches it. */
function listZones(inp){
  const taken = new Map(), zones = [];
  const key = q => q.y*inp.gridW + q.x;
  for (const t of inp.towns || []){
    const sq = (t.squares || []).filter(q => !taken.has(key(q)));
    sq.forEach((q, i) => { taken.set(key(q), true);
      zones.push({ kind:'town', ownerId:t.id, owner:t.name, square:{ x:q.x, y:q.y },
                   name:sq.length > 1 ? `${t.name} – ${i + 1}` : t.name }); });
  }
  for (const r of inp.routes || []){
    const sq = (r.squares || []).filter(q => !taken.has(key(q)));
    sq.forEach((q, i) => { taken.set(key(q), true);
      zones.push({ kind:'route', ownerId:r.id, owner:r.name, square:{ x:q.x, y:q.y },
                   name:sq.length > 1 ? `${r.name} – ${i + 1}` : r.name }); });
  }
  zones.forEach((z, i) => { z.id = `${z.kind}-${z.ownerId}-${z.square.x}-${z.square.y}`; z.index = i; });
  return zones;
}

/* Build every zone's profile.
   inp: { gridW, gridH, sub, kmPerSquare, terrain, elev, climate, kgCodes, ndvi, zoneLc:{ S, spacingM, coarse, data }, routes, towns } */
function buildZoneProfiles(inp){
  const { gridW, sub } = inp, SW = gridW*sub;
  const zones = listZones(inp), notes = [];
  if (!inp.zoneLc) notes.push('No per-square land cover shares saved (region forged before step 3, or land cover unavailable): forge again.');
  else if (inp.zoneLc.source === 'cover') notes.push('Land cover estimated from the Forge\'s merged cover classes (region forged before step 3, or the demo): no cropland/built-up/shrub detail, coarse shores. Forge again for WorldCover shares.');
  else if (inp.zoneLc.coarse) notes.push('Land cover from the offline bundle: shares come from sub-cells and the water buffers are approximate.');
  else if (inp.zoneLc.spacingM > RIVERSIDE_M) notes.push(`Land cover sampled every ${Math.round(inp.zoneLc.spacingM)} m, wider than the ${RIVERSIDE_M} m riverside buffer: riverside/beach shares count only land next to water and run high.`);
  notes.push('Not available yet (match 0): Cave, Cave Water, Mine, Ruins; rivers thinner than the land cover pixels.');
  for (const z of zones){
    const { x, y } = z.square;
    // land cover and water
    const s = {};
    if (inp.zoneLc){ const base = (y*gridW + x)*NZ; ZLC_FIELDS.forEach((f, k) => { s[f] = inp.zoneLc.data[base + k]/255; }); }
    else ZLC_FIELDS.forEach(f => { s[f] = 0; });
    // relief, elevation, climate, NDVI from the sub-cells
    const tc = [0, 0, 0, 0, 0], kgc = new Map(); let dSum = 0, eSum = 0, eN = 0, eMin = Infinity, eMax = -Infinity, nSum = 0, nN = 0;
    for (let sy = 0; sy < sub; sy++) for (let sx = 0; sx < sub; sx++){
      const i = (y*sub + sy)*SW + x*sub + sx, tt = inp.terrain[i];
      tc[tt]++;
      if (tt !== T.SEA){
        if (inp.elev){ const e = inp.elev[i]; eSum += e; eN++; if (e < eMin) eMin = e; if (e > eMax) eMax = e; }
        if (inp.climate && inp.climate[i]){ const k = inp.kgCodes[inp.climate[i]]; kgc.set(k, (kgc.get(k) || 0) + 1); }
      }
      else if (inp.elev) dSum -= inp.elev[i];          // the elevation tiles hold the sea floor too
      if (inp.ndvi && inp.ndvi[i]){ nSum += (inp.ndvi[i] - 1)/254; nN++; }
    }
    const land = sub*sub - tc[T.SEA];
    // sea share of the 3×3 squares around this one (isolation stand-in for the richness pressures)
    let seaN = 0, allN = 0;
    for (let yy = Math.max(0, y - 1); yy <= Math.min(inp.gridH - 1, y + 1); yy++)
      for (let xx = Math.max(0, x - 1); xx <= Math.min(gridW - 1, x + 1); xx++)
        for (let sy = 0; sy < sub; sy++) for (let sx = 0; sx < sub; sx++){ allN++; if (inp.terrain[(yy*sub + sy)*SW + xx*sub + sx] === T.SEA) seaN++; }
    const t = { sea:tc[T.SEA]/(sub*sub), land:land ? tc[T.LAND]/land : 0, hill:land ? tc[T.HILL]/land : 0,
                mountain:land ? tc[T.MTN]/land : 0, peak:land ? tc[T.PEAK]/land : 0 };
    const kgMix = [...kgc.entries()].sort((a, b) => b[1] - a[1]);
    const kg = kgMix.length ? kgMix[0][0] : '';
    const match = habitatMatch(s, t, kg);
    const waterShare = s.seaWater + s.lakeWater + s.freshWater;
    const landShare = 1 - waterShare;
    // encounter methods this zone could hold (the generator still needs eligible species)
    const green = s.tree + s.shrub + s.grass + s.wetland + s.mangrove + s.mossLichen;
    const methods = {
      grass: z.kind === 'town' ? green > 0.05 : landShare > 0.05,   // town grass only in green space (decided)
      surf: waterShare > 0.02, fish: waterShare > 0.02,
      rockSmash: match.cover.Rocky > 0.15 || match.qualifier.Mountain > 0.3,
    };
    Object.assign(z, {
      landcover:Object.fromEntries(WC_CODES.map(c => [WC_NAMES[c], r3(s[WC_NAMES[c]])])),
      water:{ sea:r3(s.seaWater), lake:r3(s.lakeWater), fresh:r3(s.freshWater), total:r3(waterShare),
              depthM:inp.elev && tc[T.SEA] && s.seaWater > 0 ? Math.max(0, Math.round(dSum/tc[T.SEA])) : null },     // mean depth of the sea part
      shores:{ riverside:r3(s.riverside), beach:r3(s.beach), waterEdge:r3(s.waterEdge) },
      terrain:Object.fromEntries(Object.entries(t).map(([k, v]) => [k, r3(v)])), seaAround:r3(seaN/allN),
      elevationM:eN ? { mean:Math.round(eSum/eN), min:Math.round(eMin), max:Math.round(eMax) } : null,
      climate:{ koppen:kg, mix:kgMix.map(([k, n]) => [k, r3(n/Math.max(1, land))]) },
      ndvi:nN ? r3(nSum/nN) : null,
      methods, habitatMatch:match,
    });
  }
  return { version:VERSION, kmPerSquare:inp.kmPerSquare, sampleSpacingM:inp.zoneLc ? inp.zoneLc.spacingM : null,
           buffersM:{ riverside:RIVERSIDE_M, beach:BEACH_M }, notes, zones };
}

/* Top habitat labels of a zone, for previews: [[label, score], …] over cover + water + qualifier labels. */
function topHabitats(z, n = 4){
  const all = { ...z.habitatMatch.cover, ...z.habitatMatch.water, ...z.habitatMatch.qualifier };
  return Object.entries(all).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, n);
}

/* Land cover record for the Forge, from a fine sample grid.
   g: { W, H, S, spacingM, code:Uint8Array(W*S*H*S) WorldCover code per sample (0 = none),
        sea:Uint8Array same size (1 = sample lies in a sea sub-cell), lake:Uint8Array (1 = lake sub-cell) }
   Returns Uint8Array(W*H*NZ). */
function zoneLcFromSamples(g){
  const { W, H, S } = g, GW = W*S, GH = H*S, n = GW*GH;
  const kind = new Uint8Array(n);       // 0 land, 1 sea water, 2 lake water, 3 other fresh water
  for (let i = 0; i < n; i++){
    if (g.sea[i]) kind[i] = 1;
    else if (g.code[i] === 80) kind[i] = g.lake[i] ? 2 : 3;
  }
  // WorldCover water touching the sea counts as sea (estuaries, harbours): one flood pass
  const q = [];
  for (let i = 0; i < n; i++) if (kind[i] === 1) q.push(i);
  while (q.length){ const i = q.pop(), x = i % GW, y = (i/GW) | 0;
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]){ const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue; const j = ny*GW + nx;
      if (kind[j] === 3){ kind[j] = 1; q.push(j); } } }
  // distances (in samples, 8-neighbour chamfer) to sea, to non-lake fresh water, to any fresh water
  const dist = src => { const d = new Float32Array(n).fill(1e9), qq = [];
    for (let i = 0; i < n; i++) if (src(kind[i])){ d[i] = 0; qq.push(i); }
    for (let h = 0; h < qq.length; h++){ const i = qq[h], x = i % GW, y = (i/GW) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++){ if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
        const j = ny*GW + nx, nd = d[i] + (dx && dy ? 1.414 : 1);
        if (nd < d[j] - 1e-6){ d[j] = nd; qq.push(j); } } }
    return d; };
  const dSea = dist(k => k === 1), dRiver = dist(k => k === 3), dFresh = dist(k => k === 2 || k === 3);
  const lim = m => Math.max(1, m/g.spacingM);          // at least the neighbouring sample
  const rLim = lim(RIVERSIDE_M), bLim = lim(BEACH_M);
  const out = new Uint8Array(W*H*NZ), cnt = new Float64Array(NZ);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){
    cnt.fill(0);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++){
      const p = (y*S + j)*GW + x*S + i, k = kind[p], c = g.code[p];
      if (k === 1) cnt[11]++; else if (k === 2) cnt[12]++; else if (k === 3) cnt[13]++;
      else {
        const ci = WC_CODES.indexOf(c); if (ci >= 0 && c !== 80) cnt[ci]++;
        if (dRiver[p] <= rLim) cnt[14]++;
        if (dSea[p] <= bLim) cnt[15]++;
        if (dFresh[p] <= rLim) cnt[16]++;
      }
      if (k !== 0) cnt[7]++;                            // WorldCover "water" class share = all water
    }
    const base = (y*W + x)*NZ;
    for (let k = 0; k < NZ; k++) out[base + k] = Math.round(Math.min(1, cnt[k]/(S*S))*255);
  }
  return out;
}

const api = { VERSION, WC_CODES, WC_NAMES, ZLC_FIELDS, NZ, RIVERSIDE_M, BEACH_M, habitatMatch, listZones, buildZoneProfiles,
              topHabitats, zoneLcFromSamples };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.ZoneProfiles = api;
})(typeof self !== 'undefined' ? self : this);
