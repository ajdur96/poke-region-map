// Checks heaths.js, the bare ground and the buried seeds of a shrubland portion. Run: node overworld/solver/testHeaths.js
'use strict';
const fs = require('fs'), path = require('path');
const { chooseHeaths, placeHeath, HEATH, KINDS, MOUNDS, APART, OFF } = require('./heaths.js'), { reached } = require('./lots.js'), { runPair } = require('./runPair.js');
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const N = 36, GRASS = 1 | 3 << 12, TALL = 13 | 3 << 12, TREE = 198 | 1 << 10, DIRT = 289 | 3 << 12, id = b => b & 0x3FF, mine = b => id(b) >= HEATH && id(b) < HEATH + KINDS;
const field = (x, y, block = () => null, more) => ({ x, y, w:N, h:N, blocks:Array.from({ length:N*N }, (_, c) => { const i = c % N, j = (c/N) | 0; return block(i, j) ?? (i < 2 || j < 2 || i > N - 3 || j > N - 3 ? TREE : j === 17 ? DIRT : GRASS); }), ...more });
const region = (...squares) => ({ secondary:'petalburg', squares }), all = r => r.squares.map(({ x, y }) => ({ x, y })), only = r => [{ at:{ x:1, y:0 }, squares:all(r) }];

function sound(q, was, what){
  const { box:[x, y, w, h], mounds, asker } = q.heath, inBox = c => c % N >= x && c % N < x + w && ((c/N) | 0) >= y && ((c/N) | 0) < y + h, gap = ([a, b], [c, d]) => Math.max(Math.abs(a - c), Math.abs(b - d));
  check(q.blocks.every((b, c) => (inBox(c) ? mine(b) && !(b >> 10 & 3) && b >> 12 === 3 && [1, 4, 13].includes(id(was[c])) : b === was[c])), `${what}: heath in a box of ${w} by ${h}, on grass, and nothing else changes`);
  check(w >= 6 && w <= 9 && h >= 6 && h <= 9 && x >= 7 && y >= 5 && x + w <= N - 7 && y + h <= N - 5, `${what}: two beds by two, out of sight of the next map`);
  check(mounds.length === MOUNDS && mounds.every((m, i) => mounds.every((n, j) => i === j || gap(m, n) >= APART)) && mounds.every(([i, j]) => id(q.blocks[j*N + i]) !== 13 && Math.max(x - i, i - x - w + 1, y - j, j - y - h + 1) >= OFF), `${what}: ${MOUNDS} mounds, apart, away from the patch and not in tall grass`);
  const from = q.blocks.findIndex(b => !(b >> 10 & 3) && b >> 12 === 3 && ![1, 4, 13].includes(id(b)) && !mine(b)), stand = new Set([...mounds, asker].map(([i, j]) => j*N + i)), before = reached(was, N, from), after = reached(q.blocks.map((b, c) => (stand.has(c) ? b | 1 << 10 : b)), N, from);
  check([...before].every(c => stand.has(c) || after.has(c)) && [...stand].every(c => [1, -1, N, -N].every(d => after.has(c + d))), `${what}: they are in nobody's way, and can be stood beside`);
}
{ const r = region(field(0, 0), field(1, 0), field(2, 0)), was = r.squares.map(q => q.blocks.slice()), without = chooseHeaths(r, only(r)), [a, b, c] = r.squares;
  check(!without.length && b.heath && !a.heath && !c.heath, 'the bare ground is on the map in the middle of the portion'); sound(b, was[1], 'a field');
  const again = region(field(0, 0), field(1, 0), field(2, 0)); chooseHeaths(again, only(again)); check(JSON.stringify(again) === JSON.stringify(r), 'the same every time'); }
{ const grassy = field(1, 0, (i, j) => (j !== 17 && (i + j) % 3 && i > 1 && j > 1 && i < N - 2 && j < N - 2 ? TALL : null)), was = grassy.blocks.slice(), r = region(grassy); chooseHeaths(r, only(r)); if (grassy.heath) sound(grassy, was, 'a field full of tall grass'); else check(false, 'room in a field full of tall grass'); }
{ const thick = field(1, 0, (i, j) => (j !== 17 && i % 4 === 0 ? TREE : null)), r = region(thick, field(4, 0)); chooseHeaths(r, only(r)); check(!r.squares[0].heath && r.squares[1].heath, 'a map without room leaves it to the next one'); }
{ const r = region(field(0, 0, undefined, { secondary:'fortree' }), field(1, 0, undefined, { lot:{} }), field(2, 0, undefined, { logs:{} })); check(chooseHeaths(r, only(r)).length === 1, 'a portion without a map for it is named'); }

const s = runPair(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'grass2x2.json')))), room = s.squares.filter(q => !q.look && placeHeath(q, 1)), q = room[0], was = q && q.blocks.slice();
check(s.ok && room.length, `a solved grassland has room on ${room.length} of ${s.squares.length} maps`);
if (q){ const secondary = q.secondary; q.secondary = 'petalburg'; chooseHeaths(s, [{ at:q, squares:[q] }]); q.secondary = secondary; sound(q, was, 'a solved map'); }
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
