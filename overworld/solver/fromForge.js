// The Forge's region export ("JSON", regionMap.json) made into the solver's input: the plan fromPlan.js reads, and from it the fixture.
// cyclingPlan.js finds how the Cycling Road fits in.
//
//   land      overworldGen.js plans the masses and the routes from the terrain, cover, water and elevation saved with the region
//   towns     a town of several squares stays one place (cityPlan.js); one of kind "city" has a gym
//   landmarks dungeons and trailheads by their kind; a lake is the water itself
//   routes    each with its squares and how much of it follows real roads, which decides where dirt roads run
//   cycling   the Cycling Road the Forge picked. A region always has a bike shop (owner, 2026-12-29)
//   day care  in the smallest town it fits in (dayCare.js). Not with --near: a part of a region doesn't tell which town that is, or what lies to its north
//   marts     each town's Poké Mart has a local shelf of its own (martShelves.js)
//
// Usage: node overworld/solver/fromForge.js regionMap.json OUT.json [--near N]
//   --near N: only the squares within N of the Cycling Road, for a quick look at it
'use strict';
const fs = require('fs'), path = require('path');
const OG = require('../overworldGen.js'), SquareLand = require('../../src/forge/squareLand.js');
const { cyclingPlan } = require('./cyclingPlan.js');
const { martShelves } = require('./martShelves.js'), { ZLC_FIELDS, NZ } = require('../../encounters/zoneProfiles.js');

const BORDER = [[198, 199], [199, 198]], LAKES = ['lake'], SEA_SHARE = 0.6;
const bytes = s => (s ? Uint8Array.from(Buffer.from(s, 'base64')) : null);
const floats = s => { const b = bytes(s); return b && new Float32Array(b.buffer); };

// An export -> { plan, seed }
function readForge(out){
  const e = out.editorState; if (out.format !== 'regionMapForge/v2' || !e) throw new Error('not a region exported by the Forge');
  if (!out.routes.every(r => r.path)) throw new Error('this export does not say where its routes run; load it in the Forge and export it again');
  const gridW = out.emerald.width, gridH = out.emerald.height, terrain = bytes(e.terrain), sub = Math.round(Math.sqrt(terrain.length/(gridW*gridH))), land = SquareLand.read(out, ZLC_FIELDS);
  const cover = bytes(e.cover) || new Uint8Array(terrain.length), paint = bytes(e.coverPaint), ERASE = 255; if (paint) paint.forEach((v, i) => { if (v) cover[i] = v === ERASE ? 0 : v; });
  const towns = out.towns.map(t => ({ ...e.towns.find(o => o.id === t.id), squares:t.squares })), places = towns.filter(t => t.kind !== 'landmark'), marks = towns.filter(t => t.kind === 'landmark');
  const routes = out.routes.map((r, id) => ({ id, name:r.name, squares:r.path })), links = routes.flatMap(r => r.squares.slice(1).map((b, k) => ({ a:r.squares[k], b })));
  for (const { squares } of places) for (const a of squares) for (const b of squares) if (b.x - a.x + b.y - a.y === 1 && (a.x === b.x || a.y === b.y)) links.push({ a, b });
  const inp = { seed:e.seed || 0, N:36, gridW, gridH, sub, terrain, cover, lake:lakeOf(out, sub), river:bytes(e.river), elev:floats(e.elev), ndvi:bytes(e.ndvi), climate:bytes(e.climate), kmPerSquare:land.kmPerSquare, links, routes, roads:[],
    townSquares:places.flatMap(t => t.squares), towns:places.map(t => ({ id:t.id, name:t.name, squares:t.squares })) };
  const masses = OG.planMasses(inp), rp = OG.planRoutes(inp, masses), zlc = e.zoneLc && bytes(e.zoneLc.data), tree = ZLC_FIELDS.indexOf('tree');
  const sea = (x, y) => { let n = 0; for (let c = 0; c < sub*sub; c++) if (terrain[(y*sub + ((c/sub) | 0))*gridW*sub + x*sub + c % sub] === 0) n++; return n >= SEA_SHARE*sub*sub; };
  return { seed:inp.seed, plan:{ per:rp.per, cw:masses.CW, ch:masses.CH, mass:Array.from(masses.mass), squares:rp.squares,
    cities:places.map(t => ({ name:t.name, kind:t.kind, squares:t.squares, ...(t.id === e.startId ? { start:true } : {}) })),
    landmarks:marks.filter(t => !LAKES.includes(t.lmKind)).map(t => ({ x:t.x, y:t.y, kind:t.lmKind, ...(t.dungeon && t.dungeon.goes ? { goes:t.dungeon.goes } : {}) })),
    routes:out.routes.map(r => ({ squares:r.path, roadShare:r.roadFollowPct/100 })),
    ocean:Array.from({ length:gridW*gridH }, (_, i) => ({ x:i % gridW, y:(i/gridW) | 0 })).filter(q => sea(q.x, q.y)),
    ...land, terrain, ...(zlc && tree >= 0 ? { trees:Array.from({ length:gridW*gridH }, (_, i) => zlc[i*NZ + tree]/255) } : {}),
    cyclingRoad:out.cyclingRoad } };
}
// the lakes, which an export keeps only in its rows of letters
function lakeOf(out, sub){ const w = out.emerald.width*sub, lake = new Uint8Array(w*out.emerald.height*sub); out.terrainSubGrid.rows.forEach((row, y) => { for (let x = 0; x < w; x++) if (row[x] === 'o') lake[y*w + x] = 1; }); return lake; }

// opts: what cyclingPlan.js and fromPlan.js take -> { fixture, notes, bad }
function fromForge(out, opts = {}){
  const { plan, seed } = readForge(out);
  if (opts.near !== undefined && !plan.cyclingRoad) throw new Error('this region has no Cycling Road');
  const made = cyclingPlan(plan, { seed, border:BORDER, bikeShop:true, dayCare:opts.near === undefined, source:`overworld/solver/fromForge.js ${out.regionName} (seed ${seed})`, ...opts });
  made.fixture.marts = martShelves(out); return made;
}
module.exports = { readForge, fromForge };

if (require.main === module){
  const [from, to, flag, n] = process.argv.slice(2), { fixture, notes, bad } = fromForge(JSON.parse(fs.readFileSync(from, 'utf8')), flag === '--near' ? { near:+n } : {});
  fs.mkdirSync(path.dirname(path.resolve(to)), { recursive:true }); fs.writeFileSync(to, JSON.stringify(fixture, null, 1) + '\n');
  for (const s of notes) console.log(s); for (const [q, why] of bad) console.log(`square (${q.x}, ${q.y}) has no way through: ${why}`);
  console.log(`${fixture.squares.filter(q => !q.look).length} squares to play -> ${to}`); process.exit(bad.length ? 1 : 0);
}
