// Headless tests for encounters/safariGen.js. Usage: node encounters/testSafari.js
'use strict';
const ZP = require('./zoneProfiles.js'), EG = require('./encounterGen.js'), PR = require('./profilesData.js'), SG = require('./safariGen.js');
let fails = 0;
const ok = (c, msg) => { if (!c){ fails++; console.log('FAIL ' + msg); } else console.log('ok   ' + msg); };

for (const [name, zr] of [['synthetic', ZP.buildZoneProfiles(require('./testRegion.js'))], ['Cascade', require('../data/profiles/Cascade_zones.json')]]){
  const er = EG.generate(PR, zr, { seed:7 });
  const fams = EG.buildFamilies(PR), famOfDex = new Map(); fams.forEach(f => f.members.forEach(d => famOfDex.set(d, f)));
  const repFam = new Map(fams.map(f => [f.rep.name, f.id])), inRegion = new Set();
  for (const z of er.zones) for (const byT of Object.values(z.tables)) for (const l of Object.values(byT)) for (const n of l) inRegion.add(repFam.get(n));
  // pretend the starters are the first three families outside the region
  const starterFams = fams.filter(f => !f.excluded && !inRegion.has(f.id)).slice(0, 3);
  const starterDex = starterFams.flatMap(f => f.members);
  const a = SG.plan(EG, PR, zr, er, { starterDex }), b = SG.plan(EG, PR, zr, er, { starterDex });
  ok(JSON.stringify(a) === JSON.stringify(b), `${name}: deterministic`);
  const ex = a.areas.flatMap(x => x.exotics);
  ok(ex.length > 0 && a.areas.every(x => x.exotics.length === a.perArea), `${name}: ${a.areas.length} areas, ${a.perArea} Safari families each`);
  let equal = true;
  for (const x of a.areas) for (let k = 0; k <= a.stages; k++){
    const r = SG.residents(x, k), r1 = k ? SG.residents(x, k - 1) : null;
    if (r.commons.length + r.exotics.length !== a.perArea) equal = false;
    if (r1 && (r.exotics.length - r1.exotics.length !== a.perStage || r1.commons.length - r.commons.length !== a.perStage)) equal = false;
  }
  ok(equal, `${name}: every stage introduces ${a.perStage} and removes ${a.perStage} per area (species count constant)`);
  const c2 = SG.plan(EG, PR, zr, er, { starterDex, perArea:6, stages:3 });
  ok(c2.perStage === 2 && c2.areas.every(x => x.exotics.length === 6), `${name}: 6 per area over 3 stages → 2 in, 2 out per stage`);
  ok(ex.every(e => !inRegion.has(famOfDex.get(e.dex).id)), `${name}: no Safari family in the region's wild tables`);
  ok(ex.every(e => !starterDex.includes(e.dex)), `${name}: no Safari family among the starters`);
  ok(new Set(ex.map(e => e.dex)).size === ex.length, `${name}: each family in one area only`);
  ok(ex.every(e => !famOfDex.get(e.dex).excluded), `${name}: no legendaries or mythicals`);
  ok(a.areas.every(x => x.commons.every(c => inRegion.has(famOfDex.get(c.dex).id))), `${name}: stage-0 Pokémon all come from the region`);
  // stages: pioneers first, predators never before their prey in the same area
  let order = true, prey = true;
  for (const x of a.areas){
    for (const e of x.exotics){ const p = PR.species.find(s => s.dex === e.dex);
      if ((p.prey || []).length){ const any = p.prey.includes('any');
        const ps = x.exotics.filter(o => o !== e && (any ? PR.species.find(s => s.dex === o.dex).preyClass !== 'none' : p.prey.includes(PR.species.find(s => s.dex === o.dex).preyClass)));
        if (!ps.length || Math.min(...ps.map(o => o.stage)) > e.stage) prey = false; } }
  }
  for (const x of a.areas){ const all = x.exotics.slice().sort((p, q) => p.pm - q.pm);
    for (let i = 1; i < all.length; i++) if (all[i].stage < all[i - 1].stage && all[i].pm !== all[i - 1].pm && !(PR.species.find(s => s.dex === all[i - 1].dex).prey || []).length) order = false; }
  ok(prey, `${name}: every predator has prey in its area, introduced no later than it`);
  ok(order, `${name}: introduction order follows pioneer → mature (except predators waiting for prey)`);
  const r0 = a.areas.map(x => SG.residents(x, 0)), rN = a.areas.map(x => SG.residents(x, a.stages));
  ok(r0.every(r => !r.exotics.length), `${name}: stage 0 has no Safari families`);
  ok(rN.every(r => !r.commons.length), `${name}: fully established areas have no regional Pokémon left`);
  ok(a.dex.length >= ex.length, `${name}: Safari Pokédex ${a.dex.length} species`);
}
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
