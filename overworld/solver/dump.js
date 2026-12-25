// D4: the floors of a landfill. Owner, 2026-12-24: "mostly one open room, some alcoves. lots of rubbish that makes a maze. mud here too."
// Both looks, 2026-12-25: "I like both landfills, let's use both for different looks." The pit is cave rock; the hall has the walls of Emerald's Aqua Hideout and stairs.
// Settings: overworld/dungeonStyles.json. Browser-loadable (OverworldDump).
//
//   pit       one big room cut out of cave rock, its corners stepped, with alcoves in its sides, and as deep as a mine: 'wallHeight' rows of rock, one behind the other
//   rubbish   a maze: rows of crates, barrels, chairs and machines on a grid, one way from any part to any other and a few ways round, with
//             heaps where rows meet and a few clearings. Rows are one tile thick and the ways between them three wide
//   mud       pools in the clearings and here and there across a way
//   ways      the first floor opens to the south; ladders, or stairs in the hall's walls, join the floors, far apart by the maze
(function (root){
'use strict';

const DRAWS = 400, RIM = 2, STEP = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function rng(seed){ let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; }

function floor(L, style, k, seed){
  for (let n = 0; n < DRAWS; n++){ const f = draw(L, style, k, rng((seed + n*7919) >>> 0)); if (f){ f.draws = n + 1; return f; } }
  return null;
}
// A room to fill: { w, h, open (1 where the player may walk), cells (its tiles), box: [x0, y0, x1, y1] the big room without its alcoves, plain (may mud lie on this tile?), wayOut(): puts it in and returns
// where whoever comes in stands, sites(bare): where a ladder or stairs may go, as [tile, where one stands before it], place(tile, up or down) }, or null
function pit(L, style, k, r, int, pick){
  const [w, h] = style.floors[k], N = w*h, first = k === 0, tall = int(...style.wallHeight), rim = RIM + tall, at = (x, y) => y*w + x, open = new Uint8Array(N), get = (x, y) => x >= 0 && y >= 0 && x < w && y < h && open[at(x, y)] > 0;

  // a rectangle, less a stepped corner each, and alcoves cut into the rock round it
  const deep = style.alcoveDepth[1], x0 = rim + deep, y0 = rim + deep, x1 = w - 1 - rim - deep, y1 = h - 1 - rim - deep, corner = [0, 1, 2, 3].map(() => { const out = []; for (let s = int(2, 4); s > 0; s--) for (let i = int(1, 2); i > 0; i--) out.push(s); return out; });
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++){ const e = Math.min(x - x0, x1 - x), top = (corner[x - x0 < x1 - x ? 0 : 1][e] || 0), low = (corner[x - x0 < x1 - x ? 2 : 3][e] || 0); if (y >= y0 + top && y <= y1 - low) open[at(x, y)] = 1; }
  const alcoves = []; for (let n = int(...style.alcoves), t = 0; alcoves.length < n && t < 200; t++){
    const side = pick(first ? 'NWE' : 'NSWE'), wide = int(...style.alcoveWidth), d = int(...style.alcoveDepth), flat = side === 'N' || side === 'S', from = flat ? int(x0 + 6, x1 - 5 - wide) : int(y0 + 6, y1 - 5 - wide);
    const box = side === 'N' ? [from, y0 - d, from + wide - 1, y0] : side === 'S' ? [from, y1, from + wide - 1, y1 + d] : side === 'W' ? [x0 - d, from, x0, from + wide - 1] : [x1, from, x1 + d, from + wide - 1];
    if (alcoves.some(a => a.side === side && Math.abs(a.from - from) < style.alcoveWidth[1] + 4)) continue; alcoves.push({ side, from, box }); for (let y = box[1]; y <= box[3]; y++) for (let x = box[0]; x <= box[2]; x++) open[at(x, y)] = 1;
  }

  // the rock: row by row outwards, each a wall round all that lies below it; what is left between two of them stays a shelf where no wall of its own fits
  const cells = new Int32Array(N).fill(L.floor), W = L.wall, level = new Int32Array(N).fill(tall + 1), below = (x, y, n) => x >= 0 && y >= 0 && x < w && y < h && level[at(x, y)] < n; for (let c = 0; c < N; c++) if (open[c]) level[c] = 0;
  for (let n = 1; n <= tall; n++){
    const edge = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (level[at(x, y)] > n) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (below(x + i, y + j, n)) edge.push(at(x, y));
    for (const c of edge) level[c] = n;
    const fits = new Uint8Array(N); for (let y = -2; y < h; y++) for (let x = -3; x < w; x++){ const block = Array.from({ length:12 }, (_, q) => [x + q % 4, y + (q >> 2)]); if (!block.some(([i, j]) => below(i, j, n + 1))) for (const [i, j] of block) if (i >= 0 && j >= 0 && i < w && j < h) fits[at(i, j)] = 1; }
    for (let c = 0; c < N; c++) if (level[c] > n && !fits[c]) level[c] = n;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){ const q = level[at(x, y)]; if (!q) continue; const get = (i, j) => below(i, j, q), n = get(x, y - 1), s = get(x, y + 1), e = get(x + 1, y), v = get(x - 1, y); if ((n && s) || (e && v)) return null;
    // rims have a tile over the floor and one over higher ground
    const p = s ? (v ? W.SW : e ? W.SE : W.S) : n ? (v ? W.NW : e ? W.NE : W.N) : v ? W.W : e ? W.E : get(x - 1, y + 1) ? W.inSW : get(x + 1, y + 1) ? W.inSE : get(x - 1, y - 1) || get(x + 1, y - 1) ? W.inN : null;
    cells[at(x, y)] = !p ? L.top : p[1] && p !== W.N && p !== W.inN && (q > 1 || (p === W.NW && cells[at(x - 1, y)] === W.inN[0])) ? p[1] : p[0]; }
  return { w, h, open, cells, alcoves:alcoves.length, tall, box:[x0, y0, x1, y1],
    wayOut(){ const spots = []; for (let x = x0 + 6; x < x1 - 6; x++) if ([-2, -1, 0, 1, 2].every(i => get(x + i, y1) && !get(x + i, y1 + 1))) spots.push(x); if (!spots.length) return null; const x = pick(spots), c = at(x, y1); [0, 1, 2].forEach(i => { cells[c + w - 1 + i] = L.exit[i]; }); cells[c] = L.exitFloor; return c; },
    sites(roomy){ return Array.from({ length:N }, (_, c) => c).filter(roomy).map(c => [c, c]); }, place(c, kind){ cells[c] = L.ladder[kind]; } };
}

// the same between walls: cells of three tiles by four as in the sewer (sewer.js), all of them one room, with the walls only round its outside. 'hall' in the style: how many cells across and down
function hall(L, style, k, r, int, pick){
  const [W, H] = style.hall[k], T = L.tiles, first = k === 0, inside = new Uint8Array(W*H), has = (i, j) => i >= 0 && j >= 0 && i < W && j < H && inside[j*W + i] > 0, OX = 2, OY = 2, w = 4*W + 1 + 2*OX, h = 6*H + 2 + 2*OY, N = w*h, at = (x, y) => (y + OY)*w + x + OX;
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) inside[j*W + i] = 1;
  for (const [i, j, d] of [[1, 1, 1], [W - 2, 1, -1], [1, H - 2, 1], [W - 2, H - 2, -1]]) if (r() < 0.6){ inside[j*W + i] = 0; if (r() < 0.4) inside[j*W + i + d] = 0; }
  const cut = [], sides = first ? 'NWE' : 'NSWE'; for (let n = int(...style.alcoves), t = 0; cut.length < n && t < 200; t++){          // alcoves: cells past the room's sides, one deep and one to three wide
    const side = pick(sides), flat = side === 'N' || side === 'S', wide = flat ? int(1, 3) : 1, from = flat ? int(3, W - 3 - wide) : int(2, H - 3), box = Array.from({ length:wide }, (_, q) => (flat ? [from + q, side === 'N' ? 0 : H - 1] : [side === 'W' ? 0 : W - 1, from]));
    if (cut.some(o => o.some(([a, b]) => box.some(([i, j]) => Math.abs(a - i) + Math.abs(b - j) < 3))) || !box.every(([i, j]) => flat ? has(i, j ? j - 1 : 1) : has(i ? i - 1 : 1, j))) continue; cut.push(box); for (const [i, j] of box) inside[j*W + i] = 1; }
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) if (has(i, j) === has(i - 1, j - 1) && has(i - 1, j) === has(i, j - 1) && has(i, j) !== has(i - 1, j)) return null;          // two corners that touch

  const open = new Uint8Array(N), cells = new Int32Array(N).fill(L.black), over = new Uint8Array(N), solid = (x, y, v) => { cells[at(x, y)] = v; open[at(x, y)] = 0; over[at(x, y)] = 1; };
  for (let y = 0; y < 6*H + 2; y++) for (let x = 0; x <= 4*W; x++){ const i = Math.floor(x/4), j = Math.floor(y/6), is = x % 4 ? [i] : [i - 1, i], js = y % 6 < 2 ? [j - 1, j] : [j]; if (is.every(a => js.every(b => has(a, b)))) open[at(x, y)] = 1; }
  const across = (i, j) => has(i, j - 1) !== has(i, j), along = (i, j) => has(i - 1, j) !== has(i, j);
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++){ const x = 4*i, y = 6*j, n = along(i, j - 1), s = along(i, j), e = across(i, j), v = across(i - 1, j);
    if (e && v && !n && !s){ solid(x, y, T.face); solid(x, y + 1, T.faceBelow); }
    else if (n || s || e || v){ if (n) solid(x, y - 1, e || v || !s ? T.joint : T.side); else if (open[at(x, y - 1)]) solid(x, y - 1, T.end); solid(x, y, s ? (n && !e && !v ? T.side : T.postOn) : T.post); solid(x, y + 1, s ? T.side : T.postBelow); }
    if (s) for (let q = 2; q < 5; q++) solid(x, y + q, T.side);
    if (e) for (let q = 1; q < 4; q++){ solid(x + q, y, T.face); solid(x + q, y + 1, T.faceBelow); } }
  for (let c = 0; c < N; c++) if (open[c]){ const dark = over[c - w] || over[c - 1]; cells[c] = cells[c + w] === T.face ? (dark ? T.topShade : T.top) : over[c - w] && cells[c - w] === T.postBelow ? T.foot : dark ? T.shade : T.floor; }
  const stand = c => [0, 1, 2].map(i => c + i), x0 = 5 + OX, y0 = 8 + OY, x1 = 4*(W - 1) - 1 + OX, y1 = 6*(H - 1) - 1 + OY;
  return { w, h, open, cells, alcoves:cut.length, box:[x0, y0, x1, y1],
    wayOut(){ const all = []; for (let i = 2; i < W - 2; i++) if ([-1, 0, 1].every(q => has(i + q, H - 2) && !has(i + q, H - 1))) all.push(i); if (!all.length) return null; const x = 4*pick(all) + 2, c = at(x, 6*(H - 1) - 1); cells[c] = L.out; cells[c + w] = L.outLight; cells[c + 2*w] = L.black; return c; },
    // stairs stand in the face of a wall to the north, over a cell's three tiles
    sites(roomy){ const all = []; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (has(i, j) && !has(i, j - 1)){ const c = at(4*i + 1, 6*j + 2); if (cells[c - w] === T.faceBelow && cells[c + 2 - w] === T.faceBelow && cells[c + 1 - w] === T.faceBelow && roomy(c + 1 + w)) all.push([c + 1 - w, c + 1]); } return all; },
    place(c, kind){ const x = c - 1; for (let i = 0; i < 3; i++){ cells[x + i - w] = L.stairs[kind][i]; cells[x + i] = L.stairs[kind][3 + i]; } cells[x + w] = T.stairsWest; cells[x + 2 + w] = T.stairsEast; open[c] = 1; } };
}

function draw(L, style, k, r){
  const P = style.pitch, int = (a, b) => a + Math.floor(r()*(b - a + 1)), pick = a => a[Math.floor(r()*a.length)], first = k === 0, last = k === style.floors.length - 1;
  const room = (L.stairs ? hall : pit)(L, style, k, r, int, pick); if (!room) return null;
  const { w, h, open, cells, box:[x0, y0, x1, y1] } = room, N = w*h, at = (x, y) => y*w + x, get = (g, x, y) => x >= 0 && y >= 0 && x < w && y < h && g[at(x, y)] > 0;
  const junk = new Uint8Array(N), keep = new Uint8Array(N), hold = (c, d) => { for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) if (c + j*w + i >= 0 && c + j*w + i < N) keep[c + j*w + i] = 1; }, ways = {};
  if (first){ const c = room.wayOut(); if (c === null) return null; ways.out = c; hold(c, 1); }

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
  function roomy(c){ for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (!bare(c + i + j*w) || keep[c + i + j*w]) return false; return true; }
  let start = first ? ways.out : -1; if (!first){ const sites = room.sites(roomy); if (!sites.length) return null; const [c, before] = pick(sites); start = ways.back = c; room.place(c, 'up'); hold(before, 1); }
  const dist = flood(start); let lost = 0, all = 0; for (let c = 0; c < N; c++) if (open[c]){ all++; if (!junk[c] && dist[c] < 0){ junk[c] = 1; lost++; } } if (lost > all*0.04) return null;
  const far = (last ? Array.from({ length:N }, (_, c) => [c, c]).filter(([c]) => roomy(c)) : room.sites(roomy)).filter(([, before]) => dist[before] >= style.steps[k]); if (!far.length) return null; far.sort((a, b) => dist[b[1]] - dist[a[1]]); const [goal, before] = far[int(0, Math.min(L.stairs && !last ? 2 : 20, far.length - 1))]; ways[last ? 'end' : 'on'] = goal; if (!last) room.place(goal, 'down'); hold(before, 1);

  // mud: where three or four tiles meet, in clearings first; its edge tiles lie round it
  const mud = new Uint8Array(N), dry = (x, y) => get(open, x, y) && !junk[at(x, y)] && !keep[at(x, y)] && cells[at(x, y)] === L.floor, soak = (x, y) => [[0, 0], [-1, 0], [0, -1], [-1, -1]].every(([i, j]) => dry(x + i, y + j)), spots = clear.map(([i, j]) => [ox + (i + 1)*P - 1, oy + (j + 1)*P - 1]);
  for (let t = 0; t < 400 && spots.length < clear.length + style.mud; t++){ const x = int(x0, x1), y = int(y0, y1); if (soak(x, y)) spots.push([x, y]); }
  for (const [n, [x, y]] of spots.entries()){ const big = n < clear.length, [a, b] = big ? [int(2, 3), int(1, 2)] : r() < 0.5 ? [int(1, 3), 0] : [0, int(1, 3)]; for (let j = -b; j <= b + 1; j++) for (let i = -a; i <= a + 1; i++) if (soak(x + i, y + j) && !((i === -a || i === a + 1) && (j === -b || j === b + 1) && r() < 0.7)) mud[at(x + i, y + j)] = 1; }
  // vertices at the north-west of tiles: a tile's corners are its own, its east, its south and its south-east neighbour's
  const NAMES = { '1111':'', '0011':'N', '1100':'S', '0101':'W', '1010':'E', '0001':'NW', '0010':'NE', '0100':'SW', '1000':'SE', '0111':'inNW', '1011':'inNE', '1101':'inSW', '1110':'inSE' };
  let muddy = 0; for (let c = 0; c < N - w - 1; c++){ const s = `${mud[c]}${mud[c + 1]}${mud[c + w]}${mud[c + w + 1]}`; if (s === '0000') continue; if (NAMES[s] === undefined || !dry(c % w, (c/w) | 0)) return null; muddy++; cells[c] = s === '1111' && r() < 0.4 ? L.mudWet : L.mud[NAMES[s]]; }
  if (!muddy) return null;

  // what lies where: the same thing often lies beside itself, on the floor as it is there
  const kinds = Object.entries(style.junk).flatMap(([name, n]) => Array(n).fill(name)).filter(name => L.junk[L.floor][name]), what = new Array(N); for (let c = 0; c < N; c++) if (junk[c]){ what[c] = r() < 0.3 && junk[c - 1] ? what[c - 1] : r() < 0.2 && junk[c - w] ? what[c - w] : pick(kinds); const on = L.junk[cells[c]]; if (!on) return null; cells[c] = on[what[c]]; }
  const walk = flood(start); if (walk[goal] < style.steps[k]) return null; for (let c = 0; c < N; c++) if (bare(c) && walk[c] < 0) return null;
  const dull = L.top ?? L.black, sets = L.sets || (L.sets = [L.east, L.south].map(p => new Set(p.map(([a, b]) => a*1024 + b)))); for (let c = 0; c < N; c++) if ((c % w < w - 1 && !(cells[c] === dull && cells[c + 1] === dull) && !sets[0].has(cells[c]*1024 + cells[c + 1])) || (c < N - w && !(cells[c] === dull && cells[c + w] === dull) && !sets[1].has(cells[c]*1024 + cells[c + w]))) return null;
  return { w, h, cells:Array.from(cells, (m, c) => [m, bare(c) ? 0 : 1, bare(c) ? 3 : 0]), ways, bridges:[], lakes:[], ledges:[], steps:walk[goal], alcoves:room.alcoves, tall:room.tall };
}
function floors(L, style, seed){ const out = style.floors.map((_, k) => floor(L, style, k, (seed + k*1009) >>> 0)); return out.some(f => !f) ? null : out; }

const api = { floor, floors };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldDump = api;
})(typeof self !== 'undefined' ? self : this);
