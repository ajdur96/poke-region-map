// Checks logs.js, the fallen logs of a forest portion. Run: node overworld/solver/testLogs.js [--write OUT.json]
// --write saves the solved woods with logs, for tools/export/solvedRegion.py: tests/fixtures/hollow-logs-package, --name HollowLogs --start 1,1
'use strict';
const fs = require('fs'), path = require('path');
const { chooseLogs, placeLogs, MANY } = require('./logs.js'), { reached } = require('./lots.js'), { runPair } = require('./runPair.js');
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const N = 36, GRASS = 1 | 3 << 12, TREE = 198 | 1 << 10, DIRT = 289 | 3 << 12, id = b => b & 0x3FF;
const field = (x, y, block = () => null, more) => ({ x, y, w:N, h:N, blocks:Array.from({ length:N*N }, (_, c) => { const i = c % N, j = (c/N) | 0; return block(i, j) ?? (i < 2 || j < 2 || i > N - 3 || j > N - 3 ? TREE : j === 17 ? DIRT : GRASS); }), ...more });
const region = (...squares) => ({ secondary:'petalburg', squares }), all = r => r.squares.map(({ x, y }) => ({ x, y }));

{ const r = region(field(0, 0), field(1, 0), field(2, 0)), before = r.squares.map(q => q.blocks.slice()), without = chooseLogs(r, [{ at:{ x:1, y:0 }, squares:all(r) }]), [a, b, c] = r.squares;
  check(!without.length && b.logs && !a.logs && !c.logs, 'the logs lie on the map in the middle of the portion');
  const { at, catcher } = b.logs, cells = at.flatMap(([x, y]) => [0, 1, 2].map(i => y*N + x + i)), met = reached(b.blocks, N, 17*N + 10);
  check(at.length === MANY && cells.every((c, i) => id(b.blocks[c]) === [0x3DD, 0x3E0, 0x3DF][i % 3] && b.blocks[c] >> 10 & 3), `${at.length} logs, hollow in the layout, and nobody walks over them`);
  check(b.blocks.every((v, c) => cells.includes(c) || v === before[1][c]) && cells.every(c => before[1][c] === GRASS), 'nothing else changes, and no path lies under one');
  check(b.blocks.every((v, c) => cells.includes(c) || (v >> 10 & 3) || met.has(c)), 'the player still gets everywhere');
  check(new Set(at.map(p => p[0])).size === MANY && new Set(at.map(p => p[1])).size === MANY, 'they are not in a row');
  check(met.has(catcher[1]*N + catcher[0]) && !cells.includes(catcher[1]*N + catcher[0]), 'somebody stands by'); }
{ const thick = field(1, 0, (i, j) => (j !== 17 && i % 4 === 0 ? TREE : null)), r = region(thick, field(4, 0)); chooseLogs(r, [{ at:{ x:1, y:0 }, squares:all(r) }]); check(!r.squares[0].logs && r.squares[1].logs, 'a map without room leaves them to the next one'); }
{ const r = region(field(0, 0, undefined, { secondary:'fortree' }), field(1, 0, undefined, { lot:{} })); check(chooseLogs(r, [{ at:{ x:0, y:0 }, squares:all(r) }]).length === 1, 'a portion without a map for them is named'); }
{ const wall = field(0, 0, (i, j) => (j > 17 && j < 34 && i > 1 && i < 34 && !(i > 15 && i < 21) ? TREE : j < 17 ? TREE : null)), logs = placeLogs(wall), cells = logs ? new Set(logs.at.flatMap(([x, y]) => [0, 1, 2].map(i => y*N + x + i))) : new Set();
  const b = wall.blocks.map((v, c) => (cells.has(c) ? v | 1 << 10 : v)), met = reached(b, N, 17*N + 10); check(wall.blocks.every((v, c) => (v >> 10 & 3) || cells.has(c) || met.has(c)), 'a narrow glade is not shut off'); }

const s = runPair(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'woods3x3.json')))), kept = path.join(__dirname, '../../tests/fixtures/hollow-logs-package/maps/HollowLogs_1_1.json');
check(s.ok && !chooseLogs(s, [{ at:{ x:1, y:1 }, squares:[{ x:1, y:1 }] }]).length, 'the woods have room for logs');
if (process.argv[2] === '--write') fs.writeFileSync(process.argv[3], JSON.stringify(s));
else { const q = s.squares.find(q => q.x === 1 && q.y === 1), m = JSON.parse(fs.readFileSync(kept)); check(m.blocks.metatile.flat().every((t, c) => t === id(q.blocks[c])), 'tests/fixtures/hollow-logs-package holds them'); }
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
