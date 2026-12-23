// O8a: the pit of a cave that goes down. Owner, 2026-12-23: "go down stairs into a pit and go into a cave that way", and "it
// would be ok if it looked a little more organically shaped", so every pit is drawn anew.
//
//   north     a wall of General cliff three tiles tall, the stairs and the cave's doorway in it. Its line steps down towards the sides
//   sides     one tile of cliff
//   south     the thin rim of a bank, seen from behind, stepping the other way
(function (root){
'use strict';

const TALL = 3, SIZES = [[13, 5], [12, 5], [11, 4], [10, 4], [9, 3]], DRAWS = 60;         // floor: wide, deep between the steps

function rng(seed){ let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; }

// The pit as a look: { w, h, cells:[state or null], door:[x, y], entry:[x, y] top of its stairs, ring }, or null when no draw
// holds together. T: rules.relief; legal(d, a, b): may b stand east (0) or south (1) of a; grass: the ground in and round it.
function pit(T, wide, deep, seed, legal, grass){
  for (let n = 0; n < DRAWS; n++){ const p = draw(T, wide, deep, rng(seed + n*7919), legal, grass); if (p) return p; }
  return null;
}
function draw(T, n, deep, r, legal, grass){
  const pick = a => a[Math.floor(r()*a.length)], K = T.cliff, Q = T.rock;
  // steps from a side towards the middle: how far each column still is from the middle's line
  const steps = () => { const out = new Array(n).fill(0); let x = 0; const left = []; for (let k = pick([0, 1, 1, 2, 2]); k > 0; k--) for (let i = pick([1, 2, 2, 3]); i > 0; i--) left.push(k); for (; x < left.length && x < n; x++) out[x] = left[x]; return out; };
  const line = () => { const a = steps(), b = steps().reverse(); return a.map((v, x) => Math.max(v, b[x])); };
  const north = line(), south = line(), low = Math.min(...north), top = north.map(v => v - low), dip = Math.min(...south), far = Math.max(...top) + TALL + deep - 1 + Math.max(...south) - dip;
  if (!top.some(v => v) || south.every(v => v === dip)) return null;                       // steps on both sides, or it looks dug
  const bot = south.map(v => far - (v - dip)), w = n + 2, h = far + 2;                      // last row of floor in each column
  const floor = (x, y) => x >= 0 && x < n && y >= top[x] + TALL && y <= bot[x], wall = (x, y) => x >= 0 && x < n && y >= top[x] && y < top[x] + TALL;
  const out = new Array(w*h).fill(null);
  for (let y = 0; y < h; y++) for (let x = -1; x <= n; x++){
    let s = null;
    if (floor(x, y)) continue;
    if (wall(x, y)){ const k = y - top[x], at = X => (X < 0 || X >= n ? top[x] : top[X]);
      s = k === 0 ? (at(x - 1) > top[x] ? K.inSE : at(x + 1) > top[x] ? K.inSW : K.upS) : k === 1 ? Q.wall : floor(x - 1, y) ? K.SW : floor(x + 1, y) ? K.SE : Q.foot;
    } else {
      const from = X => X >= 0 && X < n && y >= top[X] && y <= bot[X], under = x < 0 || x >= n || y > bot[x];
      if (under && from(x + 1)) s = y === top[x + 1] ? K.inSE : y < top[x + 1] + TALL ? K.upE : K.E;
      else if (under && from(x - 1)) s = y < top[x - 1] + TALL ? K.inSW : K.W;
      else if (floor(x, y - 1)) s = Q.rim;
    }
    out[y*w + x + 1] = s;
  }
  // stairs and doorway, each on a straight run of the wall, a tile of wall between them
  const flat = (x, m) => x >= 1 && x + m < n && Array.from({ length:m + 2 }, (_, i) => top[x - 1 + i]).every(t => t === top[x]);
  const spots = []; for (let a = 1; a < n - 2; a++) if (flat(a, 2)) for (let b = 1; b < n - 1; b++) if (flat(b, 1) && [b, b + 1, b + 2].every(i => out[(top[b] + 2)*w + i] === Q.foot) && (b < a - 1 || b > a + 2)) spots.push([a, b]);
  if (!spots.length) return null;
  const [a, b] = pick(spots);
  for (let k = 0; k < TALL; k++) for (const i of [0, 1]) out[(top[a] + k)*w + a + 1 + i] = T.stairs[i];
  out[(top[b] + 1)*w + b + 1] = Q.lintel; out[(top[b] + 2)*w + b + 1] = Q.door;
  const at = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? out[y*w + x] : null) ?? grass;
  for (let y = -1; y < h; y++) for (let x = -1; x < w; x++) if (!legal(0, at(x, y), at(x + 1, y)) || !legal(1, at(x, y), at(x, y + 1))) return null;
  return { w, h, cells:out, door:[b + 1, top[b] + 2], entry:[a + 1, top[a]], ring:'all' };
}

const api = { pit, SIZES };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldPit = api;
})(typeof self !== 'undefined' ? self : this);
