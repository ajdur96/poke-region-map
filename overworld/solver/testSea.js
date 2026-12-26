// O8a tests: open sea and the looks that stand in it (Node, picked up by CI).
// Usage: node overworld/solver/testSea.js
'use strict';
const fs = require('fs'), path = require('path');
const S = require('./solver.js'), G = require('./gates.js');
const { loadKb } = require('./loadKb.js'), { REGIONS } = require('./makeFixture.js'), { runPair } = require('./runPair.js'), { fromPlan } = require('./fromPlan.js');

const ROOT = path.join(__dirname, '..', '..'), load = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const kb = loadKb(), R = S.loadRules(load(path.join(__dirname, 'rules-rustboro.json'))), fx = load(path.join(__dirname, 'fixtures', 'openSea.json')), N = fx.N;
const { looks } = load(path.join(ROOT, 'overworld', 'landmarks.json')), SEA = 368, POND = 161;
const failures = [], check = (cond, msg) => { if (!cond) failures.push(msg); console.log((cond ? 'PASS ' : 'FAIL ') + msg); };
const at = (f, x, y) => f.squares.find(q => q.x === x && q.y === y), clone = o => JSON.parse(JSON.stringify(o));
const ids = q => new Set(q.blocks.map(b => b & 0x3ff));

check(JSON.stringify(REGIONS.openSea()) === JSON.stringify(fx), 'openSea fixture equals a fresh makeFixture');
const r = runPair(fx, { kb, rules:R });
check(r.ok, `openSea solves and passes both gates (${r.ms} ms)`);
{
  check(r.squares.every(q => !(ids(q).has(SEA) && ids(q).has(POND))), 'no square mixes sea and pond water');
  check(ids(at(r, 2, 1)).has(POND) && ids(at(r, 5, 3)).has(SEA), 'the river stays fresh, the bay is sea');
  const K = G.kbIndex(kb, 'petalburg', { sets:load(path.join(ROOT, 'overworld', 'approvedPairs.json')).sets.filter(a => ['boulders', 'tree-at-a-bank'].includes(a.id)) }), sea = at(r, 5, 3); let odd = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N - 1; x++) if (!K.pairs.east.has((sea.blocks[y*N + x] & 0x3ff)*1024 + (sea.blocks[y*N + x + 1] & 0x3ff))) odd++;
  check(odd === 0, "the dive spot's square uses only Emerald's own pairs of General tiles, but for boulders and the tree at a bank");
  const put = r.squares.filter(q => q.landmark);
  check(put.map(q => q.landmark.look).sort().join() === 'coveF,diveSpot,islandCave,shipwreck', 'the wreck, the island cave and both dive spots each stand in their square');
  check(put.every(q => { const m = q.landmark, l = looks[m.look]; return l.cells.every((row, y) => row.every((id, x) => (q.blocks[(m.y + y)*N + m.x + x] & 0x3ff) === id)); }), 'whole, tile for tile');
}
{ // the gate sees a wreck nobody can surf to
  const maps = r.squares.map(q => ({ blocks:q.blocks.slice(), w:N, h:N, ports:q.openings, x:q.x, y:q.y, sec:q.secondary, look:q.look, sea:q.sea, planned:!q.look, landmark:q.landmark }));
  const m = maps.find(q => q.landmark && q.landmark.look === 'shipwreck'), l = m.landmark;
  for (let y = l.y; y < l.y + l.h + 1; y++) for (let x = l.x; x < l.x + l.w; x++) if (Math.abs(x - l.door[0]) + Math.abs(y - l.door[1]) === 1) m.blocks[y*N + x] |= 1 << 10;
  check(G.gameplay(kb, 'rustboro', maps, r.seams).issues.some(q => q.rule === 'landmark door out of reach'), 'a wreck walled off from the water is refused');
}
{ // a bridge keeps its water a river, in the plan and in the solver
  const f = clone(fx), q = at(f, 2, 1); q.ocean = q.water;
  check(/bridge over the sea/.test(S.solveRegion(R, f).reject || ''), 'sea under a bridge is refused');
  const per = 9, line = Array.from({ length:per }, (_, k) => 4*per + k), sq = x => ({ x, y:0, role:'traverse', ports:x ? { W:4 } : { E:4 }, path:[], trail:line, junction:null, cells:[] });
  const p = fromPlan({ per, cw:2*per, ch:per, mass:Array(2*per*per).fill(0), squares:[sq(0), sq(1)], landmarks:[{ x:0, y:0, kind:'ice-cave' }, { x:1, y:0, kind:'wreck' }] }, { seed:1 });
  check(p.fixture.squares[0].landmark.look === 'mound' && !p.fixture.squares[1].landmark && p.notes.some(n => /no open sea wide enough for its wreck/.test(n)), 'inland, an ice cave takes a look on land and a wreck is reported');
}
{ // the region ends on water (owner: the player must not surf off the map, and must see why)
  const ROCK = new Set([336, 337, 344, 345, 370, 371, 372, 373, 374, 378, 380, 381, 382, 386, 388]), dirs = { N:[0, -1], S:[0, 1], W:[-1, 0], E:[1, 0] };
  const edge = (side, k) => side === 'N' ? k : side === 'S' ? (N - 1)*N + k : side === 'W' ? k*N : k*N + N - 1, inward = { N:N, S:-N, W:1, E:-1 };
  let sides = 0, tiles = 0, behindRock = 0, open = 0;
  for (const q of r.squares) if (!q.look) for (const [side, [dx, dy]] of Object.entries(dirs)){
    const o = at(r, q.x + dx, q.y + dy); if (o && !o.look) continue;
    if (!Array.from({ length:N }, (_, k) => q.blocks[edge(side, k)] & 0x3ff).every(id => id === SEA)) continue;       // edges on open sea from end to end
    sides++;
    for (let k = 0; k < N; k++){ tiles++; const col = Array.from({ length:7 }, (_, d) => q.blocks[edge(side, k) + d*inward[side]]);
      if (!((col[0] >> 10) & 3)) open++; if (col.some(b => ROCK.has(b & 0x3ff))) behindRock++; }
  }
  check(sides >= 4 && open === 0, `every tile of the ${sides} edges on open sea is blocked`);
  check(behindRock === tiles, `and a rock stands before each of them (${behindRock} of ${tiles})`);
  const maps = r.squares.map(q => ({ blocks:q.blocks.slice(), w:N, h:N, ports:q.openings, x:q.x, y:q.y, sec:q.secondary, look:q.look, sea:q.sea, planned:!q.look, landmark:q.landmark }));
  const m = maps.find(q => q.x === 6 && q.y === 3); m.blocks[17*N + N - 1] = SEA | (1 << 12);
  check(G.gameplay(kb, 'rustboro', maps, r.seams).issues.some(i => i.rule === 'open water at the edge of the region'), 'the gate sees an open tile there');
}
{ const pkg = path.join(ROOT, 'tests', 'fixtures', 'open-sea-package', 'maps');
  check(r.squares.every(q => { const b = load(path.join(pkg, `OpenSea_${q.x}_${q.y}.json`)).blocks; return q.blocks.every((v, c) => b.metatile[(c/N) | 0][c % N] === (v & 0x3ff)); }), 'tests/fixtures/open-sea-package is the current solve'); }
{ // a causeway keeps out of the square's corners, where no path may run: here the straight way from west to south would cut one
  const per = 9, W = 3*per, H = 2*per, mass = Array(W*H).fill(0), wetRow = [0, 0, 0, 0, 0, 2, 1, 2, 4];
  for (let y = 0; y < per; y++) for (let x = wetRow[y]; x < per; x++) mass[y*W + per + x] = 4;
  const sq = (x, y, ports, path) => ({ x, y, ports, role:'traverse', path, trail:[], junction:null, cells:[] });
  const p = fromPlan({ per, cw:W, ch:H, mass, squares:[sq(0, 0, { E:6 }, [62, 61]), sq(1, 0, { W:6, S:2 }, [54, 74]), sq(1, 1, { N:2 }, [2, 11])] }, { seed:1 });
  const q = p.fixture.squares.find(q => q.x === 1 && q.y === 0), corner = c => (c % per < 2 || c % per > 6) && (c < 2*per || c >= 7*per);
  check(!p.bad.length && q.path.length > 2 && !q.path.some(corner), `a causeway keeps clear of the square's corners${p.bad.map(b => `: ${b[1]}`).join('')}`);
}
console.log(failures.length ? `\n${failures.length} failed` : '\nall passed');
process.exit(failures.length ? 1 : 0);
