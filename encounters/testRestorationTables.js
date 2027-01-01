// Tests for encounters/restorationTables.js. Usage: node encounters/testRestorationTables.js [zone export to test instead]
'use strict';
const fs = require('fs'), path = require('path'), root = path.resolve(__dirname, '..'), read = f => JSON.parse(fs.readFileSync(path.resolve(root, f), 'utf8'));
const RT = require('./restorationTables.js'), RS = require('./restorationSpots.js'), EG = require('./encounterGen.js'), DP = require('./dungeonPlace.js'), P = require('./profilesData.js'), DA = require('./dungeonData.js'), RD = require('./restorationData.js'), RC = require('./restorationCheck.js');
let fails = 0;
const ok = (c, msg) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + msg); };
const rep = new Map(EG.buildFamilies(P).map(f => [f.rep.name, f.rep]));
const names = z => new Set(Object.values(z.tables).flatMap(t => Object.values(t).flat())), mean = a => a.reduce((x, y) => x + y, 0)/(a.length || 1);

// who the tags bring
const w = (t, n) => RT.tagWeight(t, rep.get(n)) >= 0.5;
ok(w('cliff', 'onix') && w('cliff', 'skiddo') && w('cliff', 'numel') && !w('cliff', 'zubat') && !w('cliff', 'rattata'), 'cliffs: any type of mountain or rock, and Rock and Ground from caves');
ok(w('haunted', 'gastly') && !w('haunted', 'pidgey') && w('suburbs', 'pidove') && !w('suburbs', 'miltank'), 'haunted places bring ghosts, suburbs bring town Pokémon');
ok([...RT.HERD].every(n => rep.has(n)), 'every farm Pokémon is a basic stage the tables can use: ' + [...RT.HERD].filter(n => !rep.has(n)));

// who waits for restoration
const fam = n => ({ rep:rep.get(n) }), waits = RT.heldBack(['lapras', 'onix', 'larvitar', 'hoothoot', 'pidgey', 'rattata', 'caterpie', 'zigzagoon', 'wurmple', 'hoppip'].map(fam)).map(f => f.rep.name);
ok(waits.length === 4 && ['lapras', 'onix', 'larvitar', 'hoothoot'].every(n => waits.includes(n)), 'the most mature third waits: ' + waits);
ok(['grimer', 'trubbish', 'magikarp', 'corphish', 'toxel', 'miltank', 'ponyta', 'abra', 'drifloon'].every(n => RT.neverWaits(rep.get(n))) && !['gulpin', 'swinub', 'basculin', 'lapras'].some(n => RT.neverWaits(rep.get(n))), 'polluted places, farms, towns and mines keep their Pokémon from the start');
ok([...RT.TOUGH, 'farfetchd', 'psyduck'].every(n => rep.has(n)), 'the lists of who never waits hold basic stages the tables can use');

// competition with the residents: 1 - fullness x overlap
const live = (s, niche, n = 'rattata') => ({ s, fam:{ niche, rep:rep.get(n) } }), near = (a, b) => Math.abs(a - b) < 1e-9, grass = { Grassland:1 }, wood = { Forest:1 };
ok(near(EG.competition(live(1, grass), [live(1, wood), live(1, wood)], 2), 1) && near(EG.competition(live(1, grass), [], 3), 1), 'an open niche costs a new Pokémon nothing');
ok(near(EG.competition(live(1, grass), [live(1, grass), live(1, grass)], 2), 0.5) && near(EG.competition(live(1, grass), [live(3, grass), live(1, wood)], 2), 1 - 0.5*0.75), 'the same niche costs it the residents\' part of the map, and common residents count more');
ok(EG.competition(live(1, grass, 'hoothoot'), [live(1, grass)], 1) > EG.competition(live(1, grass), [live(1, grass)], 1), 'other active hours mean less competition');

// the two regions in the repo; an export from before 2026-12-30 gets its climate, slope and one dungeon of each sort added here
const env = read('tools/experiments/habitatTags/squareEnv.json').regions;
function region(name, file){
  const res = read(file); res.regionName = name;
  if (res.zones[0].climateWC) return res;
  for (const z of res.zones){ const e = env[name][z.id]; z.climateWC = { annualMeanTempC:e.tempC, annualPrecipMm:e.rainMm }; z.slope = { mean:e.slopeMean, steep:e.steep }; }
  const routes = res.zones.filter(z => z.kind === 'route');
  [['cave', 'cave'], ['cemetery', 'haunted'], ['deep-forest', 'deep-forest']].forEach(([kind, archetype], i) => {
    const at = routes[7 + 20*i]; DP.dungeonZones(at, { kind, archetype }, { id:900 + i, name:'Test ' + kind }).forEach(z => { z.index = res.zones.length; res.zones.push(z); }); });
  return res;
}
const given = process.argv.slice(2).map(f => JSON.parse(fs.readFileSync(f, 'utf8')));
const regions = given.length ? given : [region('Cascade', 'data/profiles/Cascade_zones.json'), region('Wasatch', 'pyramid/data/wasatch_zones.json')];

for (const res of regions) for (const seed of [1, 2]){
  console.log(`\n${res.regionName}, seed ${seed}`);
  const copy = JSON.stringify(res), t0 = Date.now(), r = RT.build(P, res, { seed, dungeonAffinity:DA }), ms = Date.now() - t0;
  const kind = new Map(res.zones.map(z => [z.id, z.kind])), B = new Map(r.before.zones.map(z => [z.id, z])), A = new Map(r.after.zones.map(z => [z.id, z])), open = r.after.zones.filter(z => kind.get(z.id) !== 'dungeon');
  ok(JSON.stringify(res) === copy, 'the zones are left alone');
  if (seed === 1) ok(JSON.stringify(RT.build(P, res, { seed, dungeonAffinity:DA }).after.zones) === JSON.stringify(r.after.zones), 'the same seed gives the same tables');

  const less = []; for (const [id, b] of B) for (const m in b.tables) for (const t in b.tables[m]) if (new Set((A.get(id).tables[m] || {})[t]).size < new Set(b.tables[m][t]).size) less.push(`${b.name} ${m} ${t}`);
  ok(!less.length, 'no table has fewer Pokémon than before ' + less.slice(0, 3));
  const all = new Set([...B.values()].flatMap(z => [...names(z)])), lost = [...all].filter(n => ![...B.keys()].some(id => names(B.get(id)).has(n) && names(A.get(id)).has(n)));
  ok(!lost.length, 'every Pokémon keeps at least one of its own maps ' + lost);
  const on = s => { const c = {}; for (const z of s) if (kind.get(z.id) !== 'dungeon') names(z).forEach(n => { c[n] = (c[n] || 0) + 1; }); return Object.entries(c).sort((a, b) => b[1] - a[1])[0]; };
  const top = on(r.after.zones); ok(top[1] <= Math.floor(0.35*open.length), `no family on more than 35% of the outdoor maps: ${on(r.before.zones).join(' ')} before, ${top.join(' ')} after, of ${open.length}`);

  const early = r.waited.filter(w => [...B.values()].some(z => names(z).has(w.name))), back = r.waited.filter(w => w.back).length;
  ok(r.waited.length > 20 && !early.length, `${r.waited.length} families wait for restoration, none is there before it ` + early.map(w => w.name));
  ok(back >= 0.5*r.waited.length, `${back} of them find a map after it`);
  const task = RC.check(P, r.before, id => r.biome.get(id).biome, RD).short.filter(q => q.need === RC.MIN_HELPERS);
  ok(!task.length, `every task has its helpers; invited for it: ${r.guests.map(g => g.name).join(', ') || 'nobody'} ` + task.map(RC.say));
  ok(r.guests.every(g => Object.values(B.get(g.zone).tables[g.method]).flat().includes(g.name) && !r.waited.some(w => w.name === g.name)), 'who was invited is there, and isn\'t a family that waits');
  const strayed = [], reason = (id, n) => (r.info.moved[id] || []).includes(n) || r.tagged[id].before.includes(n);
  for (const [id, b] of B) for (const n of names(b)) if (!names(A.get(id)).has(n) && !reason(id, n)) strayed.push(`${n} at ${b.name}`);
  ok(!strayed.length, 'a Pokémon only leaves a map because of the cap or a faded tag ' + strayed.slice(0, 4));
  const day = (s, id) => new Set((s.get(id).tables.grass || {}).Day).size, routes = [...B.keys()].filter(id => kind.get(id) === 'route' && day(B, id));
  const gain = routes.map(id => { const old = names(B.get(id)); return new Set(Object.values(A.get(id).tables.grass).flat().filter(n => !old.has(n))).size - (r.info.moved[id] || []).length; });
  ok(Math.max(...gain) <= 4 && mean(gain) >= 2, `new Pokémon in a route's grass: ${mean(gain).toFixed(1)} on average, ${Math.min(...gain)} to ${Math.max(...gain)}`);
  const slots = [...A.values()].flatMap(z => Object.entries(z.tables).flatMap(([m, t]) => Object.values(t).map(l => l.length === (m === 'grass' ? 12 : m === 'fish' ? 10 : 5) && l.every(Boolean))));
  ok(slots.every(Boolean), 'every table fills the engine\'s slots');

  // fair ranking: residents keep their penalty, and the slots follow the shares
  const log = (s, id) => (s.get(id).log.tables['grass Day'] || { chosen:[] }).chosen, days = [...A.keys()].filter(id => log(A, id).length && log(B, id).length), marked = [];
  for (const id of days) for (const c of log(A, id)){ const b = log(B, id).find(x => x.name === c.name); if (b && !r.tagged[id].before.includes(c.name) && !(r.info.held[id] || {}).grass && b.repeat !== c.repeat) marked.push(`${c.name} at ${A.get(id).name}`); }
  ok(!marked.length, 'nobody is marked down again for a map it already had ' + marked.slice(0, 3));
  const off = mean(days.map(id => { const got = new Map(EG.tableShares(A.get(id).tables.grass.Day, 'grass')); return log(A, id).reduce((a, c) => a + Math.abs(c.share - got.get(c.name)), 0)/2; }));
  ok(off < 0.1, `the slots miss the shares by ${(100*off).toFixed(1)}% on average`);
  const lead = days.filter(id => r.info.added[id].includes(EG.tableShares(A.get(id).tables.grass.Day, 'grass')[0][0])).length;
  ok(lead < 0.2*days.length, `a newcomer leads by day on ${lead} of ${days.length} maps`);

  // tags
  const share = (s, id, tag) => { const z = s.get(id), out = Object.entries(z.tables.grass || {}).map(([t]) => z.log.tables['grass ' + t].chosen.filter(c => r.tagged[id][s === B ? 'before' : 'after'].includes(c.name) && (!tag || w(tag, c.name))).reduce((a, c) => a + c.share, 0)); return Math.max(0, ...out); };
  const tagged = routes.filter(id => ['suburbs', 'haunted', 'cliff'].some(t => r.tags[id][t])), plain = routes.filter(id => !tagged.includes(id));
  ok(plain.every(id => !r.tagged[id].before.length && !r.tagged[id].after.length), 'a map without tags holds only natives');
  const over = tagged.filter(id => share(B, id) > 1/3 + 1e-3 && r.before.zones.find(z => z.id === id).log.tables['grass Day']?.chosen.some(c => !r.tagged[id].before.includes(c.name)) && Object.keys(B.get(id).tables.grass).every(t => B.get(id).log.tables['grass ' + t].chosen.some(c => !r.tagged[id].before.includes(c.name))));
  ok(!over.length, 'tags fill at most a third of a grass table before ' + over);
  const count = {}; for (const t of Object.values(r.tags)) for (const k in t) count[k] = (count[k] || 0) + 1;
  const far = tagged.filter(id => r.tags[id].suburbs && !r.tags[id].haunted && !r.tags[id].cliff && share(A, id) > 0.11 && !r.info.held[id]);
  ok(!far.length, `suburbs fade (${JSON.stringify(count)})`);
  ok(r.info.added && Object.entries(r.dex).every(([, d]) => d.before.every(n => d.after.includes(n) || Object.values(r.info.moved).some(m => m.includes(n)))), 'a biome\'s after Dex holds its before Dex, apart from the cap');
  for (const [s, gen] of [['before', r.before], ['after', r.after]]){
    const all = new Set(Object.values(r.dex).flatMap(d => d[s])), need = new Set(Object.values(r.locals).flatMap(d => d[s])), most = Math.max(...Object.values(r.locals).map(d => d[s].length));
    ok(all.size === need.size && Object.entries(r.locals).every(([b, d]) => d[s].length && d[s].every(n => r.dex[b][s].includes(n))), `everybody is a local somewhere ${s} restoration: ${need.size} families`);
    if (s === 'before') ok(most <= 80, `the longest list to catch is ${most} (at most 80)`);
    const lone = Object.keys(r.locals).find(b => gen.zones.filter(z => r.biome.get(z.id).biome === b).length === 1);
    if (lone) ok(r.locals[lone][s].length === r.dex[lone][s].length, 'on a biome\'s only map, everybody is a local');
  }
  ok(r.before.summary.regionalDexSpecies >= 150 && r.after.summary.regionalDexSpecies >= r.before.summary.regionalDexSpecies, `species: ${r.before.summary.regionalDexSpecies} before (at least 150), ${r.after.summary.regionalDexSpecies} after`);
  // the file for the game: both sets under the same maps, a biome for each, and nobody waits for a badge
  const file = RT.gameFile(r), rest = file.restoration, tablesOf = l => new Map(l.map(e => [e.base_label, e])), b4 = tablesOf(file.wild_encounter_groups[0].encounters), later = tablesOf(rest.encounters);
  ok([...b4].every(([l, e]) => later.has(l) && Object.keys(e).every(k => k in later.get(l))), 'every table for the game has one for after restoration');
  ok([...b4.values()].every(e => r.biome.get(r.before.zones.find(z => z.map === e.map).id).biome === rest.biomes[e.map] && rest.biomes[e.map] in RD.BIOMES), 'every map with tables has a biome with a task');
  ok([file, rest].every(f => Object.values(f.zone_progression).every(z => !('unlocks' in z) && z.evolutions)) && Object.entries(file.zone_progression).every(([m, z]) => rest.zone_progression[m].floor === z.floor && rest.zone_progression[m].top_offset === z.top_offset), 'the same levels before and after, and no Pokémon waits for a badge');
  ok(res.zones.length === Object.keys(file.places).length && r.before.zones.every(z => { const p = file.places[z.map], o = res.zones.find(q => q.id === z.id); return p.kind === o.kind && p.square[0] === o.square.x && p.square[1] === o.square.y && (!o.dungeon || p.floor === o.dungeon.floor); }), 'the file says where every map lies');
  // some biomes restored, others not
  const some = Object.keys(r.locals)[0], mix = c => RT.mixed(r, new Set(c), P), one = mix([some]), species = [mix([]), one, mix(Object.keys(r.locals))].map(m => m.summary.regionalDexSpecies);
  ok(one.zones.every(z => z === (r.biome.get(z.id).biome === some ? A : B).get(z.id)), 'restoring one biome changes that biome\'s maps and no others');
  ok(species[0] === r.before.summary.regionalDexSpecies && species[2] === r.after.summary.regionalDexSpecies && species[1] >= species[0], `species with no, one and every biome restored: ${species.join(', ')}`);
  // a biome comes back in portions (restorationSpots.js)
  const list = r.spots.list, biomeOf = id => r.biome.get(id).biome, squareOf = new Map(res.zones.map(z => [z.id, z.square]));
  ok(res.zones.every(z => list.filter(q => q.zones.includes(z.id)).length === 1 && list[r.spots.of[z.id] - 1].biome === biomeOf(z.id)) && list.every((q, i) => q.number === i + 1 && q.zones.length), 'every map belongs to one spot, of its own biome');
  ok(list.every(q => q.zones.some(id => squareOf.get(id).x === q.at.x && squareOf.get(id).y === q.at.y)), 'a spot lies on one of its own maps');
  const towns = new Set(res.zones.filter(z => z.kind === 'town').map(z => z.ownerId)), wide = Object.keys(r.dex).filter(b => b !== 'T7' && !/^S/.test(b));
  ok(list.filter(q => q.biome === 'T7').length === towns.size && res.zones.filter(z => z.kind === 'town').every(z => res.zones.every(o => o.kind !== 'town' || o.ownerId !== z.ownerId || r.spots.of[o.id] === r.spots.of[z.id])), `one spot for each of ${towns.size} towns`);
  ok(res.zones.filter(z => z.kind === 'dungeon').every(z => res.zones.every(o => o.kind !== 'dungeon' || o.ownerId !== z.ownerId || r.spots.of[o.id] === r.spots.of[z.id])), 'a dungeon comes back whole');
  const sizes = wide.map(b => ({ maps:new Set(res.zones.filter(z => biomeOf(z.id) === b && z.kind !== 'dungeon').map(z => `${z.square.x},${z.square.y}`)).size || 1, families:new Set(r.after.zones.filter(z => biomeOf(z.id) === b).flatMap(z => [...names(z)])).size }));
  const counts = wide.map(b => list.filter(q => q.biome === b).length), most = list.length - counts.reduce((a, n) => a + n, 0) + sizes.reduce((a, h) => a + h.maps, 0);
  ok(counts.every((n, i) => n === RS.spotsAt(sizes[i], r.spots.rate)), `open habitats have a spot for every ${r.spots.rate.toFixed(1)} families, and never more than maps: ${wide.map((b, i) => `${b} ${counts[i]}`).join(', ')}`);
  ok(Math.abs(list.length - Math.min(RS.SPOTS, most)) <= 1, `${list.length} spots in the region, for ${RS.SPOTS} wanted`);
  let gone = [], less2 = 0; for (let t = 0; t < 60; t++){ const some = new Set(list.map(q => q.number).filter(n => (Math.imul(n*31 + t*17 + 7, 2654435761) >>> 16) % 60 < t)), half = RT.mixed(r, some, P), here = new Set(half.zones.flatMap(z => [...names(z)]));
    gone.push(...[...all].filter(n => !here.has(n))); less2 += half.zones.filter(z => z !== (some.has(r.spots.of[z.id]) ? A : B).get(z.id)).length; }
  ok(!gone.length && !less2, 'with any mix of spots finished no Pokémon is missing from the region ' + [...new Set(gone)].slice(0, 4));
  const shuffled = { ...res, zones:res.zones.slice().reverse() }, again = RS.choose(shuffled.zones, biomeOf, r.after.zones);
  ok(JSON.stringify(again.list.filter(q => wide.includes(q.biome)).map(q => q.at).sort((a, b) => a.y - b.y || a.x - b.x)) === JSON.stringify(list.filter(q => wide.includes(q.biome)).map(q => q.at).sort((a, b) => a.y - b.y || a.x - b.x)), 'the spots don\'t depend on the order of the maps');
  const g = s => mean(routes.map(id => day(s, id))).toFixed(1); console.log(`     day grass ${g(B)} -> ${g(A)} Pokémon per route; held ${JSON.stringify(Object.values(r.info.held).flatMap(h => Object.values(h).flat()))}; saved ${r.info.saved.length}; ${r.info.tries + 1} rounds, ${ms} ms`);
}
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
