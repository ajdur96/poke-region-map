// D4: the decks of a shipwreck, drawn the way the inside of the Abandoned Ship is. Only neighbour pairs Emerald shows there, or shows at the ends of
// its maps of it (rules-cave.json, 'wreck'). How big, how many of what: overworld/dungeonStyles.json. Browser-loadable (OverworldWreck).
//
//   sections  parts of a deck with nothing but black between them, each with corridors round blocks of cabins
//   cabins    behind the blocks' doors, below the deck on the same map; some have a second way out, by a door in their north wall (a notch in the
//             north side of a block) or through a hole into the cabin next to them. Only by such cabins does one get from section to section
//   locked    doors nobody opens yet; they say so
//   floods    sea water across a corner of a corridor or in a cabin
//   ways      out at the foot of the first deck; stairs join the decks
(function (root){
'use strict';

const DRAWS = 3000, CABIN = [9, 8], APART = 6;               // a cabin's size, and the rows of black between the deck and its cabins, more than the player sees

function rng(seed){ let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; }

// One deck: { w, h, cells:[metatile, collision, elevation] by tile, ways, doors:[{ at, from, key, to }], locked, lakes, steps } or null
function floor(L, style, k, seed){
  const legal = L.legal || (L.legal = [L.east, L.south].map(p => new Set(p.map(([a, b]) => a*1024 + b))));
  for (let n = 0; n < DRAWS; n++){ const f = draw(L, style, k, rng((seed + n*7919) >>> 0), legal); if (f){ f.draws = n + 1; return f; } }
  return null;
}

function draw(L, style, k, r, legal){
  const first = k === 0, last = k === style.floors.length - 1, int = (a, b) => a + Math.floor(r()*(b - a + 1)), pick = a => a[Math.floor(r()*a.length)], no = why => { if (style.why) style.why(why); return null; };
  const shuffled = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--){ const j = int(0, i); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  const [width, tall] = style.floors[k], B = L.block, C = L.cabin, [cw, ch] = CABIN, parts = [];
  // sections as wide as whole panels of a wall need
  { let left = width; const n = style.sections[k]; for (let i = 0; i < n; i++){ const most = left - (n - 1 - i)*12, w = i === n - 1 ? left : !i && !first ? 3*int(4, Math.min(6, Math.floor((most - 3)/3))) - 1 + 0 : int(11, Math.min(20, most - 1)); if (w < 11) return no('too narrow a section'); parts.push({ x0:width - left, w, up:i === 0 && !first, down:i === n - 1 && !last, mats:i === 0 && first }); left -= w + 1; } }
  if (parts[0].up && parts[0].w % 3 !== 2) return no('a first section of part of a panel');
  const cols = Math.floor(width/cw), rows = style.cabinRows, w = width, h = tall + APART + rows*(ch + 1) - 1, at = (x, y) => y*w + x;
  const id = new Uint16Array(w*h).fill(L.black), set = (x, y, m) => { id[at(x, y)] = m; }, ends = [];

  // corridors: the hull or stairs to the north, blocks of cabins in rows
  for (const [n, p] of parts.entries()){
    const X = x => p.x0 + x; let y;
    for (let j = 2; j < tall; j++) for (let x = 0; x < p.w; x++) set(X(x), j, x === 0 || j === 2 ? L.shade : L.floor);
    const face = (x0, y, m, cut) => { for (let q = 0; q < m; q++){ const x = X(x0 + 3*q); for (const j of [0, 1]){ set(x, y + j, q ? B.faceJoint[j][1] : B.face[j][0]); set(x + 1, y + j, B.door.locked[j]); set(x + 2, y + j, q === m - 1 && !cut ? B.face[j][1] : B.faceJoint[j][0]); } ends.push({ part:n, side:'S', x:x + 1, y:y + 1 }); }
      for (let i = 0; i < 3*m; i++) set(X(x0 + i), y + 2, B.under[i ? 1 : 0]); if (!cut) set(X(x0 + 3*m), y + 2, B.under[2]); };
    if (p.up){ for (const [j, row] of L.up.entries()) for (const i of [0, 1]) set(X(i), j, row[i]); for (let j = 0; j < 3; j++) for (let x = 2; x < p.w; x++) set(X(x), j, B.fill[x === 2 ? 0 : 1]); face(2, 3, (p.w - 2)/3, true); y = 7; }
    else { const beside = (a, b) => [0, 1].every(j => legal[0].has(L.hull[j][a]*1024 + L.hull[j][b])); let was = 0; for (let x = 0; x < p.w; x++){ const fits = x === 0 || x === p.w - 1 ? [0] : [0, 1, 2, 3].filter(a => beside(was, a) && (x < p.w - 2 || beside(a, 0))); if (!fits.length) return no('a hull that does not fit'); was = pick(fits); set(X(x), 0, L.hull[0][was]); set(X(x), 1, L.hull[1][was]); } y = 3; }
    if (p.down){ for (const j of [0, 1]) for (const i of [0, 1]) set(X(p.w - 2 + i), 2 + j, L.down[j][i]); }
    const flood = !p.mats && r() < style.floods[k] ? [int(3, Math.min(7, p.w - 5)), int(3, 5)] : null, foot = tall - 1 - (flood ? flood[1] : 0), lines = [];
    for (let top = y; top + 5 <= foot + 1;){ const room = foot + 1 - top, fill = room >= 12 ? int(1, Math.min(4, room - 11)) : Math.min(room - 4, int(2, 6)); if (fill < 1) break; lines.push([top, fill]); top += fill + 5; }
    if (!lines.length) return no('no room for a block');
    for (const [top, fill] of lines) for (let x = 2;;){ const most = Math.floor((p.w - 2 - x)/3); if (most < 1) break; const m = r() < 0.5 ? most : int(1, most), x0 = x, bottom = top + fill;
      for (let q = 0; q < m; q++){ const c = X(x0 + 3*q); set(c, top, q ? B.joint[1] : B.top[0]); set(c + 1, top, B.notch.locked); set(c + 2, top, q === m - 1 ? B.top[1] : B.joint[0]); ends.push({ part:n, side:'N', x:c + 1, y:top }); }
      for (let j = 1; j <= fill; j++) for (let i = 0; i < 3*m; i++) set(X(x0 + i), top + j, B.fill[i === 0 ? 0 : i === 3*m - 1 ? 2 : 1]);
      face(x0, bottom + 1, m, false); for (let j = top + 1; j <= bottom + 2; j++) set(X(x0 + 3*m), j, B.east); x = x0 + 3*m + 2; }
    if (flood){ const [fw, fh] = flood, W = L.water, right = r() < 0.5; for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) set(X(right ? p.w - fw + i : i), tall - fh + j, right ? (i ? (j ? W.fill : W.n) : j ? W.w : W.nw) : i < fw - 1 ? (j ? W.fill : W.n) : j ? W.e : W.ne); }
    if (p.mats) for (const i of [0, 1]) set(X(i), tall - 1, L.mat[i]);
    for (let j = 3; j < tall - 2; j++) for (const [x, plain, hole] of [[0, L.shade, L.holeW], [p.w - 1, L.floor, L.holeE]]) if (id[at(X(x), j)] === plain && id[at(X(x), j + 1)] === plain && id[at(X(x), j - 1)] === plain && r() < 0.12) set(X(x), j, hole);
  }

  // cabins: which stand where, what joins them, which doors lead in
  const taken = new Map(), cabins = [], doors = [], free = () => shuffled(Array.from({ length:cols*rows }, (_, i) => [i % cols, Math.floor(i/cols)]).filter(([a, b]) => !taken.has(a + b*cols))), stock = shuffled(ends);
  const cabin = ([a, b]) => { const c = { a, b, x0:a*cw + (a && a === cols - 1 ? w - cols*cw : 0), y0:tall + APART + b*(ch + 1) }; taken.set(a + b*cols, c); cabins.push(c); return c; };
  const enter = (c, e) => { const broken = r() < style.broken; stock.splice(stock.indexOf(e), 1); if (e.side === 'S'){ c.mat = true; for (const j of [0, 1]) set(e.x, e.y - 1 + j, (broken ? B.door.broken : B.door.open)[j]); c.south = e; } else { c.door = broken ? 'broken' : 'open'; set(e.x, e.y, B.notch.open); c.north = e; } };
  const end = (part, side) => stock.find(e => e.part === part && (!side || e.side === side));
  // two ends by one cabin, two beside each other or one above the other
  const join = (e1, e2) => { const list = free(), is = new Set(list.map(([a, b]) => a + b*cols)), has = (a, b) => a >= 0 && a < cols && b >= 0 && b < rows && is.has(a + b*cols);
    if (e1.side === 'S' && e2.side === 'S'){ const q = list.find(([a, b]) => has(a + 1, b) && (a + 2 < cols || w === cols*cw)); if (!q) return false; const c = cabin(q), d = cabin([q[0] + 1, q[1]]); c.linkE = true; d.linkW = true; enter(c, e1); enter(d, e2); return true; }
    if (e1.side === e2.side) return false; const [n, s] = e1.side === 'N' ? [e1, e2] : [e2, e1];
    if (r() < 0.6){ const q = list.find(([a, b]) => has(a, b + 1)); if (q){ const c = cabin(q), d = cabin([q[0], q[1] + 1]); c.below = true; d.above = true; enter(c, n); enter(d, s); return true; } }
    if (!list.length) return false; const c = cabin(list[0]); enter(c, n); enter(c, s); return true; };
  for (let i = 0; i + 1 < parts.length; i++){ const a = end(i), b = a && (end(i + 1, a.side === 'N' ? 'S' : pick(['N', 'S'])) || end(i + 1)); if (!a || !b || !join(a, b)) return no('sections that nothing joins'); }
  for (let t = int(...style.rounds); t > 0; t--){ const p = int(0, parts.length - 1), a = end(p), b = a && stock.find(e => e !== a && e.part === p && (e.side !== a.side || e.side === 'S')); if (a && b) join(a, b); }
  for (const q of free()){ const e = stock[0]; if (!e) break; if (r() < style.empty) continue; enter(cabin(q), e); }

  // what is in them
  const legalAt = (x, y) => { const v = id[at(x, y)]; return (x === 0 || legal[0].has(id[at(x - 1, y)]*1024 + v)) && (x === w - 1 || legal[0].has(v*1024 + id[at(x + 1, y)])) && (y === 0 || legal[1].has(id[at(x, y - 1)]*1024 + v)) && (y === h - 1 || legal[1].has(v*1024 + id[at(x, y + 1)])); };
  const stamp = (x, y, m) => m.forEach((row, j) => row.forEach((v, i) => set(x + i, y + j, v)));
  for (const c of cabins){ const { x0, y0 } = c;
    for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) set(x0 + i, y0 + j, j < 2 ? C.wall[j][i === 0 ? 0 : i === cw - 1 ? 2 : 1] : i === 0 ? C.wall[1][0] : i === cw - 1 ? C.wall[1][2] : j === 2 ? (i === 1 ? C.nw : C.n) : i === 1 ? C.w : C.floor);
    const pool = !c.mat && !c.below && r() < style.pools[k], bedW = !c.above && r() < style.beds, bedE = !c.linkE && r() < style.beds;
    if (bedW){ stamp(x0 + 1, y0, C.bedW); } if (bedE) stamp(x0 + 5, y0, C.bedE);
    if (c.door){ stamp(x0 + 3, y0, C.door[c.door]); if (bedW) for (const j of [0, 1]) set(x0 + 2, y0 + j, C.bedWDoor[j]); if (bedE) for (const j of [0, 1]) set(x0 + 6, y0 + j, C.bedEDoor[j]); }
    if (c.above){ for (const j of [-1, 0, 1]) set(x0 + 4, y0 + j, C.passage); set(x0 + 4, y0 + 2, C.inner); }
    if (c.linkE) C.linkE.forEach((m, j) => set(x0 + cw - 1, y0 + 2 + j, m));
    if (c.linkW){ C.linkW.forEach((m, j) => set(x0, y0 + 2 + j, m)); if (bedW){ set(x0 + 1, y0 + 4, C.n); set(x0 + 3, y0 + 4, C.bedInner); } else set(x0 + 1, y0 + 4, C.inner); }
    if (c.mat) for (const i of [0, 1]) set(x0 + 4 + i, y0 + ch - 1, C.mat[i]);
    if (pool) for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++){ const W = L.water; set(x0 + 2 + i, y0 + 5 + j, i === 0 ? (j ? W.w : W.nw) : i === 4 ? (j ? W.e : W.ne) : j ? W.fill : W.n); }
    // loose things, where they stand as Emerald has them and leave every way open
    const put = (i, j, m) => { const was = m.flatMap((row, b) => row.map((_, a) => id[at(x0 + i + a, y0 + j + b)])), all = m.flatMap((row, b) => row.map((_, a) => [x0 + i + a, y0 + j + b])); if (was.some(v => v !== C.floor)) return false; stamp(x0 + i, y0 + j, m); if (all.every(([x, y]) => legalAt(x, y))) return true; all.forEach(([x, y], n) => set(x, y, was[n])); return false; };
    const clear = (i, j) => (i === 4 && (j < 5 || c.below || c.mat)) || (i === 5 && c.mat) || (j === 4 && (c.linkE || c.linkW)) || (j === 5 && c.mat && (c.linkE || c.linkW));
    if (!pool && r() < style.tables) for (let t = 0; t < 8; t++){ const i = int(2, 6), j = int(3, 6); if ([[0, 0], [1, 0], [0, 1], [1, 1]].some(([a, b]) => clear(i + a, j + b))) continue; if (put(i, j, C.table)) break; }
    for (let t = int(...style.chairs), n = 0; t > 0 && n < 30; n++){ const i = int(2, 7), j = int(3, 7); if (!clear(i, j) && put(i, j, [[pick(C.small)]])) t--; }
    for (const [i, plain, hole] of [[1, C.w, C.holeW], [cw - 2, C.floor, C.holeE]]) if (r() < 0.4){ const j = int(3, 6); if (id[at(x0 + i, y0 + j)] === plain){ set(x0 + i, y0 + j, hole); if (!legalAt(x0 + i, y0 + j)) set(x0 + i, y0 + j, plain); } }
    const mat = [x0 + 4, y0 + ch - 1], below = [x0 + 4, y0 + 2];
    if (c.south){ const e = c.south, out = [e.x, e.y + 1]; doors.push({ at:[e.x, e.y], from:out, key:'U', to:mat }, { at:mat, from:mat, key:'D', to:out }, { at:[mat[0] + 1, mat[1]], from:[mat[0] + 1, mat[1]], key:'D', to:out }); }
    if (c.north){ const e = c.north, on = [e.x, e.y]; doors.push({ at:on, from:on, key:'D', to:below }, { at:[x0 + 4, y0 + 1], from:below, key:'U', to:on }); }
  }

  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){ const a = id[at(x, y)]; if (x < w - 1 && !legal[0].has(a*1024 + id[at(x + 1, y)])) return no(`${a} beside ${id[at(x + 1, y)]}`); if (y < h - 1 && !legal[1].has(a*1024 + id[at(x, y + 1)])) return no(`${a} over ${id[at(x, y + 1)]}`); }
  // what is open, and how
  const cells = Array.from(id, m => [m, ...L.cells[m]]);
  const ways = {}, lead = parts[0], tail = parts[parts.length - 1]; if (first) ways.out = at(lead.x0, tall - 1); else ways.back = at(lead.x0, 2); if (!last) ways.on = at(tail.x0 + tail.w - 2, 2);
  const go = new Map(); for (const d of doors){ const c = at(...d.from); go.set(c, [...(go.get(c) || []), at(...d.to)]); }
  const start = ways.out ?? ways.back, dist = new Map([[start, 0]]), land = c => cells[c] && cells[c][1] === 0 && cells[c][2] !== 1, blocked = (c, n) => (n === c - w && id[c] === L.down[1][1]);
  for (const [c, n] of dist) for (const e of [c % w ? c - 1 : -1, c % w < w - 1 ? c + 1 : -1, c - w, c + w, ...(go.get(c) || [])]) if (land(e) && !blocked(c, e) && !dist.has(e)) dist.set(e, n + 1);
  if (cells.some((v, c) => land(c) && !dist.has(c))) return no('ground cut off');
  const lakes = []; const seen = new Set(); cells.forEach((v, c) => { if (v[2] !== 1 || seen.has(c)) return; const pool = [c]; seen.add(c); for (const q of pool) for (const e of [q % w ? q - 1 : -1, (q + 1) % w ? q + 1 : -1, q - w, q + w]) if (cells[e] && cells[e][2] === 1 && !seen.has(e)){ seen.add(e); pool.push(e); }
    const shore = pool.flatMap(q => [[q, q % w ? q - 1 : -1, 1], [q, (q + 1) % w ? q + 1 : -1, -1], [q, q - w, w]].filter(([, b, d]) => land(b) && cells[b][2] === 3 && cells[q + d] && cells[q + d][2] === 1)); if (shore.length){ const [q, b] = pick(shore); lakes.push({ x:q % w, y:(q/w) | 0, from:[b % w, (b/w) | 0] }); } else lakes.push(null); });
  if (lakes.includes(null)) return no('water with no shore');
  if (last){ const far = [...dist].filter(([c]) => id[c] === C.floor || id[c] === L.floor).sort((a, b) => b[1] - a[1])[0]; ways.end = far[0]; }
  const steps = dist.get(ways.on ?? ways.end); if (steps < style.ladderSteps[k]) return no('the way on too near');
  const locked = []; ends.forEach(e => { if (e.side === 'S' && id[at(e.x, e.y)] === B.door.locked[1]) locked.push([e.x, e.y]); if (e.side === 'N' && id[at(e.x, e.y)] === B.notch.locked) locked.push([e.x, e.y + 1]); });
  return { w, h, cells, ways, bridges:[], lakes, ledges:[], doors, locked, sections:parts.length, cabins:cabins.length, steps };
}

function floors(L, style, seed){ const out = style.floors.map((_, k) => floor(L, style, k, (seed + k*1009) >>> 0)); return out.every(Boolean) ? out : null; }

const api = { floors };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldWreck = api;
})(typeof self !== 'undefined' ? self : this);
