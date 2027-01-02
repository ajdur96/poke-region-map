// The Day Care (owner, 2027-01-01: in the smallest town with nothing to its north, its yard fenced as on Route 117, so that it seems to go on).
//
//   which town   one of one square with no square to its north. The one with the least built-up land (Claude's measure: the Forge knows no population for
//                most small towns); of two as built-up, or where no square says, the first. Not the bike shop's, for a square has one tileset besides
//                General and the fence is Mauville's; for the same reason no town with a dungeon's door, the Cycling Road or a bridge
//   where        house, fence and yard are one piece of Route 117 (tools/overworld/buildSolverRules.py), hung from the square's top edge by town.js. The
//                player never stands where the map's end comes into view from the yard's front, and the man at the gap keeps everybody out
//   no room      the next smallest town has it
// Only a region that asks for it ("dayCare":true) has one.
'use strict';

const ID = 'dayCare', MAN = [7, 4], EGG = [7, 6], YARD = [[7, 2], [9, 2]], SIGN = [9, 5];       // in the piece: the man, where he waits with an Egg, the two Pokémon, the sign

// the towns that may have it, the smallest first
function candidates(fx, taken = []){
  const north = q => fx.squares.some(o => o.x === q.x && o.y === q.y - 1);
  return fx.squares.map((q, i) => ({ q, i })).filter(({ q, i }) => q.town && q.town.city === undefined && !q.look && !q.landmark && !q.deck && !(q.crossings || []).length && q.ports.N === undefined && !north(q) && !taken.includes(i))
    .sort((a, b) => (a.q.town.builtUp ?? 0) - (b.q.town.builtUp ?? 0) || a.i - b.i).map(o => o.i);
}
// the fixture with the Day Care in that town, in place of a house where it has another
function plan(fx, i){
  const q = fx.squares[i], list = q.town.buildings.slice(), at = list.indexOf('house'); if (list.filter(b => b === 'house').length > 1) list.splice(at, 1);
  return { ...fx, squares:fx.squares.map((o, k) => k === i ? { ...o, town:{ ...o.town, buildings:[ID, ...list] } } : o) };
}
// where its people, Pokémon and sign are in the square, or null where the town had no room
function open(buildings){
  const b = (buildings || []).find(b => b.id === ID); if (!b) return null; const at = ([x, y]) => [b.x + x, b.y + y];
  return { door:b.door, man:at(MAN), egg:at(EGG), yard:YARD.map(at), sign:at(SIGN), x:b.x, y:b.y, w:b.w, h:b.h };
}
module.exports = { candidates, plan, open, ID };
