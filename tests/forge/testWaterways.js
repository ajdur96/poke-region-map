// Rivers and streams on the sub-grid, and which of them the Forge asks for.
// Usage: node tests/forge/testWaterways.js
'use strict';
const W = require('../../src/forge/waterways.js'), OG = require('../../overworld/overworldGen.js');
let failed = 0;
const check = (cond, msg) => { if (!cond) failed++; console.log((cond ? 'PASS ' : 'FAIL ') + msg); };
const grid = { MW:8, MH:6, SUB:4 }, SW = 32, toSq = (lat, lon) => ({ x:lon, y:lat });      // squares straight in
const way = (id, pts, name, more = {}) => ({ id, tags:{ waterway:'stream', ...(name ? { name } : {}), ...more }, geometry:pts.map(([x, y]) => ({ lat:y, lon:x })) });
const cells = r => r.river.reduce((n, v) => n + v, 0);

{ // what counts as a waterway
  const ok = t => W.isWaterway(t);
  check(ok({ waterway:'river' }) && ok({ waterway:'stream', name:'Four Mile Run' }), 'rivers and named streams count');
  check(!ok({ waterway:'stream' }) && !ok({ waterway:'canal', name:'C&O' }) && !ok({ waterway:'ditch', name:'D' }), 'unnamed streams, canals and ditches do not');
  check(!ok({ waterway:'stream', name:'Dry Wash', intermittent:'yes' }) && !ok({ waterway:'river', intermittent:'yes' }), 'nor does a bed that is dry part of the year');
  check(W.overpassQuery('1,2,3,4').split('(1,2,3,4)').length === 3, 'both parts of the query are held to the frame');
}
{ // length
  check(cells(W.traceWaterways([way(1, [[1, 1], [3.5, 1]], 'Short Run')], toSq, grid)) === 0, 'a named stream under 3 squares long is left out');
  check(cells(W.traceWaterways([way(1, [[1, 1], [2.6, 1]], 'Split Run'), way(2, [[2.6, 1], [4.5, 1]], 'Split Run')], toSq, grid)) > 0, 'pieces of one name add up');
  check(cells(W.traceWaterways([way(1, [[-9, 1], [2, 1]], 'Far Run')], toSq, grid)) === 0, 'only length inside the frame counts');
  check(cells(W.traceWaterways([way(1, [[1, 1], [6, 1]])], toSq, grid)) === 0 && cells(W.traceWaterways([way(1, [[0.5, 1], [7, 1]])], toSq, grid)) > 0, 'an unnamed river needs 6');
}
{ // shape: one sub-cell wide, joined edge to edge, named by square; and water one cell wide in the overworld plan
  const r = W.traceWaterways([way(1, [[1.1, 0.2], [6.3, 4.9]], 'Slant Run')], toSq, grid), on = [];
  r.river.forEach((v, i) => { if (v) on.push(i); });
  const seen = new Set([on[0]]), todo = [on[0]];
  for (const i of todo) for (const j of [i - 1, i + 1, i - SW, i + SW]) if (r.river[j] && !seen.has(j) && Math.abs(j % SW - i % SW) <= 1){ seen.add(j); todo.push(j); }
  check(seen.size === on.length, 'a slanting stream stays in one piece, edge to edge');
  check(r.names.get(1*8 + 2) === 'Slant Run', 'its squares carry its name');
  const s = W.traceWaterways([way(1, [[0.6, 3.1], [7.4, 3.1]], 'Straight Run')], toSq, grid).river;
  const plan = OG.planMasses({ gridW:8, gridH:6, sub:4, terrain:new Uint8Array(SW*24).fill(1), cover:new Uint8Array(SW*24), lake:new Uint8Array(SW*24), river:s, elev:new Float32Array(SW*24).fill(50), links:[], roads:[], routes:[], kmPerSquare:0.5, seed:3, N:36 });
  let wide = 0; for (let x = 0; x < plan.CW; x++){ let n = 0; for (let y = 0; y < plan.CH; y++) n += plan.river[y*plan.CW + x]; wide = Math.max(wide, n); }
  check(wide === 1, `in the overworld it is one plan cell wide, 4 tiles, which a bridge spans (${wide})`);
}
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
