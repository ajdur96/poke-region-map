// D4 tests: the floors of ice caves (ice.js: rinks to slide over, ice that breaks) and of volcanoes (lava). Node, node-tests CI job.
// Usage: node overworld/solver/testIce.js
'use strict';
const fs = require('fs'), path = require('path');
const G = require('./gates.js'), I = require('./interiors.js'), Ice = require('./ice.js'), { loadKb } = require('./loadKb.js');

const ROOT = path.join(__dirname, '..', '..'), load = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const kb = loadKb(), rules = load(path.join(__dirname, 'rules-cave.json')), styles = load(path.join(ROOT, 'overworld', 'dungeonStyles.json')), approved = load(path.join(ROOT, 'overworld', 'approvedPairs.json'));
const failures = [], check = (cond, msg) => { if (!cond) failures.push(msg); console.log((cond ? 'PASS ' : 'FAIL ') + msg); };
const squares = (kind, look, n) => Array.from({ length:n }, (_, x) => ({ x, y:0, landmark:{ kind, look, door:[9, 9] } })), id = b => b & 0x3ff, SEEDS = 6;
const run = (kind, look) => I.interiors(squares(kind, look, SEEDS), rules, styles, 4242), named = issues => issues.map(i => i.rule).join();

const ice = { down:run('ice-cave', 'mound'), up:run('ice-cave', 'mountain') }, T = rules.looks.ice;
for (const [goes, list] of Object.entries(ice)){
  const g = G.inside(kb, list, approved), floors = list.flatMap(l => l.floors.slice(0, 3)), top = goes === 'up' ? 2 : 0;
  check(g.pass, `${SEEDS} ice caves that go ${goes}: zero illegal pairs, no trap on the ice, every tile reached (${g.pairsChecked} pairs)${g.pass ? '' : ' ' + JSON.stringify(g.issues.slice(0, 4))}`);
  check(list.every(l => l.floors.some(f => f.rinks)) && floors.filter(f => f.rinks).length >= floors.length/2 && floors.every(f => (f.rinks || []).every(r => r.slides >= 3)), `${goes}: rinks on ${floors.filter(f => f.rinks).length} of ${floors.length} floors, none crossed in fewer than three slides`);
  const thin = list.filter(l => l.floors[top].thinIce); check(thin.length >= SEEDS - 1 && list.every(l => l.floors.every((f, k) => !f.thinIce || k === top)), `${goes}: ice that breaks in ${thin.length} of ${SEEDS}, on the floor highest up and only there`);
  check(floors.filter(f => f.lakes).length >= floors.length*0.8 && floors.some(f => f.surfWay), `${goes}: water to surf on ${floors.filter(f => f.lakes).length} of ${floors.length} floors, the way on beyond it on ${floors.filter(f => f.surfWay).length}`);
}
{ // the gate catches its faults
  const l = ice.down.find(l => l.floors[0].thinIce), told = change => { const c = JSON.parse(JSON.stringify(l)); change(c.floors[0], c.floors[1]); return named(G.inside(kb, [c], approved).issues); };
  check(/no open ground below/.test(told((f, under) => { const [x, y] = f.thinIce.ice[0]; under.blocks[y*under.w + x] |= 1 << 10; })), 'gate: a fall into rock is caught');
  check(/not listed/.test(told(f => { delete f.thinIce; })), 'gate: thin ice nobody knows of is caught');
  check(/over the thin ice and back/.test(told(f => { const [x, y] = f.thinIce.way[1]; f.blocks[y*f.w + x] = T.thin[1] | (3 << 12); })), 'gate: a way over ice that has cracked is caught');
}
{ // slides and ways, by hand
  const w = 6, rows = ['######', '#....#', '#..#.#', '#....#', '######'].join(''), open = c => rows[c] === '.';
  check(Ice.slide(w + 1, 1, open, c => c % w > 1) === w + 4 && Ice.slide(3*w + 1, 1, open, c => c % w === 2) === 3*w + 3, 'slide: on to the wall, or to the first tile that is no ice');
  const on = new Set([...rows].flatMap((v, c) => (v === '.' ? [c] : []))); on.delete(w + 4);
  const way = Ice.loops(on, w, w + 1, 3*w + 1, w + 4); check(way && way[0] === w + 1 && way[way.length - 1] === 3*w + 1 && way.includes(w + 4) && new Set(way).size === way.length, 'loops: in, round by the far end and out, no tile twice');
  on.delete(3*w + 3); check(Ice.loops(on, w, w + 1, 3*w + 1, w + 4) === null, 'loops: none where one tile has to be crossed twice');
}
{ // volcanoes
  const L = rules.looks.volcano, lava = new Set([...Object.values(L.lake), ...Object.values(L.shore)].filter(i => ![L.shore.lip, L.lake.rimEnd, L.lake.rim].includes(i))), machine = new Set(L.machines.flat(2));
  for (const look of ['volcano', 'lavaCave']){
    const list = run('volcanic', look), g = G.inside(kb, list, approved), floors = list.flatMap(l => l.floors.slice(0, 3)), n = floors.map(f => f.blocks.filter(b => lava.has(id(b))).length);
    check(g.pass, `${SEEDS} volcanoes (${look}): zero illegal pairs, every way, bridge and open tile reached (${g.pairsChecked} pairs)${g.pass ? '' : ' ' + JSON.stringify(g.issues.slice(0, 4))}`);
    check(Math.min(...n) >= 60 && floors.every(f => !f.lakes && f.blocks.every(b => !lava.has(id(b)) || (b >> 10) & 3)), `${look}: ${Math.min(...n)} to ${Math.max(...n)} tiles of lava on a floor, all of it solid`);
    check(floors.filter(f => f.blocks.some(b => machine.has(id(b)))).length >= floors.length/2, `${look}: machines on ${floors.filter(f => f.blocks.some(b => machine.has(id(b)))).length} of ${floors.length} floors`);
  }
}
console.log(failures.length ? `${failures.length} failed` : 'all passed'); process.exit(failures.length ? 1 : 0);
