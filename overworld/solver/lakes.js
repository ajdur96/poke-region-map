// The muddy lake of the lake task (docs/specs/restoration-tasks.md, F2): a few Pokémon stir up the mud of one map's lake in every lake portion, and the
// player, riding a helper, chases them into a net. The map's blocks hold clear water; the game draws the splotches and the net over it
// (engine/restorationTasks), and each splotch goes with the one that stirs it up.
//
//   chooseLakes(solved, portions)   portions: [{ at:{ x, y }, squares:[{ x, y }] }], a lake's restoration spots (encounters/restorationSpots.js).
//                                   Sets `lake` on one square of each: { net:[x, y, w, h], stirrers:[[x, y], ...], angler:[x, y] }, and marks the
//                                   splotches and the net in its blocks. Returns the portions without room.
//
// A stirrer swims straight away from the player, up to CHASE tiles or into the net; with no water ahead it dives and
// comes up behind the player, or turns aside where it can't. That is played through here: wherever a stirrer can be chased to, the player can still get it into the net.
'use strict';

const { reached } = require('./lots.js'), { hash32 } = require('./solver.js');

const SETS = new Set(['petalburg', 'rustboro', 'fortree']);      // the tilesets that have the splotches (engine/restorationTasks/drawLake.py)
const OPEN_SEA = 368, WATER = 161, MURK = 0x3EE, NET = 0x3F1;     // General's still water; the same water under a splotch, by whose it is, and under the net
const EDGE = { x:7, y:5 };                        // a neighbour's edge is drawn as laid, with clear water: all of it keeps out of sight of it
const STIRRERS = 3, CHASE = 3, NETS = [[3, 2], [2, 3]], APART = 5, NETS_TRIED = 8, FAR = 13;   // tiles between two of them, and from the net at most
const SHARE = 0.45, PATCH = [[2, 6], [2, 4]], BOXES = 4, TRIES = 80, BIG = 12;   // of the water in reach that is muddy; a splotch is up to four boxes that overlap
const CALM = 60;                                  // tiles of open water it takes
const id = b => b & 0x3FF, solid = b => (b >> 10) & 3;

/* Where a chased stirrer ends up. swim, net: Sets of tiles; d: the way the player faces, one of 1, -1, N, -N; far: tiles. */
function chase(c, d, N, swim, net, far = CHASE){
  const run = (e, most = far) => { let at = c, n = 0; while (n < most && swim.has(at + e) && !net.has(at)){ at += e; n++; } return [at, n]; }, ahead = run(d); if (ahead[1]) return ahead[0]; const under = run(-d, far + 1); if (under[1] > 1 && !net.has(c - d)) return under[0];
  const right = d === 1 ? N : d === N ? -1 : d === -1 ? -N : 1, a = run(right), b = run(-right); return a[1] >= b[1] ? a[0] : b[0];
}

/* How many chases it takes from each tile, by tile; a tile it can get stuck on is missing. ride: Set of tiles the player can be on. */
function chases(N, swim, net, ride, most = CHASE){
  const back = new Map(), DIR = [1, -1, N, -N]; for (const c of swim) if (!net.has(c)) for (const d of DIR) if (ride.has(c - d)){ const to = chase(c, d, N, swim, net, most); if (to !== c) (back.get(to) || back.set(to, []).get(to)).push(c); }
  const far = new Map([...net].map(c => [c, 0])), q = [...net]; for (const c of q) for (const from of back.get(c) || []) if (!far.has(from)){ far.set(from, far.get(c) + 1); q.push(from); } return far;
}

/* A splotch can be drawn when each of its tiles is inside it, on one of its sides or on one of its corners. */
function drawable(cells, N){ for (const c of cells){ const o = d => !cells.has(c + d), [n, s, w, e] = [o(-N), o(N), o(-1), o(1)]; if ((n && s) || (w && e)) return false;
  const inner = [[-N, -1], [-N, 1], [N, -1], [N, 1]].filter(([v, u]) => !o(v) && !o(u) && o(v + u)).length; if (inner > 1 || (inner && (n || s || w || e))) return false; } return true; }

/* The waters of a map a player can ride out on, each { swim, ride, shore }: the open tiles out of a neighbour's sight, those and the shallows round them,
 * and the shore tiles to set out from. With what placing things there takes. */
function watersOf(q, calm = CALM, wet = [WATER]){
  const N = q.w, H = q.h, B = q.blocks, xy = c => [c % N, (c/N) | 0], DIR = [1, -1, N, -N], away = (a, b) => Math.abs(a % N - b % N) + Math.abs(((a/N) | 0) - ((b/N) | 0));
  const left = new Set(B.flatMap((b, c) => { const [x, y] = xy(c); return wet.includes(id(b)) && !solid(b) && x >= EDGE.x && y >= EDGE.y && x < N - EDGE.x && y < H - EDGE.y ? [c] : []; }));
  const rocks = new Set(((q.landmark || {}).rocks || []).map(([x, y]) => y*N + x)), walked = B.map((b, c) => !solid(b) && b >> 12 === 3 && !rocks.has(c)), waters = [];
  let met = new Set(), from = -1; const looked = new Set(); walked.forEach((v, c) => { if (!v || looked.has(c)) return; const m = reached(B, N, c); m.forEach(k => looked.add(k)); if (m.size > met.size){ met = m; from = c; } });
  while (from >= 0 && left.size){
    const swim = new Set([left.values().next().value]); for (const c of swim) for (const d of DIR) if (left.has(c + d)) swim.add(c + d); for (const c of swim) left.delete(c); if (swim.size < calm) continue;
    const ride = new Set([...swim]); for (const c of ride) for (const d of DIR){ const e = c + d; if (e >= 0 && e < N*H && !(Math.abs(d) === 1 && ((e/N) | 0) !== ((c/N) | 0)) && !solid(B[e]) && B[e] >> 12 === 1) ride.add(e); }
    waters.push({ swim, ride, shore:[...met].filter(c => walked[c] && DIR.some(d => ride.has(c + d))) });
  }
  // whoever asks for help stands near mid, in nobody's way
  const stander = mid => [...met].filter(c => walked[c] && [1, 4].includes(id(B[c]))).sort((a, b) => away(a, mid) - away(b, mid) || a - b).slice(0, 25).find(c => { const m = reached(B.map((b, k) => (k === c ? b | 1 << 10 : b)), N, from); return c !== from && [...met].every(k => k === c || m.has(k)); });
  return { N, B, DIR, xy, away, waters, stander };
}

/* Whether everywhere one can be chased to from c still has a way into the net; far: chases(). */
function safeFrom(c, N, swim, net, ride, far, most = CHASE){ const all = new Set([c]); for (const v of all){ if (!far.has(v)) return false; if (!net.has(v)) for (const d of [1, -1, N, -N]) if (ride.has(v - d)) all.add(chase(v, d, N, swim, net, most)); } return true; }

function placeLake(q, seed = 0){
  const { N, DIR, xy, away, waters, stander } = watersOf(q), rnd = (...v) => hash32(seed, ...v)/2**32; let best = null;
  for (const { swim, ride, shore } of waters){
    // the net where a shore the player can walk to is near
    const nets = NETS.flatMap(([w, h]) => [...swim].map(c => [c, w, h])).filter(([c, w, h]) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (!swim.has(c + j*N + i)) return false; return true; })
      .map(([c, w, h]) => ({ c, w, h, dry:Math.min(...shore.map(s => away(s, c + (h >> 1)*N + (w >> 1)))) })).filter(n => n.dry <= 5).sort((a, b) => rnd(a.c, a.w, 1) - rnd(b.c, b.w, 1)).slice(0, 40);
    let found = 0; for (const { c:at, w, h } of nets){ if (found === NETS_TRIED) break;
      const net = new Set(Array.from({ length:w*h }, (_, k) => at + ((k/w) | 0)*N + k % w)), far = chases(N, swim, net, ride), mid = at + (h >> 1)*N + (w >> 1);
      const spots = [...swim].filter(c => far.get(c) >= 2 && away(c, mid) >= 5 && away(c, mid) <= FAR && DIR.every(d => swim.has(c + d)) && safeFrom(c, N, swim, net, ride, far)).sort((a, b) => rnd(a, 2) - rnd(b, 2)), own = [];
      for (const c of spots) if (own.length < STIRRERS && own.every(o => away(o, c) >= APART)) own.push(c); if (own.length < STIRRERS) continue;
      // splotches: one round each stirrer, then more until enough of the water is muddy, each with the stirrer nearest to it
      const of = new Map(), free = cells => [...cells].every(c => swim.has(c) && !of.has(c) && !net.has(c) && [-N - 1, -N, -N + 1, -1, 1, N - 1, N, N + 1].every(d => !of.has(c + d) && !net.has(c + d)));
      const box = (c, k) => { const out = new Set(); let x = c; for (let n = 0; n < BOXES; n++){ const pick = ([a, b], m) => a + Math.floor(rnd(c, k, n, m)*(b - a + 1)), bw = pick(PATCH[0], 3), bh = pick(PATCH[1], 4), o = x - pick([0, bw - 1], 5) - pick([0, bh - 1], 6)*N;
        for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) out.add(o + i + j*N); x = o + pick([0, bw - 1], 7) + pick([0, bh - 1], 8)*N; if (rnd(c, k, n, 9) < k/TRIES) break; } return out; };
      const lay = (c, who, least = 0) => { for (let k = 0; k < TRIES; k++){ const cells = box(c, k); if (cells.size >= least && free(cells) && drawable(cells, N)){ for (const v of cells) of.set(v, who); return true; } } return false; };
      if (!own.every((c, i) => lay(c, i))) continue;
      const more = [...swim].sort((a, b) => rnd(a, 8) - rnd(b, 8)); for (const least of [BIG, 0]) for (const c of more) if (of.size < SHARE*swim.size) lay(c, own.map((o, i) => [away(o, c), i]).sort((a, b) => a[0] - b[0])[0][1], least);
      const angler = stander(mid); if (angler === undefined) continue;
      found++; const score = of.size/swim.size - away(angler, mid)/20 + rnd(at, w, 9)/50; if (!best || score > best.score) best = { score, net:[...xy(at), w, h], stirrers:own.map(xy), angler:xy(angler), of, under:net };
    }
  }
  return best;
}

function chooseLakes(solved, portions){
  const squares = new Map(solved.squares.filter(q => !q.look).map(q => [`${q.x},${q.y}`, q])), without = [];
  for (const portion of portions){
    const far = q => Math.hypot(q.x - portion.at.x, q.y - portion.at.y); let done = false;
    for (const q of portion.squares.map(s => squares.get(`${s.x},${s.y}`)).filter(q => q && SETS.has(q.secondary || solved.secondary) && !q.lot && !q.logs && !q.meadow && !q.deck && !(q.buildings || []).length).sort((a, b) => far(a) - far(b))){
      const got = placeLake(q, hash32(q.x, q.y)); if (!got) continue; const { of, under, net, stirrers, angler } = got; q.lake = { net, stirrers, angler };
      const mark = (c, t) => { q.blocks[c] = q.blocks[c] & ~0x3FF | t; }; for (const [c, who] of of) mark(c, MURK + who); for (const c of under) mark(c, NET); done = true; break;
    }
    if (!done) without.push(portion.at);
  }
  return without;
}

module.exports = { WATER, OPEN_SEA, chooseLakes, placeLake, watersOf, safeFrom, chase, chases, drawable, MURK, NET, STIRRERS };
