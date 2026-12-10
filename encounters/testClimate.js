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
check('family without an organism → 1', F('machop', -10, 50) === 1);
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
if (fails) { console.log(fails + ' failed'); process.exit(1); } else console.log('all climate checks passed');
