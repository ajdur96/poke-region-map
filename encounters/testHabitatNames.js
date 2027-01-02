// Headless tests for encounters/habitatNames.js on made-up maps. Usage: node encounters/testHabitatNames.js
'use strict';
const HN = require('./habitatNames.js');
let fails = 0, id = 0;
const ok = (c, msg) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + msg); };
const LC = { tree:0, shrub:0, grass:0, crop:0, builtUp:0, bare:0, snowIce:0, water:0, wetland:0, mangrove:0, mossLichen:0 };
const map = (lc, o = {}) => { const w = { sea:0, lake:0, fresh:0, depthM:null, ...o.water }; id++;
  return { id:'z' + id, kind:o.kind || 'route', square:o.at || { x:id*3, y:0 }, landcover:{ ...LC, ...lc }, water:{ ...w, total:w.sea + w.lake + w.fresh },
    shores:{ beach:0, ...o.shores }, climate:{ koppen:o.koppen || 'Cfb' }, ...(o.wc ? { climateWC:{ annualMeanTempC:o.wc[0], annualPrecipMm:o.wc[1], annualPetMm:o.wc[2] } } : {}), ...(o.rocky != null ? { rocky:{ share:o.rocky } } : {}), ...(o.dungeon ? { dungeon:{ kind:o.dungeon } } : {}) }; };
const name = (zones, opt) => { const m = HN.nameZones({ zones }, opt); return zones.map(z => m.get(z.id)); };
const one = (z, ...rest) => name([z, ...rest])[0].biome;
const forest = () => map({ tree:.9, grass:.05 });

// land
{ const [a, b] = name([map({ tree:.6, grass:.3 }), forest(), forest(), forest()]);
  ok(a.biome === 'T4' && a.cover === 'grass' && b.biome === 'T2', 'the cover that stands out against the region names a map'); }
ok(one(map({ tree:.6, grass:.09 }), forest(), forest()) === 'T2', 'a cover under 10% of the square never names it');
ok(one(map({ tree:.79, grass:.15 }), forest(), forest()) === 'T2' && one(map({ tree:.6, grass:.21 }), forest(), forest()) === 'T4', 'nor does one under a third of the largest cover');
ok(one(map({ builtUp:.8, grass:.12, tree:.08 })) === 'T4', 'a paved route is named by its unbuilt land');
ok(one(map({ crop:.9, tree:.1 }), forest()) === 'T2', 'so is a farmed one');
ok(one(map({ tree:.9 }, { kind:'town' })) === 'T7', 'a town square is urban, whatever grows there');
{ const bald = map({ builtUp:.95, grass:.05 }, { at:{ x:1, y:1 } }), near = map({ tree:.9 }, { at:{ x:2, y:2 } }), far = map({ grass:.9 }, { at:{ x:4, y:1 } });
  ok(name([bald, near, far])[0].biome === 'T2' && name([bald, near, far])[0].why === 'around it', 'nothing natural: the commonest cover around it');
  ok(name([bald, near], { coverAt:() => ({ ...LC, shrub:.7 }) })[0].biome === 'T3', 'squares without a map count too when they are known'); }
ok(one(map({ tree:.9 }, { koppen:'Af' })) === 'T1', 'tropical forest');
ok(one(map({ shrub:.5 })) === 'T3' && one(map({ shrub:.5 }, { koppen:'BSk' })) === 'T5', 'dry shrub is semi-desert');
{ const shrub = (koppen, ...wc) => one(map({ shrub:.5 }, { koppen, wc }));
  ok(shrub('Dfb', 7, 490, 1000) === 'T5' && shrub('Dfb', 7, 500, 1000) === 'T3', 'dry is an aridity index under 0.5, whatever Köppen says');
  ok(shrub('BSk', 9, 600, 1000) === 'T3', 'nor does Köppen B make a map dry');
  ok(shrub('Csa', 16.5, 300, 1000) === 'T3' && shrub('Csb', 13, 300, 1000) === 'T3', 'warm chaparral with dry summers stays shrubland');
  ok(shrub('Csa', 11, 280, 1000) === 'T5' && shrub('BSh', 18, 280, 1000) === 'T5', 'cold sagebrush with dry summers does not, nor does a hot steppe');
  ok(one(map({ bare:.5 }, { wc:[10, 900, 1000] })) === 'T5', 'bare ground is desert in any climate'); }
ok(one(map({ bare:.5 })) === 'T5' && one(map({ bare:.5 }, { rocky:.5 })) === 'T3', 'bare ground is desert, unless it is rocky');
ok(name([map({ bare:.3 }, { rocky:.2 }), map({ bare:.3 })])[0].cover === 'rocky', 'rocky ground is taken out of bare ground');
ok(one(map({ snowIce:.4 })) === 'T6' && one(map({ wetland:.4 })) === 'TF1' && one(map({ wetland:.4 }, { shores:{ beach:.05 } })) === 'MFT1', 'snow, marsh and tidal marsh');

// water and shores
const wet = (water, lc = { tree:.3 }, o) => one(map(lc, { water, ...o }));
ok(wet({ sea:.6, depthM:50 }) === 'M1' && wet({ sea:.6, depthM:400 }) === 'M2', 'coastal sea to 200 m, then open ocean');
ok(wet({ lake:.4, fresh:.2 }) === 'F2' && wet({ lake:.1, fresh:.5 }) === 'F1', 'lake or river by which covers more');
ok(wet({ lake:.3 }) === 'F2' && wet({ lake:.29 }) === 'T2', 'a map under 30% water keeps its land biome');
ok(wet({ sea:.1 }) === 'MT1' && wet({ sea:.1 }, { tree:.2, builtUp:.4 }) === 'MT3' && wet({ sea:.09 }) === 'T2' && wet({ sea:.3 }) === 'M1', '10 to 30% salt water: shoreline, or a built one');
ok(wet({ sea:.2 }, { mangrove:.5 }) === 'MFT1', 'mangroves before shoreline');

// dungeons
const dg = (kind, o = {}) => map(o.lc || { tree:.9 }, { ...o, kind:'dungeon', dungeon:kind });
ok(one(dg('cave')) === 'S1' && one(dg('mine')) === 'S2' && one(dg('ice-cave')) === 'T6' && one(dg('sewer')) === 'SF2', 'caves, mines, ice caves and sewers');
ok(one(dg('sea-cave')) === 'S1' && one(dg('sea-cave', { water:{ sea:.2 } })) === 'SM1', 'a sea cave needs salt water');
ok(one(dg('mansion')) === 'T7' && one(dg('power-plant')) === 'T7', 'mansions and power plants are urban outside a town');
ok(one(dg('wreck', { water:{ sea:.5 } })) === 'M4' && one(dg('wreck', { water:{ lake:.5 } })) === 'F2', 'a wreck at sea, or in a lake');
ok(one(dg('dive-spot', { water:{ sea:.9, depthM:600 } })) === 'M3' && one(dg('dive-spot', { water:{ sea:.9, depthM:60 } })) === 'M1', 'deep and shallow dive spots');
{ const host = map({ grass:.8 }, { at:{ x:5, y:5 } }), ruin = dg('ruins', { at:{ x:5, y:5 }, lc:{ grass:.8 } }), lone = dg('cemetery', { at:{ x:9, y:9 }, lc:{ tree:.9 } });
  const [h, r, l] = name([host, ruin, lone]);
  ok(h.biome === 'T4' && r.biome === 'T4' && r.why === 'stands on' && l.biome === 'T2', 'ruins and cemeteries take the map they stand on, or their own square'); }
const kinds = Object.keys(require('./dungeonPlace.js').KINDS), host = ['ruins', 'cemetery', 'tower'];
ok(kinds.every(k => host.includes(k) || HN.DUNGEON[k]), 'every kind of dungeon has a rule');
ok(kinds.every(k => HN.BIOMES[one(dg(k))]), 'every answer has a name');
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
