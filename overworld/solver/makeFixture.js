// O6 fixture: regional intent for one grassland square and its east neighbour, taken from the kept legacy planner
// (overworldGen.js planMasses + planRoutes; overworld-architecture › The five layers, layer 1 "kept as is").
// A synthetic 3×3 all-grassland region with a route west–east through row 1, a branch north from (1,1) and a branch
// south from (2,1). Square A = (1,1) (a junction: W, E, N ports), square B = (2,1) (W and S ports); they share A's
// east seam. Usage: node overworld/solver/makeFixture.js [OUT]   (default overworld/solver/fixtures/grassPair.json)
'use strict';
const fs = require('fs'), path = require('path');
const OG = require('../overworldGen.js');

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

if (require.main === module){
  const out = process.argv[2] || path.join(__dirname, 'fixtures', 'grassPair.json');
  fs.mkdirSync(path.dirname(out), { recursive:true });
  fs.writeFileSync(out, JSON.stringify(makeFixture(), null, 1) + '\n');
  console.log(`[fixture] wrote ${out}`);
}
module.exports = { makeFixture };
