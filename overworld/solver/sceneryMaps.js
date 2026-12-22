// O8a scenery maps: what the player sees where a river leaves the region (overworld.md, 2026-11-26, border option C).
//
// Past a free edge the game repeats the 2×2 border block, which would cut a river off dead. So a square whose water
// reaches a free edge gets a strip of map behind that edge, as deep as the screen can show: the river runs straight on, and
// everything further than NEAR tiles from it is the border block's own trees, so the strip ends without a mark.
// Nothing in a strip can be walked on or surfed: every tile gets collision, bare grass included (runPair.js sceneryBlocks). The connection is one-way.
(function (root){
'use strict';

const DEPTH = 10;                               // the engine draws 7 tiles past an edge, 8 on the east; even, for the 2×2 border
const MARGIN = 8;                               // tiles of the square solved along with the strip
const NEAR = 5;                                 // tiles beside the river that may differ from the border block
const OUT = { E:[1, 0], S:[0, 1], W:[-1, 0], N:[0, -1] };

const edgeCell = (N, side, k) => side === 'E' ? k*N + N - 1 : side === 'W' ? k*N : side === 'S' ? (N - 1)*N + k : k;

// free edges the water runs over: [{ square, side, wet:[k, ...] }]
function openRivers(fx, water){
  const at = new Set(fx.squares.map(q => `${q.x},${q.y}`)), out = [];
  fx.squares.forEach((q, i) => { if (!q.look) for (const [side, [dx, dy]] of Object.entries(OUT)){
    if (at.has(`${q.x + dx},${q.y + dy}`) || !water[i].any) continue;
    const wet = []; for (let k = 0; k < fx.N; k++){ const c = edgeCell(fx.N, side, k); if (water[i].wet(c % fx.N, (c/fx.N) | 0)) wet.push(k); }
    if (wet.length) out.push({ square:i, side, wet });
  } });
  return out;
}
// why these can't be drawn, or null
function refuse(fx, rivers){
  for (const r of rivers){
    const q = fx.squares[r.square], name = `square (${q.x}, ${q.y}): the river leaving ${r.side}`;
    if (!fx.border) return `${name} needs the region's border block`;
    if (r.wet[0] <= NEAR || r.wet[r.wet.length - 1] >= fx.N - 1 - NEAR) return `${name} runs too close to the square's corner`;
  }
  return null;
}
// is edge cell k of this side drawn beside the river, not beside the border block?
const besideRiver = (r, k) => r.wet.some(w => Math.abs(w - k) <= NEAR);

// One strip, solved together with the MARGIN tiles of the square next to it, before anything else in the square. The strip
// and the edge beside the river are then fixed (locks: the square's cells and their states); the rest was only checked to fit.
// own: the square's { dom, bias }; B: the border block as states; solveGrid: the solver's core.
function strip(R, fx, r, own, water, B, solveGrid, seed){
  const N = fx.N, nW = R.words, ew = r.side === 'E' || r.side === 'W', w = ew ? DEPTH : N, h = ew ? N : DEPTH;
  const W = ew ? w + MARGIN : w, H = ew ? h : h + MARGIN;
  // the grid's corner in the square's own tiles: the margin is inside the square, the strip outside
  const ox = r.side === 'E' ? N - MARGIN : r.side === 'W' ? -DEPTH : 0, oy = r.side === 'S' ? N - MARGIN : r.side === 'N' ? -DEPTH : 0;
  const inside = (X, Y) => X >= 0 && Y >= 0 && X < N && Y < N, wet = water.wet;
  const dom = new Uint32Array(W*H*nW), bias = new Float32Array(W*H*4).fill(1), lock = (c, s) => { dom[c*nW + (s >>> 5)] = 1 << (s & 31); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){
    const X = ox + x, Y = oy + y, c = y*W + x, i = Y*N + X;
    if (inside(X, Y)){ dom.set(own.dom.subarray(i*nW, i*nW + nW), c*nW); bias.set(own.bias.subarray(i*4, i*4 + 4), c*4); continue; }
    if (wet(X, Y)){ lock(c, water.state(X, Y)); continue; }
    if (!besideRiver(r, ew ? Y : X)){ lock(c, B[Y & 1][X & 1]); continue; }
    const base = wet(X, Y - 1) ? R.landBelow : R.free;
    for (let k = 0; k < nW; k++) dom[c*nW + k] = base[k] & R.primary[k] & ~R.pathArt[k];
    bias[c*4 + 2] = 6;                                                        // trees
  }
  const res = solveGrid(R, W, H, dom, bias, seed);
  if (!res.ok) return { why:`scenery past square (${fx.squares[r.square].x}, ${fx.squares[r.square].y}) ${r.side}: ${res.why}` };
  const out = [], locks = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){
    const X = ox + x, Y = oy + y, s = res.cells[y*W + x], k = ew ? Y : X;
    if (!inside(X, Y)) out.push(s);
    else if (besideRiver(r, k) && edgeCell(N, r.side, k) === Y*N + X) locks.push([Y*N + X, s]);
  }
  return { square:r.square, side:r.side, w, h, cells:out, locks };
}

const api = { DEPTH, MARGIN, NEAR, openRivers, refuse, besideRiver, strip, edgeCell };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldSceneryMaps = api;
})(typeof self !== 'undefined' ? self : this);
