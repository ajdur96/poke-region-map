// Tests for the validation harness: metric functions on hand-built tables, then a full run on Cascade and the
// synthetic cases. Run: node encounters/testValidate.js
'use strict';
const assert = require('assert');
const V = require('./validate.js'), PR = require('./profilesData.js'), SC = require('./synthCases.js');
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

// slot shares: Emerald's surf slots 60/30/5/4/1, two slots for one family merge
const sh = V.slotShares(['a', 'b', 'a', 'c', 'c'], [60, 30, 5, 4, 1]);
assert.deepStrictEqual(sh.map(([n]) => n), ['a', 'b', 'c']);
near(sh[0][1], 0.65); near(sh[2][1], 0.05);

// Shannon, Pielou, Simpson
near(V.pielou([0.25, 0.25, 0.25, 0.25]), 1);
assert.strictEqual(V.pielou([1]), null);
near(V.shannon([0.5, 0.5]), Math.log(2));
near(V.simpson([0.5, 0.5]), 0.5);
assert.ok(V.pielou([0.9, 0.05, 0.05]) < 0.5);

// Jaccard distance
near(V.jaccardDist(['a', 'b'], ['a', 'b']), 0);
near(V.jaccardDist(['a'], ['b']), 1);
near(V.jaccardDist(['a', 'b'], ['b', 'c']), 2/3);
assert.strictEqual(V.jaccardDist([], []), null);

// habitat breadth: labels weighted ≥ 0.1, Rare ignored; climate breadth from the organism's quartiles
assert.strictEqual(V.habitatCount({ Forest:0.8, Swamp:0.1, Cave:0.05, Rare:0.5 }), 2);
assert.strictEqual(V.habitatClass(1), 'specialist'); assert.strictEqual(V.habitatClass(3), 'generalist'); assert.strictEqual(V.habitatClass(0), null);
const cb = V.climateBreadth({ heat:[0, 5, 10, 12, 20], moist:[100, 99, 500, 999, 2000] });
near(cb.heatIqrC, 7); near(cb.rainIqrLog, 1);
assert.strictEqual(V.climateBreadth(null), null);
assert.deepStrictEqual(V.terciles([1, 2, 3, 4, 5, 6, null]), [3, 5]);

// fishing split into rods: 2 + 3 + 5 slots
const lists = V.zoneLists({ tables:{ fish:{ Day:['o1', 'o2', 'g1', 'g2', 'g3', 's1', 's2', 's3', 's4', 's5'] } } }, 'Day');
assert.deepStrictEqual(lists.oldRod, ['o1', 'o2']);
assert.deepStrictEqual(lists.goodRod, ['g1', 'g2', 'g3']);
assert.strictEqual(lists.superRod.length, 5);

// full run on Cascade: deterministic for a seed, sane ranges
const cascade = require('../data/profiles/Cascade_zones.json');
const R1 = V.validateRegion(PR, cascade, { seed:1 }), R2 = V.validateRegion(PR, cascade, { seed:1 });
assert.deepStrictEqual(R1, R2, 'same seed, same report');
assert.strictEqual(R1.zones.outdoor, cascade.zones.filter(z => z.kind !== 'dungeon').length);
assert.ok(R1.regionalDex.species > 0 && R1.placed.families > 0);
assert.ok(R1.perMethod.grass.species.max <= 12, 'grass S never above the cap of 12');
assert.ok(R1.perMethod.surf.species.max <= 5);
for (const m of V.METHODS){ const j = R1.perMethod[m].pielouJ; if (j.n) assert.ok(j.min >= 0 && j.max <= 1 + 1e-9, `${m} J in [0, 1]`); }
assert.ok(R1.repeat.top[0].share <= 1 && R1.types.basicStage <= 18);
assert.ok(R1.climateMismatch.zonesWithClimate > 0, 'Cascade_zones.json: climate read');
assert.ok(V.validateRegion(PR, { ...cascade, zones:cascade.zones.map(({ climateWC, ...z }) => z) }, { seed:1 }).climateMismatch.note, 'no climate: mismatch left blank with a note');
const G = R1.generalistSpecialist, nH = Object.values(G.habitat.families).reduce((a, b) => a + b, 0);
assert.strictEqual(nH, R1.placed.families, 'every placed family has a habitat class or none');
assert.strictEqual(Object.values(G.climate.heatIqrC.families).reduce((a, b) => a + b, 0), R1.placed.families);
assert.ok(V.toMarkdown(R1).startsWith('# Validation: Cascade'));

// synthetic cases: run, carry climate, and the tiny ones fall below the 150-species dex floor
for (const [name, zr] of Object.entries(SC.buildAll())){
  const R = V.validateRegion(PR, zr, { seed:1 });
  assert.strictEqual(R.region, name);
  assert.ok(R.climateMismatch.zonesWithClimate === zr.zones.length, `${name}: climate read`);
  assert.ok(!R.regionalDex.ok, `${name}: a few zones cannot reach 150 species`);
}
const urban = V.validateRegion(PR, SC.buildAll()['Synthetic fully urban'], { seed:1 });
assert.strictEqual(urban.perMethod.rockSmash.tables, 0, 'no Rock Smash in a flat city');

console.log('testValidate: all passed');
