// Headless tests for src/forge/rockyGround.js. Usage: node tests/forge/testRockyGround.js
'use strict';
const RG = require('../../src/forge/rockyGround.js');
let fails = 0;
const ok = (c, msg) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + msg); };
const at = lith => [{ source_id:251, lith:'Major:{shale}' }, { source_id:133, lith }];      // another map's answer comes first

ok(RG.rockKind(at('Major:{arenite}, Minor:{conglomerate,shale}')) === 'hard', 'only the main rocks count');
ok(RG.rockKind(at('Major:{shale}')) === 'soft' && RG.rockKind(at('Major:{alluvium}')) === 'loose', 'shale is soft, alluvium is loose');
ok(RG.rockKind(at('Major:{sandstone,claystone}')) === 'mixed', 'sandstone with claystone is mixed');
ok(RG.rockKind(at('Major:{sandstone}')) === 'hard' && RG.rockKind(at('Major:{sand}')) === 'loose', 'sandstone is not sand');
ok(RG.rockKind([{ source_id:251, lith:'Major:{shale}' }]) === null && RG.rockKind([]) === null && RG.rockKind(at('')) === null, 'nothing from the state maps: not known');

const r = RG.rockyShare(.4, ['hard', 'mixed', 'soft', 'loose', null]);
ok(r.rock === .6 && r.share === .24 && r.geology === 4, 'shale and loose sediment are taken away; mixed and unknown ground stay');
ok(RG.rockyShare(.05, []).share === .05, 'without points nothing is taken away');
ok(RG.geologyUrl(40.5, -112).endsWith('lat=40.50000&lng=-112.00000'), 'geology address');
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
