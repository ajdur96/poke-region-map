// Node tests for dungeon placement (plan B). Run: node encounters/testDungeons.js
const assert = require('assert');
const D = require('./dungeonPlace.js');

const W = 10, H = 6;
const mk = (x, y, o = {}) => ({ square:{ x, y },
  landcover:Object.assign({ tree:0, shrub:0, grass:0.8, crop:0, builtUp:0.1, bare:0, snowIce:0, water:0, wetland:0, mangrove:0, mossLichen:0 }, o.lc || {}),
  terrain:Object.assign({ sea:0, land:1, hill:0, mountain:0, peak:0 }, o.t || {}),
  water:Object.assign({ sea:0, lake:0, fresh:0, total:0 }, o.w || {}), shores:{ riverside:0, beach:0, waterEdge:0 },
  climate:{ koppen:o.kg || 'Cfa' }, seaAround:o.seaAround || 0 });
const squares = [];
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){
  let o = {};
  if (x >= 7) o = { t:{ land:0.2, hill:0.3, mountain:0.4, peak:0.1 }, lc:{ grass:0.2, bare:0.5 } };      // mountains in the east
  if (x <= 1 && y <= 2) o = { lc:{ tree:0.9, grass:0.1 } };                                        // forest in the north-west
  if (x <= 1 && y >= 4) o = { lc:{ wetland:0.5, grass:0.4 } };                                      // marsh in the south-west
  squares.push(mk(x, y, o));
}
const routes = [
  { id:0, name:'Route 101', squares:[0, 1, 2, 3, 4].map(x => ({ x, y:1 })) },
  { id:1, name:'Route 102', squares:[4, 5, 6, 7, 8].map(x => ({ x, y:1 })) },
  { id:2, name:'Route 103', squares:[0, 1, 2, 3].map(x => ({ x, y:5 })) },
  { id:3, name:'Route 104', squares:[4, 5].map(x => ({ x, y:3 })) },                               // flat grass only
];
const features = [
  { kind:'cemetery', name:'Oak Hill Cemetery', x:5, y:3, real:true },
  { kind:'cemetery', name:'Pine Cemetery', x:2, y:3, real:true },
  { kind:'cemetery', name:'Third Cemetery', x:3, y:4, real:true },                              // only 2 cemetery looks
  { kind:'peak', name:'Mt. Example', x:8, y:2 },
  { kind:'power-plant', name:'North Anna Power Station', x:6, y:4, real:true },
];
const namers = [{ name:'Mt. Example', x:8, y:2, natural:true }, { name:'Pine Barrens', x:0, y:0, natural:true }, { name:'Springfield', x:3, y:2 }];
const res = D.placeDungeons({ gridW:W, gridH:H, seed:7, squares, routes, towns:[], features, namers, trailheadSquares:[], reserved:[] });

// every route has a dungeon on its own squares
for (const r of routes) assert(res.dungeons.some(d => r.squares.some(q => q.x === d.square.x && q.y === d.square.y)), `${r.name} has a dungeon`);
// one landmark per route (owner, 2026-12-13): extras never stand on a route, and no route has two dungeons
const onRoute = d => routes.filter(r => r.squares.some(q => q.x === d.square.x && q.y === d.square.y));
assert(res.dungeons.filter(d => d.why === 'extra').every(d => onRoute(d).length === 0), 'extras are off-route');
for (const r of routes) assert(res.dungeons.filter(d => onRoute(d).includes(r)).length <= 1, `${r.name} has one landmark`);
// cap = routes × 1.5
assert.strictEqual(res.cap, 6);
assert(res.dungeons.length <= 6);
// at most one per square
assert.strictEqual(new Set(res.dungeons.map(d => d.square.x + ',' + d.square.y)).size, res.dungeons.length);
// wrecks and dive spots repeat freely, take turns and stand on the open water of the routes that cross it (owner, 2026-12-21)
{
  const sea = { t:{ sea:1, land:0 }, w:{ sea:1, total:1 }, seaAround:1 }, seaSq = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) seaSq.push(mk(x, y, x >= 2 && x <= 8 ? sea : { t:{ hill:0.3, mountain:0.4 }, lc:{ bare:0.5 } }));
  const water = [0, 2, 4].map((y, id) => ({ id, name:`Route ${120 + id}`, squares:[1, 2, 3, 4, 5, 6, 7, 8, 9].map(x => ({ x, y })) }));
  const coast = { id:3, name:'Route 123', squares:[{ x:0, y:0 }, { x:0, y:1 }, { x:0, y:2 }, { x:0, y:3 }] };
  const place = feats => D.placeDungeons({ gridW:W, gridH:H, seed:7, squares:seaSq, routes:[...water, coast], towns:[], features:feats, namers, trailheadSquares:[], reserved:[], cap:24 });
  const open = d => d.square.x >= 2 && d.square.x <= 8, out = r => r.dungeons.filter(d => d.kind === 'wreck' || d.kind === 'dive-spot');
  const plain = place([]);
  assert.deepStrictEqual(water.map(r => out(plain).filter(d => open(d) && d.square.y === r.squares[0].y).map(d => d.kind).join()), ['wreck', 'dive-spot', 'wreck'], 'every water route gets its own wreck or dive spot, in turn');
  assert.strictEqual(out(plain).length, 3, 'stand-ins stay on the water routes');
  assert(out(plain).every(d => (d.kind === 'wreck' ? /Wreck$/ : /Dive Spot$/).test(d.name) && !d.weak) && new Set(out(plain).map(d => d.name)).size === 3, 'they borrow different real names');
  assert(D.dungeonZones(seaSq[3], out(plain).find(d => d.kind === 'dive-spot'), { id:9, name:'Test Dive Spot' }).every(z => z.methods.surf && z.dungeon.group === 'underground'), 'a dive spot holds sea cave zones');
  assert(!out(plain).some(d => d.square.x === 0), 'a land route gets neither');
  const real = place([{ kind:'wreck', name:'SS Example', x:3, y:2, real:true }, { kind:'wreck', name:'USS Sample', x:5, y:5, real:true }]);
  assert(real.dungeons.some(d => d.name === 'SS Example' && d.square.x === 3), 'a real wreck beats a stand-in one');
  assert(real.dungeons.some(d => d.name === 'USS Sample' && d.why === 'extra'), 'a real wreck off the routes can be an extra');
}
// a kind never exceeds its looks; looks never reused (no wrecks here)
for (const k in D.LOOKS) assert(res.dungeons.filter(d => d.kind === k).length <= D.LOOKS[k].length, `${k} within looks`);
assert.strictEqual(new Set(res.dungeons.map(d => d.look)).size, res.dungeons.length);
// no two cave-type dungeons next to each other
const caves = res.dungeons.filter(d => D.KINDS[d.kind].caveLike);
for (const a of caves) for (const b of caves) if (a !== b) assert(Math.max(Math.abs(a.square.x - b.square.x), Math.abs(a.square.y - b.square.y)) > 1);
// real features keep their names; terrain sites borrow a name plus the type
const cem = res.dungeons.find(d => d.name === 'Oak Hill Cemetery'); assert(cem && cem.source !== 'terrain', 'real cemetery placed with its name');
const forest = res.dungeons.find(d => d.kind === 'deep-forest'); assert(forest && /Woods$/.test(forest.name), 'terrain forest named "<feature> Woods"');
const peak = res.dungeons.find(d => d.realName === 'Mt. Example'); assert(peak && peak.kind === 'cave' && peak.name === 'Mt. Example Cave', 'peak became a cave named after it');
assert(res.dungeons.every(d => d.floors === 3));
// a route with nothing that fits is reported, not forced
const bare = D.placeDungeons({ gridW:W, gridH:H, seed:7, squares:squares.map(z => ({ ...z, landcover:{ ...z.landcover, tree:0, wetland:0, bare:0 }, terrain:{ sea:0, land:1, hill:0, mountain:0, peak:0 } })),
  routes:[routes[3]], towns:[], features:[], namers });
// a route with nothing that fits gets a kind the region doesn't have yet (owner, 2026-12-12)
assert.strictEqual(bare.dungeons.length, 1); assert.strictEqual(bare.unmetRoutes.length, 0);
assert(D.ANYWHERE.includes(bare.dungeons[0].kind) && bare.dungeons[0].weak);
// …and a second such route gets a different kind
const two = D.placeDungeons({ gridW:W, gridH:H, seed:7, squares:bare.dungeons.length ? squares.map(z => ({ ...z, landcover:{ ...z.landcover, tree:0, wetland:0, bare:0 }, terrain:{ sea:0, land:1, hill:0, mountain:0, peak:0 } })) : [],
  routes:[routes[3], { id:9, name:'Route 109', squares:[{ x:3, y:0 }, { x:4, y:0 }] }], towns:[], features:[], namers });
assert.strictEqual(two.dungeons.length, 2); assert.notStrictEqual(two.dungeons[0].kind, two.dungeons[1].kind);
// OSM tag mapping
assert.strictEqual(D.osmKind({ natural:'cave_entrance' }), 'cave');
assert.strictEqual(D.osmKind({ landuse:'landfill' }), 'landfill');
assert.strictEqual(D.osmKind({ man_made:'wastewater_plant' }), 'sewer');
assert.strictEqual(D.landmarkKind({ kind:'peak', name:'Mt. X' }), 'peak');
// towers and trick houses (owner, 2026-12-22): real monuments, lookouts and museums, yielding to a real dungeon on the same square
assert.strictEqual(D.osmKind({ historic:'monument' }), 'tower'); assert.strictEqual(D.osmKind({ man_made:'tower', 'tower:type':'observation' }), 'tower');
assert.strictEqual(D.osmKind({ man_made:'tower', 'tower:type':'communication' }), null); assert.strictEqual(D.osmKind({ tourism:'museum' }), 'trick-house');
{ const at = (features, zones = squares) => D.placeDungeons({ gridW:W, gridH:H, seed:7, squares:zones, routes:[routes[3]], towns:[], features, namers }).dungeons, q = routes[3].squares[0];
  const t = at([{ kind:'tower', name:'Example Monument', x:q.x, y:q.y, real:true }]); assert(t.some(d => d.kind === 'tower' && d.name === 'Example Monument' && d.archetype === 'sacred'), 'a monument becomes a tower with its own name');
  const both = at([{ kind:'tower', name:'Example Monument', x:q.x, y:q.y, real:true }, { kind:'mine', name:'Example Mine', x:q.x, y:q.y, real:true }]); assert(both.some(d => d.kind === 'mine') && !both.some(d => d.kind === 'tower'), 'a real mine beats a monument on its square');
  // ruins in a desert open in the Mirage Tower; elsewhere they don't
  const ruin = [{ kind:'ruins', name:'Example Ruins', x:q.x, y:q.y, real:true }], dry = squares.map(z => ({ ...z, climate:{ koppen:'BWh' }, landcover:{ ...z.landcover, bare:0.8 } }));
  assert.strictEqual(at(ruin, dry).find(d => d.kind === 'ruins').entrance, 'desert-ruins'); assert.strictEqual(at(ruin).find(d => d.kind === 'ruins').entrance, undefined); }
// caves that go up or down (owner, 2026-12-23): a real mountain's or hill's name goes up, then the region's highest ground
{ const land = [5, 10, 20, 30, 40, 50, 60, 70, 80, 114], hills = ['Upton Hill', "Minor's Hill", 'Mount Alto'], go = (kind, name, elev, after) => D.caveGoes(kind, [name, after], hills, elev, D.highGround(land));
  assert.strictEqual(go('cave', 'Upton Hill Cave', 5, 'Upton Hill'), 'up'); assert.strictEqual(go('cave', 'My Cave', 5, 'Minor’s Hill'), 'up'); assert.strictEqual(go('sea-cave', 'Mount Alto Sea Cave', 5), 'up');
  assert.strictEqual(go('cave', 'Upton Hillside Cave', 5), 'down');                                      // whole words only
  assert.strictEqual(go('cave', 'Parkglen Cave', 114), 'up'); assert.strictEqual(go('cave', 'Parkglen Cave', 20), 'down');
  // natural breaks: one far peak stands alone, a clear step splits at the step, a level region has none
  assert.strictEqual(D.highGround([1, 2, 1, 2, 1, 2, 1, 500]), 500); assert.strictEqual(D.highGround([...Array(30).keys()].map(k => k < 20 ? k/10 : 100 + k/10)), 102); assert.strictEqual(D.highGround([3, 3, 3]), null); assert.strictEqual(D.highGround([]), null);
  assert.strictEqual(go('volcanic', 'Any Lava Cave', 1), 'up');
  assert.strictEqual(go('sea-cave', 'Pentagon Memorial Sea Cave', 114), 'down'); assert.strictEqual(go('mine', 'Upton Hill Mine', 114), 'down'); assert.strictEqual(go('cave', 'Any Cave', null), 'down');
  assert.strictEqual(D.caveGoes('cave', ['Flat Cave'], [], 3, D.highGround([3, 3, 3])), 'down');                       // a flat region has no highest ground
  assert(D.isHill({ kind:'mountain' }) && D.isHill({ kind:'hill' }) && !D.isHill({ kind:'national park' }) && !D.isHill({}));
  const floors = goes => D.dungeonZones(squares[0], { kind:'cave', archetype:'cave', goes }, { id:1, name:'C' }).map(z => z.dungeon.floorName).join();
  assert.strictEqual(floors('up'), '1F,2F,3F'); assert.strictEqual(floors('down'), '1F,B1F,B2F'); assert.strictEqual(floors(undefined), '1F,B1F,B2F'); }
console.log('dungeon placement tests passed:', res.dungeons.map(d => `${d.name} (${d.kind}, ${d.why})`).join('; '));
