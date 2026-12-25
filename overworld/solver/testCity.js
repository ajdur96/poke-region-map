// O8a tests: towns and cities of several squares (Node, picked up by the node-tests CI job).
// Usage: node overworld/solver/testCity.js
'use strict';
const fs = require('fs'), path = require('path');
const G = require('./gates.js'), { cityPlan, HOMES } = require('./cityPlan.js'), { loadKb } = require('./loadKb.js');
const { REGIONS, makeCityFixture } = require('./makeFixture.js'), { runPair } = require('./runPair.js'), { POST, TALL } = require('./cityLay.js'), { deadEnds } = require('./deadEnds.js');

const failures = [], check = (cond, msg) => { if (!cond) failures.push(msg); console.log((cond ? 'PASS ' : 'FAIL ') + msg); };
const count = (list, id) => list.filter(b => b === id).length;

{ // what stands where: Arlington's four squares, with their real land cover
  const land = { '0,0':[0.64, 0.24], '1,0':[0.81, 0.18], '0,1':[0.92, 0.08], '1,1':[0.2, 0.8] }, of = k => (x, y) => land[`${x},${y}`][k];
  const squares = [[1, 1], [0, 0], [1, 0], [0, 1]].map(([x, y]) => ({ x, y })), ask = { built:of(0), trees:of(1) };
  const PER = 9, plan = cityPlan([{ kind:'city', squares }], ask, PER), at = (x, y) => plan.find(q => q.x === x && q.y === y), all = plan.flatMap(q => q.buildings);
  check(['gym', 'pokemonCenter', 'mart'].every(id => count(all, id) === 1), 'a city of four squares has one gym, one Pokémon Center and one Mart');
  check(at(0, 1).district === 'downtown' && at(1, 1).district === 'park' && at(0, 0).district === 'homes' && at(1, 0).district === 'homes', 'the most built-up square is downtown, the wooded one a park, the rest homes');
  check(at(1, 1).pond && at(1, 1).pond[0] === 2 && at(1, 1).pond[1] === 2 && plan.filter(q => q.pond).length === 1, 'the park has a pond, in the corner that faces the rest of the city');
  check(count(cityPlan([{ kind:'town', squares }], ask, PER).flatMap(q => q.buildings), 'gym') === 0, 'a town has no gym');
  const woods = cityPlan([{ kind:'town', squares }], { ...ask, built:() => 0.1, trees:() => 0.9 }, PER), list = woods.flatMap(q => q.buildings);
  check(count(list, 'pokemonCenter') === 1 && count(list, 'mart') === 1 && woods.some(q => q.district !== 'park'), 'a town that is all woods still has its Center and Mart, and is never all park');
  const homes = list => list.filter(b => b === 'house' || HOMES.includes(b)).length;
  check(homes(all) === 4 && homes(cityPlan([{ kind:'town', squares:squares.slice(0, 2) }], ask, PER).flatMap(q => q.buildings)) === 3, 'four houses in a city of four squares and three in a town of two, as few as in Emerald');
  const one = cityPlan([{ kind:'city', squares:[squares[0]] }], ask, PER); check(one.length === 1 && one[0].city === undefined && one[0].buildings.length === 6, 'a city of one square keeps its six buildings');
}
const fx = REGIONS.cities(), kb = loadKb(), N = fx.N;
check(JSON.stringify(fx) === JSON.stringify(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'cities.json'), 'utf8'))), 'cities fixture equals a fresh makeFixture');

// is any tall grass scattered? A planted patch has straight edges: a tile has a neighbour across or down, and no patch has more than twelve corners
const ragged = tall => { const on = new Set(tall.map(t => `${t.x},${t.y}`)), has = (x, y) => on.has(`${x},${y}`), seen = new Set();
  return tall.some(t => { if (seen.has(`${t.x},${t.y}`)) return false; const patch = [t]; seen.add(`${t.x},${t.y}`); let corners = 0;
    for (const { x, y } of patch){ for (const [i, j] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) if (has(x + i, y) === has(x, y + j) && !(has(x + i, y) && has(x + i, y + j))) corners++;
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (has(x + i, y + j) && !seen.has(`${x + i},${y + j}`)){ seen.add(`${x + i},${y + j}`); patch.push({ x:x + i, y:y + j }); } }
    return patch.length < 3 || corners > 12; }); };
{ // over a corner the game draws the square diagonally across with the tileset of the map the player is in
  const map = (sec, x) => ({ blocks:Array.from({ length:N*N }, (_, c) => c === (N - 1)*N + x ? 746 : 1), w:N, h:N, ports:{}, sec }), seen = (sec, x) => G.technical(kb, 'rustboro', [map('rustboro', x), { ...map(sec, 0), blocks:Array(N*N).fill(1) }], [], null, [], [{ a:0, b:1, side:'SE' }]).issues.some(o => /across the corner/.test(o.rule));
  check(seen('petalburg', N - 3) && !seen('rustboro', N - 3) && !seen('petalburg', 3), 'paving near a corner is refused where the square across it has another tileset');
}
const FENCE = Object.values(POST), id = b => b & 0x3ff, side = { E:[1, 0], S:[0, 1] };
let ends = 0, stood = 0, asked = 0, passed = 0; const seeds = [6102, 6103, 6104], bad = { apart:0, tame:0, mown:0, ragged:0, alike:0, twins:0, paved:0, services:0, whole:0, seams:0, middle:0, park:0 };
for (const seed of seeds){
  const f = seed === 6102 ? fx : makeCityFixture('t', seed).fixture, r = runPair(f, { kb }); if (!r.ok){ console.log(seed, r.reject || JSON.stringify(r.gates.gameplay.issues.slice(0, 3))); continue; } passed++;
  const town = f.squares.map((q, i) => q.town ? { ...r.squares[i], plan:q } : null).filter(Boolean);
  const seen = new Set();                                  // the region's parks so far
  for (const n of new Set(town.map(q => q.plan.town.city))){
    const mine = town.filter(q => q.plan.town.city === n), want = mine.flatMap(q => q.plan.town.buildings), have = mine.flatMap(q => q.buildings.map(b => b.id));
    asked += want.length; stood += have.length; if (!['gym', 'pokemonCenter', 'mart'].every(b => count(want, b) === count(have, b))) bad.services++;
    // the core: no building further than 12 tiles from the next; outside it tall grass, and none beside a building
    const all = mine.flatMap(q => q.buildings.map(b => ({ x:q.x*N + b.x, y:q.y*N + b.y, w:b.w, h:b.h }))), gap = (a, b) => Math.max(a.x - b.x - b.w, b.x - a.x - a.w, a.y - b.y - b.h, b.y - a.y - a.h);
    if (all.some(a => !all.some(b => b !== a && gap(a, b) <= 12))) bad.apart++;
    const tall = mine.flatMap(q => q.blocks.flatMap((b, c) => id(b) === TALL ? [{ x:q.x*N + c % N, y:q.y*N + ((c/N) | 0), w:1, h:1 }] : []));
    if (tall.length < 15*mine.length) bad.tame++; if (tall.some(t => all.some(b => gap(t, b) < 4))) bad.mown++;
    if (ragged(tall)) bad.ragged++; { const parks = mine.flatMap(q => q.parks.map(p => p.name)); if (!parks.length || parks.some(p => seen.has(p))) bad.alike++; parks.forEach(p => seen.add(p)); }
    if (mine.length === 4){ const kinds = have.filter(b => HOMES.includes(b)); if (new Set(kinds).size !== kinds.length) bad.twins++;
      if (count(mine.flatMap(q => q.blocks.map(b => id(b))), 699) < 300) bad.paved++; }
    for (const q of mine){ ends += deadEnds(q, N).length;
      if (!q.buildings.every(b => b.x > 0 && b.y > 0 && b.x + b.w < N && b.y + b.h < N)) bad.whole++;
      if (q.plan.town.pond && !FENCE.every(t => q.blocks.some(b => id(b) === t))) bad.park++;
      for (const [s, [dx, dy]] of Object.entries(side)){ const o = mine.find(o => o.x === q.x + dx && o.y === q.y + dy); if (!o) continue;
        if (!q.openings[s] || q.openings[s].length !== o.openings[dx ? 'W' : 'N'].length) bad.seams++; } }
    // four squares: the game must draw the square diagonally across, or its border trees show in the middle of the city
    for (const q of mine){ const o = mine.find(o => o.x === q.x + 1 && o.y === q.y + 1); if (o && mine.length === 4 && !(f.diagonals || []).length) bad.middle++; } }
}
check(passed === seeds.length, `a city of four squares and a town of two solve and pass the gates (${passed} of ${seeds.length} seeds)`);
check(!bad.services, 'each has the gym, Center and Mart it asks for, wherever in the city they stand');
check(!bad.apart, 'the buildings of a city stand together');
check(!bad.tame && !bad.mown, 'tall grass grows round the core of a city, and none by its buildings');
check(!bad.ragged, 'tall grass in a city stands in blocks: straight-edged, none alone');
check(!bad.alike, 'every city has a park, and no two parks of a region are the same');
check(!bad.twins && !bad.paved, 'a city of four squares is paved, and no two of its houses look alike');
check(!bad.whole, 'no building stands on or across the line between two squares');
check(!bad.seams, 'two squares of one city open onto each other, alike on both sides');
check(!bad.middle, 'no border trees in the middle of a city of four');
check(!bad.park, 'a park with a pond has its whole fence');
check(ends === 0, `no street ends where there is no door (${ends})`);
check(stood >= 0.75*asked, `${stood} of ${asked} buildings found a place`);
console.log(failures.length ? `\n${failures.length} failed` : '\nall passed');
process.exit(failures.length ? 1 : 0);
