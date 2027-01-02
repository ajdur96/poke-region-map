/*
 * Wild encounter generator (wild encounters, build step 4 — first pass).
 *
 * Turns zone profiles (encounters/zoneProfiles.js) and Pokémon profiles (encounters/profilesData.js) into
 * pokeemerald-expansion wild encounter tables: per zone × method × time of day (Morning, Day, Evening, Night).
 * Follows the wild encounters decisions log (claude/wild-encounters-decisions.md), four questions per table:
 *   Q1 richness  — how many species (pressures: isolation, climate harshness, lack of variety; power mean)
 *   Q2 selection — which species (habitat fit with soft-multiplied location labels, day/night, repeat penalty,
 *                  niche redundancy, bottom-up food chain with prey-gated predators)
 *   Q3 abundance — shares (geometric rank-abundance, food-chain energy factor T^k, prey ramp, 4% floor, caps),
 *                  then fitted to the engine's fixed slots (every species gets one slot first)
 *   Q4 encounter rate — engine defaults for now (the Sparse ↔ Frequent slider comes later)
 *
 * First-pass simplifications (labelled in the debug log):
 *   - Families, not species: each evolution family is represented by its basic stage, babies included (decided 2026-12-01).
 *   - Levels are a placeholder (5) — levels scale with badges later (custom C).
 *   - Richness pressures are stand-ins: isolation = sea share of the 3×3 squares around the zone; climate harshness
 *     from the Köppen class; lack of variety = 1 − land cover diversity. (Real versions need connectivity and WorldClim.)
 *   - No GBIF climate curves yet (profiles v1).
 *
 * Pure functions, no DOM: window.EncounterGen in the browser, module.exports in Node.
 */
(function (root) {
'use strict';

const VERSION = 'encounters-v0';
const TIMES = ['Morning', 'Day', 'Evening', 'Night'];
// Slot rates verified in pokeemerald-expansion 1.17.2 (src/data/wild_encounters.json)
const SLOTS = { grass:[20,20,10,10,10,10,5,5,4,4,1,1], surf:[60,30,5,4,1], rockSmash:[60,30,5,4,1],
                oldRod:[70,30], goodRod:[60,20,20], superRod:[40,40,15,4,1] };
const S_CAP = { grass:12, surf:5, rockSmash:5, oldRod:2, goodRod:3, superRod:5 };          // decided
const S_MIN = { grass:2, surf:1, rockSmash:1, oldRod:1, goodRod:1, superRod:1 };           // placeholder
const RATE = { land_mons:20, water_mons:4, rock_smash_mons:20, fishing_mons:30 };          // vanilla defaults
const PLACEHOLDER_LEVEL = 5;

// Settings with their status: decided values are from the log; the rest are Claude's starting values.
const SET = {
  T:0.5,                        // decided: energy factor per food-chain level
  preyAdmit:0.10, preyFull:0.25, preyFloor:0.5,   // decided for now: predator prey ramp
  floorShare:0.04,              // decided: species below 4% are dropped
  grassAlphaBase:0.31, alphaK:0.2, grassAlphaMin:0.20, grassAlphaMax:0.45,   // base decided (vanilla); k, clamps placeholders
  grassTopCap:0.45,             // placeholder (~0.40–0.45 proposed)
  otherAlpha:0.5,               // placeholder: surf/Rock Smash/rods — their shares are set mostly by the fixed slots
  minFit:0.05, minScore:0.03,   // placeholders: minimum habitat fit / suitability
  redundancyRho:0.5, redundancyTheta:0.7,     // placeholders: niche redundancy penalty
  repeatR:0.75,                 // decided default of the Familiar ↔ Diverse slider (×0.5–×1.0)
  powerP:2,                     // placeholder: power-mean exponent for the pressures
  offTime:0.25,                 // placeholder: a species is left out of a time table when its day/night factor is below this
  branchCutoff:0.3,             // placeholder: a branched evolution drops out below this share of the best branch's fit
  climateFloor:0.05,            // placeholder: lowest raw climate fit far outside an organism's range (soft, never 0)
  clashStrength:0.25,           // placeholder: strength left on an axis flagged as clashing with the game habitat (decided design)
  climateSupportRef:0.3,        // placeholder (owner chose the rule 2026-12-17, D1): support at or above this share adds no harshness; null turns it off
  gateHeatC:6, gateMinEvidence:1,   // placeholders (owner chose the rule 2026-12-17, C3): hard climate gate; gateHeatC null turns it off
  borrowWeakerMembers:false,   // owner 2026-12-17 (C1): weaker-evidence members no longer widen the family's climate range
  proxyClimate:true, proxyEvidence:0.4, proxyMinWeight:0.2,   // placeholders (owner chose the rule 2026-12-17): stand-in climate for families with no organism
  heatWidth:[1.5, 4], rainWidth:[0.1, 0.3], seaWidth:[1, 3],   // seaWidth: sea-temperature fade, °C (placeholder, 2026-12-14)   // placeholders: fade width = half the IQR, clamped to [min, max] (°C; log10 mm)
};
const QUALIFIERS = new Set(['Mountain', 'Town', 'Riverside', 'Beach']);

/* Dungeon floors (dungeon decisions log, 2026-12-09/12). Each dungeon has three floors, each its own zone (kind
   'dungeon', z.dungeon = { kind, archetype, floor 0–2, group, nightOnly }). Fit = λ · surface fit + (1 − λ) · the
   family's dungeon affinity (encounters/dungeonData.js), with a gate per floor: underground floors admit families by
   cave dependence (entrance: any cave use; transition: lives in or out of caves; deep: cave specialists) or by a strong
   affinity for that kind of dungeon; built and open dungeons by affinity alone (open ones let surface species in at the
   edge). No producers below an underground entrance (no light). Darkness lowers richness with depth; depth raises danger.
   All numbers are Claude's starting values except the floor count, Night-only, and the gate idea (owner). */
const DUNGEON = {
  lambda:{ underground:[0.5, 0.2, 0], built:[0.3, 0.1, 0], open:[0.7, 0.5, 0.3] },
  // hard gates only at the extremes (owner, 2026-12-13: cave identity): non-cave Pokémon never enter; occasional
  // cave visitors never reach the deepest floor. In between, depth and cave dependence shift abundance instead.
  gateClass:[1, 1, 2], gateAff:{ underground:[0.4, 0.4, 0.5], built:[0.05, 0.15, 0.25], open:[0, 0.05, 0.1] },
  classByFloor:{ 1:[1, 0.75, 0.5], 2:[1, 1, 1], 3:[0.8, 1, 1.2] },   // trogloxene thins out, troglobites gather deep
  depthSlope:0.7, depthFloor:0.3,           // canon depth: fit × max(0.3, 1 − 0.7·|its depth − the floor's depth|)
  darkness:{ underground:0.15, built:0.08, open:0.05 },     // added to the richness pressure per floor down
  overlap:0.5,                              // share of species neighbouring floors have in common (owner's knob)
  repeatPower:2,                            // dungeons repeat-penalized twice as strongly as outdoor maps
};
const DG_UNDERGROUND = new Set(['cave', 'sea-cave', 'ice-cave', 'volcanic', 'mine', 'ruins']);
const DG_OPEN = new Set(['deep-forest', 'swamp']);
const DG_CLASS = { n:0, x:1, p:2, b:3 };
const dungeonGroup = arch => DG_UNDERGROUND.has(arch) ? 'underground' : DG_OPEN.has(arch) ? 'open' : 'built';
function dungeonFit(f, z, aff, water = false){
  const d = z.dungeon, g = d.group || dungeonGroup(d.archetype), fl = d.floor;
  const A = aff && aff.fam ? aff.fam[f.rep.dex] : null;
  const a = A ? (A.a[d.archetype] || 0) : 0, cls = A ? DG_CLASS[A.c] || 0 : 0;
  if (g === 'underground'){
    if (!(cls >= DUNGEON.gateClass[fl] || a >= DUNGEON.gateAff.underground[fl])) return 0;
    if (fl >= 1 && f.rep.role === 'producer') return 0;
  } else if (a < DUNGEON.gateAff[g][fl]) return 0;
  const lam = DUNGEON.lambda[g][fl];
  let v = lam*habitatFit(f.rep, z, water) + (1 - lam)*a;
  if (g === 'underground'){
    if (DUNGEON.classByFloor[cls]) v *= DUNGEON.classByFloor[cls][fl];
    if (A && A.d != null) v *= Math.max(DUNGEON.depthFloor, 1 - DUNGEON.depthSlope*Math.abs(A.d - fl/2));
  }
  return v;
}
const APEX_FAMILY_BOOST = 1.25;   // decided 2026-12-01: basic stages of apex predators' families slightly more common

/* Encounter-method rules from body shape (PokeAPI) and type, on top of canon (decided 2026-12-01).
   Edit METHOD_OVERRIDES to correct individual species (by PokeAPI name). */
const SURF_ONLY_SHAPES = new Set(['fish', 'tentacles']);
const FISHING_SHAPES = new Set(['fish', 'tentacles', 'squiggle', 'blob', 'armor']);
const ROCK_SMASH_SHAPES = new Set(['ball', 'blob', 'arms', 'armor', 'squiggle', 'legs']);
const METHOD_OVERRIDES = {
  omanyte:{ surfOnly:false }, spheal:{ surfOnly:false },       // owner: need not be surf-only
  wooper:{ rockSmash:false }, corsola:{ rockSmash:false },     // owner: not good Rock Smash encounters
  // Canon quirk (2026-12-09): their only "walking" record is Gen 1 Seafoam Islands, where water
  // Pokémon were coded as cave walking encounters. PokeAPI calls Horsea/Seadra "blob", Shellder "ball".
  horsea:{ grass:false }, seadra:{ grass:false }, shellder:{ grass:false, fish:true },
  lapras:{ grass:false, fish:false },                         // owner 2026-12-09: surf only (canon: surf, never rods)
};
function methodsOf(p){
  const has = t => (p.types || []).includes(t), o = METHOD_OVERRIDES[p.name] || {}, m = { ...p.methods };
  const water = has('Water'), shape = p.shape;
  const surfOnly = o.surfOnly ?? (water && SURF_ONLY_SHAPES.has(shape));
  // surf: only Water or Flying types (flyers like Zubat can appear on water); surf-only species always can
  m.surf = o.surf ?? (surfOnly || (!!m.surf && (water || has('Flying'))));
  // fishing: only Water types with aquatic shapes (replaces canon rod data for who can be fished)
  const fish = o.fish ?? (water && FISHING_SHAPES.has(shape));
  m.oldRod = m.goodRod = m.superRod = fish;
  // Rock Smash: canon plus Rock/Ground/Steel types with rock-like shapes
  m.rockSmash = o.rockSmash ?? (!!m.rockSmash || ((has('Rock') || has('Ground') || has('Steel')) && ROCK_SMASH_SHAPES.has(shape)));
  if (surfOnly){ m.grass = false; m.rockSmash = false; }
  if (o.grass != null) m.grass = o.grass;
  return m;
}
const DIEL = { diurnal:{ Morning:.8, Day:1, Evening:.5, Night:.1 }, nocturnal:{ Morning:.3, Day:.1, Evening:.6, Night:1 },
               crepuscular:{ Morning:1, Day:.4, Evening:1, Night:.4 }, cathemeral:{ Morning:1, Day:1, Evening:1, Night:1 } };

// ---------- helpers ----------
function hashStr(s){ let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function mulberry32(a){ return function(){ a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0)/4294967296; }; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r3 = v => Math.round(v*1000)/1000;

/* Families: representative = the basic stage, babies included (decided: families, not species; uniform basic stage). */
/* Stand-in climate for families with no organism at all (owner, 2026-12-17: options A1 + A2 + B1, built as one rule).
   GBIF organisms of Snowfield species are temperate (median 10.9 °C), so the roster can't supply cold ranges; these
   anchors are Claude's placeholders (10/25/50/75/90th percentiles; °C and mm), one per climate-telling habitat label
   or type. Habitat labels weighted ≥ proxyMinWeight set an axis (the heaviest label wins); Ice and Fire types set the
   heat axis only when no habitat did. Labels that say nothing about climate (Forest, Town, Lake …) set nothing.
   Fit = 1 − proxyEvidence + proxyEvidence × (product of the anchored axes' fits), and with no anchored axis the
   family gets 1 − proxyEvidence (B1: an unknown is neutral, not perfect). */
const PROXY_ANCHORS = {
  Snowfield:{ heat:[-12, -8, -3, 2, 6] },
  Desert:{ heat:[10, 15, 20, 24, 28], moist:[30, 80, 180, 300, 450] },
  'Rough-terrain':{ moist:[100, 200, 350, 550, 800] },
  Wasteland:{ moist:[100, 200, 350, 550, 800] },
  Bamboo:{ heat:[12, 16, 20, 24, 27], moist:[1000, 1300, 1700, 2200, 2800] },
};
const PROXY_TYPE_HEAT = { Ice:[-8, -4, 1, 5, 9], Fire:[8, 13, 18, 23, 27] };
function proxyClimateOf(rep){
  const out = {}, best = {};
  for (const [label, w] of Object.entries(rep.habitat || {})){
    const a = PROXY_ANCHORS[label]; if (!a || w < SET.proxyMinWeight) continue;
    for (const axis of ['heat', 'moist']) if (a[axis] && (!best[axis] || w > best[axis])){ out[axis] = a[axis]; best[axis] = w; }
  }
  if (!out.heat) for (const t of rep.types || []) if (PROXY_TYPE_HEAT[t]){ out.heat = PROXY_TYPE_HEAT[t]; break; }
  return out;
}
function proxyClimateFit(pc, zc){
  let fit = 1, any = false;
  if (pc.heat){ fit *= axisFit(zc.annualMeanTempC, pc.heat, false, SET.heatWidth); any = true; }
  if (pc.moist && zc.annualPrecipMm != null){ fit *= axisFit(zc.annualPrecipMm, pc.moist, true, SET.rainWidth); any = true; }
  return 1 - SET.proxyEvidence + (any ? SET.proxyEvidence*fit : 0);
}

function buildFamilies(profiles){
  const byFam = new Map();
  for (const p of profiles.species){ if (!byFam.has(p.family)) byFam.set(p.family, []); byFam.get(p.family).push(p); }
  const fams = [];
  for (const [id, members] of byFam){
    const dex = new Map(members.map(m => [m.dex, m]));
    // representative = the family's basic stage (babies included), so every table lists the same stage (owner, 2026-12-01)
    const rep = members.find(m => !m.evolvesFrom || !dex.has(m.evolvesFrom)) || members[0];
    fams.push({ id, group:rep.rivalFamily || id, rep:{ ...rep, methods:methodsOf(rep) }, members:members.map(m => m.dex), excluded:members.some(m => m.excluded),
                niche:scoredHabitat(rep.habitat), climates:members.filter(m => m.climate).map(m => m.climate), repClimate:rep.climate || null,
                seaTemps:members.filter(m => m.seaTemp).map(m => m.seaTemp), repSea:rep.seaTemp || null,
                proxyClimate:members.some(m => m.climate) ? null : proxyClimateOf(rep),
                apexFamily:members.some(m => m.role === 'apex') && rep.role !== 'apex' });
  }
  return fams;
}

/* Habitat fit of a profile in a zone: cover/water labels averaged by weight; location labels (Mountain, Town,
   Riverside, Beach) soft-multiplied (decided); species with only location labels use their match alone (decided).
   water = true: surf/fishing tables use the species' water-related labels only. */
const WATER_LABELS = new Set(['Lake', 'Ocean', 'Swamp', 'Riverside', 'Beach', "Water's-edge", 'Sea', 'Cave Water']);
const OPEN_WATER = new Set(['Lake', 'Ocean', 'Sea', 'Cave Water']);   // land tables ignore these (no Lapras on land)
/* Water tables judge open water within the water that is there (owner, 2026-12-17): on surf and fishing tables
   the open-water labels (Lake, Ocean, and Sea through Ocean) count as their share of the square's water, not of the whole square, so a
   square that is 4% lake can still hold a lake table. Shore labels and land tables are unchanged; dungeons too. */
function openWaterMatch(z, label){
  const v = z.habitatMatch.water[label] || 0, t = z.water && z.water.total;
  return t > 0 && !z.dungeon ? Math.min(1, v/t) : v;
}
/* Labels scored as another label (owner, 2026-12-27): FRLG Sea is SV Ocean, the same sea water. Only scoring merges
   them; the profiles keep Sea, which the gyms and the Safari read. */
const SCORED_AS = { Sea:'Ocean' };
function scoredHabitat(habitat){
  const out = {}; for (const [k, w] of Object.entries(habitat || {})){ const l = SCORED_AS[k] || k; out[l] = (out[l] || 0) + w; }
  return out;
}
function habitatFit(p, z, water = false){
  const m = z.habitatMatch; let wb = 0, cb = 0, qf = 1, qOnly = 0, wq = 0;
  for (const [label, w] of Object.entries(scoredHabitat(p.habitat))){
    if (label === 'Rare') continue;
    if (water ? !WATER_LABELS.has(label) : OPEN_WATER.has(label)) continue;
    if (QUALIFIERS.has(label)){ const mq = m.qualifier[label] || 0; qf *= (1 - w + w*mq); qOnly += w*mq; wq += w; continue; }
    const v = label in m.cover ? m.cover[label] : label in m.water ? (water ? openWaterMatch(z, label) : m.water[label]) : label in m.frlg ? m.frlg[label] : 0;
    wb += w; cb += w*v;
  }
  if (wb > 0) return (cb/wb)*qf;
  return wq > 0 ? qOnly/wq : 0;
}

/* Climate fit (decided 2026-12-07). Per member: heat fit × moisture fit, each 1 inside the organism's 10th–90th
   percentile range and fading outside it (Gaussian, width = IQR, rainfall on a log scale), never below climateFloor;
   an axis flagged as clashing with the game habitat keeps only clashStrength of its pull. Family (owner's idea:
   evolutions widen the range): strength S = the basic stage's evidence (the strongest member's if the basic stage has
   no organism); support = best fit among members, each weighted by its evidence capped at S; fit = 1 − S + support.
   So the family keeps everywhere its basic stage fits, gains places where an evolution fits in proportion to that
   evolution's evidence, a weak link never relaxes a strong one, and a strong evolution never narrows the basic stage.
   Zones without climate values (z.climateWC) and families without an organism get 1. */
function axisFit(x, q, logScale, wr){
  const f = v => logScale ? Math.log10(Math.max(v, 0) + 1) : v;
  const lo = f(q[0]), hi = f(q[4]), w = Math.min(wr[1], Math.max(wr[0], (f(q[3]) - f(q[1]))/2)), v = f(x);
  const d = v < lo ? lo - v : v > hi ? v - hi : 0;
  return Math.max(SET.climateFloor, Math.exp(-0.5*(d/w)**2));
}
function memberClimateFit(cl, zc){
  const soften = (a, axis) => cl.clash && cl.clash.includes(axis) ? 1 - SET.clashStrength*(1 - a) : a;
  const h = soften(axisFit(zc.annualMeanTempC, cl.heat, false, SET.heatWidth), 'heat');
  // deep dungeon floors carry no rainfall (humid, sheltered): heat alone decides (dungeon decisions log)
  const m = zc.annualPrecipMm == null ? 1 : soften(axisFit(zc.annualPrecipMm, cl.moist, true, SET.rainWidth), 'moist');
  return h*m;
}
/* water = true for surf and fishing tables: heat only, no rainfall (owner, 2026-12-17: a reservoir in the desert
   is not judged by desert rain), the same way sheltered dungeon floors drop rainfall. */
function familyClimateFit(f, z, water = false){
  const zc0 = z.climateWC, zc = water && zc0 && !z.dungeon ? { ...zc0, annualPrecipMm:null, sheltered:true } : zc0;
  if (!zc || zc.annualMeanTempC == null || (zc.annualPrecipMm == null && !zc.sheltered)) return 1;
  if (!f.climates.length) return f.proxyClimate && SET.proxyClimate ? proxyClimateFit(f.proxyClimate, zc) : 1;
  // C3 hard gate (owner, 2026-12-17): a basic stage with strong evidence is excluded where the zone is more than
  // gateHeatC beyond its organism's 10th–90th heat range (the only rule that can say "never here")
  const rc = f.repClimate;
  if (SET.gateHeatC != null && rc && (rc.ev || 0) >= SET.gateMinEvidence &&
      (zc.annualMeanTempC < rc.heat[0] - SET.gateHeatC || zc.annualMeanTempC > rc.heat[4] + SET.gateHeatC)) return 0;
  // strictness comes from the basic stage (the Pokémon players meet); if it has no organism, from the strongest member
  const S = f.repClimate ? Math.min(1, f.repClimate.ev || 0) : Math.max(...f.climates.map(c => Math.min(1, c.ev || 0)));
  let support = 0;
  // C1 (owner, 2026-12-17): with a basic stage organism, only members whose evidence (uncapped) is at least the basic
  // stage's widen the range; weaker members no longer lend their range (Cyndaquil borrowed Typhlosion's cold one)
  const repEv = f.repClimate ? (f.repClimate.ev || 0) : -Infinity;
  for (const cl of f.climates) if (SET.borrowWeakerMembers || !f.repClimate || cl === f.repClimate || (cl.ev || 0) >= repEv)
    support = Math.max(support, Math.min(S, Math.min(1, cl.ev || 0))*memberClimateFit(cl, zc));
  return 1 - S + support;
}

/* Sea-temperature fit for surf and fishing tables (owner, 2026-12-14). Families whose organisms are marine carry
   their annual mean sea surface temperature range (WOA 2023 at GBIF sightings, 10th–90th percentiles); zones with
   sea water carry theirs (z.seaTempC, same tiles). Fit = 1 − S × o × (1 − axis fit), where S = the family's sea
   evidence (capped at 1; the basic stage's, else the strongest member's) and o = the sea's share of the zone's water,
   so lakes and rivers are untouched and a mixed coast only partly. No sea temperature on either side → 1. */
function familySeaFit(f, z){
  if (z.seaTempC == null || !f.seaTemps.length) return 1;
  const w = z.water || {}, o = w.total ? (w.sea || 0)/w.total : 0; if (o <= 0) return 1;
  const st = f.repSea || f.seaTemps.reduce((a, b) => (b.ev || 0) > (a.ev || 0) ? b : a);
  const S = Math.min(1, st.ev || 0);
  return 1 - S*o*(1 - axisFit(z.seaTempC, st.q, false, SET.seaWidth));
}

/* Fit of one family in one zone, factor by factor (owner, 2026-12-12: "show how well they fit"). Same numbers the
   generator uses: habitat (land and water labels), climate (family fit, plus the basic stage's own heat and rainfall
   against its organisms' 10th–90th percentiles), time of day (mean over the four times), apex-family boost.
   The repeat penalty, food chain and prey factors depend on the whole region and are read from the zone's log. */
function fitDetail(fams, repName, z){
  const f = fams.find(x => x.rep.name === repName); if (!f) return null;
  const zc = z.climateWC, cl = f.repClimate, r = v => v == null ? null : r3(v);
  const out = { habitat:r(habitatFit(f.rep, z)), habitatWater:r(habitatFit(f.rep, z, true)), climate:r(familyClimateFit(f, z)), climateWater:r(familyClimateFit(f, z, true)),
    time:r(TIMES.reduce((a, t) => a + dielFactor(f.rep, t), 0)/TIMES.length), apexBoost:f.apexFamily ? APEX_FAMILY_BOOST : 1,
    sea:r(familySeaFit(f, z)), zoneSeaTempC:z.seaTempC == null ? null : z.seaTempC,
    zoneTempC:zc ? zc.annualMeanTempC : null, zoneRainMm:zc ? zc.annualPrecipMm : null, evidence:cl ? r(Math.min(1, cl.ev || 0)) : 0 };
  if (cl && zc && zc.annualMeanTempC != null){
    out.heat = r(axisFit(zc.annualMeanTempC, cl.heat, false, SET.heatWidth)); out.heatRange = [cl.heat[0], cl.heat[4]];
    out.rain = r(axisFit(zc.annualPrecipMm, cl.moist, true, SET.rainWidth)); out.rainRange = [cl.moist[0], cl.moist[4]];
    out.clash = cl.clash || [];
  }
  const st = f.repSea || f.seaTemps[0];
  if (st){ out.seaRange = [st.q[0], st.q[4]]; out.seaEvidence = r(Math.min(1, st.ev || 0)); }
  return out;
}

function dielFactor(p, t){
  const sh = p.dielShares;
  if (sh && Object.keys(sh).length){
    const g = k => k === 'evening' && sh.evening == null ? ((sh.day || 0) + (sh.night || 0))/2 : (sh[k] || 0);
    const mx = Math.max(...['morning', 'day', 'evening', 'night'].map(g)) || 1;
    return 0.1 + 0.9*g(t.toLowerCase())/mx;
  }
  return (DIEL[p.diel] || DIEL.cathemeral)[t];
}

/* Q1 pressures (stand-ins, labelled) and richness */
/* D1 (owner, 2026-12-17): climate support of a zone = share of families with a basic-stage organism (evidence ≥ 0.5)
   whose 10th–90th heat range holds the zone's mean temperature and whose rainfall range holds its rainfall. Few such
   families → a harsh climate for this roster → smaller tables, instead of filling them with mismatched Pokémon.
   null when the zone has no climate (then the pressure is left out, as before). */
function climateSupport(z, fams){
  const zc = z.climateWC; if (!zc || zc.annualMeanTempC == null) return null;
  let n = 0, ok = 0;
  for (const f of fams){ const c = f.repClimate; if (!c || (c.ev || 0) < 0.5) continue; n++;
    const t = zc.annualMeanTempC, r = zc.annualPrecipMm;
    if (t >= c.heat[0] && t <= c.heat[4] && (r == null || (r >= c.moist[0] && r <= c.moist[4]))) ok++; }
  return n ? ok/n : null;
}
function pressures(z, support = null){
  const k = z.climate.koppen || '';
  const C = /^EF/.test(k) ? 1 : /^E/.test(k) ? .85 : /^BW/.test(k) ? .8 : /^BS/.test(k) ? .5 : /^D.[cd]/.test(k) ? .6 : /^D/.test(k) ? .35
          : /^C/.test(k) ? .15 : /^A/.test(k) ? .05 : .3;
  const I = clamp((z.seaAround - 0.4)/0.6, 0, 1);
  const parts = [...Object.entries(z.landcover).filter(([n]) => n !== 'water').map(([, v]) => v), z.water.sea, z.water.lake + z.water.fresh].filter(v => v > 0);
  const tot = parts.reduce((a, b) => a + b, 0) || 1;
  const H = -parts.reduce((a, v) => a + (v/tot)*Math.log(v/tot), 0);
  const U = clamp(1 - H/Math.log(6), 0, 1);
  // K: climate harshness for this roster (D1); left out when off or when the zone has no climate
  const K = SET.climateSupportRef != null && support != null ? clamp(1 - support/SET.climateSupportRef, 0, 1) : null;
  // K joins the climate pressure as max(Köppen C, K), so a benign climate is never made easier than before
  const Cc = K == null ? C : Math.max(C, K);
  const P = Math.pow((Cc**SET.powerP + I**SET.powerP + U**SET.powerP)/3, 1/SET.powerP);
  return { C:r3(C), I:r3(I), U:r3(U), K:K == null ? undefined : r3(K), P:r3(P) };
}
const sTarget = (m, P) => Math.round(S_MIN[m] + (S_CAP[m] - S_MIN[m])*(1 - P));

/* Q3 shares from a ranked list: geometric series, modifiers, renormalize, 4% floor, top cap. */
function shares(list, alpha, cap, lift = false){      // lift: raise small shares to the floor instead of dropping them (restored maps)
  let L = list.slice();
  for (;;){
    let w = L.map((c, r) => alpha*Math.pow(1 - alpha, r)*c.mod);
    let tot = w.reduce((a, b) => a + b, 0); w = w.map(v => v/tot);
    if (cap && L.length > 1){                       // cap the top share; spread the excess over the rest proportionally
      for (let it = 0; it < 5; it++){ let ex = 0, rest = 0;
        w.forEach(v => { if (v > cap) ex += v - cap; else rest += v; });
        if (ex <= 1e-9 || rest <= 0) break;
        w = w.map(v => v > cap ? cap : v + ex*v/rest); }
    }
    let low = 0; w.forEach((v, i) => { if (v < w[low]) low = i; });
    if (lift){ w = w.map(v => Math.max(v, SET.floorShare)); tot = w.reduce((a, b) => a + b, 0); w = w.map(v => v/tot); }
    else if (w[low] < SET.floorShare && L.length > 1){ L = L.filter((_, i) => i !== low); continue; }   // drop the smallest and redo (decided floor)
    return L.map((c, i) => ({ ...c, share:w[i] }));
  }
}

/* Fit shares to the engine's fixed slots: every species one slot (smallest slots to the smallest shares),
   then the remaining slots, largest first, to whoever is furthest below its target. Apex: ≤5% slots, at most 2. */
function fitSlots(sel, rates, rnd){
  const n = rates.length, order = rates.map((r, i) => i).sort((a, b) => rates[a] - rates[b] || a - b);
  const slots = new Array(n).fill(null), got = new Map(sel.map(c => [c.key, 0]));
  const asc = sel.slice().sort((a, b) => a.share - b.share || (rnd() - .5));
  asc.forEach((c, j) => { const si = order[j]; slots[si] = c; got.set(c.key, rates[si]); });
  const free = order.slice(sel.length).sort((a, b) => rates[b] - rates[a] || a - b);
  for (const si of free){
    let best = null, bestD = -Infinity;
    for (const c of sel){
      if (c.apex && (rates[si] > 5 || slots.filter(s => s && s.key === c.key).length >= 2)) continue;
      const d = c.share*100 - got.get(c.key) + rnd()*1e-6;
      if (d > bestD){ bestD = d; best = c; }
    }
    if (!best) best = sel.filter(c => !c.apex).sort((a, b) => b.share - a.share)[0] || sel[0];
    slots[si] = best; got.set(best.key, got.get(best.key) + rates[si]);
  }
  return { slots, realized:Object.fromEntries([...got].map(([k, v]) => [k, v])) };
}

/* The same for restored maps (owner, 2026-12-28): each slot, biggest first, goes to whoever is furthest below its share, and
   everyone still gets one. fitSlots hands out the smallest slots first, so a leftover big slot can lift second place over first. */
function fairSlots(sel, rates){
  const order = rates.map((r, i) => i).sort((a, b) => rates[b] - rates[a] || a - b), slots = new Array(rates.length).fill(null);
  const got = new Map(sel.map(c => [c.key, 0])), count = new Map(got), short = c => c.share*100 - got.get(c.key);
  order.forEach((si, k) => {
    const without = sel.filter(c => !count.get(c.key)), open = without.length >= order.length - k ? without : sel;
    const may = open.filter(c => !c.apex || (rates[si] <= 5 && count.get(c.key) < 2)), best = (may.length ? may : open).reduce((a, c) => short(c) > short(a) + 1e-9 ? c : a);
    slots[si] = best; got.set(best.key, got.get(best.key) + rates[si]); count.set(best.key, count.get(best.key) + 1);
  });
  return { slots, realized:Object.fromEntries(got) };
}

function cosine(a, b){
  let d = 0, na = 0, nb = 0;
  for (const k in a){ na += a[k]*a[k]; if (k in b) d += a[k]*b[k]; }
  for (const k in b) nb += b[k]*b[k];
  return na && nb ? d/Math.sqrt(na*nb) : 0;
}

/* Greedy pick with the niche-redundancy penalty. */
function greedy(cands, n){
  const pool = cands.slice(), out = [];
  while (out.length < n && pool.length){
    let bi = -1, bv = -Infinity;
    pool.forEach((c, i) => {
      let adj = c.s;
      for (const o of out){ const sim = cosine(c.fam.niche, o.fam.niche)*(c.fam.rep.diel === o.fam.rep.diel ? 1 : .8);
        if (sim > SET.redundancyTheta) adj *= 1 - SET.redundancyRho*sim; }
      c.adj = adj; if (adj > bv){ bv = adj; bi = i; } });
    out.push(pool.splice(bi, 1)[0]);
  }
  return out;
}

/* What residents leave a new Pokémon of its score on a restored map (owner, 2027-01-01), after Lotka-Volterra: 1 - fullness x overlap.
   overlap   with each resident, shared habitats x shared active hours (both Pianka's index, the cosine), averaged by the residents' scores
   fullness  residents / (residents + new ones) */
const hours = p => Object.fromEntries(TIMES.map(t => [t, dielFactor(p, t)]));
function competition(c, old, added){
  const all = old.reduce((a, o) => a + o.s, 0); if (!(all > 0)) return 1;
  const overlap = old.reduce((a, o) => a + o.s*cosine(c.fam.niche, o.fam.niche)*cosine(hours(c.fam.rep), hours(o.fam.rep)), 0)/all;
  return 1 - old.length/(old.length + added)*overlap;
}

const needsPrey = p => (p.prey || []).length > 0;
function preyShareFor(p, base, famKey){
  const any = p.prey.includes('any');
  // a family never counts as its own prey (owner, 2026-12-11)
  return base.reduce((a, c) => a + (c.key !== famKey && (any ? c.fam.rep.preyClass && c.fam.rep.preyClass !== 'none' : p.prey.includes(c.fam.rep.preyClass)) ? c.prelim : 0), 0);
}

/* ---------- main ---------- */
function generate(profiles, zoneRes, opt = {}){
  const seed = String(opt.seed ?? 1), repeatR = opt.repeatR ?? SET.repeatR;
  const excludeFamilies = new Set(opt.excludeFamilies || []);
  const fams = buildFamilies(profiles).filter(f => !f.excluded && !excludeFamilies.has(f.id) && f.rep.constant);
  const zones = zoneRes.zones, aff = opt.dungeonAffinity || null;
  const isDg = zones.map(z => !!z.dungeon && !!aff);
  // habitat fit per zone × family, and how many zones each family suits (for the opportunity-adjusted repeat penalty)
  const clim = zones.map(z => fams.map(f => familyClimateFit(f, z)));
  const climW = zones.map(z => fams.map(f => familyClimateFit(f, z, true)));
  // cave specialists (troglobites) live only in caves (owner, 2026-12-13): no outdoor tables for them
  const caveOnly = fams.map(f => !!(aff && aff.fam && aff.fam[f.rep.dex] && aff.fam[f.rep.dex].c === 'b'));
  const fit = zones.map((z, i) => fams.map((f, j) => (isDg[i] ? dungeonFit(f, z, aff) : caveOnly[j] ? 0 : habitatFit(f.rep, z))*clim[i][j]));
  const fitW = zones.map((z, i) => fams.map((f, j) => (isDg[i] ? dungeonFit(f, z, aff, true) : caveOnly[j] ? 0 : habitatFit(f.rep, z, true))*climW[i][j]*(isDg[i] ? 1 : familySeaFit(f, z))));
  /* Regional forms (owner, 2026-12-14): a form line and its normal family can both live in a region but never in the
     same zone. Per zone the better fit (land or water, whichever is higher) keeps its place; the other gets 0 there. */
  const groups = new Map();
  fams.forEach((f, j) => { if (!groups.has(f.group)) groups.set(f.group, []); groups.get(f.group).push(j); });
  const rivalSets = [...groups.values()].filter(g => g.length > 1);
  for (let i = 0; i < zones.length; i++) for (const g of rivalSets){
    let win = g[0]; for (const j of g) if (Math.max(fit[i][j], fitW[i][j]) > Math.max(fit[i][win], fitW[i][win])) win = j;
    for (const j of g) if (j !== win){ fit[i][j] = 0; fitW[i][j] = 0; }
  }
  const outdoor = zones.map((z, i) => i).filter(i => !isDg[i]), dgIdx = zones.map((z, i) => i).filter(i => isDg[i]);
  const suitZ = fams.map((f, j) => outdoor.filter(i => fit[i][j] >= SET.minFit).length);
  const suitD = fams.map((f, j) => dgIdx.filter(i => fit[i][j] >= SET.minFit).length/3);     // per dungeon (3 floors)
  const prs = zones.map((z, i) => { const P = pressures(z, isDg[i] ? null : climateSupport(z, fams)); if (!isDg[i]) return P;
    const g = z.dungeon.group || dungeonGroup(z.dungeon.archetype);
    return { ...P, dark:r3(DUNGEON.darkness[g]*z.dungeon.floor), P:r3(clamp(P.P + DUNGEON.darkness[g]*z.dungeon.floor, 0, 1)) }; });
  const grassN = zones.map((z, i) => fams.filter((f, j) => f.rep.methods.grass && fit[i][j] >= SET.minFit).length);
  const q = (outdoor.reduce((a, i) => a + Math.min(sTarget('grass', prs[i].P), grassN[i]), 0)) / Math.max(1, outdoor.reduce((a, i) => a + grassN[i], 0));
  const appear = new Map(), appearD = new Map();   // dungeons keep their own tally: no penalty against the map they sit in (decided)
  const repeatFactor = (j, dg) => { const exp = Math.max(1, (dg ? suitD[j] : suitZ[j])*q), a = (dg ? appearD : appear).get(fams[j].id) || 0;
    return Math.pow(dg ? Math.pow(repeatR, DUNGEON.repeatPower) : repeatR, a/exp); };
  /* Habitat restoration (restorationTables.js; opt.restore is absent for the normal tables and nothing below then applies).
     tags       zone id -> { suburbs, haunted, cliff: share of the grass table; farm: true }, tagWeight(tag, profile) >= 0.5 picks who a tag brings
     rare       profile -> how much likelier a type the region is short on (tag slots); newRare: the same for Pokémon new to a restored map
     keep       zone id -> { method: Set of names } that stay, add: zone id -> how many new ones join; before: zone id -> Set of names it had
     paid       zone id -> { name: repeat penalty it had before }: who was there first isn't marked down again
     from       zone id -> tagged names it had, drawn first when the tag still brings some; held: zone id -> { method: [names] } brought back
     capN       most outdoor maps a family may be on; claims: zone id -> Set of names that hold their place on that map */
  const RS = opt.restore || null, has = (o, id, n) => !!(o && o[id] && o[id].has(n));
  const onMaps = new Map(), claimed = new Map(), famOfName = new Map(fams.map((f, j) => [f.rep.name, j]));
  if (RS && RS.claims) for (const i of outdoor) for (const n of RS.claims[zones[i].id] || []) claimed.set(n, (claimed.get(n) || 0) + 1);
  const underCap = (zi, n) => !RS || !RS.capN || isDg[zi] || has(RS.claims, zones[zi].id, n) || (onMaps.get(n) || 0) + (claimed.get(n) || 0) < RS.capN;
  const tagTally = new Map();
  const tagCands = (zi, tag) => fams.map((f, j) => {
    // a Pokémon that fits the habitat is a native, never tagged; cave specialists stay in caves
    if (!f.rep.methods.grass || caveOnly[j] || fit[zi][j] >= SET.minFit || needsPrey(f.rep) || !underCap(zi, f.rep.name)) return null;
    const w = RS.tagWeight(tag, f.rep); if (w < 0.5) return null;
    const H = w*clim[zi][j], R = Math.pow(repeatR, tagTally.get(f.id) || 0), s = RS.rare(f.rep)*H*R*TIMES.reduce((a, t) => a + dielFactor(f.rep, t), 0)/TIMES.length;
    return s >= SET.minScore ? { key:f.id, j, fam:f, H, D:1, R, B:1, s:has(RS.from, zones[zi].id, f.rep.name) ? s*100 : s, tag } : null;
  }).filter(Boolean).sort((a, b) => b.s - a.s || a.key - b.key);
  /* One cast per dungeon (owner, 2026-12-13: a cave should feel like one place). Each floor's species count comes from
     the richness rule (pressures + darkness); the cast is what the three floors need together when neighbouring floors
     share DUNGEON.overlap of their species, capped by the families that qualify anywhere in the dungeon. The cast is
     picked once (best fit on any floor × repeat × apex boost, with the niche-redundancy penalty); each floor then
     draws only from it, depth and cave dependence deciding who is common where. */
  const castOf = new Map();
  const castFor = owner => {
    if (castOf.has(owner)) return castOf.get(owner);
    const floors = dgIdx.filter(i => zones[i].ownerId === owner).sort((a, b) => zones[a].dungeon.floor - zones[b].dungeon.floor);
    const need = floors.map(i => sTarget('grass', prs[i].P));
    const wantN = Math.round(need[0] + (1 - DUNGEON.overlap)*need.slice(1).reduce((a, b) => a + b, 0));
    const pool = fams.map((f, j) => { const best = Math.max(0, ...floors.map(i => Math.max(fit[i][j], fitW[i][j])));
      if (best < SET.minFit) return null;
      const s = best*repeatFactor(j, true)*(f.apexFamily ? APEX_FAMILY_BOOST : 1);
      return s >= SET.minScore ? { key:f.id, j, fam:f, s } : null; }).filter(Boolean).sort((a, b) => b.s - a.s || a.key - b.key);
    let cast = new Set(greedy(pool, Math.min(wantN, pool.length)).map(c => c.key));
    if (RS && RS.keep){                          // restored: everyone who lived on any floor, then a few new ones for the whole dungeon
      const had = new Set(floors.flatMap(i => [...RS.before[zones[i].id] || []])), fresh = pool.filter(c => !had.has(c.fam.rep.name)).map(c => ({ ...c, s:c.s*RS.newRare(c.fam.rep) }));
      cast = new Set([...[...had].map(n => fams[famOfName.get(n)].id), ...greedy(fresh, Math.min(RS.addDungeon, fresh.length)).map(c => c.key)]);
    }
    castOf.set(owner, { set:cast, wanted:wantN, eligible:pool.length });
    return castOf.get(owner);
  };
  // outdoor zones, most constrained first (fewest grass candidates); then the dungeons, floor by floor
  const order = [...outdoor.sort((a, b) => grassN[a] - grassN[b] || a - b), ...dgIdx];
  const dgFams = new Map();                      // dungeon owner -> families seen on any of its floors
  const out = new Array(zones.length);
  for (const zi of order){
    const z = zones[zi], P = prs[zi], rnd = mulberry32(hashStr(seed + '|' + z.id)), dg = isDg[zi];
    const night = dg && z.dungeon.nightOnly, zTimes = night ? ['Night'] : TIMES;
    const dFac = (p, t) => night ? 1 : dielFactor(p, t);      // Night-only dungeons: dark all day, no day/night shift
    const alphaGrass = clamp(SET.grassAlphaBase + SET.alphaK*((P.C + P.I)/2 - 0.5), SET.grassAlphaMin, SET.grassAlphaMax);
    const methodsHere = [['grass', 'grass'], ['surf', 'surf'], ['rockSmash', 'rockSmash'], ['fish', 'fish']].filter(([m]) => z.methods[m]);
    const zoneLog = { zone:z.name, pressures:P, alphaGrass:r3(alphaGrass), tables:{} };
    const tables = {};
    // Selection is made once per zone and method, on the time-averaged suitability, so the same community is
    // present all day; time of day then shifts abundance, and species far off their active time drop out
    // (decided: non-diel species stay stable across the time tables; diel in abundance, 2026-12-03 fix).
    const dielMean = p => night ? 1 : TIMES.reduce((a, t) => a + dielFactor(p, t), 0)/TIMES.length;
    const cast = dg ? castFor(z.ownerId) : null;
    const candidates = (method) => fams.map((f, j) => {
      const p = f.rep, ok = method === 'fish' ? (p.methods.oldRod || p.methods.goodRod || p.methods.superRod) : p.methods[method];
      if (!ok || (cast && !cast.set.has(f.id)) || !underCap(zi, p.name)) return null;
      const H = (method === 'surf' || method === 'fish') ? fitW[zi][j] : fit[zi][j]; if (H < SET.minFit) return null;
      const D = dielMean(p), R = repeatFactor(j, dg), B = f.apexFamily ? APEX_FAMILY_BOOST : 1, s = H*D*R*B;
      if (s < SET.minScore && !(RS && RS.keep && has(RS.keep[z.id], method, p.name))) return null;      // whoever stays on a restored map stays, however common it is
      return { key:f.id, j, fam:f, H, D, R, B, s:RS && RS.keep && !has(RS.before, z.id, p.name) ? s*RS.newRare(p) : s };
    }).filter(Boolean).sort((a, b) => b.s - a.s || a.key - b.key);
    // pass 1: base of the food chain (species that need no prey) → preliminary shares → prey available on this map
    const prelimByTable = [];
    for (const [m] of methodsHere){
      const base = candidates(m).filter(c => !needsPrey(c.fam.rep));
      const S = Math.min(sTarget(m === 'fish' ? 'superRod' : m, P.P), base.length);
      const pick = greedy(base, S), a = m === 'grass' ? alphaGrass : SET.otherAlpha;
      shares(pick.map(c => ({ ...c, mod:1 })), a).forEach(c => prelimByTable.push({ ...c, prelim:c.share/methodsHere.length }));
    }
    const preyPool = [];   // per family, summed preliminary share over the map's tables
    for (const c of prelimByTable){ const e = preyPool.find(x => x.key === c.key); if (e) e.prelim += c.prelim; else preyPool.push({ ...c }); }
    const predInfo = new Map();
    const zoneFams = new Set();   // one appearance per map, whatever the method or time (decided)
    // pass 2: full tables
    for (const [m] of methodsHere){
      {
        const cand = candidates(m), rejected = [];
        const ok = cand.filter(c => {
          const p = c.fam.rep; if (!needsPrey(p)) return true;
          const ps = preyShareFor(p, preyPool, c.key); c.preyShare = ps;
          c.mPrey = Math.max(SET.preyFloor, clamp((ps - SET.preyAdmit)/(SET.preyFull - SET.preyAdmit), 0, 1));
          predInfo.set(p.name, r3(ps));
          if (ps < SET.preyAdmit){ rejected.push(`${p.name}: prey share ${Math.round(ps*100)}% < ${SET.preyAdmit*100}%`); return false; }
          return true;
        });
        const methodKey = m === 'fish' ? 'superRod' : m;
        const St = sTarget(methodKey, P.P);
        let pool = ok;
        // apex: only on large tables (S ≥ 8), at most one per table (decided)
        if (St < 8) pool = pool.filter(c => { if (c.fam.rep.role === 'apex'){ rejected.push(`${c.fam.rep.name}: apex needs a table of 8+ species`); return false; } return true; });
        // tags bring their own Pokémon into a fixed slice of the grass table; the farm tag only makes herds likelier
        const tg = RS && m === 'grass' && RS.tags[z.id] || {}, tagNames = Object.keys(tg).filter(k => k !== 'farm' && tg[k] > 0), tagged = [];
        const tagShare = Math.min(RS ? RS.tagsMax : 0, tagNames.reduce((a, k) => a + tg[k], 0)), nTag = tagNames.length ? Math.max(tagNames.length, Math.round(St*tagShare)) : 0;
        tagNames.forEach((k, i) => tagged.push(...greedy(tagCands(zi, k).filter(c => !tagged.some(x => x.key === c.key)), Math.floor(nTag/tagNames.length) + (i < nTag % tagNames.length ? 1 : 0))));
        tagged.forEach(c => tagTally.set(c.key, (tagTally.get(c.key) || 0) + 1));
        const herd = c => tg.farm && RS.herd.has(c.fam.rep.name);
        for (const c of pool) if (herd(c)) c.s *= RS.herdPick;
        let picked = greedy(pool, Math.min(tagged.length ? Math.max(S_MIN.grass, St - tagged.length) : St, pool.length));
        const stay = RS && RS.keep && ((RS.keep[z.id] || {})[m] || new Set());
        if (stay){                                // restored map: everyone who stays, then a few new ones
          const old = cand.filter(c => stay.has(c.fam.rep.name)), room = Math.max(0, S_CAP[methodKey] - old.length - tagged.length);
          old.forEach(c => { const R = (RS.paid[z.id] || {})[c.fam.rep.name]; if (R != null){ c.s *= R/c.R; c.R = R; } c.adj = c.s; });
          const fresh = greedy(pool.filter(c => !stay.has(c.fam.rep.name)), Math.min(room, m === 'grass' ? RS.add[z.id] : 1));
          fresh.forEach(c => { c.adj *= competition(c, old, fresh.length); });      // picked as it fits, ranked by what the residents leave it
          picked = [...old, ...fresh];
        }
        const held = (RS && RS.held && (RS.held[z.id] || {})[m] || []).map(n => famOfName.get(n));   // brought back so the table is no smaller than before
        let apexSeen = false;
        picked = picked.filter(c => { if (c.fam.rep.role !== 'apex') return true; if (apexSeen) return false; apexSeen = true; return true; });
        picked.sort((a, b) => b.adj - a.adj);
        for (const t of zTimes){
        // this time of day: same community; abundance × day/night factor; species far off their active time drop out
        const withMod = picked.filter(c => dFac(c.fam.rep, t) >= SET.offTime)
          .map(c => ({ ...c, D:dFac(c.fam.rep, t), apex:c.fam.rep.role === 'apex', mod:Math.pow(SET.T, c.fam.rep.level || 0)*(c.mPrey || 1)*dFac(c.fam.rep, t) }));
        // re-rank after the food-chain modifiers so shares follow rank
        const fin = (list, alpha, cap) => {
          const sh = shares(list, stay ? Math.min(alpha, RS.keepAlpha) : alpha, cap, !!stay);
          return sh.sort((a, b) => b.share - a.share);
        };
        if (tg.farm) withMod.forEach(c => { if (herd(c)) c.mod *= RS.herdShare; });
        const back = held.filter(j => dFac(fams[j].rep, t) >= SET.offTime && !withMod.some(c => c.j === j)).map(j => ({ key:fams[j].id, j, fam:fams[j], H:Math.max(fit[zi][j], fitW[zi][j]), D:dFac(fams[j].rep, t), R:1, B:1, s:0, adj:0, mod:1e-6 }));
        if (m !== 'fish'){
          let sel = withMod.length ? fin(withMod, m === 'grass' ? alphaGrass : SET.otherAlpha, m === 'grass' ? SET.grassTopCap : null) : [];
          const tagNow = tagged.filter(c => dFac(c.fam.rep, t) >= SET.offTime).map(c => ({ ...c, D:dFac(c.fam.rep, t), mod:Math.pow(SET.T, c.fam.rep.level || 0)*dFac(c.fam.rep, t) }));
          const slice = (part, share) => { const k = sel.length ? share : 1; sel = [...sel.map(c => ({ ...c, share:c.share*(1 - k) })), ...part.map(c => ({ ...c, share:c.share*k }))]; };
          if (tagNow.length) slice(shares(tagNow, SET.otherAlpha, null), tagShare);
          const late = back.filter(c => !sel.some(x => x.key === c.key));
          if (late.length) slice(late.map(c => ({ ...c, share:1/late.length })), SET.floorShare*late.length);
          if (!sel.length) continue;
          const fitted = (stay ? fairSlots : fitSlots)(sel, SLOTS[m], rnd);
          (tables[m] = tables[m] || {})[t] = fitted.slots.map(c => c.fam);
          zoneLog.tables[`${m} ${t}`] = logTable(sel, fitted, St, cand, rejected, SLOTS[m]);
          sel.forEach(c => { if (!c.tag) zoneFams.add(c.key); });
        } else {
          // nested rods (decided): fish pool ordered by pioneer–mature; Old ⊂ Good ⊂ Super
          withMod.push(...back);
          if (!withMod.length) continue;
          const byPm = withMod.slice().sort((a, b) => a.fam.rep.pm - b.fam.rep.pm || a.key - b.key);
          const rods = {};
          let prev = [];
          for (const rod of ['oldRod', 'goodRod', 'superRod']){
            const n = Math.max(1, Math.min(sTarget(rod, P.P), byPm.length));
            // nested: keep every species of the weaker rod, then add the next by pioneer–mature order (Super: by score)
            const pool = rod === 'superRod' ? byPm.slice().sort((a, b) => b.adj - a.adj) : byPm.slice(0, n);
            const members = [...prev, ...pool.filter(c => !prev.includes(c))].slice(0, Math.max(prev.length, rod === 'superRod' ? S_CAP[rod] : n));
            prev = members;
            const sel = fin(members, SET.otherAlpha, null);
            const fitted = (stay ? fairSlots : fitSlots)(sel, SLOTS[rod], rnd);
            rods[rod] = fitted.slots.map(c => c.fam);
            zoneLog.tables[`${rod} ${t}`] = logTable(sel, fitted, n, cand, rejected, SLOTS[rod]);
          }
          (tables.fish = tables.fish || {})[t] = [...rods.oldRod, ...rods.goodRod, ...rods.superRod];
          withMod.forEach(c => zoneFams.add(c.key));
        }
        }
      }
    }
    zoneLog.predatorPreyShares = Object.fromEntries(predInfo);
    if (dg){                                      // one appearance per dungeon, counted after its last floor
      zoneLog.dungeon = { ...z.dungeon, darkness:P.dark, castSize:cast.set.size, castWanted:cast.wanted, eligible:cast.eligible };
      const k = z.ownerId; if (!dgFams.has(k)) dgFams.set(k, new Set()); zoneFams.forEach(f => dgFams.get(k).add(f));
      const next = order[order.indexOf(zi) + 1];
      if (next == null || zones[next].ownerId !== k){ dgFams.get(k).forEach(f => appearD.set(f, (appearD.get(f) || 0) + 1)); }
    } else zoneFams.forEach(k => appear.set(k, (appear.get(k) || 0) + 1));
    if (RS && !dg){
      new Set(Object.values(tables).flatMap(byT => Object.values(byT).flat().map(f => f.rep.name))).forEach(n => onMaps.set(n, (onMaps.get(n) || 0) + 1));
      for (const n of (RS.claims || {})[z.id] || []) claimed.set(n, claimed.get(n) - 1);
    }
    out[zi] = { zone:z, tables, log:zoneLog };
  }
  const done = finish(out, fams, profiles, zoneRes);
  if (RS) done.fit = { land:fit, water:fitW, zone:new Map(zones.map((z, i) => [z.id, i])), family:famOfName };
  return done;
}

function logTable(sel, fitted, St, cand, rejected, rates){
  return {
    targetSpecies:St, chosen:sel.map(c => ({ name:c.fam.rep.name, share:r3(c.share), slotsPct:fitted.realized[c.key],
      habitat:r3(c.H), timeOfDay:r3(c.D), repeat:r3(c.R), apexFamily:c.B > 1 ? c.B : undefined, foodChain:r3(Math.pow(SET.T, c.fam.rep.level || 0)), prey:c.mPrey != null ? r3(c.mPrey) : undefined })),
    nextCandidates:cand.filter(c => !sel.some(s => s.key === c.key)).slice(0, 5).map(c => `${c.fam.rep.name} (${r3(c.s)})`),
    rejected:rejected.slice(0, 8),
  };
}

const mapConst = name => 'MAP_' + name.normalize('NFKD').replace(/[^\w\s-–]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '').toUpperCase();
const labelOf = name => 'g' + name.normalize('NFKD').replace(/[^A-Za-z0-9]+/g, ' ').trim().split(' ').map(w => /^\d/.test(w) ? '_' + w : w[0].toUpperCase() + w.slice(1)).join('');

const MON_KEYS = { grass:'land_mons', surf:'water_mons', rockSmash:'rock_smash_mons', fish:'fishing_mons' };

function finish(out, fams, profiles, zoneRes){
  const dangers = zoneDangers(zoneRes), progression = {};
  const encounters = [], used = new Map(), empty = [];
  for (const o of out){
    if (!o) continue;
    const z = o.zone, label = labelOf(z.name), night = z.dungeon && z.dungeon.nightOnly, unlocks = {}, families = new Set();
    for (const t0 of TIMES){
      const t = night ? 'Night' : t0;     // Night-only dungeons: the Night table under every time label (no Morning fallback)
      const e = { map:mapConst(z.name), base_label:`${label}_${t0}` };
      const mons = list => list.map(f => ({ min_level:PLACEHOLDER_LEVEL, max_level:PLACEHOLDER_LEVEL, species:f.rep.constant }));
      if (o.tables.grass && o.tables.grass[t]) e.land_mons = { encounter_rate:RATE.land_mons, mons:mons(o.tables.grass[t]) };
      if (o.tables.surf && o.tables.surf[t]) e.water_mons = { encounter_rate:RATE.water_mons, mons:mons(o.tables.surf[t]) };
      if (o.tables.rockSmash && o.tables.rockSmash[t]) e.rock_smash_mons = { encounter_rate:RATE.rock_smash_mons, mons:mons(o.tables.rockSmash[t]) };
      if (o.tables.fish && o.tables.fish[t]) e.fishing_mons = { encounter_rate:RATE.fishing_mons, mons:mons(o.tables.fish[t]) };
      for (const [m, k] of Object.entries(MON_KEYS)) if (e[k]){
        const names = o.tables[m][t].map(f => f.rep.name);
        (unlocks[t0] ||= {})[k] = unlockBadges(names, m); names.forEach(n => families.add(n));
      }
      if (Object.keys(e).length > 2) encounters.push(e); else if (t0 === 'Day') empty.push(z.name);
      for (const k of ['land_mons', 'water_mons', 'rock_smash_mons', 'fishing_mons']) if (e[k]) e[k].mons.forEach(m => used.set(m.species, (used.get(m.species) || 0) + 1));
    }
    if (families.size){
      const d = dangers[z.id].danger, [floor] = zoneLevelRange(d);
      progression[mapConst(z.name)] = { floor, top_offset:topOffset(d), unlocks, evolutions:zoneEvolutions(profiles, families, z) };
    }
  }
  const json = { wild_encounter_groups:[{ label:'gWildMonHeaders', for_maps:true, fields:[
    { type:'land_mons', encounter_rates:SLOTS.grass },
    { type:'water_mons', encounter_rates:SLOTS.surf },
    { type:'rock_smash_mons', encounter_rates:SLOTS.rockSmash },
    { type:'fishing_mons', encounter_rates:[...SLOTS.oldRod, ...SLOTS.goodRod, ...SLOTS.superRod], groups:{ old_rod:[0,1], good_rod:[2,3,4], super_rod:[5,6,7,8,9] } }],
    encounters }], zone_progression:progression };
  // regional dex = every species of the families placed (later stages arrive through evolution)
  const famOfConst = new Map(fams.map(f => [f.rep.constant, f]));
  const dexSet = new Set(); for (const c of used.keys()){ const f = famOfConst.get(c); if (f) f.members.forEach(d => dexSet.add(d)); }
  const dex = dexSet.size;
  const summary = { version:VERSION, zones:out.filter(Boolean).length, tables:encounters.length, familiesUsed:used.size, regionalDexSpecies:dex,
    regionalDexCheck:dex >= 150 ? 'ok (150 or more)' : `under 150 (${dex})`,
    zonesWithoutTables:empty, settings:SET, notes:[
      'Families, not species: each family is listed by its basic stage (babies included); later stages come with the evolution ramp.',
      `Levels are a placeholder (${PLACEHOLDER_LEVEL}); the game sets the real ones from zone_progression and the badges.`,
      'Richness pressures are stand-ins (sea around the square, Köppen class, land cover diversity).',
      'No GBIF climate preferences yet (profiles v1). Encounter rates are vanilla defaults.'] };
  summary.dungeonFloors = out.filter(o => o && o.zone.dungeon).length;
  return { json, summary, zones:out.filter(Boolean).map(o => ({ id:o.zone.id, name:o.zone.name, map:mapConst(o.zone.name), kind:o.zone.kind,
    ownerId:o.zone.ownerId, dungeon:o.zone.dungeon || undefined,
    tables:Object.fromEntries(Object.entries(o.tables).map(([m, byT]) => [m, Object.fromEntries(Object.entries(byT).map(([t, l]) => [t, l.map(f => f.rep.name)]))])),
    log:o.log })) };
}

/* ===== Levels and evolved forms by badges (decided 2026-12-08) =====
   Badges widen each table's level range: the floor stays, the top follows a badge cap (the next gym's ace level; Elite
   Four after 8 badges; 68 after becoming Champion), and levels are spread evenly over the range, so low levels thin out.
   Each zone's danger score (harshness + remoteness, option D) raises both its permanent floor (Lv 2–10) and its top
   (ace − 6 for gentle lowlands up to ace − 1 for rugged wilderness). Evolved forms come from the level roll: the chance
   of being past an evolution at level L is clamp((L − T)/10, 0, 1) (decided ramp; non-level evolutions use the virtual
   thresholds in the profiles). All numbers below except the aces, the 68 and the −6…−1 / 2…10 ranges are placeholders. */
const LEVELS = {
  aces:[15, 19, 24, 29, 31, 33, 42, 46], eliteFour:58, champion:68,   // Emerald gym aces; Elite Four ~55–58; Champion 68 (owner)
  floor:[2, 10], topOffset:[-6, -1],                                    // owner
  harsh:{ peak:1, mountain:0.7, hill:0.3, polar:0.4, desert:0.25, subarctic:0.15 },   // placeholders
  wHarsh:0.4, wRemote:0.6, curve:1.5,                                   // owner, 2026-12-09
  relativeHarsh:true,                     // owner 2026-12-09: terrain harshness relative to the region's roughest square
  remoteKm:'auto', remoteFallbackKm:25,   // 'auto' (owner): half the mean distance from each town to its nearest other town
  depthStep:0.1,                          // placeholder: each dungeon floor down adds this to the danger score
};
function badgeCap(badges){                    // badges = { gyms:[8 booleans], champion:bool }
  if (badges && badges.champion) return LEVELS.champion;
  const n = badges && badges.gyms ? badges.gyms.filter(Boolean).length : 0;
  return n >= 8 ? LEVELS.eliteFour : LEVELS.aces[n];
}
function zoneHarshness(z){
  const t = z.terrain || {}, H = LEVELS.harsh;
  let h = (t.peak || 0)*H.peak + (t.mountain || 0)*H.mountain + (t.hill || 0)*H.hill;
  for (const [k, w] of (z.climate && z.climate.mix) || []){
    if (/^E/.test(k)) h += w*H.polar; else if (/^BW/.test(k)) h += w*H.desert; else if (/^D.[cd]$/.test(k)) h += w*H.subarctic;
  }
  return Math.min(1, h);
}
/* Distance (km) at which a square counts as fully remote. 'auto': half the mean distance from each town to its nearest
   other town (squares of one town count as one place), so a square midway between neighbouring towns is fully remote. */
function remoteScaleKm(zoneRes){
  if (LEVELS.remoteKm !== 'auto') return LEVELS.remoteKm;
  const kps = zoneRes.kmPerSquare || 1, byTown = new Map();
  for (const z of zoneRes.zones || []) if (z.kind === 'town' && z.square){
    const k = z.ownerId != null ? z.ownerId : z.owner; if (!byTown.has(k)) byTown.set(k, []); byTown.get(k).push(z.square);
  }
  const towns = [...byTown.values()];
  if (towns.length < 2) return LEVELS.remoteFallbackKm;
  let sum = 0;
  for (const a of towns){
    let best = Infinity;
    for (const b of towns) if (b !== a) for (const p of a) for (const q of b) best = Math.min(best, Math.hypot(p.x - q.x, p.y - q.y));
    sum += best;
  }
  return Math.max(kps, sum/towns.length*kps/2);           // never less than one square
}
function zoneDangers(zoneRes){                // id -> { danger, harsh, remote, kmToTown, remoteKm }
  const kps = zoneRes.kmPerSquare || 1, zs = zoneRes.zones || [], scale = remoteScaleKm(zoneRes);
  const raw = new Map(zs.map(z => [z.id, zoneHarshness(z)]));
  const maxH = Math.max(0, ...zs.filter(z => !z.dungeon).map(z => raw.get(z.id))), hk = LEVELS.relativeHarsh && maxH > 0 ? 1/maxH : 1;   // roughest square = 1
  const towns = zs.filter(z => z.kind === 'town' && z.square).map(z => z.square);
  const out = {};
  for (const z of zs){
    let d = Infinity;
    if (z.square) for (const t of towns) d = Math.min(d, Math.hypot(t.x - z.square.x, t.y - z.square.y));
    const km = Number.isFinite(d) ? d*kps : scale;
    const harsh = raw.get(z.id)*hk, remote = Math.min(1, km/scale);
    const depth = z.dungeon ? LEVELS.depthStep*z.dungeon.floor : 0;
    out[z.id] = { danger:Math.min(1, Math.pow(LEVELS.wHarsh*harsh + LEVELS.wRemote*remote, LEVELS.curve) + depth), harsh, remote, depth, kmToTown:+km.toFixed(1), remoteKm:+scale.toFixed(1) };
  }
  return out;
}
const topOffset = danger => Math.round(LEVELS.topOffset[0] + (LEVELS.topOffset[1] - LEVELS.topOffset[0])*danger);
function zoneLevelRange(danger, badges){
  const floor = Math.round(LEVELS.floor[0] + (LEVELS.floor[1] - LEVELS.floor[0])*danger);
  const top = badgeCap(badges) + topOffset(danger);
  return [floor, Math.max(floor, top)];
}
const ramp = (L, T) => Math.max(0, Math.min(1, (L - T)/10));
/* One family's evolutions in a zone: { rep, evolve(p, t) }, or null for an unknown name. evolve gives null for a stage
   that doesn't evolve, else { level: where its ramp starts, to: [[child, fraction of the evolving mass], …] }. */
function familyTree(profiles, repName, zone){
  const sp = profiles.species || profiles, rep = sp.find(p => p.name === repName);
  if (!rep) return null;
  const fam = sp.filter(p => p.family === rep.family), kids = new Map();
  for (const p of fam) if (p.evolvesFrom && fam.some(q => q.dex === p.evolvesFrom)){
    if (!kids.has(p.evolvesFrom)) kids.set(p.evolvesFrom, []); kids.get(p.evolvesFrom).push(p);
  }
  // Branched evolutions (owner, 2026-12-11): branches split by an individual's traits (gender, personality, stats)
  // share evenly; otherwise each branch's share follows its own fit to the zone (habitat × climate, like the wild
  // tables), branches below BRANCH_CUTOFF of the best branch's fit drop out, and branches tied to a time of day
  // (Espeon by day, Umbreon at night) appear only at those times. Single evolutions are unchanged.
  const fitCache = new Map();
  const fitOf = c => {
    if (!zone) return 1;
    if (!fitCache.has(c.dex)){
      let h = Math.max(habitatFit(c, zone), habitatFit(c, zone, true));
      if (!Object.keys(c.habitat || {}).length) h = 1;
      const zc = zone.climateWC, cl = c.climate;
      const k = cl && zc && zc.annualMeanTempC != null && zc.annualPrecipMm != null
        ? 1 - Math.min(1, cl.ev || 0) + Math.min(1, cl.ev || 0)*memberClimateFit(cl, zc) : 1;
      fitCache.set(c.dex, h*k);
    }
    return fitCache.get(c.dex);
  };
  const split = (ch0, t) => {                 // child -> fraction of the evolving mass, at time of day t
    // Regional-form branches (owner, 2026-12-15): a species and its regional form (Weezing / Galarian Weezing,
    // Sliggoo / Hisuian Sliggoo) never live side by side, the same rule as regional families in the wild tables.
    // Per zone only the better fit evolves on; a tie (e.g. no zone climate) keeps the usual form.
    const base = c => c.name.replace(/-(alola|galar|hisui|paldea)(-.*)?$/, ''), best = new Map();
    for (const c of ch0){ const b = base(c), o = best.get(b);
      if (!o || fitOf(c) > fitOf(o) || (fitOf(c) === fitOf(o) && !c.form && o.form)) best.set(b, c); }
    const ch = ch0.filter(c => best.get(base(c)) === c);
    if (ch.length < 2) return ch.filter(c => !(TIME_SINGLE.has(c.name) && !c.evo.times.includes(t))).map(c => [c, 1]);
    if (ch.some(c => c.evo && c.evo.individual)) return ch.map(c => [c, 1/ch.length]);
    const live = ch.filter(c => !(c.evo && c.evo.times) || c.evo.times.includes(t));
    if (!live.length) return ch.map(c => [c, 1/ch.length]);
    const f = live.map(c => fitOf(c)), top = Math.max(...f);
    if (!(top > 0)) return live.map(c => [c, 1/live.length]);
    const w = f.map(x => x >= SET.branchCutoff*top ? x : 0), sum = w.reduce((a, b) => a + b, 0);
    return live.map((c, i) => [c, w[i]/sum]);
  };
  const evolve = (p, t) => {
    const ch = kids.get(p.dex);
    return ch ? { level:ch[0].evo && ch[0].evo.level ? ch[0].evo.level : 30, to:split(ch, t) } : null;
  };
  return { rep, evolve };
}
/* Stages of one family at a level range: [{ name, dex, share (of the family's encounters), min, max }].
   Only stages with a share > 0 are returned. */
function familyStages(profiles, repName, range, zone){
  const tree = familyTree(profiles, repName, zone);
  if (!tree) return [{ name:repName, dex:null, share:1, min:range[0], max:range[1] }];
  const acc = new Map();                      // dex -> { share, byTime, min, max }
  const levels = []; for (let L = range[0]; L <= range[1]; L++) levels.push(L);
  const walk = (p, L, w, t) => {              // probability mass w at level L sits at stage p or flows on to its children
    const e = tree.evolve(p, t);
    let stay = w;
    if (e){
      const on = e.to.length ? w*ramp(L, e.level) : 0;
      stay = w - on;
      if (on > 0) for (const [c, fr] of e.to) if (fr > 0) walk(c, L, on*fr, t);
    }
    if (stay > 1e-9){
      const a = acc.get(p.dex) || { p, share:0, byTime:{}, min:Infinity, max:-Infinity };
      a.byTime[t] = (a.byTime[t] || 0) + stay/levels.length; a.share += stay/levels.length/TIMES.length;
      a.min = Math.min(a.min, L); a.max = Math.max(a.max, L); acc.set(p.dex, a);
    }
  };
  for (const t of TIMES) for (const L of levels) walk(tree.rep, L, 1, t);
  return [...acc.values()].filter(a => a.share > 0.0005).sort((a, b) => a.p.dex - b.p.dex)
    .map(a => {
      const o = { name:a.p.name, dex:a.p.dex, share:+a.share.toFixed(4), min:a.min, max:a.max };
      const bt = TIMES.map(t => +(a.byTime[t] || 0).toFixed(4));
      if (bt.some(v => Math.abs(v - o.share) > 0.0005)) o.byTime = Object.fromEntries(TIMES.map((t, i) => [t, bt[i]]));
      return o;
    });
}
/* Single (unbranched) evolutions held to the game's time-of-day condition (owner, 2026-12-11: where the Pokédex
   gives at least moderate evidence or the real organism agrees). Others with a condition appear at all times
   (Chansey, Chimecho; Lucario, whose entries contradict a day-only rule). Later generations: Gumshoos, Frosmoth. */
const TIME_SINGLE = new Set(['weavile', 'gliscor', 'roselia', 'gumshoos', 'frosmoth']);
/* A stage's share of its family's encounters in one time-of-day table. */
const stageShare = (s, t) => s.byTime && t in s.byTime ? s.byTime[t] : s.share;
/* Every zone's level range and, per family in its tables, the stages a player meets at this badge state. */
function levelPlan(profiles, zoneRes, genRes, badges){
  const dang = zoneDangers(zoneRes), out = {}, zById = new Map((zoneRes.zones || []).map(z => [z.id, z]));
  for (const z of genRes.zones){
    const dz = dang[z.id] || { danger:0 }, range = zoneLevelRange(dz.danger, badges), stages = {}, zp = zById.get(z.id);
    for (const byT of Object.values(z.tables || {})) for (const list of Object.values(byT || {}))
      for (const n of list || []) if (!stages[n]) stages[n] = familyStages(profiles, n, range, zp);
    out[z.id] = { ...dz, range, stages };
  }
  return { cap:badgeCap(badges), remoteKm:+remoteScaleKm(zoneRes).toFixed(1), zones:out };
}

/* ===== The same model as data for the game (C2) =====
   The game rolls levels, unlocks and evolutions itself (engine/regionBlock, src/wild_zone.c); this is all it needs per map. */
const UNLOCK = { start:0.5, badges:8 };       // share of a table's species open before the first badge; all are open at badges
/* Per slot, the badge count its species needs: the most common species of the table are open from the start, the others come
   one by one, rarest last. The most common species of each rod is always open, so no rod is ever empty. */
function unlockBadges(names, method){
  const order = tableShares(names, method).map(([n]) => n), open = Math.ceil(order.length*UNLOCK.start), late = order.length - open;
  const at = new Map(order.map((n, i) => [n, i < open ? 0 : Math.ceil(UNLOCK.badges*(i - open + 1)/late)]));
  if (method === 'fish') for (const first of [0, 2, 5]) at.set(names[first], 0);   // each rod's first slot is its most common
  return names.map(n => at.get(n));
}
/* Six profiles have no engine constant (Mothim, Vivillon, Flabébé's line, Minior); the engine has their plain names. */
const constantOf = p => p.constant || 'SPECIES_' + p.name.toUpperCase().replace(/\W+/g, '_');
/* Every evolution the families can make in this zone: [{ from, to, level, shares: per time of day, 0–255 }]. */
function zoneEvolutions(profiles, names, zone){
  const out = [], done = new Set();
  const walk = (tree, p) => {
    if (done.has(p.dex)) return;
    done.add(p.dex);
    const by = new Map();
    let level = 0;
    TIMES.forEach((t, i) => { const e = tree.evolve(p, t); if (e){ level = e.level; for (const [c, fr] of e.to) if (fr > 0){
      if (!by.has(c)) by.set(c, TIMES.map(() => 0));
      by.get(c)[i] = Math.max(1, Math.round(fr*255)); } } });
    for (const [c, shares] of by){ out.push({ from:constantOf(p), to:constantOf(c), level, shares }); walk(tree, c); }
  };
  for (const n of names){ const tree = familyTree(profiles, n, zone); if (tree) walk(tree, tree.rep); }
  return out;
}

/* Shares by species name in a slot list (for previews). */
function tableShares(names, method){
  const rates = method === 'fish' ? [...SLOTS.oldRod, ...SLOTS.goodRod, ...SLOTS.superRod].map((r, i) => i < 2 ? r/3 : i < 5 ? r/3 : r/3) : SLOTS[method];
  const m = new Map(); names.forEach((n, i) => m.set(n, (m.get(n) || 0) + rates[i]));
  const tot = [...m.values()].reduce((a, b) => a + b, 0);
  return [...m.entries()].map(([n, v]) => [n, v/tot]).sort((a, b) => b[1] - a[1]);
}

const api = { VERSION, TIMES, SLOTS, SET, LEVELS, DUNGEON, dungeonFit, dungeonGroup, badgeCap, remoteScaleKm, zoneDangers, zoneLevelRange, familyStages, UNLOCK, unlockBadges, zoneEvolutions, stageShare, levelPlan, METHOD_OVERRIDES, APEX_FAMILY_BOOST, methodsOf, buildFamilies, habitatFit, axisFit, familyClimateFit, familySeaFit, fitDetail, dielFactor, pressures, climateSupport, competition, generate, tableShares, mapConst, labelOf };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.EncounterGen = api;
})(typeof self !== 'undefined' ? self : this);
