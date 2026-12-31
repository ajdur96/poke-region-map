// Checks scraps.js, the scrap of a mine. Run: node overworld/solver/testScraps.js
'use strict';
const { chooseScraps, shove, MARK, PIT, FLOOR, HEAPS, ROCKS } = require('./scraps.js'), { interiors } = require('./interiors.js');
const rules = require('./rules-cave.json'), styles = require('../dungeonStyles.json');
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const id = b => b & 0x3FF, solid = b => (b >> 10) & 3, square = kind => [{ x:3, y:4, w:36, landmark:{ kind, look:'mound', door:[10, 10] } }], draw = (kind, seed) => interiors(square(kind), rules, styles, seed);

const SEEDS = 8, wrong = new Map(); let mines = 0, shoves = 0; const must = (ok, what) => { if (!wrong.has(what)) wrong.set(what, 0); if (!ok) wrong.set(what, wrong.get(what) + 1); };
for (let seed = 0; seed < SEEDS; seed++){
  const was = draw('mine', seed), now = JSON.parse(JSON.stringify(was)); must(!chooseScraps({ squares:square('mine'), interiors:now }).length && now[0].floors.filter(f => f.scrap).length === 1, 'every mine has scrap on one floor'); const k = now[0].floors.findIndex(f => f.scrap); if (k < 0) continue;
  mines++; const f = now[0].floors[k], b = was[0].floors[k], N = f.w, at = ([x, y]) => y*N + x, { pit, heaps, miner } = f.scrap, DIR = [1, -1, N, -N], ROUND = [-N - 1, -N, -N + 1, -1, 0, 1, N - 1, N, N + 1];
  const ground = c => !solid(f.blocks[c]) && f.blocks[c] >> 12 === 3 && (id(f.blocks[c]) === FLOOR || (id(f.blocks[c]) >= MARK && id(f.blocks[c]) <= PIT)), pool = new Set(Array.from({ length:6 }, (_, i) => at(pit) + i % 3 + ((i/3) | 0)*N));
  must(f.blocks.every((v, c) => v === b.blocks[c] || ground(c)) && f.blocks.every((v, c) => (id(v) === PIT) === pool.has(c)), 'only clean ground is laid, and the pit where it says');
  must(heaps.length === HEAPS && heaps.every((h, i) => id(f.blocks[at(h)]) === MARK + i), 'three heaps, each on litter of its own');
  // the game's rule, as it reads it from the layout: ground on all eight sides, or the pit
  const lie = new Set(f.blocks.flatMap((_, c) => (c % N && (c + 1) % N && c >= N && c < f.blocks.length - N && !pool.has(c) && ROUND.every(d => ground(c + d)) ? [c] : []))), things = new Set((f.objects || []).map(o => at([o.x, o.y])));
  must(heaps.every(h => lie.has(at(h))) && !ROUND.some(d => lie.has(at(miner) + d)), 'the heaps lie where one can, and the miner stands where none gets near');
  const ways = Object.values(f.ways).map(at), steps = c => { const seen = new Set([c]); for (const v of seen) if (!pool.has(v)) for (const d of DIR) seen.add(shove(v, d, lie, pool)); return seen; }, all = new Set(heaps.flatMap(h => [...steps(at(h))])); shoves += all.size;
  must([...all].every(c => [...steps(c)].some(v => pool.has(v))), 'from everywhere a heap can get to, it can be shoved into the pit');
  must([...all].every(c => pool.has(c) || ROUND.every(d => !things.has(c + d) && !ways.includes(c + d))), 'no rock, door or ladder is next to where a heap can lie');
  // three heaps wherever they like: the player still gets round. A tile with a heap on three sides and the pit on the fourth is empty: a heap never slides up to the player
  const [x, y] = f.ways[k ? 'back' : 'out'], door = at([x, y]), from = [door + N, door - N, door - 1, door + 1].find(t => !solid(f.blocks[t])), walk = shut => { const met = new Set([from]); for (const c of met) for (const d of DIR){ const e = c + d, p = f.blocks[c] >> 12, q = f.blocks[e] >> 12; if (!met.has(e) && !solid(f.blocks[e]) && !shut.has(e) && !things.has(e) && (p === q || p === 0 || q === 0 || q === 15)) met.add(e); } return met; };
  const open = walk(new Set([...pool, at(miner)])), spots = [...all].filter(c => !pool.has(c)); let shut = 0;
  for (let n = 0; n < 60; n++){ const three = new Set([0, 1, 2].map(i => spots[(n*37 + i*(n % 7 + 1)) % spots.length])), met = walk(new Set([...pool, at(miner), ...three])); if (![...open].every(c => three.has(c) || met.has(c) || (DIR.some(d => pool.has(c + d)) && DIR.every(d => pool.has(c + d) || three.has(c + d))))) shut++; } must(!shut, 'three heaps never shut the player off from anything but a tile between them and the pit');
  must(DIR.some(d => open.has(at(miner) + d)) && ways.every(w => DIR.some(d => open.has(w + d)) || !DIR.some(d => walk(new Set()).has(w + d))), 'the miner and every way on are within reach round the pit');
  must((f.objects || []).filter(o => o.kind === 'rock').length <= ROCKS, 'the rocks left leave the task its flags');
}
for (const [what, n] of wrong) check(!n, what + (n ? ` (${n} of ${SEEDS} not)` : ''));
check(mines === SEEDS && shoves > 0, `${mines} of ${SEEDS} mines, ${shoves} places for a heap`);
check(!chooseScraps({ squares:square('cave'), interiors:[{ square:0, kind:'cave', look:'granite', secondary:'cave', floors:[] }] }).length, 'other dungeons have none');
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
