// City footprints sized like HeartGold and SoulSilver's: 1, 2, 3, 4 or 6 squares, earned by real people and real built-up
// land. Pure: squares in, squares out. Plain script and Node module, like townPacking.js, until F2 brings ES modules.
(() => {
'use strict';
// cap: the most cities of a size one region may hold, never a quota. HGSS has one city of 6 (Goldenrod), four of 4 and
// three of 2; Platinum adds two of 3 (Solaceon's L, Celestic's row). minPop and minFoot: the real population and the
// connected built-up squares that score a size. A city gets the average of the two scores, rounded down.
const SIZES = [
  { size:6, cap:1, minPop:500000, minFoot:12 },
  { size:4, cap:3, minPop:100000, minFoot:8 },
  { size:3, cap:2, minPop:30000, minFoot:5 },
  { size:2, cap:4, minPop:10000, minFoot:2 },
];
const MIN_BUILT = 0.5;        // a square a city grows into is at least half built-up, so parks, woods and farmland stay wild
const TOWN_SHARE = 0.25;      // towns take at most a quarter of the squares the player can walk
const ROUTE_COST = 1;         // a square some route uses weighs more than any difference in built-up land

// The shapes allowed: a pair, a row or an L of 3, a 2×2 block and a 3×2 one, turned any way. Ls, Ts and zigzags of 4 are
// left out as too odd. Squares are offsets from the shape's top-left corner.
const SHAPES = (() => {
  const box = (w, h) => Array.from({ length:w*h }, (_, i) => [i % w, (i/w) | 0]);
  return { 1:[box(1, 1)], 2:[box(2, 1), box(1, 2)], 3:[box(3, 1), box(1, 3), ...[0, 1, 2, 3].map(k => box(2, 2).filter((_, i) => i !== k))], 4:[box(2, 2)], 6:[box(3, 2), box(2, 3)] };
})();

// All the ways a shape of n squares can cover a town's own square, as offsets from that square, which always comes first.
function placements(n){
  return (SHAPES[n] || []).flatMap(sq => sq.map(([hx, hy]) => sq.map(([x, y]) => [x - hx, y - hy]).sort((a, b) => (a[0] || a[1] ? 1 : 0) - (b[0] || b[1] ? 1 : 0))));
}

// How many built-up squares belong to each town: joined edge to edge to its own square, and nearer to it than to any other
// town. Returns Map(id → squares). built(x, y) is 0 off the map.
function footprints(towns, built){
  const d = (t, x, y) => Math.hypot(t.x - x, t.y - y), out = new Map();
  const nearest = (x, y) => towns.reduce((a, t) => d(t, x, y) < d(a, x, y) ? t : a);
  for (const t of towns){
    const seen = new Set([t.x + ',' + t.y]), sq = [[t.x, t.y]];
    for (const [x, y] of sq) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){
      const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
      if (seen.has(k) || built(nx, ny) < MIN_BUILT || nearest(nx, ny) !== t) continue;
      seen.add(k); sq.push([nx, ny]);
    }
    out.set(t.id, sq.length);
  }
  return out;
}
// 0 for 1 square up to 4 for 6 squares
const scoreOf = (v, key) => { const i = SIZES.findIndex(s => v >= s[key]); return i < 0 ? 0 : SIZES.length - i; };
const stepOf = (pop, foot) => Math.floor((scoreOf(pop, 'minPop') + scoreOf(foot, 'minFoot'))/2);

// Towns with no population on file never grow: the place data can hold a park or a building under a town's label, and
// its footprint is then its neighbours' buildings.
// towns: [{ id, x, y, pop, squares:[{ x, y }], fixed }]; `fixed` ones (locked, floating) keep their squares but count against the caps.
// built(x, y): built-up share 0 to 1. free(x, y): a square a city may stand on. onRoute(x, y): some route uses it.
// gap: the smallest distance between two towns' squares. walkable: squares the player can walk before any city grows.
// Returns Map(id → offsets) for the towns that grow, highest score first.
function growCities({ towns, built, free, onRoute, gap, walkable }){
  const out = new Map(), at = new Map(towns.map(t => [t.id, t.squares]));
  const left = new Map(SIZES.map(s => [s.size, s.cap]));
  for (const t of towns) if (t.fixed && left.has(t.squares.length)) left.set(t.squares.length, left.get(t.squares.length) - 1);
  let total = towns.reduce((n, t) => n + t.squares.length, 0);
  const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  const foot = footprints(towns, built), step = t => stepOf(t.pop, foot.get(t.id));
  for (const t of towns.filter(t => !t.fixed && t.pop > 0).sort((a, b) => step(b) - step(a) || b.pop - a.pop || a.id - b.id)){
    const others = towns.filter(o => o !== t).flatMap(o => at.get(o.id));
    const ok = q => free(q.x, q.y) && built(q.x, q.y) >= MIN_BUILT && others.every(o => cheb(o, q) >= gap);
    for (const [i, { size }] of SIZES.entries()){
      if (SIZES.length - i > step(t) || left.get(size) <= 0) continue;
      let best = null, bestScore = -Infinity, walk = 0;
      for (const shape of placements(size)){
        const grown = shape.slice(1).map(([dx, dy]) => ({ x:t.x + dx, y:t.y + dy }));
        if (!grown.every(ok)) continue;
        // a square off the routes adds one to the squares the player can walk; one on a route only changes hands
        const taken = grown.filter(q => onRoute(q.x, q.y)).length;
        if (total + size - 1 > TOWN_SHARE*(walkable + size - 1 - taken)) continue;
        const score = grown.reduce((s, q) => s + built(q.x, q.y), 0) - ROUTE_COST*taken;
        if (score > bestScore + 1e-9){ best = shape; bestScore = score; walk = size - 1 - taken; }
      }
      if (!best) continue;
      out.set(t.id, best); at.set(t.id, best.map(([dx, dy]) => ({ x:t.x + dx, y:t.y + dy })));
      left.set(size, left.get(size) - 1); total += size - 1; walkable += walk; break;
    }
  }
  return out;
}

const CityShapes = { SIZES, SHAPES, MIN_BUILT, TOWN_SHARE, stepOf, footprints, placements, growCities };
if (typeof module !== 'undefined' && module.exports) module.exports = CityShapes;
if (typeof window !== 'undefined') window.CityShapes = CityShapes;
})();
