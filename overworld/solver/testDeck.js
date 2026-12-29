// The Cycling Road's deck (deck.js): its shapes and tiles, the way below, the gates that hold both, and a solved pair of squares.
// Usage: node overworld/solver/testDeck.js
'use strict';
const fs = require('fs'), path = require('path');
const Deck = require('./deck.js'), Open = require('./open.js'), S = require('./solver.js'), G = require('./gates.js'), { runPair } = require('./runPair.js'), { loadKb } = require('./loadKb.js'), { REGIONS } = require('./makeFixture.js');
const approved = require('../../tools/overworld/approveCyclingRoad.js').make(), load = p => JSON.parse(fs.readFileSync(p, 'utf8'));
let failures = 0; const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) failures++; };
const { W, H, N, SEAM, HIGH, BOTH } = Deck, PORTS = { W:[19, 20, 21, 22, 23], E:[19, 20, 21, 22, 23], seam:[27, 28, 29, 30, 31] };

{ // every shape
  const names = new Set(load(path.join(__dirname, '..', '..', 'engine', 'cyclingRoad', 'metatiles.json')).metatiles.map(m => m.name)), lists = Object.values(Deck.RANGE), total = lists.reduce((n, l) => n*l.length, 1);
  let known = true, inside = true, over = true, rails = true, firm = true;
  for (let n = 0; n < total; n++){ let r = n; const d = Deck.build(Deck.params(i => { const v = r % lists[i].length; r = (r/lists[i].length) | 0; return v; })), t = Deck.tiles(d);
    for (const [q, v] of t){ const x = q % W, y = (q/W) | 0; if (v.name !== '28'){ known = known && names.has(v.name); inside = inside && x >= SEAM && x < W - SEAM && y >= SEAM && y < H - SEAM; } }
    for (const x of [N - 1, N]) over = over && d.seam.every(y => { const v = d.cells.get(y*W + x); return v && !v.coll && v.elev === HIGH; });
    const floor = v => v && !v.coll && (v.elev === HIGH || v.elev === BOTH || v.elev === 0);
    for (const [q, v] of d.cells) if (floor(v)) for (const o of [q - 1, q + 1, q - W, q + W]){ const u = d.cells.get(o), foot = d.ramps.some(p => p.landing.some(([x, y]) => y*W + x === q) && o === q + W); if (!foot && !(floor(u) || (u && (u.coll || u.elev === Deck.GROUND)))) rails = false; }
    // off a ramp's own floor, which has no height, the rider steps on tiles at the deck's height only
    for (const [q, v] of d.cells) if (v.elev === 0 && !v.coll) for (const o of [q - 1, q + 1, q - W, q + W]){ const u = d.cells.get(o); if (u && !u.coll && u.elev !== 0 && u.elev !== HIGH) firm = false; } }
  check(known, `all ${total} shapes use tiles the tileset has`); check(inside, `their tiles keep ${SEAM} tiles off the outer edges`); check(over, 'the floor runs on over the seam at the height of the deck');
  check(rails, 'the floor is railed in everywhere but at the feet of the ramps'); check(firm, 'a ramp leads onto the deck, not under it');
}
{ // approved pairs
  const at = load(path.join(__dirname, '..', 'approvedPairs.json')).sets.find(s => s.id === approved.id); check(JSON.stringify(at) === JSON.stringify(approved), 'the approved pairs are those the deck needs (tools/overworld/approveCyclingRoad.js)');
}
{ // the way below, as planned
  const all = [1, 2, 3, 4, 5, 6].map(s => Deck.place(s, PORTS)); check(all.every(Boolean), 'six seeds find a place'); check(all.every(p => p && p.walk >= Deck.LONGER*p.ride), `the way below is ${Deck.LONGER} times the ride or longer (${all.map(p => p && (p.walk/p.ride).toFixed(2)).join(' ')})`);
  check(JSON.stringify([...Deck.place(3, PORTS).squares[1].walls]) === JSON.stringify([...all[2].squares[1].walls]), 'the same seed gives the same deck'); check(new Set(all.map(p => p && JSON.stringify([...p.squares[0].ground]))).size === 6, 'and other seeds other ground');
  check(!Deck.place(1, { ...PORTS, seam:[11, 12, 13, 14, 15] }), 'no deck where the way over the seam would run through it');
}
{ // a region
  const kb = loadKb(), fx = load(path.join(__dirname, 'fixtures', 'cyclingRoad.json')), r = runPair(fx, { kb });
  check(JSON.stringify(REGIONS.cyclingRoad()) === JSON.stringify(fx), 'the fixture regenerates'); check(r.ok, `solved, all gates pass (${r.reject || r.step})`);
  if (r.ok){
    const maps = () => r.squares.map(q => ({ ...q, blocks:q.blocks.slice(), ports:q.openings, sec:q.secondary, planned:true })), rules = ms => G.gameplay(kb, fx.secondary, ms, fx.seams).issues.map(i => i.rule), at = ([x, y]) => y*N + x, set = (b, coll, elev) => (b & 0x3ff) | (coll << 10) | (elev << 12);
    check(r.squares.every(q => q.secondary === 'cyclingroad'), 'both squares have its tileset'); check(rules(maps()).length === 0, 'the gates pass it as it is');
    { const made = new Map(require('../../engine/cyclingRoad/metatiles.json').metatiles.map(m => [m.id, m])), top = [0, 1].flatMap(q => { const b = r.squares[q].blocks, x = r.squares[q].deck.ramp.landing[0][0]; let y = r.squares[q].deck.ramp.landing[0][1]; while (b[y*N + x] >> 12 === 0) y--; return [b[y*N + x], b[y*N + x + 1]]; });
      check(top.every(b => b >> 12 === 4 && made.get(b & 0x3ff).attributes >> 12 === 1), 'the tile at the top of a ramp lies under the rider, whose head would else vanish on the tile below it'); }
    { const id = (q, x, y) => r.squares[q].blocks[y*N + x] & 0x3ff, row = r.squares[0].deck.seam[0] - 2, trees = y => [[0, N - 2], [0, N - 1], [1, 0], [1, 1]].every(([q, x]) => [198, 199].includes(id(q, x, y))); check(trees(row) && trees(row + 6), 'the hedge at the seam runs under the deck: treetops right up to the rail, and out again below the girder'); }
    const { ride, walk } = r.gates.gameplay.decks[0]; check(walk >= 1.5*ride, `ride ${ride} steps, walk ${walk}`);
    // each gate can fail
    let ms = maps(); const y = ms[0].deck.seam[0]; for (const k of ms[0].deck.seam) ms[0].blocks[k*N + 30] = set(ms[0].blocks[k*N + 30], 1, 0); check(rules(ms).includes('a deck nobody can ride from end to end'), 'a deck shut half way fails');
    ms = maps(); ms[0].blocks[y*N + N - 1] = set(ms[0].blocks[y*N + N - 1], 1, 0); check(rules(ms).includes('a deck that stops at the seam'), 'a deck shut at the seam fails');
    ms = maps(); ms[0].blocks[(y - 1)*N + 31] = set(ms[0].blocks[(y - 1)*N + 31], 0, 0); check(rules(ms).includes('a deck the rider gets off beside a ramp'), 'a gap in the rail fails');
    ms = maps(); for (const [m, xs] of [[0, [34, 35]], [1, [0, 1]]]) for (const x of xs) for (const k of [y - 1, y, y + 1]) ms[m].blocks[k*N + x] = set(ms[m].blocks[k*N + x], 0, k === y - 1 ? 3 : 15); check(rules(ms).some(i => /too short|stops at the seam/.test(i)), 'a short cut under the deck fails');
    ms = maps(); ms[0].blocks[at([ms[0].deck.ramp.foot[0], ms[0].deck.ramp.foot[1] + 1])] = set(1, 1, 0); check(rules(ms).length > 0, 'an invisible wall before the ramp fails');
  }
}
console.log(failures ? `\n${failures} failed` : '\nall passed'); process.exit(failures ? 1 : 0);
