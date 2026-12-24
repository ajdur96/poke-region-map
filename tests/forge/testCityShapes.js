// City footprints like HGSS's (src/forge/cityShapes.js): which shapes exist, who earns them, and what stays wild.
// Usage: node tests/forge/testCityShapes.js
'use strict';
const { SIZES, SHAPES, TOWN_SHARE, stepOf, footprints, placements, growCities } = require('../../src/forge/cityShapes.js');
let failed = 0;
const check = (cond, msg) => { if (!cond) failed++; console.log((cond ? 'PASS ' : 'FAIL ') + msg); };
const count = n => (SHAPES[n] || []).length;

check(count(2) === 2 && count(3) === 6 && count(4) === 1 && count(6) === 2, '2 pairs, 6 threes (rows and Ls), one 2×2 block, 2 sixes');
check(Object.values(SHAPES).flat().every(sq => { const w = Math.max(...sq.map(s => s[0])), h = Math.max(...sq.map(s => s[1])); return Math.max(w, h) <= 2 && Math.min(w, h) <= 1; }), 'every shape fits a 3×2 box');
check(!SHAPES[5], 'no city of 5, so no crosses');
check([2, 3, 4, 6].every(n => placements(n).every(p => p.length === n && p[0][0] === 0 && p[0][1] === 0)), 'a town always keeps its own square, first in the list');

const town = (id, x, y, pop, more = {}) => ({ id, x, y, pop, squares:[{ x, y }], ...more });
const grow = (towns, more = {}) => growCities({ towns, gap:3, walkable:200, free:(x, y) => x > 0 && y > 0 && x < 27 && y < 14, onRoute:() => false, ...more, built:(x, y) => x >= 0 && y >= 0 && x < 28 && y < 15 ? (more.built ? more.built(x, y) : 1) : 0 });
const sizeOf = (towns, more) => { const g = grow(towns, more); return towns.map(t => (g.get(t.id) || [0]).length); };
check(String(sizeOf([town(1, 5, 5, 600000), town(2, 12, 5, 150000), town(3, 19, 5, 40000), town(4, 5, 11, 12000), town(5, 12, 11, 9000), town(6, 19, 11, 0)])) === '6,4,4,3,3,1', 'with built-up land all round, more people make a bigger city, and none on file means 1');
check(String(sizeOf([town(1, 5, 5, 600000)], { built:() => 0.4 })) === '1', 'a big population without built-up land stays on 1 square');
check(String(sizeOf([town(1, 5, 5, 600000)], { built:(x, y) => y === 5 && x < 13 ? 1 : 0 })) === '3', 'built-up land in one row makes a row of 3');
check(String(sizeOf([town(1, 5, 5, 600000)], { built:(x, y) => x === 7 ? 1 : 0 })) === '1', 'built-up land that does not touch the town does not count');
const many = Array.from({ length:12 }, (_, i) => town(i + 1, 3 + (i % 4)*7, 2 + ((i/4) | 0)*5, 900000 - i));
const got = sizeOf(many, { walkable:900 });
check(SIZES.every(s => got.filter(n => n === s.size).length <= s.cap) && got[0] === 6, `caps hold with 12 giant cities: ${got}`);
check(sizeOf([town(1, 5, 5, 600000, { fixed:true, squares:[0, 1, 2, 3, 4, 5].map(i => ({ x:5 + i % 3, y:5 + ((i/3) | 0) })) }), town(2, 15, 5, 900000)])[1] === 4, 'a locked city of 6 uses up the cap');
{ const g = grow([town(1, 5, 5, 150000)], { onRoute:(x, y) => x > 5 });
  check(g.get(1).every(([dx]) => dx <= 0), 'a city grows away from the squares routes use'); }
check(stepOf(600000, 1) === 2 && stepOf(9000, 14) === 2 && stepOf(150000, 17) === 3 && stepOf(16000, 14) === 2, 'footprint and population count the same, and the average rounds down');
{ const f = footprints([town(1, 5, 5, 1), town(2, 9, 5, 1)], (x, y) => y === 5 && x > 3 && x < 12 ? 1 : 0);
  check(f.get(1) === 4 && f.get(2) === 4, 'two towns in one built-up strip share it, each taking the squares nearest to it'); }
{ // 300 seeded maps: gap, caps, joined shapes, the quarter, built-up land
  let a = 11; const rng = () => { a = (a*1103515245 + 12345) % 2147483648; return a/2147483648; };
  let ok = true, grown = 0;
  for (let k = 0; k < 300; k++){
    const land = Array.from({ length:28*15 }, rng), route = Array.from({ length:28*15 }, () => rng() < .3), towns = [];
    for (let i = 0; i < 200 && towns.length < 16; i++){ const x = 1 + Math.floor(rng()*26), y = 1 + Math.floor(rng()*13); if (towns.every(o => Math.max(Math.abs(o.x - x), Math.abs(o.y - y)) >= 3)) towns.push(town(i, x, y, Math.round(10 ** (3 + rng()*4)))); }
    const walkable = 60 + Math.floor(rng()*80), built = (x, y) => Math.min(1, land[y*28 + x] + .3), g = grow(towns, { walkable, built, onRoute:(x, y) => route[y*28 + x] });
    const sq = towns.map(t => (g.get(t.id) || [[0, 0]]).map(([dx, dy]) => ({ x:t.x + dx, y:t.y + dy }))), all = sq.flat();
    const extra = all.length - towns.length, onRoutes = sq.flatMap(s => s.slice(1)).filter(q => route[q.y*28 + q.x]).length;
    ok = ok && sq.every((s, i) => sq.every((o, j) => i === j || s.every(p => o.every(q => Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) >= 3))))
      && SIZES.every(s => sq.filter(q => q.length === s.size).length <= s.cap) && sq.every(s => s.slice(1).every(q => built(q.x, q.y) >= .5 && q.x > 0 && q.y > 0 && q.x < 27 && q.y < 14))
      && (!extra || all.length <= TOWN_SHARE*(walkable + extra - onRoutes));
    grown += g.size;
  }
  check(ok && grown > 300, `300 random maps keep the gap, the caps, the built-up rule and the quarter (${grown} cities grew)`);
}
console.log(failed ? `${failed} FAILED` : 'All city shape tests passed');
process.exit(failed ? 1 : 0);
