// O8a tests: regions that aren't a rectangle of squares (Node, picked up by CI).
// Usage: node overworld/solver/testShape.js
'use strict';
const fs = require('fs'), path = require('path');
const S = require('./solver.js'), G = require('./gates.js');
const { REGIONS, makeWoodsFixture, WINDING } = require('./makeFixture.js'), { runPair } = require('./runPair.js');

const ROOT = path.join(__dirname, '..', '..'), load = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const kb = G.withAdded(load(path.join(ROOT, 'overworld', 'metatileKb.json')), load(path.join(ROOT, 'engine', 'bridgeEnds', 'metatiles.json')));
const R = S.loadRules(load(path.join(__dirname, 'rules-rustboro.json'))), fx = load(path.join(__dirname, 'fixtures', 'winding.json')), N = fx.N;
const failures = [], check = (cond, msg) => { if (!cond) failures.push(msg); console.log((cond ? 'PASS ' : 'FAIL ') + msg); };

check(JSON.stringify(REGIONS.winding()) === JSON.stringify(fx), 'winding fixture equals a fresh makeFixture');
const r = runPair(fx, { kb, rules:R });
check(r.ok && r.squares.length === 7, `a region with gaps solves, every opening reached (${r.squares ? r.squares.length : 0} squares, ${r.ms} ms)`);
{ // round a gap, each of the three squares holds the border's trees at the corner they share
  const at = (x, y) => r.squares.find(q => q.x === x && q.y === y), id = (q, x, y) => q.blocks[y*N + x] & 0x3ff; let cells = 0, off = 0;
  const corner = (q, right, down) => { for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++){ const X = right ? N - 1 - x : x, Y = down ? N - 1 - y : y; cells++; if (id(q, X, Y) !== fx.border[Y % 2][X % 2]) off++; } };
  corner(at(0, 0), true, true); corner(at(1, 0), false, true); corner(at(1, 1), false, false);
  check(cells === 108 && off === 0, `three squares round a gap share the border's trees at their corner (${off} of ${cells} tiles differ)`);
}
{
  const out = [8102, 8103, 8104, 8105].map(s => runPair(makeWoodsFixture('w', s, WINDING), { kb, rules:R }));
  check(out.every(o => o.ok), `four more seeds solve (${out.filter(o => o.ok).length} of 4)`);
}
console.log(failures.length ? `\n${failures.length} failed` : '\nall passed');
process.exit(failures.length ? 1 : 0);
