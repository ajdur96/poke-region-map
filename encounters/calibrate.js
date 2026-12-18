/* One-value calibration runs (E2). Changes one setting, runs the validation harness before and after on the same
   seed, and prints a before/after table of the headline metrics, ready to paste into the encounters log.
   The setting changes only inside this process; encounterGen.js is not edited.

   Usage:
     node encounters/calibrate.js <zones.json …> --set minFit=0.08 [--seed 1]
     node encounters/calibrate.js <zones.json …> --set heatWidth=2,5
   Keys are EncounterGen.SET keys. A comma makes an array value. */
'use strict';
const fs = require('fs');
const EG = require('./encounterGen.js'), V = require('./validate.js');

/* The numbers each run is compared on: [label, getter]. */
const HEADLINE = [
  ['Regional dex', R => R.regionalDex.species],
  ['Families placed', R => R.placed.families],
  ['Forms placed', R => R.placed.forms],
  ['Alpha median', R => R.diversity.alphaFamiliesPerZone.median],
  ['Whittaker beta', R => R.diversity.whittakerBeta],
  ['Grass S median', R => R.perMethod.grass.species.median],
  ['Grass top share median', R => R.perMethod.grass.topShare.median],
  ['Grass J median', R => R.perMethod.grass.pielouJ.median],
  ['Surf S median', R => R.perMethod.surf.species.median],
  ['Empty tables', R => R.emptyTables.count],
  ['Families > 25% of zones', R => R.repeat.over25pct],
  ['Families > 10% of zones', R => R.repeat.over10pct],
  ['Top repeat share', R => R.repeat.zoneShare.max],
  ['Types as met', R => R.types.basicStage],
  ['Day/night turnover mean', R => R.dayNightTurnover.dayNight.mean],
  ['Wetter than p90', R => R.climateMismatch.wetterThanP90],
  ['Drier than p10', R => R.climateMismatch.drierThanP10],
  ['Hotter than p90', R => R.climateMismatch.hotterThanP90],
  ['Colder than p10', R => R.climateMismatch.colderThanP10],
];

function parseValue(v){ const one = x => (x === 'true' || x === 'false') ? x === 'true' : Number(x); return v.includes(',') ? v.split(',').map(one) : one(v); }

/* Runs the harness with SET[key] = value, then restores it. */
function withSetting(key, value, fn){
  if (!(key in EG.SET)) throw new Error(`Unknown setting ${key}. Known: ${Object.keys(EG.SET).join(', ')}`);
  const old = EG.SET[key]; EG.SET[key] = value;
  try { return fn(); } finally { EG.SET[key] = old; }
}

function compare(profiles, zoneRes, key, value, seed){
  const before = V.validateRegion(profiles, zoneRes, { seed });
  const after = withSetting(key, value, () => V.validateRegion(profiles, zoneRes, { seed }));
  return { region:before.region, key, from:EG.SET[key], to:value, seed, rows:HEADLINE.map(([lab, g]) => [lab, g(before), g(after)]) };
}

function toMarkdown(c){
  const f = v => v == null ? 'n/a' : Array.isArray(v) ? `[${v.join(', ')}]` : v;
  const L = [`**${c.region}, seed ${c.seed}: \`${c.key}\` ${f(c.from)} → ${f(c.to)}**`, '', '| Metric | Before | After |', '|---|---|---|'];
  for (const [lab, a, b] of c.rows) if (a != null || b != null) L.push(`| ${lab} | ${f(a)} | ${a === b ? '=' : f(b)} |`);
  return L.join('\n') + '\n';
}

function main(argv){
  const files = [], sets = []; let seed = 1;
  for (let i = 0; i < argv.length; i++){
    if (argv[i] === '--seed') seed = argv[++i];
    else if (argv[i] === '--set'){ const [k, v] = argv[++i].split('='); sets.push([k, parseValue(v)]); }
    else files.push(argv[i]);
  }
  if (!files.length || sets.length !== 1){ console.log('Usage: node encounters/calibrate.js <zones.json …> --set key=value [--seed 1]  (one value at a time)'); process.exitCode = 1; return; }
  const profiles = require('./profilesData.js');
  for (const f of files) console.log(toMarkdown(compare(profiles, JSON.parse(fs.readFileSync(f, 'utf8')), sets[0][0], sets[0][1], seed)));
}

module.exports = { HEADLINE, parseValue, withSetting, compare, toMarkdown };
if (require.main === module) main(process.argv.slice(2));
