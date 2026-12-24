// O8a tests: towns and cities of several squares (Node, picked up by the node-tests CI job).
// Usage: node overworld/solver/testCity.js
'use strict';
const fs = require('fs'), path = require('path');
const { cityPlan } = require('./cityPlan.js'), { loadKb } = require('./loadKb.js');
const { REGIONS, makeCityFixture } = require('./makeFixture.js'), { runPair } = require('./runPair.js');

const failures = [], check = (cond, msg) => { if (!cond) failures.push(msg); console.log((cond ? 'PASS ' : 'FAIL ') + msg); };
const count = (list, id) => list.filter(b => b === id).length;

{ // what stands where: Arlington's four squares, with their real land cover
  const land = { '0,0':[0.64, 0.24, 1], '1,0':[0.81, 0.18, 1], '0,1':[0.92, 0.08, 1], '1,1':[0.2, 0.8, 1] }, of = k => (x, y) => land[`${x},${y}`][k];
  const squares = [[1, 1], [0, 0], [1, 0], [0, 1]].map(([x, y]) => ({ x, y })), ask = { built:of(0), trees:of(1), routes:of(2) };
  const plan = cityPlan([{ kind:'city', squares }], ask), at = (x, y) => plan.find(q => q.x === x && q.y === y), all = plan.flatMap(q => q.buildings);
  check(['gym', 'pokemonCenter', 'mart'].every(id => count(all, id) === 1), 'a city of four squares has one gym, one Pokémon Center and one Mart');
  check(at(0, 1).district === 'downtown' && at(1, 1).district === 'park' && at(0, 0).district === 'homes' && at(1, 0).district === 'homes', 'the most built-up square is downtown, the wooded one a park, the rest homes');
  check(at(0, 1).buildings.includes('pokemonCenter') && at(0, 1).buildings.includes('mart') && at(1, 0).buildings.includes('gym'), 'Center and Mart share a square, the gym stands in the next most built-up one');
  land['0,0'][2] = 2; check(cityPlan([{ kind:'city', squares }], ask).find(q => q.buildings.includes('pokemonCenter')).x === 0, 'the Center goes where most routes arrive');
  check(count(cityPlan([{ kind:'town', squares }], ask).flatMap(q => q.buildings), 'gym') === 0, 'a town has no gym');
  const woods = cityPlan([{ kind:'town', squares }], { ...ask, built:() => 0.1, trees:() => 0.9 }).flatMap(q => q.buildings);
  check(count(woods, 'pokemonCenter') === 1 && count(woods, 'mart') === 1, 'a town that is all woods still has its Center and Mart');
  const one = cityPlan([{ kind:'city', squares:[squares[0]] }], ask); check(one.length === 1 && one[0].city === undefined && one[0].buildings.length === 6, 'a city of one square keeps its six buildings');
}
const fx = REGIONS.cities(), kb = loadKb(), N = fx.N;
check(JSON.stringify(fx) === JSON.stringify(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'cities.json'), 'utf8'))), 'cities fixture equals a fresh makeFixture');

// a dead end no door asks for: three tiles across, street behind, no building at it
function deadEnds(q){
  const road = new Set(); q.reserved.forEach((v, c) => { if (v === 1) road.add(c); }); const has = (x, y) => x < 0 || y < 0 || x >= N || y >= N || road.has(y*N + x), out = [];
  for (const c of road) for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]){
    const x = c % N, y = (c/N) | 0, [i, j] = dy ? [1, 0] : [0, 1], line = [0, 1, 2].map(k => [x + i*k, y + j*k]);
    if (has(x - i, y - j) || has(x + 3*i, y + 3*j) || !line.every(([X, Y]) => has(X, Y) && !has(X + dx, Y + dy) && [1, 2, 3].every(k => has(X - dx*k, Y - dy*k)))) continue;
    if (!q.buildings.some(b => line.some(([X, Y]) => X >= b.x - 1 && X <= b.x + b.w && Y > b.door[1] && Y - b.door[1] <= 4))) out.push([x, y]); }
  return out;
}
let wide = 0, ends = 0, stood = 0, asked = 0, passed = 0; const seeds = [6102, 6103, 6104];
for (const seed of seeds){
  const f = seed === 6102 ? fx : makeCityFixture('t', seed).fixture, r = runPair(f, { kb }); if (!r.ok){ console.log(seed, r.reject || JSON.stringify(r.gates.gameplay.issues.slice(0, 3))); continue; } passed++;
  const town = f.squares.map((q, i) => q.town ? { ...r.squares[i], plan:q } : null).filter(Boolean);
  for (const q of town){ asked += q.plan.town.buildings.length; stood += q.buildings.length; ends += deadEnds(q).length;
    for (const s of Object.keys(q.plan.shared || {})) if (q.openings[s].length === 22) wide++;
    if (!['gym', 'pokemonCenter', 'mart'].every(id => count(q.plan.town.buildings, id) === q.buildings.filter(b => b.id === id).length)) check(false, `seed ${seed}: a square lost its gym, Center or Mart`); }
}
check(passed === seeds.length, `a city of four squares and a town of two solve and pass the gates (${passed} of ${seeds.length} seeds)`);
check(wide === 10*passed, 'the edge two squares of one city share is open 22 tiles wide, on both sides');
check(ends === 0, `no street ends where there is no door (${ends})`);
check(stood >= 0.9*asked, `${stood} of ${asked} buildings found a place`);
console.log(failures.length ? `\n${failures.length} failed` : '\nall passed');
process.exit(failures.length ? 1 : 0);
