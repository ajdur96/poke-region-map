// Which road the Cycling Road follows (src/forge/cyclingRoad.js): straight enough or out, then road class, then lanes.
// Usage: node tests/forge/testCyclingRoad.js
'use strict';
const { refsOf, lanesOf, addWay, pack, unpack, rank, goes, describe } = require('../../src/forge/cyclingRoad.js');
let failed = 0;
const check = (cond, msg) => { if (!cond) failed++; console.log((cond ? 'PASS ' : 'FAIL ') + msg); };
const id = s => s.y*28 + s.x, keyOf = (a, b) => Math.min(id(a), id(b))*1000 + Math.max(id(a), id(b));
const line = (x, y, dx, dy, n) => Array.from({ length:n }, (_, i) => ({ x:x + dx*i, y:y + dy*i }));
const world = (list, more = {}) => {      // list: [squares, tags, tags of a second carriageway...]
  const steps = new Map(); for (const [sq, ...ways] of list) for (const tags of ways) for (let i = 1; i < sq.length; i++) addWay(steps, keyOf(sq[i-1], sq[i]), tags);
  return rank({ routes:list.map(l => l[0]), steps, free:() => true, keyOf, rand:r => r.route, ...more });
};
const M = (ref, lanes) => ({ highway:'motorway', ref, ...(lanes ? { lanes:String(lanes) } : {}) }), P = (ref, lanes) => ({ highway:'primary', ref, lanes:String(lanes) });

check(String(refsOf({ ref:'I 80; US 40' })) === 'I 80,US 40' && refsOf({ name:'Lee Highway' })[0] === 'Lee Highway', 'a way with two numbers is two roads; a name stands in for a number');
check(lanesOf(M('I 15', 5)) === 10 && lanesOf(P('US 89', 4)) === 4 && lanesOf({ highway:'trunk', oneway:'yes', lanes:'2' }) === 4 && lanesOf(M('I 15')) === null, 'lanes count both directions, and a missing tag stays unknown');
check(world([[line(1, 1, 1, 0, 2), M('I 1', 6)]]).length === 0 && world([[line(1, 1, 1, 0, 3), M('I 1', 6)]]).length === 1, '2 squares are too few, 3 are enough');
{ const bend = [...line(1, 1, 1, 0, 2), ...line(2, 2, 0, 1, 1)];
  check(world([[bend, M('I 1', 6)]]).length === 0, 'three squares round a corner are not straight'); }
check(world([[line(1, 1, 0, 1, 8), P('US 1', 8)], [line(5, 1, 0, 1, 3), M('I 2', 2)]])[0].road === 'I 2', 'class beats both lanes and length');
check(world([[line(1, 1, 0, 1, 5), M('I 80', 3)], [line(5, 1, 0, 1, 3), M('I 15', 5)]])[0].road === 'I 15', 'within a class lanes beat length');
check(world([[line(1, 1, 0, 1, 3), M('I 1', 3)], [line(5, 1, 0, 1, 5), M('I 2', 3)]])[0].road === 'I 2', 'the longer run wins a tie');
check(world([[line(1, 1, 0, 1, 3), M('I 1')], [line(5, 1, 0, 1, 3), M('I 2', 2)]])[0].road === 'I 2', 'known lanes rank above unknown ones of the same class');
{ const sq = line(1, 1, 1, 0, 6), steps = new Map(); for (let i = 1; i < 6; i++) addWay(steps, keyOf(sq[i-1], sq[i]), M(i < 3 ? 'I 1' : 'I 2', 4));
  const got = rank({ routes:[sq], steps, free:() => true, keyOf, rand:() => 0 });
  check(got.length === 2 && got[0].road === 'I 2' && got[0].squares.length === 4 && got[1].squares.length === 3, 'one straight route on two roads is two runs'); }
check(world([[line(1, 1, 1, 0, 5), M('I 1', 4)]], { free:s => s.x !== 3 }).length === 0, 'a town or water in the middle breaks a run');
check(world([[line(5, 1, -1, 0, 4), M('I 1', 4)]]).length === 1, 'a route walked the other way round counts too');
{ const r = world([[line(1, 1, 0, 1, 3), M('I 1', 3), M('I 1', 4)]])[0];
  check(r.lanes === 7 && goes(r) === 'north to south' && describe(r) === 'I 1 (motorway, about 7 lanes), 3 squares north to south', 'two carriageways are averaged'); }
{ const sq = line(1, 1, 0, 1, 4), steps = new Map(); for (let i = 1; i < 4; i++) addWay(steps, keyOf(sq[i-1], sq[i]), M('I 1', 3));
  const again = unpack(JSON.parse(JSON.stringify(pack(steps)))), ask = s => JSON.stringify(rank({ routes:[sq], steps:s, free:() => true, keyOf, rand:() => 0 }));
  check(ask(steps) === ask(again) && unpack(undefined).size === 0, 'a saved region ranks the same'); }

if (failed){ console.log(failed + ' failed'); process.exit(1); }
