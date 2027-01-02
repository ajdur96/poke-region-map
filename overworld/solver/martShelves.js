// Which local shelf each town's Poké Mart has (owner, 2027-01-01: "every towns mart should be different"; the 16 shelves approved 2027-01-02).
//
//   measures  what a town's land is like, averaged over its squares, from the region the Forge exported
//   score     how far a town lies above the other towns on a measure, in standard deviations, so that what sets a town apart in ITS region counts: in a
//             wooded region trees say little. A measure on which all towns are alike says nothing (NOTHING)
//   match     every town at once, no shelf twice, the best sum of scores (the assignment problem, solved by the Hungarian method)
//
// What the shelves sell is in engine/townRooms (src/town_mart.c); tools/export/townRooms.py knows them by these names.
'use strict';
const { ZLC_FIELDS, NZ } = require('../../encounters/zoneProfiles.js');

const SHELVES = ['sea', 'beach', 'lake', 'riverbank', 'trees', 'grass', 'crops', 'dry', 'builtUp', 'height', 'relief', 'flat', 'mixed', 'cold', 'junction', 'remote'];
const NOTHING = -3, SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const mean = l => (l.length ? l.reduce((a, b) => a + b, 0)/l.length : 0);

// An export -> [{ name, squares, is:{ shelf: measure } }], one for each town or city
function measures(out){
  const e = out.editorState, bytes = s => (s ? Uint8Array.from(Buffer.from(s, 'base64')) : null), W = out.emerald.width, H = out.emerald.height, terrain = bytes(e.terrain), sub = Math.round(Math.sqrt(terrain.length/(W*H)));
  const zlc = e.zoneLc && bytes(e.zoneLc.data), elev = e.elev && new Float32Array(bytes(e.elev).buffer), temp = (out.squareLand || {}).temp, cells = q => Array.from({ length:sub*sub }, (_, c) => (q.y*sub + ((c/sub) | 0))*W*sub + q.x*sub + c % sub);
  const share = (q, f) => (zlc ? zlc[(q.y*W + q.x)*NZ + ZLC_FIELDS.indexOf(f)]/255 : 0), inside = q => q.x >= 0 && q.y >= 0 && q.x < W && q.y < H;
  const seaAround = q => { const near = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++){ const o = { x:q.x + dx, y:q.y + dy }; if (inside(o)) near.push(...cells(o).map(c => +(terrain[c] === 0))); } return mean(near); };
  const heights = q => { const l = elev ? cells(q).filter(c => terrain[c] !== 0).map(c => elev[c]) : []; return l.length ? { mean:mean(l), range:Math.max(...l) - Math.min(...l) } : { mean:0, range:0 }; };
  const variety = q => -ZLC_FIELDS.slice(0, 11).map(f => share(q, f)).filter(v => v > 0).reduce((a, v) => a + v*Math.log(v), 0);      // Shannon's index over the land cover classes
  const places = out.towns.filter(t => t.kind !== 'landmark'), key = q => `${q.x},${q.y}`, towned = new Set(places.flatMap(t => t.squares.map(key)));
  const routes = new Set(out.routes.flatMap(r => r.path || []).map(key).filter(k => !towned.has(k)));
  return places.map(t => {
    const avg = f => mean(t.squares.map(f)), cover = (...fs) => avg(q => fs.reduce((a, f) => a + share(q, f), 0));
    const away = places.filter(o => o !== t).flatMap(o => o.squares.flatMap(a => t.squares.map(b => Math.hypot(a.x - b.x, a.y - b.y))));
    return { name:t.name, squares:t.squares.map(({ x, y }) => [x, y]), is:{ sea:cover('seaWater') + avg(seaAround), beach:cover('beach'), lake:cover('lakeWater', 'freshWater'), riverbank:cover('riverside'),
      trees:cover('tree'), grass:cover('grass'), crops:cover('crop'), dry:cover('shrub', 'bare'), builtUp:cover('builtUp'), height:avg(q => heights(q).mean), relief:avg(q => heights(q).range), flat:-avg(q => heights(q).range), mixed:avg(variety),
      cold:temp ? -avg(q => temp[q.y*W + q.x] ?? 0) : 0, junction:new Set(t.squares.flatMap(q => SIDES.map(([dx, dy]) => key({ x:q.x + dx, y:q.y + dy }))).filter(k => routes.has(k))).size, remote:away.length ? Math.min(...away) : 0 } };
  });
}

// towns as measures() has them -> a score for each town and shelf
function scores(towns){
  const cols = SHELVES.map(s => { const l = towns.map(t => t.is[s]), m = mean(l), sd = Math.sqrt(mean(l.map(v => (v - m)**2))); return l.map(v => (sd > 1e-9 ? (v - m)/sd : NOTHING)); });
  return towns.map((_, i) => cols.map(c => c[i]));
}

// cost[row][column], no more rows than columns -> the column of each row, every column once at the most, for the least sum (Hungarian method with potentials)
function assign(cost){
  const n = cost.length, m = n ? cost[0].length : 0, u = Array(n + 1).fill(0), v = Array(m + 1).fill(0), rowOf = Array(m + 1).fill(0), from = Array(m + 1).fill(0);
  for (let i = 1; i <= n; i++){
    rowOf[0] = i; let j0 = 0; const least = Array(m + 1).fill(Infinity), used = Array(m + 1).fill(false);
    do {
      used[j0] = true; const i0 = rowOf[j0]; let delta = Infinity, j1 = 0;
      for (let j = 1; j <= m; j++) if (!used[j]){ const c = cost[i0 - 1][j - 1] - u[i0] - v[j]; if (c < least[j]){ least[j] = c; from[j] = j0; } if (least[j] < delta){ delta = least[j]; j1 = j; } }
      for (let j = 0; j <= m; j++) if (used[j]){ u[rowOf[j]] += delta; v[j] -= delta; } else least[j] -= delta;
      j0 = j1;
    } while (rowOf[j0]);
    while (j0){ rowOf[j0] = rowOf[from[j0]]; j0 = from[j0]; }
  }
  const out = Array(n).fill(-1); for (let j = 1; j <= m; j++) if (rowOf[j]) out[rowOf[j] - 1] = j - 1; return out;
}

// An export -> [{ name, squares:[[x, y]], shelf }] for its towns
function martShelves(out){
  const towns = measures(out); if (towns.length > SHELVES.length) throw new Error(`${towns.length} towns, but only ${SHELVES.length} local shelves for their Poké Marts`);
  const pick = assign(scores(towns).map(r => r.map(v => -v))); return towns.map(({ name, squares }, i) => ({ name, squares, shelf:SHELVES[pick[i]] }));
}
module.exports = { SHELVES, measures, scores, assign, martShelves };
