// Which squares get sheer cliffs (overworld/solver/sheer.js): the region's steepest land, where it doesn't mostly look north
// (owner, 2026-12-29: "Only on the steepest real ground"; "North facing cliffs would be hard to see").
// How steep a square is: the slope that the steepest 2% of its land reaches, on the pixels of src/forge/squareSlope.js. Water is left out:
// the elevation tiles are noise there. The squares that get one reach MIN_DEG and are among the steepest SHARE of the region's.
// Loadable in the browser (SheerGround) and in Node.
(function (root){
'use strict';

const S = typeof module !== 'undefined' && module.exports ? require('./squareSlope.js') : root.SquareSlope;
const TOP = 0.02, MIN_DEG = 20;                 // share of the land; degrees. MIN_DEG is also what counts as steep land when its facing is asked
const SHARE = 0.05;                             // of the region's squares, rounded up. Each cliff keeps hills out of nine squares, so mountains get few. Natural breaks were
                                                // tried first: for Arlington their top class came and went with three squares more or less
const MIN_LAND = 20, SHORE_M = 0.5;             // pixels of land a square must have; ground no higher than this is water

// One square on the grid's frame. toPx, p, tiles: as in squareSlope.js. -> { deg, north: share of its steep land that looks north on the map }, or null
function measure(q, toPx, p, tiles){
  const at = (x, y) => { const t = tiles.get(Math.floor(x/256) + '/' + Math.floor(y/256)); return t ? t[(y % 256)*256 + x % 256] : NaN; };
  const o = toPx(q.x, q.y, p.z), ex = toPx(q.x + 1, q.y, p.z), ey = toPx(q.x, q.y + 1, p.z), right = [ex.x - o.x, ex.y - o.y], down = [ey.x - o.x, ey.y - o.y], land = [];
  const whole = S.measure(q, toPx, p, tiles, (deg, x, y) => {
    const e = at(x + 1, y), w = at(x - 1, y), s = at(x, y + 1), n = at(x, y - 1); if (!(Math.min(at(x, y), e, w, s, n) >= SHORE_M)) return;
    const gx = w - e, gy = n - s;                // downhill, in pixels; then along the map's own right and down
    const r = gx*right[0] + gy*right[1], d = gx*down[0] + gy*down[1]; land.push([deg, d < 0 && -d >= Math.abs(r)]);
  });
  if (!whole || land.length < MIN_LAND) return null;          // too much of it didn't load, or it is water
  land.sort((a, b) => b[0] - a[0]); const steep = land.filter(l => l[0] >= MIN_DEG);
  return { deg:+land[Math.floor(TOP*(land.length - 1))][0].toFixed(1), north:steep.length ? +(steep.filter(l => l[1]).length/steep.length).toFixed(2) : 0 };
}

// list: [{ x, y, deg, north }] of a region's squares -> the squares that get a sheer cliff
function pick(list){
  const degs = list.map(q => q.deg).sort((a, b) => b - a), least = Math.max(MIN_DEG, degs[Math.ceil(SHARE*degs.length) - 1] || 0);
  return list.filter(q => q.deg >= least && q.north < 0.5).map(q => ({ x:q.x, y:q.y }));
}

// All squares of a region -> { pixelM, by:[{ x, y, deg, north }], sheer:[{ x, y }] }, for the region's export (squareLand.js)
function survey(squares, toPx, p, tiles){
  const by = squares.map(q => ({ x:q.x, y:q.y, ...measure(q, toPx, p, tiles) })).filter(q => q.deg !== undefined);
  return { pixelM:p.pixelM, by, sheer:pick(by) };
}

const api = { TOP, MIN_DEG, SHARE, measure, pick, survey };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.SheerGround = api;
})(typeof self !== 'undefined' ? self : this);
