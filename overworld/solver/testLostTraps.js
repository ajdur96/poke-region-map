// Checks lostTraps.js, the lost traps on the deep sea floor. Run: node overworld/solver/testLostTraps.js
'use strict';
const fs = require('fs'), path = require('path');
const G = require('./gates.js'), D = require('./diveSpot.js'), { loadKb } = require('./loadKb.js'), { chooseTraps, MOST, LEAST, APART } = require('./lostTraps.js');
const ROOT = path.join(__dirname, '..', '..'), load = p => JSON.parse(fs.readFileSync(p, 'utf8')), N = 36, SEA = 368 | (1 << 12), SPOTS = 48;
const kb = loadKb(), rules = load(path.join(__dirname, 'rules-cave.json')), styles = load(path.join(ROOT, 'overworld', 'dungeonStyles.json')), { looks, kinds } = load(path.join(ROOT, 'overworld', 'landmarks.json')), approved = load(path.join(ROOT, 'overworld', 'approvedPairs.json'));
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
// a dive spot in the middle of open sea, as testDive.js draws them
const names = kinds['dive-spot'], squares = Array.from({ length:SPOTS }, (_, k) => {
  const look = names[k % names.length], l = looks[look], x0 = (N - l.cells[0].length) >> 1, y0 = (N - l.cells.length) >> 1, blocks = Array(N*N).fill(SEA), at = ([x, y]) => [x0 + x, y0 + y];
  l.cells.forEach((row, y) => row.forEach((id, x) => { const [c, e] = kb.cells.general[id].slice().sort((a, b) => b[2] - a[2])[0]; blocks[(y0 + y)*N + x0 + x] = id | (c << 10) | (e << 12); }));
  return { x:k, y:0, w:N, blocks, secondary:'petalburg', landmark:{ kind:'dive-spot', look, x:x0, y:y0, door:at(l.door), ...(l.up ? { up:at(l.up), reward:at(l.reward) } : {}) } };
});
const portions = squares.map(({ x, y }) => ({ at:{ x, y }, squares:[{ x, y }] })), make = () => { const s = { squares, dives:D.dives(squares, rules, styles, 77) }; return [s, chooseTraps(s, portions, rules)]; };
const was = D.dives(squares, rules, styles, 77), [solved, without] = make(), done = solved.dives.filter(d => d.traps), g = G.dives(kb, solved.dives, squares, approved);
check(without.length <= SPOTS/10, `room for the traps on ${done.length} of ${SPOTS} sea floors`);
check(done.every(d => d.traps.length >= LEAST && d.traps.length <= MOST), `${LEAST} to ${MOST} traps on each: ${[LEAST, MOST].map(n => done.filter(d => d.traps.length === n).length).join(' and ')}`);
check(g.pass, `with the seaweed, still only pairs of tiles the games show, and a way through (${g.pairsChecked} pairs)${g.pass ? '' : ' ' + JSON.stringify(g.issues.slice(0, 3))}`);
let kept = 0, wide = 0, apart = 0, near = 0, reached = 0;
for (const d of done){
  const { w, blocks, from } = d.seabed, old = was.find(o => o.square === d.square).seabed.blocks, L = d.seabed.secondary === rules.reef.secondary ? rules.reef : rules.seabed, mid = [(from[0] + from[2]) >> 1, (from[1] + from[3]) >> 1];
  const round = (x, y) => d.traps.some(([i, j]) => Math.abs(i - x) <= 1 && Math.abs(j - y) <= 1), off = ([x, y]) => Math.max(Math.abs(x - mid[0]), Math.abs(y - mid[1]));
  kept += blocks.every((b, c) => (round(c % w, (c/w) | 0) ? (b & 0x3FF) === L.weed && !((b >> 10) & 3) && b >> 12 === 3 : b === old[c]));
  wide += blocks.every((b, c) => !round(c % w, (c/w) | 0) || [L.dark, L.weed].includes(old[c] & 0x3FF)); apart += d.traps.every((a, i) => d.traps.every((b, j) => i === j || Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) >= APART)); near += off(d.traps[0]) <= 8;
  // every trap can be stood beside with all of them shut
  const shut = new Set(d.traps.map(([x, y]) => y*w + x)), seen = new Set([mid[1]*w + mid[0]]); for (const c of seen) for (const e of [1, -1, w, -w]) if (!((blocks[c + e] >> 10) & 3) && !shut.has(c + e)) seen.add(c + e); reached += [...shut].every(c => [1, -1, w, -w].every(e => seen.has(c + e)));
}
check(kept === done.length && wide === done.length, 'a clump of seaweed where each trap was, on open sand, and nothing else changes');
check(apart === done.length && reached === done.length, 'the traps lie apart, and shut nothing off');
check(near >= 0.9*done.length, `the first is near the way down on ${near}`);
check(JSON.stringify(make()[0].dives) === JSON.stringify(solved.dives), 'the same every time');
check(chooseTraps({ squares, dives:[] }, portions.slice(0, 1), rules).length === 1, 'none where nothing can be dived into');
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
