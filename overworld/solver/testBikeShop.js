// The bike shop: which town has it (bikeShop.js), its building and sign, and that nothing else of a town changes.
// Usage: node overworld/solver/testBikeShop.js
'use strict';
const path = require('path'), B = require('./bikeShop.js'), { runPair } = require('./runPair.js'), { REGIONS } = require('./makeFixture.js'), { loadKb } = require('./loadKb.js');
let failures = 0; const check = (ok, name) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); if (!ok) failures++; };
const town = (x, y, extra = {}, buildings = ['pokemonCenter', 'mart', 'house', 'house']) => ({ x, y, town:{ buildings, ...extra } }), route = (x, y, deck) => ({ x, y, ...(deck ? { deck } : {}) });
const row = (from, n) => Array.from({ length:n }, (_, k) => ({ a:from + k, b:from + k + 1, side:'E' }));

{ // which town
  const seams = row(0, 2), road = [route(0, 0, true), route(1, 0, true), route(2, 0, true)], pick = towns => B.pick([...road, ...towns], seams);
  check(B.rampSquares(road, seams).join() === '0,2', 'the ramps come down in the first and last square of the road');
  const bent = [route(0, 0, true), { ...route(1, 0, true), turn:'S' }, route(1, 1, 'down')]; check(B.rampSquares(bent, [{ a:0, b:1, side:'E' }, { a:1, b:2, side:'S' }]).join() === '0,2', 'also of one that turns');
  check(pick([town(1, 2), town(3, 0)]).join() === '4', 'the town closest to a ramp has it, not one beside the middle of the road');
  check(pick([town(0, 2), town(2, 2, { city:1 }), town(3, 2, { city:1 }, [])]).join() === '4,5', 'of two as close, the larger one');
  check(pick([town(0, 1), town(9, 9, { city:0 }, ['gym', 'house'])]).join() === '3', 'a small town by the ramp comes before a large one far off');
  const none = [town(0, 0), town(5, 0, { city:3 }, ['house']), town(6, 0, { city:3 }, []), town(9, 0, {}, ['gym', 'house'])];
  check(B.pick(none, []).join() === '1,2', 'without a Cycling Road the second largest has it, after the one city'); check(B.pick(none.slice(0, 3), []).join() === '0', 'and without a city the second largest town'); check(B.pick(none.slice(0, 1), []).join() === '0', 'and where there is only one, that one');
  check(B.pick([route(0, 0)], []) === null, 'no town, no shop');
  const fx = { bikeShop:true, seams:[], squares:[town(0, 0)] }; check(B.plan(fx).fx.squares[0].town.buildings.join() === 'bikeShop,pokemonCenter,mart,house' && fx.squares[0].town.buildings.length === 4, 'it takes the place of a house');
  check(B.plan({ ...fx, bikeShop:undefined }).town === null, 'only a region that asks for it has one');
}
const kb = loadKb(), only = process.argv[2];
const blocksOf = (q, s) => q.blocks[s[1]*q.w + s[0]];
for (const [name, building] of [['deckTowns', 'bikeShop'], ['cities', 'house'], ['marketTown', 'house']]){
  if (only && only !== name) continue;
  const fx = { ...REGIONS[name](), bikeShop:true }, r = runPair(fx, { kb }); check(r.ok, `${name}: solved, all gates pass (${r.reject || r.step})`); if (!r.ok) continue;
  const s = r.bikeShop, q = s && r.squares[s.square], b = q && q.buildings.find(b => b.door && b.door.join() === s.door.join()); check(s && s.building === building && b.id === building, `${name}: the shop is a ${s && s.building}`);
  check(s && s.sign && blocksOf(q, s.sign) === B.SIGN && Math.abs(s.sign[0] - s.door[0]) + Math.abs(s.sign[1] - s.door[1]) < 9, `${name}: its sign stands by the door (${s && s.sign})`);
  if (building === 'bikeShop') check(q.secondary === 'cyclingroad' && r.squares.flatMap(q => q.buildings || []).length === fx.squares.reduce((n, q) => n + (q.town ? q.town.buildings.length : 0), 0), `${name}: no building is missing`);
}
console.log(failures ? `\n${failures} failed` : '\nall passed'); process.exit(failures ? 1 : 0);
