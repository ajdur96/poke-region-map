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
console.log(failed ? `${failed} FAILED` : 'All forge slot tests passed');
process.exit(failed ? 1 : 0);
