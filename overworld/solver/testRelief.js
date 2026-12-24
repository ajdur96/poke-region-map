// O8a tests: elevation. Every region gets rock terraces with stairs and one-way ledges (Node, node-tests CI job).
// Usage: node overworld/solver/testRelief.js
'use strict';
const fs = require('fs'), path = require('path');
const G = require('./gates.js'), S = require('./solver.js'), Relief = require('./relief.js');
const { loadKb } = require('./loadKb.js');
const { REGIONS } = require('./makeFixture.js'), { runPair } = require('./runPair.js');

const ROOT = path.join(__dirname, '..', '..'), load = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const kb = loadKb(), atlas = load(path.join(ROOT, 'overworld', 'featureAtlas.json')), approved = load(path.join(ROOT, 'overworld', 'approvedPairs.json'));
const rulesJson = load(path.join(__dirname, 'rules-rustboro.json')), R = S.loadRules(rulesJson);
const fx = load(path.join(__dirname, 'fixtures', 'hills3x3.json')), N = fx.N;
const failures = [], check = (cond, msg) => { if (!cond) failures.push(msg); console.log((cond ? 'PASS ' : 'FAIL ') + msg); };

check(JSON.stringify(REGIONS.hills3x3()) === JSON.stringify(fx), 'hills3x3 fixture equals a fresh makeFixture');
const r = runPair(fx, { kb, atlas, approved, rules:R });
check(r.ok && r.gates.technical.pass && r.gates.gameplay.pass, `hills3x3 solves, zero illegal pairs, every port reached (${r.ms} ms)`);
if (r.ok){
  const hills = r.squares.filter(q => q.hill), ledges = r.squares.flatMap(q => q.ledges || []), least = Relief.least(Relief.order(fx, 0).length);
  check(least > 0 && hills.length >= least && r.gates.gameplay.hills === hills.length, `the region has its minimum of hills, all climbable (${hills.length} of at least ${least})`);
  check(hills.some(q => q.hill.tiers === 2), 'some hills have a second level');
  const s = r.seams.find(s => (r.squares[s.a].over || {})[s.side]), TOP = rulesJson.states[rulesJson.relief.cliff.top].id, A = s && r.squares[s.a], B = s && r.squares[s.b], [east, west] = s && s.side === 'E' ? ['E', 'W'] : ['S', 'N'];
  check(s && A.over[east].some((c, k) => (A.blocks[c] & 0x3ff) === TOP && (B.blocks[B.over[west][k]] & 0x3ff) === TOP), 'a hill runs on over an edge, its top walked on both sides');
  if (s){ const cut = r.squares.map((q, i) => ({ blocks:q.blocks.slice(), w:N, h:N, ports:q.openings, x:q.x, y:q.y, planned:true, sec:q.secondary, ...(q.over ? { over:q.over } : {}) })); for (const c of B.over[west]) cut[s.b].blocks[c] |= 1 << 10;
    check(G.gameplay(kb, fx.secondary, cut, fx.seams).issues.some(i => i.rule === 'a hill that stops at the edge'), 'a hill shut off at the edge is refused'); }
  // over a south edge: the higher ground now in the middle column
  const low = { ...fx, squares:fx.squares.map(q => ({ ...q, rise:q.x === 1 && q.y < 2 ? 99 : 0 })) }, rl = runPair(low, { kb, atlas, approved, rules:R });
  check(rl.ok && rl.squares.some(q => q.over && q.over.S && !q.hill.stairs) && rl.squares.some(q => q.over && q.over.N && q.hill.stairs), 'a hill runs on over a south edge, with its stairs in front');
  check(ledges.length > 0 && ledges.every(g => g.w >= 4), `ledges to jump (${ledges.length})`);
  // the rock and the ledges are Emerald's own arrangements, none proposed by us
  const K = G.kbIndex(kb, 'rustboro'), own = new Set([...Object.values(rulesJson.relief.cliff), ...rulesJson.relief.stairs, ...rulesJson.relief.ledge].map(s => rulesJson.states[s].id));
  let seen = 0, odd = 0;
  for (const q of r.squares) for (let c = 0; c < N*N; c++){ const a = q.blocks[c] & 0x3ff;
    for (const [d, b] of [['east', c % N < N - 1 ? q.blocks[c + 1] & 0x3ff : -1], ['south', c < N*N - N ? q.blocks[c + N] & 0x3ff : -1]]){
      if (b < 0 || a >= 512 || b >= 512 || !(own.has(a) || own.has(b))) continue; seen++; if (!K.pairs[d].has(a*1024 + b)) odd++; } }
  check(seen > 0 && odd === 0, `every pair on a hill or ledge appears in Emerald's own maps (${seen})`);

  // the gate, on the solved region with something broken
  const least9 = maps => G.gameplay(kb, fx.secondary, maps, fx.seams, least), maps = () => r.squares.map((q, i) => ({ blocks:q.blocks.slice(), w:N, h:N, ports:q.openings, x:fx.squares[i].x, y:fx.squares[i].y, planned:true, sec:q.secondary, ...(q.hill ? { hill:q.hill } : {}), ...(q.over ? { over:q.over } : {}) }));
  const has = (g, rule) => !g.pass && g.issues.some(i => i.rule === rule), at = r.squares.indexOf(hills[0]);
  check(least9(maps()).pass, 'the solved region passes the elevation gate');
  { const m = maps(); for (const q of m) delete q.hill; check(has(least9(m), 'too little of the region rises'), 'a flat region is rejected'); }
  { const m = maps(), [x, y] = m[at].hill.stairs; for (const dx of [-1, 0, 1]) m[at].blocks[y*N + x + dx] |= 1 << 10; check(has(least9(m), "a hill's stairs out of reach"), 'a hill whose stairs are shut is rejected'); }
  { // wall in the ground under a ledge: the player can jump down and never leave
    const i = r.squares.findIndex(q => (q.ledges || []).length), m = maps(), g = m[i].blocks, l = r.squares[i].ledges[0], x = l.x + (l.w >> 1), y = l.y + 1;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, 1]]) g[(y + dy)*N + x + dx] |= 1 << 10;
    check(has(least9(m), 'no way back from here'), 'a ledge into a dead end is rejected'); }
}
{ // the committed test package is this solve
  const dir = path.join(ROOT, 'tests', 'fixtures', 'hills3x3-package'), pkg = load(path.join(dir, 'forge_package.json'));
  const same = r.ok && pkg.region.squares.every(s => { const q = r.squares.find(q => q.x === s.x && q.y === s.y), f = path.join(dir, 'maps', fs.readdirSync(path.join(dir, 'maps')).find(n => n.toLowerCase().includes(`_${s.map.split('_').slice(-2).join('_')}.json`)));
    const b = load(f).blocks; return q && b.metatile.every((row, y) => row.every((v, x) => v === (q.blocks[y*N + x] & 0x3ff))); });
  check(same, 'tests/fixtures/hills3x3-package holds the current solve');
}
if (failures.length){ console.log(`${failures.length} failed`); process.exit(1); }
console.log('all passed');
