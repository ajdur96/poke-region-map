// Checks shores.js, the littered bank of a shoreline. Run: node overworld/solver/testShores.js
'use strict';
const { chooseShores, placeShore, nearest, HEAPS, LITTER, KINDS } = require('./shores.js');
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const id = b => b & 0x3FF, solid = b => (b >> 10) & 3, N = 36, GRASS = 1 | 3 << 12, WATER = 161 | 1 << 12, TREE = 14 | 1 << 10, at = ([x, y]) => y*N + x, DIR = [1, -1, N, -N];
// grass inside a ring of trees, with water where wet says and a wall where shut says
const map = (wet, shut = () => false) => ({ x:2, y:3, w:N, h:N, secondary:'petalburg', blocks:Array.from({ length:N*N }, (_, c) => { const x = c % N, y = (c/N) | 0; return x < 2 || y < 2 || x > 33 || y > 33 || shut(x, y) ? TREE : wet(x, y) ? WATER : GRASS; }) });
const MAPS = { 'a coast on the right':map(x => x > 22), 'a bay from the top':map((x, y) => y < 14 && x > 10 && x < 26), 'a river':map(x => x > 16 && x < 21), 'a coast behind a gap':map(x => x > 22, (x, y) => x === 20 && y !== 17) };
for (const [name, q] of Object.entries(MAPS)){
  const was = q.blocks.slice(), left = chooseShores({ secondary:'petalburg', squares:[q] }, [{ at:{ x:2, y:3 }, squares:[{ x:2, y:3 }] }]); if (left.length){ check(false, `${name}: room for the heaps`); continue; }
  const { heaps, asker } = q.shore, B = q.blocks, marked = B.flatMap((b, c) => (id(b) >= LITTER && id(b) < LITTER + KINDS ? [c] : []));
  check(heaps.length === HEAPS && heaps.every(h => !solid(B[at(h)]) && DIR.some(d => B[at(h) + d] >> 12 === 1 && !solid(B[at(h) + d]))), `${name}: every heap is beside open water`);
  check(marked.length >= HEAPS && B.every((b, c) => b === was[c] || (marked.includes(c) && (b & ~0x3FF) === (was[c] & ~0x3FF) && id(was[c]) === 1)), `${name}: only grass is marked, ${marked.length} tiles`);
  check(heaps.every((h, k) => marked.some(c => nearest(c % N, (c/N) | 0, heaps) === k)) && !marked.some(c => heaps.some(h => at(h) === c) || at(asker) === c), `${name}: litter round every heap, none under one`);
  const shut = new Set([...heaps.map(at), at(asker)]), walk = shut => { const met = new Set([3*N + 3]); for (const c of met) for (const d of DIR) if (!met.has(c + d) && !shut.has(c + d) && !solid(B[c + d]) && B[c + d] >> 12 === 3) met.add(c + d); return met; }, met = walk(shut);
  check([...walk(new Set())].every(c => shut.has(c) || met.has(c)) && [...shut].every(c => DIR.some(d => met.has(c + d))), `${name}: they block nobody's way, and each can be got at`);
}
check(!placeShore(map(() => false)) && !placeShore(map((x, y) => x > 28 && y > 28)), 'no room without water, or with next to none');
{ const q = map(x => x > 22); q.reef = {}; check(chooseShores({ secondary:'petalburg', squares:[q] }, [{ at:{ x:2, y:3 }, squares:[{ x:2, y:3 }] }]).length === 1, 'never on a map with another task'); }
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
