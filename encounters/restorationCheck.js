/*
 * Can this region host its restoration tasks? (docs/specs/restoration-tasks.md)
 *
 * Every biome the region has comes with one task (restorationData.js). For each one this counts, by evolution family:
 *   helper  who can be caught in that biome's own maps, by any method at any time of day; the player needs MIN_HELPERS to choose from
 *   cast    who lives anywhere in the region; MIN_CAST is enough, because the Forge picks them
 * Any stage of a family counts, since the player can evolve what they catch.
 * The newcomer (T2) moves in with restoration: it lives on that biome's maps after it and nowhere in the region before.
 *
 * Pure functions, no DOM: runs in the browser (window.RestorationCheck) and in Node.
 * From a zone export of the Forge: node encounters/restorationCheck.js <zones.json> [--seed 1]
 */
(function (root){
'use strict';

const MIN_HELPERS = 3, MIN_CAST = 1;         // starting values, to tune
const NEW = new Set(['newcomer']);

/* tables: EncounterGen.generate's result, before restoration; after: the same after it (restorationTables.js), for the newcomer; biomeOf: zone id -> biome code (HabitatNames); data: restorationData.js
   -> { biomes:[{ biome, name, maps, task, helper, cast, extra }], short:[{ biome, name, roles, found, need, gym }] }
   helper, cast and extra list { role, name, families } (as named in the tables, basic stages; null = can't be told without the after tables) */
function check(profiles, tables, biomeOf, data, after){
  const famOf = new Map(profiles.species.map(s => [s.dex, s.family])), byName = new Map(profiles.species.map(s => [s.name, s.family]));
  const here = new Map(), region = new Map(), maps = new Map();       // family -> its name in the tables
  for (const z of tables.zones){
    const b = biomeOf(z.id); if (!b) continue;
    if (!here.has(b)){ here.set(b, new Map()); maps.set(b, 0); }
    maps.set(b, maps.get(b) + 1);
    for (const times of Object.values(z.tables)) for (const list of Object.values(times)) for (const n of list){ const f = byName.get(n); here.get(b).set(f, n); region.set(f, n); }
  }
  const moved = new Map();                      // biome -> family -> name, for who is new to the region
  for (const z of after ? after.zones : []){
    const b = biomeOf(z.id); if (!b) continue; if (!moved.has(b)) moved.set(b, new Map());
    for (const times of Object.values(z.tables)) for (const list of Object.values(times)) for (const n of list) if (!region.has(byName.get(n))) moved.get(b).set(byName.get(n), n);
  }
  const fits = (role, pool) => [...new Set(data.ROLES[role].pokemon.map(d => famOf.get(d)))].filter(f => pool.has(f));
  const row = (role, pool, b) => { const p = !NEW.has(role) ? pool : after ? moved.get(b) || new Map() : null;
    return { role, name:data.ROLES[role].name, families:p && fits(role, p).map(f => p.get(f)) }; };
  const biomes = [], short = [];
  for (const [b, t] of Object.entries(data.BIOMES)){
    if (!here.has(b)) continue;
    const helper = t.helper.map(r => row(r, here.get(b))), cast = t.cast.map(r => row(r, region, b)), extra = (t.extra || []).map(r => row(r, region, b));
    biomes.push({ biome:b, name:t.name, maps:maps.get(b), task:t.task, helper, cast, extra });
    const found = new Set(helper.flatMap(h => h.families)).size;          // two kinds of helper (T4) are two ways to do one task
    if (found < MIN_HELPERS) short.push({ biome:b, name:t.name, roles:helper.map(h => h.name), found, need:MIN_HELPERS, gym:t.helper.some(r => !!data.ROLES[r].gym) });
    for (const c of cast) if (c.families && c.families.length < MIN_CAST) short.push({ biome:b, name:t.name, roles:[c.name], found:c.families.length, need:MIN_CAST });
  }
  return { biomes, short };
}
const say = s => `${s.name} (${s.biome}): ${s.roles.join(' or ')} has ${s.found} of ${s.need}${s.gym ? ', plus any that went through the Rock Smash gym' : ''}`;

const api = { MIN_HELPERS, MIN_CAST, check, say };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.RestorationCheck = api;

if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module){
  const args = process.argv.slice(2), at = args.indexOf('--seed'), seed = at < 0 ? null : args.splice(at, 2)[1];
  if (!args[0]){ console.log('Usage: node encounters/restorationCheck.js <zones.json> [--seed 1]'); process.exitCode = 1; return; }
  const res = JSON.parse(require('fs').readFileSync(args[0], 'utf8')), P = require('./profilesData.js'), both = require('./restorationTables.js').build(P, res, { seed:seed ?? res.seed ?? 1, dungeonAffinity:require('./dungeonData.js') });
  const r = check(P, both.before, id => both.biome.get(id).biome, require('./restorationData.js'), both.after), list = l => l.map(x => `${x.name} ${x.families.length}`).join(', ');
  for (const b of r.biomes) console.log(`${b.biome} ${b.name}, ${b.maps} map${b.maps === 1 ? '' : 's'}: ${list([...b.helper, ...b.cast, ...b.extra])}`);
  console.log(r.short.length ? '\nShort:\n' + r.short.map(s => '  ' + say(s)).join('\n') : '\nEvery task can be cast.');
}
})(typeof self !== 'undefined' ? self : this);
