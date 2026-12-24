// O6 solver tests (Node, picked up by the node-tests CI job).
// Usage: node overworld/solver/testSolver.js
'use strict';
const fs = require('fs'), path = require('path');
const S = require('./solver.js'), G = require('./gates.js');
const { makeFixture } = require('./makeFixture.js');
const { runPair } = require('./runPair.js');

const ROOT = path.join(__dirname, '..', '..');
const load = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const kb = load(path.join(ROOT, 'overworld', 'metatileKb.json'));
const atlas = load(path.join(ROOT, 'overworld', 'featureAtlas.json'));
const rulesJson = load(path.join(__dirname, 'rules-petalburg.json'));
const R = S.loadRules(rulesJson);
const fx = load(path.join(__dirname, 'fixtures', 'grassPair.json'));

const failures = [];
const check = (cond, msg) => { if (!cond) failures.push(msg); console.log((cond ? 'PASS ' : 'FAIL ') + msg); };
const clone = o => JSON.parse(JSON.stringify(o));

// the committed fixture is what the legacy planner gives today
check(JSON.stringify(makeFixture()) === JSON.stringify(fx), 'fixture equals a fresh makeFixture() (legacy planner unchanged)');

// the rule set never allows a pair the KB doesn't attest (the gates check this independently too)
{
  const K = G.kbIndex(kb, rulesJson.secondary); let bad = 0;
  for (const [d, list] of [['east', rulesJson.east], ['south', rulesJson.south]])
    for (const [a, b] of list) if (!K.pairs[d].has(rulesJson.states[a].id*1024 + rulesJson.states[b].id)) bad++;
  check(bad === 0, `every rule pair is attested in the O4 KB (${rulesJson.east.length + rulesJson.south.length} pairs)`);
  check(rulesJson.states.filter(s => s.free).every(s => 'GHTP'.includes(s.cls)), 'free states are grass, tall grass, trees and path only');
}

// the fixture solves, passes both hard gates, deterministically
const r1 = runPair(fx, { kb, atlas, rules:R }), r2 = runPair(fx, { kb, atlas, rules:R });
check(r1.ok, `fixture pair solves (rung "${r1.step}", ${r1.ms} ms)`);
check(r1.ok && r1.gates.technical.pass && r1.gates.technical.issues.length === 0, `technical gate: zero illegal pairs (${r1.ok ? r1.gates.technical.pairsChecked : 0} checked)`);
check(r1.ok && r1.gates.gameplay.pass, `gameplay gate: every opening reaches every other (${r1.ok ? r1.gates.gameplay.openings : 0} openings)`);
check(r1.ok && r2.ok && JSON.stringify(r1.squares.map(q => q.blocks)) === JSON.stringify(r2.squares.map(q => q.blocks)), 'same seed, same maps');
{
  const fx2 = clone(fx); fx2.seed = 778; const r3 = runPair(fx2, { kb, atlas, rules:R });
  check(r3.ok && JSON.stringify(r3.squares.map(q => q.blocks)) !== JSON.stringify(r1.squares.map(q => q.blocks)), 'another seed, other maps, gates still pass');
}

// open field only uses neighbour pairs the grassland routes show (General 2, a pond bank, can't land under grass)
if (r1.ok){
  const N = fx.N, seen = new Set(), free = new Set();
  for (const [d, list] of [['e', rulesJson.east], ['s', rulesJson.south]]) for (const [a, b, n] of list) if (n > 0) seen.add(`${d}${a}/${b}`);
  rulesJson.states.forEach((st, i) => { if (st.free) free.add(i); });
  const idx = new Map(rulesJson.states.map((st, i) => [st.id | (st.coll << 10) | (st.elev << 12), i]));
  let bad = 0, twos = 0;
  for (const q of r1.squares){ const st = q.blocks.map(b => idx.get(b));
    for (let i = 0; i < N*N; i++){ if ((q.blocks[i] & 0x3ff) === 2) twos++;
      if (i % N + 1 < N && free.has(st[i]) && free.has(st[i + 1]) && !seen.has(`e${st[i]}/${st[i + 1]}`)) bad++;
      if (i + N < N*N && free.has(st[i]) && free.has(st[i + N]) && !seen.has(`s${st[i]}/${st[i + N]}`)) bad++; } }
  check(bad === 0 && twos === 0, `open-field pairs all occur in the grassland routes; no pond bank (tile 2) in the field (${bad} unseen, ${twos} tile 2)`);
  // the road piece: dirt is drawn, and path art appears only as the road's corner-based tiles
  const roadIds = new Set([rulesJson.road.fill, ...Object.values(rulesJson.road.corners).map(i => rulesJson.states[i].id)]);
  let dirt = 0, stray = 0;
  for (const q of r1.squares) for (const b of q.blocks){ const id = b & 0x3ff; if (id === rulesJson.road.fill) dirt++; if (rulesJson.pathArt.includes(id) && !roadIds.has(id)) stray++; }
  check(dirt > 0 && stray === 0, `road piece drawn (${dirt} dirt fill tiles), no stray path art (${stray})`);
}

// the gates catch what they claim to catch
if (r1.ok){
  const N = fx.N, maps = () => r1.squares.map(q => ({ blocks:q.blocks.slice(), w:N, h:N, ports:q.openings }));
  const tree = r1.squares[0].blocks[0];                         // a ring corner: a non-walkable tree state
  { const m = maps(); m[0].blocks[5*N + 5] = 1023; check(!G.technical(kb, fx.secondary, m, fx.seams).pass, 'technical gate rejects a metatile id the tileset lacks'); }
  { const m = maps(), K = G.kbIndex(kb, fx.secondary);
    // find a General id whose east pair with its neighbour is unattested, put it in the middle of square 0
    const i = 10*N + 10, right = m[0].blocks[i + 1] & 0x3ff; let id = 0;
    while (id < 512 && K.pairs.east.has(id*1024 + right)) id++;
    m[0].blocks[i] = id | (m[0].blocks[i] & ~0x3ff);
    check(G.technical(kb, fx.secondary, m, fx.seams).issues.some(x => x.rule === 'unattested east pair'), 'technical gate rejects an unattested pair'); }
  { const m = maps(); for (const c of m[0].ports.W) m[0].blocks[c] = tree;
    check(G.gameplay(kb, fx.secondary, m, fx.seams).issues.some(x => x.rule === 'opening does not reach opening'), 'gameplay gate rejects a closed opening'); }
  { const m = maps(), c = m[0].ports.W[1] + 2; m[0].blocks[c] = 1 | (1 << 10);
    check(G.gameplay(kb, fx.secondary, m, fx.seams).issues.some(x => x.rule === 'an invisible wall'), 'gameplay gate rejects blocked grass, an invisible wall'); }
  { const m = maps(), open = new Set(m[0].ports.E.map(c => (c/N) | 0)); let y = 2; while (open.has(y)) y++;
    m[1].blocks[y*N] = m[1].blocks[m[1].ports.W[1]];
    check(G.gameplay(kb, fx.secondary, m, fx.seams).issues.some(x => x.rule === 'seam open outside the agreed openings'), 'gameplay gate rejects a seam opened outside its ports'); }
}

// openings agree across the seam, or the pair is rejected before any tile is chosen
{
  const fx3 = clone(fx); fx3.squares[1].ports.W = fx3.squares[0].ports.E - 2;
  const r = S.solvePair(R, fx3);
  check(!r.ok && /seam openings disagree/.test(r.reject), 'disagreeing seam openings are rejected, not repaired');
}

// the retry ladder ends in a reported reject, never a repaired map
{
  const ladder = [{ name:'impossible', seed:0, stamps:false, templates:false, plain:true }];
  const R2 = S.loadRules({ ...rulesJson, states:rulesJson.states.map(s => ({ ...s, free:s.free && !s.walk })) });   // no walkable state left
  const r = S.solvePair(R2, fx, { ladder });
  check(!r.ok && /retry ladder failed/.test(r.reject) && r.log.filter(l => !/solved again$/.test(l)).length === 1, `an unsolvable square is rejected with the reason (${r.reject})`);
}

// X4: whole regions. Seam lines (every seam on a boundary as one block) for 2×2 and 3×3, gates on the region grid
{
  const { REGIONS } = require('./makeFixture.js');
  for (const name of ['grass2x2', 'grass3x3']){
    const fxR = load(path.join(__dirname, 'fixtures', `${name}.json`));
    check(JSON.stringify(REGIONS[name]()) === JSON.stringify(fxR), `${name} fixture equals a fresh makeFixture (legacy planner unchanged)`);
    const r = runPair(fxR, { kb, atlas, rules:R });
    check(r.ok && r.gates.technical.pass, `${name} solves with zero illegal pairs (rung "${r.step}", ${r.ms} ms, ${r.ok ? r.gates.technical.pairsChecked : 0} pairs)`);
    check(r.ok && r.gates.gameplay.pass && r.gates.gameplay.seamOpenings > 0,
      `${name}: every port reaches every other across the seams (${r.ok ? r.gates.gameplay.openings : 0} ports, ${r.ok ? r.gates.gameplay.seamOpenings : 0} on seams)`);
    if (name === 'grass3x3' && r.ok){
      // the committed X4 package is this solve, tile for tile (tools/export/solvedRegion.py)
      const pkgDir = path.join(ROOT, 'tests', 'fixtures', 'grass3x3-package'), pkg = load(path.join(pkgDir, 'forge_package.json'));
      let same = pkg.maps.length === r.squares.length;
      r.squares.forEach((q, i) => {
        const m = load(path.join(pkgDir, 'maps', `Grass3x3_${q.x}_${q.y}.json`)).blocks, N = q.w;
        for (let c = 0; c < N*N && same; c++){ const y = (c/N) | 0, x = c % N;
          if ((m.metatile[y][x] | (m.collision[y][x] << 10) | (m.elevation[y][x] << 12)) !== q.blocks[c]) same = false; }
      });
      check(same, 'tests/fixtures/grass3x3-package holds this solve (regenerate: runPair.js + tools/export/solvedRegion.py)');
      // a south seam opened outside its ports is caught
      const N = fxR.N, maps = r.squares.map(q => ({ blocks:q.blocks.slice(), w:N, h:N, ports:q.openings, x:q.x, y:q.y }));
      const sm = fxR.seams.find(z => z.side === 'S'), open = new Set((maps[sm.a].ports.S || []).map(c => c % N));
      let x = 2; while (open.has(x)) x++;
      const walk = maps[sm.b].blocks[(maps[sm.b].ports.N || maps[sm.b].ports.W || [N + 1])[1]];
      maps[sm.b].blocks[x] = walk;
      check(G.gameplay(kb, fxR.secondary, maps, fxR.seams).issues.some(z => z.rule === 'seam open outside the agreed openings'), 'gameplay gate rejects a south seam opened outside its ports');
    }
  }
  // the road is one piece: every dirt tile of a region joins every other, turns and seams included, over 6 seeds
  for (const name of ['grass2x2', 'grass3x3']){
    const road = new Set([rulesJson.road.fill, ...Object.values(rulesJson.road.corners).map(i => rulesJson.states[i].id)]);
    const parts = [], crooks = []; let thin = 0;
    for (let k = 0; k < 6; k++){
      const fxR = load(path.join(__dirname, 'fixtures', `${name}.json`)), N = fxR.N; fxR.seed += k;
      const topo = fxR.squares.map((sq, i) => S.chisel(sq, fxR, S.hash32(fxR.seed, i, 0x70))); S.agreeRoads(fxR, topo);
      const left = new Set(); let crook = 0;
      topo.forEach((t, i) => { for (const c of t.road) left.add(`${fxR.squares[i].x*N + c % N},${fxR.squares[i].y*N + ((c/N) | 0)}`); });
      const all = new Set(left), at = (x, y) => all.has(`${x},${y}`);
      for (const key of all){ const [x, y] = key.split(',').map(Number);
        if ((!at(x - 1, y) && !at(x + 1, y)) || (!at(x, y - 1) && !at(x, y + 1))) thin++;
        for (const dx of [-1, 1]) for (const dy of [-1, 1]) if (at(x + dx, y) && at(x, y + dy) && !at(x + dx, y + dy)) crook++; }
      let n = 0;
      while (left.size){ n++; const q = [left.values().next().value]; left.delete(q[0]);
        while (q.length){ const [x, y] = q.pop().split(',').map(Number);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const o = `${x + dx},${y + dy}`; if (left.delete(o)) q.push(o); } } }
      parts.push(n); crooks.push(crook);
    }
    check(parts.every(n => n === 1) && crooks.every(n => n > 0) && thin === 0, `${name}: the road is one joined piece that turns (pieces ${parts.join(' ')}; crooks ${crooks.join(' ')})`);
  }
  // O7: the region's outer edge and its four-square corners are solved against the border block the game draws there
  {
    const fxR = load(path.join(__dirname, 'fixtures', 'grass3x3.json')), N = fxR.N, r = runPair(fxR, { kb, atlas, rules:R });
    const K = G.kbIndex(kb, fxR.secondary), id = (q, x, y) => q.blocks[y*N + x] & 0x3ff, edge = (x, y) => fxR.border[y % 2][x % 2];
    let bad = 0, off = 0, corners = 0;
    if (r.ok) for (const q of r.squares){
      for (let k = 0; k < N; k++){
        if (q.x === 0 && !K.pairs.east.has(edge(1, k)*1024 + id(q, 0, k))) bad++;
        if (q.x === 2 && !K.pairs.east.has(id(q, N - 1, k)*1024 + edge(0, k))) bad++;
        if (q.y === 0 && !K.pairs.south.has(edge(k, 1)*1024 + id(q, k, 0))) bad++;
        if (q.y === 2 && !K.pairs.south.has(id(q, k, N - 1)*1024 + edge(k, 0))) bad++;
      }
      const { patch } = S.scenery(R, fxR, r.squares.indexOf(q)); corners += patch.size;
      for (const [c, s] of patch) if (!q.reserved[c] && (q.blocks[c] & 0x3ff) !== R.states[s].id) off++;   // a trail may clip a patch
    }
    check(r.ok && bad === 0, `grass3x3: every outer edge cell meets the border block legally (${bad} illegal)`);
    check(r.ok && corners === 16*36 && off === 0, `grass3x3: the four-square corners hold the border's own trees (${corners} cells, ${off} off)`);
    let msg = ''; try { S.scenery(R, { ...fxR, border:[[1, 1], [1, 1]] }, 0); } catch (e){ msg = e.message; }
    check(/not a blocking field state/.test(msg), `a border the player could walk on is refused (${msg})`);
  }
  // a boundary joined only in part gives a block for the joined run
  { const fxR = load(path.join(__dirname, 'fixtures', 'grass2x2.json')), bad = clone(fxR); bad.seams = bad.seams.filter(z => !(z.side === 'S' && z.a === 1));
    const names = S.seamBlocks(bad).map(b => `${b.name} ${b.W}x${b.H}`).join(', ');
    check(S.seamBlocks(bad).length === 2 && /y 0\/1 36x28/.test(names), `a boundary joined only in part gives a block for the joined run (${names})`); }
}

if (failures.length){ console.log(`\n${failures.length} failed`); process.exit(1); }
console.log('\nall passed');
