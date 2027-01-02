// The Day Care: which town has it (dayCare.js), its yard at the top of the map, and that nobody gets into it or sees where it ends.
// Usage: node overworld/solver/testDayCare.js
'use strict';
const fs = require('fs'), path = require('path'), D = require('./dayCare.js'), G = require('./gates.js'), S = require('./solver.js'), T = require('./town.js'), { runPair } = require('./runPair.js'), { REGIONS } = require('./makeFixture.js'), { loadKb } = require('./loadKb.js');
let failures = 0; const check = (ok, name) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); if (!ok) failures++; };
const town = (x, y, builtUp, extra = {}, own = {}) => ({ x, y, ports:{ S:4 }, ...own, town:{ buildings:['pokemonCenter', 'mart', 'house', 'house'], builtUp, ...extra } }), route = (x, y) => ({ x, y, ports:{} });

{ // which town
  const pick = (squares, taken) => D.candidates({ squares }, taken).join();
  check(pick([town(0, 1, 0.4), town(2, 1, 0.1), town(4, 1, 0.2)]) === '1,2,0', 'the least built-up town first, then the others');
  check(pick([town(0, 1, 0.1), route(0, 0), town(2, 1, 0.3)]) === '2', 'none with a square to its north');
  check(pick([town(0, 1, 0.1, { city:0 }), town(2, 1, 0.3)]) === '1' && pick([town(0, 1, 0.1), town(2, 1, 0.3)], [0]) === '1', 'no town of several squares, and not the one with the bike shop');
  check(pick([town(0, 1, 0.1, {}, { landmark:{} }), town(2, 1, 0.2, {}, { deck:true }), town(4, 1, 0.3, {}, { ports:{ N:4 } })]) === '', "no town with a dungeon's door, the Cycling Road or a way north");
  check(pick([town(0, 1), town(2, 1)]) === '0,1', 'where no town says how built up it is, the first');
  const fx = { squares:[town(0, 1)] }; check(D.plan(fx, 0).squares[0].town.buildings.join() === 'dayCare,pokemonCenter,mart,house' && fx.squares[0].town.buildings.length === 4, 'it takes the place of a house');
}
const rules = JSON.parse(fs.readFileSync(path.join(__dirname, 'rules-rustboro.json'), 'utf8')), R = S.loadRules(rules), N = 36, kit = S.townKit(R);
{ // layouts over many towns, without solving
  let laid = 0, top = 0, low = 0, n = 0;
  for (let s = 1; s <= 40; s++){ const ports = {}; for (const [k, side] of ['S', 'W', 'E'].entries()) if (T.hash(s, k) % 3) ports[side] = 2 + T.hash(s, k, 7) % 6; if (!Object.keys(ports).length) continue; n++;
    const t = T.layTown({ x:0, y:0, ports, junction:[4, 4], town:{ buildings:['dayCare', 'pokemonCenter', 'mart', 'house'] } }, N, 4, kit, (x, y) => x >= 1 && y >= 1 && x < N - 1 && y < N - 1, s);
    if (t.why) continue; laid++; const b = t.buildings.find(b => b.id === 'dayCare'); if (b && b.y === 0 && b.x >= 9 && b.x + b.w <= N - 9) top++;
    if (![...t.road].some(c => T.beside(b, c % N, (c/N) | 0)) && t.buildings.every(o => o === b || o.y > b.h + 2)) low++; }
  check(laid >= n*0.75 && top === laid && low === laid, `it fits in ${laid} of ${n} town plans, always at the top, away from the sides, with no street or house beside the yard`);
}
const kb = loadKb(), fx = REGIONS.dayCare();
check(JSON.stringify(fx) === JSON.stringify(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'dayCare.json'), 'utf8'))), 'the fixture equals a fresh one');
const r = runPair(fx, { kb, rules:R }), d = r.dayCare; check(r.ok && d && fx.squares[d.square].x === 1 && fx.squares[d.square].y === 0, 'solved, all gates pass, and the town at the north edge has it, though the other is smaller');
if (r.ok && d){
  const q = r.squares[d.square], id = (x, y) => q.blocks[y*N + x] & 0x3ff, coll = (x, y) => (q.blocks[y*N + x] >> 10) & 3;
  check(q.secondary === 'mauville' && rules.buildings.dayCare.cells.every((s, i) => id(d.x + i % d.w, d.y + ((i/d.w) | 0)) === rules.states[s].id), 'the piece of Route 117 is whole, in its tileset');
  check(!coll(...d.man) && !coll(d.man[0], d.man[1] + 1) && !coll(...d.egg) && d.yard.every(c => !coll(...c)), 'the man, his place with an Egg and the Pokémon stand on open ground');
  const maps = () => r.squares.map((m, i) => ({ ...m, blocks:m.blocks.slice(), ports:m.openings, sec:m.secondary, planned:true })), said = m => G.gameplay(kb, 'rustboro', m, r.seams).issues.map(i => i.rule).join();
  check(said(maps()) === '', 'gate: nobody gets into the yard, or to where its end comes into view');
  const gap = maps(); gap[d.square].blocks[(d.y + d.h - 1)*N + d.x + 2] = gap[d.square].blocks[(d.egg[1])*N + d.egg[0]]; check(/in sight/.test(said(gap)), 'gate: a second gap in the fence is caught');
  const none = runPair({ ...fx, dayCare:undefined }, { kb, rules:R }); check(none.ok && !none.dayCare && none.squares.every(q => q.secondary !== 'mauville'), 'only a region that asks for it has one');
  const north = { ...fx, squares:fx.squares.map(q => q.town ? { ...q, ports:{ ...q.ports, N:q.ports.N ?? 4 } } : q) }; check(!D.candidates(north).length, 'and none where every town has a way north');
  const dir = path.join(__dirname, '..', '..', 'tests', 'fixtures', 'day-care-package', 'maps');
  check(r.squares.every(q => { const m = JSON.parse(fs.readFileSync(path.join(dir, `DayCare_${q.x}_${q.y}.json`), 'utf8')); return m.blocks.metatile.flat().every((v, i) => v === (q.blocks[i] & 0x3ff)); }), 'tests/fixtures/day-care-package holds this solve (regenerate: runPair.js + tools/export/solvedRegion.py)');
}
console.log(failures ? `\n${failures} failed` : '\nall passed'); process.exit(failures ? 1 : 0);
