// Checks lakes.js, the muddy lake of the lake task, on made-up lakes. Run: node overworld/solver/testLakes.js
'use strict';
const { chooseLakes, chase, chases, drawable, MURK, NET, STIRRERS } = require('./lakes.js'), { hash32 } = require('./solver.js');
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const N = 36, GRASS = 1 | 3 << 12, TREE = 5 | 1 << 10, WATER = 161 | 1 << 12, id = b => b & 0x3FF, at = ([x, y]) => y*N + x;

// how they swim off: a strip of water one tile high, then a corner
{ const strip = new Set([10, 11, 12, 13, 14, 15, 16, 17]), net = new Set([17]), none = new Set();
  check(chase(11, 1, N, strip, net) === 14, 'it swims three tiles, straight away from the player');
  check(chase(15, 1, N, strip, net) === 17 && chase(14, 1, N, strip, new Set([16, 17])) === 16, 'and stops in the net');
  check(chase(17, 1, N, strip, none) === 13, 'with no water ahead it dives under the player and comes up three tiles behind them');
  check(chase(10, -1, N, new Set([10, 10 + N, 10 + 2*N]), none) === 10 + 2*N, 'it turns aside where it can\'t');
  check(chase(10, 1, N, new Set([10]), none) === 10, 'or stays where it is');
  check(chases(N, strip, net, strip).get(11) === 2, 'and the chases into the net are counted'); }
check(drawable(new Set([0, 1, N, N + 1].map(c => c + 5*N + 5)), N) && !drawable(new Set([5*N + 5, 5*N + 6]), N), 'a splotch is two tiles wide at least');

const wrong = {}, must = (ok, what) => { if (!ok) wrong[what] = (wrong[what] || 0) + 1; }, WHAT = ['only the marks are drawn, all on open water', 'three of them, each in a splotch of its own, clear of the net', 'every splotch can be drawn',
  'however they are chased, they can still be chased into the net', 'whoever asks stands on the shore by the net, in nobody\'s way', 'everything keeps out of a neighbour map\'s sight', 'a quarter of the water is muddy at least'];
let lakes = 0, empty = 0, least = 1;
for (let seed = 0; seed < 16; seed++){
  const rnd = (...v) => hash32(seed, ...v)/2**32, blocks = Array.from({ length:N*N }, (_, c) => (c % N < 2 || c % N > 33 || c < 2*N || c >= 34*N ? TREE : GRASS));
  for (let k = 0; k < 4; k++){ const w = 9 + Math.floor(rnd(k, 1)*12), h = 8 + Math.floor(rnd(k, 2)*9), x = 5 + Math.floor(rnd(k, 3)*(26 - w)), y = 5 + Math.floor(rnd(k, 4)*(26 - h)); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) blocks[(y + j)*N + x + i] = WATER; }
  const q = { x:1, y:1, w:N, h:N, blocks:[...blocks] }; if (chooseLakes({ secondary:'petalburg', squares:[q] }, [{ at:{ x:1, y:1 }, squares:[{ x:1, y:1 }] }]).length){ empty++; continue; } lakes++;
  const { net:[x, y, w, h], stirrers, angler } = q.lake, net = new Set(), DIR = [1, -1, N, -N]; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) net.add(at([x + i, y + j]));
  const marks = q.blocks.flatMap((b, c) => (b === blocks[c] ? [] : [c]));
  must(marks.every(c => blocks[c] === WATER && q.blocks[c] >> 10 === WATER >> 10 && (id(q.blocks[c]) === NET ? net.has(c) : id(q.blocks[c]) >= MURK && id(q.blocks[c]) < NET)) && [...net].every(c => id(q.blocks[c]) === NET), WHAT[0]);
  must(stirrers.length === STIRRERS && stirrers.every((s, k) => id(q.blocks[at(s)]) === MURK + k), WHAT[1]);
  must([0, 1, 2].every(k => drawable(new Set(marks.filter(c => id(q.blocks[c]) !== NET)), N)), WHAT[2]);
  must(marks.every(c => c % N >= 7 && c % N < N - 7 && c >= 5*N && c < (N - 5)*N), WHAT[5]);
  must(blocks[at(angler)] === GRASS && Math.abs(angler[0] - x) + Math.abs(angler[1] - y) <= 12, WHAT[4]);
  const all = new Set(blocks.flatMap((b, c) => (b === WATER ? [c] : []))), swim = new Set([...all].filter(c => c % N >= 7 && c % N < N - 7 && c >= 5*N && c < (N - 5)*N)), pool = new Set(net); for (const c of pool) for (const d of DIR) if (swim.has(c + d)) pool.add(c + d);
  least = Math.min(least, marks.length/pool.size); must(marks.length >= pool.size/4, WHAT[6]);
  const ride = new Set(net); for (const c of ride) for (const d of DIR) if (all.has(c + d)) ride.add(c + d);
  const far = chases(N, pool, net, ride);
  for (const s of stirrers) for (let game = 0; game < 40; game++){ let c = at(s); for (let k = 0; k < 40 && !net.has(c); k++){ must(far.has(c), WHAT[3]); const from = DIR.filter(d => ride.has(c - d)); c = chase(c, from[Math.floor(rnd(game, k, c)*from.length)], N, pool, net); } }
}
for (const what of WHAT) check(!wrong[what], `${what}${wrong[what] ? ` (${wrong[what]} times not)` : ''}`);
check(lakes >= 14, `${lakes} of ${lakes + empty} lakes have room, the clearest ${Math.round(100*least)}% marked`);
{ const q = { x:1, y:1, w:N, h:N, blocks:Array(N*N).fill(WATER) }; check(chooseLakes({ secondary:'slateport', squares:[q] }, [{ at:{ x:1, y:1 }, squares:[{ x:1, y:1 }] }]).length === 1, 'none where the tileset has no splotches'); }
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
