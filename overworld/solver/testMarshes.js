// Checks marshes.js, the drained marsh of a swamp portion and the bare mudflat of a tidal one. Run: node overworld/solver/testMarshes.js
'use strict';
const fs = require('fs'), path = require('path');
const { chooseMarshes, chooseFlats, placeMarsh, PLOT, DITCH, PLOTS, LEAST, POOL, TALL, FLAT, HOLED } = require('./marshes.js'), { reached } = require('./lots.js'), { runPair } = require('./runPair.js');
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const N = 36, GRASS = 1 | 3 << 12, TREE = 198 | 1 << 10, DIRT = 289 | 3 << 12, id = b => b & 0x3FF;
const field = (x, y, block = () => null, more) => ({ x, y, w:N, h:N, blocks:Array.from({ length:N*N }, (_, c) => { const i = c % N, j = (c/N) | 0; return block(i, j) ?? (i < 2 || j < 2 || i > N - 3 || j > N - 3 ? TREE : j === 17 ? DIRT : GRASS); }), ...more });
const region = (...squares) => ({ secondary:'petalburg', squares }), all = r => r.squares.map(({ x, y }) => ({ x, y })), only = r => [{ at:{ x:1, y:0 }, squares:all(r) }], row = m => m.logs.every(([x, y], i) => y === m.logs[0][1] && x === m.logs[0][0] + i*PLOT.w);

function sound(q, was, what){
  const { logs, asker } = q.marsh, plotAt = (i, j) => logs.findIndex(([x, y]) => i >= x - PLOT.left && i <= x + PLOT.right && j >= y - PLOT.up && j <= y + PLOT.down), grass = b => [1, 4, TALL].includes(id(b)) && !(b >> 10 & 3);
  check(logs.length >= LEAST && logs.length <= PLOTS && q.blocks.every((b, c) => { const i = c % N, j = (c/N) | 0, k = plotAt(i, j); if (k < 0) return b === was[c];
    const [x, y] = logs[k], pool = (POOL[j - y - DITCH + 1] || [])[i - x + 1]; return grass(was[c]) && !(b >> 10 & 3) && id(b) === (pool ?? TALL); }), `${what}: ${logs.length} plots of tall grass round a pool, on grass, and nothing else changes`);
  const ring = q.blocks.flatMap((b, c) => { const i = c % N, j = (c/N) | 0; if (plotAt(i, j) >= 0) return []; const by = new Set(); for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) by.add(plotAt(i + x, j + y)); by.delete(-1); return by.size ? [[c, by.size]] : []; });
  check(ring.every(([c]) => grass(was[c]) && c % N >= 6 && c % N < N - 6 && (c/N | 0) >= 4 && (c/N | 0) < N - 4), `${what}: grass for the edge of the dirt, out of sight of the next map`);
  // an edge tile has dirt on one side or at one corner only, so General has a tile for it whichever plots are wet already
  const mixed = ring.filter(([c]) => { const i = c % N, j = (c/N) | 0, k = [[0, 1], [0, -1], [1, 0], [-1, 0]].filter(([x, y]) => plotAt(i + x, j + y) >= 0); return k.length > 1; }); check(!mixed.length && (row(q.marsh) || ring.every(([, n]) => n === 1)), `${what}: the plots lie ${row(q.marsh) ? 'side by side' : 'well apart'}`);
  const shut = new Set([...logs.flatMap(([x, y]) => [y*N + x, ...[-1, 0, 1].map(i => (y + DITCH)*N + x + i)]), asker[1]*N + asker[0]]), from = q.blocks.findIndex(b => !(b >> 10 & 3) && b >> 12 === 3 && ![1, 4, TALL, ...POOL.flat()].includes(id(b)));
  const before = reached(was, N, from), after = reached(q.blocks.map((b, c) => (shut.has(c) ? b | 1 << 10 : b)), N, from);
  check([...before].every(c => shut.has(c) || after.has(c)), `${what}: with every log and ditch in place the player still gets everywhere, behind the logs too`);
  check(id(q.blocks[asker[1]*N + asker[0]]) !== TALL && plotAt(...asker) < 0 && after.has(asker[1]*N + asker[0] + 1), `${what}: somebody stands by`);
}
{ const r = region(field(0, 0), field(1, 0), field(2, 0)), was = r.squares.map(q => q.blocks.slice()), without = chooseMarshes(r, only(r)), [a, b, c] = r.squares;
  check(!without.length && b.marsh && !a.marsh && !c.marsh, 'the drained marsh is on the map in the middle of the portion'); check(row(b.marsh), 'in a row where there is room'); sound(b, was[1], 'a field');
  const again = region(field(0, 0), field(1, 0), field(2, 0)); chooseMarshes(again, only(again)); check(JSON.stringify(again) === JSON.stringify(r), 'the same every time'); }
{ const strips = field(1, 0, (i, j) => (j !== 17 && i % 9 === 0 ? TREE : null)), was = strips.blocks.slice(), r = region(strips); chooseMarshes(r, only(r)); if (strips.marsh) sound(strips, was, 'between rows of trees'); else check(false, 'room between rows of trees'); }
{ const thick = field(1, 0, (i, j) => (j !== 17 && i % 4 === 0 ? TREE : null)), r = region(thick, field(4, 0)); chooseMarshes(r, only(r)); check(!r.squares[0].marsh && r.squares[1].marsh, 'a map without room leaves it to the next one'); }
{ const r = region(field(0, 0, undefined, { secondary:'fortree' }), field(1, 0, undefined, { lot:{} }), field(2, 0, undefined, { logs:{} })); check(chooseMarshes(r, only(r)).length === 1, 'a portion without a map for it is named'); }

const s = runPair(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'grass2x2.json')))), room = s.squares.filter(q => !q.look && placeMarsh(q, 1)), q = room[0], was = q && q.blocks.slice();
check(s.ok && room.length, `a solved grassland has room on ${room.length} of ${s.squares.length} maps`);
if (q){ const secondary = q.secondary; q.secondary = 'petalburg'; chooseMarshes(s, [{ at:q, squares:[q] }]); q.secondary = secondary; sound(q, was, 'a solved map'); }
// the mudflat: smaller plots with a hole in the middle of each
{ const r = region(field(0, 0), field(1, 0), field(2, 0)), was = r.squares[1].blocks.slice(), without = chooseFlats(r, only(r)), q = r.squares[1], { holes, asker } = q.flat || { holes:[] }, at = (i, j) => holes.some(([x, y]) => Math.abs(i - x) <= FLAT.left && Math.abs(j - y) <= FLAT.up);
  check(!without.length && holes.length === HOLED.plots && !q.marsh, `a mudflat with ${holes.length} holes`);
  check(q.blocks.every((b, c) => (at(c % N, (c/N) | 0) ? id(b) === TALL && !(b >> 10 & 3) && id(was[c]) === 1 : b === was[c])), 'tall grass on all of it, and nothing else changes');
  const shut = new Set([...holes, asker].map(([x, y]) => y*N + x)), after = reached(q.blocks.map((b, c) => (shut.has(c) ? b | 1 << 10 : b)), N, 17*N + 10); check([...shut].every(c => [1, -1, N, -N].every(d => after.has(c + d))), 'every hole can be stood beside, from every side');
  check(!chooseMarshes(r, [{ at:{ x:0, y:0 }, squares:[{ x:0, y:0 }, { x:1, y:0 }] }]).length && r.squares[0].marsh && !q.marsh, 'a map has one task'); }
// the numbers in the game's own code
const C = fs.readFileSync(path.join(__dirname, '../../engine/restorationTasks/files/src/restoration_tasks.c'), 'utf8');
check(C.includes(`sDitchPlot = {-${PLOT.left}, -${PLOT.up}, ${PLOT.right}, ${PLOT.down}}`) && C.includes(`#define DITCH_DOWN  ${DITCH} `), 'the game has the same plot');
check(C.includes(`sHolePlot = {-${FLAT.left}, -${FLAT.up}, ${FLAT.right}, ${FLAT.down}}`), 'and the same mudflat');
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
