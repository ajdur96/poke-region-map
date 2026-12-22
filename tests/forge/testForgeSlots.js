// The Forge's fixed budgets: 16 towns, 34 routes and 24 landmarks (PL-15, PL-20, DU-03), and fitting the towns in.
// Usage: node tests/forge/testForgeSlots.js
'use strict';
const EmeraldSlots = require('../../src/export/pokeemerald/slots.js'), TownPacking = require('../../src/forge/townPacking.js');
const { TOWN_COUNT, clash, swapInTowns } = TownPacking;
let failed = 0;
const check = (cond, msg) => { if (!cond) failed++; console.log((cond ? 'PASS ' : 'FAIL ') + msg); };

const { TOWN_SLOTS, ROUTE_SLOTS, LANDMARK_SLOTS, RESERVED } = EmeraldSlots;
check(TOWN_COUNT === 16 && TOWN_SLOTS.length === TOWN_COUNT, 'a town name for each of the 16 towns');
check(ROUTE_SLOTS.length === 34, '34 route names');
check(LANDMARK_SLOTS.length === 24, '24 landmark names');
const all = [...TOWN_SLOTS, ...ROUTE_SLOTS, ...LANDMARK_SLOTS, ...RESERVED];
check(new Set(all).size === all.length, 'no map section is used twice');
check(RESERVED.includes('MAPSEC_SAFARI_ZONE') && !LANDMARK_SLOTS.includes('MAPSEC_SAFARI_ZONE'), 'the Safari Zone keeps its own map section');

const noClash = list => list.every((a, i) => list.every((b, j) => i === j || !clash(a, b)));
{ // the big place in the middle blocks both small ones
  const big = { x:5, y:5, score:9 }, west = { x:3, y:5, score:1 }, east = { x:7, y:5, score:1 };
  const got = swapInTowns([big], [big, west, east], 2);
  check(got.length === 2 && got.includes(west) && got.includes(east), 'one boxing-in place gives way to the two it blocked');
  check(swapInTowns([big], [big, west, east], 1)[0] === big, 'nothing moves when the count is already met');
  check(swapInTowns([big], [big, west], 2).length === 1, 'a region with too few places stays short');
}
{ // 200 seeded maps: the result never breaks the gap, never shrinks, and keeps to the wanted count
  let a = 7; const rng = () => { a = (a*1103515245 + 12345) % 2147483648; return a/2147483648; };
  let ok = true, before = 0, after = 0;
  for (let k = 0; k < 200; k++){
    const pool = Array.from({ length:30 }, () => ({ x:1 + Math.floor(rng()*26), y:1 + Math.floor(rng()*13), score:rng()*6 })).sort((p, q) => q.score - p.score);
    const greedy = []; for (const c of pool) if (greedy.length < 16 && greedy.every(o => !clash(o, c))) greedy.push(c);
    const got = swapInTowns(greedy, pool, 16);
    ok = ok && noClash(got) && got.length >= greedy.length && got.length <= 16 && got.every(c => pool.includes(c));
    before += greedy.length === 16; after += got.length === 16;
  }
  check(ok, 'swaps keep the gap, never lose a town and stop at 16');
  check(after > before, `more maps reach 16 towns: ${after} of 200, up from ${before}`);
}
{ // short regions: move, then borrow
  const { fillTowns, MAX_SHIFT } = TownPacking, grid = (w, h) => Array.from({ length:w*h }, (_, i) => ({ x:1 + i % w, y:1 + Math.floor(i/w) }));
  const a = { name:'Big', x:5, y:5, score:9 }, b = { name:'Crowded', x:6, y:5, score:1 };
  const two = fillTowns([a], [a, b], [], grid(26, 13), 2);
  check(two.length === 2 && two[0] === a && two[1].name === 'Crowded' && two[1].moved >= 1 && two[1].moved <= MAX_SHIFT, 'a crowded place moves to a free square nearby; the others stay put');
  const outside = Array.from({ length:40 }, (_, i) => ({ name:'Out' + i, x:-10 - i, y:i, score:0 }));
  const empty = fillTowns([], [], outside, grid(26, 13), 16);
  check(empty.length === 16 && noClash(empty) && empty.every(t => t.borrowed) && new Set(empty.map(t => t.name)).size === 16, 'an empty frame gets 16 spread-out towns with real names from outside it');
  const kept = fillTowns([a], [a, b], outside, grid(26, 13), 16);
  check(kept.length === 16 && kept.includes(a) && kept.filter(t => t.borrowed).length === 14, 'places inside the frame come before names from outside it');
  const islet = fillTowns([], [], outside, grid(5, 5), 16);
  check(islet.length === 4 && noClash(islet), 'too little land stays short (a 5×5 island holds 4 towns)');
  const sea = grid(26, 13).filter(q => q.x > 5 || q.y > 5), homes = Array.from({ length:8 }, (_, i) => ({ name:'Home' + i, x:3, y:3, score:i }));
  const afloat = fillTowns([], homes, outside, grid(5, 5), 16, sea), out = afloat.filter(t => t.floating);
  check(afloat.length === 16 && noClash(afloat) && out.length === 12, 'when the land is full, the rest float on the water: 4 on land, 12 afloat');
  check(homes.every(h => afloat.some(t => t.name === h.name)) && out.every(t => sea.some(q => q.x === t.x && q.y === t.y)), 'the island\'s own places float before names from outside it are used');
  check(fillTowns([], [], outside.slice(0, 3), grid(26, 13), 16).length === 3, 'no name is made up when real ones run out');
}
console.log(failed ? `${failed} FAILED` : 'All forge slot tests passed');
process.exit(failed ? 1 : 0);
