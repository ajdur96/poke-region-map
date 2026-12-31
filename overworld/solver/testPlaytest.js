// The region to try the restoration tasks in (tools/export/playTask.py): harbor.json solved, with a task on each of three maps in a row. Run:
//   node overworld/solver/testPlaytest.js [--write OUT.json]
// --write saves it for tools/export/solvedRegion.py: tests/fixtures/playtest-package, --name Playtest --start 1,2
'use strict';
const fs = require('fs'), path = require('path');
const { runPair } = require('./runPair.js'), { chooseLots } = require('./lots.js'), { chooseLogs } = require('./logs.js'), { chooseMeadows } = require('./meadows.js');
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };

const s = runPair(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'harbor.json')))), on = (x, y) => s.squares.find(q => q.x === x && q.y === y), only = (x, y) => [{ at:{ x, y }, squares:[{ x, y }] }];
check(s.ok && !chooseLots(s).length && on(1, 1).lot, 'a parking lot in the town');
check(!chooseLogs(s, only(1, 2)).length, 'fallen logs in the forest south of it');
check(!chooseMeadows(s, only(1, 3)).length, 'an overgrown meadow south of that');
if (process.argv[2] === '--write') fs.writeFileSync(process.argv[3], JSON.stringify(s));
else for (const q of s.squares.filter(q => !q.look)) { const m = JSON.parse(fs.readFileSync(path.join(__dirname, `../../tests/fixtures/playtest-package/maps/Playtest_${q.x}_${q.y}.json`))); check(m.blocks.metatile.flat().every((t, c) => t === (q.blocks[c] & 0x3FF)), `tests/fixtures/playtest-package holds ${q.x},${q.y}`); }
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
