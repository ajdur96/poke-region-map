// Checks lots.js, the abandoned parking lot of every town. Run: node overworld/solver/testLots.js
'use strict';
const { chooseLots, room, towns, reached } = require('./lots.js'), { DRAWN } = require('./cityParks.js');
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const N = 36, GRASS = 1 | 3 << 12, WALL = 198 | 1 << 10, DIRT = 289 | 3 << 12, id = b => b & 0x3FF, solid = b => (b >> 10) & 3;
// a town square: a rim of trees, a street across, open ground elsewhere but what `block` puts there
const town = (x, y, block = () => null) => ({ x, y, w:N, h:N, buildings:[{}], blocks:Array.from({ length:N*N }, (_, c) => { const i = c % N, j = (c/N) | 0; return block(i, j) ?? (i < 2 || j < 2 || i > N - 3 || j > N - 3 ? WALL : j > 15 && j < 19 ? DIRT : GRASS); }) });
const region = (...squares) => ({ secondary:'petalburg', squares });

const r = region(town(0, 0), town(5, 0), town(0, 5), { ...town(1, 0), buildings:undefined }), before = r.squares.map(q => q.blocks.slice()), without = chooseLots(r), lots = r.squares.filter(q => q.lot);
check(!without.length && lots.length === 3 && !r.squares[3].lot, 'every town has one lot, and a route none');
check(new Set(lots.map(q => q.lot.park)).size === 3, 'no two are the same park');
for (const q of lots){ const { x, y, w, h, gardener:[gx, gy], park } = q.lot, was = before[r.squares.indexOf(q)], p = DRAWN.find(p => p.name === park), inside = c => c % N >= x && c % N < x + w && ((c/N) | 0) >= y && ((c/N) | 0) < y + h;
  check(q.blocks.every((b, c) => inside(c) || b === was[c]) && was.every((b, c) => !inside(c) || b === GRASS), `${park}: nothing outside the lot changes, and no street is under it`);
  check(p.cells.every((t, i) => id(q.blocks[(y + ((i/w) | 0))*N + x + i % w]) === (t ?? 1)), `${park}: the park is drawn whole`);
  const met = reached(q.blocks, N, 17*N + 10); check(!inside(gy*N + gx) && met.has(gy*N + gx) && q.blocks.every((b, c) => inside(c) || solid(b) || met.has(c)), `${park}: the gardener stands beside it, and the rest of the town can still be walked`); }
const [q] = r.squares; check(q.lot.x + q.lot.w <= N - 7, 'the lot keeps out of sight of the next map');
check(towns(region(town(0, 0), town(1, 0), town(1, 1), town(3, 3))).length === 2, 'squares side by side are one town');
check(chooseLots(region(town(0, 0, (i, j) => (i % 6 === 0 && i ? WALL : null)))).length === 1, 'a town without room is named');
{ const deck = region({ ...town(0, 0), deck:{} }); check(chooseLots(deck).length === 1 && !deck.squares[0].lot, 'no lot under the Cycling Road'); }
const spot = room(N, (x, y) => x > 8 && x < 24 && y > 8 && y < 20, 0.5); check(spot && spot.x > 8 && spot.y > 8 && spot.x + spot.w <= 24 && spot.y + spot.h <= 20 && spot.w === 14, 'room for a lot is found before a town is solved');
check(room(N, (x, y) => x > 9 && x < 19 && y > 9 && y < 16, 0.5) === null && room(N, (x, y) => x > 9 && x < 19 && y > 9 && y < 16, 0.5, () => true) !== null, 'a street may run right along it');
check(room(N, (x, y) => x % 9 !== 0, 0.5) === null, 'none where nothing fits');
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
