// O8a tests: a town of three squares in Slateport's look (Node, picked up by the node-tests CI job).
// Usage: node overworld/solver/testMarketTown.js
'use strict';
const fs = require('fs'), path = require('path');
const { loadKb } = require('./loadKb.js'), { REGIONS, MARKET_TOWN, makeCityFixture } = require('./makeFixture.js'), { runPair } = require('./runPair.js'), { deadEnds } = require('./deadEnds.js');

const failures = [], check = (cond, msg) => { if (!cond) failures.push(msg); console.log((cond ? 'PASS ' : 'FAIL ') + msg); };
const fx = REGIONS.marketTown(), kb = loadKb(), N = fx.N, STREET = 529, CONCAVE = [562, 563, 570, 571], DIRT = 289, TENTS = [525, 760], id = b => b & 0x3ff, coll = b => (b >> 10) & 3;
const ONE_EACH = ['pokemonCenter', 'mart', 'market', 'battleTent', 'oceanMuseum'];
check(JSON.stringify(fx) === JSON.stringify(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'marketTown.json'), 'utf8'))), 'marketTown fixture equals a fresh makeFixture');

const seeds = [6302, 6303, 6304], bad = { sights:0, homes:0, street:0, joined:0, stalls:0, shut:0, edge:0, ends:0 }; let passed = 0;
for (const seed of seeds){
  const f = seed === 6302 ? fx : makeCityFixture('t', seed, MARKET_TOWN).fixture, r = runPair(f, { kb }); if (!r.ok){ console.log(seed, r.reject || JSON.stringify([r.gates.technical.issues.slice(0, 3), r.gates.gameplay.issues.slice(0, 3)])); continue; } passed++;
  const town = r.squares.filter((_, i) => f.squares[i].town), all = town.flatMap(q => q.buildings), n = kind => all.filter(b => b.id === kind).length, tiles = town.flatMap(q => q.blocks.map(id));
  if (!ONE_EACH.every(s => n(s) === 1) || n('gym')) bad.sights++; if (n('house') + n('purpleHouse') > 4) bad.homes++;
  if (tiles.filter(t => t === STREET).length < 100 || !CONCAVE.some(t => tiles.includes(t))) bad.street++;
  if (!town.some(q => q.blocks.some((b, c) => [[1, c % N], [N, c >= N]].some(([d, on]) => on && [id(b), id(q.blocks[c - d])].sort().join() === `${DIRT},${STREET}`)))) bad.joined++;
  // the market: its tents stand, and its lowest row is open to the street all along
  for (const q of town) for (const m of q.buildings.filter(b => b.id === 'market')){
    if (!TENTS.every(t => q.blocks.some((b, c) => id(b) === t && c % N >= m.x && c % N < m.x + m.w && ((c/N) | 0) >= m.y && ((c/N) | 0) < m.y + m.h))) bad.stalls++;
    for (let x = m.x; x < m.x + m.w; x++) if (coll(q.blocks[(m.y + m.h - 1)*N + x]) || coll(q.blocks[(m.y + m.h)*N + x])) bad.shut++; }
  // Slateport's own tiles keep off an edge with another square behind it, where the game draws them with that map's tileset
  for (const q of town){ bad.ends += deadEnds(q, N).length; const other = (dx, dy) => f.squares.some((o, i) => o.x === q.x + dx && o.y === q.y + dy && !o.town);
    q.blocks.forEach((b, c) => { const x = c % N, y = (c/N) | 0; if (id(b) >= 512 && ((x < 8 && other(-1, 0)) || (y < 8 && other(0, -1)) || (x >= N - 8 && other(1, 0)) || (y >= N - 8 && other(0, 1)))) bad.edge++; }); }
}
check(passed === seeds.length, `a town of three squares solves and passes the gates (${passed} of ${seeds.length} seeds)`);
check(!bad.sights && !bad.homes, 'it has one each of a Center, Mart, market, Battle Tent and museum, at most four houses and no gym');
check(!bad.street && !bad.joined, "its streets are Slateport's, inner corners too, and run on into the dirt road");
check(!bad.stalls && !bad.shut, 'the market has its tents and is open to the street');
check(!bad.edge, "none of Slateport's tiles stands near a square outside the town");
check(!bad.ends, `no street ends where there is no door (${bad.ends})`);
console.log(failures.length ? `\n${failures.length} failed` : '\nall passed');
process.exit(failures.length ? 1 : 0);
