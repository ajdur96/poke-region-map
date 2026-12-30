// O8a tests: forest, rivers and bridges (Node, picked up by the node-tests CI job).
// Usage: node overworld/solver/testWoods.js
'use strict';
const fs = require('fs'), path = require('path');
const S = require('./solver.js'), G = require('./gates.js'), W = require('./water.js'), P = require('./plan.js');
const { loadKb } = require('./loadKb.js');
const { REGIONS, makeWoodsFixture } = require('./makeFixture.js'), { runPair } = require('./runPair.js');

const ROOT = path.join(__dirname, '..', '..'), load = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const kb = loadKb(), atlas = load(path.join(ROOT, 'overworld', 'featureAtlas.json'));
const approved = load(path.join(ROOT, 'overworld', 'approvedPairs.json')), rulesJson = load(path.join(__dirname, 'rules-rustboro.json'));
const R = S.loadRules(rulesJson), fx = load(path.join(__dirname, 'fixtures', 'woods3x3.json')), N = fx.N;
const failures = [], check = (cond, msg) => { if (!cond) failures.push(msg); console.log((cond ? 'PASS ' : 'FAIL ') + msg); };
const clone = o => JSON.parse(JSON.stringify(o));

check(JSON.stringify(REGIONS.woods3x3()) === JSON.stringify(fx), 'woods3x3 fixture equals a fresh makeFixture');
{
  let bad = 0;
  for (const [d, list] of [['east', rulesJson.east], ['south', rulesJson.south]]){ const own = {}, of = s => own[s] = own[s] || G.kbIndex(kb, s, approved), st = rulesJson.states;     // a landmark's tiles carry their own tileset
    for (const [a, b] of list){ const sec = st[a].sec || st[b].sec, p = st[a].id*1024 + st[b].id; if (![sec || 'rustboro', ...(sec ? [] : [rulesJson.raised.secondary, rulesJson.sheer.secondary, rulesJson.deck.secondary])].some(t => of(t).pairs[d].has(p))) bad++; } }      // two General tiles may also meet beside a raised bridge , a sheer cliff or the Cycling Road
  check(bad === 0, 'every rule pair is attested in the O4 KB or listed in approvedPairs.json');
  let vanilla = 0;
  for (const set of approved.sets) for (const K of [G.kbIndex(kb, set.secondary === 'general' ? 'rustboro' : set.secondary)]) for (const d of ['east', 'south']) for (const [a, b] of set[d]) if (K.pairs[d].has(a*1024 + b)) vanilla++;
  check(vanilla === 0, 'approvedPairs.json lists only pairs vanilla lacks');
}

const r = runPair(fx, { kb, atlas, approved, rules:R });
check(r.ok && r.gates.technical.pass && r.gates.gameplay.pass, `woods3x3 solves, zero illegal pairs, every port reached (${r.ms} ms)`);
check(!runPair(fx, { kb, atlas, approved:{ sets:[] }, rules:R }).ok, 'without the approved pairs the technical gate rejects it');
{
  const deck = new Set([836, 844, 862, 863, 864, 865, 846, 847, 848, 849]), shade = new Set([845, 866, 867]), beh = id => (id < 512 ? kb.tilesets.general[id] : kb.tilesets.rustboro[id - 512]).behaviour;
  const world = (x, y) => { const q = r.squares.find(s => s.x === ((x/N) | 0) && s.y === ((y/N) | 0)); return q ? q.blocks[(y % N)*N + x % N] : null; };
  let decks = 0, afloat = 0, thin = 0;
  const water = (x, y) => { const b = world(x, y); return b !== null && (/POND/.test(beh(b & 0x3ff)) || deck.has(b & 0x3ff) || shade.has(b & 0x3ff)); };
  for (let y = 0; y < 3*N; y++) for (let x = 0; x < 3*N; x++){ const b = world(x, y), id = b & 0x3ff;
    if (deck.has(id)){ decks++; if ((b >> 12) !== 3 || ((b >> 10) & 3)) afloat++; }
    if (water(x, y) && ((!water(x - 1, y) && !water(x + 1, y)) || (!water(x, y - 1) && !water(x, y + 1)))) thin++; }
  check(decks > 0 && afloat === 0, `bridges can be walked on, at ground level (${decks} planks)`);
  check(thin === 0, 'no water is one tile wide');
  // an east–west bridge ends on both banks with its own end tiles, and its shadow runs the whole width of the water
  let rows = 0, wrong = 0;
  for (let y = 0; y < 3*N; y++) for (let x = 0; x < 3*N; x++){ if ((world(x, y) & 0x3ff) !== 862) continue; rows++;
    let w = 1; while ((world(x + w, y) & 0x3ff) === 836) w++;
    const row = (dy, a, m, b) => Array.from({ length:w + 1 }, (_, k) => world(x + k, y + dy) & 0x3ff).join() === [a, ...Array(w - 1).fill(m), b].join();
    if (!row(0, 862, 836, 863) || !row(1, 864, 844, 865) || !row(2, 866, 845, 867) || water(x - 1, y) || water(x + w + 1, y)) wrong++; }
  check(rows > 0 && wrong === 0, `east–west bridges end on both banks, shadow included (${rows})`);
  // the dirt road runs right up to the planks of its bridges; trail bridges stay on grass
  const dirt = new Set(rulesJson.pathArt); let met = 0, gap = 0;
  for (const [i, q] of fx.squares.entries()) for (const c of q.crossings){ if (!c.cells.every(k => q.path.includes(k))) continue;
    const mid = c.cells[c.cells.length >> 1], lane = v => Math.min(N - 5, Math.max(2, v*4)), ox = q.x*N, oy = q.y*N, at = k => c.dir === 'NS' ? [ox + lane(mid % 9), oy + k] : [ox + k, oy + lane((mid/9) | 0)];
    const plank = k => deck.has(world(...at(k)) & 0x3ff); let a = (c.dir === 'NS' ? (mid/9) | 0 : mid % 9)*4, b = a; while (plank(a - 1)) a--; while (plank(b + 1)) b++;
    for (const k of [a - 1, b + 1]) if (dirt.has(world(...at(k)) & 0x3ff)) met++; else gap++; }
  check(met + gap > 0, `road bridges start on dirt or on grass (${met} ends on dirt, ${gap} on grass)`);
  // forest cells are mostly trees, meadow cells mostly not
  const share = m => { let n = 0, t = 0; r.squares.forEach((q, i) => q.blocks.forEach((b, c) => { if (+fx.squares[i].mass[(((c/N) | 0)/4 | 0)*9 + ((c % N)/4 | 0)] !== m) return; n++; if ((b >> 10) & 3) t++; })); return t/n; };
  check(share(1) > share(0) + 0.1, `forest is denser than meadow (trees ${(100*share(1)).toFixed(0)}% and ${(100*share(0)).toFixed(0)}%)`);
  // bridge squares carry the Rustboro set, and so does every neighbour that would draw a plank over the seam
  check(r.squares.every(q => q.secondary === 'rustboro' || !q.blocks.some(b => (b & 0x3ff) >= 512)), 'only squares with the Rustboro set hold its tiles');
}
{ // open ground: every square lets the player reach a share of its land and all of its tall grass
  const g = r.gates.gameplay.ground, sum = k => g.reduce((a, q) => a + q[k], 0);
  check(g.every(q => q.reached >= G.MIN_REACHED*q.land), `every square opens up (least ${(100*Math.min(...g.map(q => q.reached/q.land))).toFixed(0)}% of its land reached)`);
  check(sum('tall') > 0 && sum('tall') === sum('tallReached'), `all tall grass is reachable (${sum('tall')} tiles)`);
  check(sum('reached') > 0.97*sum('walkable'), `little open ground is cut off (${sum('walkable') - sum('reached')} of ${sum('walkable')} tiles)`);
  // the gate catches both faults: fence a square off, and tall grass behind the fence
  const maps = r.squares.map(q => ({ blocks:q.blocks.slice(), w:N, h:N, ports:q.openings, x:q.x, y:q.y, sec:q.secondary, planned:true }));
  const m = maps[2]; for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) if (r.squares[2].reserved[y*N + x] === 0 && (x % 6 === 0 || y % 6 === 0)) m.blocks[y*N + x] |= 1 << 10;
  for (let y = 7; y < N - 7; y++) for (let x = 7; x < N - 7; x++) if (r.squares[2].reserved[y*N + x] === 0 && x % 6 && y % 6) m.blocks[y*N + x] = 13 | (3 << 12);
  const rules = G.gameplay(kb, 'rustboro', maps, fx.seams).issues.map(i => i.rule);
  check(rules.includes('tall grass out of reach') && rules.includes('too little of the square can be reached'), 'gate rejects a square closed off, and tall grass out of reach');
}
{ // the gate catches a Rustboro tile in the strip a Petalburg neighbour draws
  const maps = r.squares.map((q, i) => ({ blocks:q.blocks.slice(), w:N, h:N, ports:q.openings, x:q.x, y:q.y, sec:i ? 'petalburg' : 'rustboro' }));
  maps[0].blocks[5*N + N - 3] = 846 | (3 << 12);
  check(G.technical(kb, 'rustboro', maps, fx.seams, approved).issues.some(i => /another tileset/.test(i.rule)), 'gate rejects a secondary tile that a neighbour with another tileset draws');
}
{ // a variety: over many squares about half of the roads' bridges have dirt up to the planks
  let dirt = 0, all = 0;
  for (let s = 5201; s <= 5230; s++){ const f = makeWoodsFixture('w', s), L = W.layWater(R, f);
    f.squares.forEach((q, i) => { const roads = q.crossings.filter(c => c.cells.every(k => q.path.includes(k))); if (roads.length !== 1) return;
      all++; if (S.chisel(q, f, S.hash32(s, i, 0x70), W.squareWater(L, f, q, R)).bridged.size) dirt++; }); }
  check(all > 20 && dirt/all > 0.25 && dirt/all < 0.75, `dirt runs up to some road bridges and not others (${dirt} of ${all})`);
}
{ // more plans: every seed either solves cleanly or is refused with a reason
  const out = [];
  for (let s = 5110; s < 5116; s++){ const q = runPair(makeWoodsFixture('w', s), { kb, atlas, approved, rules:R }); out.push(q.ok); }
  check(out.every(Boolean), `six more seeds solve (${out.filter(Boolean).length} of ${out.length})`);
}
{ // plan rules
  const q = { x:0, y:0, ports:{ W:4, E:4 }, path:[36, 37, 38, 39, 40, 41, 42, 43, 44], trail:[], junction:null, cells:[] };
  const mass = Array(81).fill(0); for (let y = 0; y < 9; y++) mass[y*9 + 4] = 4;
  const a = P.crossWater(q, mass, 9); check(a.crossings.length === 1 && a.crossings[0].dir === 'EW' && a.crossings[0].cells.length === 1, 'a river across the square gets one bridge');
  for (let y = 0; y < 9; y++) for (let x = 3; x < 6; x++) mass[y*9 + x] = 4;
  let msg = ''; try { P.crossWater(q, mass, 9); } catch (e){ msg = e.message; }
  check(/no way/.test(msg), `water too wide for a bridge is refused, not patched (${msg})`);
  const b = P.crossWater(q, mass, 9, q.ports, true);
  check(b.crossings.length === 0 && b.swim.length === 2 && b.landings.length === 2 && [...b.path, ...b.trail].every(c => mass[c] !== 4), 'with Surf allowed it is swum straight across, a shore on either side');
  const bad = clone(fx); bad.squares[4].water = bad.squares[4].water.split('').map((v, c) => c === 40 ? '1' : c === 50 ? '1' : v).join('');
  const L = W.layWater(R, bad); check(L.why === null || /shape|line up/.test(L.why), 'an odd water plan is laid legally or refused with the reason');
}
{ // the committed package is this solve
  const dir = path.join(ROOT, 'tests', 'fixtures', 'woods3x3-package', 'maps'); let same = true;
  for (const q of r.squares){ const m = load(path.join(dir, `Woods3x3_${q.x}_${q.y}.json`)), b = m.blocks;
    if (m.layout.secondary_tileset.toLowerCase() !== `gtileset_${q.secondary}`) same = false;
    q.blocks.forEach((v, c) => { const y = (c/N) | 0, x = c % N; if ((b.metatile[y][x] | (b.collision[y][x] << 10) | (b.elevation[y][x] << 12)) !== v) same = false; }); }
  check(same, 'tests/fixtures/woods3x3-package holds this solve (regenerate: runPair.js + tools/export/solvedRegion.py)');
}
if (failures.length){ console.log(`\n${failures.length} failed`); process.exit(1); }
console.log('\nall passed');
