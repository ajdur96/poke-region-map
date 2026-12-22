// O8a tests: rivers that leave the region and the look-only maps behind the edge (Node, picked up by the node-tests CI job).
// Usage: node overworld/solver/testScenery.js
'use strict';
const fs = require('fs'), path = require('path');
const S = require('./solver.js'), G = require('./gates.js'), Beyond = require('./sceneryMaps.js');
const { REGIONS, makeWoodsFixture, RIVERS } = require('./makeFixture.js'), { runPair } = require('./runPair.js');

const ROOT = path.join(__dirname, '..', '..'), load = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const kb = G.withAdded(load(path.join(ROOT, 'overworld', 'metatileKb.json')), load(path.join(ROOT, 'engine', 'bridgeEnds', 'metatiles.json')));
const atlas = load(path.join(ROOT, 'overworld', 'featureAtlas.json')), approved = load(path.join(ROOT, 'overworld', 'approvedPairs.json'));
const R = S.loadRules(load(path.join(__dirname, 'rules-rustboro.json'))), fx = load(path.join(__dirname, 'fixtures', 'rivers3x3.json')), N = fx.N;
const failures = [], check = (cond, msg) => { if (!cond) failures.push(msg); console.log((cond ? 'PASS ' : 'FAIL ') + msg); };
const clone = o => JSON.parse(JSON.stringify(o)), solve = f => runPair(f, { kb, atlas, approved, rules:R });
const wet = b => /POND/.test(kb.tilesets.general[b & 0x3ff] ? kb.tilesets.general[b & 0x3ff].behaviour : '');

check(JSON.stringify(REGIONS.rivers3x3()) === JSON.stringify(fx), 'rivers3x3 fixture equals a fresh makeFixture');
const r = solve(fx);
check(r.ok, `rivers3x3 solves, every pair legal or approved, scenery included (${r.ms} ms)`);
check(r.scenery.map(s => s.square + s.side).join() === '0N,5E,6W,7S', 'one scenery map for each place a river leaves, on all four sides');
check(r.scenery.every(s => s.blocks.every(b => (b >> 10) & 3)), 'every scenery tile blocks');
{ // the river's edge cells carry on straight to the far side of the strip; its ends are the border block
  let bad = 0, ends = 0;
  for (const s of r.scenery){
    const q = r.squares[s.square], ew = s.side === 'E' || s.side === 'W', D = Beyond.DEPTH;
    for (let k = 0; k < N; k++){ const own = wet(q.blocks[Beyond.edgeCell(N, s.side, k)]);
      for (let d = 0; d < D; d++){ const b = s.blocks[ew ? k*s.w + d : d*s.w + k]; if (wet(b) !== own) bad++;
        const x = ew ? d : k, y = ew ? k : d; if ((k < 2 || k > N - 3) && (b & 0x3ff) !== fx.border[y % 2][x % 2]) ends++; } }
  }
  check(bad === 0, 'the river keeps its width to the end of the strip');
  check(ends === 0, 'a strip ends in the border block, so nothing shows where it stops');
}
{ // the gate catches a way in, and a cut river
  const maps = r.squares.map(q => ({ blocks:q.blocks, w:N, h:N, ports:q.openings, x:q.x, y:q.y, sec:q.secondary })), rules = sc => G.technical(kb, 'rustboro', maps, fx.seams, approved, sc).issues.map(i => i.rule);
  const open = clone(r.scenery); open[0].blocks[0] &= 0x3ff;
  const cut = clone(r.scenery); cut[1].blocks = cut[1].blocks.map((b, i) => i % cut[1].w === 0 && wet(b) ? 198 | (1 << 10) : b);
  check(rules(r.scenery).length === 0 && rules(open).includes('scenery tile the player could enter'), 'gate rejects scenery the player could enter');
  check(rules(cut).includes('unattested east pair'), 'gate rejects a river cut off at the edge');
}
{ // a river that cuts a square in two gets a bridge to the far bank
  check(r.gates.gameplay.ground.every(g => g.reached >= G.MIN_REACHED*g.land), 'every square opens up, rivers and all');
  const dry = makeWoodsFixture('w', 7107, { rivers:RIVERS }).squares[5]; check(dry.crossings.length >= 1, 'the river through a side square is bridged');
}
{ // refusals
  const none = clone(fx); delete none.border; const a = solve(none);
  check(!a.ok && /border block/.test(a.reject), `without a border block the region is refused (${a.reject})`);
  const near = makeWoodsFixture('w', 7107, { rivers:[[0, 0, 11, 0]] }), b = solve(near);
  check(!b.ok && /corner/.test(b.reject), `a river out by a square's corner is refused, not patched (${b.reject})`);
}
{ // more plans
  const out = [7103, 7104, 7105, 7108].map(s => solve(makeWoodsFixture('w', s, { rivers:RIVERS })).ok);
  check(out.every(Boolean), `four more seeds solve (${out.filter(Boolean).length} of ${out.length})`);
}
{ // the committed package is this solve
  const dir = path.join(ROOT, 'tests', 'fixtures', 'rivers3x3-package', 'maps'); let same = true;
  const all = [...r.squares.map(q => [`${q.x}_${q.y}`, q]), ...r.scenery.map(s => [`${r.squares[s.square].x}_${r.squares[s.square].y}_${s.side}`, s])];
  for (const [name, q] of all){ const b = load(path.join(dir, `Rivers3x3_${name}.json`)).blocks;
    q.blocks.forEach((v, c) => { const y = (c/q.w) | 0, x = c % q.w; if ((b.metatile[y][x] | (b.collision[y][x] << 10) | (b.elevation[y][x] << 12)) !== v) same = false; }); }
  check(same, 'tests/fixtures/rivers3x3-package holds this solve (regenerate: runPair.js + tools/export/solvedRegion.py)');
}
if (failures.length){ console.log(`\n${failures.length} failed`); process.exit(1); }
console.log('\nall passed');
