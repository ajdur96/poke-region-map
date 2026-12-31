// The drained marsh of the swamp task (docs/specs/restoration-tasks.md, TF1): on one map of every marsh portion three plots (two where there is no room) have dried out to bare brown dirt, each with a
// drainage ditch and a log lying by it. The player's helper rolls each log into its ditch, and the water comes back. The map's blocks hold the wet marsh, tall
// grass round a pool; the game draws the dirt and the ditches over what isn't wet again yet (engine/restorationTasks).
//
// The mudflat of the tidal marsh task (MFT1) is made of plots too: smaller ones, each with the hole of a Pokemon that eats the marsh bare, and tall grass all over once it is out.
//
//   chooseMarshes(solved, portions)   portions as in logs.js. Sets `marsh` on one square of each: { logs:[[x, y], ...], asker:[x, y] }, and draws the plots in its
//                                     blocks. Returns the portions without room.
//
//   chooseFlats(solved, portions)     the same for a tidal marsh. Sets `flat`: { holes:[[x, y], ...], asker:[x, y] }.
//
// A plot is PLOT (FLAT), counted from its log (hole). The dirt has an edge one tile wide on the grass round it, so plots either lie side by side or that far apart. Everything but
// the ditches can be walked on, and there is a way round each ditch. Keep PLOT, FLAT and DITCH like the game's (src/restoration_tasks.c).
'use strict';

const { reached } = require('./lots.js'), { hash32 } = require('./solver.js');

const SETS = new Set(['petalburg', 'rustboro']);  // the tilesets that have the ditch (engine/restorationTasks/drawDitch.py)
const TALL = 13, GRASS = [1, 4, TALL], POOL = [[200, 201, 202], [208, 209, 210], [216, 217, 218]];     // General's grass: plain, flowers, tall; and its pool a player can wade through
const PLOT = { left:1, right:2, up:1, down:4, w:4, h:6 }, DITCH = 2, PLOTS = 3, LEAST = 2, POOLED = { plot:PLOT, plots:PLOTS, least:LEAST, pool:POOL };       // tiles: how far a plot goes from its log, and how far below the log its ditch is, three tiles wide
const FLAT = { left:1, right:1, up:2, down:2, w:3, h:5 }, HOLES = 4, FEWEST = 3, HOLED = { plot:FLAT, plots:HOLES, least:FEWEST, pool:[] };
const SEEN = { x:7, y:5 };                        // a neighbour's edge is drawn as laid, without the dirt: the plots keep out of sight of it
const TRIES = 40, id = b => b & 0x3FF, solid = b => (b >> 10) & 3;

function placeMarsh(q, seed = 0, { plot:PLOT, plots:PLOTS, least:LEAST } = POOLED){
  const N = q.w, H = q.h, B = q.blocks, rocks = new Set(((q.landmark || {}).rocks || []).map(([x, y]) => y*N + x)), xy = c => [c % N, (c/N) | 0], rnd = (...v) => hash32(seed, ...v)/2**32;
  const walked = B.map((b, c) => !solid(b) && b >> 12 === 3 && !rocks.has(c)), start = B.findIndex((b, c) => walked[c] && !GRASS.includes(id(b))), from = start < 0 ? walked.indexOf(true) : start;
  if (from < 0) return null;
  const met = reached(B, N, from), grass = B.map((b, c) => walked[c] && GRASS.includes(id(b)) && met.has(c)), free = [];
  // where a log can lie: grass on all of its plot and one tile round it
  for (let y = SEEN.y + PLOT.up; y + PLOT.down < H - SEEN.y; y++) for (let x = SEEN.x + PLOT.left; x + PLOT.right < N - SEEN.x; x++){
    let ok = true; for (let j = y - PLOT.up - 1; ok && j <= y + PLOT.down + 1; j++) for (let i = x - PLOT.left - 1; ok && i <= x + PLOT.right + 1; i++) ok = grass[j*N + i]; if (ok) free.push([x, y]); }
  const has = new Set(free.map(([x, y]) => y*N + x)), order = free.sort((a, b) => rnd(...a) - rnd(...b)), row = order.filter(([x, y]) => Array.from({ length:PLOTS }).every((_, k) => has.has(y*N + x + k*PLOT.w))).map(([x, y]) => Array.from({ length:PLOTS }, (_, k) => k).map(k => [x + k*PLOT.w, y]));
  const apart = (a, b) => Math.abs(a[0] - b[0]) >= PLOT.w + 3 || Math.abs(a[1] - b[1]) >= PLOT.h + 3, spread = order.slice(0, TRIES).map(a => order.reduce((on, b) => (on.length < PLOTS && on.every(o => apart(o, b)) ? [...on, b] : on), [a])).sort((a, b) => b.length - a.length).filter(o => o.length >= LEAST);
  const round = [-N - 1, -N, -N + 1, -1, 1, N - 1, N, N + 1];
  for (const logs of [...row.slice(0, TRIES), ...spread]){
    const off = c => { const [i, j] = xy(c); return Math.min(...logs.map(([x, y]) => Math.max(x - PLOT.left - i, i - x - PLOT.right, y - PLOT.up - j, j - y - PLOT.down))); };
    const near = B.flatMap((b, c) => { const [x, y] = xy(c); return x > 2 && y > 2 && x < N - 3 && y < H - 3 && grass[c] && id(b) !== TALL && off(c) === 2 && round.every(d => walked[c + d] && met.has(c + d)) ? [c] : []; });
    if (near.length) return { logs, asker:xy(near.sort((a, b) => rnd(a, 1) - rnd(b, 1))[0]) };
  }
  return null;
}

function choosePlots(solved, portions, name, spots, shape){
  const squares = new Map(solved.squares.filter(q => !q.look).map(q => [`${q.x},${q.y}`, q])), without = [];
  for (const portion of portions){
    let done = false; const far = q => Math.hypot(q.x - portion.at.x, q.y - portion.at.y);
    for (const q of portion.squares.map(s => squares.get(`${s.x},${s.y}`)).filter(q => q && SETS.has(q.secondary || solved.secondary) && !['lot', 'logs', 'meadow', 'lake', 'reef', 'shore', 'river', 'net', 'deck', 'heath', 'marsh', 'flat', 'grove', 'rings', 'dens', 'tracks'].some(k => q[k]) && !(q.buildings || []).length).sort((a, b) => far(a) - far(b))){
      const marsh = placeMarsh(q, hash32(q.x, q.y), shape), { plot:PLOT, pool } = shape; if (!marsh) continue; q[name] = { [spots]:marsh.logs, asker:marsh.asker }; done = true;
      for (const [x, y] of marsh.logs) for (let j = -PLOT.up; j <= PLOT.down; j++) for (let i = -PLOT.left; i <= PLOT.right; i++){
        const c = (y + j)*q.w + x + i; q.blocks[c] = q.blocks[c] & ~0x3FF | ((pool[j - DITCH + 1] || [])[i + 1] ?? TALL); } break;
    }
    if (!done) without.push(portion.at);
  }
  return without;
}

const chooseMarshes = (solved, portions) => choosePlots(solved, portions, 'marsh', 'logs', POOLED), chooseFlats = (solved, portions) => choosePlots(solved, portions, 'flat', 'holes', HOLED);

module.exports = { chooseMarshes, chooseFlats, placeMarsh, HOLED, FLAT, PLOT, DITCH, PLOTS, LEAST, POOL, TALL };
