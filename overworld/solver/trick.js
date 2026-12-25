// D4: the rooms of a trick house, after the eight of Emerald's on Route 110. Owner, 2026-12-24: "lets make this similar to emerald trick house
// but unique layouts." Three rooms of Emerald's own size one above the other, each with a puzzle of another kind. In each, as in Emerald, the
// door at the far end is locked and a scroll hidden in the room has the code; behind the last door the player is out in front of the house.
//
//   holes     a maze of low walls with holes in its passages. Each floor button shuts one hole, and a button lies behind the hole before it
//   pads      parts of a maze that only warp pads join, two and two; some of them lead to a dead end
//   slippery  a polished floor the player slides over until an iron ball, a wall or a strip of matting stops them, never into a trap
//
// Nothing here needs a move. Every room is played through before it is taken, and only has tiles beside one another that Emerald has.
// L: rules-cave.json's trick. Browser-loadable (OverworldTrick).
(function (root){
'use strict';

const W = 15, H = 22, DOOR = [13, 1], IN = [0, 21], N = W*H, DIR = [1, -1, W, -W];
const COLS = 8, ROWS = 10, TRIES = 4000;                     // the maze's cells: every second tile, the top row of them two tiles high
function rng(seed){ let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; }
const at = (x, y) => y*W + x, xy = c => [c % W, (c/W) | 0], beside = c => DIR.map(d => c + d).filter(n => n >= 2*W && n < N && (Math.abs(n - c) > 1 || ((n/W) | 0) === ((c/W) | 0)));
const cellAt = (i, j) => at(2*i, j ? 3 + 2*j : 3);
const pick = (r, all) => all[Math.floor(r()*all.length)], shuffled = (r, all) => { const a = [...all]; for (let k = a.length - 1; k > 0; k--){ const o = Math.floor(r()*(k + 1)); [a[k], a[o]] = [a[o], a[k]]; } return a; };

// the back wall with the door in it, and the mat; floor everywhere else
function shell(L){
  const g = new Int32Array(N).fill(L.floor); for (let x = 0; x < W; x++){ [g[x], g[W + x]] = L.back.plain; g[2*W + x] = L.shade; }
  L.door.forEach((row, y) => row.forEach((v, x) => { g[at(12 + x, y)] = v; }));
  g[at(...IN)] = L.mat[0]; g[at(IN[0] + 1, IN[1])] = L.mat[1]; return g;
}
// beams with a window beside each, where bare floor lies below
function beams(L, g, r){
  const bare = x => g[2*W + x] === L.shade && [L.floor, L.wall[3]].includes(g[3*W + x]); let last = -2;
  for (let x = 2; x < 11; x++) if (x - last > 2 && r() < 0.5 && bare(x) && g[2*W + x - 1] === L.shade && g[2*W + x + 1] === L.shade){ last = x; L.back.beam.forEach((v, y) => { g[y*W + x] = v; }); L.back.window.forEach((v, y) => { g[y*W + x - 1] = v; }); }
}
const legal = L => L.legal || (L.legal = [L.east, L.south].map(p => new Set(p.map(([a, b]) => a*1024 + b))));
const fits = (L, g) => { const [e, s] = legal(L); for (let c = 0; c < N; c++) if ((c % W < W - 1 && !e.has(g[c]*1024 + g[c + 1])) || (c < N - W && !s.has(g[c]*1024 + g[c + W]))) return false; return true; };
// low walls joined to whatever wall they touch; false where the games have no such joint
function draw(L, g, walls){
  for (const c of walls){ const [x, y] = xy(c), bit = (x < W - 1 && walls.has(c + 1) ? 1 : 0) | (y < H - 1 && walls.has(c + W) ? 2 : 0) | (x && walls.has(c - 1) ? 4 : 0) | (y > 2 && walls.has(c - W) ? 8 : 0); if (!L.wall[bit]) return false; g[c] = L.wall[bit]; }
  return true;
}
// a maze: open: pairs of cells with no wall between them. Its walls as tiles
const between = (a, b) => { const [i, j] = a, [k, l] = b; return j === l ? (j ? [at(2*Math.min(i, k) + 1, 3 + 2*j)] : [at(2*Math.min(i, k) + 1, 2), at(2*Math.min(i, k) + 1, 3)]) : [at(2*i, 4 + 2*Math.min(j, l))]; };
const name = ([i, j]) => j*COLS + i, near = c => { const i = c % COLS, j = (c/COLS) | 0; return [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < COLS && b < ROWS).map(name); }, ij = c => [c % COLS, (c/COLS) | 0];
const link = (a, b) => (a < b ? a*100 + b : b*100 + a);
function wallsOf(open){
  const walls = new Set(); for (let a = 0; a < COLS*ROWS; a++) for (const b of near(a)) if (a < b && !open.has(link(a, b))) for (const c of between(ij(a), ij(b))) walls.add(c);
  for (let j = 0; j < ROWS - 1; j++) for (let i = 0; i < COLS - 1; i++){ const c = at(2*i + 1, 4 + 2*j); if (DIR.some(d => walls.has(c + d))) walls.add(c); }          // the posts
  return walls;
}
// a spanning tree of the given cells, with some of the walls left taken out again
function tree(r, cells, open, loose){
  const all = new Set(cells), first = pick(r, cells), seen = new Set([first]), stack = [first];
  while (stack.length){ const k = r() < 0.75 ? stack.length - 1 : Math.floor(r()*stack.length), a = stack[k], next = near(a).filter(b => all.has(b) && !seen.has(b)); if (!next.length){ stack.splice(k, 1); continue; } const b = pick(r, next); seen.add(b); open.add(link(a, b)); stack.push(b); }
  for (const a of cells) for (const b of near(a)) if (a < b && all.has(b) && r() < loose) open.add(link(a, b));
  return seen.size === all.size;
}
const flood = (from, open) => { const d = new Map([[from, 0]]); for (const [c, n] of d) for (const e of beside(c)) if (!d.has(e) && open(e)) d.set(e, n + 1); return d; };
const START = name([0, ROWS - 1]), GOAL = name([6, 0]), GATE = [link(name([6, 0]), name([7, 0])), link(START, name([1, ROWS - 1]))];          // the walls that would stand before the door and on the mat

function holes(L, style, r){
  const open = new Set(), all = Array.from({ length:COLS*ROWS }, (_, k) => k); tree(r, all, open, 0); for (const g of GATE) open.add(g);
  const g = shell(L), walls = wallsOf(open); if (!draw(L, g, walls)) return null;
  // the tree cut where a hole lies: behind each the next button, behind the last the scroll and the door
  const free = c => !walls.has(c) && c >= 2*W, count = style.holes[0] + Math.floor(r()*(style.holes[1] - style.holes[0] + 1)), start = at(1, H - 1), door = at(DOOR[0], 2), way = flood(start, free), back = flood(door, free); if (!way.has(door)) return null;
  const spots = [...open].filter(k => !GATE.includes(k)).map(k => between(ij((k/100) | 0), ij(k % 100))).filter(t => t.length === 1).map(t => t[0]).filter(c => way.get(c) > 4 && back.get(c) > 3);
  const shut = [], buttons = [], used = new Set([start, door]), ends = [...way.keys()].filter(c => beside(c).filter(free).length === 1 && !used.has(c) && c >= 3*W);          // dead ends
  const reach = () => flood(start, c => free(c) && !shut.includes(c));
  for (const c of shuffled(r, spots)){ if (shut.length === count) break; if (shut.some(o => Math.abs(o % W - c % W) + Math.abs(((o/W) | 0) - ((c/W) | 0)) < 4)) continue; shut.push(c); }
  if (shut.length < count) return null;
  // opened one at a time, a button in reach for each, as far off as there is one
  const total = shut.slice(), order = [];
  while (shut.length){ const got = reach(), next = shut.filter(c => beside(c).some(n => got.has(n))); if (!next.length) return null; const hole = pick(r, next), fresh = ends.filter(c => got.has(c) && !used.has(c)).sort((a, b) => got.get(b) - got.get(a)); if (!fresh.length) return null;
    const last = order.length ? order[order.length - 1].got : new Map(), news = fresh.filter(c => !last.has(c)), button = (news.length ? news : fresh)[0]; used.add(button); order.push({ hole, button, got }); shut.splice(shut.indexOf(hole), 1); if (order.length > 1 && !news.length) order.stale = (order.stale || 0) + 1; }
  if (order.stale) return null; const at1 = order[order.length - 1].got; if (at1.has(door)) return null;          // the last button is needed for the door
  for (const { hole, button } of order){ g[hole] = L.hole; g[button] = L.button; buttons.push({ at:xy(button), hole:xy(hole) }); }
  const got = reach(), scrolls = ends.filter(c => got.has(c) && !used.has(c) && (!at1.has(c))).sort((a, b) => got.get(b) - got.get(a)); if (!scrolls.length) return null;
  return { g, scroll:scrolls[0], buttons, spare:ends.filter(c => !used.has(c) && c !== scrolls[0]) };
}

function pads(L, style, r){
  // the maze in parts: seeds grow until every cell is taken
  const parts = style.parts[0] + Math.floor(r()*(style.parts[1] - style.parts[0] + 1)), owner = new Int32Array(COLS*ROWS).fill(-1), seeds = shuffled(r, Array.from({ length:COLS*ROWS }, (_, k) => k)).slice(0, parts); seeds[0] = START; seeds[1] = GOAL;
  if (new Set(seeds).size < parts) return null; seeds.forEach((c, k) => { owner[c] = k; }); owner[START + 1] = 0; owner[GOAL + 1] = 1; const grown = seeds.map((c, k) => (k === 0 ? [START, START + 1] : k === 1 ? [GOAL, GOAL + 1] : [c]));
  for (let left = COLS*ROWS; left--;){ const k = grown.map((v, k) => [v.length + 3*r(), k]).filter(([, k]) => grown[k].some(c => near(c).some(n => owner[n] < 0))).sort((a, b) => a[0] - b[0])[0]; if (!k) break; const c = pick(r, grown[k[1]].flatMap(c => near(c).filter(n => owner[n] < 0))); owner[c] = k[1]; grown[k[1]].push(c); }
  if (owner.some(v => v < 0) || grown.some(v => v.length < 5)) return null;
  const open = new Set(GATE); for (const v of grown) if (!tree(r, v, open, style.loose)) return null;
  const g = shell(L), walls = wallsOf(open); if (!draw(L, g, walls)) return null; const free = c => !walls.has(c) && c >= 2*W, partOf = c => { const [x, y] = xy(c); return owner[name([x >> 1, y < 4 ? 0 : (y - 3) >> 1])]; };
  // the way from the first part to the last goes through most of them; the scroll's part is off it
  const mid = shuffled(r, Array.from({ length:parts - 2 }, (_, k) => k + 2)), scrollPart = mid.pop(), line = [0, ...mid, 1], links = line.slice(1).map((b, k) => [line[k], b]); links.push([pick(r, line.slice(1, -1).length ? line.slice(1, -1) : [0]), scrollPart]);
  for (let k = 0; k < style.more; k++){ const a = pick(r, line.slice(0, -1).concat(scrollPart)), b = pick(r, line.slice(0, -1).concat(scrollPart)); links.push([a, b]); }          // and some that lead nowhere new, back into the same part or an earlier one
  const door = at(DOOR[0], 2), start = at(1, H - 1), used = new Set([start, at(0, H - 1), door, door - 1, door + 1, door + W]), corner = k => { const all = grown[k].map(c => cellAt(...ij(c))).filter(c => !used.has(c) && !beside(c).some(n => used.has(n)) && beside(c).filter(free).length === 1); return all.length ? pick(r, all) : null; }, list = [];
  const take = k => { const c = corner(k); if (c !== null) used.add(c); return c; }, scroll = take(scrollPart); if (scroll === null) return null;
  for (const [a, b] of links){ const p = take(a), q = p === null ? null : take(b); if (q === null){ if (p !== null) used.delete(p); if (list.length < parts - 1) return null; continue; } g[p] = L.pad; g[q] = L.pad; list.push([xy(p), xy(q)]); }
  return { g, scroll, pads:list, spare:Array.from({ length:N }, (_, c) => c).filter(c => c >= 3*W && free(c) && !used.has(c) && beside(c).filter(free).length === 1), partOf };
}

function slippery(L, style, r){
  const g = shell(L), S = L.slick, ice = new Uint8Array(N), int = (a, b) => a + Math.floor(r()*(b - a + 1)), strip = int(8, 13);          // matting at the door, across the middle and at the mat
  for (let y = 3; y < H - 2; y++) if (y !== strip && y !== strip + 1) for (let x = 0; x < W; x++){ ice[at(x, y)] = 1; g[at(x, y)] = S.floor; }
  const balls = new Set(), gap = int(1, W - 2); for (let x = 0; x < W; x++) if (Math.abs(x - gap) > 0 && r() < 0.75) balls.add(at(x, strip + int(0, 1)));          // the strip's balls leave a few ways through
  for (let c = 3*W; c < N - W; c++) if (ice[c] && r() < style.balls) balls.add(c);
  const door = at(DOOR[0], 2), start = at(1, H - 1); for (const c of [start, at(0, H - 1), at(2, H - 1), door, at(0, H - 2), at(1, H - 2)]) balls.delete(c);
  for (const c of balls) g[c] = ice[c] ? S.ball : c < 3*W ? S.ballShade : S.ballMat;
  const spots = []; for (let c = 3*W; c < N; c++) if (!ice[c] && !balls.has(c) && c !== start && c < N - 2*W) spots.push(c);
  if (!spots.length) return null; const scroll = pick(r, spots); g[scroll] = L.scroll;
  return { g, scroll, slick:ice, spare:[] };
}

// Where the player can stand still in a room, as a map from each such tile to those one key press leads to. pressed: which holes are shut
function steps(f, L){
  const { g } = f, pad = new Map((f.pads || []).flatMap(([a, b]) => [[at(...a), at(...b)], [at(...b), at(...a)]])), solid = f.solid;
  return (c, holesShut) => DIR.flatMap(d => { const go = q => { const n = q + d; return n >= 2*W && n < N && (Math.abs(d) > 1 || ((n/W) | 0) === ((q/W) | 0)) && (!solid(n) || (g[n] === L.hole && holesShut.has(n))) ? n : null; };
    let n = go(c); if (n === null) return []; while (f.slick && f.slick[n]){ const m = go(n); if (m === null) break; n = m; } return [pad.has(n) ? pad.get(n) : n]; });
}
// plays a room: from the mat to the scroll, then to the door, by the fewest key presses; null if it can't be done or lets the player get stuck
function play(f, L){
  const goal = at(DOOR[0], 2), start = at(1, H - 1), next = steps(f, L), button = new Map((f.buttons || []).map((b, k) => [at(...b.at), k])), hole = (f.buttons || []).map(b => at(...b.hole)), read = new Set(beside(f.scroll));
  const seen = new Map([[start + ',0', { c:start, m:0, n:0, from:[] }]]), near = c => read.has(c);
  for (const s of seen.values()) for (const n of next(s.c, new Set(hole.filter((_, k) => s.m >> k & 1)))){ const m = button.has(n) ? s.m | (1 << button.get(n)) : s.m, k = `${n},${m}`; if (!seen.has(k)) seen.set(k, { c:n, m, n:s.n + 1, from:[] }); seen.get(k).from.push(s); }
  const all = [...seen.values()], home = pred => { const got = new Set(all.filter(pred)); for (const s of got) for (const p of s.from) got.add(p); return got.size === all.length; };
  if (!home(s => s.c === goal) || !home(s => near(s.c))) return null; if (!f.buttons && !home(s => s.c === start)) return null;          // from everywhere to the scroll, the door and out again
  const far = pred => Math.min(...all.filter(pred).map(s => s.n)); return { scroll:far(s => near(s.c)), door:far(s => s.c === goal), stands:new Set(all.map(s => s.c)) };
}

const KINDS = { holes, pads, slippery };
function room(L, style, kind, seed, prize){
  const least = style.least[kind];
  for (let t = 0; t < TRIES; t++){
    const r = rng((seed + Math.imul(t, 0x9E3779B1)) >>> 0), f = KINDS[kind](L, style, r); if (!f) continue;
    f.g[f.scroll] = L.scroll; beams(L, f.g, r); if (!fits(L, f.g)) continue; const shut = new Set([L.scroll, L.hole, ...L.solid]); f.solid = c => shut.has(f.g[c]);
    const p = play(f, L); if (!p || p.scroll < least[0] || p.door < least[1]) continue;
    const lost = p => kind === 'slippery' && Array.from(f.g).some((m, c) => c >= 2*W && !f.slick[c] && !f.solid(c) && !p.stands.has(c) && c !== at(0, H - 1)); if (lost(p)) continue;          // a corner of the matting nobody gets to
    let reward = null; if (prize){ const all = f.spare.filter(c => p.stands.has(c)); if (kind === 'slippery'){ all.push(...[...p.stands].filter(c => !f.slick[c] && c > 3*W && c < N - 2*W)); } if (!all.length) continue; reward = pick(r, all); const was = f.solid; f.solid = c => c === reward || was(c); const q = play(f, L); if (!q || lost(q)) continue; }
    const cells = Array.from(f.g, (m, c) => [m, shut.has(m) ? 1 : 0, L.elevation[m] ?? (shut.has(m) ? 0 : 3)]); cells[at(...DOOR)] = [L.openDoor, 0, 3];          // a script shuts the door until the code is written on it
    return { w:W, h:H, cells, ways:{ [prize === null ? 'out' : 'back']:at(...IN), on:at(...DOOR) }, puzzle:kind, scroll:xy(f.scroll), ...(f.buttons ? { buttons:f.buttons } : {}), ...(f.pads ? { pads:f.pads } : {}), ...(reward === null ? {} : { reward:xy(reward) }), presses:[p.scroll, p.door], bridges:[], lakes:[], ledges:[] };
  }
  return null;
}
// three rooms, each of another kind, in an order of the house's own
function floors(L, style, seed){
  const r = rng(seed), out = shuffled(r, Object.keys(KINDS)).map((kind, k) => { const f = room(L, style, kind, (seed + 7919*(k + 1)) >>> 0, k === 2); if (f && k){ f.ways = { back:at(...IN), on:f.ways.on }; } else if (f) f.ways = { out:at(...IN), on:f.ways.on }; return f; });
  return out.some(f => !f) ? null : out;
}

const api = { floors, room, play, KINDS:Object.keys(KINDS), DOOR };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldTrick = api;
})(typeof self !== 'undefined' ? self : this);
