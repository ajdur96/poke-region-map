// Checks roosts.js, the collapsed roost of a cave. Run: node overworld/solver/testRoosts.js
'use strict';
const { chooseRoosts, WAY, LIGHT, ROCKS } = require('./roosts.js'), { reached } = require('./lots.js'), { interiors } = require('./interiors.js');
const rules = require('./rules-cave.json'), styles = require('../dungeonStyles.json');
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const id = b => b & 0x3FF, solid = b => (b >> 10) & 3, square = kind => [{ x:3, y:4, w:36, landmark:{ kind, look:'mound', door:[10, 10] } }];
const draw = (kind, seed) => interiors(square(kind), rules, styles, seed);

const seen = { floors:0, fall:0, flyers:0 }, wrong = {}; const must = (ok, what) => { if (!ok) wrong[what] = (wrong[what] || 0) + 1; };
const CAVES = [['cave', 0], ['cave', 1], ['cave', 2], ['cave', 3], ['volcanic', 0]];
for (const [kind, seed] of CAVES){
  const was = draw(kind, seed), now = JSON.parse(JSON.stringify(was)); must(!chooseRoosts({ squares:square(kind), interiors:now }).length, 'every cave has one');
  const k = now[0].floors.findIndex(f => f.roost), f = now[0].floors[k], b = was[0].floors[k]; must(now[0].floors.filter(o => o.roost).length === 1, 'on one floor'); if (!f) continue;
  const { fall, light, flyers, hiker } = f.roost, at = ([x, y]) => y*f.w + x, rocks = new Set(fall.map(at)), lit = LIGHT.map((_, i) => at(light) + i % 2 + (i >> 1)*f.w); seen.floors++; seen.fall += fall.length; seen.flyers += flyers.length;
  must(f.blocks.every((v, c) => (rocks.has(c) ? id(v) === WAY : lit.includes(c) ? id(v) === LIGHT[lit.indexOf(c)] : v === b.blocks[c]) && solid(v) === solid(b.blocks[c]) && v >> 12 === b.blocks[c] >> 12), 'only the way in and the light are drawn, and everybody still walks there');
  const things = new Set((f.objects || []).map(o => at([o.x, o.y]))), [x, y] = f.ways[k ? 'back' : 'out'], c = at([x, y]), from = [c - f.w, c + f.w, c - 1, c + 1].find(t => !solid(f.blocks[t]) && f.blocks[t] >> 12 === 3);
  const walk = (...shut) => reached(f.blocks.map((v, t) => (things.has(t) || shut.some(s => s.has(t)) ? v | 1 << 10 : v)), f.w, from), open = walk(), closed = walk(rocks), people = new Set([hiker, ...flyers].map(at));
  must(lit.every(t => open.has(t) && !closed.has(t)) && flyers.every(p => open.has(at(p)) && !closed.has(at(p))), 'the rocks shut the light and the flyers in, and nothing else does');
  must(closed.has(at(hiker)) && fall.some(p => [1, -1, f.w, -f.w].some(d => closed.has(at(p) + d))), 'the hiker and the front of the rocks are within reach');
  must(Object.values(f.ways).every(w => !rocks.has(at(w)) && [1, -1, f.w, -f.w].some(d => closed.has(at(w) + d)) === [1, -1, f.w, -f.w].some(d => open.has(at(w) + d))), 'no way of the cave lies behind them');
  const busy = walk(people); must([...open].every(t => people.has(t) || busy.has(t)), 'nobody stands in the way of anything');
  must((f.objects || []).filter(o => o.kind === 'rock').length <= ROCKS, 'the other rocks leave the flyers their flags');
}
for (const what of ['every cave has one', 'on one floor', 'only the way in and the light are drawn, and everybody still walks there', 'the rocks shut the light and the flyers in, and nothing else does', 'the hiker and the front of the rocks are within reach', 'no way of the cave lies behind them', 'nobody stands in the way of anything', 'the other rocks leave the flyers their flags']) check(!wrong[what], what);
check(seen.floors === CAVES.length, `${seen.floors} of ${CAVES.length} caves, ${seen.fall} tiles of rocks, ${seen.flyers} flyers`);
{ const sea = [{ square:0, kind:'sea-cave', look:'shoal', secondary:'cave', floors:[] }]; check(!chooseRoosts({ squares:square('sea-cave'), interiors:sea }).length, 'other dungeons have none'); }
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
