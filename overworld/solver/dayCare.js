// The Day Care (owner, 2027-01-01: in the smallest town with nothing to its north, its yard fenced as on Route 117, so that it seems to go on; 2027-01-02: "a free
// north east or west side should count").
//
//   which town   one of one square with nothing to its north, west or east. The one with the least built-up land (Claude's measure: the Forge knows no population
//                for most small towns); of two as built-up, or where no square says, the first. Not the bike shop's, for a square has one tileset besides
//                General and the fence is Mauville's; for the same reason no town with a dungeon's door, the Cycling Road or a bridge
//   which side   of those with nothing past them north, as in Emerald, then west, then east
//   where        house, fence and yard are one piece made of Route 117 (tools/overworld/buildSolverRules.py), set at that edge of the square by town.js. The
//                player never stands where the map's end comes into view beside the yard, and the man at the gap keeps everybody out
//   no room      the town's next free side has it, then the next smallest town
// Only a region that asks for it ("dayCare":true) has one.
'use strict';

// in the piece for each side: the man, where he waits with an Egg, the two Pokémon, the sign
const at = (gap, sign) => ({ man:[gap, 4], egg:[gap, 6], yard:[[gap, 2], [gap + 2, 2]], sign:[sign, 5] });
const PIECES = { dayCare:at(7, 9), dayCareWest:at(9, 11), dayCareEast:at(8, 1) }, SIDES = { N:['dayCare', 0, -1], W:['dayCareWest', -1, 0], E:['dayCareEast', 1, 0] };
const TALL = 5, AWAY = 7;                        // how far the player sees up or down, and to a side

// the towns that may have it with the side its yard runs off, the smallest town first
function candidates(fx, taken = []){
  const free = (q, [, dx, dy], side) => q.ports[side] === undefined && !fx.squares.some(o => o.x === q.x + dx && o.y === q.y + dy);
  return fx.squares.map((q, i) => ({ q, i })).filter(({ q, i }) => q.town && q.town.city === undefined && !q.look && !q.landmark && !q.deck && !(q.crossings || []).length && !taken.includes(i))
    .sort((a, b) => (a.q.town.builtUp ?? 0) - (b.q.town.builtUp ?? 0) || a.i - b.i).flatMap(({ q, i }) => Object.entries(SIDES).filter(([side, s]) => free(q, s, side)).map(([side]) => ({ i, side })));
}
// the fixture with the Day Care in that town, in place of a house where it has another
function plan(fx, { i, side }){
  const q = fx.squares[i], list = q.town.buildings.slice(), at = list.indexOf('house'); if (list.filter(b => b === 'house').length > 1) list.splice(at, 1);
  return { ...fx, squares:fx.squares.map((o, k) => k === i ? { ...o, town:{ ...o.town, buildings:[SIDES[side][0], ...list] } } : o) };
}
// where its people, Pokémon and sign are in the square, or null where the town has none
function open(buildings){
  const b = (buildings || []).find(b => PIECES[b.id]); if (!b) return null; const { yard, ...one } = PIECES[b.id], at = ([x, y]) => [b.x + x, b.y + y];
  return { side:b.edge, door:b.door, ...Object.fromEntries(Object.entries(one).map(([k, p]) => [k, at(p)])), yard:yard.map(at), x:b.x, y:b.y, w:b.w, h:b.h };
}
// does whoever stands here see the yard together with the end of the map? N: the map's width
function seesEnd(d, x, y, N){
  if (d.side === 'N') return y < d.h - 1;
  return (d.side === 'W' ? x : N - 1 - x) < AWAY && y >= d.y - TALL && y < d.y + d.h - 1 + TALL;
}
module.exports = { candidates, plan, open, seesEnd };
