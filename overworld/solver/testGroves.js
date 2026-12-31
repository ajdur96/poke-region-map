// Checks groves.js, the bare clearing of a tropical forest portion. Run: node overworld/solver/testGroves.js
'use strict';
const fs = require('fs'), path = require('path');
const { chooseGroves, placeGrove, YOUNG, KINDS, MOST, SIZES } = require('./groves.js'), { reached } = require('./lots.js'), { runPair } = require('./runPair.js');
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const N = 36, GRASS = 1 | 3 << 12, TREE = 198 | 1 << 10, DIRT = 289 | 3 << 12, id = b => b & 0x3FF, mine = b => id(b) >= YOUNG && id(b) < YOUNG + KINDS, grassy = b => [1, 4, 13].includes(id(b)) && !(b >> 10 & 3);
const field = (x, y, block = () => null, more) => ({ x, y, w:N, h:N, blocks:Array.from({ length:N*N }, (_, c) => { const i = c % N, j = (c/N) | 0; return block(i, j) ?? (i < 2 || j < 2 || i > N - 3 || j > N - 3 ? TREE : j === 17 ? DIRT : GRASS); }), ...more });
const region = (...squares) => ({ secondary:'petalburg', squares }), all = r => r.squares.map(({ x, y }) => ({ x, y })), only = r => [{ at:{ x:1, y:0 }, squares:all(r) }];

function sound(q, was, what){
  const { box:[x, y, w, h], asker } = q.grove, inBox = (c, d = 0) => c % N >= x - d && c % N < x + w + d && ((c/N) | 0) >= y - d && ((c/N) | 0) < y + h + d, stand = asker[1]*N + asker[0];
  check(w*h <= MOST && q.blocks.every((b, c) => (inBox(c) ? mine(b) && !(b >> 10 & 3) && b >> 12 === 3 : b === was[c])), `${what}: ${w} by ${h} young trees, no more than the game can count, and nothing else changes`);
  check(was.every((b, c) => !inBox(c, 1) || grassy(b)) && x > 7 && y > 5 && x + w < N - 7 && y + h < N - 5, `${what}: on grass, with grass round it for the edge of the dirt, out of sight of the next map`);
  const from = was.findIndex(b => !(b >> 10 & 3) && b >> 12 === 3 && !grassy(b)), before = reached(was, N, from), after = reached(q.blocks.map((b, c) => (c === stand ? b | 1 << 10 : b)), N, from);
  check(!inBox(stand, 1) && [...before].every(c => c === stand || after.has(c)), `${what}: somebody stands by, in nobody's way`);
}
{ const r = region(field(0, 0), field(1, 0), field(2, 0)), was = r.squares.map(q => q.blocks.slice()), without = chooseGroves(r, only(r)), [a, b, c] = r.squares;
  check(!without.length && b.grove && !a.grove && !c.grove, 'the clearing is on the map in the middle of the portion'); check(b.grove.box[2] === SIZES[0][0], 'a large one where there is room'); sound(b, was[1], 'a field');
  const again = region(field(0, 0), field(1, 0), field(2, 0)); chooseGroves(again, only(again)); check(JSON.stringify(again) === JSON.stringify(r), 'the same every time'); }
{ const wood = field(1, 0, (i, j) => (j !== 17 && (i % 11 === 0 || j % 11 === 0) && (i + j) % 5 ? TREE : null)), was = wood.blocks.slice(), r = region(wood); chooseGroves(r, only(r)); if (wood.grove) sound(wood, was, 'in a wood'); else check(false, 'room in a wood'); }
{ const thick = field(1, 0, (i, j) => (j !== 17 && i % 4 === 0 ? TREE : null)), r = region(thick, field(4, 0)); chooseGroves(r, only(r)); check(!r.squares[0].grove && r.squares[1].grove, 'a map without room leaves it to the next one'); }
{ const r = region(field(0, 0, undefined, { secondary:'fortree' }), field(1, 0, undefined, { lot:{} }), field(2, 0, undefined, { logs:{} })); check(chooseGroves(r, only(r)).length === 1, 'a portion without a map for it is named'); }

const s = runPair(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'grass2x2.json')))), room = s.squares.filter(q => !q.look && placeGrove(q, 1)), q = room[0], was = q && q.blocks.slice();
check(s.ok && room.length, `a solved grassland has room on ${room.length} of ${s.squares.length} maps`);
if (q){ const secondary = q.secondary; q.secondary = 'petalburg'; chooseGroves(s, [{ at:q, squares:[q] }]); q.secondary = secondary; sound(q, was, 'a solved map'); }
const C = fs.readFileSync(path.join(__dirname, '../../engine/restorationTasks/files/src/restoration_tasks.c'), 'utf8');
check(C.includes(`#define YOUNG_FIRST   0x${YOUNG.toString(16)}`) && C.includes(`#define YOUNG_COUNT   ${KINDS}\n`) && C.includes(`#define MAX_SAPLINGS  ${MOST}\n`), 'the game has the same numbers');
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
