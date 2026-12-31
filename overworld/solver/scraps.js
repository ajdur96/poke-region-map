// The scrap of the mine task (docs/specs/restoration-tasks.md, S2): on one floor of every mine, heaps of old scrap lie about a room, with litter round
// each, and an iron pit to gather it in. The player's helper shoves a heap straight away from the player, and so into the pit; when all
// of it is there, the mine's scrap eaters come and eat it. The floor's blocks hold the clean ground; the game draws the litter and the pit
// over it (engine/restorationTasks).
//
//   chooseScraps(solved)   Sets `scrap` on one floor of every mine: { pit:[x, y] (its top left tile of 3x2), heaps:[[x, y], ...], miner:[x, y] }, and
//                          marks the litter and the pit in its blocks. Returns the squares of the mines without room.
//
// A heap slides SHOVE tiles, or as far as it can: only onto ground with ground on all eight sides, or into the pit. So the player can always get
// round it, and it can always be shoved on: three heaps can't wall anything off. The same rule is in src/restoration_tasks.c; that every
// place a heap can get to has a way into the pit is played through here.
'use strict';

const { hash32 } = require('./solver.js');

const FLOOR = 795, RUBBLE = new Set([816]), MARK = 0x3F5, PIT = 0x3F8, SETS = new Set(['cave']);     // the mine's ground, loose stone on it; engine/restorationTasks/scrapTiles.json
const HEAPS = 3, SHOVE = 2, W = 3, H = 2, APART = 3, ROOM = 20, FAR = 9;     // tiles a heap can be on that it takes; a heap's distance from the pit at most
const LITTER = 7, SPREAD = 3, ROCKS = 8;            // tiles of litter round a heap, and how far off; rocks that keep off the flags of the task (FLAG_TEMP_19 on)
const id = b => b & 0x3FF, solid = b => (b >> 10) & 3, GROUND = 3 << 12;

/* Where a shoved heap ends up. lie: Set of tiles it can be on; pit: Set; d: the way the player faces, one of 1, -1, N, -N. */
function shove(c, d, lie, pit){ let at = c; for (let n = 0; n < SHOVE && !pit.has(at) && (lie.has(at + d) || pit.has(at + d)); n++) at += d; return at; }

/* The scrap of a floor: { pit, heaps, miner, litter, cleared } or null. from: a tile the player comes in by. */
function placeScrap(f, from, seed = 0){
  const { w, h } = f, xy = c => [c % w, (c/w) | 0], DIR = [1, -1, w, -w], ROUND = [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1], rnd = (...v) => hash32(seed, ...v)/2**32;
  const away = (a, b) => Math.abs(a % w - b % w) + Math.abs(((a/w) | 0) - ((b/w) | 0));
  // loose stones can go, and so can breakable rocks; nothing else does
  const ways = new Set(Object.values(f.ways).map(([x, y]) => y*w + x)), others = new Set((f.objects || []).filter(o => o.kind !== 'rock').map(o => o.y*w + o.x)), rocks = new Set((f.objects || []).filter(o => o.kind === 'rock').map(o => o.y*w + o.x));
  for (const o of f.nooks || []) if (Array.isArray(o)) others.add(o[1]*w + o[0]); else if (o && o.x !== undefined) others.add(o.y*w + o.x);
  const loose = (c, b) => solid(b) && RUBBLE.has(id(b)), B = f.blocks.map((b, c) => (loose(c, b) ? FLOOR | GROUND : b)), plain = c => c >= 0 && c < w*h && id(B[c]) === FLOOR && !solid(B[c]) && B[c] >> 12 === 3;
  const open = (blocks, shut) => { const met = new Set([from]); for (const c of met) for (const d of DIR){ const e = c + d; if (e >= 0 && e < w*h && !met.has(e) && !solid(blocks[e]) && !shut(e) && (blocks[c] >> 12 === blocks[e] >> 12 || [0, 15].includes(blocks[c] >> 12) || [0, 15].includes(blocks[e] >> 12))) met.add(e); } return met; };
  const met = open(f.blocks, c => others.has(c) || rocks.has(c)), base = new Set(); for (let c = w; c < w*(h - 1); c++) if (plain(c) && ROUND.every(d => plain(c + d))) base.add(c);
  let best = null; const left = new Set(base);
  while (left.size){
    const room = new Set([left.values().next().value]); for (const c of room) for (const d of DIR) if (left.has(c + d)) room.add(c + d); for (const c of room) left.delete(c);
    if (room.size < ROOM || ![...room].some(c => met.has(c)) || [...room].some(c => [0, ...ROUND].some(d => others.has(c + d) || ways.has(c + d)))) continue;
    const miners = new Set(); for (const c of room) for (const d of ROUND) for (const e of ROUND){ const v = c + d + e; if (plain(v) && met.has(v) && !others.has(v) && !ways.has(v) && !rocks.has(v) && !loose(v, f.blocks[v]) && !ROUND.some(o => base.has(v + o)) && !base.has(v) && [...ways].every(o => Math.max(Math.abs(o % w - v % w), Math.abs(((o/w) | 0) - ((v/w) | 0))) > 2)) miners.add(v); }
    for (const at of room){
      const pit = new Set(Array.from({ length:W*H }, (_, k) => at + ((k/W) | 0)*w + k % W)); if (![...pit].every(c => room.has(c))) continue;
      const lie = new Set([...room].filter(c => !pit.has(c))), mid = at + 1, back = new Map(); if (lie.size < ROOM - W*H) continue;
      for (const c of lie) for (const d of DIR) if (!pit.has(c - d)){ const to = shove(c, d, lie, pit); if (to !== c) (back.get(to) || back.set(to, []).get(to)).push(c); }
      const far = new Map([...pit].map(c => [c, 0])), q = [...pit]; for (const c of q) for (const o of back.get(c) || []) if (!far.has(o)){ far.set(o, far.get(c) + 1); q.push(o); }
      if ([...lie].some(c => !far.has(c))) continue;
      const heaps = []; for (const c of [...lie].filter(c => far.get(c) >= 2 && away(c, mid) <= FAR).sort((a, b) => far.get(b) - far.get(a) + (rnd(a, at) - rnd(b, at))*2)) if (heaps.length < HEAPS && heaps.every(o => away(o, c) >= APART)) heaps.push(c); if (heaps.length < HEAPS) continue;
      const miner = [...miners].filter(c => away(c, mid) <= 10).map(c => [away(c, mid), c]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(v => v[1]).slice(0, 12).find(c => { const m = open(f.blocks, k => k === c || others.has(k) || rocks.has(k)); return [...met].every(k => k === c || m.has(k)); }); if (miner === undefined) continue;
      const score = heaps.reduce((a, c) => a + Math.min(far.get(c), 4), 0) + Math.min(room.size, 60)/10 - away(miner, mid)/8 + rnd(at, 3); if (!best || score > best.score) best = { score, room, pit, heaps, miner, at };
    }
  }
  if (!best) return null;
  const yard = new Set([...best.room].flatMap(c => [c, ...ROUND.map(d => c + d)])), litter = new Map(), cleared = [...yard].filter(c => loose(c, f.blocks[c]));
  best.heaps.forEach((c, k) => { const near = [...yard].filter(v => plain(v) && !best.pit.has(v) && v !== best.miner && !litter.has(v) && !best.heaps.includes(v) && away(v, c) <= SPREAD && best.heaps.every(o => away(o, v) >= away(c, v))).sort((a, b) => rnd(a, k, 7) - rnd(b, k, 7)); for (const v of [c, ...near.slice(0, LITTER)]) litter.set(v, k); });
  return { pit:xy(best.at), heaps:best.heaps.map(xy), miner:xy(best.miner), litter, under:best.pit, cleared, yard };
}

function chooseScraps(solved){
  const without = [];
  for (const d of solved.interiors || []){
    if (d.kind !== 'mine') continue; let done = false;
    for (const [k, f] of d.floors.entries()){
      if (!SETS.has(f.secondary || d.secondary) || f.outdoor || f.fog || f.thinIce) continue;
      const [x, y] = f.ways[k ? 'back' : 'out'], c = y*f.w + x, from = [c + f.w, c - f.w, c - 1, c + 1].find(t => !solid(f.blocks[t])), got = from !== undefined && placeScrap(f, from, hash32(d.square, k)); if (!got) continue;
      const { pit, heaps, miner, litter, under, cleared, yard } = got; f.scrap = { pit, heaps, miner }; let rocks = 0;
      if (f.objects) f.objects = f.objects.filter(o => o.kind !== 'rock' || (!yard.has(o.y*f.w + o.x) && ++rocks <= ROCKS));
      for (const v of cleared) f.blocks[v] = FLOOR | GROUND; for (const [v, i] of litter) f.blocks[v] = MARK + i | GROUND; for (const v of under) f.blocks[v] = PIT | GROUND;
      done = true; break;
    }
    if (!done){ const q = solved.squares[d.square]; without.push({ x:q.x, y:q.y }); }
  }
  return without;
}

module.exports = { chooseScraps, placeScrap, shove, MARK, PIT, FLOOR, HEAPS, ROCKS };
