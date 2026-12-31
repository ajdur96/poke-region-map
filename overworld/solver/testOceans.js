// Checks oceans.js, the lost net in the open ocean. Run: node overworld/solver/testOceans.js
'use strict';
const { chooseOceans, placeNet, ROUND, SEA_NET } = require('./oceans.js'), { NET } = require('./lakes.js');
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const N = 36, WATER = 161 | 1 << 12, ROCK = 14 | 1 << 10, where = [{ at:{ x:2, y:3 }, squares:[{ x:2, y:3 }] }];
const map = dry => ({ x:2, y:3, w:N, h:N, secondary:'petalburg', blocks:Array.from({ length:N*N }, (_, c) => (dry(c % N, (c/N) | 0) ? ROCK : WATER)) });
const MAPS = { 'open sea':map(() => false), 'rocks about':map((x, y) => (x*7 + y*3) % 29 === 0 && (x < 10 || x > 26)), 'a strait':map(x => x < 12 || x > 23), 'sea with an island':map((x, y) => x > 20 && y > 18 && x < 28 && y < 28) };
for (const [name, q] of Object.entries(MAPS)){
  const was = q.blocks.slice(); if (chooseOceans({ secondary:'petalburg', squares:[q] }, where).length){ check(false, `${name}: room for the net`); continue; }
  const { box:[x, y, w, h], middle, asker } = q.net, inside = (i, j, r = 0) => i >= x - r && j >= y - r && i < x + w + r && j < y + h + r, part = (v, from, size) => ((v - from)*3/size) | 0;
  check(q.blocks.every((b, c) => (inside(c % N, (c/N) | 0) ? b === (NET | 1 << 12) : b === was[c])), `${name}: a net of ${w} by ${h}, and nothing else changes`);
  check(was.every((b, c) => !inside(c % N, (c/N) | 0, ROUND) || b === WATER), `${name}: open water all round it`);
  check(part(middle[0], x, w) === 1 && part(middle[1], y, h) === 1, `${name}: who is caught is in the middle part`);
  check(!inside(...asker, 1) && inside(...asker, ROUND) && was[asker[1]*N + asker[0]] === WATER, `${name}: whoever asks is near, and out of the way`);
}
check(!placeNet(map(x => x > 12)) && !placeNet(map(() => true)), 'no room in a narrow strip, or without water');
{ const q = map(() => false); q.reef = {}; check(chooseOceans({ secondary:'petalburg', squares:[q] }, where).length === 1, 'never on a map with another task'); }
{ const sea = () => { const q = map(() => false); q.blocks = q.blocks.map(b => b & ~0x3FF | 368); return q; }, q = sea(), none = chooseOceans({ secondary:'petalburg', squares:[q] }, where).length, [x, y, w, h] = (q.net || { box:[0, 0, 0, 0] }).box;
  check(!none && q.blocks.every((b, c) => b === ((c % N >= x && c % N < x + w && c/N >= y && c/N < y + h ? SEA_NET : 368) | 1 << 12)), 'on dark open sea too, with the mark for that');
  check(chooseOceans({ secondary:'fortree', squares:[{ ...sea(), secondary:'fortree' }] }, where).length === 1, 'but not where the tileset has no net for it'); }
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
