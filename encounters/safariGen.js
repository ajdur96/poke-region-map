/*
 * Safari Zone generator (story decision, 2026-12-09).
 *
 * The Safari Zone sits in the start town and is being restored by the player. Its areas are biomes that are rare or
 * absent in the region. At first (stage 0, degraded) each area holds only common regional Pokémon; as the player
 * manages it well (missions and good decisions), stage by stage, Safari-only families return and the regional
 * generalists fade out. Owner's rules:
 *   - Safari families are found nowhere else in the region's wild tables, and are never the starters' families
 *     (starters are picked first; the Safari does not count toward the starters' type rarity).
 *   - "Uncommon" looks at five things: SV biome labels, FRLG habitat labels, types, heat and moisture.
 *   - ~35 families is an estimate, not a fixed number.
 *   - Return order: pioneer → mature (the profiles' pioneer–mature score); prey before their predators.
 *
 * Measured vs placeholder: region label shares (zone profiles), type representation (the region's tables) and
 * climate (each family's CHELSA heat and moisture ranges vs the region's squares; Köppen bands only when the zones
 * have no CHELSA values) are measured. The weights, caps, umbrella weight and stage count are Claude's starting values.
 *
 * Pure functions, no DOM: window.SafariGen in the browser, module.exports in Node.
 */
(function (root) {
'use strict';

const VERSION = 'safari-v0';
const SET = {
  target:35,            // owner: an estimate, not fixed
  zones:6,              // placeholder: Emerald's Safari Zone has 6 areas
  stages:5,             // placeholder: restoration stages after the degraded start (stage 0)
  commons:5,            // placeholder: regional Pokémon per area at stage 0
  umbrellaWeight:0.5,   // placeholder: a family's FRLG habitat counts half when it is only the area biome's umbrella
  sameUmbrella:0.5,     // placeholder: an area's score × this for each chosen area under the same FRLG umbrella
  minFit:0.05, minScore:0.03,
  redundancyRho:0.5, redundancyTheta:0.7,       // same niche-redundancy penalty as the wild tables
  axes:{ sv:1, frlg:1, type:1, heat:1, moist:1 },   // placeholders: equal weights of the five rarity axes
  capLand:12, capWater:10,   // grass slots; surf 5 + Super Rod 5
};
// SV biomes the Safari can build, with their FRLG umbrella (the gym table in the story log). Location labels
// (Mountain, Town, Riverside, Beach) and unmeasured ones (Cave, Cave Water, Mine, Ruins) are not areas.
const BIOMES = { Forest:'Forest', Bamboo:'Forest', Olive:'Forest', Prairie:'Grassland', Flower:'Grassland',
  Desert:'Rough-terrain', Wasteland:'Rough-terrain', Rocky:'Rough-terrain', Snowfield:'Mountain',
  Swamp:"Water's-edge", Lake:"Water's-edge", Ocean:'Sea' };
const WATER_BIOMES = new Set(['Lake', 'Ocean']);
const SV_LABELS = ['Forest', 'Bamboo', 'Olive', 'Prairie', 'Flower', 'Desert', 'Wasteland', 'Rocky', 'Snowfield', 'Swamp',
                   'Lake', 'Ocean', 'Mountain', 'Town', 'Riverside', 'Beach'];
const FRLG_LABELS = ['Grassland', 'Forest', "Water's-edge", 'Sea', 'Mountain', 'Rough-terrain', 'Urban'];
const UNMEASURED = new Set(['Cave', 'Cave Water', 'Mine', 'Ruins', 'Rare']);
const WATER_LABELS = new Set(['Lake', 'Ocean', 'Sea', "Water's-edge", 'Swamp', 'Riverside', 'Beach']);
const OPEN_WATER = new Set(['Lake', 'Ocean', 'Sea', 'Cave Water']);
const QUALIFIERS = new Set(['Mountain', 'Town', 'Riverside', 'Beach']);

/* Köppen → heat and moisture bands (placeholder bucketing; heat follows the first letter, B by its h/k letter). */
function heatBand(k){
  if (/^A/.test(k)) return 'hot'; if (/^B..?h/.test(k)) return 'hot'; if (/^B/.test(k)) return 'mild';
  if (/^C/.test(k)) return 'mild'; if (/^D/.test(k)) return 'cold'; if (/^E/.test(k)) return 'polar'; return null;
}
function moistBand(k){
  if (/^BW/.test(k)) return 'arid'; if (/^BS/.test(k)) return 'semi-arid'; if (/^E/.test(k)) return 'frozen';
  if (/^(Af|Cf|Df)/.test(k)) return 'humid'; if (/^[ACD]/.test(k)) return 'seasonal'; return null;
}
function bands(kmix, fn){                       // { class: share } → { band: share }, normalized
  const out = {}; let t = 0;
  for (const [k, v] of Object.entries(kmix || {})){ const b = fn(k); if (!b) continue; out[b] = (out[b] || 0) + v; t += v; }
  if (t > 0) for (const b in out) out[b] /= t;
  return out;
}
const overlap = (p, q) => Object.keys(p).reduce((a, k) => a + Math.sqrt(p[k]*(q[k] || 0)), 0);   // Bhattacharyya
const r3 = v => Math.round(v*1000)/1000;
const cosine = (a, b) => { let d = 0, na = 0, nb = 0; for (const k in a){ na += a[k]*a[k]; if (k in b) d += a[k]*b[k]; } for (const k in b) nb += b[k]*b[k]; return na && nb ? d/Math.sqrt(na*nb) : 0; };

/* What the region has: label shares, type representation, climate bands, and which families live there. */
function regionSummary(EG, profiles, zoneRes, genRes, fams){
  const zs = zoneRes.zones || [], n = Math.max(1, zs.length);
  const sv = {}, frlg = {};
  for (const l of SV_LABELS) sv[l] = 0; for (const l of FRLG_LABELS) frlg[l] = 0;
  const kmix = {};
  for (const z of zs){
    const m = z.habitatMatch || { cover:{}, water:{}, qualifier:{}, frlg:{} };
    for (const l of SV_LABELS) sv[l] += (m.cover[l] ?? m.water[l] ?? m.qualifier[l] ?? 0)/n;
    for (const l of FRLG_LABELS) frlg[l] += (m.frlg[l] || 0)/n;
    for (const [k, w] of (z.climate && z.climate.mix) || []) kmix[k] = (kmix[k] || 0) + w/n;
  }
  const rarity = sh => { const mx = Math.max(1e-9, ...Object.values(sh)); return Object.fromEntries(Object.entries(sh).map(([k, v]) => [k, 1 - v/mx])); };
  // families in the region's wild tables
  const byName = new Map(); for (const f of fams) for (const d of f.members) byName.set(d, f);
  const famByRep = new Map(fams.map(f => [f.rep.name, f])), present = new Set();
  for (const z of genRes.zones || []) for (const byT of Object.values(z.tables || {})) for (const l of Object.values(byT || {}))
    for (const nm of l || []){ const f = famByRep.get(nm); if (f) present.add(f.id); }
  // type representation: region families with the type ÷ eligible families with the type (as the starter rule)
  const all = {}, inR = {};
  for (const f of fams) for (const t of f.rep.types || []){ all[t] = (all[t] || 0) + 1; if (present.has(f.id)) inR[t] = (inR[t] || 0) + 1; }
  const typeRep = Object.fromEntries(Object.keys(all).map(t => [t, (inR[t] || 0)/all[t]]));
  // appearances per family (zones it appears in), for the stage-0 regional commons
  const appear = new Map();
  for (const z of genRes.zones || []){ const seen = new Set();
    for (const byT of Object.values(z.tables || {})) for (const l of Object.values(byT || {})) for (const nm of l || []){ const f = famByRep.get(nm); if (f) seen.add(f.id); }
    seen.forEach(id => appear.set(id, (appear.get(id) || 0) + 1)); }
  return { sv, frlg, svRarity:rarity(sv), frlgRarity:rarity(frlg), typeRep, typeRarity:rarity(typeRep),
           climZones:zs.map(z => z.climateWC).filter(c => c && c.annualMeanTempC != null && c.annualPrecipMm != null),
           koppen:kmix, heat:bands(kmix, heatBand), moist:bands(kmix, moistBand), present, appear, zones:zs.length };
}

/* A family's Köppen mix: its basic stage's, else the average of its members' (evolutions widen the range). */
function familyKoppen(f, byDex){
  if (f.rep.koppen) return f.rep.koppen;
  const ks = f.members.map(d => byDex.get(d)).filter(p => p && p.koppen).map(p => p.koppen);
  if (!ks.length) return null;
  const out = {}; for (const k of ks) for (const [c, v] of Object.entries(k)) out[c] = (out[c] || 0) + v/ks.length;
  return out;
}

/* One climate axis of the family fit (encounterGen's familyClimateFit, axis by axis; clash flags soften as there). */
function familyAxisFit(EG, f, zc, axis){
  const G = EG.SET, x = axis === 'heat' ? zc.annualMeanTempC : zc.annualPrecipMm;
  const fit = cl => { const a = EG.axisFit(x, cl[axis], axis === 'moist', axis === 'heat' ? G.heatWidth : G.rainWidth);
    return cl.clash && cl.clash.includes(axis) ? 1 - G.clashStrength*(1 - a) : a; };
  const S = f.repClimate ? Math.min(1, f.repClimate.ev || 0) : Math.max(...f.climates.map(c => Math.min(1, c.ev || 0)));
  let support = 0;
  for (const cl of f.climates) support = Math.max(support, Math.min(S, Math.min(1, cl.ev || 0))*fit(cl));
  return 1 - S + support;
}

/* Rarity of one family in this region, per axis (0 = as common as it gets here, 1 = absent here). Axes without
   data (no organism → no climate) are left out of the mean. */
function familyNovelty(f, R, byDex, EG){
  const ax = {}, hab = f.rep.habitat || {};
  const labelMean = (labels, rar) => { let w = 0, s = 0;
    for (const [l, v] of Object.entries(hab)) if (labels.includes(l) && !UNMEASURED.has(l)){ w += v; s += v*rar[l]; }
    return w > 0 ? s/w : null; };
  ax.sv = labelMean(SV_LABELS, R.svRarity); ax.frlg = labelMean(FRLG_LABELS, R.frlgRarity);
  const ts = (f.rep.types || []).map(t => R.typeRarity[t]).filter(v => v != null);
  ax.type = ts.length ? ts.reduce((a, b) => a + b, 0)/ts.length : null;
  const cz = R.climZones, k = familyKoppen(f, byDex);
  ax.heat = ax.moist = null;
  if (cz.length){
    // CHELSA ranges (owner, 2026-12-10): 1 − the family's mean heat (moisture) fit over the region's squares, with
    // the wild tables' own curves and family rule. Families without an organism have no climate axis.
    if (f.climates && f.climates.length){
      ax.heat = 1 - cz.reduce((a, zc) => a + familyAxisFit(EG, f, zc, 'heat'), 0)/cz.length;
      ax.moist = 1 - cz.reduce((a, zc) => a + familyAxisFit(EG, f, zc, 'moist'), 0)/cz.length;
    }
  } else if (k && Object.keys(R.koppen).length){   // zones without CHELSA values: Köppen bands (earlier rule)
    ax.heat = 1 - overlap(bands(k, heatBand), R.heat); ax.moist = 1 - overlap(bands(k, moistBand), R.moist);
  }
  let w = 0, s = 0; for (const [a, v] of Object.entries(ax)) if (v != null){ w += SET.axes[a]; s += SET.axes[a]*v; }
  return { axes:Object.fromEntries(Object.entries(ax).map(([a, v]) => [a, v == null ? null : r3(v)])), N:w > 0 ? s/w : 0 };
}

/* How well a family fits a Safari area of biome B: its habitat weights on B (full) and on B's FRLG umbrella
   (umbrellaWeight), over its measured non-location labels. Land areas ignore open water; water areas use water labels. */
function areaFit(p, B){
  const water = WATER_BIOMES.has(B), U = BIOMES[B]; let wb = 0, cb = 0;
  for (const [l, w] of Object.entries(p.habitat || {})){
    if (UNMEASURED.has(l) || QUALIFIERS.has(l)) continue;
    if (water ? !WATER_LABELS.has(l) : OPEN_WATER.has(l)) continue;
    wb += w; cb += w*(l === B ? 1 : l === U ? SET.umbrellaWeight : 0);
  }
  return wb > 0 ? cb/wb : 0;
}
const methodOK = (f, B) => { const m = f.rep.methods || {}; return WATER_BIOMES.has(B) ? !!(m.surf || m.oldRod || m.goodRod || m.superRod) : !!m.grass; };
const needsPrey = p => (p.prey || []).length > 0;
const preyOK = (p, chosen, famKey) => { const any = p.prey.includes('any');   // never its own family (owner, 2026-12-11)
  return chosen.some(c => (famKey == null || c.fam.id !== famKey) && (any ? c.fam.rep.preyClass && c.fam.rep.preyClass !== 'none' : p.prey.includes(c.fam.rep.preyClass))); };

/* ---------- main ----------
   opt: { excludeFamilies:[family ids] (generation toggle), starterDex:[national dex numbers of the starters' families],
          target, zones, stages, commons } */
function plan(EG, profiles, zoneRes, genRes, opt = {}){
  const S = { ...SET, ...Object.fromEntries(Object.entries(opt).filter(([k, v]) => k in SET && v != null)) };
  const excl = new Set(opt.excludeFamilies || []), starterDex = new Set(opt.starterDex || []);
  const byDex = new Map(profiles.species.map(p => [p.dex, p]));
  const fams = EG.buildFamilies(profiles).filter(f => !f.excluded && !excl.has(f.id) && f.rep.constant);
  const R = regionSummary(EG, profiles, zoneRes, genRes, fams);
  const starterFams = new Set(fams.filter(f => f.members.some(d => starterDex.has(d))).map(f => f.id));
  const pool = fams.filter(f => !R.present.has(f.id) && !starterFams.has(f.id));
  const nov = new Map(pool.map(f => [f.id, familyNovelty(f, R, byDex, EG)]));
  // 1. areas: rare biomes that have Safari candidates; spread over the FRLG umbrellas
  const biomeInfo = Object.keys(BIOMES).map(B => {
    const cands = pool.filter(f => methodOK(f, B) && areaFit(f.rep, B) >= S.minFit);
    return { biome:B, umbrella:BIOMES[B], water:WATER_BIOMES.has(B), regionShare:r3(R.sv[B]), rarity:r3(R.svRarity[B]), candidates:cands.length };
  }).filter(b => b.candidates > 0);
  const areas = [], left = biomeInfo.slice();
  while (areas.length < S.zones && left.length){
    let bi = 0, bv = -Infinity;
    left.forEach((b, i) => { const same = areas.filter(a => a.umbrella === b.umbrella).length;
      const v = b.rarity*Math.min(1, b.candidates/4)*Math.pow(S.sameUmbrella, same); if (v > bv){ bv = v; bi = i; } });
    areas.push(left.splice(bi, 1)[0]);
  }
  // 2. Safari families: each family goes to its best area; areas take turns picking (best score first, niche-
  //    redundancy penalty, predators only once prey of theirs is in the same area, at most one apex per area)
  const cand = [];
  for (const f of pool) for (const a of areas){
    if (!methodOK(f, a.biome)) continue;
    const fit = areaFit(f.rep, a.biome), N = nov.get(f.id).N, s = fit*N;
    if (fit >= S.minFit && s >= S.minScore) cand.push({ fam:f, area:a.biome, fit, N, s });
  }
  const chosen = new Map(areas.map(a => [a.biome, []])), taken = new Set();
  const cap = a => a.water ? S.capWater : S.capLand;
  for (let guard = 0; guard < 1000; guard++){
    let best = null, bestV = -Infinity;
    for (const c of cand){
      if (taken.has(c.fam.id)) continue;
      const a = areas.find(x => x.biome === c.area), here = chosen.get(c.area);
      if (here.length >= cap(a)) continue;
      if (here.some(x => x.fam.group === c.fam.group)) continue;   // a regional form and its normal family never share an area (2026-12-14)
      const p = c.fam.rep;
      if (needsPrey(p) && !preyOK(p, here, c.fam.id)) continue;
      if (p.role === 'apex' && here.some(x => x.fam.rep.role === 'apex')) continue;
      let adj = c.s;
      for (const o of here){ const sim = cosine(p.habitat, o.fam.rep.habitat)*(p.diel === o.fam.rep.diel ? 1 : .8);
        if (sim > S.redundancyTheta) adj *= 1 - S.redundancyRho*sim; }
      // fairness: areas with fewer picks go first (a light nudge, not a quota)
      adj /= 1 + 0.15*here.length;
      if (adj > bestV){ bestV = adj; best = c; }
    }
    const total = [...chosen.values()].reduce((n, l) => n + l.length, 0);
    if (!best || total >= S.target) break;
    chosen.get(best.area).push(best); taken.add(best.fam.id);
  }
  // 3. return order: pioneer → mature across the whole Safari, then stages; a predator never returns before its prey
  const all = [...chosen.values()].flat().sort((a, b) => a.fam.rep.pm - b.fam.rep.pm || a.fam.id - b.fam.id);
  all.forEach((c, i) => { c.stage = 1 + Math.floor(i*S.stages/Math.max(1, all.length)); });
  for (let pass = 0; pass < 3; pass++) for (const c of all){
    const p = c.fam.rep; if (!needsPrey(p)) continue;
    const any = p.prey.includes('any');
    const prey = chosen.get(c.area).filter(o => o !== c && o.fam.id !== c.fam.id && (any ? o.fam.rep.preyClass && o.fam.rep.preyClass !== 'none' : p.prey.includes(o.fam.rep.preyClass)));
    if (prey.length){ const first = Math.min(...prey.map(o => o.stage)); if (c.stage < first) c.stage = first; }
  }
  // 4. stage 0: common regional Pokémon in each area (widespread here, best fit first); they leave as the area recovers,
  //    the least fitting first, all gone by the last stage
  const regional = fams.filter(f => R.present.has(f.id));
  const out = areas.map(a => {
    const commons = regional.filter(f => methodOK(f, a.biome))
      .map(f => ({ f, v:(R.appear.get(f.id) || 0)/Math.max(1, R.zones)*(0.25 + areaFit(f.rep, a.biome)) }))
      .sort((x, y) => y.v - x.v || x.f.id - y.f.id).slice(0, S.commons);
    const ex = chosen.get(a.biome).slice().sort((x, y) => x.stage - y.stage || x.fam.rep.pm - y.fam.rep.pm);
    return { ...a,
      commons:commons.map(({ f }, i) => ({ name:f.rep.name, dex:f.rep.dex, members:f.members,
        leaveStage:Math.max(1, Math.ceil(S.stages*(commons.length - i)/Math.max(1, commons.length))) })),
      exotics:ex.map(c => ({ name:c.fam.rep.name, dex:c.fam.rep.dex, members:c.fam.members, stage:c.stage, types:c.fam.rep.types,
        role:c.fam.rep.role, pm:c.fam.rep.pm, fit:r3(c.fit), novelty:r3(c.N), axes:nov.get(c.fam.id).axes, score:r3(c.s) })) };
  });
  const exDex = [...new Set(out.flatMap(a => a.exotics.flatMap(e => e.members)))].sort((a, b) => a - b);
  const notes = [];
  if (all.length < S.target) notes.push(`Only ${all.length} Safari families fit (target ${S.target}): the Gen 1–3 roster left after the region's own families and the starters is small. More generations will raise this.`);
  if (R.climZones.length) notes.push(`Heat and moisture rarity from CHELSA: how poorly each family's climate range fits the region's ${R.climZones.length} squares.`);
  else if (!Object.keys(R.koppen).length) notes.push('No Köppen climate in the zones: heat and moisture rarity skipped.');
  notes.push('Weights, caps, stage count and the FRLG umbrella weight are placeholders' + (R.climZones.length ? '.' : '; so are the Köppen → heat/moisture bands.'));
  return { version:VERSION, settings:S, stages:S.stages,
    region:{ svShares:Object.fromEntries(Object.entries(R.sv).map(([k, v]) => [k, r3(v)])), heat:R.heat, moisture:R.moist,
             typeRepresentation:Object.fromEntries(Object.entries(R.typeRep).map(([k, v]) => [k, r3(v)])),
             familiesInRegion:R.present.size, starterFamiliesExcluded:starterFams.size, poolFamilies:pool.length },
    biomes:biomeInfo, areas:out, families:all.length, dex:exDex, notes };
}

/* Residents of one area at a stage: regional commons still there + Safari families that have returned. */
function residents(area, stage){
  return { commons:area.commons.filter(c => stage < c.leaveStage), exotics:area.exotics.filter(e => e.stage <= stage) };
}

const api = { VERSION, SET, BIOMES, heatBand, moistBand, areaFit, familyNovelty, regionSummary, plan, residents };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.SafariGen = api;
})(typeof self !== 'undefined' ? self : this);
