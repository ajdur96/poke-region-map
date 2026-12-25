// O8a what fills a city's open ground, laid by cityLay.js: ponds, round trees, fenced gardens and yards, and flower beds.
// The owner, 2026-12-25, on cities with few houses: "too sparse! The right amount of houses but we need to fill in that space with
// other things". Emerald's towns are 6 to 28% plain grass (Littleroot apart), and the widest empty patch in most is 3 to 5 tiles.
//
// The widest empty patch gets the largest piece that fits, of another kind than those near it, until no patch is wider than WIDEST.
// Every piece keeps a ring of open grass, so the player walks round it and nothing is shut off. All tiles are General's, as
// Petalburg City, Oldale Town and Route 117 set them.
'use strict';

const WIDEST = 3, FLOWER = 4, NEAR = 9;       // widest empty square left, in tiles; two of a kind stand further apart than this
const POST = { tl:312, rail:329, tr:313, post:320, bl:328, br:306 };

const grid = (w, h, f) => ({ w, h, cells:Array.from({ length:w*h }, (_, c) => f(c % w, (c/w) | 0)) });
// n round trees side by side
const trees = n => grid(2*n, 3, (x, y) => y === 0 ? 462 + x % 2 : x === 0 ? [470, 486][y - 1] : x === 2*n - 1 ? [471, 487][y - 1] : [[468, 484], [469, 485]][x % 2][y - 1]);
// a pond, its upper bank a step lower on the left for the first `step` tiles; its lower bank is drawn on the grass below it
const pond = (w, h, step = 0) => grid(w, h + 1, (x, y) => y === h ? 2 : step && y === 0 && x < step ? null : step && y === 1 && x <= step ? (x === 0 ? 176 : x < step ? 177 : 192)
  : y === 0 ? (x === step ? 176 : x === w - 1 ? 178 : 177) : x === 0 ? 184 : x === w - 1 ? 186 : 161);
// a fence with a gate in its lower side; inside(x, y): what stands in it
const garden = (w, h, inside) => grid(w, h, (x, y) => { const l = x === 0, r = x === w - 1, t = y === 0, b = y === h - 1;
  if (t) return l ? POST.tl : r ? POST.tr : POST.rail; if (b) return l ? POST.bl : r ? POST.br : x === 1 || x === w - 2 ? POST.rail : null; if (l || r) return POST.post;
  return inside(x, y); });
const beds = (w, h) => garden(w, h, (x, y) => x > 1 && x < w - 2 && y < h - 2 ? FLOWER : null);
// a round tree in a yard, flowers beside it
const yard = (w, h, tree = trees(1)) => garden(w, h, (x, y) => x > 1 && x < 4 && y > 1 && y < 5 ? tree.cells[(y - 2)*2 + x - 2] : x > 4 && x < w - 2 && y > 1 && y < 4 ? FLOWER : null);
const bed = (w, h) => grid(w, h, () => FLOWER);
const PIECES = [['pond', pond(9, 6, 3)], ['pond', pond(7, 5, 2)], ['pond', pond(6, 4)], ['trees', trees(4)], ['trees', trees(3)], ['trees', trees(2)], ['trees', trees(1)],
  ['yard', yard(10, 7)], ['yard', yard(9, 7)], ['garden', beds(8, 5)], ['garden', beds(7, 5)], ['bed', bed(5, 2)], ['bed', bed(3, 2)], ['bed', bed(2, 2)], ['bed', bed(2, 1)]];
// long and square-cornered, for a city of more than four squares: the pools on Washington's Mall
const POOLS = [pond(14, 4), pond(12, 4), pond(10, 4), pond(9, 3), pond(7, 3)], POOLS_EACH = 2, MALL = 40;      // two, within so many tiles of the museum's steps
const PONDS = 2;                                  // per city without a park

// at(x, y): open ground nothing stands on; astride(x, y, w, h): on or across the line between two squares; rnd: seeded.
// Returns a map of tile to metatile; the tiles of a piece that stay grass are left out.
function fillCity({ M, at, astride, rnd, ponds = PONDS, mall = null }){
  const out = new Map(), free = new Uint8Array(M*M), put = [], near = new Int16Array(M*M), skip = new Uint8Array(M*M);
  for (let y = 1; y < M - 1; y++) for (let x = 1; x < M - 1; x++) free[y*M + x] = at(x, y) ? 1 : 0;
  const room = (x, y, w, h) => { for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) if (x + i < 0 || y + j < 0 || x + i >= M || y + j >= M || !free[(y + j)*M + x + i]) return false; return true; };
  const place = ({ kind, p, x, y }) => { put.push({ kind, x:x + p.w/2, y:y + p.h/2 }); p.cells.forEach((t, i) => { const c = (y + ((i/p.w) | 0))*M + x + i % p.w; free[c] = 0; if (t !== null) out.set(c, t); }); };
  // the pools first, the longest that fit, as near the mall as they can
  if (mall) for (let n = 0; n < POOLS_EACH; n++) for (const p of POOLS){ let best = null;
    for (let y = 1; y < M - p.h; y++) for (let x = 1; x < M - p.w; x++){ const far = Math.hypot(x + p.w/2 - mall[0], y + p.h/2 - mall[1]); if (far > MALL || (best && far >= best.far) || astride(x, y, p.w, p.h) || !room(x, y, p.w, p.h)) continue; best = { far, kind:'pond', p, x, y }; }
    if (best){ place(best); break; } }
  for (let n = 0; n < 400; n++){
    // the widest empty square that ends at each tile
    let top = null;
    for (let y = 1; y < M; y++) for (let x = 1; x < M; x++){ const c = y*M + x; near[c] = free[c] ? 1 + Math.min(near[c - 1], near[c - M], near[c - M - 1]) : 0; if (!skip[c] && near[c] > WIDEST && (!top || near[c] > top[0])) top = [near[c], x, y]; }
    if (!top) break;
    const [s, x1, y1] = top, cx = x1 - (s - 1)/2, cy = y1 - (s - 1)/2; let best = null;
    for (const [k, [kind, p]] of PIECES.entries()){ if (kind === 'pond' && put.filter(o => o.kind === 'pond').length >= ponds) continue;
      for (let y = Math.max(1, Math.floor(cy) - p.h); y <= cy; y++) for (let x = Math.max(1, Math.floor(cx) - p.w); x <= cx; x++){ if (x + p.w <= cx || y + p.h <= cy || !room(x, y, p.w, p.h) || astride(x, y, p.w, p.h)) continue;
        const mid = [x + p.w/2, y + p.h/2], twins = put.filter(o => o.kind === kind && Math.hypot(o.x - mid[0], o.y - mid[1]) < NEAR).length;
        const score = Math.sqrt(p.w*p.h) - 3*twins - 0.5*Math.hypot(mid[0] - cx - 0.5, mid[1] - cy - 0.5) + 2.5*rnd(21, k, n) + (kind === 'pond' ? 4 : 0);
        if (!best || score > best.score) best = { score, kind, p, x, y, mid }; } }
    if (!best){ skip[y1*M + x1] = 1; continue; }
    place(best);
  }
  return out;
}
// Round the core the city is wild, a home for the Pokémon of built-up land (the owner, 2026-12-25: "outside that cluster gets
// something that looks wild, we have encounters for urban anyhow"): empty lots, their fences half gone, full of tall grass.
// at(x, y): wild ground nothing stands on. Returns one [cells, inside] for
// each lot: a map of tile to metatile, null where it stays plain grass, and a tile in its middle.
const TALL = 13, LOTS = [[11, 7], [9, 6], [8, 6], [7, 5]], LOT_EACH = 280;      // one lot for so many tiles of wild ground, at most
function lot(w, h, left){
  const gone = left ? 0 : w - 1;                  // the side whose posts are gone; the rail above it just ends
  return garden(w, h, () => null).cells.map((t, i) => { const x = i % w, y = (i/w) | 0; return x === gone || (y === h - 1 && x === (left ? 1 : w - 2)) ? null : y > 0 && y < h - 1 && x > 1 && x < w - 2 ? TALL : t; });
}
function wildLots({ M, at, astride, rnd }){
  const out = [], used = new Uint8Array(M*M); let ground = 0; for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) if (at(x, y)) ground++;
  for (let n = 0; n < Math.floor(ground/LOT_EACH); n++){ const [w, h] = LOTS[(rnd(31, n)*LOTS.length) | 0]; let best = null;
    for (let y = 2; y < M - h - 2; y++) for (let x = 2; x < M - w - 2; x++){ const score = rnd(32 + n, x, y); if ((best && score <= best.score) || astride(x, y, w, h)) continue; let free = true;
      for (let j = -2; j <= h + 1 && free; j++) for (let i = -2; i <= w + 1; i++) if (!at(x + i, y + j) || used[(y + j)*M + x + i]){ free = false; break; }
      if (free) best = { score, x, y }; }
    if (!best) continue;
    out.push([new Map(lot(w, h, rnd(33, n) < 0.5).map((t, i) => [(best.y + ((i/w) | 0))*M + best.x + i % w, t])), (best.y + (h >> 1))*M + best.x + (w >> 1)]);
    for (let j = -4; j < h + 4; j++) for (let i = -4; i < w + 4; i++) if (best.x + i >= 0 && best.y + j >= 0 && best.x + i < M && best.y + j < M) used[(best.y + j)*M + best.x + i] = 1; }
  return out;
}
module.exports = { fillCity, wildLots, lot, PIECES };
