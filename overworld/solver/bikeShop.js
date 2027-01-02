// The bike shop (owner, 2026-12-29: free, near the Cycling Road). Which town has it, and where its door and its sign are.
//
//   which town   the one closest to a ramp, counted in squares; of two as close the larger one, then the first. Without a Cycling Road the
//                second largest (owner, 2027-01-01), for the largest has the Department Store: a city before a town, then by its squares
//   the building a town whose houses are General's has Mauville's own shop in place of a house (town.js, engine/cyclingRoad), a city one of the houses
//                of its own look, the one closest to its middle; so has a town without room for the shop
//   the sign     Emerald's signpost on plain ground by the door, where nobody has to pass
// Only a region that asks for it ("bikeShop":true) has one.
'use strict';

const { roadsOf } = require('./deck.js');
const SHOP = 'bikeShop', HOUSES = ['tanShop', 'house', 'blueHouse', 'purpleHouse', 'grayHouse', 'tanHouse', 'blueWide', 'tanWide'];       // the first kind there is
const GROUND = [1 | 3 << 12, 699 | 3 << 12], SIGN = 3 | 1 << 10, REACH = 3;          // blocks: grass, a city's paving, General's signpost; how far from the shop's front it may stand
const RING = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];

// [[square, ..], ..]: every town, a city's squares together
function towns(squares){
  const by = new Map(); squares.forEach((q, i) => { if (!q.town || q.look) return; const k = q.town.city === undefined ? `t${i}` : `c${q.town.city}`; by.set(k, [...(by.get(k) || []), i]); });
  return [...by.values()];
}
// the squares its ramps come down in: a stretch's first and last
const rampSquares = (squares, seams) => roadsOf(squares, seams).flatMap(row => [row[0], row[row.length - 1]]);
// the town that has it, or the only one there is, as a list of its squares; null where there is none
function pick(squares, seams){
  const ramps = rampSquares(squares, seams), gym = t => t.some(i => squares[i].town.buildings.includes('gym')) ? 1 : 0;
  const far = t => ramps.length ? Math.min(...t.flatMap(i => ramps.map(r => Math.abs(squares[i].x - squares[r].x) + Math.abs(squares[i].y - squares[r].y)))) : 0;
  const all = towns(squares).filter(t => t.some(i => squares[i].town.buildings.some(b => HOUSES.includes(b)))).sort((a, b) => far(a) - far(b) || (ramps.length ? 0 : gym(b) - gym(a)) || b.length - a.length || gym(b) - gym(a) || a[0] - b[0]);
  return all[ramps.length ? 0 : Math.min(1, all.length - 1)] || null;
}
// the fixture with the shop among that town's buildings. bikeShop 'house': its own building has no room there (cyclingPlan.js)
function plan(fx){
  if (!fx.bikeShop) return { fx, town:null };
  const town = pick(fx.squares, fx.seams); if (!town || fx.squares[town[0]].town.city !== undefined || fx.bikeShop === 'house') return { fx, town };
  const i = town[0], q = fx.squares[i], list = q.town.buildings.slice(), at = list.indexOf('house'), spare = list.filter(b => b === 'house').length > 1;
  if (!list.includes(SHOP)){ if (spare) list.splice(at, 1); list.splice(list.indexOf('gym') + 1, 0, SHOP); }          // laid early, for it is large and keeps off the edges
  return { town, fx:{ ...fx, squares:fx.squares.map((o, k) => k === i ? { ...o, town:{ ...o.town, buildings:list } } : o) } };
}
// a spot for the sign, closest to the door: plain grass or a city's paving, beside tiles it may stand next to (pairs), read from the south, and where nobody
// has to pass: the open ground round it stays in one piece without it
function signSpot(blocks, N, b, pairs){
  const [dx, dy] = b.door, at = (x, y) => blocks[y*N + x], walk = (x, y) => !(at(x, y) >> 10 & 3), id = (x, y) => at(x, y) & 0x3ff; let best = null;
  for (let y = dy; y <= dy + REACH; y++) for (let x = b.x - REACH; x < b.x + b.w + REACH; x++){
    if (x < 1 || y < 1 || x > N - 2 || y > N - 2 || (y > dy && Math.abs(x - dx) < 2) || !GROUND.includes(at(x, y)) || !walk(x, y + 1)) continue;
    const ok = (d, a, c) => pairs[d].has(a*1024 + c), S = SIGN & 0x3ff;
    if (!ok('east', id(x - 1, y), S) || !ok('east', S, id(x + 1, y)) || !ok('south', id(x, y - 1), S) || !ok('south', S, id(x, y + 1))) continue;
    const ring = RING.map(([i, j]) => walk(x + i, y + j)), side = [1, 3, 5, 7].filter(k => ring[k]), seen = new Set([side[0]]);
    for (const k of seen) for (const n of [(k + 1) % 8, (k + 7) % 8]) if (ring[n]) seen.add(n);
    if (!side.every(k => seen.has(k))) continue;
    const d = Math.abs(x - dx) + 2*(y - dy); if (!best || d < best[2]) best = [x, y, d];
  }
  return best && best.slice(0, 2);
}
// once the region is drawn: maps [{ blocks, w, buildings, x, y, pairs() }] as runPair.js has them. Puts the sign up; returns { square, door, building, sign? }
function open(town, maps){
  if (!town) return null;
  const all = town.flatMap(i => (maps[i].buildings || []).filter(b => b.door).map(b => ({ i, b, X:maps[i].x*maps[i].w + b.door[0], Y:maps[i].y*maps[i].w + b.door[1] }))); if (!all.length) return null;
  const mid = k => all.reduce((n, o) => n + o[k], 0)/all.length, mx = mid('X'), my = mid('Y'), kind = [SHOP, ...HOUSES].find(id => all.some(o => o.b.id === id)); if (!kind) return null;
  const { i, b } = all.filter(o => o.b.id === kind).sort((p, q) => Math.hypot(p.X - mx, p.Y - my) - Math.hypot(q.X - mx, q.Y - my))[0], m = maps[i], sign = signSpot(m.blocks, m.w, b, m.pairs());
  if (sign) m.blocks[sign[1]*m.w + sign[0]] = SIGN;
  return { square:i, building:b.id, door:b.door, ...(sign ? { sign } : {}) };
}
module.exports = { plan, pick, open, signSpot, rampSquares, SHOP, HOUSES, SIGN };
