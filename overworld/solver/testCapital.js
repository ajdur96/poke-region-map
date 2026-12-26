// O8a tests: a city of six squares in Lilycove's look (Node, picked up by the node-tests CI job).
// Usage: node overworld/solver/testCapital.js
'use strict';
const fs = require('fs'), path = require('path');
const { loadKb } = require('./loadKb.js'), { REGIONS, CAPITAL, makeCityFixture } = require('./makeFixture.js'), { runPair } = require('./runPair.js'), { TALL } = require('./cityLay.js'), { deadEnds } = require('./deadEnds.js');

const failures = [], check = (cond, msg) => { if (!cond) failures.push(msg); console.log((cond ? 'PASS ' : 'FAIL ') + msg); };
const fx = REGIONS.capital(), kb = loadKb(), N = fx.N, STREET = 563, DIRT = 289, WATER = 161, id = b => b & 0x3ff;
const SIGHTS = ['gym', 'pokemonCenter', 'mart', 'museum', 'departmentStore', 'contestHall', 'motel', 'terminal'];
check(JSON.stringify(fx) === JSON.stringify(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'capital.json'), 'utf8'))), 'capital fixture equals a fresh makeFixture');

const seeds = [6202, 6204], bad = { sights:0, homes:0, blocks:0, street:0, joined:0, seams:0, edge:0, wild:0, ends:0, pools:0 }; let passed = 0;
for (const seed of seeds){
  const f = seed === 6202 ? fx : makeCityFixture('t', seed, CAPITAL).fixture, r = runPair(f, { kb }); if (!r.ok){ console.log(seed, r.reject || JSON.stringify([r.gates.technical.issues.slice(0, 3), r.gates.gameplay.issues.slice(0, 3)])); continue; } passed++;
  const town = r.squares.filter((_, i) => f.squares[i].town), all = town.flatMap(q => q.buildings), n = kind => all.filter(b => b.id === kind).length, at = (x, y) => town.find(q => q.x === x && q.y === y);
  if (!SIGHTS.every(s => n(s) === 1)) bad.sights++; if (n('house') + n('blueHouse') + n('blueWide') > 5) bad.homes++; if (all.some(b => (b.id === 'tanBlock') !== !b.door)) bad.blocks++;
  if (town.reduce((s, q) => s + q.blocks.filter(b => id(b) === STREET).length, 0) < 200) bad.street++;
  // the tan street goes over into the dirt road somewhere, straight on
  if (!town.some(q => q.blocks.some((b, c) => c >= N && id(b) === DIRT && id(q.blocks[c - N]) === STREET) || q.blocks.some((b, c) => c % N && [DIRT, STREET].includes(id(b)) && [DIRT, STREET].includes(id(q.blocks[c - 1])) && id(b) !== id(q.blocks[c - 1])))) bad.joined++;
  if (town.reduce((s, q) => s + q.blocks.filter(b => id(b) === WATER).length, 0) < 10) bad.pools++;
  for (const q of town){ bad.ends += deadEnds(q, N).length;
    if (!q.blocks.some(b => id(b) === TALL) && !q.buildings.length) bad.wild++;
    for (const [s, back, dx, dy] of [['E', 'W', 1, 0], ['S', 'N', 0, 1]]){ const o = at(q.x + dx, q.y + dy); if (o && (!q.openings[s] || q.openings[s].length !== o.openings[back].length)) bad.seams++; }
    // Lilycove's own tiles keep off the edge of the city, where the game draws them with the next map's tileset
    q.blocks.forEach((b, c) => { const x = c % N, y = (c/N) | 0; if (id(b) >= 512 && ((x < 8 && !at(q.x - 1, q.y)) || (y < 8 && !at(q.x, q.y - 1)) || (x >= N - 8 && !at(q.x + 1, q.y)) || (y >= N - 8 && !at(q.x, q.y + 1)))) bad.edge++; }); }
}
check(passed === seeds.length, `a city of six squares solves and passes the gates (${passed} of ${seeds.length} seeds)`);
check(!bad.sights, 'it has one each of a gym, Center, Mart, museum, department store, contest hall, motel and terminal');
check(!bad.homes && !bad.blocks, 'at most five houses, and only its two blocks have no door');
check(!bad.street && !bad.joined, "its streets are Lilycove's and run on into the dirt road");
check(!bad.edge, "none of Lilycove's tiles stands near the edge of the city");
check(!bad.seams, 'each of its squares opens onto the next, alike on both sides');
check(!bad.pools, 'it has a pool');
check(!bad.wild, 'a square with no building has tall grass');
check(!bad.ends, `no street ends where there is no door (${bad.ends})`);
{ // a dirt road that comes in right at the line where the city's own tiles begin (rows 8 to 10 of 9) stays dirt until it turns
  const f = JSON.parse(JSON.stringify(fx)), at = (x, y) => f.squares.find(q => q.x === x && q.y === y), town = at(1, 1), out = at(0, 1), per = f.per;
  town.ports.W = out.ports.E = 2; delete town.quiet; out.path = [8, 7, 6, 5, 4].map(x => 2*per + x).concat([3, 4, 5, 6, 7, 8].flatMap(y => y === 3 ? [2*per + 3, 3*per + 3] : [y*per + 3])); out.trail = [];
  const r = runPair(f, { kb }), q = r.ok && r.squares.find(q => q.x === 1 && q.y === 1);
  check(r.ok && [8, 9, 10].every(y => q.blocks.slice(y*N, y*N + 12).every(b => id(b) < 512)), `a road along that line comes in as dirt${r.ok ? '' : `: ${r.reject || JSON.stringify([r.gates.technical.issues.slice(0, 3), r.gates.gameplay.issues.slice(0, 3)])}`}`);
}
console.log(failures.length ? `\n${failures.length} failed` : '\nall passed');
process.exit(failures.length ? 1 : 0);
