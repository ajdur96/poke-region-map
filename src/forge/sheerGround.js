// Which squares get sheer cliffs (overworld/solver/sheer.js): the region's steepest land, where it doesn't mostly look north
// (owner, 2026-12-29: "Only on the steepest real ground"; "North facing cliffs would be hard to see").
// How steep a square is: the slope that the steepest 2% of its land reaches, on the pixels of src/forge/squareSlope.js. Water is left out:
// the elevation tiles are noise there. The steepest squares are the top class of the region's natural breaks, and at least MIN_DEG.
// Loadable in the browser (SheerGround) and in Node.
(function (root){
'use strict';

const S = typeof module !== 'undefined' && module.exports ? require('./squareSlope.js') : root.SquareSlope;
const TOP = 0.02, MIN_DEG = 20;                 // share of the land; degrees. MIN_DEG is also what counts as steep land when its facing is asked
const CLASSES = 4;                              // of natural breaks; for Arlington they explain 90% of the spread (its top class starts at 22 degrees)
const MIN_LAND = 20, SHORE_M = 0.5;             // pixels of land a square must have; ground no higher than this is water

// One square on the grid's frame. toPx, p, tiles: as in squareSlope.js. -> { deg, north: share of its steep land that looks north on the map }, or null
function measure(q, toPx, p, tiles){
  const at = (x, y) => { const t = tiles.get(Math.floor(x/256) + '/' + Math.floor(y/256)); return t ? t[(y % 256)*256 + x % 256] : NaN; };
  const o = toPx(q.x, q.y, p.z), ex = toPx(q.x + 1, q.y, p.z), ey = toPx(q.x, q.y + 1, p.z), right = [ex.x - o.x, ex.y - o.y], down = [ey.x - o.x, ey.y - o.y], land = [];
  S.measure(q, toPx, p, tiles, (deg, x, y) => {
    const e = at(x + 1, y), w = at(x - 1, y), s = at(x, y + 1), n = at(x, y - 1); if (!(Math.min(at(x, y), e, w, s, n) >= SHORE_M)) return;
    const gx = w - e, gy = n - s;                // downhill, in pixels; then along the map's own right and down
    const r = gx*right[0] + gy*right[1], d = gx*down[0] + gy*down[1]; land.push([deg, d < 0 && -d >= Math.abs(r)]);
  });
  if (land.length < MIN_LAND) return null;
  land.sort((a, b) => b[0] - a[0]); const steep = land.filter(l => l[0] >= MIN_DEG);
  return { deg:+land[Math.floor(TOP*(land.length - 1))][0].toFixed(1), north:steep.length ? +(steep.filter(l => l[1]).length/steep.length).toFixed(2) : 0 };
}

// The lowest value of the top class of the natural breaks (Fisher and Jenks) of some numbers
function topClass(values){
  const v = values.slice().sort((a, b) => a - b), n = v.length, sum = [0], sq = [0]; for (const x of v){ sum.push(sum[sum.length - 1] + x); sq.push(sq[sq.length - 1] + x*x); }
  const dev = (i, j) => sq[j] - sq[i] - (sum[j] - sum[i])**2/(j - i), even = n < CLASSES || dev(0, n) < 1e-9; if (even) return Infinity;
  let last = v.map((_, j) => dev(0, j + 1)); let from = null;
  for (let k = 2; k <= CLASSES; k++){
    const cost = new Array(n).fill(Infinity), cut = new Array(n).fill(0);
    for (let j = k - 1; j < n; j++) for (let i = k - 1; i <= j; i++){ const c = last[i - 1] + dev(i, j + 1); if (c < cost[j]){ cost[j] = c; cut[j] = i; } }
    last = cost; from = cut;
  }
  return v[from[n - 1]];
}

// list: [{ x, y, deg, north }] of a region's squares -> the squares that get a sheer cliff
function pick(list){
  const least = Math.max(MIN_DEG, topClass(list.map(q => q.deg)));
  return list.filter(q => q.deg >= least && q.north < 0.5).map(q => ({ x:q.x, y:q.y }));
}

const api = { TOP, MIN_DEG, measure, topClass, pick };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.SheerGround = api;
})(typeof self !== 'undefined' ? self : this);
