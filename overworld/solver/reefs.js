// The bitten reef of the sea task (docs/specs/restoration-tasks.md, M1): a coral reef under the water of one map in every coastal sea portion, with three
// raiders (two in a small bay) eating gaps into it. The player, riding a helper, drives each one off the coral. The map's blocks hold the whole reef; the game draws broken coral
// in the gaps (engine/restorationTasks), and each gap fills once its raider is gone.
//
//   chooseReefs(solved, portions)   portions: as chooseLakes. Sets `reef` on one square of each: { raiders:[[x, y], ...], asker:[x, y] }, and draws the coral
//                                   in its blocks. Returns the portions without room.
//
// A raider swims off the way a mud stirrer does (lakes.js, chase), but only CHASE tiles at a time, and stops where the coral ends: here the net is all the water without any.
'use strict';

const { hash32 } = require('./solver.js'), { WATER, OPEN_SEA, watersOf, safeFrom, chases } = require('./lakes.js');

const SETS = new Set(['petalburg', 'rustboro']);                 // the tilesets that have the coral (engine/restorationTasks/drawReef.py)
const CORAL = 0x3B0, KINDS = 4, GAP = CORAL + KINDS, ON_SEA = -16;             // coral in four kinds, then the coral of each raider's gap
const RAIDERS = 3, FEWEST = 2, CHASE = 2, APART = 5, FAR = 14, SHARE = 0.45, MOST = 84, SMALL = 50, ROOM = .7, LEAST = 20, CALM = 60, TRIED = 60;      // tiles between two raiders; from the shore to the middle of the reef; the reef's part of the water, more of it in a small bay, and its tiles
const id = b => b & 0x3FF;

function placeReef(q, seed = 0){
  const { N, DIR, xy, away, waters, stander } = watersOf(q, LEAST, [WATER, OPEN_SEA]), rnd = (...v) => hash32(seed, ...v)/2**32; let best = null;
  for (const { swim, ride, shore } of waters){
    const size = Math.min(MOST, Math.max(Math.floor(SHARE*swim.size), Math.min(SMALL, Math.floor(ROOM*swim.size)))); if (size < LEAST) continue;
    const middles = [...swim].filter(c => shore.some(s => away(s, c) <= FAR)).sort((a, b) => rnd(a, 1) - rnd(b, 1)).slice(0, TRIED);
    for (const mid of middles){
      // the reef grows from the middle, further one way than the other, and never by a tile that hangs on by itself
      const long = rnd(mid, 2) < .5, [mx, my] = xy(mid), dist = c => { const [x, y] = xy(c); return Math.hypot((x - mx)*(long ? .7 : 1.15), (y - my)*(long ? 1.15 : .7)) + 2*rnd(mid, c, 3); }, reef = new Set([mid]);
      while (reef.size < size){ let next, near = Infinity; for (const c of reef) for (const d of DIR) if (swim.has(c + d) && !reef.has(c + d) && dist(c + d) < near){ near = dist(c + d); next = c + d; } if (next === undefined) break; reef.add(next); }
      for (let again = true; again;){ again = false; for (const c of reef) if (DIR.filter(d => reef.has(c + d)).length < 2){ reef.delete(c); again = true; } }
      const net = new Set([...swim].filter(c => !reef.has(c))), far = chases(N, swim, net, ride, CHASE), inside = c => (swim.size < CALM ? DIR : [-N - 1, -N, -N + 1, -1, 1, N - 1, N, N + 1]).every(d => reef.has(c + d));
      const own = []; for (const c of [...reef].filter(c => inside(c) && safeFrom(c, N, swim, net, ride, far, CHASE)).sort((a, b) => (far.get(a) !== 2) - (far.get(b) !== 2) || rnd(a, 4) - rnd(b, 4))) if (own.length < RAIDERS && own.every(o => away(o, c) >= APART)) own.push(c); if (own.length < FEWEST) continue;
      const asker = stander(mid); if (asker === undefined) continue;
      const score = 3*own.length + reef.size/size - own.reduce((n, c) => n + Math.abs(far.get(c) - 2), 0)/2 - away(asker, mid)/20; if (!best || score > best.score) best = { score, reef, raiders:own.map(xy), asker:xy(asker), own };
    }
  }
  if (!best) return null;
  // each gap is what its raider has around it, less a corner or two
  const of = new Map(); best.own.forEach((c, k) => { for (const d of [-N - 1, -N, -N + 1, -1, 0, 1, N - 1, N, N + 1]) if (best.reef.has(c + d) && !of.has(c + d) && (Math.abs(d) === 1 || d === 0 || Math.abs(d) === N || rnd(c, d, 5) < .6)) of.set(c + d, k); });
  return { ...best, of };
}

function chooseReefs(solved, portions){
  const squares = new Map(solved.squares.filter(q => !q.look).map(q => [`${q.x},${q.y}`, q])), without = [];
  for (const portion of portions){
    const far = q => Math.hypot(q.x - portion.at.x, q.y - portion.at.y); let done = false;
    for (const q of portion.squares.map(s => squares.get(`${s.x},${s.y}`)).filter(q => q && SETS.has(q.secondary || solved.secondary) && !q.lot && !q.logs && !q.meadow && !q.lake && !q.deck && !(q.buildings || []).length).sort((a, b) => far(a) - far(b))){
      const got = placeReef(q, hash32(q.x, q.y)); if (!got) continue; q.reef = { raiders:got.raiders, asker:got.asker };
      for (const c of got.reef) q.blocks[c] = q.blocks[c] & ~0x3FF | (id(q.blocks[c]) === OPEN_SEA ? ON_SEA : 0) + (got.of.has(c) ? GAP + got.of.get(c) : CORAL + hash32(q.x, q.y, c) % KINDS); done = true; break;
    }
    if (!done) without.push(portion.at);
  }
  return without;
}

module.exports = { chooseReefs, placeReef, CHASE, CORAL, GAP, ON_SEA, RAIDERS };
