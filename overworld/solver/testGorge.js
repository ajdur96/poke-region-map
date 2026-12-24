// O8a tests: raised bridges from hill to hill over a stream (gorge.js; Node, node-tests CI job).
// Usage: node overworld/solver/testGorge.js
'use strict';
const fs = require('fs'), path = require('path'), S = require('./solver.js'), { spots } = require('./gorge.js'), { bend, gorgeRoom } = require('./streams.js'), { REGIONS } = require('./makeFixture.js'), { runPair } = require('./runPair.js'), { loadKb } = require('./loadKb.js');
const load = f => JSON.parse(fs.readFileSync(f, 'utf8')), failures = [], check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) failures.push(what); };
const per = 9, W = 4, draw = rows => rows.join('').split('').map(c => c === '~' ? W : 0), show = m => Array.from({ length:per }, (_, y) => m.slice(y*per, y*per + per).map(v => v === W ? '~' : '.').join('')).join('\n');

{ // where hills fit
  const wet = (x, y) => x >= 16 && x < 20, all = spots(wet, 36); check(all.length > 0 && all.every(o => o.west === 16 && o.east === 19), `a straight stream down the middle has room (${all.length} rows)`);
  check(!spots((x, y) => x >= 4 && x < 8, 36).length, 'one along the edge has none');
  check(!spots((x, y) => (y % 18 < 9 ? x >= 16 && x < 20 : x >= 20 && x < 24), 36).length, 'one that steps aside every few tiles has none');
}
{ // a stream that winds is laid straight where the hills go
  const mass = draw(['....~....', '....~....', '..~~~....', '..~......', '..~......', '..~~.....', '...~~....', '....~....', '....~....']), q = { x:0, y:0, mass, ports:{ W:4, E:4 }, path:[], trail:[36, 37, 39, 40, 41, 42, 43, 44], junction:null, cells:[], raise:true };
  check(!gorgeRoom(q, mass, per, q.ports), 'a winding stream has no room');
  const b = bend(q, per, q.ports, null, () => false, () => 0, 5); check(b && /raised/.test(b.why) && gorgeRoom(q, b.mass, per, q.ports), `a stream bends to run straight between two hills${b ? '\n' + show(b.mass) : ''}`);
  check(b && bend({ ...q, mass:b.mass }, per, q.ports, null, () => false, () => 0, 5) === null, 'and then stays as it is');
}
{ // a region: the road between two towns over the river
  const kb = loadKb(), fx = load(path.join(__dirname, 'fixtures', 'gorge.json')), r = runPair(fx, { kb }), N = fx.N, R = S.loadRules(load(path.join(__dirname, 'rules-rustboro.json')));
  check(JSON.stringify(REGIONS.gorge()) === JSON.stringify(fx), 'the fixture regenerates'); check(r.ok, `solved, all gates pass (${r.reject || r.step})`);
  const q = r.ok && r.squares.find(o => o.raised), b = q && q.raised, id = (x, y) => q.blocks[y*N + x] & 0x3ff, elev = (x, y) => q.blocks[y*N + x] >> 12, coll = (x, y) => (q.blocks[y*N + x] >> 10) & 3;
  check(q && q.secondary === R.raised.secondary, 'one raised bridge, in the tileset that has it');
  if (q){ const span = Array.from({ length:N }, (_, x) => x).filter(x => elev(x, b.row) === 15);
    check(span.length >= 3 && span.every(x => coll(x, b.row) === 0 && coll(x, b.row + 1) === 0 && elev(x, b.row + 1) === 15), `its deck is two tiles wide over ${span.length} tiles of water, and keeps the player's height`);
    check(span.every(x => R.raised.shadow.some(s => R.states[s].id === id(x, b.row + 3)) && elev(x, b.row + 3) === 1), 'its shadow lies on the water two walls down, which can be surfed');
    check(coll(span[0] - 1, b.row) === 0 && elev(span[0] - 1, b.row) === 4 && elev(span[span.length - 1] + 1, b.row) === 4, "both ends stand at a height no surfer gets off at"); }
  const flat = runPair({ ...fx, squares:fx.squares.map(o => { const { raised, ...rest } = o; return rest; }) }, { kb }); check(flat.ok && !flat.squares.some(o => o.raised), 'without the mark the same crossing keeps its flat bridge');
}
console.log(failures.length ? `\n${failures.length} failed` : '\nall passed'); process.exit(failures.length ? 1 : 0);
