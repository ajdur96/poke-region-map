// O8a tests: the drawings of a city's parks (Node, picked up by the node-tests CI job).
// Usage: node overworld/solver/testParks.js
'use strict';
const fs = require('fs'), path = require('path');
const { PARKS, DRAWN, YARDS, PATTERNS, TALL, WALKED, plantBlocks, placeParks } = require('./cityParks.js'), { loadRules, townKit } = require('./solver.js'), { POST } = require('./cityLay.js');
const R = loadRules(JSON.parse(fs.readFileSync(path.join(__dirname, 'rules-rustboro.json'), 'utf8')));
const failures = [], check = (cond, msg) => { if (!cond) failures.push(msg); console.log((cond ? 'PASS ' : 'FAIL ') + msg); };

const kit = townKit(R), grass = R.states.findIndex(s => s.free && s.id === 1), state = id => id === 1 ? grass : kit.laid(id), legal = (d, a, b) => kit.legal(d, state(a), state(b));
{ const bad = [];                                 // each on open grass
  for (const [p, name] of [...DRAWN.map(p => [p, p.name]), ...YARDS.map((p, k) => [p, `yard ${k}`])]){ const at = (x, y) => x < 0 || y < 0 || x >= p.w || y >= p.h ? 1 : p.cells[y*p.w + x] ?? 1;
    for (let y = -1; y <= p.h; y++) for (let x = -1; x <= p.w; x++) for (const [d, a] of [[0, at(x + 1, y)], [1, at(x, y + 1)]]) if (!legal(d, at(x, y), a)) bad.push(`${name} (${x}, ${y}) ${at(x, y)} ${d ? 'over' : 'beside'} ${a}`); }
  check(!bad.length, `every pair of tiles in a park is one Emerald shows${bad.length ? ': ' + [...new Set(bad.map(b => b.replace(/\(.*\) /, '')))].slice(0, 30).join('; ') : ''}`); }
{ const bad = [];                                 // a garden stands in its fence, open below in the middle
  for (const [k, p] of YARDS.entries()){ const rows = [[POST.tl, ...Array(p.w).fill(POST.rail), POST.tr], ...Array.from({ length:p.h }, (_, y) => [POST.post, ...p.cells.slice(y*p.w, (y + 1)*p.w).map(t => t ?? 1), POST.post]), [POST.bl, ...Array.from({ length:p.w }, (_, x) => x > 0 && x < p.w - 1 ? 1 : POST.rail), POST.br]];
    rows.forEach((r, y) => r.forEach((t, x) => { if (x + 1 < r.length && !legal(0, t, r[x + 1])) bad.push(`yard ${k}: ${t} beside ${r[x + 1]}`); if (rows[y + 1] && !legal(1, t, rows[y + 1][x])) bad.push(`yard ${k}: ${t} over ${rows[y + 1][x]}`); })); }
  check(!bad.length, `every garden fits its fence${bad.length ? ': ' + bad.join('; ') : ''}`); }
check(Object.values(PARKS).every(t => new Set(t.trim().split('\n').map(r => r.length)).size === 1), 'every drawing is a whole rectangle');
check(new Set(DRAWN.map(p => p.cells.join())).size === DRAWN.length && DRAWN.length >= 28, `${DRAWN.length} parks, no two alike`);
check(DRAWN.every(p => p.cells.filter(t => t === TALL).length >= 4), 'tall grass in every park');
{ const shut = DRAWN.filter(p => { const w = p.w + 2, h = p.h + 2, free = c => { const x = c % w - 1, y = ((c/w) | 0) - 1, t = x < 0 || y < 0 || x >= p.w || y >= p.h ? null : p.cells[y*p.w + x]; return t === null || t === 2 || WALKED.includes(t); };
    const met = new Set([0]); for (const c of met) for (const d of [c % w ? c - 1 : -1, c % w < w - 1 ? c + 1 : -1, c - w, c + w]) if (d >= 0 && d < w*h && free(d)) met.add(d);
    return Array.from({ length:w*h }, (_, c) => c).some(c => free(c) && !met.has(c)); });
  check(!shut.length, `the player can walk all of every park${shut.length ? ': not ' + shut.map(p => p.name) : ''}`); }
{ const N = 36, laid = PATTERNS.map(p => plantBlocks(N, p, () => true).join('')); check(new Set(laid).size === PATTERNS.length, 'every pattern of blocks looks different');
  const used = new Set(), all = [0, 1, 2].flatMap(city => placeParks({ M:2*N, N, at:() => true, by:() => true, middle:[N, N], used, city, rnd:(...k) => (Math.abs(Math.sin(k.reduce((a, v) => a*31 + v, city + 1)))*1e4) % 1 }));
  check(all.length === 24 && new Set(all.map(p => p.name)).size === 24, `three cities of four squares have ${all.length} parks, each of them once`); }
console.log(failures.length ? `\n${failures.length} failed` : '\nall passed');
process.exit(failures.length ? 1 : 0);
