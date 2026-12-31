// Checks drains.js, the clogged corridor of a sewer. Run: node overworld/solver/testDrains.js
'use strict';
const { chooseDrains, nearest, MARK, JUNK } = require('./drains.js'), { interiors } = require('./interiors.js');
const rules = require('./rules-cave.json'), styles = require('../dungeonStyles.json');
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const id = b => b & 0x3FF, solid = b => (b >> 10) & 3, square = kind => [{ x:3, y:4, w:36, landmark:{ kind, look:'mound', door:[10, 10] } }];
const single = look => ({ ...styles, kinds:Object.fromEntries(Object.entries(styles.kinds).map(([k, v]) => [k, k === 'sewer' ? { ...v, looks:[look] } : v])) });

const SEEDS = 5, wrong = new Map(), looks = new Set(); let sewers = 0; const must = (ok, what) => { if (!wrong.has(what)) wrong.set(what, 0); if (!ok) wrong.set(what, wrong.get(what) + 1); };
for (const look of ['hideout', 'brick']) for (let seed = 0; seed < SEEDS; seed++){
  const was = interiors(square('sewer'), rules, single(look), seed), now = JSON.parse(JSON.stringify(was)); must(!chooseDrains({ squares:square('sewer'), interiors:now }).length && now[0].floors.filter(f => f.drain).length === 1, 'every sewer has one clogged corridor');
  const k = now[0].floors.findIndex(f => f.drain); if (k < 0) continue; sewers++; looks.add(now[0].secondary);
  const f = now[0].floors[k], b = was[0].floors[k], N = f.w, at = ([x, y]) => y*N + x, DIR = [1, -1, N, -N], { junk, worker } = f.drain, wet = v => !solid(v) && v >> 12 === 1, dry = new Set(f.blocks.flatMap((v, c) => (id(v) >= MARK && id(v) < MARK + 4 ? [c] : [])));
  must([...dry].every(c => wet(b.blocks[c]) && !solid(f.blocks[c]) && f.blocks[c] >> 12 === 3), 'the corridor was water and is ground');
  must(f.blocks.every((v, c) => v === b.blocks[c] || dry.has(c) || (solid(v) && solid(b.blocks[c]) && [0, 1, -1, N, -N, -2*N].some(d => dry.has(c - d)))), 'nothing else changes but the feet of its walls');
  must(![...dry].some(c => DIR.some(d => wet(f.blocks[c + d]))), 'no water is left in it');
  must(junk.length >= JUNK[0] && junk.length <= JUNK[1] && junk.every(p => dry.has(at(p))), `${JUNK[0]} to ${JUNK[1]} pieces of junk, all in it`);
  // the game: murk is solid until its patch is soaked up, junk until it is pulled out
  const [x, y] = f.ways[k ? 'back' : 'out'], door = at([x, y]), from = [door + N, door - N, door - 1, door + 1].find(t => !solid(f.blocks[t])), patch = c => nearest(c % N, (c/N) | 0, junk);
  const walk = (murk, stuck) => { const shut = new Set([...junk.filter((_, i) => stuck.has(i)).map(at), at(worker)]), met = new Set([from]); for (const c of met) for (const d of DIR){ const e = c + d; if (!met.has(e) && !shut.has(e) && !solid(f.blocks[e]) && f.blocks[e] >> 12 === 3 && !(dry.has(e) && murk.has(patch(e)))) met.add(e); } return met; };
  const murk = new Set(junk.keys()), stuck = new Set(junk.keys()), beside = (met, c) => DIR.some(d => met.has(c + d)), ways = Object.values(f.ways).map(at), first = walk(murk, stuck);
  must(beside(first, at(worker)), 'the worker is within reach at the start');
  must(ways.every(w => beside(first, w) || !beside(walk(new Set(), new Set()), w)), 'no way on waits for the task');
  for (let n = 0; n < junk.length; n++){                                                       // whichever comes first, soaked up one by one with all the junk left in
    const met = walk(murk, stuck), next = [...murk].find(i => [...dry].some(c => patch(c) === i && beside(met, c))); if (next === undefined) break; murk.delete(next); }
  must(!murk.size && junk.every(p => beside(walk(murk, stuck), at(p))), 'every patch and every piece of junk can be got at, the junk left in or not');
  must((f.lakes || []).every(l => wet(f.blocks[l.y*N + l.x])), 'the lakes left are water');
}
for (const [what, n] of wrong) check(!n, what + (n ? ` (${n} of ${2*SEEDS} not)` : ''));
check(sewers === 2*SEEDS && looks.size === 2, `${sewers} of ${2*SEEDS} sewers, in both looks`);
check(!chooseDrains({ squares:square('cave'), interiors:[{ square:0, kind:'cave', look:'granite', secondary:'cave', floors:[] }] }).length, 'other dungeons have none');
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
