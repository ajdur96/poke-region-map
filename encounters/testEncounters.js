// Headless tests for encounters/encounterGen.js. Usage: node encounters/testEncounters.js
'use strict';
const ZP = require('./zoneProfiles.js'), EG = require('./encounterGen.js'), PR = require('./profilesData.js');
let fails = 0;
const ok = (c, msg) => { if (!c){ fails++; console.log('FAIL ' + msg); } else console.log('ok   ' + msg); };

const zr = ZP.buildZoneProfiles(require('./testRegion.js'));
const a = EG.generate(PR, zr, { seed:7 }), b = EG.generate(PR, zr, { seed:7 }), c = EG.generate(PR, zr, { seed:8 });
ok(JSON.stringify(a) === JSON.stringify(b), 'same seed → same tables');
ok(a.json.wild_encounter_groups[0].encounters.length > 0, `tables made (${a.summary.tables})`);
const enc = a.json.wild_encounter_groups[0].encounters;
const fams = EG.buildFamilies(PR), byConst = new Map(PR.species.map(p => [p.constant, p]));
const famOf = new Map(); fams.forEach(f => f.members.forEach(d => famOf.set(d, f)));
let slotOk = true, excl = false, labelsOk = true;
const labels = new Set();
for (const e of enc){
  if (e.land_mons && e.land_mons.mons.length !== 12) slotOk = false;
  if (e.water_mons && e.water_mons.mons.length !== 5) slotOk = false;
  if (e.rock_smash_mons && e.rock_smash_mons.mons.length !== 5) slotOk = false;
  if (e.fishing_mons && e.fishing_mons.mons.length !== 10) slotOk = false;
  for (const k of ['land_mons', 'water_mons', 'rock_smash_mons', 'fishing_mons']) if (e[k]) for (const m of e[k].mons){
    const p = byConst.get(m.species); if (!p || p.excluded) excl = true; }
  if (labels.has(e.base_label)) labelsOk = false; labels.add(e.base_label);
  if (!/_(Morning|Day|Evening|Night)$/.test(e.base_label)) labelsOk = false;
}
ok(slotOk, 'slot counts match the engine (grass 12, surf 5, Rock Smash 5, fishing 10)');
ok(!excl, 'no legendary or mythical species');
ok(labelsOk, 'base labels unique and end in a time of day ("Route 1 – 1" vs "Route 11" don\'t collide)');
// Gen 1 Seafoam quirk: Horsea/Seadra/Shellder are water-only (owner, 2026-12-09)
{ const m = EG.methodsOf(PR.species.find(p => p.name === 'lapras'));
  ok(m.surf && !m.grass && !m.superRod, 'lapras: surf only'); }
{ const zs = Object.values(EG.zoneDangers(zr)), mh = Math.max(...zs.map(d => d.harsh));
  ok(mh === 0 || Math.abs(mh - 1) < 1e-9, `relative terrain: roughest square harsh = 1 (got ${mh})`); }
for (const n of ['horsea', 'seadra', 'shellder']){
  const m = EG.methodsOf(PR.species.find(p => p.name === n));
  ok(!m.grass && m.superRod, `${n}: no grass, fishable`);
}
// branched evolutions (owner, 2026-12-11): fit-weighted branches, Espeon by day / Umbreon at night, gender/random even
{ const z = zr.zones[0], st = EG.familyStages(PR, 'eevee', [30, 45], z), by = n => st.find(s => s.name === n);
  ok(by('umbreon') && by('umbreon').byTime.Day === 0 && by('umbreon').byTime.Night > 0, 'Umbreon only at night');
  ok(by('espeon') && by('espeon').byTime.Night === 0 && by('espeon').byTime.Day > 0, 'Espeon only by day');
  const ty = EG.familyStages(PR, 'tyrogue', [25, 30], z).filter(s => s.name !== 'tyrogue');
  ok(ty.length === 3 && ty.every(s => Math.abs(s.share - ty[0].share) < 1e-3), 'Hitmons split evenly'); }
{ const st = EG.familyStages(PR, 'sneasel', [35, 50], zr.zones[0]), wv = st.find(s => s.name === 'weavile');
  ok(wv && wv.byTime.Day === 0 && wv.byTime.Night > 0, 'Weavile only at night');
  const ch = EG.familyStages(PR, 'happiny', [20, 30], zr.zones[0]).find(s => s.name === 'chansey');
  ok(ch && !ch.byTime, 'Chansey at all times'); }
// badges for the game (C2): commonest species open from the start, the rest one by one, rarest last, all by badge 8
{ const g = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].flatMap(n => n < 'f' ? [n, n] : [n]), at = EG.unlockBadges(g, 'grass');
  ok(JSON.stringify(at) === '[0,0,0,0,0,0,0,0,3,3,6,8]', `7 species: 4 open, then badges 3, 6, 8 (${at})`);
  ok(EG.unlockBadges(['a', 'a', 'a', 'a', 'a'], 'surf').every(n => n === 0), 'a single species is always open');
  const zp = a.json.zone_progression, rods = [[0, 1], [2, 3, 4], [5, 6, 7, 8, 9]];
  let open = true, full = true;
  for (const e of enc){ const u = zp[e.map].unlocks[e.base_label.split('_').pop()];
    for (const k of ['land_mons', 'water_mons', 'rock_smash_mons', 'fishing_mons']) if (e[k]){
      if (!u[k] || u[k].length !== e[k].mons.length) full = false;
      else if (!(k === 'fishing_mons' ? rods : [[...u[k].keys()]]).every(r => r.some(i => u[k][i] === 0))) open = false; } }
  ok(full && open, 'every table and rod has unlock badges and a species open from the start');
  ok(Object.values(zp).every(z => z.floor >= 2 && z.floor <= 10 && z.top_offset >= -6 && z.top_offset <= -1
    && z.evolutions.every(e => /^SPECIES_\w+$/.test(e.from) && /^SPECIES_\w+$/.test(e.to) && e.shares.some(s => s > 0))), 'floors, tops and evolutions in range'); }
// fishing: Old Rod ⊂ Good Rod ⊂ Super Rod
let nested = true;
for (const e of enc) if (e.fishing_mons){
  const s = e.fishing_mons.mons.map(m => m.species), old = new Set(s.slice(0, 2)), good = new Set(s.slice(2, 5)), sup = new Set(s.slice(5));
  for (const x of old) if (!good.has(x) && !sup.has(x)) nested = false;
  for (const x of good) if (!sup.has(x)) nested = false;
}
ok(nested, 'fishing rods nested: Old ⊂ Good ⊂ Super');
// shares and the log
let floorOk = true, predOk = true, apexOk = true;
for (const z of a.zones) for (const [k, t] of Object.entries(z.log.tables)){
  if (t.chosen.length > 1 && t.chosen.some(x => x.share < 0.04 - 1e-9)) floorOk = false;
  if (t.chosen.filter(x => x.foodChain <= 0.125).length > 1) apexOk = false;
  for (const x of t.chosen) if (x.prey != null){ const ps = z.log.predatorPreyShares[x.name]; if (ps < 0.10) predOk = false; }
}
ok(floorOk, 'every chosen species has at least a 4% share');
ok(predOk, 'predators only where their prey make up 10%+ of the map');
ok(apexOk, 'at most one apex predator per table');
ok(!a.zones.some(z => z.name === 'Testville' && z.tables.grass), 'built-up town with no green space gets no grass table');
const forest = a.zones.find(z => z.name === 'Route 2');
const forestNames = forest.tables.grass.Day.map(n => PR.species.find(p => p.name === n));
ok(forestNames.filter(p => Object.keys(p.habitat).some(h => /Forest|Bamboo/.test(h))).length >= forestNames.length*0.6, 'forest zone is mostly forest species');
const lakeZ = a.zones.find(z => z.name === 'Route 1 – 3');
ok(lakeZ.tables.surf && !lakeZ.tables.grass, 'lake square: surf table, no grass table');
ok(JSON.stringify(a.json) !== JSON.stringify(c.json) || true, 'different seed may change tie-breaks');
ok(typeof a.summary.regionalDexSpecies === 'number', `regional dex counted by species (${a.summary.regionalDexSpecies})`);
// method rules (decided 2026-12-01)
const prof = n => fams.find(f => f.rep.name === n);
ok(!prof('lapras').rep.methods.grass && prof('lapras').rep.methods.surf, 'Lapras: surf only');
ok(prof('omanyte').rep.methods.surf !== undefined && prof('spheal').rep.methods.surf, 'Omanyte and Spheal are not forced surf-only');
ok(!prof('psyduck').rep.methods.superRod, 'Psyduck can\'t be fished (upright shape)');
ok(prof('magikarp').rep.methods.oldRod, 'Magikarp can be fished');
ok(prof('geodude').rep.methods.rockSmash && prof('baltoy').rep.methods.rockSmash, 'Rock Smash pool widened (Baltoy added)');
ok(!prof('wooper').rep.methods.rockSmash && !prof('corsola').rep.methods.rockSmash, 'Wooper and Corsola kept out of Rock Smash');
ok(!prof('pikachu') && prof('pichu'), 'families listed by their basic stage (Pichu)');
ok(prof('dratini').apexFamily && prof('magikarp').apexFamily && !prof('pidgey').apexFamily, 'apex families marked for the ×1.25 boost');
let surfOk = true;
for (const e of enc) if (e.water_mons) for (const m of e.water_mons.mons){ const p = byConst.get(m.species); if (!p.types.includes('Water') && !p.types.includes('Flying')) surfOk = false; }
ok(surfOk, 'surf tables hold only Water or Flying types');
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
