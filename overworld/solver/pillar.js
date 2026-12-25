// D4: the floors of a tower, drawn the way the inside of Sky Pillar is: one room a floor, a wall two tiles high to the north, pits, rubble and
// cracked ground. Only neighbour pairs Sky Pillar shows (rules-cave.json, 'pillar'). How big, how much of what: overworld/dungeonStyles.json.
// Browser-loadable (OverworldPillar).
//
//   pits      a hole with sides, nobody walks into one
//   rubble    single stones, that with the pits make the way on a long one
//   cracked   ground that gives way under whoever walks on it: the player falls to the same spot one floor down, which is always firm, open ground.
//             The way on goes round it; the way across it is far shorter, for whoever is fast enough
//   ways      out at the south of the first floor; stairs in the north wall join the floors
(function (root){
'use strict';

const DRAWS = 1500, TOWERS = 20, SHORTER = 6;              // steps the way across cracked ground saves, at least

function rng(seed){ let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; }

// Floor k, over the floor 'under' ({ firm: tiles to land on }): { w, h, cells:[metatile, collision, elevation] by tile, ways, cracks, steps, across } or null
function floor(L, style, k, under, seed){
  const legal = L.legal || (L.legal = [L.east, L.south].map(p => new Set(p.map(([a, b]) => a*1024 + b))));
  for (let n = 0; n < DRAWS; n++){ const f = draw(L, style, k, under, rng((seed + n*7919) >>> 0), legal); if (f){ f.draws = n + 1; return f; } }
  return null;
}

function draw(L, style, k, under, r, legal){
  const first = k === 0, last = k === style.floors.length - 1, [w, h] = style.floors[k], int = (a, b) => a + Math.floor(r()*(b - a + 1)), no = why => { if (style.why) style.why(why); return null; }, at = (x, y) => y*w + x;
  const id = new Uint16Array(w*h).fill(L.floor), kept = new Set(), ways = {}, keep = (x, y) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) kept.add(at(x + i, y + j)); };
  for (let x = 0; x < w; x++){ id[at(x, 0)] = L.wall[0]; id[at(x, 1)] = L.wall[1]; id[at(x, 2)] = L.shade; }
  const stair = (name, x, tiles) => { for (const j of [0, 1]) for (const i of [0, 1, 2]) id[at(x - 1 + i, j)] = tiles[j][i]; ways[name] = at(x, 1); keep(x, 3); };
  // the stairs back lie right above the ones they lead to
  if (first){ const x = int(4, w - 6); ways.out = at(x, h - 1); id[at(x, h - 1)] = L.mat[0]; id[at(x + 1, h - 1)] = L.mat[1]; for (const i of [-1, 0, 1, 2]) for (const j of [1, 2]) kept.add(at(x + i, h - j)); }
  else stair('back', under.on, L.down);
  if (!last){ const x = first ? (r() < 0.5 ? int(1, 3) : int(w - 4, w - 2)) : int(1, w - 2); if (!first && Math.abs(x - under.on) < 4) return no('its stairs too close together'); stair('on', x, L.up); }

  // pits, two tiles or more from the walls and each other
  const pits = [], P = L.pit;
  for (let t = 0; t < 60 && pits.length < style.pits[k]; t++){ const pw = int(...style.pitWidth), ph = int(...style.pitHeight), x0 = int(1, w - pw - 1), y0 = int(4, h - ph - 1);
    if (x0 + pw > w - 1 || y0 + ph > h - 1 || pits.some(p => x0 < p.x + p.w + 2 && p.x < x0 + pw + 2 && y0 < p.y + p.h + 2 && p.y < y0 + ph + 2)) continue;
    let free = true; for (let y = y0; y < y0 + ph; y++) for (let x = x0; x < x0 + pw; x++) if (kept.has(at(x, y))) free = false; if (!free) continue;
    for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) id[at(x0 + x, y0 + y)] = y === ph - 1 ? (x === 0 ? P.sw : x === pw - 1 ? P.se : P.s) : y > 1 ? P.fill : [[P.nw, P.n, P.ne], [P.w, P.fill, P.e]][y][x === 0 ? 0 : x === pw - 1 ? 2 : 1];
    pits.push({ x:x0, y:y0, w:pw, h:ph }); }
  if (pits.length < style.pits[k]) return no('no room for its pits');

  // rubble in rows across the ways round the pits, and here and there
  const plain = c => id[c] === L.floor || id[c] === L.shade, stone = c => { id[c] = (id[c] === L.shade ? L.shadeRubble : L.rubble)[int(0, 1)]; };
  let left = style.rubble[k]; for (let t = 0; t < 80 && left > 0; t++){ const n = Math.min(left, int(1, 4)), [i, j] = r() < 0.5 ? [1, 0] : [0, 1], x = int(0, w - 1), y = int(2, h - 1); for (let m = 0; m < n; m++){ const a = x + i*m, b = y + j*m, c = at(a, b); if (a < w && b < h && plain(c) && !kept.has(c)){ stone(c); left--; } } }

  // the shortest way on; ground it does not need may crack, in patches, where the floor below is firm
  const start = ways.out ?? ways.back, near = c => [c % w ? c - 1 : -1, c % w < w - 1 ? c + 1 : -1, c - w, c + w].filter(n => n >= 0 && n < w*h), door = new Set(Object.values(ways)), solid = c => !(plain(c) || id[c] === L.cracked || door.has(c) || L.mat.includes(id[c]));
  const reach = (from, shut) => { const d = new Map([[from, 0]]), was = new Map(); for (const [c, n] of d) for (const e of near(c)) if (!solid(e) && !shut(e) && !d.has(e)){ d.set(e, n + 1); was.set(e, c); } return { d, was }; };
  let cracked = new Set();
  if (under){ const patches = []; for (let t = 0; t < 40 && cracked.size < style.cracked[k]; t++){ const pw = int(2, 5), ph = int(2, 4), x0 = int(0, w - pw), y0 = int(3, h - ph), put = []; for (let y = y0; y < y0 + ph; y++) for (let x = x0; x < x0 + pw; x++){ const c = at(x, y); if (id[c] === L.floor && !kept.has(c) && under.firm.has(c) && r() < 0.95) put.push(c); }
      if (put.length < 3) continue; for (const c of put) cracked.add(c); patches.push(put); } if (cracked.size < style.cracked[k]) return no('too little ground to crack');
    for (const c of cracked) id[c] = L.cracked; }
  const goal = () => ways.on ?? ways.end;
  const firm = reach(start, c => id[c] === L.cracked);
  // what only cracked ground leads to: rubble lies there, or it cracks as well
  for (let c = 0; c < w*h; c++) if (!solid(c) && id[c] !== L.cracked && !firm.d.has(c)){ if (door.has(c)) return no('the way on cut off'); stone(c); }
  if (last){ const far = [...firm.d].filter(([c]) => plain(c) && near(c).every(n => n >= 0)).sort((a, b) => b[1] - a[1])[0]; ways.end = far[0]; }
  const all = reach(start, () => false); for (const c of cracked) if (!all.d.has(c)){ cracked.delete(c); stone(c); }
  if (under && cracked.size < style.cracked[k]*0.8) return no('too little cracked ground left');
  const steps = firm.d.get(goal()); if (steps === undefined || steps < style.ladderSteps[k]) return no('the way on too near');
  if (under && steps - all.d.get(goal()) < SHORTER) return no('cracked ground that saves nothing');
  const lone = id.filter(v => L.rubble.includes(v) || L.shadeRubble.includes(v)).length; if (lone > style.rubble[k]*1.6) return no('too much rubble');
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){ const a = id[at(x, y)]; if (x < w - 1 && !legal[0].has(a*1024 + id[at(x + 1, y)])) return no(`${a} beside ${id[at(x + 1, y)]}`); if (y < h - 1 && !legal[1].has(a*1024 + id[at(x, y + 1)])) return no(`${a} over ${id[at(x, y + 1)]}`); }
  return { w, h, cells:Array.from(id, (m, c) => (solid(c) ? [m, 1, 0] : [m, 0, 3])), ways, bridges:[], lakes:[], ledges:[], ...(cracked.size ? { cracks:[...cracked].sort((a, b) => a - b).map(c => [c % w, (c/w) | 0]) } : {}), steps, across:all.d.get(goal()),
    firm:new Set([...firm.d.keys()].filter(c => id[c] === L.floor)), on:ways.on === undefined ? null : ways.on % w };
}

// From the first floor up, each over the one it was drawn for; one that nothing fits over is drawn again
function floors(L, style, seed){
  for (let n = 0; n < TOWERS; n++){ const out = []; for (let k = 0; k < style.floors.length; k++){ const f = floor(L, style, k, out[k - 1], (seed + n*104729 + k*1009) >>> 0); if (!f) break; out.push(f); } if (out.length === style.floors.length) return out; }
  return null;
}

const api = { floors };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldPillar = api;
})(typeof self !== 'undefined' ? self : this);
