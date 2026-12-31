/* Writes files/src/data/restoration_helpers.h: who can do a task's work, from the lists the owner went through
 * (encounters/restorationData.js). Run it after a list changes: node engine/restorationTasks/buildHelpers.js [--check] */
const fs = require('fs'), path = require('path');
const { ROLES } = require('../../encounters/restorationData.js'), { species } = require('../../encounters/profilesData.js');
const BUILT = { sPavementBreakers:'pavement-breaker', sLogCarvers:'log-carver', sNewcomers:'newcomer', sGrazers:'grazer', sBurnCrew:'burn-crew', sEntranceSmashers:'entrance-smasher', sCaveFlyers:'cave-flyer', sLakeRides:'lake-ride', sMudStirrers:'mud-stirrer', sReefRides:'reef-ride', sReefRaiders:'reef-raider', sReefBuilders:'reef-builder', sScrapHaulers:'scrap-hauler', sScrapEaters:'scrap-eater', sMurkCleaners:'murk-cleaner', sPlugDiggers:'sand-plug-clearer', sBeachDiggers:'beach-digger', sStranded:'stranded', sRiverRides:'river-ride', sTroublemakers:'troublemaker', sOceanRides:'open-ocean-ride', sTangledSwimmers:'tangled-swimmer', sDivePartners:'dive-partner', sTidePoolSettlers:'tide-pool-settler', sSeedDiggers:'seed-digger', sLogPushers:'log-pusher', sMarshWaterers:'marsh-waterer', sMarshMunchers:'marsh-muncher', sSaplingPlanters:'sapling-planter', sRockStackers:'rock-stacker', sBurrowDiggers:'burrow-digger', sBurrowNesters:'burrow-nester', sSnowTrackers:'snow-tracker', sIntruders:'intruder', sWreckRides:'wreck-ride', sWreckSettlers:'wreck-settler' };       // the roles of the tasks in the game so far
const out = path.join(__dirname, 'files/src/data/restoration_helpers.h');
const constantOf = p => p.constant || 'SPECIES_' + p.name.toUpperCase().replace(/\W+/g, '_');
const tables = Object.entries(BUILT).map(([name, role]) => {
  const list = ROLES[role].pokemon.filter(id => !(ROLES[role].vetoed || []).includes(id)).map(id => {
    const p = species.find(q => (q.id || q.dex) === id);
    if (!p) throw new Error(`${role}: no profile for ${id}`);
    return constantOf(p);
  });
  if (new Set(list).size !== list.length) throw new Error(`${role}: a species twice`);
  return `// ${ROLES[role].name}\nstatic const u16 ${name}[] =\n{\n${list.map(c => `    ${c},\n`).join('')}};\n`;
});
const text = `// Made by engine/restorationTasks/buildHelpers.js from encounters/restorationData.js; don't edit it here.\n${tables.join('\n')}`;
if (process.argv.includes('--check')){
  if (fs.readFileSync(out, 'utf8') !== text){ console.error('FAIL: restoration_helpers.h is behind the role lists; run node engine/restorationTasks/buildHelpers.js'); process.exit(1); }
  console.log('restoration_helpers.h matches the role lists');
} else fs.writeFileSync(out, text);
