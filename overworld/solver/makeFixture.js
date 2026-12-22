// O6 fixture: regional intent for one grassland square and its east neighbour, taken from the kept legacy planner
// (overworldGen.js planMasses + planRoutes; overworld-architecture › The five layers, layer 1 "kept as is").
// A synthetic 3×3 all-grassland region with a route west–east through row 1, a branch north from (1,1) and a branch
// south from (2,1). Square A = (1,1) (a junction: W, E, N ports), square B = (2,1) (W and S ports); they share A's
// east seam.
// X4 adds two whole regions, every square on the route network so every square can be walked into:
//   grass2x2  a 2×2 region, route (0,0)–(1,0), (0,0)–(0,1), (0,1)–(1,1)
//   grass3x3  a 3×3 region, a comb: rows 0 and 2 west–east, row 1 west–east, column 1 north–south
// Every pair of side-by-side squares shares a seam (a closed one where no route crosses it).
// Usage: node overworld/solver/makeFixture.js            (writes all three into overworld/solver/fixtures/)
'use strict';
const fs = require('fs'), path = require('path');
const OG = require('../overworldGen.js');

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
const REGIONS = {
  grass2x2:() => makeRegionFixture('grass2x2', 2, 2, [[0, 0, 1, 0], [0, 0, 0, 1], [0, 1, 1, 1]], 2202),
  grass3x3:() => makeRegionFixture('grass3x3', 3, 3, [[0, 0, 1, 0], [1, 0, 2, 0], [1, 0, 1, 1], [1, 1, 1, 2],
    [0, 1, 1, 1], [1, 1, 2, 1], [0, 2, 1, 2], [1, 2, 2, 2]], 3303),
};

if (require.main === module){
  const dir = path.join(__dirname, 'fixtures');
  fs.mkdirSync(dir, { recursive:true });
  const write = (name, fx) => { const out = path.join(dir, `${name}.json`); fs.writeFileSync(out, JSON.stringify(fx, null, 1) + '\n'); console.log(`[fixture] wrote ${out}`); };
  write('grassPair', makeFixture());
  for (const [name, fn] of Object.entries(REGIONS)) write(name, fn());
}
module.exports = { makeFixture, makeRegionFixture, REGIONS };
