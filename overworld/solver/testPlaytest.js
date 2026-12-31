// The region to try the restoration tasks in (tools/export/playTask.py): harbor.json solved with a mine in its field, a cave east of it and a lake south of it, and east of its eastern town a sewer, then a bay with a sea cave: and a shrubland west of its forest with a tropical forest north and a marsh and a tidal marsh south of it: a task on each of its maps. Run:
//   node overworld/solver/testPlaytest.js [--write OUT.json]
// --write saves it for tools/export/solvedRegion.py: tests/fixtures/playtest-package, --name Playtest --start 1,2
'use strict';
const fs = require('fs'), path = require('path');
const { runPair } = require('./runPair.js'), { chooseLots } = require('./lots.js'), { chooseOceans } = require('./oceans.js'), { chooseRivers } = require('./rivers.js'), { chooseTraps } = require('./lostTraps.js'), { chooseHeaths } = require('./heaths.js'), { chooseMarshes, chooseFlats } = require('./marshes.js'), { chooseGroves } = require('./groves.js'), { chooseRings } = require('./rings.js'), { chooseDens } = require('./dens.js'), { chooseTracks } = require('./tracks.js'), { chooseHolds } = require('./holds.js'), { chooseLogs } = require('./logs.js'), { chooseMeadows } = require('./meadows.js'), { chooseRoosts } = require('./roosts.js'), { chooseLakes } = require('./lakes.js'), { chooseReefs } = require('./reefs.js'), { chooseScraps } = require('./scraps.js'), { chooseDrains } = require('./drains.js'), { chooseTides } = require('./tides.js'), { chooseShores } = require('./shores.js');
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };

const plan = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'harbor.json'))); plan.squares.find(q => q.x === 2 && q.y === 3).landmark = { kind:'cave', look:'mound' }; plan.squares.find(q => q.x === 1 && q.y === 3).landmark = { kind:'mine', look:'mound' };
const water = ['000000000', '000000000', '000000000', '001111110', '011111110', '011111110', '011111110', '001111100', '000000000'].join(''), field = plan.squares.find(q => q.x === 1 && q.y === 3);
field.ports.S = 3; field.trail = [5, 14, 23, 32, 41, 50, 51, 52, 53, 49, 48, 57, 66, 75];
const stream = ['000000000', '000000000', '111110000', '000010000', '000011111', '000000000', '000000000', '000000000', '000000000'].join('');
const at = plan.squares.findIndex(q => q.role === 'beyond'), bay = ['000000000', '000000000', '000000110', '000000110', '000000110', '000001110', '000001110', '000000000', '000000000'].join(''), town = plan.squares.find(q => q.x === 3 && q.y === 1); town.ports.E = 4;
for (const s of [...plan.seams, ...plan.diagonals]) for (const k of ['a', 'b']) if (s[k] >= at) s[k] += 4;      // the squares past the region's edge come last
plan.squares.splice(at, 0, { x:1, y:4, role:'wild', ports:{ N:3 }, mass:water.replace(/1/g, '4'), water, path:[], trail:[3, 12, 11, 10, 19, 28, 13, 14, 15], junction:null, crossings:[] },
  { x:4, y:1, role:'wild', ports:{ W:4, E:4, N:4 }, mass:'0'.repeat(81), water:'0'.repeat(81), path:[], trail:[4, 13, 22, 31, 36, 37, 38, 39, 40, 41, 42, 43, 44], junction:null, crossings:[], landmark:{ kind:'sewer', look:'sewerArch' } },
  { x:5, y:1, role:'wild', ports:{ W:4 }, mass:bay.replace(/1/g, '4'), water:bay, path:[], trail:[36, 37, 38, 39, 40, 31, 22], junction:null, crossings:[], landmark:{ kind:'sea-cave', look:'mound' } },
  { x:4, y:0, role:'wild', ports:{ S:4 }, mass:stream.replace(/1/g, '4'), water:stream, path:[], trail:[76, 67, 58, 57, 56, 59], junction:null, crossings:[] });
const far = wet => ({ role:'beyond', look:true, ports:{}, path:[], trail:[], junction:null, crossings:[], mass:wet.replace(/1/g, '4'), water:wet }); plan.squares.push({ x:3, y:0, ...far('0'.repeat(26) + '1' + '0'.repeat(54)) }, { x:5, y:0, ...far('0'.repeat(36) + '1' + '0'.repeat(44)) });
const find = (x, y) => plan.squares.findIndex(q => q.x === x && q.y === y); plan.seams.push({ a:find(1, 3), b:at, side:'S' }, { a:at, b:find(2, 4), side:'E' }, { a:find(3, 1), b:at + 1, side:'E' }, { a:at + 1, b:find(4, 2), side:'S' }, { a:at + 1, b:at + 2, side:'E' }, { a:at + 2, b:find(5, 2), side:'S' },
  { a:find(2, 0), b:find(3, 0), side:'E' }, { a:find(3, 0), b:at + 3, side:'E' }, { a:at + 3, b:find(5, 0), side:'E' }, { a:find(3, 0), b:find(3, 1), side:'S' }, { a:at + 3, b:at + 1, side:'S' }, { a:find(5, 0), b:at + 2, side:'S' }); plan.diagonals.push({ a:find(2, 3), b:at, side:'SW' }, { a:at + 1, b:find(3, 2), side:'SW' }, { a:at + 1, b:find(5, 2), side:'SE' }, { a:at + 2, b:find(4, 2), side:'SW' }, { a:at + 3, b:find(3, 1), side:'SW' }, { a:at + 3, b:at + 2, side:'SE' }, { a:find(3, 0), b:find(2, 1), side:'SW' }, { a:find(3, 0), b:at + 1, side:'SE' }, { a:find(5, 0), b:at + 1, side:'SW' });
// the open ocean: the sea past the one the reef is in, played too now, with more sea round it
{ const pick = (x, y) => plan.squares.find(q => q.x === x && q.y === y), edge = [2, 3, 4].map(y => ({ x:6, y, ...far(pick(5, y).water) })); Object.assign(pick(5, 3), { look:false, role:'sea route', sea:['W'], landings:[], landmark:{ kind:'dive-spot', look:'coveA' } }); pick(4, 3).sea.push('E'); plan.squares.push(...edge);
  for (const y of [2, 3, 4]) plan.seams.push({ a:find(5, y), b:find(6, y), side:'E' }); plan.seams.push({ a:find(6, 2), b:find(6, 3), side:'S' }, { a:find(6, 3), b:find(6, 4), side:'S' }); plan.diagonals.push({ a:find(5, 3), b:find(6, 4), side:'SE' }, { a:find(5, 3), b:find(4, 4), side:'SW' }, { a:find(5, 2), b:find(6, 3), side:'SE' }, { a:find(6, 2), b:find(5, 3), side:'SW' }, { a:find(4, 2), b:find(5, 3), side:'SE' });
  // the wreck, in the sea south of that
  Object.assign(pick(5, 4), { look:false, role:'sea route', sea:['N'], landings:[], landmark:{ kind:'wreck', look:'shipwreck' } }); pick(5, 3).sea.push('S'); plan.squares.push(...[4, 5, 6].map(x => ({ x, y:5, ...far('1'.repeat(81)) })));
  for (const x of [4, 5, 6]) plan.seams.push({ a:find(x, 4), b:find(x, 5), side:'S' }); plan.seams.push({ a:find(4, 5), b:find(5, 5), side:'E' }, { a:find(5, 5), b:find(6, 5), side:'E' });
  for (const [a, b, side] of [[[5, 4], [6, 5], 'SE'], [[5, 4], [4, 5], 'SW'], [[4, 4], [5, 5], 'SE'], [[6, 4], [5, 5], 'SW'], [[4, 3], [5, 4], 'SE'], [[6, 3], [5, 4], 'SW']]) if (!plan.diagonals.some(d => d.a === find(...a) && d.b === find(...b))) plan.diagonals.push({ a:find(...a), b:find(...b), side });
  // the shrubland, west of the forest
  const wood = pick(1, 2); wood.ports.W = 4; wood.trail.push(38, 37, 36); plan.squares.push({ x:0, y:2, role:'wild', ports:{ E:4 }, mass:'0'.repeat(81), water:'0'.repeat(81), path:[], trail:[44, 43, 42, 41, 50, 59, 32, 23], junction:null, crossings:[] });
  plan.seams.push({ a:find(0, 2), b:find(1, 2), side:'E' }); plan.diagonals.push({ a:find(0, 2), b:find(1, 3), side:'SE' }, { a:find(1, 1), b:find(0, 2), side:'SW' });
  // the marsh, south of the shrubland and west of the meadow
  pick(0, 2).ports.S = 4; pick(0, 2).trail.push(58, 67, 76); plan.squares.push({ x:0, y:3, role:'wild', ports:{ N:4 }, mass:'0'.repeat(81), water:'0'.repeat(81), path:[], trail:[4, 13, 22, 23, 32], junction:null, crossings:[] });
  plan.seams.push({ a:find(0, 2), b:find(0, 3), side:'S' }, { a:find(0, 3), b:find(1, 3), side:'E' }); plan.diagonals.push({ a:find(0, 3), b:find(1, 4), side:'SE' }, { a:find(1, 2), b:find(0, 3), side:'SW' });
  // the tidal marsh, south of the marsh and west of the lake
  pick(0, 3).ports.S = 4; pick(0, 3).trail.push(41, 40, 49, 58, 67, 76); plan.squares.push({ x:0, y:4, role:'wild', ports:{ N:4 }, mass:'0'.repeat(81), water:'0'.repeat(81), path:[], trail:[4, 13, 22, 21, 30], junction:null, crossings:[] });
  plan.seams.push({ a:find(0, 3), b:find(0, 4), side:'S' }, { a:find(0, 4), b:find(1, 4), side:'E' }); plan.diagonals.push({ a:find(1, 3), b:find(0, 4), side:'SW' });
  // the tropical forest, north of the shrubland and west of the town
  pick(0, 2).ports.N = 4; pick(0, 2).trail.push(4, 13, 22); plan.squares.push({ x:0, y:1, role:'wild', ports:{ S:4 }, mass:'0'.repeat(81), water:'0'.repeat(81), path:[], trail:[76, 67, 58, 59, 49], junction:null, crossings:[] });
  plan.seams.push({ a:find(0, 1), b:find(0, 2), side:'S' }, { a:find(0, 1), b:find(1, 1), side:'E' }); plan.diagonals.push({ a:find(0, 1), b:find(1, 2), side:'SE' });
  const all = plan.squares.slice(); plan.squares.sort((a, b) => !!a.look - !!b.look); for (const v of [...plan.seams, ...plan.diagonals]) for (const k of ['a', 'b']) v[k] = plan.squares.indexOf(all[v[k]]); }
// all of that sea is drawn as open sea, General's dark one, as the Forge has it; the lake, the bay and the river stay as they are
// (the river between the towns ends before it gets there: Emerald has no tiles for a bridge over the sea)
{ const end = plan.squares.find(q => q.x === 2 && q.y === 2), cut = (v, c) => (c >= 27 && c % 9 < 7 ? '0' : v); for (const k of ['mass', 'water']) end[k] = [...end[k]].map(cut).join('');
  const wet = new Map(); for (const q of plan.squares) [...(q.water || '')].forEach((v, c) => { if (v === '1') wet.set((q.y*9 + ((c/9) | 0))*1000 + q.x*9 + c % 9, [q, c]); });
  const met = new Set([...wet].filter(([, [q]]) => q.x === 5 && q.y === 3).map(([k]) => k)); for (const k of met) for (const d of [1, -1, 1000, -1000]) if (wet.has(k + d)) met.add(k + d);
  for (const q of plan.squares) if ([...wet].some(([k, [o]]) => o === q && met.has(k))) q.ocean = Array.from({ length:81 }, (_, c) => +met.has((q.y*9 + ((c/9) | 0))*1000 + q.x*9 + c % 9)).join(''); }
plan.seed += 2;      // one where the net has room beside the dive spot
const s = runPair(plan), on = (x, y) => s.squares.find(q => q.x === x && q.y === y), only = (x, y) => [{ at:{ x, y }, squares:[{ x, y }] }], cave = s.ok && s.interiors.find(d => d.kind === 'cave'), mine = s.ok && s.interiors.find(d => d.kind === 'mine'), sewer = s.ok && s.interiors.find(d => d.kind === 'sewer'), sea = s.ok && s.interiors.find(d => d.kind === 'sea-cave'), ship = s.ok && s.interiors.find(d => d.kind === 'wreck');
check(s.ok && !chooseLots(s).length && on(1, 1).lot, 'a parking lot in the town');
check(!chooseLogs(s, only(1, 2)).length, 'fallen logs in the forest south of it');
check(!chooseMeadows(s, only(1, 3)).length, 'an overgrown meadow south of that');
check(!chooseRoosts(s).length && cave.floors[0].roost, 'a collapsed roost in the cave east of the meadow');
check(!chooseLakes(s, only(1, 4)).length, 'a muddy lake south of the meadow');
check(!chooseReefs(s, only(3, 3)).length, 'a bitten reef in the sea east of the cave');
check(!chooseScraps(s).length && mine.floors.some(f => f.scrap), 'heaps of scrap in the mine beside the meadow');
check(!chooseDrains(s).length && sewer.floors.some(f => f.drain), 'a clogged corridor in the sewer east of the eastern town');
check(!chooseTides(s).length && sea.floors.some(f => f.tide), 'a silted tide channel in the sea cave by the bay east of that');
check(!chooseShores(s, only(2, 1)).length, 'a littered bank between the two towns');
check(!chooseRivers(s, only(4, 0)).length, 'floating trash in the river north of the sewer');
check(!chooseOceans(s, only(5, 3)).length, 'a lost net in the open ocean past the reef');
check(!chooseTraps(s, only(5, 3), JSON.parse(fs.readFileSync(path.join(__dirname, 'rules-cave.json')))).length, 'lost traps on the sea floor under it');
check(!chooseHeaths(s, only(0, 2)).length, 'bare ground and buried seeds in the shrubland west of the forest');
check(!chooseMarshes(s, only(0, 3)).length && on(0, 3).marsh.logs.length === 3, 'a drained marsh south of the shrubland');
check(!chooseFlats(s, only(0, 4)).length && on(0, 4).flat.holes.length === 4, 'a bare mudflat south of that');
check(!chooseGroves(s, only(0, 1)).length, 'a bare clearing in the tropical forest north of the shrubland');
check(!chooseRings(s, only(5, 1)).length && on(5, 1).rings.rings.length === 3, 'open rings of rocks on the bay by the sea cave');
check(!chooseDens(s, only(2, 3)).length, 'scrapes in the sand outside the cave');
check(!chooseTracks(s, only(4, 1)).length, 'raided nests by the way into the sewer');
check(!chooseHolds(s).length && ship.floors.some(f => f.hold), 'a sunken hold in the wreck south of the lost net');
if (process.argv[2] === '--write') fs.writeFileSync(process.argv[3], JSON.stringify(s));
else for (const q of s.squares.filter(q => !q.look)) { const m = JSON.parse(fs.readFileSync(path.join(__dirname, `../../tests/fixtures/playtest-package/maps/Playtest_${q.x}_${q.y}.json`))); check(m.blocks.metatile.flat().every((t, c) => t === (q.blocks[c] & 0x3FF)), `tests/fixtures/playtest-package holds ${q.x},${q.y}`); }
if (process.argv[2] !== '--write') for (const [d, at] of [[cave, '2_3'], [mine, '1_3'], [sewer, '4_1'], [sea, '5_1'], [ship, '5_4']]) for (const f of d.floors) { const m = JSON.parse(fs.readFileSync(path.join(__dirname, `../../tests/fixtures/playtest-package/maps/Playtest_${at}_${f.name}.json`))); check(m.blocks.metatile.flat().every((t, c) => t === (f.blocks[c] & 0x3FF)), `and the ${d.kind}'s ${f.name}`); }
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
