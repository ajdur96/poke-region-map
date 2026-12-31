// Checks rings.js, the tide pools of a built shoreline portion. Run: node overworld/solver/testRings.js
'use strict';
const fs = require('fs'), path = require('path');
const { chooseRings, placeRings, GRASS, ROCK, POOL, SIDE, RINGS, SHOVE, GAPS } = require('./rings.js'), { reached } = require('./lots.js'), { runPair } = require('./runPair.js');
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const N = 36, LAWN = 1 | 3 << 12, TREE = 198 | 1 << 10, DIRT = 289 | 3 << 12, SEA = 170 | 1 << 12, id = b => b & 0x3FF;
const field = (x, y, block = () => null, more) => ({ x, y, w:N, h:N, blocks:Array.from({ length:N*N }, (_, c) => { const i = c % N, j = (c/N) | 0; return block(i, j) ?? (i < 2 || j < 2 || i > N - 3 || j > N - 3 ? TREE : i > 26 ? SEA : j === 17 && i < 5 ? DIRT : LAWN); }), ...more });
const region = (...squares) => ({ secondary:'petalburg', squares }), only = r => [{ at:{ x:1, y:0 }, squares:r.squares.map(({ x, y }) => ({ x, y })) }];

function sound(q, was, what){
  const { rings, asker } = q.rings, tile = ([x, y]) => y*N + x, box = r => new Set(Array.from({ length:SIDE*SIDE }, (_, k) => tile([r.at[0] + k % SIDE, r.at[1] + ((k/SIDE) | 0)]))), all = new Set(rings.flatMap(r => [...box(r)])), DIR = [1, -1, N, -N], ROUND = [-N - 1, -N, -N + 1, -1, 1, N - 1, N, N + 1];
  check(rings.length <= RINGS && all.size === rings.length*SIDE*SIDE && q.blocks.every((b, c) => all.has(c) || b === was[c]) && rings.every(({ at:[x, y] }) => [...Array(16).keys()].every(k => { const i = k % SIDE, j = (k/SIDE) | 0, inside = (POOL[j - 1] || [])[i - 1], b = q.blocks[tile([x + i, y + j])]; return inside === undefined ? id(b) === ROCK && b >> 10 & 3 : id(b) === inside && !(b >> 10 & 3); })), `${what}: ${rings.length} closed rings with water in them, and nothing else changes`);
  const near = r => [...box(r)].some(c => was.some((b, w) => b >> 12 === 1 && !(b >> 10 & 3) && Math.max(Math.abs(w % N - c % N), Math.abs(((w/N) | 0) - ((c/N) | 0))) <= 7)); check(rings.every(near) && [...all].every(c => GRASS.includes(id(was[c]))), `${what}: on grass, near the water`);
  const open = c => !(was[c] >> 10 & 3) && was[c] >> 12 === 3, lies = c => !all.has(c) && open(c) && ROUND.every(d => all.has(c + d) || open(c + d));
  // whatever way the player shoves it, and whoever asks for help standing where they stand, there is always a way on into the gap
  const who = tile(asker), slide = (c, d, goal) => { if (all.has(c - d) || c - d === who) return c; for (let n = 0; n < SHOVE && c !== goal && c + d !== who && (c + d === goal || lies(c + d)); n++) c += d; return c; };
  check(rings.every((r, k) => { const goal = tile([r.at[0] + GAPS[k][0], r.at[1] + GAPS[k][1]]), met = new Set([tile(r.stone)]), next = new Map(); for (const c of met){ next.set(c, c === goal ? [] : DIR.map(d => slide(c, d, goal))); next.get(c).forEach(v => met.add(v)); } const sure = new Set([goal]); for (let more = true; more;){ more = false; for (const c of met) if (!sure.has(c) && next.get(c).some(v => sure.has(v))){ sure.add(c); more = true; } } return !all.has(tile(r.stone)) && sure.size === met.size && !DIR.some(d => slide(tile(r.stone), d, goal) === goal); }), `${what}: every rock can always be shoved into its gap, past whoever asks, and never with the first shove`);
  const from = was.findIndex(b => !(b >> 10 & 3) && b >> 12 === 3 && !GRASS.includes(id(b))), shut = q.blocks.map((b, c) => (all.has(c) || c === tile(asker) ? b | 1 << 10 : b)), after = reached(shut, N, from); check([...reached(was, N, from)].every(c => all.has(c) || c === tile(asker) || after.has(c)), `${what}: nothing is cut off by the rings or by who stands there`);
}
{ const r = region(field(0, 0), field(1, 0), field(2, 0)), was = r.squares.map(q => q.blocks.slice()), without = chooseRings(r, only(r)), [a, b, c] = r.squares;
  check(!without.length && b.rings && !a.rings && !c.rings, 'the rings are on the map in the middle of the portion'); check(b.rings.rings.length === RINGS, 'three where there is room'); sound(b, was[1], 'a field by the sea');
  const again = region(field(0, 0), field(1, 0), field(2, 0)); chooseRings(again, only(again)); check(JSON.stringify(again) === JSON.stringify(r), 'the same every time'); }
{ const wood = field(1, 0, (i, j) => (i < 27 && i % 13 === 0 && j % 4 && j !== 17 ? TREE : null)), was = wood.blocks.slice(), r = region(wood); chooseRings(r, only(r)); if (wood.rings) sound(wood, was, 'between trees'); else check(false, 'room between trees'); }
{ const dry = field(1, 0, i => (i > 26 && i < N - 2 ? LAWN : null)), r = region(dry, field(4, 0)); chooseRings(r, only(r)); check(!dry.rings && r.squares[1].rings, 'a map without water leaves it to the next one'); }
{ const r = region(field(0, 0, undefined, { lot:{} }), field(1, 0, undefined, { shore:{} }), field(2, 0, () => null, { buildings:[{}] })); check(chooseRings(r, only(r)).length === 1, 'a portion without a map for it is named'); }

const s = runPair(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'rivers3x3.json')))), room = s.squares.filter(q => !q.look && !(q.buildings || []).length && placeRings(q, 1)), q = room[0], was = q && q.blocks.slice();
check(s.ok && room.length, `a solved river country has room on ${room.length} of ${s.squares.filter(q => !q.look).length} maps`); if (q){ chooseRings(s, [{ at:q, squares:[q] }]); sound(q, was, 'a solved map'); }
const C = fs.readFileSync(path.join(__dirname, '../../engine/restorationTasks/files/src/restoration_tasks.c'), 'utf8');
check(C.includes(`#define RING_SIDE  ${SIDE} `) && C.includes(`#define SHOVE        ${SHOVE} `) && C.includes(`sRingGaps[MAX_RINGS] = {${GAPS.map(g => `{${g.join(', ')}}`).join(', ')}}`), 'the game has the same numbers');
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
