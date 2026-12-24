// O8a tests: mountains that run on from square to square (range.js; Node, node-tests CI job).
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..', '..');
const S = require('./solver.js'), Range = require('./range.js'), { REGIONS } = require('./makeFixture.js'), { runPair } = require('./runPair.js'), { loadKb } = require('./loadKb.js'), { fromPlan } = require('./fromPlan.js');
const load = f => JSON.parse(fs.readFileSync(f, 'utf8')), failures = [], check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) failures.push(what); };

const R = S.loadRules(load(path.join(__dirname, 'rules-rustboro.json'))), legal = (d, a, b) => ((R.compat[d][a][b >>> 5] >>> (b & 31)) & 1) === 1, grass = R.states.findIndex(s => s.free && s.id === 1);
{ // the drawing by itself, over many grounds
  const K = Range.kit(R.relief, legal, grass), W = 72, H = 40; let bad = 0, steps = 0, out = 0, bare = 0, tall = 0, doors = 0, cover = 0, room = 0; const looks = new Set();
  for (let s = 0; s < 40; s++){
    const ground = new Uint8Array(W*H), shut = new Uint8Array(W*H); for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) if (Math.sin(x/7 + s) + Math.cos(y/5 + 2*s + x/11) > -0.6 || (y > 20 && y < 34 && x > 20 && x < 44)) ground[y*W + x] = 1;
    for (let c = 0; c < W*H; c++) if (c % W === 50) shut[c] = 1;
    const door = [32, 33], { faces, lost } = Range.range(K, W, H, ground, [door], shut, s), f = (x, y) => faces.get(y*W + x), st = (x, y) => (f(x, y) || { state:grass }).state, h = (x, y) => (f(x, y) || { h:0 }).h;
    for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++){
      if (!legal(0, st(x, y), st(x + 1, y)) || !legal(1, st(x, y), st(x, y + 1))) bad++;
      if ((h(x, y) && h(x + 1, y) && Math.abs(h(x, y) - h(x + 1, y)) > 1) || (h(x, y) && h(x, y + 1) && ![0, 1].includes(h(x, y) - h(x, y + 1)) && !(h(x, y + 1) > h(x, y))) || (h(x, y + 1) > h(x, y) && h(x, y) > 0)) steps++;
      if (f(x, y) && !ground[y*W + x]) out++;
      if (shut[y*W + x] && h(x, y) && !h(x, y + 1)) bare++; }
    if (!lost.length && f(...door) && f(...door).name === 'door' && h(door[0], door[1] - 1) === 2) doors++;
    tall += Math.max(...[...faces.values()].map(o => o.h)) >= 4; cover += faces.size; room += ground.reduce((a, b) => a + b); looks.add([...faces.keys()].join()); }
  check(!bad, '40 ranges: every pair of tiles is Emerald\'s');
  check(!steps, 'one terrace at a time, and none falls away to the north');
  check(!out && !bare, 'rock keeps to its ground, and no front ends where the tile below must block');
  check(doors === 40, `the doorway stays where it was planted, under a wall two tiles tall (${doors} of 40)`);
  check(tall === 40 && looks.size === 40 && cover > 0.7*room, `each four terraces tall at the least, no two alike, over ${Math.round(100*cover/room)}% of the ground`);
  const none = Range.range(K, W, H, new Uint8Array(W*H), [[20, 20]], new Uint8Array(W*H), 1); check(!none.faces.size && none.lost.length === 1, 'a doorway without ground is given back, not forced');
}
{ // a region: one range over four squares
  const kb = loadKb(), fx = load(path.join(__dirname, 'fixtures', 'range.json')), r = runPair(fx, { kb }), N = fx.N;
  check(JSON.stringify(REGIONS.range()) === JSON.stringify(fx), 'the fixture regenerates'); check(r.ok, `solved, all gates pass (${r.reject || r.step})`);
  const T = R.relief, rock = new Set([...Object.entries(T.cliff).filter(([k]) => k !== 'top').map(([, s]) => R.states[s].id), R.states[T.rock.top].id]), is = (q, x, y) => rock.has(q.blocks[y*N + x] & 0x3ff); let over = 0;
  for (const s of fx.seams) for (let k = 0; k < N; k++) if (s.side === 'E' ? is(r.squares[s.a], N - 1, k) && is(r.squares[s.b], 0, k) : is(r.squares[s.a], k, N - 1) && is(r.squares[s.b], k, 0)) over++;
  const off = fx.seams.filter(s => !!r.squares[s.a].look !== !!r.squares[s.b].look), run = off.map(s => Array.from({ length:N }, (_, k) => s.side === 'E' ? is(r.squares[s.a], N - 1, k) && is(r.squares[s.b], 0, k) : is(r.squares[s.a], k, N - 1) && is(r.squares[s.b], k, 0)).filter(Boolean).length);
  check(run.filter(n => n > 3).length >= 4, `mountains run off the region's edge into the scenery (${run.join(' ')} tiles)`);
  check(r.squares.filter(q => q.look).every(q => q.blocks.every(b => (b >> 10) & 3)), 'nobody can enter the scenery');
  check(over >= 20, `the rock runs on over the seams (${over} tiles)`);
  check(r.squares.every(q => q.blocks.filter((b, c) => is(q, c % N, (c/N) | 0)).length > 60), 'every rocky square has rock');
  check(r.squares.filter(q => q.landmark).every(q => ((q.blocks[q.landmark.door[1]*N + q.landmark.door[0]]) & 0x3ff) === R.states[T.rock.door].id), 'both doorways stand in it');
  const flat = runPair({ ...fx, squares:fx.squares.map(({ rocky, ...q }) => q) }, { kb }); check(flat.ok && !flat.log.some(l => /^range/.test(l)), 'without rocky squares nothing changes');
  const dir = path.join(ROOT, 'tests', 'fixtures', 'range-package', 'maps');
  check(r.squares.every(q => { const m = load(path.join(dir, `Range_${q.x}_${q.y}.json`.replace(/-/g, 'm'))).blocks; return q.blocks.every((b, i) => m.metatile[(i/N) | 0][i % N] === (b & 0x3ff)); }), 'tests/fixtures/range-package holds this solve (regenerate: runPair.js + tools/export/solvedRegion.py)');
}
{ // which squares are rocky: steep ones that touch, by the plan's heights; none without them
  const per = 9, n = 6, line = Array.from({ length:per }, (_, k) => 4*per + k), sq = x => ({ x, y:0, role:'traverse', ports:{ ...(x ? { W:4 } : {}), ...(x < n - 1 ? { E:4 } : {}) }, path:[], trail:line, junction:null, cells:[] });
  const plan = elev => fromPlan({ per, cw:n*per, ch:per, mass:Array(n*per*per).fill(0), squares:Array.from({ length:n }, (_, x) => sq(x)), sub:2, elev }, { seed:1 }).fixture.squares.filter(q => q.rocky && !q.look).map(q => q.x).join();
  const elev = Array.from({ length:4*n }, (_, i) => (i % (2*n) >= 8 ? 400*(i % 2) : 0));
  check(plan(elev) === '3,4,5' && plan(undefined) === '' && plan(elev.map(() => 5)) === '', `steep squares side by side are rocky (${plan(elev)}); level land and land without heights are not`);
}
console.log(failures.length ? `\n${failures.length} failed` : '\nall passed');
process.exit(failures.length ? 1 : 0);
