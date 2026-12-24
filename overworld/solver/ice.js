// D4: the ice of an ice cave's floors, laid on a finished floor of cave.js. Owner, 2026-12-24: "slick ice floor puzzles should appear here, and
// maybe the top floor should have ice break puzzles where they can fall to the next floor."
//
//   rink     slick ice from wall to wall, or where it saves a long way round: who steps on it slides until a rock, a wall, a patch of snow or the
//            far floor stops them. Every layout is played through first: every side of it can be reached from every other, no spot on it is a
//            trap, and getting across takes at least three slides
//   thinIce  a dead end floored with ice that cracks at the first step and breaks at the second, some of it cracked already. There is a way to its
//            far end and back that never steps on the same ice twice; a wrong step drops the player to the same spot one floor down
//
// The way on may cross a rink: nobody needs a move for it. It never crosses thin ice. Browser-loadable (OverworldIce).
(function (root){
'use strict';

const BOXES = 1500, LAYOUTS = 30, SLIDES = 3, LEAST = 22, ROUND = 36, BARS = 0.7;            // a rink with dry ground round it must save ROUND steps, and is taken only after BARS of the tries: one that bars a passage is the better puzzle
const CRACKED = [0.15, 0.4], THIN_LEAST = 12;

function rng(seed){ let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; }
const legalOf = L => L.legal || (L.legal = [L.east, L.south].map(p => new Set(p.map(([a, b]) => a*1024 + b))));

// One slide or step from tile c in direction d: where the player stands after it, or c. open: can it be entered, ice: does it slide on
function slide(c, d, open, ice){ let at = c; while (open(at + d)){ at += d; if (!ice(at)) break; } return at; }

// Every tile the player gets to on foot from the way in, sliding over what ice there is and jumping ledges the way they go, without the tiles
// 'shut'; null where some of it lets nobody back
function ground(f, L, jumps, shut = new Set()){
  const { w, cells } = f, ice = c => !!L.rink && cells[c][0] === L.rink.ice, open = c => cells[c] && cells[c][1] === 0 && cells[c][2] !== 1 && !shut.has(c), first = f.ways.out ?? f.ways.back, into = new Map([[first, []]]);
  for (const [c] of into) for (const e of [1, -1, w, -w]){ let j = jumps.get(c + e) === e ? c + 2*e : c + e; if (!open(j) || (cells[c][2] && cells[j][2] && cells[c][2] !== cells[j][2]) || ((cells[c][2] === 0 || cells[j][2] === 0) && Math.abs(e) === 1)) continue; if (ice(j)) j = slide(c, e, open, ice); if (!into.has(j)) into.set(j, []); into.get(j).push(c); }
  const home = new Set([first]); for (const c of home) for (const p of into.get(c)) home.add(p); return home.size === into.size ? home : null;
}

// Puts up to spec.rinks rinks on the floor f and lists them in f.rinks:[{ x, y, size, slides }]
function rinks(f, L, spec, seed){
  const { w, h, cells, jumps = new Map() } = f, r = rng(seed), int = (a, b) => a + Math.floor(r()*(b - a + 1)), DIR = [1, -1, w, -w], T = L.rink, legal = legalOf(L), ways = Object.values(f.ways), taken = new Set(f.clear || []), thin = new Set((f.thinIce ? f.thinIce.ice : []).map(([x, y]) => y*w + x));
  const near = (a, b, n) => Math.abs(a % w - b % w) <= n && Math.abs(Math.floor(a/w) - Math.floor(b/w)) <= n, open = c => cells[c] && cells[c][1] === 0;
  const plain = c => open(c) && cells[c][0] === L.low && cells[c][2] === 3 && !taken.has(c) && !ways.some(v => near(v, c, 1));
  // ice only where every neighbour is floor of this kind or solid: no ledge, stair, water or sand
  const icy = c => plain(c) && [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1].every(d => plain(c + d) || (cells[c + d] && cells[c + d][1] !== 0 && cells[c + d][2] === 0 && !jumps.has(c + d) && !L.rocks.includes(cells[c + d][0])));
  // the ground on foot, over ledges one way, along stairs and terraces, without the tiles 'shut'
  const steps = (from, shut) => { const d = new Map([[from, 0]]); for (const [c, n] of d) for (const e of DIR){ const j = jumps.get(c + e) === e ? c + 2*e : c + e; if (!open(j) || cells[j][2] === 1 || shut.has(j) || d.has(j)) continue; if (cells[c][2] && cells[j][2] && cells[c][2] !== cells[j][2]) continue; if ((cells[c][2] === 0 || cells[j][2] === 0) && Math.abs(e) === 1) continue; d.set(j, n + 1); } return d; };
  const out = [];
  for (let t = 0; t < BOXES && out.length < spec.rinks; t++){
    const bw = int(5, 13), bh = int(4, 10), x0 = int(2, w - bw - 3), y0 = int(2, h - bh - 3), S = new Set(); for (let y = y0; y < y0 + bh; y++) for (let x = x0; x < x0 + bw; x++) if (icy(y*w + x)) S.add(y*w + x);
    // floor with ice on more than one side has no edge tile: let the ice take it, or give way
    let calm = false; for (let k = 0; k < 12 && !calm; k++){ calm = true; for (const c of [...S]) for (const d of DIR){ const e = c + d; if (S.has(e) || !open(e)) continue; const sides = DIR.filter(i => S.has(e + i)); if (sides.length < 2) continue; calm = false; if (icy(e)) S.add(e); else for (const i of sides) S.delete(e + i); } }
    if (!calm || S.size < LEAST) continue;
    const one = new Set([S.values().next().value]); for (const c of one) for (const d of DIR) if (S.has(c + d)) one.add(c + d); if (one.size !== S.size) continue;
    // its mouths, by what joins them on foot without it
    const mouths = new Map(); for (const c of S) for (const d of DIR) if (!S.has(c + d) && open(c + d)) mouths.set(c + d, -d); if (mouths.size < 2) continue;
    const group = new Map(); let n = 0; for (const m of mouths.keys()) if (!group.has(m)){ const d = steps(m, S); for (const k of mouths.keys()) if (d.has(k) && !group.has(k)) group.set(k, n); n++; }
    if (n < 2 && t < BARS*BOXES) continue;
    let pairs; if (n > 1) pairs = (a, b) => group.get(a) !== group.get(b); else { const all = new Map([...mouths.keys()].map(m => [m, steps(m, S)])); pairs = (a, b) => (all.get(a).get(b) ?? 1e9) >= ROUND; if (![...mouths.keys()].some(a => [...mouths.keys()].some(b => pairs(a, b)))) continue; }
    const list = [...S].sort((a, b) => a - b); let best = null;
    for (let k = 0; k < LAYOUTS; k++){
      const rocks = new Map(), put = Math.round(S.size/int(6, 11)); for (let i = 0; i < put; i++){ const c = list[int(0, list.length - 1)]; if ([...mouths.keys()].some(m => m + mouths.get(m) === c)) continue; rocks.set(c, r() < 0.12 ? T.patch : T.rocks[int(0, T.rocks.length - 1)]); }
      const stands = c => (S.has(c) ? !(rocks.has(c) && rocks.get(c) !== T.patch) : mouths.has(c)), ice = c => S.has(c) && rocks.get(c) !== T.patch;
      // from every mouth, where slides lead; the graph of all stops
      const into = new Map(), from = m => { const d = new Map([[m, 0]]); for (const [c, v] of d){ if (v && mouths.has(c)) continue; for (const i of DIR){ if (!S.has(c + i)) { if (!mouths.has(c + i) || !S.has(c)) continue; } const e = slide(c, i, stands, ice); if (e === c) continue; if (!into.has(e)) into.set(e, new Set()); into.get(e).add(c); if (!d.has(e)) d.set(e, v + 1); } } return d; };
      const got = new Map([...mouths.keys()].map(m => [m, from(m)]));
      const home = new Set(mouths.keys()); for (const c of home) for (const p of into.get(c) || []) home.add(p); if ([...into.keys()].some(c => !home.has(c))) continue;            // a trap
      let least = Infinity, joined = true;
      if (n > 1){ const g = Array.from({ length:n }, () => new Set()); for (const [m, d] of got) for (const e of d.keys()) if (mouths.has(e)) g[group.get(m)].add(group.get(e)); for (let i = 0; i < n && joined; i++){ const s = new Set([i]); for (const a of s) for (const b of g[a]) s.add(b); joined = s.size === n; } }
      if (!joined) continue; let across = false; for (const [m, d] of got) for (const [e, v] of d) if (mouths.has(e) && e !== m && pairs(m, e)){ across = true; least = Math.min(least, v); }
      if (!across || least < SLIDES || (best && best.least >= least)) continue; best = { least, rocks };
    }
    if (!best) continue;
    // drawn: every pair one of Emerald's or approved
    const put = new Map(); for (const c of S) put.set(c, best.rocks.get(c) ?? T.ice); for (const [m, d] of mouths) put.set(m, T[d === 1 ? 'E' : d === -1 ? 'W' : d === w ? 'S' : 'N']);
    const id = c => put.get(c) ?? cells[c][0]; if (![...put.keys()].every(c => legal[0].has(id(c - 1)*1024 + id(c)) && legal[0].has(id(c)*1024 + id(c + 1)) && legal[1].has(id(c - w)*1024 + id(c)) && legal[1].has(id(c)*1024 + id(c + w)))){ if (spec.why) for (const c of put.keys()) for (const [k, a, b] of [[0, id(c - 1), id(c)], [0, id(c), id(c + 1)], [1, id(c - w), id(c)], [1, id(c), id(c + w)]]) if (!legal[k].has(a*1024 + b)) spec.why(`rink ${k ? 'south' : 'east'} ${a}/${b}`); continue; }
    const was = [...put.keys()].map(c => [c, cells[c]]), before = ground(f, L, jumps, thin);
    for (const [c, v] of put) cells[c] = T.rocks.includes(v) ? [v, 1, 0] : [v, 0, 3];
    const after = ground(f, L, jumps, thin); if (!before || !after || [...before].some(c => !put.has(c) && !after.has(c))){ for (const [c, v] of was) cells[c] = v; continue; }
    for (const c of put.keys()) for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) taken.add(c + j*w + i);
    const c = list[list.length >> 1]; out.push({ x:c % w, y:Math.floor(c/w), size:S.size, slides:best.least, ...(n > 1 ? {} : { round:true }) });
  }
  if (out.length) f.rinks = out;
  return f;
}

// Thin ice in the dead end cave.js keeps for it (f.thinRoom, [x0, y0, x1, y1]). Lists it in f.thinIce:{ x, y (its far end), box, ice:[...tiles], way:[...tiles, in, by the far end and out] }
function thinIce(f, L, seed){
  const { w, cells } = f, r = rng(seed), DIR = [1, -1, w, -w], open = c => cells[c] && cells[c][1] === 0, plain = c => open(c) && cells[c][0] === L.low && cells[c][2] === 3;
  for (const b of f.thinRoom ? [f.thinRoom] : []){
    const all = []; for (let y = b[1]; y <= b[3]; y++) for (let x = b[0]; x <= b[2]; x++) all.push(y*w + x); const is = new Set(all); if (all.some(c => !plain(c)) || all.length < THIN_LEAST) continue;
    const doors = all.filter(c => DIR.some(d => open(c + d) && !is.has(c + d))); if (!doors.length || Object.values(f.ways).some(v => is.has(v))) continue;
    // nothing but the room behind it: the rest hangs together without it
    const whole = ground(f, L, f.jumps || new Map()), without = ground(f, L, f.jumps || new Map(), is); if (!whole || !without || [...whole].some(c => !is.has(c) && !without.has(c))) continue;
    const dist = new Map(doors.map(c => [c, 0])); for (const [c, n] of dist) for (const d of DIR) if (is.has(c + d) && !dist.has(c + d)) dist.set(c + d, n + 1); const goal = [...dist].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0]; if (dist.get(goal) < (L.deep ?? 3)) continue;
    let best = null; for (let k = 0; k < 300; k++){ const share = CRACKED[0] + r()*(CRACKED[1] - CRACKED[0]), weak = new Set(all.filter(c => c !== goal && r() < share)), firm = new Set(all.filter(c => c !== goal && !weak.has(c)));
      const ins = doors.filter(c => firm.has(c)), ways = ins.flatMap((a, i) => ins.slice(i + 1).map(z => [a, z])).reduce((got, [a, z]) => got || loops(firm, w, a, z, goal), null);
      if (ways && (!best || weak.size > best.weak.size)) best = { weak, ways }; }
    if (!best) continue;
    const legal = legalOf(L), id = c => (is.has(c) && c !== goal ? (best.weak.has(c) ? L.thin[1] : L.thin[0]) : cells[c][0]); if (!all.every(c => legal[0].has(id(c - 1)*1024 + id(c)) && legal[0].has(id(c)*1024 + id(c + 1)) && legal[1].has(id(c - w)*1024 + id(c)) && legal[1].has(id(c)*1024 + id(c + w)))) continue;
    const ice = all.filter(c => c !== goal), ids = new Map(ice.map(c => [c, id(c)])); for (const [c, v] of ids) cells[c] = [v, 0, 3];
    f.thinIce = { x:goal % w, y:Math.floor(goal/w), box:b, ice:ice.map(c => [c % w, Math.floor(c/w)]), way:best.ways.map(c => [c % w, Math.floor(c/w)]) }; return f;
  }
  return null;
}
// In at tile a, out at z, by the goal, no tile twice: the tiles of it, or null. Two ways from the goal that share no tile, one to a and one to z (a flow of two)
function loops(on, w, a, z, goal){
  const START = -1, END = -2, cap = new Map(), adj = new Map(), key = (u, v) => `${u}>${v}`, link = (u, v) => { cap.set(key(u, v), 1); if (!cap.has(key(v, u))) cap.set(key(v, u), 0); for (const [p, q] of [[u, v], [v, u]]) adj.set(p, (adj.get(p) || new Set()).add(q)); };
  for (const c of on){ link(2*c, 2*c + 1); for (const d of [1, -1, w, -w]){ if (on.has(c + d)) link(2*c + 1, 2*(c + d)); if (c + d === goal) link(START, 2*c); } }
  for (const c of [a, z]) link(2*c + 1, END);
  for (let k = 0; k < 2; k++){ const from = new Map([[START, null]]); for (const [u] of from) for (const v of adj.get(u) || []) if (!from.has(v) && cap.get(key(u, v)) > 0) from.set(v, u);
    if (!from.has(END)) return null; for (let v = END, u; (u = from.get(v)) !== null; v = u){ cap.set(key(u, v), cap.get(key(u, v)) - 1); cap.set(key(v, u), cap.get(key(v, u)) + 1); } }
  const flows = (u, v) => cap.get(key(u, v)) === 0 && cap.get(key(v, u)) === 1, trail = s => { const out = []; for (let v = s; v !== END;){ if (v % 2 === 0) out.push(v/2); v = [...adj.get(v)].find(t => t !== START && flows(v, t) && (v % 2 === 0 ? t === v + 1 : t === END || t % 2 === 0)); } return out; };
  const both = [...adj.get(START)].filter(v => flows(START, v)).map(trail);
  return [...both[0].reverse(), goal, ...both[1]];
}

const api = { rinks, thinIce, slide, loops };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldIce = api;
})(typeof self !== 'undefined' ? self : this);
