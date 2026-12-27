// How steep each square is, for telling rocky ground from land cover that hides it (cliffs under trees read as forest).
// Slope depends on the size of the pixel it is measured on: the coarser the pixel, the flatter the mountain. So it is read
// from the elevation tiles at a fixed fine scale, never from the Forge's own terrain samples, and the pixel size is saved with it.
// Loadable in the browser (SquareSlope) and in Node.
(function (root){
'use strict';

const TILE_PX = 256, EARTH_M = 40075016.686;
const PIXEL_M = 30;                          // measure on pixels this size or a little finer
const MAX_TILES = 300;                       // a wide region steps down to coarser pixels rather than download more than this
const CUTOFFS = [25, 30, 35, 40, 45];        // degrees; the share of the square at least this steep is saved for each

const metresPerPx = (lat, z) => EARTH_M*Math.cos(lat*Math.PI/180)/(TILE_PX*2**z);
const elevOf = (r, g, b) => r*256 + g + b/256 - 32768;     // Terrarium encoding

// The tiles that cover some squares at zoom z, as "x/y" keys, with a pixel to spare for the neighbours a slope needs.
// toPx(u, v, z): fractional square coordinates -> web-mercator pixels.
function tilesFor(squares, toPx, z){
  const keys = new Set();
  for (const q of squares){
    const c = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([u, v]) => toPx(q.x + u, q.y + v, z)), xs = c.map(p => p.x), ys = c.map(p => p.y);
    const at = v => Math.floor(v/TILE_PX);
    for (let tx = at(Math.min(...xs) - 1); tx <= at(Math.max(...xs) + 1); tx++)
      for (let ty = at(Math.min(...ys) - 1); ty <= at(Math.max(...ys) + 1); ty++) keys.add(tx + '/' + ty);
  }
  return keys;
}

// -> { z, pixelM, tiles }: the zoom for PIXEL_M, or the finest one under it that stays within MAX_TILES
function plan(squares, toPx, lat){
  let z = 0; while (z < 15 && metresPerPx(lat, z) > PIXEL_M) z++;
  let tiles = tilesFor(squares, toPx, z);
  while (z > 1 && tiles.size > MAX_TILES) tiles = tilesFor(squares, toPx, --z);
  return { z, pixelM:+metresPerPx(lat, z).toFixed(1), tiles };
}

// One square. tiles: Map of "x/y" -> Float32Array(256×256) elevations; a missing tile leaves its samples out.
// -> { mean, steep:{ 25:share, … } }, or null where under 90% of the square could be read
// each(deg, x, y, u, v): called for every pixel measured, with its slope, its world pixel and its place in square coordinates
function measure(q, toPx, p, tiles, each){
  const elev = (x, y) => { const t = tiles.get(Math.floor(x/TILE_PX) + '/' + Math.floor(y/TILE_PX));
    return t ? t[(y % TILE_PX)*TILE_PX + x % TILE_PX] : NaN; };
  const a = toPx(q.x, q.y, p.z), b = toPx(q.x + 1, q.y, p.z), n = Math.max(4, Math.min(400, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y))));
  const count = CUTOFFS.map(() => 0); let sum = 0, got = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++){
    const c = toPx(q.x + (i + .5)/n, q.y + (j + .5)/n, p.z), x = Math.floor(c.x), y = Math.floor(c.y);
    const rise = Math.hypot(elev(x + 1, y) - elev(x - 1, y), elev(x, y + 1) - elev(x, y - 1))/2;
    if (Number.isNaN(rise)) continue;
    const deg = Math.atan(rise/p.pixelM)*180/Math.PI;
    if (each) each(deg, x, y, q.x + (i + .5)/n, q.y + (j + .5)/n);
    got++; sum += deg; CUTOFFS.forEach((d, k) => { if (deg >= d) count[k]++; });
  }
  if (got < .9*n*n) return null;
  return { mean:+(sum/got).toFixed(1), steep:Object.fromEntries(CUTOFFS.map((d, k) => [d, +(count[k]/got).toFixed(3)])) };
}

const api = { PIXEL_M, MAX_TILES, CUTOFFS, metresPerPx, elevOf, tilesFor, plan, measure };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.SquareSlope = api;
})(typeof self !== 'undefined' ? self : this);
