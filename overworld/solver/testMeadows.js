// Checks meadows.js, the overgrown meadow of a grassland portion. Run: node overworld/solver/testMeadows.js [--write OUT.json]
// --write saves the solved grassland with one, for tools/export/solvedRegion.py: tests/fixtures/meadow-package, --name Meadow --start 0,0
'use strict';
const fs = require('fs'), path = require('path');
const { chooseMeadows, placeMeadow, patchOf, MEADOW } = require('./meadows.js'), { reached } = require('./lots.js'), { runPair } = require('./runPair.js');
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const N = 36, GRASS = 1 | 3 << 12, TREE = 198 | 1 << 10, DIRT = 289 | 3 << 12, id = b => b & 0x3FF, mine = b => id(b) >= MEADOW && id(b) < MEADOW + 3;
const field = (x, y, block = () => null, more) => ({ x, y, w:N, h:N, blocks:Array.from({ length:N*N }, (_, c) => { const i = c % N, j = (c/N) | 0; return block(i, j) ?? (i < 2 || j < 2 || i > N - 3 || j > N - 3 ? TREE : j === 17 ? DIRT : GRASS); }), ...more });
const region = (...squares) => ({ secondary:'petalburg', squares }), all = r => r.squares.map(({ x, y }) => ({ x, y })), shut = (b, extra) => b.map((v, c) => (mine(v) || c === extra ? v | 1 << 10 : v));

{ const r = region(field(0, 0), field(1, 0), field(2, 0)), before = r.squares.map(q => q.blocks.slice()), without = chooseMeadows(r, [{ at:{ x:1, y:0 }, squares:all(r) }]), [a, b, c] = r.squares, m = b.meadow;
  check(!without.length && m && !a.meadow && !c.meadow, 'the meadow lies on the map in the middle of the portion');
  const cells = b.blocks.flatMap((v, i) => (mine(v) ? [i] : [])), met = reached(shut(b.blocks), N, 17*N + 10);
  check(cells.length > 60 && cells.every(i => i % N >= m.x && i % N < m.x + m.w && ((i/N) | 0) >= m.y && ((i/N) | 0) < m.y + m.h && !(b.blocks[i] >> 10 & 3)), `${cells.length} tiles in a box of ${m.w} by ${m.h}, all to be walked on`);
  check(m.x >= 7 && m.y >= 5 && m.x + m.w <= N - 7 && m.y + m.h <= N - 5, 'out of sight of the next map');
  check(b.blocks.every((v, i) => mine(v) || v === before[1][i]) && cells.every(i => before[1][i] === GRASS), 'nothing else changes, and no path lies under it');
  check(b.blocks.every((v, i) => mine(v) || (v >> 10 & 3) || met.has(i)), 'the player still gets everywhere while it is overgrown');
  check(new Set(cells.map(i => patchOf(m, i % N, (i/N) | 0))).size === 6, 'six patches');
  check([1, 2, 3].map(t => cells.filter(i => id(b.blocks[i]) === MEADOW + t - 1).length).every(n => n > 8), 'short grass, flowers and tall grass');
  const stand = m.asker[1]*N + m.asker[0], past = reached(shut(b.blocks, stand), N, 17*N + 10); check(met.has(stand) && [...met].every(i => i === stand || past.has(i)), 'somebody stands by, in nobody\'s way'); }
{ const thick = field(1, 0, (i, j) => (j !== 17 && i % 4 === 0 ? TREE : null)), r = region(thick, field(4, 0)); chooseMeadows(r, [{ at:{ x:1, y:0 }, squares:all(r) }]); check(!r.squares[0].meadow && r.squares[1].meadow, 'a map without room leaves it to the next one'); }
{ const r = region(field(0, 0, undefined, { secondary:'slateport' }), field(1, 0, undefined, { lot:{} }), field(2, 0, undefined, { logs:{} })); check(chooseMeadows(r, [{ at:{ x:0, y:0 }, squares:all(r) }]).length === 1, 'a portion without a map for it is named'); }
{ const glade = field(0, 0, (i, j) => (j < 17 ? TREE : j > 17 && (i < 12 || i > 23) ? TREE : null)), m = placeMeadow(glade), cells = new Set(m ? m.cells : []), met = reached(glade.blocks.map((v, c) => (cells.has(c) ? v | 1 << 10 : v)), N, 17*N + 10);
  check(glade.blocks.every((v, c) => (v >> 10 & 3) || cells.has(c) || met.has(c)), 'a narrow glade is not shut off'); }

const s = runPair(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'grass2x2.json'))));
check(s.ok && !chooseMeadows(s, [{ at:{ x:0, y:0 }, squares:[{ x:0, y:0 }] }]).length, 'a solved grassland has room');
if (process.argv[2] === '--write') fs.writeFileSync(process.argv[3], JSON.stringify(s));
else { const q = s.squares.find(q => !q.x && !q.y), m = JSON.parse(fs.readFileSync(path.join(__dirname, '../../tests/fixtures/meadow-package/maps/Meadow_0_0.json'))); check(m.blocks.metatile.flat().every((t, c) => t === id(q.blocks[c])), 'tests/fixtures/meadow-package holds it'); }
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
