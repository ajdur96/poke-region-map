// Checks reefs.js, the bitten reef of the sea task, on made-up coasts. Run: node overworld/solver/testReefs.js
'use strict';
const { chooseReefs, CHASE, CORAL, GAP, ON_SEA, RAIDERS } = require('./reefs.js'), { chase, chases } = require('./lakes.js'), { hash32 } = require('./solver.js');
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const N = 36, GRASS = 1 | 3 << 12, WATER = 161 | 1 << 12, id = b => b & 0x3FF, at = ([x, y]) => y*N + x, DIR = [1, -1, N, -N];
const wrong = {}, must = (ok, what) => { if (!ok) wrong[what] = (wrong[what] || 0) + 1; }, WHAT = ['only the coral is drawn, all on open water', 'every raider sits in a gap of its own', 'however they are chased, they can still be chased off the coral', 'whoever asks stands on the shore', 'everything keeps out of a neighbour map\'s sight', 'the reef is in one piece'];
let reefs = 0, empty = 0, pushes = 0, raiders = 0;
for (let seed = 0; seed < 16; seed++){
  // a shore that wanders from one side of the map to the other
  const rnd = (...v) => hash32(seed, ...v)/2**32, blocks = Array(N*N); let edge = 8 + Math.floor(rnd(0)*14); for (let y = 0; y < N; y++){ if (y % 5 === 0) edge = Math.max(4, Math.min(24, edge + Math.floor(rnd(y, 1)*7) - 3)); for (let x = 0; x < N; x++) blocks[y*N + x] = (seed % 2 ? N - 1 - x : x) < edge ? GRASS : WATER; }
  const q = { x:1, y:1, w:N, h:N, blocks:[...blocks] }; if (chooseReefs({ secondary:'petalburg', squares:[q] }, [{ at:{ x:1, y:1 }, squares:[{ x:1, y:1 }] }]).length){ empty++; continue; } reefs++;
  const reef = new Set(q.blocks.flatMap((b, c) => (b === blocks[c] ? [] : [c]))), inside = c => c % N >= 7 && c % N < N - 7 && c >= 5*N && c < (N - 5)*N;
  must([...reef].every(c => blocks[c] === WATER && q.blocks[c] >> 10 === WATER >> 10 && id(q.blocks[c]) >= CORAL && id(q.blocks[c]) < GAP + RAIDERS), WHAT[0]);
  must(q.reef.raiders.length === RAIDERS && q.reef.raiders.every((r, k) => id(q.blocks[at(r)]) === GAP + k), WHAT[1]); must(blocks[at(q.reef.asker)] === GRASS, WHAT[3]); must([...reef].every(inside), WHAT[4]);
  const one = new Set([[...reef][0]]); for (const c of one) for (const d of DIR) if (reef.has(c + d)) one.add(c + d); must(one.size === reef.size, WHAT[5]);
  const swim = new Set(blocks.flatMap((b, c) => (b === WATER && inside(c) ? [c] : []))), net = new Set([...swim].filter(c => !reef.has(c))), ride = new Set(blocks.flatMap((b, c) => (b === WATER ? [c] : []))), far = chases(N, swim, net, ride, CHASE);
  for (const r of q.reef.raiders){ pushes += far.get(at(r)); raiders++; for (let game = 0; game < 40; game++){ let c = at(r); for (let k = 0; k < 40 && !net.has(c); k++){ must(far.has(c), WHAT[2]); const from = DIR.filter(d => ride.has(c - d)); c = chase(c, from[Math.floor(rnd(game, k, c)*from.length)], N, swim, net, CHASE); } } }
}
for (const what of WHAT) check(!wrong[what], `${what}${wrong[what] ? ` (${wrong[what]} times not)` : ''}`);
check(reefs >= 14, `${reefs} of ${reefs + empty} coasts have room, ${(pushes/raiders).toFixed(1)} chases to a raider at best`);
{ const q = { x:1, y:1, w:N, h:N, blocks:Array(N*N).fill(WATER) }; check(chooseReefs({ secondary:'petalburg', squares:[q] }, [{ at:{ x:1, y:1 }, squares:[{ x:1, y:1 }] }]).length === 1, 'none far from any shore'); }
{ // on General's dark open sea the reef is the same, in its own tiles
  const coast = wet => ({ x:1, y:1, w:N, h:N, blocks:Array.from({ length:N*N }, (_, c) => (c % N < 14 ? GRASS : wet | 1 << 12)) }), draw = wet => { const q = coast(wet), out = chooseReefs({ secondary:'petalburg', squares:[q] }, [{ at:{ x:1, y:1 }, squares:[{ x:1, y:1 }] }]); return out.length ? null : q; }, pale = draw(161), dark = draw(368);
  check(pale && dark && JSON.stringify(pale.reef) === JSON.stringify(dark.reef) && pale.blocks.every((b, c) => (id(b) >= CORAL ? id(dark.blocks[c]) === id(b) + ON_SEA : id(b) === 161 ? id(dark.blocks[c]) === 368 : dark.blocks[c] === b)), 'on the open sea the same reef, in the tiles for dark water'); }
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
