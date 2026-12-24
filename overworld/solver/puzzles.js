// D4: what a floor's dead ends hide behind. Rocks to smash and boulders to push are objects on top of a finished floor (cave.js), so no
// tile changes. Owner, 2026-12-24: "Lots of nooks and crannies. strength and rock smash puzzles should probably appear."
//
//   nook     a part of the floor with one way in, two or three tiles wide, and nothing in it the player must get to
//   smash    breakable rocks from wall to wall across that way
//   strength boulders across it, and more behind: pushed the wrong way they jam, and leaving the floor puts them back. Every layout is
//            played through first: it can be solved, takes pushes in two directions or of two boulders, and never shuts the player in
//   rubble   more breakable rocks in the open, where nobody has to go through them
//
//   across   breakable rocks right across the way on, on one floor of a cave whose other door stands behind one (townCave.js), and only there
//
// So else the way on never needs Strength or Rock Smash. Browser-loadable (OverworldPuzzles).
(function (root){
'use strict';

const BREAKABLE = 15;                       // rocks a floor can hide: Emerald's flags for them, FLAG_TEMP_11 to 1F, cleared on entry
const VIEW = [9, 8], CROWD = 10;           // the engine moves 16 objects at a time, the player and a follower among them: at most CROWD this near each other
const NOOK = [8, 150], STATES = 400, LAYOUTS = 40, SPOTS = 8, PUSHES = 3, KEY = 'RLDU', OUTSIDE = 3, ROOMY = 40;          // a boulder is followed this far out of its nook: past that it stands in the open

function rng(seed){ let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; }

// Boulders (tiles) on the ground 'on' (Set), the player outside, by 'from'. { pushes, ways, moves:[[boulder's tile, step]] } of the shortest play
// that opens the way to 'goal' and back, or null:
// none, too short, too plain, or one that can shut the player in
function play(on, w, from, goal, boulders){
  // tiles numbered 0 up, each with its neighbours east, west, south and north (or -1)
  const tiles = [...on].sort((a, b) => a - b), n = tiles.length, id = new Map(tiles.map((c, i) => [c, i])), next = [1, -1, w, -w].map(d => Int16Array.from(tiles, c => (id.has(c + d) ? id.get(c + d) : -1))), BACK = [1, 0, 3, 2], start = id.get(from), end = id.get(goal);
  if (start === undefined || end === undefined || boulders.some(b => !id.has(b))) return null;
  const area = (at, B) => { const s = new Uint8Array(n), q = [at]; let low = at; for (const b of B) s[b] = 2; s[at] = 1; for (let i = 0; i < q.length; i++) for (const to of next){ const e = to[q[i]]; if (e >= 0 && !s[e]){ s[e] = 1; q.push(e); if (e < low) low = e; } } return [s, low]; };
  const states = new Map(), list = [], enter = (B, at, parent, how, tile) => { const [s, low] = area(at, B), k = `${B.join()}|${low}`; let i = states.get(k); if (i === undefined){ i = list.length; states.set(k, i); list.push({ B, s, back:[], how, tile, parent, n:parent < 0 ? 0 : list[parent].n + 1 }); } if (parent >= 0) list[i].back.push(parent); };
  enter(boulders.map(b => id.get(b)).sort((a, b) => a - b), start, -1, null); let done = -1;
  for (let i = 0; i < list.length; i++){ const { B, s } = list[i]; if (list.length > STATES) return null; if (done < 0 && s[end] === 1 && s[start] === 1) done = i;
    B.forEach((b, j) => next.forEach((to, d) => { const e = to[b], p = next[BACK[d]][b]; if (e >= 0 && p >= 0 && s[p] === 1 && s[e] !== 2) enter(B.map((v, k) => (k === j ? e : v)).sort((x, y) => x - y), b, i, d, tiles[b]); })); }
  if (done < 0) return null;
  const free = list.map(o => o.s[start] === 1), q = free.flatMap((v, i) => (v ? [i] : [])); for (const i of q) for (const p of list[i].back) if (!free[p]){ free[p] = true; q.push(p); } if (free.includes(false)) return null;
  const ways = new Set(), moves = []; for (let i = done; list[i].parent >= 0; i = list[i].parent){ ways.add(list[i].how); moves.unshift([list[i].tile, [1, -1, w, -w][list[i].how]]); } return { pushes:list[done].n, ways:ways.size, moves };
}

// f: a floor of cave.js, its 'jumps' (ledge tile -> way over it) used up here; low: its plain ground; spec: { smash, strength, rubble }. Adds f.objects:[{ kind:'rock' | 'boulder', x, y }] and f.nooks:[{ x, y, by }], the
// far end of each one shut off; one behind boulders with 'play', a way to solve it: [boulder's x, y, the key pushed]
function puzzles(f, low, spec, seed){
  const { w, h, cells, jumps = new Map() } = f, r = rng(seed), int = (a, b) => a + Math.floor(r()*(b - a + 1)), DIR = [1, -1, w, -w], open = c => c >= 0 && c < w*h && cells[c][1] === 0, ways = Object.values(f.ways), objects = new Map(), nooks = [];
  const plain = c => open(c) && cells[c][0] === low && cells[c][2] === 3, near = (a, b, n) => Math.abs(a % w - b % w) <= n && Math.abs(Math.floor(a/w) - Math.floor(b/w)) <= n;
  const crowded = c => { const [vx, vy] = VIEW, all = [...objects.keys()].filter(o => Math.abs(o % w - c % w) <= 2*vx && Math.abs(Math.floor(o/w) - Math.floor(c/w)) <= 2*vy); return all.length >= CROWD; };
  // over a ledge from either side, though it is only jumped one way: a dead end is one from every side
  const over = (c, d) => (Math.abs(jumps.get(c + d) || 0) === Math.abs(d) ? c + 2*d : c + d), byLedge = c => DIR.some(d => jumps.has(c + d));
  const flood = (from, shut, most = Infinity) => { const s = new Set([from]); for (const c of s){ if (s.size > most) return null; for (const d of DIR){ const e = over(c, d); if (open(e) && !shut.has(e) && !s.has(e)) s.add(e); } } return s; };
  // every way into a dead end: a run of plain tiles from wall to wall with the rest of the floor on one side only
  const start = ways[0], found = [];
  if (spec.smash || spec.strength) for (let c = 0; c < w*h; c++) for (const [d, e] of [[1, w], [w, 1]]){
    if (!plain(c) || open(c - d)) continue; const run = [c]; while (plain(run[run.length - 1] + d)) run.push(run[run.length - 1] + d);
    if (run.length > 3 || open(run[run.length - 1] + d) || run.some(k => !plain(k + e) || !plain(k - e) || byLedge(k) || ways.some(v => near(v, k, 2)))) continue;
    const shut = new Set(run), side = [e, -e].find(v => { const s = flood(c + v, shut, NOOK[1]); return s && !s.has(start) && !run.some(k => s.has(k - v)); }); if (!side) continue;
    const pocket = flood(c + side, shut); if (pocket.size < NOOK[0] || run.some(k => !pocket.has(k + side)) || [...pocket].some(k => ways.includes(k) || cells[k][2] === 1 || cells[k][2] === 15)) continue;
    found.push({ run, side, pocket });
  }
  delete f.jumps;
  if (spec.bar){            // rocks from wall to wall with the way in on one side and the way on on the other, as even as can be; null where the floor has no such place
    const from = start, to = f.ways.exit ?? f.ways.on ?? f.ways.end, bars = []; for (let c = 0; c < w*h; c++) for (const [d, e] of [[1, w], [w, 1]]){
      if (!plain(c) || open(c - d)) continue; const run = [c]; while (plain(run[run.length - 1] + d)) run.push(run[run.length - 1] + d);
      if (run.length > 3 || open(run[run.length - 1] + d) || run.some(k => !plain(k + e) || !plain(k - e) || byLedge(k) || ways.some(v => near(v, k, 2)))) continue;
      const side = flood(from, new Set(run)); if (!side.has(to)) bars.push([run, Math.abs(side.size - flood(to, new Set(run)).size)]); }
    if (!bars.length) return null; const [run] = bars.sort((a, b) => a[1] - b[1] || a[0][0] - b[0][0])[0]; for (const c of run) objects.set(c, 'way');
  }
  const taken = new Set(objects.keys()), order = (a, b) => a.k - b.k; found.forEach(o => { o.k = r(); });
  const deepest = o => { const s = new Map([[o.run[0] + o.side, 0]]); for (const [c, n] of s) for (const d of DIR) if (o.pocket.has(c + d) && !s.has(c + d)) s.set(c + d, n + 1); return [...s.entries()].filter(([c]) => plain(c)).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0]; };
  const fresh = o => ![...o.pocket, ...o.run].some(c => taken.has(c)), take = (o, by, goal) => { for (const c of [...o.pocket, ...o.run]) taken.add(c); nooks.push({ x:goal % w, y:Math.floor(goal/w), by }); };
  let left = spec.strength || 0, spots = SPOTS;
  for (const o of found.slice().sort((a, b) => (a.pocket.size > ROOMY) - (b.pocket.size > ROOMY) || order(a, b))){
    if (!left || !spots) break; if (!fresh(o)) continue; spots--; const goal = deepest(o), out = flood(start, new Set(o.run)), mid = o.run[o.run.length >> 1], ground = new Set([...o.pocket, ...o.run, ...[...out].filter(c => near(c, mid, OUTSIDE))].filter(c => plain(c) && !ways.some(v => near(v, c, 1)))), from = o.run[0] - o.side;
    const inside = [...o.pocket].filter(c => ground.has(c) && c !== goal && near(c, mid, 3)); let best = null;
    for (let t = 0; t < LAYOUTS && inside.length > 3; t++){ const B = [...new Set([...o.run, ...Array.from({ length:int(0, 2) }, () => inside[int(0, inside.length - 1)])])], got = play(ground, w, from, goal, B); if (got && got.pushes >= PUSHES && got.ways > 1 && (!best || got.pushes > best.pushes)) best = { ...got, B }; }
    if (!best || best.B.some(crowded)) continue; for (const c of best.B) objects.set(c, 'boulder'); take(o, 'strength', goal); Object.assign(nooks[nooks.length - 1], { pushes:best.pushes, play:best.moves.map(([c, d]) => [c % w, Math.floor(c/w), KEY[DIR.indexOf(d)]]) }); left--;
  }
  const rocks = () => [...objects.values()].filter(k => k !== 'boulder').length; left = spec.smash || 0;
  for (const o of found.slice().sort(order)){ if (!left) break; if (!fresh(o) || rocks() + o.run.length > BREAKABLE || o.run.some(crowded)) continue; for (const c of o.run) objects.set(c, 'rock'); take(o, 'smash', deepest(o)); left--; }
  // loose ones: the open ground round each hangs together in one stretch, so nobody has to break it
  const RING = [-w - 1, -w, -w + 1, 1, w + 1, w, w - 1, -1], ground = cells.map((v, c) => c).filter(plain), want = Math.min(BREAKABLE, rocks() + (spec.rubble || 0));
  for (let t = 0; t < 40*want && rocks() < want; t++){ const c = ground[int(0, ground.length - 1)]; if (objects.has(c) || taken.has(c) || byLedge(c) || crowded(c) || ways.some(v => near(v, c, 2))) continue;
    const ring = RING.map(d => open(c + d) && !objects.has(c + d)), turns = ring.filter((v, i) => v !== ring[(i + 7) % 8]).length; if (turns > 2 || ring.filter(Boolean).length < 5 || RING.some(d => open(c + d) && !plain(c + d)) || DIR.some(d => open(c + 2*d) && cells[c + 2*d][2] === 0)) continue;
    objects.set(c, 'rock'); }
  if (objects.size) f.objects = [...objects].map(([c, kind]) => ({ kind:kind === 'way' ? 'rock' : kind, x:c % w, y:Math.floor(c/w), ...(kind === 'way' ? { way:true } : {}) })); if (nooks.length) f.nooks = nooks;
  return f;
}

const api = { puzzles, play, BREAKABLE, CROWD, VIEW };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldPuzzles = api;
})(typeof self !== 'undefined' ? self : this);
