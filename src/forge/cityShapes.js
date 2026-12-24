// City footprints sized like HeartGold and SoulSilver's: 1, 2, 3, 4 or 6 squares, earned by real people and real built-up
// land. Pure: squares in, squares out. Plain script and Node module, like townPacking.js, until F2 brings ES modules.
(() => {
'use strict';
// cap: the most cities of a size one region may hold, never a quota. HGSS has one city of 6 (Goldenrod), four of 4 and
// three of 2; Platinum adds two of 3 (Solaceon's L, Celestic's row). minPop: the real population a size asks for.
const SIZES = [
  { size:6, cap:1, minPop:500000 },
  { size:4, cap:3, minPop:100000 },
  { size:3, cap:2, minPop:30000 },
  { size:2, cap:4, minPop:10000 },
];
const MIN_BUILT = 0.5;        // a square a city grows into is at least half built-up, so parks, woods and farmland stay wild
const TOWN_SHARE = 0.25;      // towns take at most a quarter of the squares the player can walk
const ROUTE_COST = 1;         // a square some route uses weighs more than any difference in built-up land
const ODD_COST = 1;           // so an L or a T of 4 squares wins only where a 2×2 block won't fit or would take 2 or more route squares

// Every shape of n squares that joins edge to edge, has no holes and fits a 3×2 box. The two-step zigzag of 4 is left out
// as too odd. Squares are offsets from the shape's top-left corner.
const SHAPES = (() => {
  const out = {};
  for (const [w, h] of [[3, 2], [2, 3]]) for (let m = 1; m < 1 << (w*h); m++){
    const sq = []; for (let i = 0; i < w*h; i++) if (m >> i & 1) sq.push([i % w, (i/w) | 0]);
    if (Math.min(...sq.map(s => s[0])) || Math.min(...sq.map(s => s[1])) || !joined(sq) || zigzag(sq)) continue;
    const list = out[sq.length] = out[sq.length] || [], key = String(sq);
    if (!list.some(o => String(o) === key)) list.push(sq);
  }
  return out;
})();
function joined(sq){
  const seen = [sq[0]];
  for (const a of seen) for (const b of sq) if (!seen.includes(b) && Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1) seen.push(b);
  return seen.length === sq.length;
}
function zigzag(sq){          // S or Z: 4 squares in a full 3×2 box, with two opposite corners missing
  const w = Math.max(...sq.map(s => s[0])) + 1, h = Math.max(...sq.map(s => s[1])) + 1, has = (x, y) => sq.some(s => s[0] === x && s[1] === y);
  return sq.length === 4 && w*h === 6 && has(0, 0) === has(w - 1, h - 1) && has(w - 1, 0) === has(0, h - 1);
}
const isBlock = sq => sq.length === (Math.max(...sq.map(s => s[0])) - Math.min(...sq.map(s => s[0])) + 1)*(Math.max(...sq.map(s => s[1])) - Math.min(...sq.map(s => s[1])) + 1);

// All the ways a shape of n squares can cover a town's own square, as offsets from that square, which always comes first.
function placements(n){
  return (SHAPES[n] || []).flatMap(sq => sq.map(([hx, hy]) => sq.map(([x, y]) => [x - hx, y - hy]).sort((a, b) => (a[0] || a[1] ? 1 : 0) - (b[0] || b[1] ? 1 : 0))));
}

// towns: [{ id, x, y, pop, squares:[{ x, y }], fixed }]; `fixed` ones (locked, floating) keep their squares but count against the caps.
// built(x, y): built-up share 0 to 1. free(x, y): a square a city may stand on. onRoute(x, y): some route uses it.
// gap: the smallest distance between two towns' squares. walkable: squares the player can walk before any city grows.
// Returns Map(id → offsets) for the towns that grow, biggest population first.
function growCities({ towns, built, free, onRoute, gap, walkable }){
  const out = new Map(), at = new Map(towns.map(t => [t.id, t.squares]));
  const left = new Map(SIZES.map(s => [s.size, s.cap]));
  for (const t of towns) if (t.fixed && left.has(t.squares.length)) left.set(t.squares.length, left.get(t.squares.length) - 1);
  let total = towns.reduce((n, t) => n + t.squares.length, 0);
  const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  for (const t of towns.filter(t => !t.fixed && t.pop > 0).sort((a, b) => b.pop - a.pop || a.id - b.id)){
    const others = towns.filter(o => o !== t).flatMap(o => at.get(o.id));
    const ok = q => free(q.x, q.y) && built(q.x, q.y) >= MIN_BUILT && others.every(o => cheb(o, q) >= gap);
    for (const { size, minPop } of SIZES){
      if (t.pop < minPop || left.get(size) <= 0) continue;
      let best = null, bestScore = -Infinity, walk = 0;
      for (const shape of placements(size)){
        const grown = shape.slice(1).map(([dx, dy]) => ({ x:t.x + dx, y:t.y + dy }));
        if (!grown.every(ok)) continue;
        // a square off the routes adds one to the squares the player can walk; one on a route only changes hands
        const taken = grown.filter(q => onRoute(q.x, q.y)).length;
        if (total + size - 1 > TOWN_SHARE*(walkable + size - 1 - taken)) continue;
        const score = grown.reduce((s, q) => s + built(q.x, q.y), 0) - ROUTE_COST*taken - (size === 4 && !isBlock(shape) ? ODD_COST : 0);
        if (score > bestScore + 1e-9){ best = shape; bestScore = score; walk = size - 1 - taken; }
      }
      if (!best) continue;
      out.set(t.id, best); at.set(t.id, best.map(([dx, dy]) => ({ x:t.x + dx, y:t.y + dy })));
      left.set(size, left.get(size) - 1); total += size - 1; walkable += walk; break;
    }
  }
  return out;
}

const CityShapes = { SIZES, SHAPES, MIN_BUILT, TOWN_SHARE, isBlock, placements, growCities };
if (typeof module !== 'undefined' && module.exports) module.exports = CityShapes;
if (typeof window !== 'undefined') window.CityShapes = CityShapes;
})();
