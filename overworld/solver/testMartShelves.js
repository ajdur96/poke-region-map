// The local shelves of the Poké Marts: which town has which (martShelves.js).
// Usage: node overworld/solver/testMartShelves.js
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib'), M = require('./martShelves.js'), { fromForge } = require('./fromForge.js');
let failures = 0; const check = (ok, name) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); if (!ok) failures++; };
const root = path.join(__dirname, '..', '..'), region = name => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root, 'tests', 'fixtures', 'forge', `${name}.json.gz`))));

{ // the best sum, against every way there is
  let seed = 7; const rnd = () => (seed = (seed*16807) % 2147483647)/2147483647, every = (c, i = 0, used = []) => (i === c.length ? 0 : Math.min(...c[i].map((v, j) => (used.includes(j) ? Infinity : v + every(c, i + 1, [...used, j])))));
  check(Array.from({ length:60 }, (_, k) => { const n = 1 + k % 5, c = Array.from({ length:n }, () => Array.from({ length:6 }, () => rnd() - 0.5)), a = M.assign(c); return new Set(a).size === n && Math.abs(a.reduce((s, j, i) => s + c[i][j], 0) - every(c)) < 1e-9; }).every(Boolean), 'the matching has the best sum of all, 60 times');
}
for (const name of ['arlington', 'cascade', 'denver', 'phoenix']){
  const out = region(name), list = M.martShelves(out), is = M.scores(M.measures(out)), k = t => M.SHELVES.indexOf(t.shelf), high = list.filter((t, i) => is[i][k(t)] > -3 && is.filter(r => r[k(t)] > is[i][k(t)]).length < 3).length, none = list.filter((t, i) => is[i][k(t)] === -3);
  check(list.length === out.towns.filter(t => t.kind !== 'landmark').length && new Set(list.map(t => t.shelf)).size === list.length, `${name}: ${list.length} towns, no two with the same shelf; ${high} are among the first three of their region for theirs${none.length ? `; no town has any of this, so it fell to one: ${none.map(t => `${t.shelf} (${t.name})`).join(', ')}` : ''}`);
  if (process.argv.includes('--list')) console.log(list.map(t => `        ${t.name}: ${t.shelf}`).join('\n'));
}
{ // the test exports hold no land cover, so two regions' saved squares stand in for one (the squares between them, and so the sea round a town, are missing)
  const { ZLC_FIELDS:F, NZ } = require('../../encounters/zoneProfiles.js'), b64 = a => Buffer.from(a.buffer).toString('base64');
  const made = file => {
    const { zones } = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8')), W = 28, H = 15, sub = 4, terrain = new Uint8Array(W*H*sub*sub).fill(1), elev = new Float32Array(W*H*sub*sub), data = new Uint8Array(W*H*NZ), temp = Array(W*H).fill(null), towns = new Map();
    for (const z of zones.filter(z => z.kind !== 'dungeon')){      // a dungeon's floors lie in the square of the map they belong to
      const { x, y } = z.square, i = y*W + x, put = (f, v) => { data[i*NZ + F.indexOf(f)] = Math.round(255*v); }; for (const [f, v] of Object.entries(z.landcover)) put(f, v);
      put('seaWater', z.water.sea); put('lakeWater', z.water.lake); put('freshWater', z.water.fresh); put('riverside', z.shores.riverside); put('beach', z.shores.beach);
      for (let c = 0; c < sub*sub; c++){ const at = (y*sub + ((c/sub) | 0))*W*sub + x*sub + c % sub; const e = z.elevationM || { min:0, max:0, mean:0 }; elev[at] = [e.min, e.max][c] ?? e.mean; if (c >= sub*sub*(1 - z.terrain.sea)) terrain[at] = 0; }
      temp[i] = -z.climate.mix.filter(([k]) => 'DE'.includes(k[0])).reduce((a, [, v]) => a + v, 0);
      if (z.kind === 'town') towns.set(z.owner, [...(towns.get(z.owner) || []), { x, y }]);
    }
    return { emerald:{ width:W, height:H }, editorState:{ terrain:b64(terrain), elev:b64(elev), zoneLc:{ data:b64(data) } }, squareLand:{ temp }, towns:[...towns].map(([name, squares]) => ({ name, kind:'town', squares })), routes:[{ path:zones.filter(z => z.kind === 'route').map(z => z.square) }] };
  };
  for (const [name, file, want] of [['Cascade', 'data/profiles/Cascade_zones.json', { Tacoma:'builtUp', 'Gig Harbor':'beach', Preston:'trees', Paradise:'cold' }], ['Wasatch', 'pyramid/data/wasatch_zones.json', { 'Salt Lake City':'builtUp', Elwood:'crops', 'Silver Summit':'height' }]]){
    const out = made(file), list = M.martShelves(out), is = M.scores(M.measures(out)), k = t => M.SHELVES.indexOf(t.shelf), high = list.filter((t, i) => is[i][k(t)] > -3 && is.filter(r => r[k(t)] > is[i][k(t)]).length < 3).length;
    check(Object.entries(want).every(([n, s]) => (list.find(t => t.name === n) || {}).shelf === s), `${name}, with its land cover: ${high} of ${list.length} towns are among the first three; ${list.map(t => `${t.name} ${t.shelf}`).join(', ')}`);
  }
}
{ // the solver's input carries them, and the engine and the export know the same shelves in the same order
  const fx = fromForge(region('phoenix'), { near:1 }).fixture; check(fx.marts && fx.marts.length === 16 && fx.marts.every(t => M.SHELVES.includes(t.shelf)), 'the region\'s fixture says which town has which shelf');
  const c = fs.readFileSync(path.join(root, 'engine', 'townRooms', 'files', 'src', 'town_mart.c'), 'utf8'), py = fs.readFileSync(path.join(root, 'tools', 'export', 'townRooms.py'), 'utf8'), names = (s, re) => [...s.matchAll(re)].map(m => m[1]);
  check(names(c, /\/\/ shelf (\w+)/g).join() === M.SHELVES.join() && names(py.match(/SHELVES = \[([^\]]*)\]/)[1], /'(\w+)'/g).join() === M.SHELVES.join(), 'the engine and the export have the same 16 shelves in the same order');
}
console.log(failures ? `\n${failures} failed` : '\nall passed'); process.exit(failures ? 1 : 0);
