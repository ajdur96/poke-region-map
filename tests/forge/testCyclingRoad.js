// Which road the Cycling Road follows (src/forge/cyclingRoad.js): straight enough or out, then road class, then lanes.
// Usage: node tests/forge/testCyclingRoad.js
'use strict';
const { refsOf, lanesOf, numberOf, survey, addWay, pack, unpack, rank, goes, describe, cornersOf } = require('../../src/forge/cyclingRoad.js');
let failed = 0;
const check = (cond, msg) => { if (!cond) failed++; console.log((cond ? 'PASS ' : 'FAIL ') + msg); };
const id = s => s.y*28 + s.x, keyOf = (a, b) => Math.min(id(a), id(b))*1000 + Math.max(id(a), id(b));
const line = (x, y, dx, dy, n) => Array.from({ length:n }, (_, i) => ({ x:x + dx*i, y:y + dy*i }));
const world = (list, more = {}) => {      // list: [squares, tags, tags of a second carriageway...]
  const steps = new Map(); for (const [sq, ...ways] of list) for (const tags of ways) for (let i = 1; i < sq.length; i++) addWay(steps, keyOf(sq[i-1], sq[i]), tags);
  return rank({ routes:list.map(l => l[0]), steps, free:() => true, keyOf, rand:r => r.routes[0], ...more });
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
check(world([[line(1, 1, 1, 0, 5), M('I 1', 4)]], { free:s => s.x !== 3 }).length === 0, 'a landmark in the middle breaks a run');
{ const all = line(1, 1, 1, 0, 6), steps = new Map(); for (let i = 1; i < 6; i++) addWay(steps, keyOf(all[i-1], all[i]), M('I 1', 4));
  const go = (routes, towns) => rank({ routes, towns, steps, free:() => true, keyOf, rand:() => 0 }), a = all.slice(0, 2), b = all.slice(3).reverse();
  const got = go([a, b], [all.slice(1, 4)]);
  check(got.length === 1 && got[0].squares.length === 6 && got[0].routes.join() === '1,0', 'a run passes through a town, from one route into the next');
  check(go([a, b], []).length === 1 && go([a, b], [])[0].squares.length === 3, 'without the town the routes stay apart');
  check(go([], [all]).length === 0, 'a road that never leaves its town is no Cycling Road'); }
{ const sea = (n, ...wet) => world([[line(1, 1, 1, 0, n), M('I 1', 4)]], { wet:s => wet.includes(s.x) });
  check(sea(5, 2, 3, 4)[0].squares.length === 5, 'a run may cross water between two land squares');
  const cut = sea(5, 1, 5); check(cut.length === 1 && cut[0].squares.map(s => s.x).join() === '2,3,4', 'water at an end is cut off');
  check(sea(4, 1, 4).length === 0 && sea(4, 1, 2, 3, 4).length === 0, 'a run too short without its water ends is out, and so is one all on water'); }
check(world([[line(5, 1, -1, 0, 4), M('I 1', 4)]]).length === 1, 'a route walked the other way round counts too');
{ const r = world([[line(1, 1, 0, 1, 3), M('I 1', 3), M('I 1', 4)]])[0];
  check(r.lanes === 7 && goes(r) === 'north to south' && describe(r) === 'I 1 (motorway, about 7 lanes), 3 squares north to south', 'two carriageways are averaged'); }
{ const sq = line(1, 1, 0, 1, 4), steps = new Map(); for (let i = 1; i < 4; i++) addWay(steps, keyOf(sq[i-1], sq[i]), M('I 1', 3));
  const again = unpack(JSON.parse(JSON.stringify(pack(steps)))), ask = s => JSON.stringify(rank({ routes:[sq], steps:s, free:() => true, keyOf, rand:() => 0 }));
  check(ask(steps) === ask(again) && unpack(undefined).size === 0, 'a saved region ranks the same'); }

check(numberOf('I-66') === numberOf('I 66') && numberOf('SR-28') === numberOf('VA 28') && numberOf('US-28') !== numberOf('SR-28') && numberOf('Hwy 99') === numberOf('99') && numberOf('King Road') === '', 'a road number matches however it is written');
{ const a = line(1, 1, 0, 1, 4), b = line(6, 1, 0, 1, 3), way = (x, y, highway, ref, lanes) => ({ x, y, tags:{ highway, ref, ...(lanes ? { lanes } : {}) } });
  const list = [[a, M('SR-28')], [b, M('I-66')]], wanted = new Set(['#28', 'I66']);
  check(world(list)[0].road === 'SR-28', 'without a survey the longer run wins');
  const info = survey([way(1, 2, 'trunk', 'VA 28', '6'), way(6, 1, 'motorway', 'I 66', '4'), way(6, 2, 'motorway', 'I 66;US 29', '4'), way(6, 3, 'motorway', 'I 66', '7'), way(9, 9, 'motorway', 'I 95', '4')], wanted), got = world(list, { info });
  check(got[0].road === 'I-66' && got[0].lanes === 8 && got[1].cls === 2 && got[1].lanes === 6, 'the survey sets class and lanes, and one wide stretch does not count for the whole road');
  check([...info.keys()].every(k => !k.includes('I95')), 'roads the region does not have are left out');
  check(world(list, { info:survey([way(7, 2, 'motorway', 'I 66', '5')], wanted) })[0].lanes === 10, 'a road mapped one square over is still found');
  check(world(list, { info:new Map(JSON.parse(JSON.stringify([...info]))) })[0].lanes === 8, 'a saved survey ranks the same'); }

{ const L = [...line(1, 1, 1, 0, 3), ...line(3, 2, 0, 1, 2)], stairs = [...L, { x:4, y:3 }, { x:4, y:4 }], got = world([[stairs, M('I 1', 6)]]);
  check(got.length === 1 && got[0].squares.length === 7 && cornersOf(got[0]).join() === '2,4,5' && goes(got[0]) === 'round 3 corners', 'three straight squares, and the road goes on round every corner');
  check(world([[stairs.slice().reverse(), M('I 1', 6)]])[0].squares[0].x === 1, 'it starts in the west, whichever way its route runs');
  check(world([[L, M('I 1', 6)], [line(6, 1, 0, 1, 4), M('I 2', 6)]])[0].road === 'I 1', 'squares round a corner count for its length'); }
{ const a = line(1, 1, 1, 0, 3), b = [a[2], ...line(3, 2, 0, 1, 3)], got = world([[a, M('I 1', 6)], [b, { highway:'primary', ref:'I 1', lanes:'2' }]]);
  check(got[0].cls === 3 && got[0].squares.length === 3, 'it does not go on along a lower class'); }
{ const ring = [...line(1, 1, 1, 0, 4), ...line(4, 2, 0, 1, 2), ...line(3, 3, -1, 0, 3), { x:1, y:2 }, { x:1, y:1 }], got = world([[ring, M('I 1', 6)]]), near = (p, q) => Math.abs(p.x - q.x) + Math.abs(p.y - q.y) === 1;
  check(got.length && got.every(r => r.squares.every((p, i) => r.squares.every((q, j) => Math.abs(i - j) < 2 || !near(p, q)))), 'a ring road never comes back beside itself'); }
{ const L = [...line(1, 1, 1, 0, 3), ...line(3, 2, 0, 1, 3)];
  check(world([[L, M('I 1', 6)]], { wet:s => s.y > 2 })[0].squares.length === 4, 'water at an end round the corner is cut off too'); }

if (failed){ console.log(failed + ' failed'); process.exit(1); }
