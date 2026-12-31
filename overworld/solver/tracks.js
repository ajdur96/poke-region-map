// The raided nests of the snow task (docs/specs/restoration-tasks.md, T6): on one map of every polar or alpine portion stands a rock with three empty nests on it, where nobody can climb up. From
// it three trails of footprints lead off, each to an intruder's hiding place. Only the player's helper finds the prints, a few at a time; with the last intruder
// gone the birds come back to their nests (engine/restorationTasks). The rock is General's and the trails are no tiles at all, so any secondary tileset will do.
//
//   chooseTracks(solved, portions)   portions as in logs.js. Sets `tracks` on one square of each: { rock:[x, y], trails:[[[x, y], ...] x 3], asker:[x, y] }, and draws the rock in its
//                                    blocks. rock: its top left tile. A trail is its corners, from the rock to the hiding place, each straight below or beside the one before.
//                                    Returns the portions without room.
'use strict';

const { reached } = require('./lots.js'), { hash32 } = require('./solver.js');

const GRASS = [1, 4, 13], ROCK = [[104, 105, 105, 105, 106], [112, 113, 113, 113, 114], [112, 113, 113, 113, 114], [120, 121, 121, 121, 122]], W = 5, H = 4;       // General's: a rock on grass
const TRAILS = 3, BENDS = 3, LEG = { least:4, most:9 }, AWAY = 8, APART = 7, KEEP = 3;           // legs of a trail; tiles a leg has; from the rock, and from the next hiding place, at least; from a hiding place to another trail
const POOL = t => t >= 200 && t <= 218;         // General's pool a player can wade through
const SEEN = { x:7, y:5 }, SPOTS = 16, TRIES = 250, id = b => b & 0x3FF, solid = b => (b >> 10) & 3;

/* Every tile of a trail, in order. */
function along(corners){ const on = [corners[0]]; for (const [x, y] of corners.slice(1)) while (on[on.length - 1][0] !== x || on[on.length - 1][1] !== y){ const [i, j] = on[on.length - 1]; on.push([i + Math.sign(x - i), j + Math.sign(y - j)]); } return on; }

function placeTracks(q, seed = 0){
  const N = q.w, M = q.h, B = q.blocks, loose = new Set(((q.landmark || {}).rocks || []).map(([x, y]) => y*N + x)), xy = c => [c % N, (c/N) | 0], rnd = (...v) => hash32(seed, ...v)/2**32, ROUND = [-N - 1, -N, -N + 1, -1, 1, N - 1, N, N + 1];
  const ground = B.map((b, c) => !solid(b) && b >> 12 === 3 && !loose.has(c)), from = B.findIndex((b, c) => ground[c] && !GRASS.includes(id(b))); if (from < 0) return null;
  const met = reached(B, N, from), grass = B.map((b, c) => ground[c] && GRASS.includes(id(b)) && met.has(c)), free = [], far = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
  for (let y = SEEN.y; y + H <= M - SEEN.y; y++) for (let x = SEEN.x; x + W <= N - SEEN.x; x++){ let ok = true; for (let j = y - 1; ok && j <= y + H; j++) for (let i = x - 1; ok && i <= x + W; i++) ok = grass[j*N + i]; if (ok) free.push([x, y]); }
  const spots = free.sort((a, b) => rnd(...a) - rnd(...b)).slice(0, SPOTS);
  for (const wide of [true, false]) for (const [x, y] of spots){             // first with the trails well apart, out of the tall grass and each into a corner, then as they come
    const off = ([i, j]) => Math.max(x - i, i - x - W + 1, y - j, j - y - H + 1), rock = c => off(xy(c)) <= 0, walk = ([i, j]) => i > 2 && j > 2 && i < N - 3 && j < M - 3 && ground[j*N + i] && met.has(j*N + i) && off([i, j]) > 0 && !POOL(id(B[j*N + i])), bare = c => walk(c) && id(B[c[1]*N + c[0]]) !== 13;
    const left = reached(B.map((b, c) => (rock(c) ? b | 1 << 10 : b)), N, from); if (![...met].every(c => rock(c) || left.has(c))) continue;
    const starts = [...met].map(xy).filter(c => walk(c) && off(c) === 2), open = starts.filter(bare), trails = []; if (!open.length) continue; let n = 0; const pick = list => list[Math.floor(rnd(x, y, 7, n++)*list.length)];
    for (let t = 0; t < TRIES*TRAILS && trails.length < TRAILS; t++){
      const corners = [pick(wide ? open : starts)]; let across = rnd(x, y, 8, n++) < .5;
      for (let k = 0; k < BENDS && corners.length === k + 1; k++, across = !across){ const [i, j] = corners[k], s = rnd(x, y, 9, n++) < .5 ? -1 : 1, d = LEG.least + Math.floor(rnd(x, y, 10, n++)*(LEG.most - LEG.least + 1)), to = across ? [i + s*d, j] : [i, j + s*d]; if (along([[i, j], to]).every(wide ? bare : walk)) corners.push(to); }
      if (corners.length <= BENDS) continue; const on = along(corners), end = on[on.length - 1], hides = [-1, 1, -N, N].some(d => solid(B[end[1]*N + end[0] + d]));
      if (off(end) < AWAY || (wide && !hides) || on.some((a, i) => on.some((b, j) => j > i + 2 && far(a, b) < 2)) || trails.some(o => far(o.end, end) < APART || o.on.some(c => far(c, end) < KEEP) || on.some(c => far(c, o.end) < KEEP) || far(o.on[0], on[0]) < 3 || (wide && on.some(a => o.on.some(b => far(a, b) < 4))))) continue;
      trails.push({ corners, on, end });
    }
    if (trails.length < TRAILS) continue; const prints = new Set(trails.flatMap(t => t.on.map(([i, j]) => j*N + i)));
    const near = B.flatMap((b, c) => (walk(xy(c)) && grass[c] && id(b) !== 13 && off(xy(c)) < 5 && !prints.has(c) && ROUND.every(d => ground[c + d] && met.has(c + d) && !rock(c + d)) ? [c] : [])).sort((a, b) => off(xy(a)) - off(xy(b)) || rnd(a, 1) - rnd(b, 1));
    if (near.length) return { rock:[x, y], trails:trails.map(t => t.corners), asker:xy(near[0]) };
  }
  return null;
}

const TAKEN = ['lot', 'logs', 'meadow', 'lake', 'reef', 'shore', 'river', 'net', 'deck', 'heath', 'marsh', 'flat', 'grove', 'rings', 'dens', 'tracks'];
function chooseTracks(solved, portions){
  const squares = new Map(solved.squares.filter(q => !q.look).map(q => [`${q.x},${q.y}`, q])), without = [];
  for (const portion of portions){
    let done = false; const far = q => Math.hypot(q.x - portion.at.x, q.y - portion.at.y);
    for (const q of portion.squares.map(s => squares.get(`${s.x},${s.y}`)).filter(q => q && !TAKEN.some(k => q[k]) && !(q.buildings || []).length).sort((a, b) => far(a) - far(b))){
      const got = placeTracks(q, hash32(q.x, q.y)); if (!got) continue; q.tracks = got; done = true; const [x, y] = got.rock;
      ROCK.forEach((row, j) => row.forEach((t, i) => { q.blocks[(y + j)*q.w + x + i] = t | 1 << 10 | 3 << 12; })); break;
    }
    if (!done) without.push(portion.at);
  }
  return without;
}

module.exports = { chooseTracks, placeTracks, along, GRASS, ROCK, W, H, TRAILS, BENDS, LEG, AWAY, APART, KEEP };
