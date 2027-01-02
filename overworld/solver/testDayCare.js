// The Day Care: which town has it (dayCare.js), its yard at the map's north, west or east edge, and that nobody gets into it or sees where it ends.
// Usage: node overworld/solver/testDayCare.js
'use strict';
const fs = require('fs'), path = require('path'), D = require('./dayCare.js'), G = require('./gates.js'), S = require('./solver.js'), T = require('./town.js'), { runPair } = require('./runPair.js'), { REGIONS } = require('./makeFixture.js'), { loadKb } = require('./loadKb.js');
let failures = 0; const check = (ok, name) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); if (!ok) failures++; };
const town = (x, y, builtUp, extra = {}, own = {}) => ({ x, y, ports:{ S:4 }, ...own, town:{ buildings:['pokemonCenter', 'mart', 'house', 'house'], builtUp, ...extra } }), route = (x, y) => ({ x, y, ports:{} });

{ // which town, and which side its yard runs off
  const pick = (squares, taken) => D.candidates({ squares }, taken).map(t => t.i + t.side).join(), east = { ports:{ E:4 } }, ring = (x, y) => [route(x, y - 1), route(x - 1, y), route(x + 1, y)];
  check(pick([town(0, 1, 0.4, {}, east), town(3, 1, 0.1, {}, east), town(6, 1, 0.2, {}, east)]) === '1N,1W,2N,2W,0N,0W', 'the least built-up town first, then the others, each with its free sides');
  check(pick([town(3, 1, 0.1), route(3, 0), route(2, 1)]) === '0E' && pick([town(3, 1, 0.1), route(3, 0)]) === '0W,0E', 'a free north, west or east side will do');
  check(pick([town(3, 1, 0.1), ...ring(3, 1), town(9, 1, 0.3, {}, { ports:{ W:4, E:4 } })]) === '4N', 'none with a square on all three');
  check(pick([town(0, 1, 0.1, { city:0 }), town(3, 1, 0.3, {}, east)]) === '1N,1W' && pick([town(0, 1, 0.1), town(3, 1, 0.3, {}, east)], [0]) === '1N,1W', 'no town of several squares, and not the one with the bike shop');
  check(pick([town(0, 1, 0.1, {}, { landmark:{} }), town(3, 1, 0.2, {}, { deck:true }), town(6, 1, 0.3, {}, { ports:{ N:4, W:4, E:4 } })]) === '', "no town with a dungeon's door, the Cycling Road or a way out on each of them");
  check(pick([town(0, 1, undefined, {}, east), town(3, 1, undefined, {}, east)]) === '0N,0W,1N,1W', 'where no town says how built up it is, the first');
  const fx = { squares:[town(0, 1)] }, got = side => D.plan(fx, { i:0, side }).squares[0].town.buildings.join(); check(got('N') === 'dayCare,pokemonCenter,mart,house' && got('W').startsWith('dayCareWest,') && got('E').startsWith('dayCareEast,') && fx.squares[0].town.buildings.length === 4, 'it takes the place of a house');
}
const rules = JSON.parse(fs.readFileSync(path.join(__dirname, 'rules-rustboro.json'), 'utf8')), R = S.loadRules(rules), N = 36, kit = S.townKit(R);
// layouts over many towns, without solving
for (const [side, id, share] of [['N', 'dayCare', 0.75], ['W', 'dayCareWest', 0.35], ['E', 'dayCareEast', 0.35]]){
  let laid = 0, edge = 0, apart = 0, n = 0;
  for (let s = 1; s <= 40; s++){ const ports = {}; for (const [k, p] of ['S', ...'NWE'.replace(side, '')].entries()) if (T.hash(s, k) % 3) ports[p] = 2 + T.hash(s, k, 7) % 6; if (!Object.keys(ports).length) continue; n++;
    const t = T.layTown({ x:0, y:0, ports, junction:[4, 4], town:{ buildings:[id, 'pokemonCenter', 'mart', 'house'] } }, N, 4, kit, (x, y) => x >= 1 && y >= 1 && x < N - 1 && y < N - 1, s);
    if (t.why) continue; laid++; const b = t.buildings.find(b => b.id === id), far = (a, w) => a >= 9 && a + w <= N - 9;
    if (b && (side === 'N' ? b.y === 0 && far(b.x, b.w) : far(b.y, b.h) && (side === 'W' ? b.x === 0 : b.x + b.w === N))) edge++;
    const shut = (x, y) => T.beside(b, x, y), house = o => Array.from({ length:o.w*o.h }, (_, k) => shut(o.x + k % o.w, o.y + ((k/o.w) | 0))).some(Boolean);
    if (![...t.road].some(c => shut(c % N, (c/N) | 0)) && t.buildings.every(o => o === b || !house(o))) apart++; }
  check(laid >= n*share && edge === laid && apart === laid, `${side}: it fits in ${laid} of ${n} town plans, always at that edge, away from the others, with no street or house in the woods beside the yard`);
}
const kb = loadKb(), fresh = ['dayCare', 'dayCareWest', 'dayCareEast'].filter(n => JSON.stringify(REGIONS[n]()) === JSON.stringify(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', `${n}.json`), 'utf8'))));
check(fresh.length === 3, 'the fixtures equal fresh ones');
for (const [side, id, dir, pkg, sx, sy] of [['N', 'dayCare', 'day-care-package', 'DayCare', 1, 0], ['W', 'dayCareWest', 'day-care-west-package', 'DayCareWest', 0, 1], ['E', 'dayCareEast', 'day-care-east-package', 'DayCareEast', 1, 1]]){
  const fx = REGIONS[id](), r = runPair(fx, { kb, rules:R }), d = r.dayCare; check(r.ok && d && d.side === side && fx.squares[d.square].x === sx && fx.squares[d.square].y === sy, `${side}: solved, all gates pass, and the smaller town has it on that side`);
  if (!r.ok || !d) continue;
  const q = r.squares[d.square], at = (x, y) => q.blocks[y*N + x] & 0x3ff, coll = (x, y) => (q.blocks[y*N + x] >> 10) & 3;
  check(q.secondary === 'mauville' && rules.buildings[id].cells.every((s, i) => s === null || at(d.x + i % d.w, d.y + ((i/d.w) | 0)) === rules.states[s].id), `${side}: the piece of Route 117 is whole, in its tileset`);
  check(!coll(...d.man) && !coll(d.man[0], d.man[1] + 1) && !coll(...d.egg) && d.yard.every(c => !coll(...c)), `${side}: the man, his place with an Egg and the Pokémon stand on open ground`);
  const maps = () => r.squares.map((m, i) => ({ ...m, blocks:m.blocks.slice(), ports:m.openings, sec:m.secondary, planned:true })), said = m => G.gameplay(kb, 'rustboro', m, r.seams).issues.map(i => i.rule).join(), grass = q.blocks[d.egg[1]*N + d.egg[0]];
  check(said(maps()) === '', `${side}: gate: nobody gets into the yard, or to where its end comes into view`);
  const gap = maps(); gap[d.square].blocks[(d.y + d.h - 1)*N + d.man[0] + (side === 'W' ? -1 : 1)] = grass; check(/in sight/.test(said(gap)), `${side}: gate: a second gap in the fence is caught`);
  if (side !== 'N'){ const cut = maps(), b = cut[d.square].blocks; for (let x = 1; x < N - 1; x++) b[(d.y + d.h + 2)*N + x] = grass; check(/in sight/.test(said(cut)), `${side}: gate: a way through the woods below the yard is caught`); }
  if (side === 'N'){
    const none = runPair({ ...fx, dayCare:undefined }, { kb, rules:R }); check(none.ok && !none.dayCare && none.squares.every(q => q.secondary !== 'mauville'), 'only a region that asks for it has one');
    const shut = { ...fx, squares:fx.squares.map(q => q.town ? { ...q, ports:{ N:4, W:4, E:4, ...q.ports } } : q) }; check(!D.candidates(shut).length, 'and none where every town has a way north, west and east');
  }
  const maps0 = path.join(__dirname, '..', '..', 'tests', 'fixtures', dir, 'maps');
  check(r.squares.every(q => { const f = path.join(maps0, `${pkg}_${q.x}_${q.y}.json`); return fs.existsSync(f) && JSON.parse(fs.readFileSync(f, 'utf8')).blocks.metatile.flat().every((v, i) => v === (q.blocks[i] & 0x3ff)); }), `${side}: tests/fixtures/${dir} holds this solve (regenerate: runPair.js + tools/export/solvedRegion.py)`);
}
console.log(failures ? `\n${failures} failed` : '\nall passed'); process.exit(failures ? 1 : 0);
