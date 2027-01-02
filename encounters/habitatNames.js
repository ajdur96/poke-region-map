/*
 * Which habitat each encounter zone belongs to (habitat restoration, docs/decisions/encounters.md > Stage 7).
 *
 * Every map and dungeon gets one biome of the IUCN Global Ecosystem Typology. The player restores a region one biome at a time.
 *   town squares    T7, always; no route is urban
 *   water maps      at least 30% water: named by the kind of water that covers most of it
 *   shores          marsh or mangrove touching the sea, then maps 10 to 30% salt water
 *   other land      the natural cover that stands out most against the region (location quotient), among covers on at least
 *                   10% of the square and a third as big as the largest one. Pavement and crops never name a map.
 *   dungeons        by kind (see DUNGEON); cemeteries, ruins and towers take the biome of the map they stand on
 *
 * Not told apart yet, because the Forge has no data for them: reservoirs and canals (F3), estuaries (FM1), dunes and sea cliffs (MT2).
 *
 * Pure functions, no DOM: runs in the browser (window.HabitatNames) and in Node.
 */
(function (root){
'use strict';

const BIOMES = {
  T1:'Tropical forests', T2:'Temperate and boreal forests', T3:'Shrublands', T4:'Savannas and grasslands', T5:'Deserts and semi-deserts',
  T6:'Polar and alpine', T7:'Urban and farmed land', S1:'Caves', S2:'Mines', SF2:'Sewers', SM1:'Sea caves', TF1:'Swamps and marshes',
  F1:'Rivers and streams', F2:'Lakes', M1:'Coastal sea', M2:'Open ocean', M3:'Deep sea floor', M4:'Shipwrecks',
  MT1:'Shorelines', MT3:'Built shorelines', MFT1:'Tidal marshes and mangroves',
};
// Starting values, to tune
const MIN_COVER = 0.1;                       // a cover names a map only from this share of the whole square (owner)
const MIN_OF_TOP = 1/3;                      // ... and from this share of the map's largest natural cover, so a clearing doesn't name a forest (owner)
const WATER_MAP = 0.3, SHORE_MAP = 0.1;      // share of water that makes a water map; share of sea that makes a shore map (owner)
const DEEP_M = 200;                          // sea deeper than this is open ocean

const NATURAL = ['tree', 'shrub', 'grass', 'bare', 'snowIce', 'wetland', 'mangrove', 'mossLichen'];
const COVERS = [...NATURAL, 'rocky'];        // rocky = bare ground on slopes of hard rock (src/forge/rockyGround.js), taken out of bare

// Dry by the UN's aridity index (owner, 2027-01-02): a year's rain over a year's potential evapotranspiration, under 0.5 (semi-arid or drier).
// Warm places with dry summers (Köppen Cs) keep their shrub as shrubland: that is chaparral, not sagebrush (owner; the 13 °C is Claude's).
// Saved regions from before the Forge had evapotranspiration are judged by Köppen B.
const ARID_INDEX = 0.5, CHAPARRAL_C = 13;
function arid(z){
  const k = z.climate.koppen || '', c = z.climateWC;
  if (!c || !(c.annualPetMm > 0)) return /^B/.test(k);
  return c.annualPrecipMm/c.annualPetMm < ARID_INDEX && !(/^Cs/.test(k) && c.annualMeanTempC >= CHAPARRAL_C);
}
const tropical = z => /^A/.test(z.climate.koppen || '');
const touchesSea = z => z.shores.beach > 0 || z.water.sea > 0;

function coversOf(z){
  const c = Object.fromEntries(NATURAL.map(k => [k, z.landcover[k] || 0]));
  c.rocky = Math.min(c.bare, (z.rocky && z.rocky.share) || 0); c.bare -= c.rocky;
  return c;
}
function coverBiome(cover, z){
  switch (cover){
    case 'tree': return tropical(z) ? 'T1' : 'T2';
    case 'shrub': return arid(z) ? 'T5' : 'T3';                 // sagebrush and other dry shrub is semi-desert steppe (T5.1)
    case 'grass': return 'T4';
    case 'bare': return 'T5';
    case 'rocky': return 'T3';                                  // T3.4 rocky pavements, lava flows and screes
    case 'snowIce': case 'mossLichen': return 'T6';
    case 'wetland': return touchesSea(z) ? 'MFT1' : 'TF1';
    case 'mangrove': return 'MFT1';
  }
}
function waterBiome(z){
  const w = z.water, top = Math.max(w.sea, w.lake, w.fresh);
  if (top === w.sea) return w.depthM > DEEP_M ? 'M2' : 'M1';
  return top === w.lake ? 'F2' : 'F1';
}

const DUNGEON = {
  cave:'S1', volcanic:'S1', 'ice-cave':'T6', mine:'S2', sewer:'SF2', swamp:'TF1',
  mansion:'T7', 'power-plant':'T7', 'trick-house':'T7', landfill:'T7',
  'sea-cave':z => z.water.sea > 0 ? 'SM1' : 'S1',
  'deep-forest':z => tropical(z) ? 'T1' : 'T2',
  wreck:z => z.water.sea >= Math.max(z.water.lake, z.water.fresh) ? 'M4' : waterBiome(z),
  'dive-spot':z => z.water.depthM > DEEP_M ? 'M3' : waterBiome(z),
};

/* res: { zones } from ZoneProfiles, z.rocky added where it was measured; opt.coverAt(x, y): land cover of any square of the region,
   for the squares around a map with nothing natural on it (without it, only the squares that are maps are known).
   -> Map of zone id -> { biome, cover, why }. cover is the land cover that named a land map, else null. */
function nameZones(res, opt = {}){
  const open = res.zones.filter(z => z.kind !== 'dungeon'), out = new Map(), at = new Map(open.map(z => [`${z.square.x},${z.square.y}`, z.landcover]));
  const coverAt = opt.coverAt || ((x, y) => at.get(`${x},${y}`)), covers = new Map(open.map(z => [z, coversOf(z)])), mean = {};
  for (const k of COVERS) mean[k] = open.reduce((a, z) => a + covers.get(z)[k], 0)/(open.length || 1);

  const landCover = z => {
    const c = covers.get(z), top = Math.max(...COVERS.map(k => c[k])), can = COVERS.filter(k => c[k] >= MIN_COVER && c[k] >= MIN_OF_TOP*top);
    if (can.length) return { cover:can.reduce((a, k) => c[k]/mean[k] > c[a]/mean[a] ? k : a), why:'stands out' };
    const sum = Object.fromEntries(NATURAL.map(k => [k, 0]));
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++){
      const l = coverAt(z.square.x + dx, z.square.y + dy); if (l) for (const k of NATURAL) sum[k] += l[k] || 0; }
    return { cover:NATURAL.reduce((a, k) => sum[k] > sum[a] ? k : a), why:'around it' };
  };
  const mapName = z => {
    if (z.kind === 'town') return { biome:'T7', cover:null, why:'town' };
    if (z.water.total >= WATER_MAP) return { biome:waterBiome(z), cover:null, why:'water' };
    const l = landCover(z), biome = coverBiome(l.cover, z);
    if (biome !== 'MFT1' && z.water.sea >= SHORE_MAP){
      const natural = NATURAL.reduce((a, k) => a + (z.landcover[k] || 0), 0);
      return { biome:natural >= z.landcover.builtUp + z.landcover.crop ? 'MT1' : 'MT3', cover:null, why:'shore' };
    }
    return { biome, ...l };
  };
  for (const z of open) out.set(z.id, mapName(z));
  for (const z of res.zones) if (z.kind === 'dungeon'){
    const rule = DUNGEON[z.dungeon.kind];
    out.set(z.id, rule ? { biome:typeof rule === 'function' ? rule(z) : rule, cover:null, why:'dungeon' } : { ...mapNameAt(z), why:'stands on' });
  }
  return out;

  // the map a landmark stands on; a landmark off the routes is judged from its own square
  function mapNameAt(z){
    const host = open.find(o => o.square.x === z.square.x && o.square.y === z.square.y);
    if (host) return out.get(host.id);
    covers.set(z, coversOf(z)); return mapName(z);
  }
}

const api = { BIOMES, MIN_COVER, MIN_OF_TOP, WATER_MAP, SHORE_MAP, DEEP_M, ARID_INDEX, CHAPARRAL_C, DUNGEON, nameZones };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.HabitatNames = api;
})(typeof self !== 'undefined' ? self : this);
