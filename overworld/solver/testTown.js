// O8a tests: towns (Node, picked up by the node-tests CI job).
// Usage: node overworld/solver/testTown.js
'use strict';
const fs = require('fs'), path = require('path');
const S = require('./solver.js'), G = require('./gates.js'), T = require('./town.js');
const { loadKb } = require('./loadKb.js');
const { REGIONS, makeTownFixture } = require('./makeFixture.js'), { runPair } = require('./runPair.js');

const ROOT = path.join(__dirname, '..', '..'), load = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const kb = loadKb();
const rulesJson = load(path.join(__dirname, 'rules-rustboro.json')), R = S.loadRules(rulesJson), fx = load(path.join(__dirname, 'fixtures', 'town3x3.json')), N = fx.N;
const failures = [], check = (cond, msg) => { if (!cond) failures.push(msg); console.log((cond ? 'PASS ' : 'FAIL ') + msg); };

check(JSON.stringify(REGIONS.town3x3()) === JSON.stringify(fx), 'town3x3 fixture equals a fresh makeFixture');
const KIT = S.townKit(R);
const r = runPair(fx, { kb, rules:R });
check(r.ok, `town3x3 solves, every pair legal or approved, every opening reached (${r.ms} ms)`);
const town = r.squares[4], id = (x, y) => town.blocks[y*N + x] & 0x3ff, dirt = new Set(rulesJson.pathArt);

// every end of a street is a door or the square's edge: from each end, a door within a street's width above it
function looseEnds(road, buildings, ports){
  const has = (x, y) => road.has(y*N + x), out = [];
  for (const c of road){
    const x = c % N, y = (c/N) | 0;
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]){                        // a street's end: three tiles across, nothing beyond, road behind
      const [sx, sy] = dy ? [1, 0] : [0, 1], at = k => [x + sx*k, y + sy*k];
      if (has(...at(-1)) || has(...at(3)) || ![0, 1, 2].every(k => has(...at(k)) && !has(at(k)[0] + dx, at(k)[1] + dy))) continue;
      if (![0, 1, 2].every(k => [1, 2, 3].every(j => has(at(k)[0] - dx*j, at(k)[1] - dy*j)))) continue;
      const [ex, ey] = at(1), edge = ex + dx*3 < 0 || ey + dy*3 < 0 || ex + dx*3 >= N || ey + dy*3 >= N;
      if (!edge && !buildings.some(b => Math.abs(b.door[0] - ex) <= 3 && b.door[1] < ey + 3 && ey - b.door[1] <= 4)) out.push([ex, ey]);
    }
  }
  return out;
}
check(looseEnds(new Set(Array.from({ length:N*N }, (_, c) => c).filter(c => dirt.has(town.blocks[c] & 0x3ff))), town.buildings, fx.squares[4].ports).length === 0, 'every street ends at a door or leaves the square');
check(['gym', 'pokemonCenter', 'mart', 'house'].every(k => town.buildings.some(b => b.id === k)), `gym, Pokémon Center, Mart and houses stand (${town.buildings.length} buildings)`);
check(town.buildings.every(b => { const k = rulesJson.buildings[b.id]; return k.cells.every((s, i) => id(b.x + i % b.w, b.y + ((i/b.w) | 0)) === rulesJson.states[s].id); }), 'every building is whole');
check(town.buildings.every(b => /DOOR/.test(kb.tilesets.general[id(...b.door)].behaviour) && !((town.blocks[(b.door[1] + 1)*N + b.door[0]] >> 10) & 3)), 'every door is a door, with open ground in front');
check(town.blocks.every(b => kb.tilesets.general[b & 0x3ff] === undefined || kb.tilesets.general[b & 0x3ff].behaviour !== 'TALL_GRASS'), 'no tall grass in town');
{ // layouts over many plans, without solving
  let laid = 0, loose = 0, refused = 0, doors = 0, grass = 0;
  for (let s = 1; s <= 60; s++){
    const q = makeTownFixture('t', s).squares[4], t = T.layTown(q, N, fx.cell, KIT, (x, y) => x >= 1 && y >= 1 && x < N - 1 && y < N - 1, s);
    if (t.why){ refused++; console.log(t.why); continue; } laid++;
    for (const b of t.buildings){ doors++; if (!t.road.has((b.door[1] + 1)*N + b.door[0])) grass++; } if (looseEnds(t.road, t.buildings, q.ports).length) loose++; }
  check(grass > 0 && Math.abs((doors - grass)/doors - 5/6) < 0.02, `dirt reaches 5 doors in 6, as in Petalburg City (${doors - grass} of ${doors} doors)`);
  check(laid >= 57 && loose === 0, `60 town plans: ${laid} laid out, ${refused} refused, ${loose} with a street that ends at no door`);
  const q = makeTownFixture('t', 1).squares[4], t = T.layTown(q, N, fx.cell, KIT, () => true, 1);
  check(looseEnds(t.road, [], q.ports).length > 0, 'the street check notices streets without their buildings');
  let one = 0; for (const [side, k] of [['N', 4], ['S', 3], ['W', 4], ['E', 5]]){
    const o = T.layTown({ x:0, y:0, ports:{ [side]:k }, junction:null, town:q.town }, N, fx.cell, KIT, (x, y) => x >= 1 && y >= 1 && x < N - 1 && y < N - 1, 5);
    if (!o.why && !looseEnds(o.road, o.buildings, { [side]:k }).length) one++; else console.log(side, o.why || looseEnds(o.road, o.buildings, {})); }
  check(one === 4, `a town with one way in has a main street that ends at a door (${one} of 4 sides)`);
  const top = T.layTown({ x:0, y:0, ports:{ E:2, W:3, N:2 }, quiet:['E', 'W', 'N'], junction:null, town:{ buildings:['pokemonCenter', 'mart', 'house', 'house'] } }, N, fx.cell, KIT, (x, y) => x >= 1 && y >= 1 && x < N - 1 && y < N - 1 && !(x > 10 && x < 17 && y < 5), 5);
  check(!top.why && top.buildings.some(b => b.id === 'house') && !looseEnds(top.road, top.buildings, {}).length, `a town whose ways in all lie along its top has houses under them (${top.why || top.buildings.map(b => b.id).join()})`);
  const full = T.layTown(fx.squares[4], N, fx.cell, KIT, (x, y) => x < 12, 1);
  check(/no place for the/.test(full.why), `a town without room is refused, not patched (${full.why})`);
}
{ // a dungeon's second door in a town: in a mountain, open both ways, or behind a ledge that only lets the player out
  const { runPair } = require('./runPair.js'), G = require('./gates.js');
  for (const look of ['townRock', 'townLedge']){
    const f = makeTownFixture('t', 6101), q = f.squares[4]; q.landmark = { kind:'cave', look, exitOf:[0, 0] }; q.town.buildings = ['pokemonCenter', 'mart', 'house', 'house'];
    const out = runPair(f, { kb }), t = out.ok && out.squares[4], one = t && t.landmark.oneWay;
    check(out.ok && t.buildings.length >= 3 && !!one === (look === 'townLedge') && t.landmark.exitOf.join() === '0,0', `${look}: the town stands round it, gates passed (${out.ok ? t.buildings.length : out.reject} buildings)`);
    if (!one) continue;
    const maps = out.squares.map((m, i) => ({ ...m, blocks:m.blocks.slice(), ports:m.openings, sec:m.secondary, planned:!!f.squares[i].mass })), rules = () => G.gameplay(kb, 'petalburg', maps, out.seams).issues.map(i => i.rule).join(), at = ([x, y]) => y*N + x, sill = maps[4].blocks[at(one)];
    maps[4].blocks[at(one)] = maps[4].blocks[at([one[0], one[1] - 1])]; check(/walked into/.test(rules()), 'gate: a one-way door with a gap in its ledge is caught');
    maps[4].blocks[at(one)] = sill; for (let x = -3; x <= 3; x++) maps[4].blocks[at([one[0] + x, one[1] - 1])] |= 1 << 10; check(/no way out/.test(rules()), 'gate: a one-way door that lets nobody out is caught');
  }
  // or behind a breakable rock or a pond, open both ways, with a floor behind it that asks for the same move
  for (const [look, by] of [['townSmash', 'smash'], ['townSurf', 'surf']]){
    const f = makeTownFixture('t', 6101), q = f.squares[4]; q.landmark = { kind:'cave', look, exitOf:[0, 0] }; q.town.buildings = ['pokemonCenter', 'mart', 'house', 'house']; f.squares[0].landmark = { kind:'cave', look:'mound', exit:[1, 1] };
    const out = runPair(f, { kb }), l = out.ok && out.squares[4].landmark, floors = out.ok && out.interiors[0].floors;
    check(out.ok && l.behind === by && out.interiors[0].needs === by && floors.some(o => (by === 'smash' ? (o.objects || []).some(r => r.way) : o.surfWay)), `${look}: the door stands behind it, and a floor of the cave asks for the same move`); if (!l) continue;
    const maps = out.squares.map((m, i) => ({ ...m, blocks:m.blocks.slice(), ports:m.openings, sec:m.secondary, planned:!!f.squares[i].mass })), [x, y] = l.door, side = maps[4].blocks, clear = side[(y + 1)*N + x]; for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) side[(y + 1 + j)*N + l.x - 1 + i] = clear;
    check(/can be walked round/.test(G.gameplay(kb, 'petalburg', maps, out.seams).issues.map(i => i.rule).join()), `gate: a gap beside the ${by === 'smash' ? 'rock' : 'pond'} is caught`);
  }
  const TC = require('./townCave.js'), was = TC.spots, f = makeTownFixture('t', 6101); TC.spots = () => [];
  f.squares[4].landmark = { kind:'cave', look:'townLedge', exitOf:[0, 0] }; f.squares[0].landmark = { kind:'cave', look:'mound', exit:[1, 1] };
  const out = runPair(f, { kb }); TC.spots = was;
  check(out.ok && !out.squares[4].landmark && out.squares[4].buildings.length === 6 && out.squares[0].landmark && !out.squares[0].landmark.exit && out.log.some(l => /no place in town/.test(l)), `a town without room keeps its houses, and the cave its one door (${out.ok ? 'gates passed' : out.reject || 'gates failed'})`);
}
{ // the committed package is this solve
  const dir = path.join(ROOT, 'tests', 'fixtures', 'town3x3-package', 'maps');
  check(r.squares.every(q => { const m = load(path.join(dir, `Town3x3_${q.x}_${q.y}.json`)).blocks; return q.blocks.every((b, i) => m.metatile[(i/N) | 0][i % N] === (b & 0x3ff) && m.collision[(i/N) | 0][i % N] === ((b >> 10) & 3)); }),
    'tests/fixtures/town3x3-package holds this solve (regenerate: runPair.js + tools/export/solvedRegion.py)');
}
console.log(failures.length ? `\n${failures.length} failed` : '\nall passed');
process.exit(failures.length ? 1 : 0);
