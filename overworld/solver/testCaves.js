// D4 tests: the floors behind the doors of caves, sea caves and mines (Node, node-tests CI job).
// Usage: node overworld/solver/testCaves.js
'use strict';
const fs = require('fs'), path = require('path');
const G = require('./gates.js'), Cave = require('./cave.js'), I = require('./interiors.js');
const { loadKb } = require('./loadKb.js');

const ROOT = path.join(__dirname, '..', '..'), load = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const kb = loadKb(), rules = load(path.join(__dirname, 'rules-cave.json')), styles = load(path.join(ROOT, 'overworld', 'dungeonStyles.json')), SEEDS = 12, P15 = require('./puzzles.js').BREAKABLE;
const approved = load(path.join(ROOT, 'overworld', 'approvedPairs.json'));
const failures = [], check = (cond, msg) => { if (!cond) failures.push(msg); console.log((cond ? 'PASS ' : 'FAIL ') + msg); };

// every pair a look may use is one Emerald shows
for (const [name, L] of Object.entries(rules.looks)){ const K = G.kbIndex(kb, L.secondary, L.sets ? approved : null); check(['east', 'south'].every(d => L[d].every(([a, b]) => K.pairs[d].has(a*1024 + b))), `${name}: every pair is Emerald's own${L.sets ? ' or approved' : ''} (${L.east.length + L.south.length})`); }

const asks = (style, f, k) => { const v = ((style.moods || {})[f.mood] || {}).bridges ?? style.bridges; return Array.isArray(v) ? v[k] : v; };      // a floor's own character goes before its kind's numbers
const squares = (kind, look, n = SEEDS) => Array.from({ length:n }, (_, x) => ({ x, y:0, landmark:{ kind, look, door:[9, 9] } }));
const KINDS = Object.entries(styles.kinds).filter(([kind]) => !['ice-cave', 'volcanic', 'deep-forest', 'ruins', 'desert-ruins', 'cemetery', 'sewer', 'power-plant', 'swamp', 'mansion', 'tower', 'wreck', 'trick-house', 'dive-spot', 'landfill'].includes(kind));          // those have tests of their own: testIce.js, testForest.js, testRuins.js, testGraves.js, testSewer.js, testHalls.js, testSwamp.js, testMansion.js, testPillar.js, testWreck.js, testTrick.js, testDive.js, testDump.js
for (const [kind, style] of KINDS) for (const goes of ['down', 'up']){
  const list = I.interiors(squares(kind, goes === 'up' ? 'mountain' : 'pit'), rules, styles, 4242), g = G.inside(kb, list, approved), floors = list.flatMap(l => l.floors), open = k => { const v = list.map(l => l.floors[k].blocks.filter(b => !((b >> 10) & 3)).length).sort((a, b) => a - b); return v[v.length >> 1]; };
  check(g.pass, `${SEEDS} of kind ${kind} that go ${goes}: zero illegal pairs, every way, bridge and open tile reached (${g.pairsChecked} pairs)${g.pass ? '' : ' ' + JSON.stringify(g.issues.slice(0, 4))}`);
  check(new Set(floors.map(f => f.blocks.join())).size === floors.length, `${kind}, ${goes}: ${floors.length} floors, no two alike; tiles to walk on, by floor: ${[0, 1, 2].map(open).join(', ')}`);
  check(list.every(l => l.floors.map(f => f.name).join() === (goes === 'up' ? '1F,2F,3F,Peak' : '1F,B1F,B2F')), `${kind}, ${goes}: floors named as in the encounter tables`);
  check(list.every(l => l.floors.slice(0, 3).every((f, k) => !rules.looks[l.look].bridge || (f.bridges || []).length === asks(style, f, k))), `${kind}, ${goes}: as many bridges as its style asks`);
  check(style.looks.every(look => list.some(l => l.look === look)), `${kind}, ${goes}: takes its looks in turn (${style.looks.join(', ')})`);
}
{ // the way on is far from the way in, and the same seed gives the same cave
  const L = rules.looks.granite, a = Cave.floors(L, styles.kinds.cave, 'down', 5), b = Cave.floors(L, styles.kinds.cave, 'down', 5);
  check(JSON.stringify(a) === JSON.stringify(b), 'the same seed draws the same cave');
  check(a.every((f, k) => f.steps >= styles.kinds.cave.ladderSteps[k]), `the way on lies far from the way in (${a.map(f => f.steps).join(', ')} steps)`);
}
{ // where the way on is a surfer's, it lies in the first lake's alcove, and only there
  const all = KINDS.flatMap(([kind, style]) => I.interiors(squares(kind, 'pit'), rules, { kinds:{ [kind]:{ ...style, surfWays:1 } } }, 7)).flatMap(l => l.floors);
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
{ // each floor of a cave has a character of its own; nooks behind rocks and boulders, each puzzle played through
  const P = require('./puzzles.js'), caves = [...I.interiors(squares('cave', 'pit', 8), rules, styles, 21), ...I.interiors(squares('cave', 'mountain', 6), rules, styles, 22)], floors = caves.flatMap(l => l.floors.slice(0, 3)), by = v => floors.filter(f => (f.nooks || []).some(n => n.by === v)).length;
  check(caves.every(l => new Set(l.floors.slice(0, 3).map(f => f.mood)).size === 3) && new Set(floors.map(f => f.mood)).size === Object.keys(styles.kinds.cave.moods).length, `cave: three characters in each, ${Object.keys(styles.kinds.cave.moods).join(', ')} in all`);
  check(by('smash') >= floors.length/2 && caves.filter(l => l.floors.some(f => (f.nooks || []).some(n => n.by === 'strength'))).length >= caves.length/2, `Rock Smash on ${by('smash')} and Strength on ${by('strength')} of ${floors.length} floors, a boulder puzzle in at least half the caves`);
  check(floors.flatMap(f => (f.nooks || []).filter(n => n.by === 'strength')).every(n => n.pushes >= 3), 'no boulder puzzle takes fewer than three pushes');
  check(caves.some(l => l.floors.some(f => f.fog)) && caves.every(l => l.floors.every((f, k) => !f.fog || k === 2)) && !caves.every(l => l.floors[2].fog), 'fog in some caves, on the floor furthest in');
  // boulders in a passage two tiles wide, an open room before it and one behind
  const grid = rows => { const w = rows[0].length, on = new Set(), b = []; let from, goal; rows.forEach((r, y) => [...r].forEach((ch, x) => { const c = y*w + x; if (ch !== '#') on.add(c); if (ch === 'o') b.push(c); if (ch === '@') from = c; if (ch === '*') goal = c; })); return P.play(on, w, from, goal, b); };
  check(grid(['#######', '#.@...#', '###o###', '###.###', '#.....#', '#*....#', '#######']).pushes === 3, 'play: a boulder pushed down a passage and on into the room, three pushes');
  check(grid(['#######', '#.@...#', '###o###', '###.###', '###*###', '#######']) === null, 'play: one that can only jam the passage is no puzzle');
  // the gate: a rock on the only way, one beside a ladder, and a nook that is open
  const [l] = I.interiors(squares('cave', 'pit', 1), rules, styles, 21), told = change => { const c = JSON.parse(JSON.stringify(l)); change(c.floors.find(f => f.nooks), c.floors[0]); return G.inside(kb, [c], approved).issues.map(i => i.rule).join(); };
  check(/not shut off/.test(told(f => { f.objects = f.objects.slice(0, 1); })), 'gate: a nook left open is caught');
  check(/shut off by/.test(told(f => { f.nooks = []; })), 'gate: ground behind rocks that is no nook is caught');
  check(/none can stand/.test(told((f, one) => { one.objects = [{ kind:'rock', x:one.ways.on[0] + 1, y:one.ways.on[1] }]; one.nooks = []; })), 'gate: a rock beside a ladder is caught');
}
{ // a second door behind a breakable rock or a pond: one floor of the cave asks for the same move, and no other does by a rock
  const run = (behind, n = 10) => I.interiors(Array.from({ length:n }, (_, x) => [{ x, y:0, landmark:{ kind:'cave', look:'pit', door:[9, 9], exit:[x, 1] } }, { x, y:1, landmark:{ kind:'cave', look:'townSmash', door:[9, 9], exitOf:[x, 0], behind } }]).flat(), rules, styles, 61), bars = f => (f.objects || []).filter(o => o.way).length;
  const smash = run('smash'), surf = run('surf');
  check(G.inside(kb, smash, approved).pass && smash.every(l => l.floors.filter(bars).length === 1), `Rock Smash: ${smash.length} caves with rocks right across the way on, on one floor each`);
  check(G.inside(kb, surf, approved).pass && surf.every(l => l.floors.filter(f => f.surfWay).length === 1 && !l.floors.some(bars)), `Surf: ${surf.length} caves with the way on across a lake, on one floor each`);
  const c = JSON.parse(JSON.stringify(smash.slice(0, 1))); for (const f of c[0].floors) if (bars(f)) f.objects = f.objects.filter(o => !o.way); check(/no floor that asks/.test(G.inside(kb, c, approved).issues.map(i => i.rule).join()), 'gate: a cave that asks for nothing behind such a door is caught');
}
{ // a mine is a pit: in on high ground, stairs down, the way on below; rocks lie about for Rock Smash
  const mines = I.interiors(squares('mine', 'pit', 10), rules, styles, 33).flatMap(l => l.floors), stairs = new Set([].concat(rules.looks.gems.stairs)), id = (f, x, y) => f.blocks[y*f.w + x] & 0x3ff;
  const level = (f, [x, y]) => { const w = f.w, open = c => !((f.blocks[c] >> 10) & 3) && !stairs.has(f.blocks[c] & 0x3ff), s = new Set([y*w + x]); for (const c of s) for (const d of [1, -1, w, -w]) if (open(c + d)) s.add(c + d); return s; };
  check(mines.every(f => { const s = level(f, f.ways.out || f.ways.back), on = f.ways.on || f.ways.end; return s.size > 40 && !s.has(on[1]*f.w + on[0]); }), `mine: on all ${mines.length} floors the player comes in on a landing and takes stairs down to the way on`);
  check(mines.every(f => { const n = (f.objects || []).filter(o => o.kind === 'rock').length; return n >= 10 && n <= P15; }), 'mine: 10 to 15 breakable rocks on every floor');
}
{ // a pool to dive in on a sea cave's deepest floor, the seabed under it, and a chamber with no other way in
  const seas = I.interiors(squares('sea-cave', 'pit', 12), rules, styles, 77), own = G.kbIndex(kb, 'underwater', null), under = l => l.seabed.blocks.filter(b => !((b >> 10) & 3)).length;
  check(['east', 'south'].every(d => rules.seabed[d].every(([a, b]) => own.pairs[d].has(a*1024 + b))), 'seabed: every pair is Emerald\'s own');
  check(G.inside(kb, seas, approved).pass && seas.every(l => l.seabed && l.seabed.floor === 2 && l.floors.every((f, k) => !!f.dive === (k === 2))), `${seas.length} sea caves with a seabed under the deepest floor, ${Math.min(...seas.map(under))} to ${Math.max(...seas.map(under))} tiles to swim`);
  check(!I.interiors(squares('cave', 'pit', 2), rules, styles, 77).some(l => l.seabed || l.floors.some(f => f.dive)), 'no other kind has one');
  const told = change => { const c = JSON.parse(JSON.stringify(seas[0])); change(c.floors[2], c.seabed); return G.inside(kb, [c], approved).issues.map(i => i.rule).join(); }, sand = f => f.blocks.findIndex(b => (b & 0x3ff) === rules.seabed.dark);
  check(/comes up where/.test(told((f, b) => { b.blocks[sand(b)] = rules.seabed.light | (3 << 12); })), 'gate: a place to come up under solid rock is caught');
  check(/chamber|nobody can surf/.test(told((f, b) => { const [x0, y0] = f.dive.to; for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (x < x0 - 1 || x > f.dive.to[2] + 1 || y < y0 - 1 || y > f.dive.to[3] + 1) continue; else if (x === x0 - 1 || x === f.dive.to[2] + 1 || y === y0 - 1 || y === f.dive.to[3] + 1) b.blocks[y*b.w + x] |= 1 << 10; })), 'gate: a chamber cut off under water is caught');
  check(/without its seabed/.test(told(f => { delete f.dive; })), 'gate: a seabed without its pool is caught');
}
{ // the open peak of a cave that goes up: only pairs Emerald shows, terraces and tall grass, reached by the cave mouth
  const { summit, STYLES } = require('./summit.js'), list = I.interiors(squares('cave', 'mountain', 30), rules, styles, 99), peaks = list.map(l => l.floors[3]), has = (f, ...ids) => f.blocks.some(b => ids.includes(b & 0x3ff)), own = G.kbIndex(kb, 'facility', null);
  check(['east', 'south'].every(d => rules.peak[d].every(([a, b]) => own.pairs[d].has(a*1024 + b))), 'peak: every pair is Emerald\'s own');
  check(G.inside(kb, list, approved).pass && peaks.every(f => f.outdoor && f.secondary === 'facility' && has(f, rules.peak.tall) && has(f, ...rules.peak.stairs) && has(f, rules.peak.sky)), `${peaks.length} peaks, all ground reached; ${Math.min(...peaks.map(f => f.w*f.h))} to ${Math.max(...peaks.map(f => f.w*f.h))} tiles`);
  check(Object.keys(STYLES).every(k => { const all = Array.from({ length:12 }, (_, i) => summit(rules.peak, 131*i + 7, k)); return all.every(Boolean) && new Set(all.map(p => p.cells.join())).size === 12; }), `peak: ${Object.keys(STYLES).join(', ')}, 12 of each, no two alike`);
  const tops = peaks.map(f => { const w = f.w, open = c => !((f.blocks[c] >> 10) & 3), seen = new Set([f.ways.end[1]*w + f.ways.end[0]]); for (const c of seen) for (const d of [1, -1, w, -w]) if (open(c + d) && !rules.peak.stairs.includes(f.blocks[c + d] & 0x3ff)) seen.add(c + d); return seen.size; });
  check(peaks.some(f => f.ledges) && Math.max(...tops) <= 60, `precarious: a top of ${Math.min(...tops)} to ${Math.max(...tops)} tiles; ledges on some`);
  const cold = (t, below = 0) => I.interiors(squares('cave', 'mountain', 1).map(q => ({ ...q, landmark:{ ...q.landmark, peakTemp:t } })), rules, { ...styles, peaks:{ snowBelow:below } }, 99)[0].floors.map(f => !!f.snow).join();
  check(cold(0) === 'false,false,false,true' && cold(0.1) === cold(undefined) && cold(3, 5) === cold(-9) && !cold(0.1).includes('true') && peaks.every(f => !f.snow), 'snow lies on a peak at or below the cutoff in dungeonStyles.json, on no floor inside, and nowhere without a temperature');
  check(peaks.every(f => (f.w + 15)*(f.h + 14) <= 10240 && f.ways.end[1] < f.ways.back[1]), 'every peak fits the engine and rises behind its cave mouth');
}
{ // a second way out, past the deepest floor
  const q = squares('cave', 'pit', 12).flatMap(o => { o.landmark.exit = [o.x, 1]; return [o, { x:o.x, y:1, landmark:{ kind:'cave', look:'mound', door:[9, 9], exitOf:[o.x, 0] } }]; }), list = I.interiors(q, rules, styles, 5);
  check(list.length === 12 && list.every(l => q[l.exit].landmark.exitOf[0] === q[l.square].x) && G.inside(kb, list, approved).pass, 'a way out on the last floor leads to its own square, and that square gets no cave of its own');
  check(list.every(l => l.floors.every((f, k) => !!f.ways.exit === (k === 2))), 'only the last floor has it');
  // inside, every floor leads the way the second door lies outdoors
  for (const [name, dx, dy] of [['north', 0, -3], ['east', 3, 0], ['south', 0, 3], ['west', -3, 0], ['north-east', 2, -2]]){
    const two = [{ x:5, y:5, landmark:{ kind:'cave', look:'mountain', door:[9, 9], exit:[5 + dx, 5 + dy] } }, { x:5 + dx, y:5 + dy, landmark:{ kind:'cave', look:'mound', door:[12, 20], exitOf:[5, 5] } }], ls = [1, 2, 3].map(s => I.interiors(two, rules, styles, s)), u = [36*dx + 3, 36*dy + 11];
    const cos = (a, b) => (a[0]*b[0] + a[1]*b[1])/Math.hypot(...a)/Math.hypot(...b), way = f => { const a = f.ways.out || f.ways.back, b = f.ways.exit || f.ways.on; return [b[0] - a[0], b[1] - a[1]]; };
    check(ls.every(([l]) => { const v = l.floors.slice(0, 3).map(way); return G.inside(kb, [l], approved).pass && v.every(d => cos(d, u) > 0.7) && cos(v.reduce((a, d) => [a[0] + d[0], a[1] + d[1]]), u) > 0.7; }), `a second door to the ${name}: every floor leads ${name}, and so do all three together`);
    if (name === 'north'){ const c = JSON.parse(JSON.stringify(ls[0])); c[0].heading = [-u[0], -u[1]]; check(/leads away/.test(G.inside(kb, c, approved).issues.map(i => i.rule).join()), 'gate: a floor that leads away from its second door is caught'); }
  }
}
{ // which dungeons get one, and where: a road that doubles back, 9 squares long, with a dungeon at its start
  const { secondExits } = require('./exits.js'), road = (kind, y0) => [[0, 0], [1, 0], [2, 0], [3, 0], [3, 1], [2, 1], [1, 1], [0, 1]].map(([x, y], i) => ({ x, y:y + y0, i, ...(i ? {} : { landmark:{ kind } }) }));
  const run = (kind, n, fits = () => true) => { const roads = Array.from({ length:n }, (_, k) => road(kind, 10*k)), of = new Map(roads.flatMap(r => r.map(q => [q, r]))); return secondExits(roads.flat(), q => [of.get(q)[q.i - 1], of.get(q)[q.i + 1]].filter(Boolean), fits); };
  check(run('cave', 18).length === 10 && run('deep-forest', 4).length === 3 && !run('mine', 4).length, 'as many as in Emerald and FireRed: 10 caves in 18, 3 forests in 4, no mine');
  const [e] = run('cave', 2); check(e.to.x === 0 && e.to.y - e.from.y === 1 && e.walk === 7 && e.straight === 1, 'it comes out where the longest way round is saved (7 squares\' walk for 1 across)');
  check(run('cave', 2, q => q.i !== 7)[0].walk === 6, 'or at the next best square where there is no room');
  const straight = Array.from({ length:5 }, (_, x) => ({ x, y:0, ...(x ? {} : { landmark:{ kind:'cave' } }) })); check(!secondExits(straight, q => [straight[q.x - 1], straight[q.x + 1]].filter(Boolean), () => true).length, 'a straight road gets none: nothing to cut short');
  check(!secondExits(Array.from({ length:2 }, (_, x) => ({ x, y:0, ...(x ? {} : { landmark:{ kind:'cave' } }) })), () => [], () => true).length, 'and never where a cave would be the only way');
}
{ // the gate catches its faults
  const [l] = I.interiors(squares('mine', 'pit', 1), rules, styles, 1), copy = f => { const c = JSON.parse(JSON.stringify(l)); f(c.floors[0]); return G.inside(kb, [c], approved).issues.map(i => i.rule).join(); };
  check(/unattested/.test(copy(f => { f.blocks[5*f.w + 5] = 1; })), 'gate: a tile from outdoors is caught');
  check(/way on/.test(copy(f => { for (const d of [-1, 1, -f.w, f.w]) f.blocks[f.ways.on[1]*f.w + f.ways.on[0] + d] |= 1 << 10; })), 'gate: a walled-in ladder is caught');
  const [sea] = I.interiors(squares('sea-cave', 'pit', 1), rules, { kinds:{ 'sea-cave':{ ...styles.kinds['sea-cave'], surfWays:1 } } }, 3); sea.floors[0].surfWay = false;
  check(/way on can't be reached/.test(G.inside(kb, [sea], approved).issues.map(i => i.rule).join()), 'gate: a way on that needs Surf and does not say so is caught');
  check(/walks under/.test(copy(f => { const b = f.bridges[0]; if ('x' in b) for (let y = b.y0; y <= b.y1; y++) for (const x of [b.x - 1, b.x + 2]) f.blocks[y*f.w + x] |= 1 << 10; else for (let x = b.x0; x <= b.x1; x++) for (const y of [b.y - 1, b.y + 2]) f.blocks[y*f.w + x] |= 1 << 10; })), 'gate: a bridge with no way under it is caught');
  check(/edge of a floor/.test(copy(f => { f.blocks[0] = 529 | (3 << 12); })), 'gate: an open edge is caught');
}
{ // the committed package is this solve, its doors and ladders leading to each other
  const fx = load(path.join(__dirname, 'fixtures', 'caves.json')), { runPair } = require('./runPair.js'), r = runPair(fx, { kb }), dir = path.join(ROOT, 'tests', 'fixtures', 'caves-package', 'maps');
  const file = (q, name) => load(path.join(dir, `Caves_${q.x}_${q.y}${name ? `_${name}` : ''}.json`)), byId = new Map(fs.readdirSync(dir).map(f => load(path.join(dir, f))).map(m => [m.map.id, m.map]));
  check(r.interiors.length > 1 && r.interiors.every(i => i.floors.every(f => { const b = file(r.squares[i.square], f.name).blocks; return f.blocks.every((v, c) => b.metatile[(c/f.w) | 0][c % f.w] === (v & 0x3ff)); })), `tests/fixtures/caves-package holds this solve's floors (${r.interiors.length} caves)`);
  const warps = [...byId.values()].flatMap(m => m.warp_events.map((w, i) => ({ m, i, w })));
  const ends = r.interiors.reduce((n, i) => n + 2*i.floors.length + (i.exit === undefined ? 0 : 2), 0);
  check(warps.length === ends && r.interiors.some(i => i.exit !== undefined) && r.interiors.some(i => i.floors[3]) && warps.every(({ m, i, w }) => { const back = byId.get(w.dest_map).warp_events[w.dest_warp_id]; return back && back.dest_map === m.id && +back.dest_warp_id === i; }), `every door and ladder leads back to where it was taken (${warps.length} ends)`);
}
console.log(failures.length ? `${failures.length} failed` : 'all passed'); process.exit(failures.length ? 1 : 0);
