/* Encounter validation harness (E1; metrics from the 2026-12-14 encounters handoff §5.1 and Stage 8 of
   docs/decisions/encounters.md).

   Runs EncounterGen.generate on an exported zone file (regionMapForge-zones/1, optionally with climate from
   tools/zones/add_climate.py) or on a synthetic case, and reports per region:
     regional dex size (150–500), S / top share / Pielou's J per method and time, empty tables, repeat rates,
     type coverage overall and by danger tier, pioneer/mature and generalist/specialist mix, day/night turnover,
     climate mismatch rates, families and forms placed, alpha/gamma/Whittaker beta.

   Usage:
     node encounters/validate.js data/profiles/Cascade_zones.json [more zone files] [--seed 1] [--out dir]
     node encounters/validate.js --synthetic [--seed 1] [--out dir]
   Writes <out>/<region>_seed<seed>.json and .md (default out: encounters/validation/). Prints the Markdown report.

   The harness only measures. It never changes a setting, so calibration (E2) can compare runs on the same seed.
   Proxies are labelled in the report: "progression" is the zone danger tier until the story order exists (owner,
   2026-12-15). Generalist/specialist is reported as habitat breadth and climate breadth side by side.
   Battle roles are out of scope (owner, 2026-12-15). */
'use strict';
const fs = require('fs'), path = require('path');
const EG = require('./encounterGen.js');

const TIMES = EG.TIMES;
const TYPES = ['Normal', 'Fire', 'Water', 'Grass', 'Electric', 'Ice', 'Fighting', 'Poison', 'Ground', 'Flying',
               'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy'];
// fishing is one 10-slot table in the generator: Old Rod slots 0–1, Good Rod 2–4, Super Rod 5–9 (encounterGen finish())
const ROD_SLICES = { oldRod:[0, 2], goodRod:[2, 5], superRod:[5, 10] };
const METHODS = ['grass', 'surf', 'rockSmash', 'oldRod', 'goodRod', 'superRod'];
const DEX_RANGE = [150, 500];            // decided (Stage 8)
/* Working M2 targets (owner, 2026-12-17). Extreme climates get a lower grass floor (owner, 2026-12-17): a region
   counts as extreme when its median zone climate support (EncounterGen.climateSupport) is below EXTREME_SUPPORT.
   EXTREME_SUPPORT 0.1 is Claude's placeholder; floor 4 (owner, 2026-12-17). */
const TARGETS = { grassSMedian:[5, 9], grassSMedianExtreme:[4, 9], grassTopShareMax:0.45, grassJMin:0.7, repeatMaxShare:0.25,
                  typesAsMet:18, wetterThanP90Max:0.10 };
const EXTREME_SUPPORT = 0.1;
const FORM_ID_MIN = 10000;               // form families use the form's PokeAPI id (handoff §6)

const r3 = v => v == null || Number.isNaN(v) ? null : Math.round(v*1000)/1000;
const median = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m])/2; };
const mean = a => a.length ? a.reduce((x, y) => x + y, 0)/a.length : null;
const spread = a => ({ n:a.length, min:r3(a.length ? Math.min(...a) : null), median:r3(median(a)), mean:r3(mean(a)), max:r3(a.length ? Math.max(...a) : null) });

/* ===== Metric functions (pure; tested in testValidate.js) ===== */

/* Shares by family from a slot list and its slot rates: [[name, share], …], largest first. */
function slotShares(names, rates){
  const m = new Map(); let tot = 0;
  names.forEach((n, i) => { m.set(n, (m.get(n) || 0) + rates[i]); tot += rates[i]; });
  return [...m.entries()].map(([n, v]) => [n, v/tot]).sort((a, b) => b[1] - a[1]);
}
/* Shannon H (natural log) and Pielou's J = H / ln S. J is undefined for S = 1 (null). */
function shannon(shares){ return -shares.reduce((a, p) => a + (p > 0 ? p*Math.log(p) : 0), 0); }
function pielou(shares){ const S = shares.filter(p => p > 0).length; return S > 1 ? shannon(shares)/Math.log(S) : null; }
function simpson(shares){ return 1 - shares.reduce((a, p) => a + p*p, 0); }
/* Jaccard dissimilarity of two sets (0 = same, 1 = nothing shared). Two empty sets → null. */
function jaccardDist(a, b){
  const A = new Set(a), B = new Set(b); if (!A.size && !B.size) return null;
  let inter = 0; for (const x of A) if (B.has(x)) inter++;
  return 1 - inter/(A.size + B.size - inter);
}
/* Generalist/specialist (owner, 2026-12-15: habitat and climate side by side, never merged).
   Habitat breadth: number of habitat labels weighted at least 0.1 (1 specialist, 2 middle, 3+ generalist).
   Climate breadth: the organism's interquartile ranges of annual mean temperature (°C) and of annual rainfall
   (log10 mm), from GBIF sightings; families without an organism have none. */
const HAB_MIN_WEIGHT = 0.1;
function habitatCount(weights){ return Object.entries(weights || {}).filter(([k, v]) => k !== 'Rare' && v >= HAB_MIN_WEIGHT).length; }
function habitatClass(n){ return n <= 0 ? null : n === 1 ? 'specialist' : n === 2 ? 'middle' : 'generalist'; }
function climateBreadth(cl){
  if (!cl || !cl.heat || !cl.moist) return null;
  const lg = v => Math.log10(Math.max(v, 0) + 1);
  return { heatIqrC:cl.heat[3] - cl.heat[1], rainIqrLog:lg(cl.moist[3]) - lg(cl.moist[1]) };
}
/* Terciles of a list (for climate classes, measured on the whole roster so regions compare on one scale). */
function terciles(a){ const s = a.filter(v => v != null).sort((x, y) => x - y); return s.length ? [s[Math.floor(s.length/3)], s[Math.floor(2*s.length/3)]] : null; }
const tercClass = (v, t) => v == null || !t ? null : v < t[0] ? 'narrow' : v > t[1] ? 'wide' : 'middle';
/* Per-method slot lists of one exported zone for one time: { method: [names] }, fishing split into rods. */
function zoneLists(z, t){
  const out = {}, tb = z.tables || {};
  for (const m of ['grass', 'surf', 'rockSmash']) if (tb[m] && tb[m][t]) out[m] = tb[m][t];
  if (tb.fish && tb.fish[t]) for (const [rod, [a, b]] of Object.entries(ROD_SLICES)) out[rod] = tb.fish[t].slice(a, b);
  return out;
}
const ratesOf = m => EG.SLOTS[m];

/* ===== Region report ===== */

function validateRegion(profiles, zoneRes, opt = {}){
  const seed = opt.seed ?? 1;
  const gen = EG.generate(profiles, zoneRes, { seed, ...(opt.genOpt || {}) });
  const fams = EG.buildFamilies(profiles), famByName = new Map(fams.map(f => [f.rep.name, f]));
  const zById = new Map(zoneRes.zones.map(z => [z.id, z]));
  const gz = gen.zones.filter(z => !z.dungeon);   // dungeons are Dungeons and Safari's; outdoor zones only
  const nZ = gz.length;

  // --- tables: S, top share, J per method × time; empty tables
  const tableStats = Object.fromEntries(METHODS.map(m => [m, { S:[], top:[], J:[], tables:0 }]));
  const byTime = Object.fromEntries(TIMES.map(t => [t, Object.fromEntries(METHODS.map(m => [m, []]))]));
  const empty = [];
  const zoneFams = new Map();                       // zone id → Set of family names (any method, any time)
  const famWater = new Map();                       // zone id → Set of family names on surf/fish tables
  for (const z of gz){
    const set = new Set(), wset = new Set();
    for (const t of TIMES){
      const lists = zoneLists(z, t);
      for (const [m, names] of Object.entries(lists)){
        const sh = slotShares(names, ratesOf(m)).map(([, v]) => v);
        tableStats[m].S.push(sh.length); tableStats[m].top.push(sh[0]); tableStats[m].tables++;
        const J = pielou(sh); if (J != null) tableStats[m].J.push(J);
        byTime[t][m].push(sh.length);
        names.forEach(n => { set.add(n); if (m !== 'grass' && m !== 'rockSmash') wset.add(n); });
      }
    }
    zoneFams.set(z.id, set); famWater.set(z.id, wset);
    const zp = zById.get(z.id), avail = (zp && zp.methods) || {};
    for (const m of ['grass', 'surf', 'rockSmash', 'fish'])
      if (avail[m] && !(z.tables && z.tables[m] && Object.keys(z.tables[m]).length)) empty.push({ zone:z.name, method:m });
  }
  const perMethod = Object.fromEntries(METHODS.map(m => { const s = tableStats[m];
    return [m, { tables:s.tables, species:spread(s.S), topShare:spread(s.top), pielouJ:spread(s.J) }]; }));
  const sByTime = Object.fromEntries(TIMES.map(t => [t, Object.fromEntries(METHODS.map(m => [m, r3(median(byTime[t][m]))]))]));

  // --- repeat rates, alpha/gamma/beta
  const zonesPer = new Map();
  for (const set of zoneFams.values()) for (const n of set) zonesPer.set(n, (zonesPer.get(n) || 0) + 1);
  const repeat = [...zonesPer.entries()].map(([n, c]) => ({ family:n, zones:c, share:r3(c/nZ) })).sort((a, b) => b.zones - a.zones);
  const alpha = [...zoneFams.values()].map(s => s.size).filter(v => v > 0);
  const gamma = zonesPer.size;
  const shares = repeat.map(r => r.share);

  // --- placed families, forms, regional dex
  const placed = [...zonesPer.keys()].map(n => famByName.get(n)).filter(Boolean);
  const forms = placed.filter(f => f.id >= FORM_ID_MIN);
  const dex = gen.summary.regionalDexSpecies;

  // --- types: basic stage (what the player meets) and whole family (with evolutions); by danger tier
  const typeSet = list => { const s = new Set(); list.forEach(t => s.add(t)); return s; };
  const basicTypes = typeSet(placed.flatMap(f => f.rep.types || []));
  const speciesByDex = new Map(profiles.species.map(p => [p.dex, p]));
  const famTypes = f => (f.members || []).flatMap(d => (speciesByDex.get(d) || {}).types || []);
  const familyTypes = typeSet(placed.flatMap(famTypes));
  const dang = EG.zoneDangers(zoneRes);
  const dz = gz.map(z => ({ z, d:(dang[z.id] || { danger:0 }).danger })).sort((a, b) => a.d - b.d);
  const tiers = ['low', 'mid', 'high'].map((name, k) => {
    const part = dz.slice(Math.floor(k*dz.length/3), Math.floor((k + 1)*dz.length/3));
    const names = new Set(); part.forEach(({ z }) => (zoneFams.get(z.id) || []).forEach(n => names.add(n)));
    const ts = typeSet([...names].flatMap(n => (famByName.get(n) || { rep:{} }).rep.types || []));
    return { tier:name, zones:part.length, danger:part.length ? [r3(part[0].d), r3(part[part.length - 1].d)] : null,
             families:names.size, types:ts.size, missing:TYPES.filter(t => !ts.has(t)) };
  });

  // --- pioneer/mature (pm: 0 pioneer … 1 mature, build_profiles_v0.py rank of growth, egg cycles, size, weight),
  //     generalist/specialist (Levins B_A over habitat labels), both by family and weighted by zones placed
  const pmBins = { pioneer:0, middle:0, mature:0 }, habBins = { specialist:0, middle:0, generalist:0, none:0 };
  const heatBins = { narrow:0, middle:0, wide:0, none:0 }, rainBins = { narrow:0, middle:0, wide:0, none:0 };
  const pmW = [], habW = [], heatW = [], rainW = [];
  const famClim = f => f.repClimate || (f.climates.length ? f.climates.reduce((a, b) => (b.ev || 0) > (a.ev || 0) ? b : a) : null);
  const rosterCB = fams.map(f => climateBreadth(famClim(f)));
  const heatT = terciles(rosterCB.map(c => c && c.heatIqrC)), rainT = terciles(rosterCB.map(c => c && c.rainIqrLog));
  const rep = (arr, v, w) => { for (let i = 0; i < w; i++) arr.push(v); };
  for (const f of placed){
    const w = zonesPer.get(f.rep.name), pm = f.rep.pm, hc = habitatCount(f.rep.habitat), cb = climateBreadth(famClim(f));
    if (pm != null){ pmBins[pm < 1/3 ? 'pioneer' : pm > 2/3 ? 'mature' : 'middle']++; rep(pmW, pm, w); }
    habBins[habitatClass(hc) || 'none']++; if (hc > 0) rep(habW, hc, w);
    heatBins[tercClass(cb && cb.heatIqrC, heatT) || 'none']++; rainBins[tercClass(cb && cb.rainIqrLog, rainT) || 'none']++;
    if (cb){ rep(heatW, cb.heatIqrC, w); rep(rainW, cb.rainIqrLog, w); }
  }

  // --- day/night turnover: Jaccard distance between Day and Night family sets, per zone and method
  const turn = { dayNight:[], morningDay:[], dayEvening:[] };
  for (const z of gz) for (const m of METHODS){
    const L = t => zoneLists(z, t)[m] || [];
    const pairs = [['dayNight', 'Day', 'Night'], ['morningDay', 'Morning', 'Day'], ['dayEvening', 'Day', 'Evening']];
    for (const [k, a, b] of pairs){ const d = jaccardDist(L(a), L(b)); if (d != null) turn[k].push(d); }
  }

  // --- climate mismatch: placed family × zone pairs against the basic stage's organism 10th–90th percentiles
  //     (the strongest member's when the basic stage has no organism; the generator's own rule)
  const clim = { pairs:0, wetter:0, drier:0, hotter:0, colder:0, zonesWithClimate:0 };
  const sea = { pairs:0, warmer:0, colder:0 };
  for (const z of gz){
    const zp = zById.get(z.id), zc = zp && zp.climateWC;
    if (zc && zc.annualMeanTempC != null){
      clim.zonesWithClimate++;
      for (const n of zoneFams.get(z.id)){
        const f = famByName.get(n); if (!f || !f.climates.length) continue;
        const cl = f.repClimate || f.climates.reduce((a, b) => (b.ev || 0) > (a.ev || 0) ? b : a);
        clim.pairs++;
        if (zc.annualMeanTempC > cl.heat[4]) clim.hotter++; else if (zc.annualMeanTempC < cl.heat[0]) clim.colder++;
        if (zc.annualPrecipMm != null){ if (zc.annualPrecipMm > cl.moist[4]) clim.wetter++; else if (zc.annualPrecipMm < cl.moist[0]) clim.drier++; }
      }
    }
    if (zp && zp.seaTempC != null) for (const n of famWater.get(z.id)){
      const f = famByName.get(n); if (!f || !f.seaTemps.length) continue;
      const st = f.repSea || f.seaTemps.reduce((a, b) => (b.ev || 0) > (a.ev || 0) ? b : a);
      sea.pairs++; if (zp.seaTempC > st.q[4]) sea.warmer++; else if (zp.seaTempC < st.q[0]) sea.colder++;
    }
  }
  const rate = (k, o) => o.pairs ? r3(o[k]/o.pairs) : null;

  // --- targets: climate support decides whether the extreme-climate grass floor applies
  const sup = gz.map(z => EG.climateSupport ? EG.climateSupport(zById.get(z.id) || {}, fams) : null).filter(v => v != null);
  const supMed = sup.length ? median(sup) : null, extreme = supMed != null && supMed < EXTREME_SUPPORT;
  const gS = perMethod.grass.species.median, gTop = perMethod.grass.topShare.median, gJ = perMethod.grass.pielouJ.median;
  const sRange = extreme ? TARGETS.grassSMedianExtreme : TARGETS.grassSMedian, wet = rate('wetter', clim);
  const chk = (name, value, ok, target) => ({ name, value, target, pass:value == null ? null : ok });
  const targets = { climateSupportMedian:r3(supMed), extremeClimate:extreme, checks:[
    chk('Regional dex', dex, dex >= DEX_RANGE[0] && dex <= DEX_RANGE[1], DEX_RANGE.join('–')),
    chk('Grass S median', gS, gS >= sRange[0] && gS <= sRange[1], sRange.join('–') + (extreme ? ' (extreme climate)' : '')),
    chk('Grass top share median', gTop, gTop <= TARGETS.grassTopShareMax, '≤ ' + TARGETS.grassTopShareMax),
    chk('Grass Pielou J median', gJ, gJ >= TARGETS.grassJMin, '≥ ' + TARGETS.grassJMin),
    chk('Most widespread family', repeat.length ? repeat[0].share : null, repeat.length ? repeat[0].share <= TARGETS.repeatMaxShare : null, '≤ ' + TARGETS.repeatMaxShare),
    chk('Types as met', basicTypes.size, basicTypes.size >= TARGETS.typesAsMet, String(TARGETS.typesAsMet)),
    chk('Wetter than p90', wet, wet <= TARGETS.wetterThanP90Max, '≤ ' + TARGETS.wetterThanP90Max),
  ] };

  return {
    region:zoneRes.regionName || opt.name || 'Region', seed, generator:EG.VERSION, zoneFile:opt.file || null,
    targets,
    zones:{ outdoor:nZ, withTables:alpha.length, dungeonFloors:gen.zones.length - nZ },
    regionalDex:{ species:dex, range:DEX_RANGE, ok:dex >= DEX_RANGE[0] && dex <= DEX_RANGE[1] },
    placed:{ families:placed.length, forms:forms.length, formList:forms.map(f => ({ family:f.rep.name, zoneShare:r3(zonesPer.get(f.rep.name)/nZ) })).sort((a, b) => b.zoneShare - a.zoneShare) },
    diversity:{ alphaFamiliesPerZone:spread(alpha), gamma, whittakerBeta:r3(alpha.length ? gamma/mean(alpha) : null) },
    perMethod, medianSpeciesByTime:sByTime,
    emptyTables:{ count:empty.length, list:empty, zonesWithoutTables:gen.summary.zonesWithoutTables },
    repeat:{ zoneShare:spread(shares), over25pct:repeat.filter(r => r.share > 0.25).length, over10pct:repeat.filter(r => r.share > 0.10).length, top:repeat.slice(0, 15) },
    types:{ basicStage:basicTypes.size, wholeFamily:familyTypes.size, missingBasic:TYPES.filter(t => !basicTypes.has(t)),
            missingFamily:TYPES.filter(t => !familyTypes.has(t)), byDangerTier:tiers,
            note:'Progression proxy: zone danger terciles (EncounterGen.zoneDangers) until the story order exists.' },
    pioneerMature:{ families:pmBins, zoneWeighted:spread(pmW), note:'pm 0 = pioneer, 1 = mature; bins at 1/3 and 2/3.' },
    generalistSpecialist:{
      habitat:{ families:habBins, zoneWeightedLabels:spread(habW), note:`Habitat labels weighted ≥ ${HAB_MIN_WEIGHT}: 1 specialist, 2 middle, 3+ generalist.` },
      climate:{ heatIqrC:{ families:heatBins, zoneWeighted:spread(heatW), rosterTerciles:heatT && heatT.map(r3) },
                rainIqrLog10:{ families:rainBins, zoneWeighted:spread(rainW), rosterTerciles:rainT && rainT.map(r3) },
                note:'GBIF organism IQRs; narrow/middle/wide by terciles over every family in the roster; none = no organism.' } },
    dayNightTurnover:Object.fromEntries(Object.entries(turn).map(([k, v]) => [k, spread(v)])),
    climateMismatch:{ zonesWithClimate:clim.zonesWithClimate, pairs:clim.pairs, wetterThanP90:rate('wetter', clim), drierThanP10:rate('drier', clim),
            hotterThanP90:rate('hotter', clim), colderThanP10:rate('colder', clim),
            seaPairs:sea.pairs, seaWarmerThanP90:rate('warmer', sea), seaColderThanP10:rate('colder', sea),
            note:clim.zonesWithClimate ? null : 'No zone.climateWC in this file: run tools/zones/add_climate.py first.' },
  };
}

/* ===== Markdown ===== */

function toMarkdown(R){
  const pct = v => v == null ? 'n/a' : `${Math.round(v*100)}%`;
  const sp = s => s.n ? `${s.min} / ${s.median} / ${s.max}` : 'n/a';
  const L = [];
  L.push(`# Validation: ${R.region} (seed ${R.seed})`, '');
  L.push(`Generator ${R.generator}; ${R.zones.outdoor} outdoor zones, ${R.zones.withTables} with tables${R.zoneFile ? `; file \`${R.zoneFile}\`` : ''}.`, '');
  L.push('## Headline', '');
  L.push(`- **Regional dex:** ${R.regionalDex.species} species (${R.regionalDex.ok ? 'inside' : '**outside**'} ${R.regionalDex.range.join('–')})`);
  L.push(`- **Families placed:** ${R.placed.families}, of which **forms:** ${R.placed.forms}`);
  L.push(`- **Diversity:** alpha median ${R.diversity.alphaFamiliesPerZone.median} families per zone, gamma ${R.diversity.gamma}, Whittaker beta ${R.diversity.whittakerBeta}`);
  L.push(`- **Empty tables:** ${R.emptyTables.count} (method available, no table); zones with no table at all: ${R.emptyTables.zonesWithoutTables.length}`);
  L.push(`- **Repeats:** ${R.repeat.over25pct} families in more than 25% of zones, ${R.repeat.over10pct} in more than 10%`);
  L.push(`- **Types:** ${R.types.basicStage}/18 as met, ${R.types.wholeFamily}/18 with evolutions${R.types.missingBasic.length ? `; missing as met: ${R.types.missingBasic.join(', ')}` : ''}`);
  const C = R.climateMismatch;
  L.push(`- **Climate mismatch:** ${C.pairs ? `wetter than p90 ${pct(C.wetterThanP90)}, drier than p10 ${pct(C.drierThanP10)}, hotter than p90 ${pct(C.hotterThanP90)}, colder than p10 ${pct(C.colderThanP10)} (${C.pairs} pairs)` : C.note}`);
  if (C.seaPairs) L.push(`- **Sea temperature mismatch:** warmer than p90 ${pct(C.seaWarmerThanP90)}, colder than p10 ${pct(C.seaColderThanP10)} (${C.seaPairs} pairs)`);
  const T = R.targets;
  L.push('', '## Targets', '', `Climate support median ${T.climateSupportMedian ?? 'n/a'}${T.extremeClimate ? ' (extreme climate: lower grass floor)' : ''}.`, '', '| Check | Value | Target | Pass |', '|---|---|---|---|');
  T.checks.forEach(c => L.push(`| ${c.name} | ${c.value ?? 'n/a'} | ${c.target} | ${c.pass == null ? 'n/a' : c.pass ? 'yes' : '**no**'} |`));
  L.push('', '## Tables per method', '', 'Values are min / median / max over every zone and time.', '');
  L.push('| Method | Tables | Species S | Top share | Pielou J |', '|---|---|---|---|---|');
  for (const [m, s] of Object.entries(R.perMethod)) L.push(`| ${m} | ${s.tables} | ${sp(s.species)} | ${sp(s.topShare)} | ${sp(s.pielouJ)} |`);
  L.push('', '## Median S by time of day', '', `| Time | ${METHODS.join(' | ')} |`, `|---|${METHODS.map(() => '---').join('|')}|`);
  for (const [t, row] of Object.entries(R.medianSpeciesByTime)) L.push(`| ${t} | ${METHODS.map(m => row[m] ?? 'n/a').join(' | ')} |`);
  L.push('', '## Day and night turnover', '', 'Jaccard distance between the family sets of two times, per zone and method (0 same, 1 nothing shared).', '');
  for (const [k, s] of Object.entries(R.dayNightTurnover)) L.push(`- **${k}:** mean ${s.mean ?? 'n/a'}, median ${s.median ?? 'n/a'} (${s.n} tables)`);
  L.push('', '## Repeat rates (share of zones per family)', '');
  L.push(`Spread: ${sp(R.repeat.zoneShare)}.`, '', '| Family | Zones | Share |', '|---|---|---|');
  R.repeat.top.forEach(r => L.push(`| ${r.family} | ${r.zones} | ${pct(r.share)} |`));
  if (R.placed.formList.length){ L.push('', '## Regional forms placed', '', '| Form family | Share of zones |', '|---|---|'); R.placed.formList.forEach(f => L.push(`| ${f.family} | ${pct(f.zoneShare)} |`)); }
  L.push('', '## Type coverage by danger tier', '', `_${R.types.note}_`, '', '| Tier | Zones | Danger | Families | Types | Missing |', '|---|---|---|---|---|---|');
  R.types.byDangerTier.forEach(t => L.push(`| ${t.tier} | ${t.zones} | ${t.danger ? t.danger.join('–') : 'n/a'} | ${t.families} | ${t.types} | ${t.missing.join(', ') || 'none'} |`));
  const PM = R.pioneerMature, GS = R.generalistSpecialist;
  L.push('', '## Life history and niche breadth', '');
  L.push(`- **Pioneer / middle / mature families:** ${PM.families.pioneer} / ${PM.families.middle} / ${PM.families.mature}; zone-weighted mean pm ${PM.zoneWeighted.mean} (${PM.note})`);
  const H = GS.habitat, CH = GS.climate.heatIqrC, CR = GS.climate.rainIqrLog10;
  L.push('', 'Generalist and specialist, two measures side by side (not merged):', '');
  L.push('| Measure | Narrow / specialist | Middle | Wide / generalist | No data | Zone-weighted mean |', '|---|---|---|---|---|---|');
  L.push(`| Habitat labels ≥ 0.1 | ${H.families.specialist} | ${H.families.middle} | ${H.families.generalist} | ${H.families.none} | ${H.zoneWeightedLabels.mean ?? 'n/a'} labels |`);
  L.push(`| Heat IQR (°C) | ${CH.families.narrow} | ${CH.families.middle} | ${CH.families.wide} | ${CH.families.none} | ${CH.zoneWeighted.mean ?? 'n/a'} |`);
  L.push(`| Rain IQR (log10 mm) | ${CR.families.narrow} | ${CR.families.middle} | ${CR.families.wide} | ${CR.families.none} | ${CR.zoneWeighted.mean ?? 'n/a'} |`);
  L.push('', `_${H.note} Climate: ${GS.climate.note} Heat terciles ${CH.rosterTerciles}, rain terciles ${CR.rosterTerciles}._`);
  if (R.emptyTables.count){ L.push('', '## Empty tables', ''); R.emptyTables.list.slice(0, 30).forEach(e => L.push(`- ${e.zone}: ${e.method}`)); if (R.emptyTables.count > 30) L.push(`- … ${R.emptyTables.count - 30} more`); }
  return L.join('\n') + '\n';
}

/* ===== CLI ===== */

function main(argv){
  const args = { files:[], seed:1, out:'encounters/validation', synthetic:false };
  for (let i = 0; i < argv.length; i++){
    const a = argv[i];
    if (a === '--seed') args.seed = argv[++i];
    else if (a === '--out') args.out = argv[++i];
    else if (a === '--synthetic') args.synthetic = true;
    else args.files.push(a);
  }
  if (!args.files.length && !args.synthetic){ print('Usage: node encounters/validate.js <zones.json …> [--synthetic] [--seed 1] [--out encounters/validation]'); process.exitCode = 1; return; }
  const profiles = require('./profilesData.js');
  const runs = args.files.map(f => ({ name:null, file:f, zoneRes:JSON.parse(fs.readFileSync(f, 'utf8')) }));
  if (args.synthetic) for (const [name, zoneRes] of Object.entries(require('./synthCases.js').buildAll())) runs.push({ name, file:null, zoneRes });
  fs.mkdirSync(args.out, { recursive:true });
  for (const r of runs){
    const R = validateRegion(profiles, r.zoneRes, { seed:args.seed, name:r.name, file:r.file });
    const base = path.join(args.out, `${R.region.replace(/[^\w-]+/g, '_')}_seed${R.seed}`);
    fs.writeFileSync(base + '.json', JSON.stringify(R, null, 1));
    const md = toMarkdown(R); fs.writeFileSync(base + '.md', md);
    print(md); print(`→ ${base}.json, ${base}.md\n`);
  }
}
function print(s){ console.log(s); }

const api = { slotShares, shannon, pielou, simpson, jaccardDist, habitatCount, habitatClass, climateBreadth, terciles, zoneLists, validateRegion, toMarkdown, METHODS, TYPES, ROD_SLICES };
module.exports = api;
if (require.main === module) main(process.argv.slice(2));
