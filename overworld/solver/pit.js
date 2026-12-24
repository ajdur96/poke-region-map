// O8a: the pit of a cave that goes down. Owner, 2026-12-23: "go down stairs into a pit and go into a cave that way", "it would
// be ok if it looked a little more organically shaped", and on the first drawing: "On the sides they look one level deep but at
// the north they look 3 levels deep. Also when there is a bend on the north end it doesn't seem to bend at all levels."
//
//   levels    two or three holes, each inside the one above it, so every side goes down the same number of steps and a bend in
//             the outer wall is a bend in every wall
//   walls     General cliff as Emerald's Safari Zone sinks grass into grass: a front to the north, a side to the west and east, and
//             to the south the thin rim of the ground above, seen from behind, with its rounded corners
//   way in    the stairs go straight down the north side; the cave's doorway stands in its two lowest walls
(function (root){
'use strict';

const SIZES = [[19, 15, 3], [18, 14, 3], [16, 12, 2], [14, 11, 2], [13, 10, 2]], DRAWS = 1500;         // wide, tall, levels deep

function rng(seed){ let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; }

// The pit as a look: { w, h, cells:[state or null], door:[x, y], entry:[x, y] top of its stairs, ring, levels }, or null when no
// draw holds together. T: rules.relief; legal(d, a, b): may b stand east (0) or south (1) of a; grass: the ground in and round it.
function pit(T, w, h, levels, seed, legal, grass){
  for (let n = 0; n < DRAWS; n++){ const p = draw(T, w, h, levels, rng(seed + n*7919), legal, grass); if (p) return p; }
  return null;
}
function draw(T, w, h, levels, r, legal, grass){
  const pick = a => a[Math.floor(r()*a.length)], K = T.cliff, Q = T.rock, G = T.rims, OUT = 99;
  // the outer hole: its first and last row in every column, with one or two steps in from each corner
  const steps = () => { const out = []; for (let k = pick([1, 2, 2]); k > 0; k--) for (let i = pick([1, 2, 2, 3]); i > 0; i--) out.push(k); return out; };
  const n = w - 2, side = [0, 1, 2, 3].map(steps), in2 = (a, b, i) => Math.max(side[a][i] || 0, side[b][n - 1 - i] || 0);
  const holes = [{ top:new Array(w).fill(OUT), low:new Array(w).fill(-1) }];
  for (let i = 0; i < n; i++){ holes[0].top[i + 1] = 1 + in2(0, 1, i); holes[0].low[i + 1] = h - 2 - in2(2, 3, i); }
  while (holes.length < levels){                                             // the next: a wall further in, two rows clear of the rim behind it
    const p = holes[holes.length - 1], q = { top:new Array(w).fill(OUT), low:new Array(w).fill(-1) };
    for (let x = 1; x < w - 1; x++){ const t = Math.max(p.top[x - 1], p.top[x], p.top[x + 1]) + 1, b = Math.min(p.low[x - 1], p.low[x], p.low[x + 1]) - 2; if (t < OUT && b > t){ q.top[x] = t; q.low[x] = b; } }
    holes.push(q);
  }
  const out = new Array(w*h).fill(null);
  for (const [k, q] of holes.entries()){
    const deep = (x, y, p = q) => x >= 0 && x < w && y >= p.top[x] && y <= p.low[x];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){
      if (deep(x, y)) continue;
      const N = deep(x, y - 1), S = deep(x, y + 1), E = deep(x + 1, y), W = deep(x - 1, y); if ((N && S) || (E && W)) return null;
      const s = S ? (E ? K.SE : W ? K.SW : K.S) : N ? (W ? K.NW : E ? K.NE : G[k].rim) : E ? K.E : W ? K.W : deep(x + 1, y + 1) ? K.inSE : deep(x - 1, y + 1) ? K.inSW
        : deep(x + 1, y - 1) || deep(x - 1, y - 1) ? G[k].rim : null;
      if (s === null) continue;
      if (out[y*w + x] !== null || (k && !deep(x, y, holes[k - 1]))) return null;
      out[y*w + x] = s;
    }
  }
  for (let c = 0; c < w*h; c++) for (const g of G){ if (out[c] === K.NW && out[c + 1] === g.rim) out[c + 1] = g.rimW; if (out[c] === K.NE && out[c - 1] === g.rim) out[c - 1] = g.rimE; }      // a rim rounds off beside a corner
  // the strips between two rims stay bare: nobody gets there, so no tall grass grows on them. Each is at the height of the rim below it,
  // so the player walks right up to a drop and stops there, with nothing blocked that looks open
  const inside = (x, y, k) => y >= holes[k].top[x] && y <= holes[k].low[x]; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < levels - 1; k++) if (inside(x, y, k) && !inside(x, y, k + 1) && out[y*w + x] === null) out[y*w + x] = G[k + 1].ground;
  // stairs and doorway in the straight part of the north side, where all its walls stand one on the other
  const flat = x => Array.from({ length:levels }, (_, k) => out[k*w + x]).every(s => s === K.S), door = levels - 1;
  const spots = []; for (let a = 1; a < w - 2; a++) if ([-1, 0, 1, 2].every(i => flat(a + i))) for (let b = 1; b < w - 1; b++) if ([-1, 0, 1].every(i => flat(b + i)) && (b < a - 2 || b > a + 3)) spots.push([a, b]);
  if (!spots.length) return null;
  const [a, b] = pick(spots);
  for (let k = 0; k < levels; k++) for (const i of [0, 1]) out[k*w + a + i] = T.stairs[i];
  out[door*w + b] = Q.door; out[(door - 1)*w + b] = Q.lintel; if (levels < 3) out[(door - 1)*w + b - 1] = K.upS; else out[(door - 2)*w + b] = K.upS;
  const at = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? out[y*w + x] : null) ?? grass;
  for (let y = -1; y < h; y++) for (let x = -1; x < w; x++) if (!legal(0, at(x, y), at(x + 1, y)) || !legal(1, at(x, y), at(x, y + 1))) return null;
  return { w, h, cells:out, door:[b, door], entry:[a, 0], ring:'all', levels };
}

const api = { pit, SIZES };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldPit = api;
})(typeof self !== 'undefined' ? self : this);
