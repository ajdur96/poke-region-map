// O8a tests: sheer cliffs (sheer.js), their shape, their place in a square, and a region with two of them (Node, node-tests CI job).
// Usage: node overworld/solver/testSheer.js
'use strict';
const fs = require('fs'), path = require('path'), S = require('./solver.js'), Sheer = require('./sheer.js'), { fromPlan } = require('./fromPlan.js'), { REGIONS } = require('./makeFixture.js'), { runPair } = require('./runPair.js'), { loadKb } = require('./loadKb.js');
const approved = require('../../tools/overworld/approveSheerCliffs.js').set;
const load = f => JSON.parse(fs.readFileSync(f, 'utf8')), failures = [], check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) failures.push(what); };
const names = new Set([...Object.keys(Sheer.GENERAL), ...load(path.join(__dirname, '..', '..', 'engine', 'sheerCliffs', 'metatiles.json')).metatiles.map(m => m.name)]);

{ // the shape: what the owner asked for
  let ok = true, tall = true, deep = true, steps = true, north = true, climbs = true;
  for (let w = Sheer.NARROWEST; w <= Sheer.WIDEST; w++) for (let seed = 0; seed < 60; seed++){
    const c = Sheer.cliff(w, seed), at = (x, y) => c.cells[y*w + x];
    ok = ok && c.cells.every(k => k === null || names.has(k)); north = north && Array.from({ length:w }, (_, x) => at(x, 0)).every(k => k.startsWith('rim'));
    for (let x = 0; x < w; x++){ tall = tall && c.ledge[x] - c.wall[x] === 3 && c.foot[x] - c.ledge[x] === 5; deep = deep && /^back/.test(at(x, c.ledge[x])) && /^drop/.test(at(x, c.ledge[x] + 1)); if (x) steps = steps && Math.abs(c.foot[x] - c.foot[x - 1]) <= 1; }
    climbs = climbs && c.straight.length > 0 && c.straight.every(x => Sheer.holds(c, x, x).every(([hx, y, k]) => hx === x && /Holds$/.test(k) && /^(face|wall|foot)/.test(at(x, y)))); }
  check(ok, 'every part of a cliff is a tile the tileset has'); check(tall, 'both walls are three tiles tall everywhere'); check(deep, 'the walkway between them is two tiles deep');
  check(steps, 'the front steps up and down by one tile'); check(north, 'no wall faces north: the top ends in a rim'); check(climbs, 'every cliff has straight stretches of wall for its holds');
}
{ // approved pairs
  const at = load(path.join(__dirname, '..', 'approvedPairs.json')).sets.find(s => s.id === approved.id); check(JSON.stringify(at) === JSON.stringify(approved), 'the approved pairs are those the cliffs need (tools/overworld/approveSheerCliffs.js)');
}
{ // where the plan marks it
  const per = 9, squares = []; for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) squares.push({ x, y }); const line = (y, x0, x1) => Array.from({ length:x1 - x0 + 1 }, (_, i) => ({ x:x0 + i, y }));
  const elev = Array.from({ length:16*12 }, (_, i) => 50 + 40*(i % 2)), OG = require('../overworldGen.js'), routes = [{ id:0, name:'r', squares:line(1, 0, 3) }], links = [0, 1, 2].map(x => ({ a:{ x, y:1 }, b:{ x:x + 1, y:1 } }));
  const inp = { gridW:4, gridH:3, sub:4, terrain:new Uint8Array(192).fill(1), cover:new Uint8Array(192), river:new Uint8Array(192), lake:new Uint8Array(192), elev:Float32Array.from(elev), links, roads:[], kmPerSquare:2, seed:9, N:36, routes }, plan = OG.planMasses(inp), rp = OG.planRoutes(inp, plan);
  const made = sheer => fromPlan({ per, cw:plan.CW, ch:plan.CH, mass:Array.from(plan.mass), squares:rp.squares, towns:[{ x:0, y:1, buildings:['pokemonCenter'] }], routes:routes.map(r => ({ squares:r.squares, roadShare:0 })), elev, sub:4, ...(sheer ? { sheer } : {}) }, { seed:9, source:'test' }).fixture.squares;
  const q = made([{ x:2, y:1 }]), near = q.filter(s => Math.abs(s.x - 2) < 2 && Math.abs(s.y - 1) < 2);
  check(q.filter(s => s.sheer).map(s => `${s.x},${s.y}`).join() === '2,1', 'the square the plan names has the cliff'); check(near.every(s => s.flat && !s.rocky), 'it and every square round it stay without hills and ranges');
  check(!made([{ x:0, y:1 }]).some(s => s.sheer || s.flat), 'a town gets none'); check(!made(null).some(s => s.sheer || s.flat), 'and without the list nothing changes');
}
{ // a region
  const kb = loadKb(), fx = load(path.join(__dirname, 'fixtures', 'sheerCliffs.json')), r = runPair(fx, { kb }), N = fx.N, R = S.loadRules(load(path.join(__dirname, 'rules-rustboro.json')));
  check(JSON.stringify(REGIONS.sheerCliffs()) === JSON.stringify(fx), 'the fixture regenerates'); check(r.ok, `solved, all gates pass (${r.reject || r.step})`);
  const cliffs = r.ok ? r.squares.filter(q => q.sheer) : []; check(cliffs.length === 2 && cliffs.every(q => q.secondary === R.sheer.secondary), 'both marked squares have a cliff, in the tileset that has it');
  check(r.ok && !r.squares.some(q => q.hill || q.raised), 'and no square round them a hill');
  const of = (q, [x, y]) => { const b = q.blocks[y*N + x]; return { id:b & 0x3ff, coll:(b >> 10) & 3, elev:b >> 12 }; }, name = m => Object.keys(R.sheer.tiles).find(k => R.states[R.sheer.tiles[k]].id === m);
  for (const q of cliffs){ const s = q.sheer, foot = s.foot, column = (x, a, b) => Array.from({ length:b - a }, (_, i) => name(of(q, [x, a + i]).id));
    check(of(q, foot).coll === 0 && column(foot[0], foot[1] - 3, foot[1]).join() === 'wallHolds,wallHolds,footHolds', `(${q.x}, ${q.y}): holds lead up from the ground`);
    check([s.ledge, s.up, s.reward].every(p => of(q, p).coll === 0 && of(q, p).elev === Sheer.HIGH), `(${q.x}, ${q.y}): walkway and top lie where nobody steps on from the ground`);
    let edge = true; q.blocks.forEach((b, i) => { const x = i % N, y = (i/N) | 0; if ((b & 0x3ff) >= 512 && (x < Sheer.SEAM || y < Sheer.SEAM || x >= N - Sheer.SEAM || y >= N - Sheer.SEAM)) edge = false; }); check(edge, `(${q.x}, ${q.y}): its tiles keep off the square's edges`); }
  const wet = cliffs.find(q => q.x === 1); check(wet && wet.blocks.some(b => /_/.test(name(b & 0x3ff) || '')), 'the one in the river has a waterline');
}
console.log(failures.length ? `\n${failures.length} failed` : '\nall passed'); process.exit(failures.length ? 1 : 0);
