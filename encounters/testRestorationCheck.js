// Tests for encounters/restorationData.js and restorationCheck.js. Usage: node encounters/testRestorationCheck.js
'use strict';
const P = require('./profilesData.js'), D = require('./restorationData.js'), RC = require('./restorationCheck.js'), HN = require('./habitatNames.js');
let fails = 0;
const ok = (c, msg) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + msg); };
const species = new Map(P.species.map(s => [s.dex, s])), dex = n => P.species.find(s => s.name === n).dex;
const roles = Object.entries(D.ROLES), tasks = Object.values(D.BIOMES), used = tasks.flatMap(t => [...t.helper, ...t.cast, ...(t.extra || [])]);

// the data
ok(Object.keys(D.BIOMES).length === 25 && Object.keys(HN.BIOMES).every(b => D.BIOMES[b]), 'all 25 biomes have a task, so every biome the Forge can name does too');
ok(tasks.every(t => t.helper.length && t.task && t.mechanics.length), 'every task has a helper, a description and a mechanic');
ok(used.every(r => D.ROLES[r]) && roles.every(([id]) => used.includes(id)), 'every role is used, and every role used exists');
ok(tasks.every(t => t.helper.every(r => D.ROLES[r].kind === 'helper') && [...t.cast, ...(t.extra || [])].every(r => D.ROLES[r].kind === 'cast')), 'helpers and cast are not mixed up');
const broken = roles.filter(([, r]) => { const all = [...r.pokemon, ...r.vetoed];
  return !r.pokemon.length || new Set(all).size !== all.length || all.some(d => !species.has(d) || species.get(d).excluded); }).map(([id]) => id);
ok(!broken.length, 'the lists hold known Pokémon, each once' + (broken.length ? `: not ${broken}` : ''));
ok(!D.ROLES['marsh-waterer'].pokemon.includes(dex('phantump')) && D.ROLES['pavement-breaker'].pokemon.includes(dex('pawmot')), 'the owner\'s vetoes hold');

// the check, on made-up tables
const zone = (id, biome, ...names) => ({ id, biome, tables:{ grass:{ Day:names, Night:names } } });
const run = zones => RC.check(P, { zones }, id => zones.find(z => z.id === id).biome, D);
{ const r = run([zone('a', 'S1', 'geodude', 'machop', 'zubat'), zone('b', 'T7', 'timburr')]), s1 = r.biomes.find(b => b.biome === 'S1');
  ok(r.biomes.map(b => b.biome).join() === 'T7,S1', 'only the biomes the region has');
  ok(s1.helper[0].families.sort().join() === 'geodude,machop', 'a helper has to live in that biome');
  ok(s1.cast[0].families.join() === 'zubat', 'the cast is counted by family');
  ok(r.short.some(s => s.biome === 'S1' && s.found === 2 && s.need === 3) && !r.short.some(s => s.roles[0] === 'Cave flyer'), 'two helpers are one too few');
  ok(/2 of 3, plus any that went through the Rock Smash gym/.test(RC.say(r.short.find(s => s.biome === 'S1'))), 'the gym is named as the other way in'); }
{ const r = run([zone('a', 'S1', 'geodude', 'machop', 'onix'), zone('b', 'T2', 'zubat')]);
  ok(!r.short.some(s => s.biome === 'S1'), 'the cast may come from anywhere in the region'); }
{ const r = run([zone('a', 'S1', 'geodude', 'machop', 'onix')]);
  ok(r.short.length === 1 && r.short[0].roles[0] === 'Cave flyer' && /Caves \(S1\): Cave flyer has 0 of 1/.test(RC.say(r.short[0])), 'a scene with nobody to cast is named'); }
{ const r = run([zone('a', 'T4', 'tauros', 'mareep', 'vulpix')]);
  ok(!r.short.length && r.biomes[0].helper.length === 2, 'grazers and burners together make the grassland helpers'); }
{ const r = run([zone('a', 'T2', 'pinsir')]);
  ok(r.biomes[0].cast[0].families === null && !r.short.some(s => s.roles[0] === 'Newcomer'), 'the newcomer can\'t be told without the after tables'); }
{ const b = [zone('a', 'T2', 'pinsir'), zone('b', 'T4', 'pichu')], a = [zone('a', 'T2', 'pinsir', 'pichu', 'teddiursa'), zone('b', 'T4', 'pichu', 'sentret')];
  const n = RC.check(P, { zones:b }, id => b.find(z => z.id === id).biome, D, { zones:a }).biomes.find(x => x.biome === 'T2').cast[0].families;
  ok(n.join() === 'teddiursa', 'the newcomer is new to the region and moves into that biome: ' + n); }
{ const r = run([zone('a', null, 'geodude')]); ok(!r.biomes.length && !r.short.length, 'a map without a biome is left out'); }
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
