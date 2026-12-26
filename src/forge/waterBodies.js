// Which water is lake and which is sea, by sub-cell. Water that doesn't touch the map edge is a lake. Water that does is
// sea unless its elevation or the mapped lakes (Natural Earth, bundled) say otherwise.
// Loadable in the browser (WaterBodies) and in Node.
(function (root){
'use strict';

const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
const quantile = (list, f) => { list.sort((a, b) => a - b); return list[Math.floor((list.length - 1)*f)]; };

// Calls put(i) for every sub-cell whose centre lies in an outline ([{ x, y }] in sub-cells); even-odd ray cast.
function fillOutline(pts, w, h, put){
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const x0 = Math.max(0, Math.floor(Math.min(...xs))), x1 = Math.min(w - 1, Math.ceil(Math.max(...xs)));
  const y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(h - 1, Math.ceil(Math.max(...ys)));
  for (let sy = y0; sy <= y1; sy++) for (let sx = x0; sx <= x1; sx++){
    const px = sx + .5, py = sy + .5; let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++){
      const a = pts[i], c = pts[j];
      if ((a.y > py) !== (c.y > py) && px < (c.x - a.x)*(py - a.y)/(c.y - a.y) + a.x) inside = !inside;
    }
    if (inside) put(sy*w + sx);
  }
}

// g: { w, h, water (1 = water), elev (metres) or null, lakes: mapped lake outlines in sub-cells } -> Uint8Array, 1 = lake
function findLakes(g){
  const { w, h, water, elev } = g, n = w*h, lake = new Uint8Array(n), bodyOf = new Int32Array(n).fill(-1), bodies = [];
  for (let s = 0; s < n; s++){
    if (!water[s] || bodyOf[s] >= 0) continue;
    const cells = [s], shore = []; let edge = false; bodyOf[s] = bodies.length;
    for (let k = 0; k < cells.length; k++){
      const x = cells[k] % w, y = (cells[k]/w) | 0;
      for (let d = 0; d < 4; d++){
        const nx = x + DX[d], ny = y + DY[d];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h){ edge = true; continue; }
        const j = ny*w + nx;
        if (!water[j]){ if (elev) shore.push(elev[j]); }
        else if (bodyOf[j] < 0){ bodyOf[j] = bodies.length; cells.push(j); }
      }
    }
    // The elevation data carries the ocean floor (negative) and lake surfaces (their height), so a median above 1 m is a
    // lake even where the map cuts it. It also carries some lake beds (Great Lakes), so a shallow body (median above
    // −150 m; open sea near a coast is usually far deeper) is a lake too when even its lowest shore (10th percentile) is
    // above 20 m: a sea coast always has low ground somewhere, a lake's shore sits at the lake's level.
    const mid = elev ? quantile(cells.map(i => elev[i]), .5) : 0;
    const isLake = !edge || (!!elev && (mid > 1 || (mid > -150 && shore.length > 0 && quantile(shore, .1) > 20)));
    if (isLake) for (const i of cells) lake[i] = 1;
    bodies.push({ cells, isLake });
  }
  // A lake whose bed lies below sea level and whose shore is low looks like the sea to those rules (Lake Washington), so
  // mapped lakes have the last word. An outline speaks only for the body that holds most of its water: outlines are
  // rough, and one may spill into the sea next door. A body mostly inside mapped lakes is a lake as a whole; one that also
  // holds sea (joined to it by a canal) is a lake only inside the outlines.
  const mapped = new Uint8Array(n), hits = new Map();
  for (const pts of g.lakes || []){
    const inside = [], count = new Map();
    fillOutline(pts, w, h, i => { if (water[i]){ inside.push(i); count.set(bodyOf[i], (count.get(bodyOf[i]) || 0) + 1); } });
    const [body, most] = [...count].sort((a, b) => b[1] - a[1])[0] || [];
    if (body === undefined || bodies[body].isLake || most*2 <= inside.length) continue;
    for (const i of inside) if (bodyOf[i] === body && !mapped[i]){ mapped[i] = 1; hits.set(body, (hits.get(body) || 0) + 1); }
  }
  for (const [body, count] of hits){
    const { cells } = bodies[body], whole = count*2 >= cells.length;
    for (const i of cells) if (whole || mapped[i]) lake[i] = 1;
  }
  return lake;
}

const api = { findLakes, fillOutline };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.WaterBodies = api;
})(typeof self !== 'undefined' ? self : this);
