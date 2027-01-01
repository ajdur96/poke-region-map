/*
 * The wild tables before and after habitat restoration (docs/decisions/encounters.md > Stage 7).
 *
 * before   what a map has until its biome is restored. The region's most mature families wait for restoration (heldBack). Pavement and crops leave the habitat score outside the urban biome (T7);
 *          suburbs, haunted and cliff Pokémon come only by tag, and farms only make herds commoner.
 * after    the same Pokémon plus 2 to 4 new ones, more on maps with more natural land. New ones favor types the region is short on.
 *          New and old are ranked together, but the old ones keep the repeat penalty they had, so a newcomer only leads where it fits better.
 *          Suburbs and farm tags fade, haunted and cliff ones stay. No family is on more than 35% of the outdoor maps.
 *
 * Two safeguards, in this order: every Pokémon of a before table keeps at least one of the maps it had, and no table (method and
 * time of day) has fewer Pokémon than before. A map that isn't restored yet keeps its before table, so both hold at every step on the way.
 *
 * Pure functions, no DOM: runs in the browser (window.RestorationTables) and in Node.
 * From a zone export of the Forge: node encounters/restorationTables.js <zones.json> [--seed 1] [--map "part of a name"] [--game wild_encounters.json]
 */
(function (root){
'use strict';
const node = typeof module !== 'undefined' && module.exports;
const EG = node ? require('./encounterGen.js') : root.EncounterGen, ZP = node ? require('./zoneProfiles.js') : root.ZoneProfiles, HN = node ? require('./habitatNames.js') : root.HabitatNames, RS = node ? require('./restorationSpots.js') : root.RestorationSpots,
  RC = node ? require('./restorationCheck.js') : root.RestorationCheck, RD = node ? require('./restorationData.js') : root.RestorationData;

/* Starting values. The tag shares MUST be tuned (owner, 2026-12-26). */
const RULES = {
  suburbs:1/3, suburbsLeft:1/10,              // share of the grass table before; after, only beside a town
  haunted:1/6, cliff:1/6, tagsMax:1/3,        // haunted and cliff never fade; all tags together at most this
  paved:0.5, cliffDeg:'30', cliffShare:0.1,   // pavement and crops on half the square; a tenth of it at 30° or steeper
  rarePower:0.5, rareMax:3,                   // a rare type is at most 3 times likelier, a common one at most 3 times less
  repeatBefore:0.90, repeatAfter:0.65,        // Familiar to Diverse (owner, 2026-12-31)
  holdBack:0.35,                              // of the region's families, the most mature ones, wait for restoration (owner, 2026-12-31)
  roomTries:4, roomFor:1.5,                   // a family that waited and found no map after is this much likelier to be picked on the next try
  newRank:0.8,                                // share of its score a new Pokémon keeps when a restored table is ranked
  add:[2, 4], addFloor:2, addDungeon:4,       // new Pokémon per map; per dungeon floor and per whole dungeon (Claude's: a cave has no natural land to measure)
  keepAlpha:0.2,                              // flatter tables after, so everyone fits
  capShare:0.35,                              // of outdoor maps, only after
  herdPick:1.5, herdShare:2,                  // a farm's herd Pokémon: likelier to be picked, and commoner once picked
};
const HAUNTED = new Set(['ruins', 'cemetery', 'mansion']);
/* Farm Pokémon by basic stage (owner's lists, 2026-12-26). The first line stands in for the livestock map, which isn't in the Forge yet: every
   family whose basic stage comes from cattle, horses, sheep, goats, pigs, chickens or ducks (data/profiles/origins_v1.json, confidence 0.4 or more). */
const HERD = new Set(['ponyta', 'ponyta-galar', 'tauros', 'tauros-paldea-combat-breed', 'mareep', 'swinub', 'miltank', 'torchic', 'spoink', 'tepig', 'blitzle', 'skiddo', 'wooloo', 'farfetchd-galar', 'quaxly', 'lechonk',
  'applin', 'smoliv', 'capsakid', 'pumpkaboo', 'cottonee', 'gossifleur', 'sunkern', 'cherubi',
  'mudbray', 'combee', 'yamper', 'lillipup', 'bunnelby', 'buneary', 'numel', 'bouffalant', 'scorbunny', 'taillow', 'rowlet', 'pidove']);
const lives = (p, ...labels) => labels.reduce((a, k) => a + ((p.habitat || {})[k] || 0), 0);
/* Who never waits for restoration (owner, 2026-12-31), however mature: families that don't come back because a habitat got better.
   TOUGH: a Pokédex entry says it lives in, feeds on or was born from pollution, dirty water or waste. Searched all 1,025 species; regional forms have no entries of their own in that text.
   Only the first six are mature enough to have waited. */
const TOUGH = new Set(['grimer', 'grimer-alola', 'trubbish', 'magikarp', 'corphish', 'toxel', 'rattata', 'koffing', 'feebas', 'shuppet', 'wimpod']);
const FARM = new Set([...HERD].filter(n => n !== 'swinub').concat('farfetchd', 'psyduck'));      // on farms before restoration; Swinub is a pig that lives in caves
const neverWaits = p => TOUGH.has(p.name) || FARM.has(p.name) || lives(p, 'Town', 'Urban', 'Mine') >= 0.5;
/* fams: the families that can live in the region -> the most mature of them, by the pioneer to mature score */
function heldBack(fams){
  return fams.filter(f => !neverWaits(f.rep)).sort((a, b) => b.rep.pm - a.rep.pm || a.rep.dex - b.rep.dex).slice(0, Math.round(RULES.holdBack*fams.length));
}
function tagWeight(tag, p){
  if (tag === 'suburbs') return lives(p, 'Town', 'Urban');
  if (tag === 'haunted') return +(p.types.includes('Ghost') || lives(p, 'Ruins') >= 0.5);
  return +(lives(p, 'Mountain', 'Rocky') >= 0.5 || (p.types.some(t => t === 'Rock' || t === 'Ground') && lives(p, 'Mountain', 'Rocky', 'Cave') >= 0.5));   // cliff
}

const NATURAL = ['tree', 'shrub', 'grass', 'bare', 'snowIce', 'wetland', 'mangrove', 'mossLichen'];
const natural = z => NATURAL.reduce((a, k) => a + (z.landcover[k] || 0), 0);
const beside = (a, b) => Math.max(Math.abs(a.square.x - b.square.x), Math.abs(a.square.y - b.square.y)) <= 1;

/* Habitat scores by natural land. A map with almost none takes the cover around it, like its name does (habitatNames.js). */
function scoreNatural(z, cover){
  const l = z.landcover, used = l.crop + l.builtUp, wild = natural(z), s = { ...l, seaWater:z.water.sea, lakeWater:z.water.lake, freshWater:z.water.fresh, ...z.shores, crop:0, builtUp:0 };
  if (cover) NATURAL.forEach(k => { s[k] = k === cover ? 1 - z.water.total : 0; });
  else if (wild > 0) NATURAL.forEach(k => { s[k] = l[k]*(wild + used)/wild; });
  return ZP.habitatMatch(s, z.terrain, z.climate.koppen);
}
function tagsOf(z, res){
  const t = {}, l = z.landcover;
  if (l.crop + l.builtUp >= RULES.paved) t[l.crop > l.builtUp ? 'farm' : 'suburbs'] = true;
  if (res.zones.some(d => d.kind === 'dungeon' && d.square.x === z.square.x && d.square.y === z.square.y && HAUNTED.has(d.dungeon.kind))) t.haunted = true;
  if (z.slope && z.slope.steep[RULES.cliffDeg] >= RULES.cliffShare) t.cliff = true;
  return t;
}

const namesOf = z => new Set(Object.values(z.tables).flatMap(byT => Object.values(byT).flat()));
const byZone = gen => Object.fromEntries(gen.zones.map(z => [z.id, namesOf(z)]));

/* res: { zones } from ZoneProfiles, with z.slope and z.rocky where they were measured. opt: { seed, excludeFamilies, dungeonAffinity } as for
   EncounterGen.generate, coverAt as for HabitatNames.nameZones.
   -> { before, after: generate's results; biome: zone id -> name entry; tags: zone id -> { suburbs, farm, haunted, cliff };
        dex: biome -> { before, after }: every native; locals: the same, only those the player has to catch; tagged: zone id -> { before, after } names a tag brought;
        guests: helpers added before restoration because their biome's task had too few ({ name, zone, method, fit });
        waited: the families held back until restoration, and if they found a map after it ({ name, back });
        spots: the places to restore it from and the maps each one covers (restorationSpots.js); info: { added, moved, held, saved } } */
function build(profiles, res, opt = {}){
  const biome = HN.nameZones(res, { coverAt:opt.coverAt }), towns = res.zones.filter(z => z.kind === 'town'), routes = res.zones.filter(z => z.kind === 'route'), open = res.zones.filter(z => z.kind !== 'dungeon');
  const tags = Object.fromEntries(routes.map(z => [z.id, tagsOf(z, res)])), kind = new Map(res.zones.map(z => [z.id, z.kind]));
  const land = { ...res, zones:res.zones.map(z => { const b = biome.get(z.id); return b.biome === 'T7' ? z : { ...z, habitatMatch:scoreNatural(z, b.why === 'around it' ? b.cover : null) }; }) };
  const tagShares = stage => Object.fromEntries(routes.map(z => { const t = tags[z.id], o = {}, after = stage === 'after';
    if (t.suburbs) o.suburbs = !after ? RULES.suburbs : towns.some(q => beside(q, z)) ? RULES.suburbsLeft : 0;
    if (t.farm && !after) o.farm = true;
    if (t.haunted) o.haunted = RULES.haunted;
    if (t.cliff) o.cliff = RULES.cliff;
    return [z.id, o]; }));
  const family = new Map(EG.buildFamilies(profiles).map(f => [f.rep.name, f])), basic = new Map([...family].map(([n, f]) => [n, f.rep]));
  const run = (repeatR, restore, without = []) => EG.generate(profiles, land, { seed:opt.seed, excludeFamilies:[...opt.excludeFamilies || [], ...without], dungeonAffinity:opt.dungeonAffinity, repeatR,
    restore:{ tagWeight, tagsMax:RULES.tagsMax, herd:HERD, herdPick:RULES.herdPick, herdShare:RULES.herdShare, rare:() => 1, ...restore } });
  // how much likelier a Pokémon should be for the types this region is short on, from the routes' grass
  const rareIn = gen => { const mass = {}; let all = 0;
    for (const z of gen.zones) if (kind.get(z.id) === 'route') for (const list of Object.values(z.tables.grass || {})) list.forEach((n, i) => {
      const ts = basic.get(n).types, w = EG.SLOTS.grass[i]; all += w; ts.forEach(t => { mass[t] = (mass[t] || 0) + w/ts.length; }); });
    return p => p.types.reduce((a, t) => a + Math.min(RULES.rareMax, Math.max(1/RULES.rareMax, Math.pow((1/18)/Math.max(0.002, (mass[t] || 0)/(all || 1)), RULES.rarePower))), 0)/p.types.length; };

  // ----- before -----
  const rB = RULES.repeatBefore, rA = RULES.repeatAfter;
  const all = run(rA, { tags:{} }), waits = heldBack([...new Set(all.zones.flatMap(z => [...namesOf(z)]))].map(n => family.get(n)));
  // rival forms share a place (Basculin's stripes): the one that waits takes the other along, or the other would move in and then be pushed out
  const groups = new Set(waits.map(f => f.group)), no = [...family.values()].filter(f => groups.has(f.group) && !neverWaits(f.rep)).map(f => f.id);
  const F = all.fit, rareB = rareIn(run(rB, { tags:{} }, no)), invited = {};
  let before = run(rB, { tags:tagShares('before'), rare:rareB }, no);
  // a biome whose task has too few helpers gets the ones that fit it best, as rare Pokémon on the map that suits each
  const short = RC ? RC.check(profiles, before, id => biome.get(id).biome, RD).short.filter(s => s.need === RC.MIN_HELPERS) : [], guests = [];
  for (const s of short){
    const dexOf = new Set(RD.BIOMES[s.biome].helper.flatMap(h => RD.ROLES[h].pokemon)), here = before.zones.filter(z => biome.get(z.id).biome === s.biome), in_ = new Set(here.flatMap(z => [...namesOf(z)])), can = [];
    for (const f of family.values()) if (!f.excluded && !no.includes(f.id) && !(opt.excludeFamilies || []).includes(f.id) && !in_.has(f.rep.name) && !(f.rep.prey || []).length && f.members.some(d => dexOf.has(d))){
      const j = F.family.get(f.rep.name); let best = null;
      for (const z of here) for (const m of Object.keys(z.tables)){
        const v = (m === 'surf' || m === 'fish' ? F.water : F.land)[F.zone.get(z.id)][j], ok = m === 'fish' ? f.rep.methods.oldRod || f.rep.methods.goodRod || f.rep.methods.superRod : f.rep.methods[m];
        if (ok && v >= EG.SET.minFit && (!best || v > best.fit)) best = { name:f.rep.name, zone:z.id, method:m, fit:v };
      }
      if (best) can.push(best);
    }
    can.sort((a, b) => b.fit - a.fit || (a.name < b.name ? -1 : 1)).slice(0, s.need - s.found).forEach(g => { guests.push(g); const h = invited[g.zone] = invited[g.zone] || {}; (h[g.method] = h[g.method] || []).push(g.name); });
  }
  if (guests.length) before = run(rB, { tags:tagShares('before'), rare:rareB, held:invited }, no);
  const had = byZone(before), table = new Map(before.zones.map(z => [z.id, z.tables]));
  const nativeAt = (id, m, n) => m !== 'grass' || kind.get(id) === 'dungeon' || F.land[F.zone.get(id)][F.family.get(n)] >= EG.SET.minFit;
  const fitOf = (G, id, n) => { const i = G.zone.get(id), j = G.family.get(n); return Math.max(G.land[i][j], G.water[i][j]); };
  // who fits best when somebody has to stay: today's score, pavement included, because suburbs Pokémon score near zero without it
  const G = EG.generate(profiles, res, { seed:opt.seed, excludeFamilies:opt.excludeFamilies, dungeonAffinity:opt.dungeonAffinity, restore:{ tags:{}, tagWeight, tagsMax:0, herd:HERD, rare:() => 1 } }).fit;

  // ----- after -----
  const wild = routes.map(natural), low = Math.min(...wild), high = Math.max(...wild), [few, many] = RULES.add;
  const gain = z => high > low ? Math.round(few + (many - few)*Math.min(1, Math.max(0, (natural(z) - low)/(high - low)))) : few;
  const rare = rareIn(before), capN = Math.floor(RULES.capShare*open.length + 1e-9), homes = {}, held = {}, mustStay = new Set(), saved = [];
  for (const z of open) for (const n of had[z.id] || []) (homes[n] = homes[n] || []).push(z.id);
  const paid = Object.fromEntries(before.zones.map(z => [z.id, Object.fromEntries(Object.values(z.log.tables).flatMap(l => l.chosen.map(c => [c.name, c.repeat])))]));
  const roomless = new Map();                 // families that waited and have no map yet -> how much likelier they get
  const newRare = p => rare(p)*(roomless.get(p.name) || 1);
  let after, gone, tries = 0, changed;
  do {
    // a family over the cap keeps the maps that fit it best, and leaves the others
    gone = {};
    for (const [n, ids] of Object.entries(homes)) if (ids.length > capN)
      ids.slice().sort((a, b) => mustStay.has(b + '|' + n) - mustStay.has(a + '|' + n) || fitOf(F, b, n) - fitOf(F, a, n)).slice(capN).forEach(id => (gone[id] = gone[id] || new Set()).add(n));
    const left = (id, n) => !!gone[id] && gone[id].has(n), keep = {}, from = {}, add = {}, claims = {};
    for (const z of res.zones){
      const id = z.id, t = table.get(id); add[id] = z.kind === 'dungeon' ? RULES.addFloor : gain(z) + (gone[id] ? gone[id].size : 0);
      claims[id] = new Set([...had[id] || []].filter(n => !left(id, n)));
      if (!t) continue;
      keep[id] = Object.fromEntries(Object.entries(t).map(([m, byT]) => [m, new Set(Object.values(byT).flat().filter(n => !left(id, n) && nativeAt(id, m, n)))]));
      from[id] = new Set(Object.values(t.grass || {}).flat().filter(n => !left(id, n) && !nativeAt(id, 'grass', n)));
    }
    after = run(rA, { tags:tagShares('after'), rare, newRare, newRank:RULES.newRank, paid, keep, from, add, addDungeon:RULES.addDungeon, before:had, held, keepAlpha:RULES.keepAlpha, capN, claims });
    changed = false;
    const now = new Map(after.zones.map(z => [z.id, z.tables])), has = byZone(after), hold = (id, m, n) => { const h = held[id] = held[id] || {}; (h[m] = h[m] || []).push(n); changed = true; };
    const isHeld = (id, m, n) => !!(held[id] && held[id][m] && held[id][m].includes(n));
    // 1. nobody disappears: each Pokémon keeps at least one of its own maps
    for (const n of new Set(Object.values(had).flatMap(s => [...s]))){
      const ids = Object.keys(had).filter(id => had[id].has(n)); if (ids.some(id => has[id] && has[id].has(n))) continue;
      let best = null;
      for (const id of ids) for (const [m, byT] of Object.entries(table.get(id))) if (!isHeld(id, m, n) && Object.values(byT).flat().includes(n)){ const f = fitOf(G, id, n); if (!best || f > best.f) best = { id, m, f }; }
      if (best){ hold(best.id, best.m, n); saved.push({ name:n, zone:best.id }); if (gone[best.id] && gone[best.id].has(n)) mustStay.add(best.id + '|' + n); }
    }
    // 2. no table gets smaller: the pushed out Pokémon that fits best stays
    if (!changed) for (const [id, t] of table) for (const [m, byT] of Object.entries(t)) for (;;){
      const at = k => new Set([...(now.get(id)[m] || {})[k] || [], ...Object.values(byT[k]).filter(n => isHeld(id, m, n))]), short = Object.keys(byT).filter(k => at(k).size < new Set(byT[k]).size);
      if (!short.length) break;
      const fills = n => short.some(k => byT[k].includes(n) && !at(k).has(n)), can = [...new Set(Object.values(byT).flat())].filter(n => !isHeld(id, m, n) && fills(n));
      const free = can.filter(n => !left(id, n)), capped = can.filter(n => left(id, n) && !mustStay.has(id + '|' + n));
      if (free.length) hold(id, m, free.sort((a, b) => fitOf(G, id, b) - fitOf(G, id, a) || (homes[a] || []).length - (homes[b] || []).length)[0]);
      else { if (capped.length){ mustStay.add(id + '|' + capped[0]); changed = true; } break; }     // only a capped one can fill it: it leaves another map instead
    }
    // 3. whoever waited and still has no map gets a better chance, a few times
    if (!changed && tries < RULES.roomTries) for (const f of waits) if (!Object.values(has).some(s => s.has(f.rep.name))){ roomless.set(f.rep.name, (roomless.get(f.rep.name) || 1)*RULES.roomFor); changed = true; }
  } while (changed && ++tries < 12);

  // ----- who counts -----
  // A native is a local where it lives on at least as large a share of the biome's maps as of the whole region's (location quotient of 1 or more).
  // Elsewhere it is a visitor, a bonus. Everybody is a local somewhere, because the biomes' shares average out to the region's.
  const dex = {}, locals = {}, tagged = {}, mapsWith = { before:{}, after:{} }, inBiome = { before:{}, after:{} }, count = (o, k) => { o[k] = (o[k] || 0) + 1; };
  for (const [stage, gen] of [['before', before], ['after', after]]) for (const z of gen.zones){
    const b = biome.get(z.id).biome, d = dex[b] = dex[b] || { before:new Set(), after:new Set() }, own = new Set();
    for (const [m, byT] of Object.entries(z.tables)) for (const n of Object.values(byT).flat()) if (nativeAt(z.id, m, n)) own.add(n);
    count(inBiome[stage], b); own.forEach(n => { d[stage].add(n); count(mapsWith[stage], n); count(inBiome[stage], b + '|' + n); });
    (tagged[z.id] = tagged[z.id] || {})[stage] = [...namesOf(z)].filter(n => !own.has(n));
  }
  for (const [b, d] of Object.entries(dex)){ locals[b] = {};
    for (const [stage, gen] of [['before', before], ['after', after]]){ const at = inBiome[stage]; d[stage] = [...d[stage]];
      locals[b][stage] = d[stage].filter(n => at[b + '|' + n]*gen.zones.length >= mapsWith[stage][n]*at[b]); } }
  const has = byZone(after), added = Object.fromEntries(Object.keys(has).map(id => [id, [...has[id]].filter(n => !(had[id] || new Set()).has(n))]));
  return { before, after, biome, tags, dex, places:new Map(res.zones.map(z => [z.id, z])), locals, tagged, guests, waited:waits.map(f => ({ name:f.rep.name, back:Object.values(has).some(s => s.has(f.rep.name)) })), spots:RS.choose(res.zones, id => biome.get(id).biome, after.zones), info:{ added, moved:Object.fromEntries(Object.entries(gone).map(([id, s]) => [id, [...s]])), held, saved, capN, tries } };
}

/* r: build's result -> the wild_encounters.json for the game, with both sets of tables (tools/export/regionEncounters.py). Its own tables are the
   ones before; "restoration" has each map's biome, the number of the spot that restores it, and the ones after. Restoring replaces the badges a species waited for, so
   there are no unlocks: every Pokémon in a table can be met from the start. "places" has the square of each map, and the kind and number of a dungeon's
   floor, for the maps the solver drew (tools/export/regionWild.py). */
function gameFile(r){
  const tablesOf = gen => gen.json.wild_encounter_groups[0].encounters, zonesOf = gen => Object.fromEntries(Object.entries(gen.json.zone_progression).map(([map, { unlocks, ...z }]) => [map, z]));
  return { wild_encounter_groups:r.before.json.wild_encounter_groups, zone_progression:zonesOf(r.before),
    places:Object.fromEntries(r.before.zones.map(z => { const { square:{ x, y }, dungeon:d } = r.places.get(z.id); return [z.map, { kind:z.kind, square:[x, y], ...(d ? { dungeon:d.kind, floor:d.floor } : {}) }]; })),
    restoration:{ biomes:Object.fromEntries(r.before.zones.map(z => [z.map, r.biome.get(z.id).biome])), spots:Object.fromEntries(r.before.zones.map(z => [z.map, r.spots.of[z.id]])), encounters:tablesOf(r.after), zone_progression:zonesOf(r.after) } };
}

/* r: build's result; restored: a Set of biome codes and spot numbers -> the tables while just those are restored, as generate's zones and summary. */
function mixed(r, restored, profiles){
  const after = new Map(r.after.zones.map(z => [z.id, z])), zones = r.before.zones.map(z => (restored.has(r.biome.get(z.id).biome) || restored.has(r.spots.of[z.id])) && after.get(z.id) || z);
  const members = new Map(EG.buildFamilies(profiles).map(f => [f.rep.name, f.members])), names = new Set(zones.flatMap(z => [...namesOf(z)])), species = new Set([...names].flatMap(n => members.get(n)));
  return { zones, summary:{ ...r.before.summary, familiesUsed:names.size, regionalDexSpecies:species.size, regionalDexCheck:species.size >= 150 ? 'ok (150 or more)' : `under 150 (${species.size})` } };
}

const api = { RULES, TOUGH, neverWaits, heldBack, HERD, HAUNTED, tagWeight, tagsOf, build, gameFile, mixed };
if (node) module.exports = api; else root.RestorationTables = api;

if (node && typeof require !== 'undefined' && require.main === module){
  const args = process.argv.slice(2), take = k => { const i = args.indexOf(k); return i < 0 ? null : args.splice(i, 2)[1]; }, seed = take('--seed'), map = take('--map'), game = take('--game');
  if (!args[0]){ console.log('Usage: node encounters/restorationTables.js <zones.json> [--seed 1] [--map "part of a name"] [--game wild_encounters.json]'); process.exitCode = 1; return; }
  const res = JSON.parse(require('fs').readFileSync(args[0], 'utf8')), P = require('./profilesData.js'), r = build(P, res, { seed:seed ?? res.seed ?? 1, dungeonAffinity:require('./dungeonData.js') });
  const size = s => r[s].summary.regionalDexSpecies, list = (z, m, t) => EG.tableShares(z.tables[m][t], m).map(([n, v]) => `${n} ${Math.round(v*100)}%`).join(', ');
  console.log(`Species in the region: ${size('before')} before, ${size('after')} after`);
  for (const [b, d] of Object.entries(r.dex)) console.log(`${b} ${HN.BIOMES[b]}: ${r.locals[b].before.length} families to catch of the ${d.before.length} that live there; after, ${r.locals[b].after.length} of ${d.after.length}`);
  for (const b of Object.keys(r.dex)){ const l = r.spots.list.filter(s => s.biome === b); console.log(`${b}: ${l.length} restoration spots for ${l.map(s => s.zones.length).join(', ')} maps`); }
  if (game) require('fs').writeFileSync(game, JSON.stringify(gameFile(r), null, 2) + '\n');
  if (map) for (const z of r.before.zones.filter(q => q.name.toLowerCase().includes(map.toLowerCase()))){
    const a = r.after.zones.find(q => q.id === z.id); console.log(`\n${z.name}: ${r.biome.get(z.id).biome}, tags ${Object.keys(r.tags[z.id] || {}).join(', ') || 'none'}`);
    for (const m in a.tables) for (const t in a.tables[m]) console.log(`  ${m} ${t}\n    before ${z.tables[m] && z.tables[m][t] ? list(z, m, t) : 'none'}\n    after  ${list(a, m, t)}`); }
}
})(typeof self !== 'undefined' ? self : this);
