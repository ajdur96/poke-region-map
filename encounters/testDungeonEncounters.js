// Node tests for dungeon floors in the encounter generator. Run: node encounters/testDungeonEncounters.js
'use strict';
const assert = require('assert');
const ZP = require('./zoneProfiles.js'), EG = require('./encounterGen.js'), PR = require('./profilesData.js');
const DP = require('./dungeonPlace.js'), AFF = require('./dungeonData.js');
const zr = ZP.buildZoneProfiles(require('./testRegion.js'));
const rough = zr.zones.slice().sort((a, b) => (b.terrain.mountain + b.terrain.hill) - (a.terrain.mountain + a.terrain.hill))[0];
const green = zr.zones.slice().sort((a, b) => b.landcover.tree - a.landcover.tree)[0];
const extra = [
  ...DP.dungeonZones(rough, { kind:'cave', archetype:'cave' }, { id:901, name:'Test Cave' }),
  ...DP.dungeonZones(green, { kind:'cemetery', archetype:'haunted' }, { id:902, name:'Test Cemetery' }),
  ...DP.dungeonZones(green, { kind:'deep-forest', archetype:'deep-forest' }, { id:903, name:'Test Woods' }),
];
const all = { ...zr, zones:[...zr.zones, ...extra] };
const res = EG.generate(PR, all, { seed:7, dungeonAffinity:AFF });
const byId = new Map(res.zones.map(z => [z.id, z]));
const land = id => { const t = byId.get(id); return t && t.tables.grass ? [...new Set(Object.values(t.tables.grass).flat())] : []; };
// caves and cemeteries are Night-only; forests keep all four times
assert.deepStrictEqual(Object.keys(byId.get('dungeon-901-0').tables.grass || {}), ['Night']);
assert.deepStrictEqual(Object.keys(byId.get('dungeon-903-0').tables.grass || {}).sort(), ['Day', 'Evening', 'Morning', 'Night']);
// the export writes the Night table under every time label for Night-only floors
const enc = res.json.wild_encounter_groups[0].encounters.filter(e => e.map === EG.mapConst('Test Cave B1F'));
assert.strictEqual(enc.length, 4);
assert(enc.every(e => JSON.stringify(e.land_mons) === JSON.stringify(enc[0].land_mons)), 'same table under all four labels');
// gates: Butterfree's family never in a cave; every cave species has cave evidence, deeper floors stricter
const cls = n => { const p = PR.species.find(q => q.name === n); const A = AFF.fam[p.dex]; return A ? A : { c:'n', a:{} }; };
for (const f of [0, 1, 2]) for (const n of land(`dungeon-901-${f}`)){
  const A = cls(n); assert(n !== 'caterpie');
  const need = EG.DUNGEON.gateClass[f], rank = { n:0, x:1, p:2, b:3 }[A.c];
  assert(rank >= need || (A.a.cave || 0) >= EG.DUNGEON.gateAff.underground[f], `${n} passes the floor ${f} gate`);
}
// one cast per dungeon: neighbouring floors share species (owner, 2026-12-13)
for (const f of [0, 1]){ const a = new Set(land(`dungeon-901-${f}`)), b = land(`dungeon-901-${f + 1}`);
  assert(b.some(n => a.has(n)), `floors ${f} and ${f + 1} share at least one species`); }
// richness falls with depth (darkness)
const n0 = land('dungeon-901-0').length, n2 = land('dungeon-901-2').length;
assert(n2 <= n0, `deep floor no richer than the entrance (${n0} → ${n2})`);
// the regional dex counts dungeon species
const outdoorOnly = EG.generate(PR, zr, { seed:7 });
assert(res.summary.regionalDexSpecies >= outdoorOnly.summary.regionalDexSpecies);
// cave specialists never appear outside dungeons (owner, 2026-12-13)
for (const z of res.zones) if (!z.dungeon) for (const bt of Object.values(z.tables)) for (const n of Object.values(bt).flat()){
  const p = PR.species.find(q => q.name === n); assert(!(AFF.fam[p.dex] && AFF.fam[p.dex].c === 'b'), `${n} is a cave specialist outdoors`); }
// depth raises danger
const dz = EG.zoneDangers(all);
assert(dz['dungeon-901-2'].danger >= dz['dungeon-901-0'].danger);
console.log('dungeon encounter tests passed:', ['dungeon-901-0', 'dungeon-901-1', 'dungeon-901-2', 'dungeon-902-0', 'dungeon-903-1']
  .map(id => `${byId.get(id).name}: ${land(id).join(', ') || '—'}`).join(' | '), `| dex ${outdoorOnly.summary.regionalDexSpecies} → ${res.summary.regionalDexSpecies}`);
