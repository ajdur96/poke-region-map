// Climate fit checks (node encounters/testClimate.js)
'use strict';
const EG = require('./encounterGen.js'), PR = require('./profilesData.js');
const fams = EG.buildFamilies(PR);
const fam = name => fams.find(f => f.rep.name === name);
const zone = (t, r) => ({ climateWC: { annualMeanTempC: t, annualPrecipMm: r } });
let fails = 0;
const check = (msg, ok, v) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg + (v !== undefined ? ' → ' + v.toFixed(3) : '')); if (!ok) fails++; };
const F = (n, t, r) => EG.familyClimateFit(fam(n), zone(t, r));

check('no zone climate → 1', EG.familyClimateFit(fam('natu'), {}) === 1);
{ // no organism: stand-in climate (owner, 2026-12-17, A1 + A2 + B1)
  const on = EG.SET.proxyClimate; EG.SET.proxyClimate = false;
  const noOrg = fams.find(f => !f.climates.length);   // any family still without an organism (Machop had one until the analogues)
  check('family without an organism, stand-in off → 1', EG.familyClimateFit(noOrg, zone(-10, 50)) === 1);
  EG.SET.proxyClimate = on;
  const unk = fams.find(f => !f.climates.length && !Object.keys(f.proxyClimate || {}).length);
  check('no organism and no climate-telling label or type → 1 − proxyEvidence', Math.abs(EG.familyClimateFit(unk, zone(10, 800)) - (1 - EG.SET.proxyEvidence)) < 1e-9);
  const snow = fams.find(f => !f.climates.length && f.proxyClimate && f.proxyClimate.heat && f.proxyClimate.heat[2] < 0);
  check('stand-in: a cold family fits a cold zone better than a hot one', EG.familyClimateFit(snow, zone(-3, 500)) > EG.familyClimateFit(snow, zone(25, 500)));
  check('stand-in never below 1 − proxyEvidence', EG.familyClimateFit(snow, zone(40, 500)) >= 1 - EG.SET.proxyEvidence - 1e-9);
}
check('Natu in its own climate (15 °C, 1,500 mm) ≈ 1', F('natu', 15, 1500) > 0.95, F('natu', 15, 1500));
check('Natu in a cold dry mountain (2 °C, 500 mm) is low', F('natu', 2, 500) < 0.3, F('natu', 2, 500));
check('Cacnea in a desert (20 °C, 200 mm) ≈ 1', F('cacnea', 20, 200) > 0.95, F('cacnea', 20, 200));
check('Cacnea in a rainforest is at its evidence floor (0.6 link → ≥ 0.4)', F('cacnea', 26, 2500) < 0.45, F('cacnea', 26, 2500));
// Numel: basic stage hot desert; Camerupt's Bactrian camel widens the family to cold deserts; Numel's heat axis is flagged
const hot = F('numel', 22, 200), cold = F('numel', 2, 200), wet = F('numel', 2, 1500);
check('Numel family in a hot desert ≈ 1', hot > 0.95, hot);
check('Numel family in a cold desert stays high (Camerupt widens it)', cold > 0.8, cold);
check('Numel family in a cold wet place is lower than a cold desert', wet < cold, wet);
// a weak evolution never relaxes a strong basic stage: Oddish (0.6 mandrake) + Bellossom's weak plant links
const odd = fam('oddish');
const basicOnly = { ...odd, climates: odd.climates.slice(0, 1) };
const far = zone(-5, 100);
check('weak evolutions do not lift Oddish far outside every range',
  EG.familyClimateFit(odd, far) <= EG.familyClimateFit(basicOnly, far) + 0.25, EG.familyClimateFit(odd, far));
check('a stronger evolution never narrows the basic stage (Numel hot desert ≈ 1)', F('numel', 22, 200) > 0.95, F('numel', 22, 200));
check('axis fit is 1 inside the 10–90 range', EG.axisFit(10, [5, 8, 10, 12, 15], false, [1.5, 4]) === 1);
check('axis fit never drops below the floor', EG.axisFit(80, [5, 8, 10, 12, 15], false, [1.5, 4]) >= EG.SET.climateFloor);
// sea temperature (2026-12-14): marine families fade outside their sea range; lakes and families without one are untouched
{ const FS = EG.buildFamilies(PR), fam = n => FS.find(f => f.rep.name === n), zs = (t, sea, lake) => ({ seaTempC:t, water:{ sea, lake, fresh:0, total:sea + lake } });
  const ten = fam('tentacool');
  check('sea fit: tentacool fits a 15 °C sea', EG.familySeaFit(ten, zs(15, .8, 0)) > 0.95, EG.familySeaFit(ten, zs(15, .8, 0)));
  check('sea fit: tentacool fades in a 0 °C sea', EG.familySeaFit(ten, zs(0, .8, 0)) < 0.3, EG.familySeaFit(ten, zs(0, .8, 0)));
  check('sea fit: lake water is untouched', EG.familySeaFit(ten, zs(0, 0, .8)) === 1);
  check('sea fit: no sea temperature → 1', EG.familySeaFit(ten, { water:{ sea:.8, lake:0, fresh:0, total:.8 } }) === 1);
  check('sea fit: a family without marine organisms → 1', EG.familySeaFit(fam('bidoof'), zs(0, .8, 0)) === 1);
  const rat = fam('rattata-alola'), mew = fam('meowth-galar');
  check('regional forms: Alolan Rattata is its own family, grouped with Rattata', rat && rat.group === fam('rattata').id && rat.id !== rat.group);
  check('regional forms: Perrserker evolves within the Galarian Meowth family', mew && mew.members.includes(PR.species.find(s => s.name === 'perrserker').dex));
  check('regional forms: Alolan Raichu is a branch in the Pichu family', fam('pichu').members.includes(PR.species.find(s => s.name === 'raichu-alola').dex));
}
// water tables (owner, 2026-12-17): rainfall ignored on surf and fishing; open water judged within the water present
{
  const wet = fams.find(f => f.rep.methods.surf && f.climates.length && f.repClimate);
  const t = wet.repClimate.heat[2], desert = zone(t, 5);
  check('water tables ignore rainfall (desert rain hurts land fit only)', EG.familyClimateFit(wet, desert, true) > EG.familyClimateFit(wet, desert), EG.familyClimateFit(wet, desert, true));
  check('water tables: heat in range and no rain → 1', Math.abs(EG.familyClimateFit(wet, desert, true) - 1) < 1e-9);
  const hm = { cover:{}, frlg:{}, qualifier:{}, water:{ Lake:0.04, Ocean:0, 'Cave Water':0 } };
  const pond = { habitatMatch:hm, water:{ total:0.04, lake:0.04, sea:0, fresh:0 } };
  const lakeOnly = { habitat:{ Lake:1 } };
  check('a 4% lake square is a full lake for water tables', Math.abs(EG.habitatFit(lakeOnly, pond, true) - 1) < 1e-9);
  check('dungeon water is not rescaled', Math.abs(EG.habitatFit(lakeOnly, { ...pond, dungeon:{} }, true) - 0.04) < 1e-9);
  const harbour = { ...pond, water:{ total:0.28 }, habitatMatch:{ cover:{}, water:{ Ocean:0.28 }, qualifier:{}, frlg:{ Sea:0.28 } } };
  check('Sea scores like Ocean on water tables', EG.habitatFit({ habitat:{ Sea:1 } }, harbour, true) === 1 && EG.habitatFit({ habitat:{ Ocean:1 } }, harbour, true) === 1);
  check('Sea stays off land tables', EG.habitatFit({ habitat:{ Sea:1 } }, harbour) === 0);
}
{ // C3 gate and D1 climate support (owner, 2026-12-17)
  const strong = fams.find(f => f.repClimate && (f.repClimate.ev || 0) >= EG.SET.gateMinEvidence);
  const h = strong.repClimate.heat;
  check('gate: far below the heat range → 0', EG.familyClimateFit(strong, zone(h[0] - EG.SET.gateHeatC - 1, strong.repClimate.moist[2])) === 0);
  check('gate: inside the heat range → above 0', EG.familyClimateFit(strong, zone(h[2], strong.repClimate.moist[2])) > 0);
  const g = EG.SET.gateHeatC; EG.SET.gateHeatC = null;
  check('gate off → never 0', EG.familyClimateFit(strong, zone(h[0] - 30, strong.repClimate.moist[2])) > 0);
  EG.SET.gateHeatC = g;
  const mild = { climateWC:{ annualMeanTempC:14, annualPrecipMm:1000 } }, polar = { climateWC:{ annualMeanTempC:-20, annualPrecipMm:200 } };
  check('climate support: mild zone well supported, polar zone barely', EG.climateSupport(mild, fams) > 0.3 && EG.climateSupport(polar, fams) < 0.05);
  check('climate support: no climate → null', EG.climateSupport({}, fams) === null);
  const base = { climate:{ koppen:'Cfb' }, seaAround:0, landcover:{ tree:0.5, grass:0.5 }, water:{ sea:0, lake:0, fresh:0 } };
  check('harsh climate raises the richness pressure', EG.pressures(base, 0).P > EG.pressures(base, 0.6).P && EG.pressures(base, 0.6).P === EG.pressures(base).P);
}
if (fails) { console.log(fails + ' failed'); process.exit(1); } else console.log('all climate checks passed');
