// A region exported by the Forge, read and built: its towns, routes and landmarks, and the Cycling Road it picked (fromForge.js, cyclingPlan.js).
// The exports in tests/fixtures/forge/ come from the real page, with real elevation and water, and the bundled roads.
// Usage: node overworld/solver/testFromForge.js
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const { readForge, fromForge } = require('./fromForge.js'), { waysOver, waysRound } = require('./cyclingPlan.js'), { runPair } = require('./runPair.js'), { loadKb } = require('./loadKb.js');
let failures = 0; const check = (ok, name) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); if (!ok) failures++; };
const region = name => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, '..', '..', 'tests', 'fixtures', 'forge', `${name}.json.gz`))));
const deckOf = fx => fx.squares.filter(q => q.deck).map(q => `${q.x},${q.y}`).sort(), said = notes => notes.filter(n => n.startsWith('the Cycling Road: '));

{ // where the way below goes over the seams
  const q = (deck, ports, town) => ({ deck, ports, ...(town ? { town:{} } : {}) }), open = [q(true, { E:4 }), q(true, { W:4, E:4 }), q(true, { W:4 })], all = waysOver(open, 9);
  check(new Set(all.map(l => l.map(t => t > 4).join())).size === 4 && all.every(l => l.length === 2), 'three open squares have two seams, each with a way to either side');
  const town = s => [open[0], q(true, { W:4, E:4, [s]:4 }, true), open[2]];
  check(waysOver(town('N'), 9).every(l => l.every(t => t < 5)) && waysOver(town('S'), 9).every(l => l.every(t => t > 4)), "a town's ways over lie on the side of its cross street");
  const free = waysOver(town('E'), 9); check(free[0].every(t => t < 5) && free.find(l => l.some(t => t > 4)).every(t => t > 4), 'without a cross street all to the north is tried, for a road with bends, and then all to the south');
}
{ // what an export says
  const out = region('arlington'), { plan, seed } = readForge(out), road = out.cyclingRoad.squares;
  check(plan.cities.length === out.towns.filter(t => t.kind !== 'landmark').length && plan.routes.length === out.routes.length && seed === out.editorState.seed, 'every town and route is read');
  check(road.every(r => [...plan.squares, ...plan.cities.flatMap(c => c.squares)].some(q => q.x === r.x && q.y === r.y)), 'the squares of its Cycling Road are a route\'s or a town\'s');
  const old = { ...out, routes:out.routes.map(({ path, ...r }) => r) }; let told = ''; try { readForge(old); } catch (e){ told = e.message; }
  check(/export it again/.test(told), 'an export from before the routes had their squares is turned away, and says what to do');
  const none = fromForge({ ...out, cyclingRoad:null }); check(!deckOf(none.fixture).length && none.fixture.bikeShop && said(none.notes).join() === 'the Cycling Road: none', 'a region without a Cycling Road has none, and still a bike shop');
}
{ // the pick has no room: the next road has it
  const out = region('cascade'), { fixture, notes } = fromForge(out, { near:1 }), next = out.cyclingRoad.next[0].squares.map(r => `${r.x},${r.y}`).sort();
  check(deckOf(fixture).length >= 3 && deckOf(fixture).every(s => next.includes(s)) && said(notes).length === 2, `Cascade: ${said(notes).join('; ')}`);
}
{ // round corners: the way below comes in outside the corner and goes out inside, a town's street stays on one side
  const q = (x, y, deck, ports, turn, town) => ({ x, y, deck, ports, ...(turn ? { turn } : {}), ...(town ? { town:{} } : {}) }), road = town => [q(0, 0, true, { E:4 }), q(1, 0, true, { W:4, E:4 }), q(2, 0, true, { W:4, S:4 }, 'S', town), q(2, 1, 'down', { N:4 })];
  check(waysRound(road(false), 9)[0][1] < 5 && waysRound(road(false), 9)[0][2] < 5, 'before a corner to the south the way runs north of the deck, and leaves west of it');
  check(waysRound(road(true), 9).every(([, a, b]) => (a < 5) === (b > 4)), "a town's two ways lie both outside the corner or both inside");
}
const kb = loadKb();
{ // Denver's I-70 west of the city, which a Forge from before the corners didn't offer: four corners, and a town in one of them
  const out = region('denver'), squares = [[5, 4], [6, 4], [6, 5], [7, 5], [8, 5], [9, 5], [9, 4], [10, 4]].map(([x, y]) => ({ x, y })), { fixture, notes } = fromForge({ ...out, cyclingRoad:{ road:'I-70', squares } }, { near:1 });
  check(deckOf(fixture).length === 8 && fixture.squares.filter(q => q.turn).length === 4, `Denver, round corners: ${said(notes).join('; ')}`);
  const r = runPair(fixture, { kb }); check(r.ok, `the country round it is solved, all gates pass (${r.reject || r.step})`); if (r.ok) check(r.squares.filter(q => q.deck && q.deck.ramp).length === 2 && r.gates.gameplay.decks.length === 1, `one road, ${r.gates.gameplay.decks[0].ride} steps long`);
}
const bendsOf = fx => fx.bends || 0;
for (const [name, squares, bends] of [['arlington', 6, 0], ['denver', 11, 2], ['phoenix', 3, 0]]){      // through two towns, which leave no room for a bend, and over a river; the longest; from north to south, where the road swings instead
  const { fixture, notes } = fromForge(region(name), { near:1 }); check(deckOf(fixture).length === squares && bendsOf(fixture) === bends, `${name}: ${said(notes).join('; ')}, ${bendsOf(fixture)} bends`);
  const r = runPair(fixture, { kb }); check(r.ok, `${name}: the country round it is solved, all gates pass (${r.reject || r.step})`);
  if (r.ok) check(r.bikeShop && r.squares.filter(q => q.deck).length === squares, `${name}: the whole road stands, and a bike shop near it`);
}
console.log(failures ? `\n${failures} failed` : '\nall passed'); process.exit(failures ? 1 : 0);
