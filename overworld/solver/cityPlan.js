// O8a cities: what stands in each square of a town or city that covers more than one.
//
//   one city    one Pokémon Center, one Mart and at most one gym for the whole of it, never one per square
//   centre      the square most routes arrive at (the most built-up of those) holds the Center and the Mart
//   gym         the most built-up other square that isn't a park, so there is a walk through the city to it
//   districts   from the real land cover: the most built-up square is downtown, houses close together; a square that is
//               mostly trees and mostly not built up is a park; the rest are homes, with more trees between them
// A town of one square keeps the lists it always had.
'use strict';

const PARK = 0.5, BUILT_UP = 0.5;                // a park has at least this share of trees and less than this built up; downtown at least this built up
const HOUSES = { downtown:8, homes:4, park:1 };  // houses asked for; the centre's and the gym's take the place of two
const OPEN = { downtown:0.85, homes:0.65, park:0.5 };      // share of a district's land the player can walk, where one square's town has 0.6 (open.js)
const ONE = { city:['gym', 'pokemonCenter', 'mart', 'house', 'house', 'house'], town:['pokemonCenter', 'mart', 'house', 'house'] };

// cities: [{ name?, kind:'city'|'town', squares:[{ x, y }], start? }], a city has a gym
// land: { built(x, y), trees(x, y): shares 0 to 1; routes(x, y): how many routes arrive at that square from outside }
// Returns [{ x, y, buildings, city, district }] as fromPlan.js takes them, one for each square.
function cityPlan(cities, land){
  return cities.flatMap((c, k) => {
    const extra = c.start ? { start:c.start } : {}, gym = c.kind === 'city';
    if (c.squares.length === 1) return [{ x:c.squares[0].x, y:c.squares[0].y, buildings:ONE[gym ? 'city' : 'town'].slice(), ...extra }];
    const all = c.squares.map(({ x, y }, i) => ({ x, y, i, built:land.built(x, y), trees:land.trees(x, y), routes:land.routes(x, y) }));
    const most = (list, ...by) => list.slice().sort((a, b) => { for (const f of by) if (f(a) !== f(b)) return f(b) - f(a); return a.i - b.i; })[0];
    for (const q of all) q.district = q.trees >= PARK && q.built < BUILT_UP ? 'park' : 'homes';
    const paved = all.filter(q => q.district !== 'park'), busy = paved.length ? paved : all;       // a city that is all park still needs its Center
    const top = most(busy, q => q.built); if (top.built >= BUILT_UP) top.district = 'downtown';
    const centre = most(busy, q => q.routes, q => q.built), others = busy.filter(q => q !== centre), arena = gym ? most(others.length ? others : [centre], q => q.built) : null;
    return all.map(q => {
      const buildings = [...(q === arena ? ['gym'] : []), ...(q === centre ? ['pokemonCenter', 'mart'] : [])];
      const houses = Math.max(1, HOUSES[q.district] - (buildings.length ? 2 : 0));
      return { x:q.x, y:q.y, buildings:[...buildings, ...Array(houses).fill('house')], city:k, district:q.district, open:OPEN[q.district], ...extra };
    });
  });
}
module.exports = { cityPlan, HOUSES, OPEN };
