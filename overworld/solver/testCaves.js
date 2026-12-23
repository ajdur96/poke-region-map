// D4 tests: the floors behind the doors of caves, sea caves and mines (Node, node-tests CI job).
// Usage: node overworld/solver/testCaves.js
'use strict';
const fs = require('fs'), path = require('path');
const G = require('./gates.js'), Cave = require('./cave.js'), I = require('./interiors.js');
const { loadKb } = require('./loadKb.js');

const ROOT = path.join(__dirname, '..', '..'), load = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const kb = loadKb(), rules = load(path.join(__dirname, 'rules-cave.json')), styles = load(path.join(ROOT, 'overworld', 'dungeonStyles.json')), SEEDS = 12;
const approved = load(path.join(ROOT, 'overworld', 'approvedPairs.json'));
const failures = [], check = (cond, msg) => { if (!cond) failures.push(msg); console.log((cond ? 'PASS ' : 'FAIL ') + msg); };

// every pair a look may use is one Emerald shows
for (const [name, L] of Object.entries(rules.looks)){ const K = G.kbIndex(kb, L.secondary, L.sets ? approved : null); check(['east', 'south'].every(d => L[d].every(([a, b]) => K.pairs[d].has(a*1024 + b))), `${name}: every pair is Emerald's own${L.sets ? ' or approved' : ''} (${L.east.length + L.south.length})`); }

const squares = (kind, look, n = SEEDS) => Array.from({ length:n }, (_, x) => ({ x, y:0, landmark:{ kind, look, door:[9, 9] } }));
for (const [kind, style] of Object.entries(styles.kinds)) for (const goes of ['down', 'up']){
  const list = I.interiors(squares(kind, goes === 'up' ? 'mountain' : 'pit'), rules, styles, 4242), g = G.inside(kb, list, approved), floors = list.flatMap(l => l.floors), open = k => { const v = list.map(l => l.floors[k].blocks.filter(b => !((b >> 10) & 3)).length).sort((a, b) => a - b); return v[v.length >> 1]; };
  check(g.pass, `${SEEDS} of kind ${kind} that go ${goes}: zero illegal pairs, every way, bridge and open tile reached (${g.pairsChecked} pairs)${g.pass ? '' : ' ' + JSON.stringify(g.issues.slice(0, 4))}`);
  check(new Set(floors.map(f => f.blocks.join())).size === floors.length, `${kind}, ${goes}: ${floors.length} floors, no two alike; tiles to walk on, by floor: ${[0, 1, 2].map(open).join(', ')}`);
  check(list.every(l => l.floors.map(f => f.name).join() === (goes === 'up' ? '1F,2F,3F' : '1F,B1F,B2F')), `${kind}, ${goes}: floors named as in the encounter tables`);
  check(list.every(l => l.floors.every((f, k) => !rules.looks[l.look].bridge || (f.bridges || []).length === style.bridges[k])), `${kind}, ${goes}: as many bridges as its style asks`);
  check(style.looks.every(look => list.some(l => l.look === look)), `${kind}, ${goes}: takes its looks in turn (${style.looks.join(', ')})`);
}
{ // the way on is far from the way in, and the same seed gives the same cave
  const L = rules.looks.granite, a = Cave.floors(L, styles.kinds.cave, 'down', 5), b = Cave.floors(L, styles.kinds.cave, 'down', 5);
  check(JSON.stringify(a) === JSON.stringify(b), 'the same seed draws the same cave');
  check(a.every((f, k) => f.steps >= styles.kinds.cave.ladderSteps[k]), `the way on lies far from the way in (${a.map(f => f.steps).join(', ')} steps)`);
}
{ // where the way on is a surfer's, it lies in the first lake's alcove, and only there
  const all = Object.entries(styles.kinds).flatMap(([kind, style]) => I.interiors(squares(kind, 'pit'), rules, { kinds:{ [kind]:{ ...style, surfWays:1 } } }, 7)).flatMap(l => l.floors);
  check(all.every(f => { const [x0, y0, x1, y1] = f.lakes[0].alcove, [x, y] = f.ways.on || f.ways.end; return f.surfWay && x > x0 && x < x1 && y > y0 && y < y1; }), `surfWays 1: the way on of all ${all.length} floors lies across a lake`);
}
{ // beaches and lakes lean on any wall, on several or on none
  for (const [kind, x] of [['sea-cave', { beaches:2, deepPools:1, lakes:0, surfWays:0 }], ['cave', { lakes:1, surfWays:0 }], ['mine', { lakes:1, surfWays:0 }]]){
    const walls = I.interiors(squares(kind, 'pit', 16), rules, { kinds:{ [kind]:{ ...styles.kinds[kind], ...x } } }, 11).flatMap(l => l.floors.flatMap(f => f.lakes.map(l => l.walls))), n = [0, 1, 2, 3].map(k => walls.filter(v => v.length === k).length);
    check(n.every(v => v > 0) && [...'NSWE'].every(d => walls.some(v => v.includes(d))), `${kind}: water against no wall ${n[0]} times, one ${n[1]}, two ${n[2]}, three ${n[3]}; ${[...'NSWE'].map(d => `${d} ${walls.filter(v => v.includes(d)).length}`).join(', ')}`);
  }
}
{ // ledges to jump off to the south, west and east, plenty in a plain cave, some the only way through a passage
  const L = rules.looks.granite, floors = Array.from({ length:8 }, (_, i) => Cave.floors(L, styles.kinds.cave, 'down', 31*i + 9)).flat(), all = floors.flatMap(f => f.ledges), n = d => all.filter(g => g.dir === d).length;
  check(floors.every(f => f.ledges.length >= 3) && all.length >= 5*floors.length && [...'SWE'].every(d => n(d) > 0) && all.some(g => g.across), `cave: ${all.length} ledges on ${floors.length} floors; S ${n('S')}, W ${n('W')}, E ${n('E')}, ${all.filter(g => g.across).length} of them right across a passage`);
  // a pit whose only way out is a ledge jumped into it: rock all round what lies below one
  const [l] = I.interiors(squares('cave', 'pit', 1), rules, { kinds:{ cave:{ ...styles.kinds.cave, surfWays:0 } } }, 1), f = l.floors[0], g = f.ledges.find(g => g.dir === 'S'), c = (g.y + 1)*f.w + g.x;
  for (const d of [-1, 1, f.w]) f.blocks[c + d] |= 1 << 10;
  check(/no way back/.test(G.inside(kb, [l], approved).issues.map(i => i.rule).join()), 'gate: a ledge into a place with no way back is caught');
}
{ // the gate catches its faults
  const [l] = I.interiors(squares('mine', 'pit', 1), rules, styles, 1), copy = f => { const c = JSON.parse(JSON.stringify(l)); f(c.floors[0]); return G.inside(kb, [c], approved).issues.map(i => i.rule).join(); };
  check(/unattested/.test(copy(f => { f.blocks[5*f.w + 5] = 1; })), 'gate: a tile from outdoors is caught');
  check(/way on/.test(copy(f => { for (const d of [-1, 1, -f.w, f.w]) f.blocks[f.ways.on[1]*f.w + f.ways.on[0] + d] |= 1 << 10; })), 'gate: a walled-in ladder is caught');
  const [sea] = I.interiors(squares('sea-cave', 'pit', 1), rules, { kinds:{ 'sea-cave':{ ...styles.kinds['sea-cave'], surfWays:1 } } }, 3); sea.floors[0].surfWay = false;
  check(/way on can't be reached/.test(G.inside(kb, [sea], approved).issues.map(i => i.rule).join()), 'gate: a way on that needs Surf and does not say so is caught');
  check(/walks under/.test(copy(f => { const b = f.bridges[0]; for (let x = b.x0; x <= b.x1; x++) for (const y of [b.y - 1, b.y + 2]) f.blocks[y*f.w + x] |= 1 << 10; })), 'gate: a bridge with no way under it is caught');
  check(/edge of a floor/.test(copy(f => { f.blocks[0] = 529 | (3 << 12); })), 'gate: an open edge is caught');
}
{ // the committed package is this solve, its doors and ladders leading to each other
  const fx = load(path.join(__dirname, 'fixtures', 'caves.json')), { runPair } = require('./runPair.js'), r = runPair(fx, { kb }), dir = path.join(ROOT, 'tests', 'fixtures', 'caves-package', 'maps');
  const file = (q, name) => load(path.join(dir, `Caves_${q.x}_${q.y}${name ? `_${name}` : ''}.json`)), byId = new Map(fs.readdirSync(dir).map(f => load(path.join(dir, f))).map(m => [m.map.id, m.map]));
  check(r.interiors.length > 1 && r.interiors.every(i => i.floors.every(f => { const b = file(r.squares[i.square], f.name).blocks; return f.blocks.every((v, c) => b.metatile[(c/f.w) | 0][c % f.w] === (v & 0x3ff)); })), `tests/fixtures/caves-package holds this solve's floors (${r.interiors.length} caves)`);
  const warps = [...byId.values()].flatMap(m => m.warp_events.map((w, i) => ({ m, i, w })));
  check(warps.length === 2*3*r.interiors.length && warps.every(({ m, i, w }) => { const back = byId.get(w.dest_map).warp_events[w.dest_warp_id]; return back && back.dest_map === m.id && +back.dest_warp_id === i; }), `every door and ladder leads back to where it was taken (${warps.length} ends)`);
}
console.log(failures.length ? `${failures.length} failed` : 'all passed'); process.exit(failures.length ? 1 : 0);
