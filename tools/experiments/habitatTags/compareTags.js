/* Prototype comparison of the habitat restoration rules (docs/handoffs/2026-12-25-habitat-rules.md). Not used by the Forge.
   Runs the generator three ways on the saved Cascade and Wasatch zones: as it is now, before restoration and after it.
   Applies generatorPrototype.patch to a temporary copy of encounters/, so the real generator is untouched.
   Usage: node tools/experiments/habitatTags/compareTags.js [Cascade|Wasatch] [beforeRepeat=0.9] [afterRepeat=0.75] */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const root = path.resolve(__dirname, '../../..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'habitatTags-'));
fs.cpSync(path.join(root, 'encounters'), path.join(tmp, 'encounters'), { recursive:true });
execFileSync('git', ['apply', path.join(__dirname, 'generatorPrototype.patch')], { cwd:tmp });
process.on('exit', () => fs.rmSync(tmp, { recursive:true, force:true }));
const load = f => require(path.join(tmp, 'encounters', f));
const ZP = load('zoneProfiles.js'), EG = load('encounterGen.js'), V = load('validate.js'), P = load('profilesData.js'), dungeonAffinity = load('dungeonData.js');
const FILES = { Cascade:'data/profiles/Cascade_zones.json', Wasatch:'pyramid/data/wasatch_zones.json' };
const env = JSON.parse(fs.readFileSync(path.join(__dirname, 'squareEnv.json'))).regions;

const TAG_SHARE = 1/3, SUBURBS_LEFT = 0.1, PLACE_SHARE = 1/6;       // suburbs before, suburbs after (squares touching a town), cliff and haunted
const CLIFF = { deg:'30', share:0.1 }, PAVED = 0.5, FLOOR = 0.1, RARE_POWER = 0.5, RARE_MAX = 3;
const NATURAL = ['tree', 'shrub', 'grass', 'bare', 'snowIce', 'wetland', 'mangrove', 'mossLichen'];
const HERD = ['miltank', 'tauros', 'mareep', 'wooloo', 'ponyta', 'lechonk', 'skiddo', 'mudbray', 'blitzle', 'bouffalant'];   // hand picked, not approved
const label = (p, ...k) => k.reduce((a, x) => a + ((p.habitat || {})[x] || 0), 0);
const weight = (tag, p) => tag === 'city' ? label(p, 'Town', 'Urban')
  : tag === 'haunted' ? +(p.types.includes('Ghost') || label(p, 'Ruins') >= .5)
  : +(p.types.some(t => t === 'Rock' || t === 'Ground') && label(p, 'Mountain', 'Rocky', 'Cave') >= .5);
const near = (a, b) => Math.max(Math.abs(a.square.x - b.square.x), Math.abs(a.square.y - b.square.y)) <= 1;
const famByName = new Map(EG.buildFamilies(P).map(f => [f.rep.name, f]));

// Habitat scores without pavement and crops, plus each route square's tags. stage: 'before' | 'after'
function restorationInput(base, stage){
  const res = structuredClone(base), byZone = {}, towns = res.zones.filter(z => z.kind === 'town'), count = { suburbs:0, farm:0, haunted:0, cliff:0 };
  res.zones.filter(z => z.kind !== 'town').forEach((z, i) => {
    const l = z.landcover, s = { ...l, seaWater:z.water.sea, lakeWater:z.water.lake, freshWater:z.water.fresh, ...z.shores };
    const used = l.crop + l.builtUp, natural = NATURAL.reduce((a, c) => a + l[c], 0);
    if (NATURAL.every(c => l[c] < FLOOR) && z.water.total < .5){                    // blank: the commonest natural cover of the 3×3
      const sums = NATURAL.map(c => res.zones.filter(o => near(o, z)).reduce((a, o) => a + o.landcover[c], 0)), best = NATURAL[sums.indexOf(Math.max(...sums))];
      NATURAL.forEach(c => { s[c] = c === best ? 1 - z.water.total : 0; });
    } else if (natural > 0) NATURAL.forEach(c => { s[c] = l[c]*(natural + used)/natural; });
    s.crop = s.builtUp = 0; z.habitatMatch = ZP.habitatMatch(s, z.terrain, z.climate.koppen);
    const t = byZone[z.id] = {};
    if (used >= PAVED && l.crop > l.builtUp){ count.farm++; if (stage === 'before') t.farm = 1; }
    else if (used >= PAVED){ count.suburbs++; t.city = stage === 'before' ? TAG_SHARE : towns.some(o => near(o, z)) ? SUBURBS_LEFT : 0; }
    if (i % 13 === 5){ count.haunted++; t.haunted = PLACE_SHARE; }                   // the zone files name no landmarks: made up squares
    if (z.steep[CLIFF.deg] >= CLIFF.share){ count.cliff++; t.cliff = PLACE_SHARE; }
  });
  return { res, tags:{ byZone, weight, herd:HERD, share:TAG_SHARE }, count };
}
function look(res, opt){
  const gen = EG.generate(P, res, { seed:1, dungeonAffinity, ...opt }), kind = new Map(res.zones.map(z => [z.id, z.kind])), types = {}, byZone = {}, all = new Set(); let total = 0;
  for (const z of gen.zones){ const here = byZone[z.id] = new Set();
    for (const m in z.tables) for (const t in z.tables[m]) z.tables[m][t].forEach((n, i) => { here.add(n); all.add(n);
      if (m !== 'grass' || kind.get(z.id) === 'town') return;
      const w = EG.SLOTS.grass[i], ty = famByName.get(n).rep.types; total += w; ty.forEach(k => { types[k] = (types[k] || 0) + w/ty.length; }); }); }
  for (const k in types) types[k] /= total;
  return { gen, types, byZone, all };
}
// Rare types of the region are likelier; the habitat minimum still decides who can live there at all
const rareBoost = types => p => p.types.reduce((a, k) => a + Math.min(RARE_MAX, Math.max(1/RARE_MAX, Math.pow((1/18)/Math.max(.002, types[k] || 0), RARE_POWER))), 0)/p.types.length;
function report(name, res, opt, seen){
  const v = V.validateRegion(P, res, { seed:1, genOpt:{ dungeonAffinity, ...opt } }), balance = Math.exp(-Object.values(seen.types).reduce((a, p) => a + (p ? p*Math.log(p) : 0), 0));
  console.log(name.padEnd(8), 'species', v.regionalDex.species, '| type balance', balance.toFixed(1), 'of 18 | types', v.types.basicStage, '| widest', v.repeat.top[0].family, v.repeat.top[0].share,
    '| misses:', v.targets.checks.filter(c => c.pass === false).map(c => `${c.name} ${c.value}`).join(', ') || 'none');
}
function restoreAll(res, tags, before, repeatR){       // after tables, then a patch that puts back Pokémon that lost their last home
  const force = {}, opt = { repeatR, tags:{ ...tags, force, beforeBy:before.byZone, restore:rareBoost(before.types), typeFair:rareBoost(before.types) } };
  let seen = look(res, opt), missing = [...before.all].filter(n => !seen.all.has(n)); const dropped = missing.length;
  for (let pass = 0; missing.length && pass < 8; pass++){ const used = {}, F = seen.gen.fit;
    for (const n of missing){ const f = famByName.get(n), j = F.fams.findIndex(q => q.id === f.id), urban = weight('city', f.rep) >= .5;
      const best = res.zones.map((z, i) => ({ z, s:(F.fit[i][j] || 0) + (before.byZone[z.id] && before.byZone[z.id].has(n) ? 1 : 0) + (urban && (tags.byZone[z.id] || {}).city ? 2 : 0)
        + (urban && z.kind === 'town' ? 1.5 : 0) - (used[z.id] || 0)*3 - (pass > 0 ? (force[z.id] || new Set()).size*.7 : 0) })).sort((a, b) => b.s - a.s)[0].z;
      used[best.id] = (used[best.id] || 0) + 1; (force[best.id] = force[best.id] || new Set()).add(n); }
    seen = look(res, opt); missing = [...before.all].filter(n => !seen.all.has(n)); }
  return { seen, opt, dropped, missing };
}

const [only, rBefore = '0.9', rAfter = '0.75'] = process.argv.slice(2);
for (const name of only ? [only] : Object.keys(FILES)){
  const base = JSON.parse(fs.readFileSync(path.join(root, FILES[name])));
  base.zones.forEach(z => { const e = env[name][z.id]; z.climateWC = { annualMeanTempC:e.tempC, annualPrecipMm:e.rainMm }; z.steep = e.steep; });
  const b = restorationInput(base, 'before'), a = restorationInput(base, 'after'); console.log(`\n${name}: tagged squares ${JSON.stringify(b.count)}`);
  report('now', base, {}, look(base, {}));
  const repeatR = +rBefore; b.tags.typeFair = rareBoost(look(b.res, { repeatR, tags:{ ...b.tags, byZone:{} } }).types);
  const before = look(b.res, { repeatR, tags:b.tags }); report('before', b.res, { repeatR, tags:b.tags }, before);
  const after = restoreAll(a.res, a.tags, before, +rAfter); report('after', a.res, after.opt, after.seen);
  console.log(`         ${after.dropped} Pokémon lost their last home before the patch, still missing: ${after.missing.join(', ') || 'none'}`);
}
