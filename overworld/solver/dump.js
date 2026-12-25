// D4: the floors of a landfill. Owner, 2026-12-24: "mostly one open room, some alcoves. lots of rubbish that makes a maze. mud here too."
// Settings: overworld/dungeonStyles.json. Browser-loadable (OverworldDump).
//
//   pit       one big room cut out of cave rock, its corners stepped, with alcoves in its sides
//   rubbish   a maze: rows of crates, barrels, chairs and machines on a grid, one way from any part to any other and a few ways round, with
//             heaps where rows meet and a few clearings. Rows are one tile thick and the ways between them three wide
//   mud       pools in the clearings and here and there across a way
//   ways      the first floor opens to the south; ladders join the floors, far apart by the maze
(function (root){
'use strict';

const DRAWS = 400, RIM = 3, STEP = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function rng(seed){ let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; }

function floor(L, style, k, seed){
  for (let n = 0; n < DRAWS; n++){ const f = draw(L, style, k, rng((seed + n*7919) >>> 0)); if (f){ f.draws = n + 1; return f; } }
  return null;
}
function draw(L, style, k, r){
  const [w, h] = style.floors[k], N = w*h, first = k === 0, last = k === style.floors.length - 1, P = style.pitch, int = (a, b) => a + Math.floor(r()*(b - a + 1)), pick = a => a[Math.floor(r()*a.length)], at = (x, y) => y*w + x;
  const open = new Uint8Array(N), get = (g, x, y) => x >= 0 && y >= 0 && x < w && y < h && g[at(x, y)] > 0;

  // the pit: a rectangle, less a stepped corner each, and alcoves cut into the rock round it
  const deep = style.alcoveDepth[1], x0 = RIM + deep, y0 = RIM + deep, x1 = w - 1 - RIM - deep, y1 = h - 1 - RIM - deep, corner = [0, 1, 2, 3].map(() => { const out = []; for (let s = int(2, 4); s > 0; s--) for (let i = int(1, 2); i > 0; i--) out.push(s); return out; });
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++){ const e = Math.min(x - x0, x1 - x), top = (corner[x - x0 < x1 - x ? 0 : 1][e] || 0), low = (corner[x - x0 < x1 - x ? 2 : 3][e] || 0); if (y >= y0 + top && y <= y1 - low) open[at(x, y)] = 1; }
  const alcoves = []; for (let n = int(...style.alcoves), t = 0; alcoves.length < n && t < 200; t++){
    const side = pick(first ? 'NWE' : 'NSWE'), wide = int(...style.alcoveWidth), d = int(...style.alcoveDepth), flat = side === 'N' || side === 'S', from = flat ? int(x0 + 6, x1 - 5 - wide) : int(y0 + 6, y1 - 5 - wide);
    const box = side === 'N' ? [from, y0 - d, from + wide - 1, y0] : side === 'S' ? [from, y1, from + wide - 1, y1 + d] : side === 'W' ? [x0 - d, from, x0, from + wide - 1] : [x1, from, x1 + d, from + wide - 1];
    if (alcoves.some(a => a.side === side && Math.abs(a.from - from) < style.alcoveWidth[1] + 4)) continue; alcoves.push({ side, from, box }); for (let y = box[1]; y <= box[3]; y++) for (let x = box[0]; x <= box[2]; x++) open[at(x, y)] = 1;
  }

  // the rock: which wall by the sides and corners that are open
  const cells = new Int32Array(N).fill(L.floor), W = L.wall;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){ if (open[at(x, y)]) continue; const n = get(open, x, y - 1), s = get(open, x, y + 1), e = get(open, x + 1, y), v = get(open, x - 1, y); if ((n && s) || (e && v)) return null;
    const p = s ? (v ? W.SW : e ? W.SE : W.S) : n ? (v ? W.NW : e ? W.NE : W.N) : v ? W.W : e ? W.E : get(open, x - 1, y + 1) ? W.inSW : get(open, x + 1, y + 1) ? W.inSE : get(open, x - 1, y - 1) ? W.inN.slice(1) : get(open, x + 1, y - 1) ? W.inN : null;
    cells[at(x, y)] = p ? p[0] : L.top; }

  // the way out: in the south wall, where it runs straight
  const junk = new Uint8Array(N), keep = new Uint8Array(N), hold = (c, d) => { for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) if (c + j*w + i >= 0 && c + j*w + i < N) keep[c + j*w + i] = 1; }, ways = {};
  if (first){ const spots = []; for (let x = x0 + 6; x < x1 - 6; x++) if ([-2, -1, 0, 1, 2].every(i => get(open, x + i, y1) && !get(open, x + i, y1 + 1))) spots.push(x); if (!spots.length) return null; const x = pick(spots), c = at(x, y1); [0, 1, 2].forEach(i => { cells[c + w - 1 + i] = L.exit[i]; }); cells[c] = L.exitFloor; ways.out = c; hold(c, 1); }

  // the maze on its grid: a tree, a few ways round, and clearings with no rows in them
  const cols = Math.floor((x1 - x0 + 2)/P), rows = Math.floor((y1 - y0 + 2)/P), ox = x0 + ((x1 - x0 + 2 - cols*P) >> 1), oy = y0 + ((y1 - y0 + 2 - rows*P) >> 1), M = cols*rows, name = (i, j) => j*cols + i, link = new Set(), key = (a, b) => (a < b ? a*1000 + b : b*1000 + a);
  const near = c => STEP.map(([i, j]) => [c % cols + i, ((c/cols) | 0) + j]).filter(([i, j]) => i >= 0 && j >= 0 && i < cols && j < rows).map(([i, j]) => name(i, j));
  const seen = new Set([int(0, M - 1)]), stack = [...seen]; while (stack.length){ const c = stack[stack.length - 1], free = near(c).filter(n => !seen.has(n)); if (!free.length){ stack.pop(); continue; } const n = pick(free); seen.add(n); link.add(key(c, n)); stack.push(n); }
  for (let c = 0; c < M; c++) for (const n of near(c)) if (n > c && r() < style.loops) link.add(key(c, n));
  const clear = []; for (let n = int(...style.clearings), t = 0; clear.length < n && t < 60; t++){ const i = int(0, cols - 2), j = int(0, rows - 2); if (clear.some(([a, b]) => Math.abs(a - i) < 3 && Math.abs(b - j) < 3)) continue; clear.push([i, j]); link.add(key(name(i, j), name(i + 1, j))).add(key(name(i, j), name(i, j + 1))).add(key(name(i + 1, j), name(i + 1, j + 1))).add(key(name(i, j + 1), name(i + 1, j + 1))); }
  const heap = (x, y) => { if (get(open, x, y) && !keep[at(x, y)]) junk[at(x, y)] = 1; }, row = (i, j, right) => { for (let t = -1; t < P; t++) right ? heap(ox + (i + 1)*P - 1, oy + j*P + t) : heap(ox + i*P + t, oy + (j + 1)*P - 1);
    if (right){ if (!j) for (let y = oy - 1; y >= y0; y--) heap(ox + (i + 1)*P - 1, y); if (j === rows - 1) for (let y = oy + rows*P - 1; y <= y1; y++) heap(ox + (i + 1)*P - 1, y); }          // the outermost go on to the room's side
    else { if (!i) for (let x = ox - 1; x >= x0; x--) heap(x, oy + (j + 1)*P - 1); if (i === cols - 1) for (let x = ox + cols*P - 1; x <= x1; x++) heap(x, oy + (j + 1)*P - 1); } };
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++){ if (i < cols - 1 && !link.has(key(name(i, j), name(i + 1, j)))) row(i, j, true); if (j < rows - 1 && !link.has(key(name(i, j), name(i, j + 1)))) row(i, j, false); }
  for (const [i, j] of clear) junk[at(ox + (i + 1)*P - 1, oy + (j + 1)*P - 1)] = 0;
  // rows that end at the room's side go on to the rock; heaps lean on some of the rows' ends and meeting points
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (junk[at(x, y)]) for (const [i, j] of STEP) if (junk[at(x - i, y - j)] && get(open, x + i, y + j) && !junk[at(x + i, y + j)] && !get(open, x + 2*i, y + 2*j)) heap(x + i, y + j);
  const bare = c => open[c] && !junk[c], flood = from => { const d = new Int32Array(N).fill(-1), q = [from]; d[from] = 0; for (const c of q) for (const [i, j] of STEP){ const n = c + i + j*w; if (bare(n) && d[n] < 0){ d[n] = d[c] + 1; q.push(n); } } return d; };
  for (let j = 1; j < rows; j++) for (let i = 1; i < cols; i++) if (r() < style.heaps){ const c = at(ox + i*P - 1, oy + j*P - 1), x = pick([-1, 1]), y = pick([-1, 1]); if (junk[c]) for (const n of [c + x, c + y*w, c + x + y*w]) if (!keep[n] && r() < 0.8) heap(n % w, (n/w) | 0); }

  // corners nobody gets to fill up with rubbish
  let start = first ? ways.out : -1; if (!first){ const spots = []; for (let c = 0; c < N; c++) if (roomy(c)) spots.push(c); if (!spots.length) return null; start = ways.back = pick(spots); cells[start] = L.ladder.up; hold(start, 1); }
  function roomy(c){ for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (!bare(c + i + j*w) || keep[c + i + j*w]) return false; return true; }
  const dist = flood(start); let lost = 0, all = 0; for (let c = 0; c < N; c++) if (open[c]){ all++; if (!junk[c] && dist[c] < 0){ junk[c] = 1; lost++; } } if (lost > all*0.04) return null;
  const far = []; for (let c = 0; c < N; c++) if (dist[c] >= style.steps[k] && roomy(c)) far.push(c); if (!far.length) return null; far.sort((a, b) => dist[b] - dist[a]); const goal = far[int(0, Math.min(20, far.length - 1))]; ways[last ? 'end' : 'on'] = goal; if (!last) cells[goal] = L.ladder.down; hold(goal, 1);

  // mud: where three or four tiles meet, in clearings first; its edge tiles lie round it
  const mud = new Uint8Array(N), dry = (x, y) => get(open, x, y) && !junk[at(x, y)] && !keep[at(x, y)] && cells[at(x, y)] === L.floor, soak = (x, y) => [[0, 0], [-1, 0], [0, -1], [-1, -1]].every(([i, j]) => dry(x + i, y + j)), spots = clear.map(([i, j]) => [ox + (i + 1)*P - 1, oy + (j + 1)*P - 1]);
  for (let t = 0; t < 400 && spots.length < clear.length + style.mud; t++){ const x = int(x0, x1), y = int(y0, y1); if (soak(x, y)) spots.push([x, y]); }
  for (const [n, [x, y]] of spots.entries()){ const big = n < clear.length, [a, b] = big ? [int(2, 3), int(1, 2)] : r() < 0.5 ? [int(1, 3), 0] : [0, int(1, 3)]; for (let j = -b; j <= b + 1; j++) for (let i = -a; i <= a + 1; i++) if (soak(x + i, y + j) && !((i === -a || i === a + 1) && (j === -b || j === b + 1) && r() < 0.7)) mud[at(x + i, y + j)] = 1; }
  // vertices at the north-west of tiles: a tile's corners are its own, its east, its south and its south-east neighbour's
  const NAMES = { '1111':'', '0011':'N', '1100':'S', '0101':'W', '1010':'E', '0001':'NW', '0010':'NE', '0100':'SW', '1000':'SE', '0111':'inNW', '1011':'inNE', '1101':'inSW', '1110':'inSE' };
  let muddy = 0; for (let c = 0; c < N - w - 1; c++){ const s = `${mud[c]}${mud[c + 1]}${mud[c + w]}${mud[c + w + 1]}`; if (s === '0000') continue; if (NAMES[s] === undefined || !dry(c % w, (c/w) | 0)) return null; muddy++; cells[c] = s === '1111' && r() < 0.4 ? L.mudWet : L.mud[NAMES[s]]; }
  if (!muddy) return null;

  // what lies where: the same thing often lies beside itself
  const kinds = Object.entries(style.junk).flatMap(([name, n]) => Array(n).fill(L.junk[name])); for (let c = 0; c < N; c++) if (junk[c]) cells[c] = r() < 0.3 && junk[c - 1] ? cells[c - 1] : r() < 0.2 && junk[c - w] ? cells[c - w] : pick(kinds);
  const walk = flood(start); if (walk[goal] < style.steps[k]) return null; for (let c = 0; c < N; c++) if (bare(c) && walk[c] < 0) return null;
  const sets = L.sets || (L.sets = [L.east, L.south].map(p => new Set(p.map(([a, b]) => a*1024 + b)))); for (let c = 0; c < N; c++) if ((c % w < w - 1 && !(cells[c] === L.top && cells[c + 1] === L.top) && !sets[0].has(cells[c]*1024 + cells[c + 1])) || (c < N - w && !(cells[c] === L.top && cells[c + w] === L.top) && !sets[1].has(cells[c]*1024 + cells[c + w]))) return null;
  return { w, h, cells:Array.from(cells, (m, c) => [m, bare(c) ? 0 : 1, bare(c) ? 3 : 0]), ways, bridges:[], lakes:[], ledges:[], steps:walk[goal], alcoves:alcoves.length };
}
function floors(L, style, seed){ const out = style.floors.map((_, k) => floor(L, style, k, (seed + k*1009) >>> 0)); return out.some(f => !f) ? null : out; }

const api = { floor, floors };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldDump = api;
})(typeof self !== 'undefined' ? self : this);
