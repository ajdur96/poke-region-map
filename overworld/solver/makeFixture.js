// O6 fixture: regional intent for one grassland square and its east neighbour, taken from the kept legacy planner
// (overworldGen.js planMasses + planRoutes; overworld-architecture › The five layers, layer 1 "kept as is").
// A synthetic 3×3 all-grassland region with a route west–east through row 1, a branch north from (1,1) and a branch
// south from (2,1). Square A = (1,1) (a junction: W, E, N ports), square B = (2,1) (W and S ports); they share A's
// east seam.
// X4 adds two whole regions, every square on the route network so every square can be walked into:
//   grass2x2  a 2×2 region, route (0,0)–(1,0), (0,0)–(0,1), (0,1)–(1,1)
//   woods3x3  O8a: forest, a river and bridges (makeWoodsFixture below)
//   grass3x3  a 3×3 region, a comb: rows 0 and 2 west–east, row 1 west–east, column 1 north–south
// Every pair of side-by-side squares shares a seam (a closed one where no route crosses it).
// Usage: node overworld/solver/makeFixture.js            (writes them all into overworld/solver/fixtures/)
'use strict';
const fs = require('fs'), path = require('path');
const OG = require('../overworldGen.js'), { crossWater, slidePorts } = require('./plan.js'), { fromPlan } = require('./fromPlan.js');

// O7: the trees past the region's edge, the 2×2 border block of Routes 119, 120 and 123 (General column trees)
const BORDER = [[198, 199], [199, 198]];

function makeRegion(){
  const gridW = 3, gridH = 3, sub = 4, SW = gridW*sub, SH = gridH*sub;
  const terrain = new Uint8Array(SW*SH).fill(1), cover = new Uint8Array(SW*SH);       // land, grassland everywhere
  const river = new Uint8Array(SW*SH), lake = new Uint8Array(SW*SH), elev = new Float32Array(SW*SH).fill(60);
  const links = [], L = (ax, ay, bx, by) => links.push({ a:{ x:ax, y:ay }, b:{ x:bx, y:by } });
  L(0, 1, 1, 1); L(1, 1, 2, 1); L(1, 0, 1, 1); L(2, 1, 2, 2);
  return { gridW, gridH, sub, terrain, cover, river, lake, elev, links, roads:[], kmPerSquare:2 };
}

function makeFixture(){
  const region = makeRegion(), N = 36, seed = 777;
  const squares = [{ x:0, y:1 }, { x:1, y:1 }, { x:2, y:1 }, { x:1, y:0 }, { x:2, y:2 }];
  const inp = { ...region, seed, N, routes:[{ id:0, name:'Fixture route', squares }] };
  const masses = OG.planMasses(inp), rp = OG.planRoutes(inp, masses);
  const pick = (x, y) => {
    const q = rp.squares.find(s => s.x === x && s.y === y);
    return { x, y, role:q.role, ports:q.ports, path:q.path, trail:q.trail, junction:q.junction, portCells:q.portCells };
  };
  return {
    format:'poke-region-map-solver-fixture/1',
    source:'overworld/solver/makeFixture.js (legacy planMasses + planRoutes, seed 777)',
    N, per:rp.per, cell:N/rp.per, seed, secondary:'petalburg', pathWidth:3, trailWidth:2,     // overworldGen ROUTE_PLAN.pathWidth for the grass mass; trails 2
    squares:[pick(1, 1), pick(2, 1)],
    seams:[{ a:0, b:1, side:'E' }]
  };
}

// a rectangular all-grassland region; links join square centres; every square is on the one route
function makeRegionFixture(name, gridW, gridH, linkList, seed){
  const sub = 4, SW = gridW*sub, SH = gridH*sub, N = 36;
  const region = { gridW, gridH, sub, terrain:new Uint8Array(SW*SH).fill(1), cover:new Uint8Array(SW*SH),
    river:new Uint8Array(SW*SH), lake:new Uint8Array(SW*SH), elev:new Float32Array(SW*SH).fill(60),
    links:linkList.map(([ax, ay, bx, by]) => ({ a:{ x:ax, y:ay }, b:{ x:bx, y:by } })), roads:[], kmPerSquare:2 };
  const all = [];
  for (let y = 0; y < gridH; y++) for (let x = 0; x < gridW; x++) all.push({ x, y });
  const inp = { ...region, seed, N, routes:[{ id:0, name:'Fixture route', squares:all }] };
  const rp = OG.planRoutes(inp, OG.planMasses(inp));
  const squares = all.map(({ x, y }) => {
    const q = rp.squares.find(s => s.x === x && s.y === y);
    if (!q) throw new Error(`${name}: the planner left square (${x}, ${y}) off the route`);
    return { x, y, role:q.role, ports:q.ports, path:q.path, trail:q.trail, junction:q.junction, portCells:q.portCells };
  });
  const at = (x, y) => squares.findIndex(q => q.x === x && q.y === y), seams = [];
  for (const q of squares){
    if (q.x + 1 < gridW) seams.push({ a:at(q.x, q.y), b:at(q.x + 1, q.y), side:'E' });
    if (q.y + 1 < gridH) seams.push({ a:at(q.x, q.y), b:at(q.x, q.y + 1), side:'S' });
  }
  return {
    format:'poke-region-map-solver-fixture/1',
    source:`overworld/solver/makeFixture.js ${name} (legacy planMasses + planRoutes, seed ${seed})`,
    N, per:rp.per, cell:N/rp.per, seed, secondary:'petalburg', pathWidth:3, trailWidth:2, border:BORDER, gridW, gridH, squares, seams
  };
}
// O8a woods3x3: a 3×3 of forest and meadow with a river running from a pond in the north-west to a lake in the
// south-east, crossed by the route's bridges. The squares carry the plan's masses and water, and their paths are
// re-routed so water is only crossed where a bridge fits (plan.js). The river stays inside the region: rivers that
// leave it need scenery maps.
function makeWoodsFixture(name, seed, opts = {}){
  const gridW = 3, gridH = 3, sub = 4, SW = gridW*sub, SH = gridH*sub, N = 36;
  const terrain = new Uint8Array(SW*SH).fill(1), cover = new Uint8Array(SW*SH), river = new Uint8Array(SW*SH), lake = new Uint8Array(SW*SH);
  const F = 1, put = (a, x0, y0, x1, y1, v) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) a[y*SW + x] = v; };
  put(cover, 0, 0, 3, 11, F); put(cover, 4, 8, 7, 11, F); put(cover, 8, 0, 11, 2, F); put(cover, 10, 3, 11, 5, F);
  if (opts.rivers){ for (const [x0, y0, x1, y1] of opts.rivers) put(river, x0, y0, x1, y1, 1); }
  else if (opts.water !== false){ put(lake, 1, 1, 1, 1, 1); put(river, 2, 1, 6, 1, 1); put(river, 6, 1, 6, 6, 1); put(river, 6, 6, 9, 6, 1); put(river, 9, 6, 9, 9, 1); put(lake, 9, 10, 10, 10, 1); }
  const links = opts.links || [[0, 0, 1, 0], [1, 0, 2, 0], [1, 0, 1, 1], [1, 1, 1, 2], [0, 1, 1, 1], [1, 1, 2, 1], [0, 2, 1, 2], [1, 2, 2, 2]];
  const region = { gridW, gridH, sub, terrain, cover, river, lake, elev:new Float32Array(SW*SH).fill(60),
    links:links.map(([ax, ay, bx, by]) => ({ a:{ x:ax, y:ay }, b:{ x:bx, y:by } })), roads:[], kmPerSquare:2 };
  const gone = new Set((opts.missing || []).map(p => p.join())), all = [];
  for (let y = 0; y < gridH; y++) for (let x = 0; x < gridW; x++) if (!gone.has(`${x},${y}`)) all.push({ x, y });
  const inp = { ...region, seed, N, routes:[{ id:0, name:'Fixture route', squares:all }] }, plan = OG.planMasses(inp), rp = OG.planRoutes(inp, plan), per = rp.per;
  const planned = all.map(({ x, y }) => ({ ...rp.squares.find(s => s.x === x && s.y === y),
    mass:Array.from({ length:per*per }, (_, c) => plan.mass[(y*per + ((c/per) | 0))*plan.CW + x*per + c % per]) }));
  const ports = slidePorts(planned, per);
  const squares = planned.map((q, i) => {
    const { x, y, mass } = q, r = crossWater(q, mass, per, ports[i]);
    return { x, y, role:q.role, ports:ports[i], ...r, mass:mass.join(''), water:mass.map(m => m === 4 ? 1 : 0).join('') };
  });
  const at = (x, y) => squares.findIndex(q => q.x === x && q.y === y), seams = [];
  for (const q of squares){
    if (at(q.x + 1, q.y) >= 0) seams.push({ a:at(q.x, q.y), b:at(q.x + 1, q.y), side:'E' });
    if (at(q.x, q.y + 1) >= 0) seams.push({ a:at(q.x, q.y), b:at(q.x, q.y + 1), side:'S' });
  }
  return { format:'poke-region-map-solver-fixture/1', source:`overworld/solver/makeFixture.js ${name} (legacy planMasses + planRoutes, seed ${seed}; crossings from plan.js)`,
    N, per, cell:N/per, seed, secondary:'rustboro', pathWidth:3, trailWidth:2, border:BORDER, gridW, gridH, squares, seams };
}
// O8a town3x3: the same planner on forest and meadow without water, with a town in the middle square
const TOWN = ['gym', 'pokemonCenter', 'mart', 'house', 'house', 'house'];
function makeTownFixture(name, seed){
  const links = [[0, 0, 1, 0], [1, 0, 2, 0], [1, 0, 1, 1], [1, 1, 1, 2], [0, 1, 1, 1], [1, 1, 2, 1], [0, 2, 1, 2], [1, 2, 2, 2]];
  const fx = makeWoodsFixture(name, seed, { links, water:false });
  const q = fx.squares[4]; q.town = { buildings:TOWN }; q.mass = q.mass.replace(/1/g, '0');       // a town's ground is cleared
  return fx;
}
// the Day Care (dayCare.js): four squares with two towns, the first of which is the smaller and has it
function makeDayCareFixture(name, seed, towns){
  const missing = []; for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) if (x > 1 || y > 1) missing.push([x, y]);
  const fx = makeWoodsFixture(name, seed, { links:[[0, 0, 1, 0], [1, 0, 1, 1], [0, 1, 1, 1]], water:false, missing });
  for (const [x, y, builtUp] of towns.map((t, i) => [...t, [0.1, 0.3][i]])){ const q = fx.squares.find(q => q.x === x && q.y === y); q.town = { buildings:['pokemonCenter', 'mart', 'house', 'house'], builtUp }; q.mass = q.mass.replace(/1/g, '0'); }
  return { ...fx, gridW:2, gridH:2, dayCare:true };
}
// O8a rivers3x3: the same forest and meadow with one river in from the north and out to the east, and one in from the
// west and out to the south (scenery maps)
const RIVERS = [[2, 0, 2, 2], [2, 2, 6, 2], [6, 2, 6, 5], [6, 5, 11, 5], [0, 9, 5, 9], [5, 9, 5, 11]];
// O8a winding: a region that isn't a rectangle, two squares missing, so three squares meet round a gap
const WINDING = { water:false, missing:[[2, 0], [0, 1]], links:[[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 2, 1], [2, 1, 2, 2], [2, 2, 1, 2], [1, 2, 0, 2]] };
// O8a harbor: a bay over the corners of the squares round it. Two towns with a dirt road over a river between
// them, a grass trail round to the shore, and an island reached only by sea; the squares past the edge are drawn (fromPlan.js)
function makeHarborFixture(name, seed, opts = {}){
  const gridW = opts.sea ? 7 : 6, gridH = 5, sub = 4, SW = gridW*sub, SH = gridH*sub, N = 36, SEA = 0;
  const terrain = new Uint8Array(SW*SH).fill(1), cover = new Uint8Array(SW*SH), river = new Uint8Array(SW*SH), lake = new Uint8Array(SW*SH);
  const put = (a, x0, y0, x1, y1, v) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) a[y*SW + x] = v; };
  put(cover, 0, 0, 7, 7, 1); put(terrain, 11, 11, SW - 1, 19, SEA); put(terrain, 13, 9, SW - 1, 10, SEA); put(river, 10, 6, 10, opts.sea ? 7 : 11, 1); put(river, 10, 3, 10, 5, 1); if (opts.wide) put(lake, 9, 3, 10, 7, 1);
  if (!opts.sea) put(terrain, 17, 13, 18, 14, 1);
  const routes = [[[1, 1], [2, 1], [3, 1]], [[1, 1], [1, 2], [1, 3]], [[1, 3], [2, 3], [3, 3], [4, 3], ...(opts.sea ? [[5, 3], [6, 3]] : [])]].map((sq, id) => ({ id, name:`Route ${id}`, squares:sq.map(([x, y]) => ({ x, y })) }));
  const links = routes.flatMap(r => r.squares.slice(1).map((b, k) => ({ a:r.squares[k], b })));
  const elev = new Float32Array(SW*SH).fill(60); if (opts.steep) for (const [x, y] of opts.steep) for (let c = 0; c < sub*sub; c++) elev[(y*sub + (c >> 2))*SW + x*sub + (c & 3)] += 40*(c & 3);
  const inp = { gridW, gridH, sub, terrain, cover, river, lake, elev, links, roads:[], kmPerSquare:2, seed, N, routes };
  const plan = OG.planMasses(inp), rp = OG.planRoutes(inp, plan);
  const houses = ['pokemonCenter', 'mart', 'house', 'house'];
  return fromPlan({ per:rp.per, cw:plan.CW, ch:plan.CH, mass:Array.from(plan.mass), squares:rp.squares, towns:[{ x:1, y:1, buildings:houses }, { x:3, y:1, buildings:houses }],
    routes:routes.map((r, k) => ({ squares:r.squares, roadShare:k ? 0 : 1 })), ...(opts.steep ? { elev:Array.from(elev), sub } : {}), ...(opts.sea ? { landmarks:opts.sea } : {}) },
  { seed, border:BORDER, source:`overworld/solver/makeFixture.js ${name} (legacy planMasses + planRoutes, seed ${seed}; fromPlan.js)` });
}
// O8a cities: a city of 2×2 squares (downtown, homes twice, a park) and a town of two, with a dirt road between them
// and a grass trail on from the city (cityPlan.js, fromPlan.js)
const CITIES = { city:[[1, 1], [2, 1], [1, 2], [2, 2]], town:[[4, 1], [4, 2]], built:[0.6, 0.8, 0.9, 0.2, 0.5, 0.85], trees:[0.2, 0.2, 0.1, 0.8, 0.4, 0.1], routes:[[[2, 1], [3, 1], [4, 1]], [[1, 2], [0, 2], [0, 3], [1, 3], [2, 3], [3, 3], [4, 3], [4, 2]]] };
// O8a capital: a city of 3×2 squares in Lilycove's look, with a dirt road into it from the south and a grass trail from the west
const CAPITAL = { city:[[1, 1], [2, 1], [3, 1], [1, 2], [2, 2], [3, 2]], town:[], built:[0.9, 1, 0.9, 0.9, 0.8, 0.6], trees:[0.1, 0, 0.1, 0.1, 0.2, 0.3], routes:[[[3, 2], [3, 3], [2, 3]], [[1, 1], [0, 1], [0, 2], [0, 3], [1, 3], [2, 3]]] };
// O8a marketTown: a town of three squares in a row in Slateport's look, a dirt road into its east end and a grass trail into its west
const MARKET_TOWN = { city:[], town:[[1, 1], [2, 1], [3, 1]], built:[0.7, 0.75, 0.95], trees:[0.2, 0.1, 0], routes:[[[3, 1], [4, 1], [4, 2], [4, 3]], [[1, 1], [0, 1], [0, 2], [0, 3]]] };
function makeCityFixture(name, seed, CITY = CITIES){
  const gridW = 6, gridH = 4, sub = 4, SW = gridW*sub, SH = gridH*sub, N = 36, sq = ([x, y]) => ({ x, y });
  const terrain = new Uint8Array(SW*SH).fill(1), cover = new Uint8Array(SW*SH), dry = () => new Uint8Array(SW*SH);
  for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) if (y < 4 || y > 11 || (x > 8 && x < 12 && y > 8)) cover[y*SW + x] = 1;
  const routes = CITY.routes.map((s, id) => ({ id, name:`Route ${id}`, squares:s.map(sq) }));
  const links = routes.flatMap(r => r.squares.slice(1).map((b, k) => ({ a:r.squares[k], b })));
  const inp = { gridW, gridH, sub, terrain, cover, river:dry(), lake:dry(), elev:new Float32Array(SW*SH).fill(60), links, roads:[], kmPerSquare:2, seed, N, routes };
  const plan = OG.planMasses(inp), rp = OG.planRoutes(inp, plan), all = [...CITY.city, ...CITY.town], share = a => { const v = Array(gridW*gridH).fill(0.1); all.forEach(([x, y], i) => { v[y*gridW + x] = a[i]; }); return v; };
  return fromPlan({ per:rp.per, cw:plan.CW, ch:plan.CH, mass:Array.from(plan.mass), squares:rp.squares, cities:[...(CITY.city.length ? [{ kind:'city', squares:CITY.city.map(sq) }] : []), ...(CITY.town.length ? [{ kind:'town', squares:CITY.town.map(sq) }] : [])],
    builtUp:share(CITY.built), trees:share(CITY.trees), routes:routes.map((r, k) => ({ squares:r.squares, roadShare:k ? 0 : 1 })) },
  { seed, border:BORDER, source:`overworld/solver/makeFixture.js ${name} (legacy planMasses + planRoutes, seed ${seed}; cityPlan.js, fromPlan.js)` });
}
// O8a wideRiver: the harbor with a river between its towns that no bridge spans, so the way there needs Surf
// O8a gorge: the harbor with steep land where the road crosses the river, so its bridge runs from hill to hill (gorge.js)
// O8a openSea: the harbor with open sea drawn as sea, a look that stands in it in each of its four squares, and a river of
// its own that never meets it
const AT_SEA = [{ x:3, y:3, kind:'wreck' }, { x:4, y:3, kind:'ice-cave' }, { x:5, y:3, kind:'dive-spot' }, { x:6, y:3, kind:'dive-spot' }];
// O8a landmarks: a square for every look (overworld/landmarks.json), in forest and in meadow
const MARKS = [[0, 0, 'deep-forest'], [1, 0, 'cemetery'], [2, 0, 'cave'], [0, 1, 'great tree'], [2, 1, 'big rock with a sign'], [0, 2, 'power-plant', 'institute'], [1, 1, 'desert-ruins'], [1, 2, 'swamp'], [2, 2, 'ruins', 'stones']];
const MORE_MARKS = [[0, 0, 'volcanic'], [1, 0, 'trick-house'], [0, 1, 'cave', 'brownCave'], [1, 1, 'tower']];      // the looks with pairs the owner approved
const CITY_MARKS = [[0, 0, 'sewer'], [1, 0, 'mansion', 'museum'], [0, 1, 'mansion', 'devon'], [1, 1, 'landfill', 'junkyard']];      // looks cut from Emerald's cities, set on grass
const KANTO_MARKS = [[0, 0, 'power-plant'], [1, 0, 'mansion', 'pokemonMansion'], [0, 1, 'ruins'], [1, 1, 'landfill', 'stoneDoorYard']];      // FireRed's, in the tileset engine/kantoLandmarks cuts
const RUIN_MARKS = [[0, 0, 'ruins', 'tanoby'], [1, 0, 'ruins', 'oldFort'], [0, 1, 'ruins', 'stoneAvenue'], [1, 1, 'ruins', 'stones']];
const CAVE_MARKS = [[0, 1, 'mine', 'pit'], [1, 0, 'cave', 'mountain'], [1, 1, 'sea-cave'], [0, 0, 'cave', 'mound', [1, 0]]];      // a mine, which goes down, a sea cave with a pool to dive in, a cave that goes up, and its second way out
const PEAK_MARKS = [[1, 1, 'cave', 'mountain'], [0, 0, 'volcanic', 'volcano'], [1, 0, 'cave', 'townLedge', [1, 1]]];      // a mountain with a square to its north stands whole, and so does a volcano; the cave's second door lets the player out into a town
const TUCKED_MARKS = [[0, 0, 'cave', 'mound'], [1, 0, 'cave', 'townSmash', [0, 0]], [0, 1, 'cave', 'brownCave'], [1, 1, 'cave', 'townSurf', [0, 1]]];      // two towns: one hides a cave's second door behind a breakable rock, the other behind a pond
const RANGE_MARKS = [[1, 1, 'cave', 'mountain'], [1, 0, 'cave', 'townRock', [1, 1]]];      // a mountainy town and the land round it, one range over all four squares
const FOUR = { water:false, missing:[[2, 0], [2, 1], [0, 2], [1, 2], [2, 2]], links:[[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 0, 1]] };
// O8a sheerCliffs: four squares, one with a sheer cliff in a river and one with it on dry ground (sheer.js)
const CLIFFS = { ...FOUR, rivers:[[4, 5, 5, 5], [5, 5, 5, 7]] };
const NINE = { water:false, links:[[0, 0, 1, 0], [1, 0, 2, 0], [0, 0, 0, 1], [0, 1, 0, 2], [2, 0, 2, 1], [2, 1, 2, 2], [1, 1, 2, 1], [0, 2, 1, 2]] };
// O8a hills3x3: the same forest and meadow with relief: higher ground to the north-east, every square's highest cell given
function makeReliefFixture(name, seed){
  const fx = makeWoodsFixture(name, seed, { water:false }); fx.relief = true;
  for (const q of fx.squares){ q.rise = 10*(q.x + 2 - q.y); q.high = (2 + 2*q.y)*fx.per + 6 - 2*q.x; }
  return fx;
}
function makeLandmarkFixture(name, seed, marks, opts){
  const { kinds } = require('../landmarks.json');
  const fx = makeWoodsFixture(name, seed, opts);
  for (const q of fx.squares){ q.trail = [...new Set([...q.path, ...q.trail])]; q.path = []; q.junction = null; }     // grass trails: no towns to join
  const at = (x, y) => fx.squares.find(q => q.x === x && q.y === y);
  for (const [x, y, kind, look, exitOf] of marks){ at(x, y).landmark = { kind, look:look || [kinds[kind]].flat()[0], ...(exitOf ? { exitOf } : {}) }; if (exitOf) at(...exitOf).landmark.exit = [x, y]; }
  for (const q of fx.squares) if (q.landmark && /^town/.test(q.landmark.look)){ q.town = { buildings:['pokemonCenter', 'mart', 'house', 'house'] }; q.mass = q.mass.replace(/1/g, '0'); }
  return fx;
}
const REGIONS = {
  landmarks:() => makeLandmarkFixture('landmarks', 8202, MARKS, NINE),
  openSea:() => makeHarborFixture('openSea', 9202, { sea:AT_SEA }).fixture,
  moreLandmarks:() => makeLandmarkFixture('moreLandmarks', 8303, MORE_MARKS, FOUR),
  cityLandmarks:() => makeLandmarkFixture('cityLandmarks', 8404, CITY_MARKS, FOUR),
  kantoLandmarks:() => makeLandmarkFixture('kantoLandmarks', 8505, KANTO_MARKS, FOUR),
  ruins:() => makeLandmarkFixture('ruins', 8506, RUIN_MARKS, FOUR),
  caves:() => makeLandmarkFixture('caves', 8606, CAVE_MARKS, FOUR),
  peak:() => { const fx = makeLandmarkFixture('peak', 8607, PEAK_MARKS, FOUR); fx.squares.find(q => q.x === 1 && q.y === 1).landmark.peakTemp = -4; return fx; },      // cold enough for snow
  tucked:() => makeLandmarkFixture('tucked', 8615, TUCKED_MARKS, FOUR),
  range:() => { const fx = makeLandmarkFixture('range', 8712, RANGE_MARKS, FOUR), at = (x, y) => fx.squares.findIndex(q => q.x === x && q.y === y); for (const q of fx.squares) q.rocky = true;
    const { pastRocky, joins } = require('./fromPlan.js'), none = { role:'beyond', look:true, rocky:true, ports:{}, path:[], trail:[], junction:null, crossings:[], mass:'1'.repeat(81), water:'0'.repeat(81) };
    for (const k of pastRocky(fx.squares)){ const [x, y] = k.split(',').map(Number); fx.squares.push({ x, y, ...none }); }
    Object.assign(fx, joins(fx.squares, 9)); return fx; },
  // O8a cyclingRoad: two squares side by side with the Cycling Road's deck over them (deck.js)
  cyclingRoad:() => ({ format:'poke-region-map-solver-fixture/1', source:'overworld/solver/makeFixture.js cyclingRoad (written by hand, seed 9611)', N:36, per:9, cell:4, seed:9611, secondary:'rustboro', pathWidth:3, trailWidth:2, border:BORDER, gridW:2, gridH:1,
    squares:[0, 1].map(x => ({ x, y:0, role:'corridor', ports:{ W:x ? 7 : 5, E:x ? 5 : 7 }, path:[], trail:[], junction:null, crossings:[], mass:'0'.repeat(81), water:'0'.repeat(81), flat:true, deck:true })), seams:[{ a:0, b:1, side:'E' }] }),
  // O8a deckRoute: the Cycling Road over a long stretch of open land, four squares, with a side road that comes in from the south
  deckRoute:() => { const none = '0'.repeat(81), square = (x, y, ports, more = { deck:true }) => ({ x, y, role:'corridor', ports, path:[], trail:[], junction:null, crossings:[], mass:none, water:none, flat:true, ...more });
    return { format:'poke-region-map-solver-fixture/1', source:'overworld/solver/makeFixture.js deckRoute (written by hand, seed 9801)', N:36, per:9, cell:4, seed:9801, secondary:'rustboro', pathWidth:3, trailWidth:2, border:BORDER, gridW:4, gridH:2,
      squares:[square(0, 0, { W:5, E:7 }), square(1, 0, { W:7, E:6, S:4 }), square(2, 0, { W:6, E:2 }), square(3, 0, { W:2, E:5 }), square(1, 1, { N:4 }, { path:[4, 13, 22, 31, 40] })],
      seams:[...[0, 1, 2].map(a => ({ a, b:a + 1, side:'E' })), { a:1, b:4, side:'S' }] }; },
  // O8a deckMixed: from a town over two squares of open land to another town
  deckMixed:() => { const none = '0'.repeat(81), square = (x, ports, town) => ({ x, y:0, role:town ? 'town' : 'corridor', ports, path:[], trail:[], junction:null, crossings:[], mass:none, water:none, flat:true, deck:true, ...(town ? { town:{ buildings:town } } : {}) });
    return { format:'poke-region-map-solver-fixture/1', source:'overworld/solver/makeFixture.js deckMixed (written by hand, seed 9811)', N:36, per:9, cell:4, seed:9811, secondary:'rustboro', pathWidth:3, trailWidth:2, border:BORDER, gridW:4, gridH:1,
      squares:[square(0, { E:7 }, ['pokemonCenter', 'house', 'house']), square(1, { W:7, E:6 }), square(2, { W:6, E:7 }), square(3, { W:7 }, ['mart', 'house', 'house'])], seams:[0, 1, 2].map(a => ({ a, b:a + 1, side:'E' })) }; },
  // O8a deckSouth: the Cycling Road from north to south over four squares of open land, with a side road that comes in from the east
  deckSouth:() => { const none = '0'.repeat(81), square = (x, y, ports, more = { deck:'down' }) => ({ x, y, role:'corridor', ports, path:[], trail:[], junction:null, crossings:[], mass:none, water:none, flat:true, ...more });
    return { format:'poke-region-map-solver-fixture/1', source:'overworld/solver/makeFixture.js deckSouth (written by hand, seed 9821)', N:36, per:9, cell:4, seed:9821, secondary:'rustboro', pathWidth:3, trailWidth:2, border:BORDER, gridW:2, gridH:4,
      squares:[square(0, 0, { W:7, S:1 }), square(0, 1, { N:1, S:6 }), square(0, 2, { N:6, E:4, S:1 }), square(0, 3, { N:1, E:7 }), square(1, 2, { W:4 }, { path:[36, 37, 38, 39, 40] })],
      seams:[...[0, 1, 2].map(a => ({ a, b:a + 1, side:'S' })), { a:2, b:4, side:'E' }] }; },
  // O8a deckRiverSouth: from north to south, from a town over a river that only Surf crosses, over open land to another town
  deckRiverSouth:() => { const RIVER = ['000000000', '000000000', '000000000', '444444444', '444444444', '444444444', '444444444', '000000000', '000000000'], none = '0'.repeat(81), wet = m => ({ mass:m, water:m.replace(/4/g, '1') });
    const still = { trail:[], junction:null, crossings:[] }, down = { ...still, flat:true, deck:'down' }, town = buildings => ({ role:'town', path:[], mass:none, water:none, ...down, town:{ buildings } }), past = { role:'beyond', look:true, ports:{}, path:[], ...still, ...wet(RIVER.join('')) };
    const squares = [{ x:1, y:0, ports:{ S:1 }, ...town(['pokemonCenter', 'house', 'house']) }, { x:1, y:1, role:'river crossing', ports:{ N:1, S:1 }, path:[1, 10, 64, 73], landings:[{ cell:10, side:'S' }, { cell:64, side:'N' }], swim:[['N'], ['S']], ...wet(RIVER.join('')), ...down },
      { x:1, y:2, role:'corridor', ports:{ N:1, S:7 }, path:[], mass:none, water:none, ...down }, { x:1, y:3, ports:{ N:7 }, ...town(['mart', 'house', 'house']) }, { x:0, y:1, ...past }, { x:2, y:1, ...past }];
    return { format:'poke-region-map-solver-fixture/1', source:'overworld/solver/makeFixture.js deckRiverSouth (written by hand, seed 9831)', N:36, per:9, cell:4, seed:9831, secondary:'rustboro', pathWidth:3, trailWidth:2, border:BORDER, squares, ...require('./fromPlan.js').joins(squares, 9, (x, y) => squares.some(q => x >= q.x*9 && y >= q.y*9 && x < q.x*9 + 9 && y < q.y*9 + 9 && q.water[(y - q.y*9)*9 + x - q.x*9] === '1')) }; },
  // O8a deckFork: six squares of open land, where the road parts in two and comes together again
  deckFork:() => { const none = '0'.repeat(81), over = [5, 2, 2, 2, 2, 2, 5], squares = [0, 1, 2, 3, 4, 5].map(x => ({ x, y:0, role:'corridor', ports:{ W:over[x], E:over[x + 1] }, path:[], trail:[], junction:null, crossings:[], mass:none, water:none, flat:true, deck:true }));
    return { format:'poke-region-map-solver-fixture/1', source:'overworld/solver/makeFixture.js deckFork (written by hand, seed 9851)', N:36, per:9, cell:4, seed:9851, secondary:'rustboro', pathWidth:3, trailWidth:2, border:BORDER, gridW:6, gridH:1, squares, seams:require('./fromPlan.js').joins(squares, 9).seams }; },
  // O8a deckCorners: round all four kinds of corner over open land: east, south, east, north and east again
  deckCorners:() => { const none = '0'.repeat(81), road = [[0, 0, { W:5, E:6 }], [1, 0, { W:6, E:2 }], [2, 0, { W:2, S:2 }, 'S'], [2, 1, { N:2, S:6 }, null, 'down'], [2, 2, { N:6, E:6 }, 'N'], [3, 2, { W:6, E:6 }], [4, 2, { W:6, N:6 }, 'N'], [4, 1, { S:6, N:2 }, null, 'down'], [4, 0, { S:2, E:2 }, 'S'], [5, 0, { W:2, E:5 }]];
    const squares = road.map(([x, y, ports, turn, deck = true]) => ({ x, y, role:'corridor', ports, path:[], trail:[], junction:null, crossings:[], mass:none, water:none, flat:true, deck, ...(turn ? { turn } : {}) }));
    return { format:'poke-region-map-solver-fixture/1', source:'overworld/solver/makeFixture.js deckCorners (written by hand, seed 9841)', N:36, per:9, cell:4, seed:9841, secondary:'rustboro', pathWidth:3, trailWidth:2, border:BORDER, gridW:6, gridH:3, squares, seams:require('./fromPlan.js').joins(squares, 9).seams }; },
  // O8a deckTowns: the Cycling Road from town to town, over a river between them that only Surf crosses
  deckTowns:() => { const RIVER = ['000444400', '000444400', '004444400', '004444400', '004444400', '004444400', '004444400', '004444400', '000444400'], none = '0'.repeat(81), wet = m => ({ mass:m, water:m.replace(/4/g, '1') });
    const still = { trail:[], junction:null, crossings:[] }, town = buildings => ({ role:'town', path:[], ...still, mass:none, water:none, flat:true, deck:true, town:{ buildings } }), past = m => ({ role:'beyond', look:true, ports:{}, path:[], ...still, ...wet(m) });
    const squares = [{ x:0, y:1, ports:{ E:7 }, ...town(['pokemonCenter', 'house', 'house']) },
      { x:1, y:1, role:'river crossing', ports:{ W:7, E:7 }, path:[63, 64, 70, 71], ...still, landings:[{ cell:64, side:'E' }, { cell:70, side:'W' }], swim:[['W'], ['E']], ...wet(RIVER.join('')), flat:true, deck:true },
      { x:2, y:1, ports:{ W:7 }, ...town(['mart', 'house', 'house']) }, { x:1, y:0, ...past(RIVER[0].repeat(9)) }, { x:1, y:2, ...past(RIVER[8].repeat(9)) }];
    return { format:'poke-region-map-solver-fixture/1', source:'overworld/solver/makeFixture.js deckTowns (written by hand, seed 9702)', bikeShop:true, N:36, per:9, cell:4, seed:9702, secondary:'rustboro', pathWidth:3, trailWidth:2, border:BORDER, squares, ...require('./fromPlan.js').joins(squares, 9, (x, y) => squares.some(q => x >= q.x*9 && y >= q.y*9 && x < q.x*9 + 9 && y < q.y*9 + 9 && q.water[(y - q.y*9)*9 + x - q.x*9] === '1')) }; },
  sheerCliffs:() => { const fx = makeWoodsFixture('sheerCliffs', 9522, CLIFFS); for (const q of fx.squares){ q.flat = true; if (q.x === q.y) q.sheer = true; } return fx; },
  harbor:() => makeHarborFixture('harbor', 9101).fixture,
  gorge:() => makeHarborFixture('gorge', 9404, { steep:[[2, 1], [3, 1]] }).fixture,
  wideRiver:() => makeHarborFixture('wideRiver', 9303, { wide:true }).fixture,
  winding:() => makeWoodsFixture('winding', 8101, WINDING),
  rivers3x3:() => makeWoodsFixture('rivers3x3', 7107, { rivers:RIVERS }),
  grass2x2:() => makeRegionFixture('grass2x2', 2, 2, [[0, 0, 1, 0], [0, 0, 0, 1], [0, 1, 1, 1]], 2202),
  grass3x3:() => makeRegionFixture('grass3x3', 3, 3, [[0, 0, 1, 0], [1, 0, 2, 0], [1, 0, 1, 1], [1, 1, 1, 2],
    [0, 1, 1, 1], [1, 1, 2, 1], [0, 2, 1, 2], [1, 2, 2, 2]], 3303),
  hills3x3:() => makeReliefFixture('hills3x3', 7708),
  woods3x3:() => makeWoodsFixture('woods3x3', 5101),
  town3x3:() => makeTownFixture('town3x3', 6101),
  dayCare:() => makeDayCareFixture('dayCare', 6401, [[1, 0], [0, 1]]),
  dayCareWest:() => makeDayCareFixture('dayCareWest', 6402, [[0, 1], [1, 0]]),
  dayCareEast:() => makeDayCareFixture('dayCareEast', 6403, [[1, 1], [0, 0]]),
  cities:() => makeCityFixture('cities', 6102).fixture,
  capital:() => makeCityFixture('capital', 6202, CAPITAL).fixture,
  marketTown:() => makeCityFixture('marketTown', 6302, MARKET_TOWN).fixture,
};

if (require.main === module){
  const dir = path.join(__dirname, 'fixtures');
  fs.mkdirSync(dir, { recursive:true });
  const write = (name, fx) => { const out = path.join(dir, `${name}.json`); fs.writeFileSync(out, JSON.stringify(fx, null, 1) + '\n'); console.log(`[fixture] wrote ${out}`); };
  write('grassPair', makeFixture());
  for (const [name, fn] of Object.entries(REGIONS)) write(name, fn());
}
module.exports = { makeFixture, makeRegionFixture, makeWoodsFixture, makeTownFixture, makeCityFixture, CAPITAL, MARKET_TOWN, makeHarborFixture, makeLandmarkFixture, REGIONS, RIVERS, WINDING };
