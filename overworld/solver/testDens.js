// Checks dens.js, the burrows of a desert portion. Run: node overworld/solver/testDens.js
'use strict';
const fs = require('fs'), path = require('path');
const { chooseDens, placeDens, ways, steps, GRASS, SAND, BURROWS, DECOYS, CROWD } = require('./dens.js'), { reached } = require('./lots.js'), { runPair } = require('./runPair.js');
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const N = 36, LAWN = 1 | 3 << 12, TREE = 198 | 1 << 10, DIRT = 289 | 3 << 12, id = b => b & 0x3FF, sandy = new Set(SAND.flat());
const field = (x, y, block = () => null, more) => ({ x, y, w:N, h:N, blocks:Array.from({ length:N*N }, (_, c) => { const i = c % N, j = (c/N) | 0; return block(i, j) ?? (i < 2 || j < 2 || i > N - 3 || j > N - 3 ? TREE : j === 17 && i < 5 ? DIRT : LAWN); }), ...more });
const region = (...squares) => ({ secondary:'petalburg', squares }), only = r => [{ at:{ x:1, y:0 }, squares:r.squares.map(({ x, y }) => ({ x, y })) }];

function sound(q, was, what){
  const { burrows, decoys, asker } = q.dens, all = [...burrows, ...decoys], tile = ([x, y]) => y*N + x, changed = q.blocks.flatMap((b, c) => (b !== was[c] ? [c] : [])), shut = new Set([...all, ...burrows.map(([x, y]) => [x, y + 1]), asker].map(tile));
  check(changed.every(c => GRASS.includes(id(was[c])) && sandy.has(id(q.blocks[c])) && q.blocks[c] >> 10 === 3 << 2) && all.every(c => changed.includes(tile(c))) && burrows.every(([x, y]) => changed.includes(tile([x, y + 1]))), `${what}: ${all.length} scrapes on a field of sand of ${changed.length} tiles, and nothing else changes`);
  const [full, dead] = ways(all); check(burrows.length === BURROWS && decoys.length === DECOYS && full.length === 1 && full[0].join() === '0,1,2,3', `${what}: just one choice of four is far enough apart`); check(dead > 1, `${what}: ${dead} ways to get stuck and fill one in again`);
  check(new Set([...all, ...burrows.map(([x, y]) => [x, y + 1])].map(tile)).size === all.length + BURROWS && all.every((a, i) => all.every((b, j) => i === j || Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) > 1)), `${what}: a way round every scrape, and room below every burrow`);
  const from = was.findIndex(b => !(b >> 10 & 3) && b >> 12 === 3 && !GRASS.includes(id(b))), after = reached(q.blocks.map((b, c) => (shut.has(c) ? b | 1 << 10 : b)), N, from); check([...reached(was, N, from)].every(c => shut.has(c) || after.has(c)), `${what}: nobody is in the way`);
}
check(steps([1, 1], [3, 4]) === 5 && CROWD === 5, 'steps count along the tiles');
{ const r = region(field(0, 0), field(1, 0), field(2, 0)), was = r.squares.map(q => q.blocks.slice()), without = chooseDens(r, only(r)), [a, b, c] = r.squares;
  check(!without.length && b.dens && !a.dens && !c.dens, 'the sand is on the map in the middle of the portion'); sound(b, was[1], 'a field');
  const again = region(field(0, 0), field(1, 0), field(2, 0)); chooseDens(again, only(again)); check(JSON.stringify(again) === JSON.stringify(r), 'the same every time'); }
{ const thick = field(1, 0, (i, j) => (j !== 17 && i % 5 === 0 ? TREE : null)), r = region(thick, field(4, 0)); chooseDens(r, only(r)); check(!thick.dens && r.squares[1].dens, 'a map without room leaves it to the next one'); }
{ const r = region(field(0, 0, undefined, { lot:{} }), field(1, 0, undefined, { rings:{} }), field(2, 0, () => null, { buildings:[{}] })); check(chooseDens(r, only(r)).length === 1, 'a portion without a map for it is named'); }

const s = runPair(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'grass2x2.json')))), room = s.squares.filter(q => !q.look && placeDens(q, 1)), q = room[0], was = q && q.blocks.slice();
check(s.ok && room.length, `a solved grassland has room on ${room.length} of ${s.squares.length} maps`); if (q){ chooseDens(s, [{ at:q, squares:[q] }]); sound(q, was, 'a solved map'); }
const C = fs.readFileSync(path.join(__dirname, '../../engine/restorationTasks/files/src/restoration_tasks.c'), 'utf8'), H = fs.readFileSync(path.join(__dirname, '../../engine/restorationTasks/files/include/constants/restoration_tasks.h'), 'utf8');
check(C.includes(`#define CROWD ${CROWD} `) && H.includes(`#define MAX_BURROWS ${BURROWS}\n`) && H.includes(`#define MAX_DECOYS  ${DECOYS}\n`), 'the game has the same numbers');
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
