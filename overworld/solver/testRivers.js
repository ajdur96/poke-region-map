// Checks rivers.js, the river full of trash. Run: node overworld/solver/testRivers.js
'use strict';
const { chooseRivers, placeRiver, PILES, LEAST } = require('./rivers.js');
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const solid = b => (b >> 10) & 3, N = 36, GRASS = 1 | 3 << 12, WATER = 161 | 1 << 12, TREE = 14 | 1 << 10, at = ([x, y]) => y*N + x, DIR = [1, -1, N, -N];
// grass inside a ring of trees, with water where wet says
const map = wet => ({ x:2, y:3, w:N, h:N, secondary:'petalburg', blocks:Array.from({ length:N*N }, (_, c) => { const x = c % N, y = (c/N) | 0; return wet(x, y) ? WATER : x < 2 || y < 2 || x > 33 || y > 33 ? TREE : GRASS; }) });
const where = [{ at:{ x:2, y:3 }, squares:[{ x:2, y:3 }] }];
const MAPS = { 'a wide river':map(x => x > 13 && x < 22), 'a stream':map((x, y) => y > 15 && y < 20), 'a stream of two tiles':map((x, y) => y > 15 && y < 18), 'a bend':map((x, y) => (x > 15 && x < 20 && y < 22) || (y > 17 && y < 22 && x > 15)) };
for (const [name, q] of Object.entries(MAPS)){
  const was = q.blocks.slice(), left = chooseRivers({ secondary:'petalburg', squares:[q] }, where); if (left.length){ check(false, `${name}: room for the trash`); continue; }
  const { piles, asker } = q.river, most = name === 'a stream of two tiles' ? LEAST : PILES, B = q.blocks, trash = piles.flat().map(at), shut = new Set(trash), water = B.flatMap((b, c) => (b === WATER ? [c] : [])), all = new Set(water);
  check(piles.length >= most && new Set(trash).size === 2*piles.length && piles.every(p => p.length === 2) && trash.every(c => all.has(c)), `${name}: ${piles.length} piles of two, all afloat`);
  check(B.every((b, c) => b === was[c]), `${name}: the map stays as it is`);
  const met = new Set([water.find(c => !shut.has(c))]); for (const c of met) for (const d of DIR) if (all.has(c + d) && !shut.has(c + d) && !(Math.abs(d) === 1 && ((c + d)/N | 0) !== (c/N | 0))) met.add(c + d);
  check(met.size === water.length - trash.length && trash.every(c => DIR.some(d => met.has(c + d))), `${name}: the player gets everywhere, and to each piece`);
  check(!solid(B[at(asker)]) && !all.has(at(asker)), `${name}: whoever asks stands on land`);
}
check(!placeRiver(map(() => false)) && !placeRiver(map((x, y) => x > 28 && y > 28)), 'no room without water, or with next to none');
check(!placeRiver(map((x, y) => y === 17)), 'nor where the trash would shut the river');
{ const q = map(x => x > 13 && x < 22); q.lake = {}; check(chooseRivers({ secondary:'petalburg', squares:[q] }, where).length === 1, 'never on a map with another task'); }
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
