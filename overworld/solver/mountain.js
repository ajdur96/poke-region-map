// O8a: the mountain over a cave that goes up. Owner, 2026-12-23: "caves where you go up several levels need to be mountains,
// so they should go up high enough that it would probably go off the frame."
//
//   shape     terraces of Emerald's General cliff, each front a line of steps like Routes 103 and 116, the next one behind and
//             above it, up and off the top of the square. Nobody climbs it; the cave's door stands in the lowest front,
//             two tiles tall there (Route 116's doorway)
//   where     best in a square with nothing mapped to its north, at its top edge. The rows near that edge hold no open ground
//             (VIEW), so the player never sees where the rock ends, and it keeps SIDE tiles off the squares beside it
//   peak      anywhere else the whole mountain stands in its square, back edge and all, tall enough that its top is out of
//             the frame from the door. Each terrace reaches a row further back than the one below, as on the hills (relief.js):
//             Emerald has no tile for a back edge with rock behind it
(function (root){
'use strict';

const SIDE = 7, VIEW = 5;                       // the engine draws 7 tiles to each side of the player and 5 above
const SIZES = [[22, 18], [22, 15], [20, 13], [18, 12], [16, 11]], DRAWS = 200;      // wide, tall
const PEAKS = [[20, 17], [18, 16], [17, 15], [15, 14], [14, 13]], PEAK_DRAWS = 12000;

function rng(seed){ let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; }

// The mountain as a look: { w, h, cells:[state or null], door:[x, y], ring, offTop }, or null when no draw holds together.
// T: rules.relief; legal(d, a, b): may b stand east (0) or south (1) of a; grass: the ground round it.
function mountain(T, w, h, seed, legal, grass){
  for (let n = 0; n < DRAWS; n++){ const m = draw(T, w, h, rng(seed + n*7919), legal, grass); if (m) return m; }
  return null;
}
function peak(T, w, h, seed, legal, grass){
  for (let n = 0; n < PEAK_DRAWS; n++){ const m = drawPeak(T, w, h, rng(seed + n*7919), legal, grass, T.crater); if (m) return m; }
  return null;
}
const NONE = -9;
// The fronts of the terraces, lowest first: the row of each in every column. Flat round the middle, then stepping up and away to both sides
function fronts(w, f, c, pick, more){
  const front = (mid, flat, y0, edge) => { const F = new Array(w).fill(NONE); for (let x = mid - flat; x <= mid + flat; x++) if (x >= edge && x < w - edge) F[x] = y0;
    for (const d of [-1, 1]) for (let y = y0, x = mid + d*(flat + 1); x >= edge && x < w - edge;){ y -= pick([1, 1, 2, 3]); for (let k = pick([1, 1, 2, 3]); k > 0 && x >= edge && x < w - edge; k--, x += d) F[x] = y; }
    return F; };
  const under = (p, x) => Math.min(p[Math.max(0, x - 1)], p[x], p[Math.min(w - 1, x + 1)]) - 1;       // clear of the front below
  const levels = [front(c, Math.min(5, (w >> 1) - 3), f, 0)];
  { // the second front stands right on the first over the door, so the wall there is two tiles tall
    const p = levels[0], F = new Array(w).fill(NONE), lo = c - pick([2, 3, 4]), hi = c + pick([2, 3, 4]);
    for (let x = lo; x <= hi; x++) F[x] = f - 1;
    for (const [d, x0] of [[-1, lo - 1], [1, hi + 1]]) for (let y = f - 1, x = x0; x >= 1 && x < w - 1; x += d){ y = Math.min(y - pick([0, 1, 1, 2, 3]), x === x0 ? p[x] - 1 : under(p, x)); F[x] = y; }
    levels.push(F);
  }
  for (let k = 2; more(levels[k - 1], k); k++){
    const p = levels[k - 1], F = front(c + pick([-2, -1, 0, 1, 2]), pick([1, 2, 3]), Math.max(...p) - pick([3, 4]), Math.min(k, 5)); levels.push(F.map((y, x) => (y === NONE ? NONE : Math.min(y, under(p, x)))));
  }
  return levels;
}
function draw(T, w, h, r, legal, grass){
  const pick = a => a[Math.floor(r()*a.length)], f = h - 1, c = (w >> 1) + pick([-2, -1, 0, 1, 2]);
  const levels = fronts(w, f, c, pick, (p, k) => Math.max(...p) > 2 && k < 9);
  const on = (k, x, y) => k < levels.length && x >= 0 && x < w && Math.max(y, 0) <= levels[k][x], K = T.cliff, out = new Array(w*h).fill(null);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; on(k, x, y); k++){
    const s = on(k, x, y + 1), o = on(k, x - 1, y), e = on(k, x + 1, y), up = k > 0; if (!o && !e) return null;
    const face = !s ? (!o ? (up ? 'upSW' : 'SW') : !e ? (up ? 'upSE' : 'SE') : up ? 'upS' : 'S') : !o ? (up ? 'upW' : 'W') : !e ? (up ? 'upE' : 'E') : !on(k, x - 1, y + 1) ? 'inSW' : !on(k, x + 1, y + 1) ? 'inSE' : null;
    out[y*w + x] = face ? K[face] : T.rock.top; if (face) break;
  }
  return finish(T, w, h, out, c, levels.length, legal, grass, { offTop:true });
}
// A whole mountain: the same fronts, each terrace closed by a back edge
function drawPeak(T, w, h, r, legal, grass, crater){
  const pick = a => a[Math.floor(r()*a.length)], f = h - 1, c = (w >> 1) + pick([-1, 0, 1]);
  const levels = fronts(w, f, c, pick, (p, k) => Math.max(...p) > (crater ? crater.length + 6 : 5) && k < 6), n = levels.length, K = T.cliff, out = new Array(w*h).fill(null); if (n < 3) return null;
  // the back edges, highest first: each starts a tile out from the one above it, then steps down and away to both sides
  const backs = []; let lo = c - pick(crater ? [4, 5] : [1, 2, 3]), hi = c + pick(crater ? [4, 5] : [1, 2, 3]);
  for (let k = n - 1; k >= 0; k--){
    const B = new Array(w).fill(99), y0 = n - 1 - k; if (k < n - 1){ lo -= 1; hi += pick([1, 1, 2]); }
    for (let x = lo; x <= hi; x++) if (x >= 0 && x < w) B[x] = y0;
    for (const [d, x0] of [[-1, lo - 1], [1, hi + 1]]) for (let y = y0, x = x0, steps = pick(k ? [0, 0, 1] : [1, 2, 3]); steps > 0; steps--){ y += pick([1, 2, 3]); for (let j = pick([1, 1, 2]); j > 0; j--, x += d) if (x >= 0 && x < w) B[x] = y; }
    backs[k] = B;
  }
  const on = (k, x, y) => k < n && x >= 0 && x < w && y >= backs[k][x] && y <= levels[k][x], UP = { W:'upW', E:'upE', SW:'upSW', S:'upS', SE:'upSE' };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = n - 1; k >= 0; k--){
    if (!on(k, x, y)) continue;
    const N = on(k, x, y - 1), s = on(k, x, y + 1), o = on(k, x - 1, y), e = on(k, x + 1, y); if ((!N && !s) || (!o && !e)) return null;
    const face = !N ? (!o ? 'NW' : !e ? 'NE' : 'N') : !s ? (!o ? 'SW' : !e ? 'SE' : 'S') : !o ? 'W' : !e ? 'E'
      : !on(k, x - 1, y - 1) ? 'inNW' : !on(k, x + 1, y - 1) ? 'inNE' : !on(k, x - 1, y + 1) ? 'inSW' : !on(k, x + 1, y + 1) ? 'inSE' : null;
    const raised = k > 0 && (/W/.test(face) ? on(k - 1, x - 1, y) : /E/.test(face) ? on(k - 1, x + 1, y) : on(k - 1, x, y + 1));       // rock of the terrace below beside it, or grass
    if (k < n - 1 && !N && on(k + 1, x, y - 1)) return null;                                            // a back edge behind a higher terrace
    out[y*w + x] = face ? K[raised && UP[face] ? UP[face] : face] : T.rock.top; break;
  }
  if (![0, 1].every(x => out.some((s, i) => s !== null && i % w === (x ? w - 1 : 0))) || !out.slice(0, w).some(s => s !== null)) return null;                        // it fills its size
  if (crater){                                                            // a volcano: its crater in the middle of the highest terrace
    const cw = crater[0].length, spots = []; for (let y = 1; y < h - crater.length; y++) for (let x = 1; x < w - cw; x++)
      if (Array.from({ length:(crater.length + 2)*(cw + 2) }, (_, i) => (y - 1 + ((i/(cw + 2)) | 0))*w + x - 1 + i % (cw + 2)).every(c => out[c] === T.rock.top && on(n - 1, c % w, (c/w) | 0))) spots.push([x, y]);
    if (!spots.length) return null; const [x, y] = pick(spots); crater.forEach((row, j) => row.forEach((s, i) => { out[(y + j)*w + x + i] = s; }));
  }
  return finish(T, w, h, out, c, n, legal, grass, {});
}
// The door in the lowest front, and every pair of tiles checked
function finish(T, w, h, out, c, tiers, legal, grass, more){
  const K = T.cliff, f = h - 1;
  for (let x = 0; x < w; x++) if (out[f*w + x] === K.S && out[(f - 1)*w + x] === K.upS) out[f*w + x] = T.rock.foot;       // the foot of a wall two tiles tall
  if (more.offTop !== true && [-1, 0, 1, 2].some(i => out[(f - 1)*w + c + i] !== K.upS || out[f*w + c + i] !== T.rock.foot)) return null;
  [out[(f - 1)*w + c], out[(f - 1)*w + c + 1], out[f*w + c]] = [T.rock.lintel, T.rock.wall, T.rock.door];
  const top = more.offTop ? 0 : -1, at = (x, y) => (x >= 0 && x < w && y >= 0 && y < h ? out[y*w + x] : null) ?? grass;
  for (let y = top; y < h; y++) for (let x = -1; x < w; x++) if (!legal(0, at(x, y), at(x + 1, y)) || !legal(1, at(x, y), at(x, y + 1))) return null;
  return { w, h, cells:out, door:[c, f], ring:'all', ...more, tiers };
}

const api = { mountain, peak, SIZES, PEAKS, SIDE, VIEW };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldMountain = api;
})(typeof self !== 'undefined' ? self : this);
