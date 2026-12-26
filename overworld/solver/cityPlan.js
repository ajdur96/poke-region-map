// O8a cities: what a town or city of more than one square is made of. cityLay.js finds the places.
//
//   one city    one Pokémon Center, one Mart and at most one gym for the whole of it, never one per square
//   districts   from the real land cover: the most built-up square is downtown; a square that is mostly trees and mostly not
//               built up is a park; the rest are homes. Each brings its share of the city's houses, and the more a square is
//               built up, the more it pulls the city's middle towards itself.
//   pond        a park gets one, in the corner that faces the rest of the city
// A town of one square keeps the lists it always had.
'use strict';

const PARK = 0.5, BUILT_UP = 0.5;                // a park has at least this share of trees and less than this built up; downtown at least this built up
const HOUSES = n => Math.min(5, 2 + Math.ceil(n/2));      // houses to a city of n squares, each one a room to furnish: Emerald's cities have two to five (owner, 2026-12-24: "wayy too many houses")
const HOMES = ['grayHouse', 'tanHouse', 'tanShop', 'tanWide'];                       // a paved city's, no two alike as far as they go
// what else stands in one, by its number of squares: one big building to enter, and places with no door at all
const SIGHTS = n => ['office', 'fountain', 'tower', ...(n > 3 ? ['tower'] : []), ...(n > 5 ? ['fountain', 'tower'] : [])];
// a city of more than four squares has Lilycove's look: more to visit, and blocks nobody enters
const COAST = 4, COAST_SIGHTS = ['museum', 'departmentStore', 'contestHall', 'motel', 'terminal', 'tanBlock', 'tanBlock'], COAST_HOMES = ['blueHouse', 'house', 'blueWide'];
// a town of more than two squares has Slateport's: its market, tent and museum
const MARKET = 2, MARKET_SIGHTS = ['market', 'battleTent', 'oceanMuseum'], MARKET_HOMES = ['purpleHouse', 'house'];
const POND = [3, 2];                             // coarse cells
const ONE = { city:['gym', 'pokemonCenter', 'mart', 'house', 'house', 'house'], town:['pokemonCenter', 'mart', 'house', 'house'] };

// cities: [{ name?, kind:'city'|'town', squares:[{ x, y }], start? }], a city has a gym
// land: { built(x, y), trees(x, y): shares 0 to 1 }; per: coarse cells to a square's side
// Returns [{ x, y, buildings, city, district, built, pond }] as fromPlan.js takes them, one for each square.
function cityPlan(cities, land, per){
  return cities.flatMap((c, k) => {
    const extra = c.start ? { start:c.start } : {}, gym = c.kind === 'city', n = c.squares.length, look = c.look || (gym ? n > COAST ? 'coast' : 'paved' : n > MARKET ? 'market' : null), homes = { coast:COAST_HOMES, market:MARKET_HOMES }[look] || HOMES;
    if (c.squares.length === 1) return [{ x:c.squares[0].x, y:c.squares[0].y, buildings:ONE[gym ? 'city' : 'town'].slice(), ...extra }];
    const all = c.squares.map(({ x, y }) => ({ x, y, city:k, ...(look ? { look } : {}), built:land.built(x, y), district:land.trees(x, y) >= PARK && land.built(x, y) < BUILT_UP ? 'park' : 'homes' }));
    if (all.every(q => q.district === 'park')) all[0].district = 'homes';                         // a city is never all park
    const paved = all.filter(q => q.district !== 'park'), top = paved.reduce((a, b) => b.built > a.built ? b : a); if (top.built >= BUILT_UP) top.district = 'downtown';
    const mid = f => paved.reduce((n, q) => n + f(q), 0)/paved.length, side = (own, other, size) => other < own ? 2 : other > own ? per - 2 - size : (per - size) >> 1;
    for (const q of all) if (q.district === 'park') q.pond = [side(q.x, mid(o => o.x), POND[0]), side(q.y, mid(o => o.y), POND[1]), ...POND];
    return all.map(q => ({ ...q, buildings:q !== top ? [] : [...(gym ? ['gym'] : []), 'pokemonCenter', 'mart', ...(look ? [...({ coast:COAST_SIGHTS, market:MARKET_SIGHTS }[look] || SIGHTS(n)), ...Array.from({ length:HOUSES(n) }, (_, i) => homes[i % homes.length])] : Array(HOUSES(n)).fill('house'))], ...extra }));
  });
}
module.exports = { cityPlan, HOUSES, HOMES };
