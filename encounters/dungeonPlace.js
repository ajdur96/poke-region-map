/*
 * Dungeon placement, plan B (dungeon decisions log, 2026-12-12).
 *
 * Real features first (OpenStreetMap / Wikidata points: cave entrances, mines, ruins, cemeteries, power plants,
 * wastewater plants, landfills, wrecks, volcanoes, glaciers; peaks become caves; forested parks can become deep
 * forests), terrain detectors filling the gaps (cave, sea cave, ice cave, deep forest, swamp).
 *
 * Rules (owner):
 *   - at least one dungeon per route (on one of its own squares), at most one per square, regional cap
 *     = routes × 1.5, at most 24;
 *   - any dungeon type may sit in a town square;
 *   - a kind of dungeon repeats only up to its number of distinct looks (LOOKS below; e.g. two cemeteries
 *     because Mt. Pyre and Pokémon Tower look different, one swamp); looks shared by two kinds (a mine dug like
 *     Rusturf Tunnel) are used up once. Wrecks and dive spots are the exception: they repeat freely (REPEATS);
 *   - a route that runs mostly over open water gets its landmark out there, a real wreck or a stand-in: a wreck and a dive spot in turn;
 *   - names: the real feature's name; terrain sites take the nearest real feature's name plus the type.
 * Claude's choices (starting values, to tune): detector formulas and weights below; caves are treated as
 * non-karst until karst data is in, so no two cave-type dungeons sit next to each other; extras need a score of
 * at least EXTRA_MIN; a route with no candidate at all is reported, never given an implausible dungeon.
 *
 * Pure functions, no DOM: runs in the browser (window.DungeonPlace) and in Node (module.exports) for tests.
 */
(function (root) {
'use strict';

const VERSION = 'dungeons-b1';

// Distinct looks per kind (provisional, from the tileset inventory; to confirm with the rendered contact sheet).
// A look id used by two kinds is one look: whichever kind takes it first uses it up.
const LOOKS = {
  cave:        ['granite', 'rusturf', 'meteor-falls', 'victory-road-e', 'mt-moon', 'rock-tunnel', 'diglett', 'navel-e', 'navel-silver', 'navel-gold'],
  'sea-cave':  ['shoal', 'seafloor', 'cerulean'],
  'ice-cave':  ['seafoam', 'shoal-ice'],
  volcanic:    ['fiery-path', 'ruby-path'],
  mine:        ['rusturf', 'diglett', 'rock-tunnel'],
  ruins:       ['regi', 'tanoby', 'mirage-tower', 'dotted-hole'],
  'deep-forest': ['petalburg-woods', 'viridian-forest', 'berry-forest', 'pattern-bush'],
  swamp:       ['swamp'],
  cemetery:    ['mt-pyre', 'pokemon-tower'],
  mansion:     ['pokemon-mansion'],
  'power-plant': ['power-plant', 'new-mauville'],
  sewer:       ['sewer'],
  landfill:    ['landfill'],
  wreck:       ['abandoned-ship'],
  'dive-spot': ['sealed-chamber'],
  tower:       ['sky-pillar'],
  'trick-house': ['trick-house'],
};
// Kinds that share one look as often as needed (owner, 2026-12-21: wrecks give water routes texture and keep land uncrowded)
const REPEATS = new Set(['wreck', 'dive-spot']);
// kind → encounter archetype (dungeon_affinity_v1.json) and the word added to a borrowed name
const KINDS = {
  cave:        { archetype:'cave',        word:'Cave',        caveLike:true },
  'sea-cave':  { archetype:'sea-cave',    word:'Sea Cave',    caveLike:true },
  'ice-cave':  { archetype:'ice-cave',    word:'Ice Cave',    caveLike:true },
  volcanic:    { archetype:'volcanic',    word:'Lava Cave',   caveLike:true },
  mine:        { archetype:'mine',        word:'Mine' },
  ruins:       { archetype:'ruins',       word:'Ruins' },
  'deep-forest': { archetype:'deep-forest', word:'Woods' },
  swamp:       { archetype:'swamp',       word:'Marsh' },
  cemetery:    { archetype:'haunted',     word:'Cemetery' },
  mansion:     { archetype:'haunted',     word:'Manor' },
  'power-plant': { archetype:'industrial', word:'Power Plant' },
  sewer:       { archetype:'sewer',       word:'Sewers' },
  landfill:    { archetype:'sewer',       word:'Landfill' },
  wreck:       { archetype:'ship',        word:'Wreck' },
  'dive-spot': { archetype:'sea-cave',    word:'Dive Spot' },   // deep water with a cavern below
  tower:       { archetype:'sacred',      word:'Tower' },
  'trick-house': { archetype:'base',      word:'Trick House' },
};
// real places that stand for something else (a monument is a tower, a museum a trick house) yield to a real dungeon
const STAND_FOR = { tower:0.8, 'trick-house':0.6 };
const FEATURE_SCORE = 1.0, PEAK_SCORE = 0.7, PARK_SCORE = 0.75;   // real features beat terrain (terrain tops out ~0.9)
const EXTRA_MIN = 0.35;          // extras need at least this score
// kinds that can stand anywhere when a route has nothing that fits (built or human-made places)
const ANYWHERE = ['cemetery', 'mansion', 'ruins', 'power-plant', 'sewer', 'landfill', 'mine'];
const ROUTE_MIN = 0.05;          // anything above this can serve a route that has nothing better
const TRAILHEAD_BONUS = 0.15;    // a dungeon where a route's path meets a wild square doubles as its trailhead
const REPEAT_FACTOR = 0.8;       // extras: each earlier dungeon of the same kind lowers the score
const NEW_KIND_BONUS = 1.25;     // extras: kinds the region doesn't have yet
const OFF_ROUTE_FACTOR = 0.85;   // extras off the routes need a short dead-end route, so they rank a little lower
const OPEN_WATER = 0.9;          // sea share from which a square counts as open water
const WRECK_SCORE = 0.5;         // a stand-in wreck on a water route; real wrecks score FEATURE_SCORE
const MAX_SPUR = 3;              // …and stay within this many squares of a route

const clamp01 = v => Math.max(0, Math.min(1, v));
const r3 = v => Math.round(v*1000)/1000;
const isPolar = k => /^E/.test(k || '');

/* Terrain detector scores for one square profile (ZoneProfiles zone shape). */
function terrainScores(z){
  const lc = z.landcover || {}, t = z.terrain || {}, w = z.water || {}, sh = z.shores || {};
  const relief = clamp01(0.5*(t.hill || 0) + (t.mountain || 0) + (t.peak || 0));
  const bare = lc.bare || 0, land = 1 - (t.sea || 0);
  const out = {};
  if (land < 1 - OPEN_WATER) return out;
  out.cave = clamp01(0.85*relief + 0.3*bare*(0.4 + relief));
  const coastal = (w.sea || 0) > 0.05 && (z.seaAround || 0) > 0.12 && (z.seaAround || 0) < 0.9;
  if (coastal) out['sea-cave'] = clamp01((0.6*relief + 0.6*bare + 0.15)*(0.5 + (sh.beach || 0)));
  const ice = (lc.snowIce || 0) + (isPolar(z.climate && z.climate.koppen) ? 0.3 : 0);
  if (ice > 0.1 && relief > 0.15) out['ice-cave'] = clamp01(ice*(0.5 + relief));
  if ((lc.tree || 0) >= 0.55 && (lc.builtUp || 0) <= 0.15) out['deep-forest'] = clamp01((lc.tree - 0.5)*1.8);
  const wet = (lc.wetland || 0) + (lc.mangrove || 0);
  if (wet >= 0.12) out.swamp = clamp01(wet*2);
  for (const k in out) out[k] = r3(out[k]);
  return out;
}

/* A desert: dry climate and mostly bare ground. Ruins there open in the Mirage Tower (owner, 2026-12-22). */
const isDesert = z => /^BW/.test((z.climate && z.climate.koppen) || '') && ((z.landcover || {}).bare || 0) >= 0.4;

/* A cave feature becomes a sea cave on the coast or an ice cave in snow, when that terrain says so. */
function refineCave(z){
  const lc = z.landcover || {}, w = z.water || {};
  if ((lc.snowIce || 0) > 0.2 || isPolar(z.climate && z.climate.koppen)) return 'ice-cave';
  if ((w.sea || 0) > 0.15 && (z.seaAround || 0) > 0.2) return 'sea-cave';
  return 'cave';
}

function hashSeed(seed, a, b){ let h = (seed*2654435761 + a*40503 + b*69069) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; return h/4294967296; }

/* inp: {
     gridW, gridH, seed,
     squares: [zone profile per square] (ZoneProfiles shape: square{x,y}, landcover, terrain, water, shores, climate, seaAround),
     routes:  [{ id, name, squares:[{x,y}] }],
     towns:   [{ id, name, squares:[{x,y}] }]   (any kind may go in a town square),
     features:[{ kind, name, x, y, real:true, source }]  kind in KINDS, or 'peak' / 'park'; x,y = square,
     namers:  [{ name, x, y, natural }]          real names to borrow (peaks, lakes, parks, towns…),
     trailheadSquares: [{x,y}]                    squares where a route's path meets a wild square,
     reserved: [{x,y}]                            squares that already hold a landmark (lakes, locked ones),
     cap }                                        default: routes × 1.5, at most 24
   Returns { version, cap, dungeons:[…], unmetRoutes:[…], notes:[…] } */
function placeDungeons(inp){
  const W = inp.gridW, key = (x, y) => y*W + x, seed = inp.seed || 1;
  const sq = new Map((inp.squares || []).map(z => [key(z.square.x, z.square.y), z]));
  const routes = (inp.routes || []).filter(r => r && r.squares && r.squares.length);
  const cap = inp.cap != null ? inp.cap : Math.min(24, Math.round(routes.length*1.5));
  const notes = [];
  const trail = new Set((inp.trailheadSquares || []).map(q => key(q.x, q.y)));
  const reserved = new Set((inp.reserved || []).map(q => key(q.x, q.y)));

  // --- candidates: best score per square and kind ---
  const cand = new Map();          // square key → Map(kind → { score, name, source, real })
  const put = (x, y, kind, score, name, source, real, borrow = false) => {
    if (!KINDS[kind] || x < 0 || y < 0 || x >= W || y >= inp.gridH) return;
    const k = key(x, y); if (!cand.has(k)) cand.set(k, new Map());
    const m = cand.get(k), old = m.get(kind);
    if (!old || score > old.score || (score === old.score && real && !old.real)) m.set(kind, { score, name, source, real, borrow });
  };
  for (const z of sq.values()){
    const s = terrainScores(z);
    for (const kind in s) if (s[kind] > 0) put(z.square.x, z.square.y, kind, s[kind], null, 'terrain', false);
  }
  for (const f of inp.features || []){
    const z = sq.get(key(f.x, f.y)); if (!z) continue;
    if (f.kind === 'peak' || f.kind === 'park'){
      // a mountain or a park is bigger than a point: its cave mouth or woods may open in a neighbouring square too
      // (scored a little lower), so a route passing at its foot can use it
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++){
        const zz = sq.get(key(f.x + dx, f.y + dy)); if (!zz) continue;
        const near = dx || dy ? 0.9 : 1;
        if (f.kind === 'peak'){
          const relief = clamp01(0.5*(zz.terrain.hill || 0) + (zz.terrain.mountain || 0) + (zz.terrain.peak || 0));
          if (relief > 0.1 || !(dx || dy)) put(f.x + dx, f.y + dy, refineCave(zz), r3((PEAK_SCORE + 0.3*relief)*near), f.name, f.source || 'peak', true, true);
        } else if ((zz.landcover.tree || 0) >= 0.5) put(f.x + dx, f.y + dy, 'deep-forest', r3((PARK_SCORE + 0.2*(zz.landcover.tree - 0.5))*near), f.name, f.source || 'park', true, true);
      }
    } else {
      const kind = f.kind === 'cave' ? refineCave(z) : f.kind;
      put(f.x, f.y, kind, (STAND_FOR[kind] || FEATURE_SCORE) + (f.wikidata ? 0.1 : 0), f.name, f.source || 'osm', true);
    }
  }
  // a terrain-only cave never crowds out a real one next to it (non-karst spacing would block the real one)
  const realCave = [...cand].filter(([, m]) => [...m].some(([kind, c]) => c.real && KINDS[kind].caveLike)).map(([k]) => k);
  for (const [k, m] of cand) for (const [kind, c] of [...m]) if (!c.real && KINDS[kind].caveLike &&
      realCave.some(r => r !== k && Math.max(Math.abs(r % W - k % W), Math.abs(Math.floor(r/W) - Math.floor(k/W))) <= 1)) m.delete(kind);
  for (const k of trail) if (cand.has(k)) for (const c of cand.get(k).values()) c.score = r3(c.score + TRAILHEAD_BONUS);

  // --- placement state ---
  const used = new Set(), lookUsed = new Set(), placed = [], kindCount = {};
  const freeLook = kind => REPEATS.has(kind) ? LOOKS[kind][0] : LOOKS[kind].find(l => !lookUsed.has(l));
  const caveNear = (x, y) => placed.some(d => KINDS[d.kind].caveLike && Math.max(Math.abs(d.square.x - x), Math.abs(d.square.y - y)) <= 1);
  const allowed = (k, kind) => {
    if (used.has(k) || reserved.has(k) || !freeLook(kind)) return false;
    const x = k % W, y = (k - x)/W;
    return !(KINDS[kind].caveLike && caveNear(x, y));
  };
  // town squares belong to their town, not to the routes that end there: a dungeon in a town is the town's, and it
  // doesn't count as a landmark of every route touching the town
  const townSq = new Set((inp.towns || []).flatMap(t => (t.squares || []).map(q => key(q.x, q.y))));
  const routeOf = new Map();
  routes.forEach(r => r.squares.forEach(q => { const k = key(q.x, q.y); if (townSq.has(k)) return; if (!routeOf.has(k)) routeOf.set(k, []); routeOf.get(k).push(r.id); }));
  const options = (keys, min) => {
    const out = [];
    for (const k of keys){ const m = cand.get(k); if (!m) continue;
      for (const [kind, c] of m) if (c.score >= min && allowed(k, kind)) out.push({ k, kind, c }); }
    return out;
  };
  const take = (o, why) => {
    const look = freeLook(o.kind), x = o.k % W, y = (o.k - x)/W;
    used.add(o.k); lookUsed.add(look); kindCount[o.kind] = (kindCount[o.kind] || 0) + 1;
    placed.push({ square:{ x, y }, kind:o.kind, archetype:KINDS[o.kind].archetype, look, score:r3(o.c.score),
                  source:o.c.real ? o.c.source : 'terrain', realName:o.c.name || null, borrowName:!!o.c.borrow, why,
                  routeIds:routeOf.get(o.k) || [], onRoute:routeOf.has(o.k), inTown:townSq.has(o.k), trailhead:trail.has(o.k),
                  weak:o.c.score < EXTRA_MIN, floors:3,
                  ...(o.kind === 'ruins' && sq.has(o.k) && isDesert(sq.get(o.k)) ? { entrance:'desert-ruins' } : {}) });   // its look on the overworld (overworld/landmarks.json) when the kind alone doesn't say
  };
  const tieBreak = o => hashSeed(seed, o.k, o.kind.length)*1e-3;

  // --- 1) one per route, most constrained routes first ---
  const routeKeys = r => [...new Set(r.squares.map(q => key(q.x, q.y)))].filter(k => !townSq.has(k));
  const openWater = k => sq.has(k) && (sq.get(k).terrain.sea || 0) >= OPEN_WATER;
  const mostlyWater = r => { const all = routeKeys(r); return all.length > 0 && all.filter(openWater).length*2 >= all.length; };
  // stand-ins (wreck, dive spot, wreck, ...) only along the routes that cross open water, never as extras: empty sea stays empty.
  // The middle of the crossing scores highest, so it stands clear of both shores.
  let crossings = 0;
  for (const r of routes){
    if (!mostlyWater(r)) continue;
    const own = routeKeys(r).filter(k => openWater(k) && routeOf.get(k).length === 1);
    if (!own.length) continue;
    const standIn = crossings++ % 2 ? 'dive-spot' : 'wreck';
    own.forEach((k, i) => put(k % W, Math.floor(k/W), standIn, r3(WRECK_SCORE - 0.1*Math.abs(2*(i + 0.5)/own.length - 1)), null, 'terrain', false));
  }
  const order = routes.map(r => ({ r, n:options(routeKeys(r), EXTRA_MIN).length })).sort((a, b) => a.n - b.n);
  const unmet = [];
  const later = [], shared = [];
  // One landmark per route (owner, 2026-12-13): the route's dungeon goes on a square no other route uses, at the
  // route's trailhead (where its path meets a wild square) when it has one.
  const tiers = r => { const all = routeKeys(r), own = all.filter(k => routeOf.get(k).length === 1), th = own.filter(k => trail.has(k));
    return [mostlyWater(r) ? own.filter(openWater) : [], th, own].filter(t => t.length); };     // never a square another route also uses (it would be theirs too)
  for (const { r } of order){                      // pass 1: routes with a good fit
    const keys = routeKeys(r);
    if (placed.some(d => keys.includes(key(d.square.x, d.square.y)))) continue;   // already has one on its squares
    let opts = [];
    for (const t of tiers(r)){ opts = options(t, EXTRA_MIN); if (opts.length) break; }
    if (!opts.length){ later.push({ r }); continue; }
    opts.sort((a, b) => (b.c.score + tieBreak(b)) - (a.c.score + tieBreak(a)));
    take(opts[0], `route ${r.name}`);
  }
  for (const { r } of later){                      // pass 2, once the region's kinds are known
    if (placed.some(d => routeKeys(r).includes(key(d.square.x, d.square.y)))) continue;
    const keys = routeKeys(r).filter(k => routeOf.get(k).length === 1);
    if (!keys.length){ shared.push(r.name); continue; }   // every square is shared with other routes, whose landmarks it already passes
    // Nothing fits well (owner, 2026-12-12): it needn't be the best fit — give the route something the region
    // doesn't have yet. First a weak candidate of a new kind, then a built kind the region lacks (it can stand
    // anywhere: a cemetery, a manor, a power plant…) on the route's most built-up land square, then any weak one.
    const weak = options(keys, ROUTE_MIN), fresh = weak.filter(o => !kindCount[o.kind]);
    if (fresh.length){ fresh.sort((a, b) => (b.c.score + tieBreak(b)) - (a.c.score + tieBreak(a))); take(fresh[0], `route ${r.name} (new kind)`); continue; }
    const land = keys.filter(k => sq.has(k) && !used.has(k) && !reserved.has(k) && (sq.get(k).terrain.sea || 0) < 0.6)
      .sort((a, b) => (sq.get(b).landcover.builtUp || 0) - (sq.get(a).landcover.builtUp || 0));
    const novel = ANYWHERE.filter(kind => !kindCount[kind] && freeLook(kind))
      .sort((a, b) => hashSeed(seed, keys[0], ANYWHERE.indexOf(a)) - hashSeed(seed, keys[0], ANYWHERE.indexOf(b)));
    if (land.length && novel.length){ take({ k:land[0], kind:novel[0], c:{ score:ROUTE_MIN, name:null, source:'terrain', real:false } }, `route ${r.name} (new kind, no data)`); continue; }
    if (weak.length){ weak.sort((a, b) => (b.c.score + tieBreak(b)) - (a.c.score + tieBreak(a))); take(weak[0], `route ${r.name} (weak)`); continue; }
    unmet.push({ id:r.id, name:r.name });
  }
  if (placed.length > cap) notes.push(`${placed.length} routes needed a dungeon, more than the cap of ${cap}: every route kept its dungeon.`);

  // --- 2) extras by score, with variety ---
  const routeSq = [...routeOf.keys()].map(k => ({ x:k % W, y:Math.floor(k/W) }));
  const spur = k => { const x = k % W, y = Math.floor(k/W); let best = Infinity;
    for (const q of routeSq) best = Math.min(best, Math.max(Math.abs(q.x - x), Math.abs(q.y - y))); return best; };
  const spurOf = new Map([...cand.keys()].map(k => [k, routeOf.has(k) ? 0 : spur(k)]));
  while (placed.length < cap){
    // extras stand off the routes (one landmark per route), each on its own short dead-end route
    const opts = options([...cand.keys()].filter(k => spurOf.get(k) >= 1 && spurOf.get(k) <= MAX_SPUR), EXTRA_MIN);
    if (!opts.length) break;
    const val = o => o.c.score*(kindCount[o.kind] ? REPEAT_FACTOR ** kindCount[o.kind] : NEW_KIND_BONUS)*(spurOf.get(o.k) ? OFF_ROUTE_FACTOR : 1) + tieBreak(o);
    opts.sort((a, b) => val(b) - val(a));
    take(opts[0], 'extra');
  }
  if (shared.length) notes.push(`${shared.length} route${shared.length > 1 ? 's run' : ' runs'} entirely on squares other routes use, so ${shared.length > 1 ? 'they get' : 'it gets'} no landmark of ${shared.length > 1 ? 'their' : 'its'} own: ${shared.join(', ')}.`);
  if (unmet.length) notes.push(`${unmet.length} route${unmet.length > 1 ? 's have' : ' has'} no square that fits any dungeon: ${unmet.map(u => u.name).join(', ')}.`);
  const weak = placed.filter(d => d.weak).length;
  if (weak) notes.push(`${weak} dungeon${weak > 1 ? 's are' : ' is'} a weak fit, placed only because a route had nothing better.`);

  // --- names ---
  // a name that already says what kind of place it is ("Echo Cave", "Starfall Ruins") isn't lent to another kind
  const typeWord = new RegExp(`\\b(${[...new Set(Object.values(KINDS).map(k => k.word.split(' ').pop()))].join('|')}|Caves|Cavern|Mines)\\b`, 'i');
  const namers = (inp.namers || []).filter(n => n.name && !typeWord.test(n.name));
  const taken = new Set((inp.takenNames || []));
  for (const d of placed){
    const word = KINDS[d.kind].word;
    if (d.realName){      // the feature's own name; a peak or park lends its name plus the type ("Mt. Rogers Cave")
      const nm = d.borrowName && !new RegExp(`\\b${word}\\b`, 'i').test(d.realName) ? `${d.realName} ${word}` : d.realName;
      if (!taken.has(nm)){ d.name = nm; if (d.borrowName) d.namedAfter = d.realName; taken.add(nm); continue; }
    }
    const near = namers.map(n => ({ n, d:Math.hypot(n.x - d.square.x, n.y - d.square.y) - (n.natural ? 0.5 : 0) }))
      .sort((a, b) => a.d - b.d);
    let name = null;
    for (const { n } of near){ const cand2 = new RegExp(`\\b${word}\\b`, 'i').test(n.name) ? n.name : `${n.name} ${word}`;
      if (!taken.has(cand2)){ name = cand2; break; } }
    d.name = name || null; d.namedAfter = name ? name.replace(new RegExp(`\\s*${word}$`), '') : null;
    if (name) taken.add(name);
  }
  placed.forEach((d, i) => { d.id = `dg${i}`; });
  return { version:VERSION, cap, dungeons:placed, unmetRoutes:unmet, notes, looksUsed:[...lookUsed],
           kinds:Object.fromEntries(Object.entries(kindCount).sort((a, b) => b[1] - a[1])) };
}

/* OpenStreetMap tags → dungeon feature kind (or 'peak' / 'park'), or null. */
function osmKind(t){
  if (!t) return null;
  if (t.natural === 'cave_entrance') return 'cave';
  if (t.natural === 'volcano') return 'volcanic';
  if (t.natural === 'glacier') return 'ice-cave';
  if (t.natural === 'peak') return 'peak';
  if (t.landuse === 'quarry' || t.man_made === 'adit' || t.man_made === 'mineshaft' || t.historic === 'mine') return 'mine';
  if (t.historic === 'wreck' || t['seamark:type'] === 'wreck') return 'wreck';
  if (/^(ruins|archaeological_site|castle|fort)$/.test(t.historic || '')) return 'ruins';
  if (t.landuse === 'cemetery' || t.amenity === 'grave_yard') return 'cemetery';
  if (t.historic === 'manor' || t['abandoned:building'] || t['disused:building'] === 'house') return 'mansion';
  if (t.power === 'plant') return 'power-plant';
  if (t.man_made === 'wastewater_plant') return 'sewer';
  if (t.landuse === 'landfill') return 'landfill';
  if (/^(lighthouse|obelisk)$/.test(t.man_made || '') || (t.man_made === 'tower' && t['tower:type'] === 'observation') || t.historic === 'monument') return 'tower';
  if (t.tourism === 'museum') return 'trick-house';
  return null;
}
/* Overpass query for the dungeon features inside a "s,w,n,e" box. Named features only where unnamed ones are
   common and useless (cemeteries, quarries); cave entrances and wrecks are kept even without a name. */
function overpassQuery(bb){
  return `[out:json][timeout:40];(
    nwr["natural"="cave_entrance"](${bb});
    nwr["natural"~"^(volcano|glacier)$"]["name"](${bb});
    nwr["landuse"="quarry"]["name"](${bb}); nwr["man_made"~"^(adit|mineshaft)$"](${bb}); nwr["historic"="mine"](${bb});
    nwr["historic"~"^(ruins|archaeological_site|castle|fort|manor)$"]["name"](${bb});
    nwr["historic"="wreck"](${bb}); nwr["seamark:type"="wreck"]["name"](${bb});
    nwr["landuse"="cemetery"]["name"](${bb}); nwr["amenity"="grave_yard"]["name"](${bb});
    nwr["abandoned:building"]["name"](${bb});
    nwr["power"="plant"]["name"](${bb}); nwr["man_made"="wastewater_plant"](${bb}); nwr["landuse"="landfill"](${bb});
    nwr["man_made"~"^(lighthouse|obelisk)$"]["name"](${bb}); nwr["man_made"="tower"]["tower:type"="observation"]["name"](${bb});
    nwr["historic"="monument"]["name"](${bb}); nwr["tourism"="museum"]["name"](${bb});
  );out center tags 600;`;
}
/* Existing landmark records (bundled data, OSM landmarks, Wikidata) → features: peaks become caves,
   parks may become deep forests, caves / ruins / volcanoes / glaciers count directly. */
function landmarkKind(l){
  const k = ((l.kind || '') + ' ' + (l.name || '')).toLowerCase();
  if (/\bvolcano\b/.test(k)) return 'volcanic';
  if (/\bglacier\b/.test(k)) return 'ice-cave';
  if (/\bcave\b|cavern/.test(k)) return 'cave';
  if (/\b(peak|mountain|summit|massif|hill)\b/.test(l.kind || '') || l.kind === 'peak') return 'peak';
  if (/\b(ruins|archaeological site|castle|fort|fortress)\b/.test(l.kind || '')) return 'ruins';
  if (/national park|nature reserve|protected area|forest|park/.test(l.kind || '')) return 'park';
  return null;
}
const isLake = l => /\b(lake|reservoir)\b/i.test(l.kind || '') || (l.natural && /\b(lake|reservoir|pond)\b/i.test(l.name || '') && !l.kind);

/* Does a cave go up, as a mountain, or down? 'up', 'down', or null for a dungeon that isn't a cave (owner, 2026-12-23).
   A cave with a real mountain's or hill's name goes up, wherever it stands. So does one on the region's highest real
   ground: the top class of natural breaks (highGround) over its land squares. Sea caves go up only by name, mines never, volcanoes always.
   hills: names of the region's real mountains and hills; elev: the square's mean height (m); high: the region's highGround. */
const FIT = 0.9, plain = s => ` ${String(s || '').toLowerCase().replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
// Where a region's high ground starts, in metres: natural breaks (Fisher and Jenks) on its land squares' heights, with the
// fewest classes whose goodness of variance fit reaches FIT, so the terrain sets the share (owner, 2026-12-23: "systematically
// choose a percentage"). null where the land is level.
function highGround(land){
  const v = [...land].sort((a, b) => a - b), n = v.length, sum = [0], sq = [0];
  v.forEach((x, i) => { const y = x - v[0]; sum.push(sum[i] + y); sq.push(sq[i] + y*y); });
  const spread = (i, j) => sq[j] - sq[i] - (sum[j] - sum[i])**2/(j - i), all = n ? spread(0, n) : 0; if (n < 2 || v[0] === v[n - 1]) return null;
  let cost = Array.from({ length:n + 1 }, (_, j) => j ? spread(0, j) : Infinity);
  for (let k = 2; k <= n; k++){
    const next = new Array(n + 1).fill(Infinity); let from = 0;
    for (let j = k; j <= n; j++) for (let i = k - 1; i < j; i++){ const c = cost[i] + spread(i, j); if (c < next[j]){ next[j] = c; if (j === n) from = i; } }
    cost = next; if (1 - cost[n]/all >= FIT) return v[from];
  }
  return v[n - 1];
}
function caveGoes(kind, names, hills, elev, high){
  if (kind === 'mine') return 'down';                              // always, whatever its name (owner, 2026-12-23)
  if (kind === 'volcanic') return 'up';                            // always: a volcano is a mountain (same day)
  if (!['cave', 'sea-cave', 'ice-cave'].includes(kind)) return null;
  const own = names.filter(Boolean).map(plain);
  if (hills.some(h => plain(h).trim() && own.some(n => n.includes(plain(h))))) return 'up';
  return kind !== 'sea-cave' && elev != null && high != null && elev >= high ? 'up' : 'down';
}
const isHill = l => /\b(peak|mountain|summit|massif|hill|volcano)\b/.test(l.kind || '');

/* The three encounter zones of one dungeon (one per floor), built on the profile of the square it stands in.
   surface: that square's zone profile (with climateWC if the Forge has climate); dg: { kind, archetype };
   owner: { id, name } (the landmark). Deep floors of caves and buildings are sheltered: only the yearly mean
   temperature counts, no rainfall (dungeon decisions log). Caves and indoor dungeons are Night-only (decided);
   deep forests and swamps keep all four times. A cave that goes up (dg.goes) counts its floors upwards. */
const UNDER = new Set(['cave', 'sea-cave', 'ice-cave', 'volcanic', 'mine', 'ruins']), OPEN_K = new Set(['deep-forest', 'swamp']);
const BELOW = new Set(['sewer', 'landfill', 'wreck', 'mine']);
function dungeonZones(surface, dg, owner){
  const arch = dg.archetype, group = UNDER.has(arch) ? 'underground' : OPEN_K.has(arch) ? 'open' : 'built';
  const names = group === 'open' ? ['Edge', 'Interior', 'Heart'] : dg.goes === 'up' ? ['1F', '2F', '3F'] : group === 'underground' || BELOW.has(dg.kind) ? ['1F', 'B1F', 'B2F'] : ['1F', '2F', '3F'];
  const water = (surface.water && surface.water.total) || 0;
  const wet = ['sea-cave', 'swamp'].includes(arch) || ['sewer', 'wreck'].includes(dg.kind) || (group !== 'built' && water > 0.1);
  const methods = { grass:true, surf:wet, fish:wet, rockSmash:group === 'underground' };
  return [0, 1, 2].map(f => {
    const z = JSON.parse(JSON.stringify(surface));
    Object.assign(z, { id:`dungeon-${owner.id}-${f}`, kind:'dungeon', ownerId:owner.id, owner:owner.name,
      name:`${owner.name} ${names[f]}`, methods,
      dungeon:{ kind:dg.kind, archetype:arch, floor:f, floorName:names[f], group, nightOnly:group !== 'open' } });
    if (f >= 1 && group !== 'open' && surface.climateWC && surface.climateWC.annualMeanTempC != null)
      z.climateWC = { annualMeanTempC:surface.climateWC.annualMeanTempC, annualPrecipMm:null, sheltered:true, source:surface.climateWC.source };
    return z;
  });
}

const api = { VERSION, LOOKS, KINDS, ANYWHERE, dungeonZones, caveGoes, highGround, isHill, terrainScores, refineCave, placeDungeons, osmKind, overpassQuery, landmarkKind, isLake,
              EXTRA_MIN, ROUTE_MIN };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.DungeonPlace = api;
})(typeof self !== 'undefined' ? self : this);
