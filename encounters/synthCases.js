/* Synthetic regions for the validation harness (Stage 8 synthetic cases). Each case is a zone file in the same
   shape as the Forge export (regionMapForge-zones/1), built from land cover shares through ZoneProfiles.habitatMatch,
   so the generator sees exactly what it would see from a real export. Climate values are typical of the named
   Köppen class (Claude's starting values, not measured). */
'use strict';
const ZP = require('./zoneProfiles.js');

const LC = ['tree', 'shrub', 'grass', 'crop', 'builtUp', 'bare', 'snowIce', 'water', 'wetland', 'mangrove', 'mossLichen'];

/* One zone from a short spec: lc (land cover shares), water { sea, lake, fresh }, shores, terrain, kg, climate. */
function zone(i, spec){
  const lc = Object.fromEntries(LC.map(k => [k, spec.lc[k] || 0]));
  const w = { sea:0, lake:0, fresh:0, ...(spec.water || {}) }, total = w.sea + w.lake + w.fresh;
  lc.water = total;
  const sh = { riverside:0, beach:0, waterEdge:0, ...(spec.shores || {}) };
  const t = { sea:w.sea, land:1, hill:0, mountain:0, peak:0, ...(spec.terrain || {}) };
  const s = { ...lc, seaWater:w.sea, lakeWater:w.lake, freshWater:w.fresh, ...sh };
  const match = ZP.habitatMatch(s, t, spec.kg);
  const green = lc.tree + lc.shrub + lc.grass + lc.wetland + lc.mangrove + lc.mossLichen;
  const kind = spec.kind || 'route';
  return { id:`${kind}-${i}-${i}-0`, index:i, kind, ownerId:i, owner:spec.name, name:spec.name, square:{ x:i, y:0 },
    landcover:lc, water:{ ...w, total }, shores:sh, terrain:t, seaAround:spec.seaAround ?? w.sea,
    elevationM:{ mean:spec.elev ?? 50, min:spec.elev ?? 50, max:(spec.elev ?? 50) + 20 },
    climate:{ koppen:spec.kg, mix:[[spec.kg, 1]] }, ndvi:null,
    methods:{ grass:kind === 'town' ? green > 0.05 : 1 - total > 0.05, surf:total > 0.02, fish:total > 0.02,
              rockSmash:match.cover.Rocky > 0.15 || match.qualifier.Mountain > 0.3 },
    habitatMatch:match, climateWC:spec.climate || null, seaTempC:spec.seaTempC ?? null };
}
const region = (name, specs) => ({ format:'regionMapForge-zones/1', regionName:name, synthetic:true, seed:1, kmPerSquare:1,
  zones:specs.map((s, i) => zone(i, s)) });

// climate by Köppen class (approximate annual means)
const CF = { Cfa:{ annualMeanTempC:15, annualPrecipMm:1100 }, BWh:{ annualMeanTempC:24, annualPrecipMm:60 },
             Af:{ annualMeanTempC:26, annualPrecipMm:2600 } };

function buildAll(){
  const isl = { kg:'Af', climate:CF.Af, seaTempC:27, seaAround:0.8 };
  const urban = { kg:'Cfa', climate:CF.Cfa };
  const desert = { kg:'BWh', climate:CF.BWh };
  return {
    // tiny island: one town and two routes, mostly sea around
    'Synthetic tiny island':region('Synthetic tiny island', [
      { ...isl, name:'Isle Town', kind:'town', lc:{ builtUp:0.4, tree:0.2, grass:0.1 }, water:{ sea:0.3 }, shores:{ beach:0.2 } },
      { ...isl, name:'Isle Route 1', lc:{ tree:0.5, grass:0.1, shrub:0.1 }, water:{ sea:0.3 }, shores:{ beach:0.15 } },
      { ...isl, name:'Isle Route 2', lc:{ tree:0.2, bare:0.1, shrub:0.1 }, water:{ sea:0.6 }, shores:{ beach:0.25 }, terrain:{ hill:0.5 } },
    ]),
    // fully urban: every square nearly all built up, a little park and a canal
    'Synthetic fully urban':region('Synthetic fully urban', [0, 1, 2, 3, 4, 5].map(i => ({ ...urban,
      name:i < 2 ? `Metro ${i + 1}` : `Metro Road ${i - 1}`, kind:i < 2 ? 'town' : 'route',
      lc:{ builtUp:0.9, grass:0.04, tree:0.03 }, water:i === 3 ? { fresh:0.03 } : {}, shores:i === 3 ? { riverside:0.05 } : {} }))),
    // desert with one pond
    'Synthetic desert pond':region('Synthetic desert pond', [
      { ...desert, name:'Dune Town', kind:'town', lc:{ builtUp:0.3, bare:0.6, shrub:0.1 } },
      { ...desert, name:'Dune Route 1', lc:{ bare:0.85, shrub:0.15 } },
      { ...desert, name:'Dune Route 2', lc:{ bare:0.6, shrub:0.2, grass:0.05 }, water:{ lake:0.1 }, shores:{ waterEdge:0.08 } },
      { ...desert, name:'Dune Route 3', lc:{ bare:0.7, shrub:0.1 }, terrain:{ hill:0.4, mountain:0.3 }, elev:600 },
    ]),
  };
}
module.exports = { zone, region, buildAll };
