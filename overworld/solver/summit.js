// D4: the open top of a mountain. Owner, 2026-12-23: some mountains should "have an additional top floor that is an outdoor peak",
// and peaks should have "more variety" and "feel organic". Drawn after the peaks of both games:
//
//   Mt. Pyre       terraces of grass one behind the other against the sky, cliffs several steps high, pockets off to the side
//   Mt. Ember      fronts that step every tile or four, never two terraces alike, and a small top
//   Mt. Chimney    a wide top, the ground falling away in uneven steps on both sides
//   Jagged Pass    one-way ledges, lone rocks, tall grass in odd patches
//   Sevault Canyon outcrops in the way, and a cave mouth in the cliff itself
//
// A peak is a stack of levels, each lying inside the one below it: terraces of grass, and between and around them bare rock, a level for
// each step of a cliff. The way up through the mountain comes out of a cave mouth on the lowest terrace; stairs lead from terrace to
// terrace, and the last one is the peak. Only neighbour pairs Emerald shows; a draw that needs another is drawn anew.
(function (root){
'use strict';

const DRAWS = 1500, SIDE = 8, ABOVE = 7, BELOW = 7;           // rock or sky kept round the ground, more than a screen shows
// how many terraces, how wide the top is, how far each terrace reaches past the one above on either side, how deep it is, how high the
// cliffs are, how often there is a small lake. Claude's starting values
const STYLES = {
  steps:   { tiers:[3, 4], top:[8, 12], side:[3, 8],  deep:[4, 7],  cliff:[1, 3], outcrops:[2, 4], ledges:[0, 1], tarn:0 },
  meadow:  { tiers:[2, 2], top:[16, 24], side:[3, 9], deep:[8, 11], cliff:[1, 2], outcrops:[4, 7], ledges:[1, 3], tarn:0.7 },
  spire:   { tiers:[2, 3], top:[6, 9],  side:[6, 12], deep:[7, 10], cliff:[3, 5], outcrops:[3, 6], ledges:[0, 2], tarn:0.3 },
  lopsided:{ tiers:[3, 3], top:[8, 13], side:[3, 15], deep:[5, 8],  cliff:[1, 4], outcrops:[3, 5], ledges:[1, 2], tarn:0.3 },
};

function rng(seed){ let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; }

// L: rules-cave.json's peak. { w, h, cells:[metatile, collision, elevation], ways:{ back:the cave mouth, end:the highest ground }, style, lakes, ledges } or null
function summit(L, seed, style = null){
  const legal = L.legal || (L.legal = [L.east, L.south].map(p => new Set(p.map(([a, b]) => a*1024 + b)))), names = Object.keys(STYLES), name = style || names[Math.floor(rng(seed ^ 0x5EA7)()*names.length)];
  for (let n = 0; n < DRAWS; n++){ const s = draw(L, STYLES[name], rng((seed + n*7919) >>> 0), legal); if (s){ s.draws = n + 1; s.style = name; return s; } }
  return null;
}

function draw(L, spec, r, legal){
  const no = why => { if (L.why) L.why(why); return null; }, int = (a, b) => a + Math.floor(r()*(b - a + 1)), F = L.face;
  // ---- the levels, highest first: { x0, x1, top, B: x → its last row, grass }
  // a front: runs of two to five tiles, each a step or two up or down from the one beside it, bending back towards both ends
  // no nose of a front a single tile wide
  const stout = B => { for (let on = true, t = 0; on && t < 40; t++){ on = false; for (const [x, y] of B){ const a = B.has(x - 1) ? B.get(x - 1) : -1, b = B.has(x + 1) ? B.get(x + 1) : -1; if (y > a && y > b){ B.set(a > b ? x - 1 : x + 1, y); on = true; } } } return B; };
  const front = (x0, x1, foot, bend, least) => { const B = new Map(), mid = x0 + (x1 - x0)*(0.3 + 0.4*r()), half = Math.max(mid - x0, x1 - mid); let x = x0, was = null;
    while (x <= x1){ const run = Math.min(x1 - x + 1, x < mid && x + 5 >= mid ? 5 : int(2, 5)), want = foot - bend*Math.pow(Math.abs(x + run/2 - mid)/half, 2) + 3*r() - 1.5; let y = Math.round(want); if (was !== null) y = Math.max(was - 3, Math.min(was + 3, y));
      const len = x1 - x + 1 - run === 1 ? run + 1 : run; for (let i = 0; i < len; i++, x++) B.set(x, Math.max(y, least(x))); was = y; }
    return stout(B); };
  // a step of rock round a level: a tile further out on both sides and in front, here and there further.
  const ring = (g, loose) => { const at = x => Math.max(...[x - 1, x, x + 1].map(i => (g.B.has(i) ? g.B.get(i) : -1))), B = new Map(); let add = 0, run = 0;
    for (let x = g.x0 - 1; x <= g.x1 + 1; x++){ if (loose && run-- <= 0){ add = int(0, 2); run = int(2, 6); } B.set(x, at(x) + 1 + add); } return { x0:g.x0 - 1, x1:g.x1 + 1, top:g.top + 1, B:stout(B), grass:false }; };
  const tiers = int(...spec.tiers), levels = [], wide = int(...spec.top); let g = { x0:0, x1:wide - 1, top:0, grass:true };
  g.B = front(0, wide - 1, int(...spec.deep) - 1, int(0, 2), () => 3); levels.push(g);
  for (let k = 1; k < tiers; k++){
    for (let n = int(...spec.cliff); n > 1; n--) levels.push(g = ring(g, false));
    const a = int(...spec.side), b = int(...spec.side), up = g, x0 = g.x0 - a, x1 = g.x1 + b, low = Math.max(...g.B.values()), foot = low + int(...spec.deep) + (k === tiers - 1 ? 3 : 0);
    g = { x0, x1, top:g.top + 1, grass:true }; g.B = front(x0, x1, foot, int(2, 11), x => (up.B.has(x) ? up.B.get(x) + 2 : 0) || g.top + 3); levels.push(g);
  }
  const west = g.x0 - SIDE, low = Math.max(...g.B.values()) + BELOW, east = g.x1 + SIDE;
  for (let n = 0; n < 60 && (g.x0 > west - 2 || g.x1 < east + 2 || Math.min(...[...g.B].filter(([x]) => x >= west - 2 && x <= east + 2).map(([, y]) => y)) < low + 2); n++) levels.push(g = ring(g, true));

  const w = east - west + 1, h = low + ABOVE + 1, SKY = levels.length, P = w + 4, wideLev = new Int16Array(P*(h + 4)).fill(SKY), lev = new Int16Array(w*h);          // with two tiles more on every side
  for (let n = SKY - 1; n >= 0; n--){ const { x0, x1, top, B } = levels[n]; for (let x = Math.max(x0, west - 2); x <= Math.min(x1, east + 2); x++) for (let y = top; y <= Math.min(B.get(x), low + 2); y++) wideLev[(y + ABOVE + 2)*P + x - west + 2] = n; }
  const L0 = (x, y) => wideLev[(y + 2)*P + x + 2], grassy = n => n < SKY && levels[n].grass;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) lev[y*w + x] = L0(x, y);
  if ((w + 15)*(h + 14) > 10240) return no('too big');

  // ---- outcrops: lone rocks standing on a terrace, clear of its edges and of each other
  const lump = new Map(), clear = (x0, y0, bw, bh, pad) => { const n = L0(x0, y0); if (!grassy(n)) return false; for (let y = y0 - pad; y < y0 + bh + pad; y++) for (let x = x0 - pad; x < x0 + bw + pad; x++) if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1 || L0(x, y) !== n || lump.has(y*w + x)) return false; return true; };
  const find = (bw, bh, pad, ok = () => true) => { const s = []; for (let y = 1; y < h - bh; y++) for (let x = 1; x < w - bw; x++) if (clear(x, y, bw, bh, pad) && ok(x, y)) s.push([x, y]); return s.length ? s[int(0, s.length - 1)] : null; };
  const isLast = n => grassy(n) && !levels.slice(n + 1).some(l => l.grass);
  // the cave mouth: in the cliff above the lowest terrace where one is three steps high, else in a mound of its own
  const id = new Array(w*h).fill(0), M = L.mound; let door = null;
  const mouths = []; for (let y = 3; y < h - 2; y++) for (let x = 2; x < w - 2; x++) if (isLast(L0(x, y + 1)) && [-1, 0, 1].every(i => L0(x + i, y + 1) === L0(x, y + 1) && L0(x + i, y + 2) === L0(x, y + 1) && [0, 1].every(j => { const n = L0(x + i, y - j); return n < SKY && !levels[n].grass && n === L0(x, y + 1) - 1 - j; }) && L0(x + i, y - 2) < L0(x, y - 1))) mouths.push([x, y]);
  if (mouths.length && r() < 0.6){ const [x, y] = mouths[int(0, mouths.length - 1)]; door = y*w + x; id[door] = L.mound[L.door[1]][L.door[0]]; id[door - w] = L.lintel; }
  else { const at = find(M[0].length, M.length + 1, 1, (x, y) => isLast(L0(x, y)) && L0(x, y - 2) === L0(x, y)); if (!at) return no('no room for a cave mouth'); const [mx, my] = at;
    M.forEach((row, j) => row.forEach((v, i) => { const c = (my + j)*w + mx + i; lump.set(c, 'mound'); if (v !== L.grass) id[c] = v; else lump.set(c, 'gap'); })); door = (my + L.door[1])*w + mx + L.door[0]; }
  if (id[door + w]) return no('a shut cave mouth'); lump.set(door + w, 'gap');
  // stairs, one or two tiles wide, down every cliff between two terraces; now and then a second flight
  const stairs = new Map();
  for (let n = 0; n < SKY; n++) if (grassy(n) && !isLast(n)){
    let m = n + 1; while (!levels[m].grass) m++; const tall = m - n, spots = [], bw = int(1, 2);
    for (let y = 1; y < h - tall - 2; y++) for (let x = 2; x < w - 3 - bw; x++) if ([-1, ...Array(bw + 1).keys()].every(i => L0(x + i, y) === n && L0(x + i, y - 1) === n && !lump.has(y*w + x + i) && Array.from({ length:tall }, (_, j) => L0(x + i, y + 1 + j)).every((v, j) => v === n + 1 + j) && !lump.has((y + tall)*w + x + i) && !id[(y + tall - 1)*w + x + i])) spots.push([x, y]);
    if (!spots.length) return no('nowhere for stairs');
    for (let k = r() < 0.25 ? 2 : 1; k > 0; k--){ const [x, y] = spots[int(0, spots.length - 1)]; if ([...stairs.keys()].some(c => Math.abs(c % w - x) < 5 && Math.abs(Math.floor(c/w) - y) < tall + 2)) continue;
      for (let j = 0; j < tall; j++) for (let i = 0; i < bw; i++) stairs.set((y + j)*w + x + i, L.stairs[Math.min(i, 1)]); for (let i = 0; i < bw; i++){ lump.set((y - 1)*w + x + i, 'gap'); lump.set((y + tall)*w + x + i, 'gap'); } }
  }
  // a small lake, its corners cut
  const lakes = [];
  if (r() < spec.tarn){ const bw = int(6, 9), bh = int(3, 5), at = find(bw, bh, 2); if (at){ const [x0, y0] = at, cut = [int(0, 1), bw > 7 ? int(0, 1) : 0], T = L.tarn, own = [];
    const is = (x, y) => x >= x0 && x < x0 + bw && y >= y0 && y < y0 + bh && !(y < y0 + 1 && (x < x0 + 2*cut[0] || x >= x0 + bw - 2*cut[1]));
    for (let y = y0; y < y0 + bh; y++) for (let x = x0; x < x0 + bw; x++) if (is(x, y)){ const N = !is(x, y - 1), W = !is(x - 1, y), E = !is(x + 1, y), k = N ? (W ? 'NW' : E ? 'NE' : 'N') : W ? 'W' : E ? 'E' : !is(x - 1, y - 1) ? 'inNW' : !is(x + 1, y - 1) ? 'inNE' : 'fill'; id[y*w + x] = T[k]; lump.set(y*w + x, 'water'); own.push([x, y]); }
    for (let x = x0; x < x0 + bw; x++){ id[(y0 + bh)*w + x] = F.rim; lump.set((y0 + bh)*w + x, 'gap'); }
    const x = x0 + (bw >> 1), y = y0 + bh - 1; lakes.push({ x, y, from:[x, y + 1], own }); } }
  for (let k = int(...spec.outcrops); k > 0; k--){ const bw = int(2, 5), bh = int(2, 3), at = find(bw, bh, 1, (x, y) => L0(x, y - 2) === L0(x, y)); if (!at) continue; const [x0, y0] = at;
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++){ const row = y === 0 ? ['NW', 'N', 'NE'] : y === bh - 1 ? ['SW', 'S', 'SE'] : ['W', null, 'E'], p = row[x === 0 ? 0 : x === bw - 1 ? 2 : 1]; id[(y0 + y)*w + x0 + x] = p ? F[p] : L.rock; lump.set((y0 + y)*w + x0 + x, 'rock'); } }
  // one-way ledges, run by run
  const ledges = [];
  for (let k = int(...spec.ledges); k > 0; k--){ const bw = int(4, 7), at = find(bw, 1, 2); if (!at) continue; const [x0, y0] = at; for (let i = 0; i < bw; i++){ id[y0*w + x0 + i] = L.ledge[i === 0 ? 0 : i === bw - 1 ? 2 : 1]; lump.set(y0*w + x0 + i, 'ledge'); } ledges.push({ dir:'S', x:x0 + (bw >> 1), y:y0 }); }

  // ---- the tiles, by which neighbours lie lower
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){
    const c = y*w + x, n = lev[c]; if (id[c]) continue; if (stairs.has(c)){ id[c] = stairs.get(c); continue; }
    if (n === SKY){ id[c] = L.sky; continue; }
    const o = (i, j) => L0(x + i, y + j) > n, N = o(0, -1), S = o(0, 1), W = o(-1, 0), E = o(1, 0); if ((N && S) || (W && E)) return no('too thin');
    const side = W ? 'W' : E ? 'E' : '', top = levels[n].grass ? L.grass : L.rock, below = grassy(S ? L0(x, y + 1) : W ? L0(x - 1, y) : L0(x + 1, y)); let v;
    if (S){ const cliff = L0(x, y - 1) < n && !stairs.has(c - w), one = [`up${side ? 'S' + side : 'S'}`, `S${side}`];
      v = side ? F[below ? one[1] : one[0]] : cliff ? (below ? F.foot : F.wall) : below ? F.S : F.upS; }
    else if (N){ const sky = L0(x, y - 1) === SKY, rim = L0(x - 2, y) > n ? F.rimW : L0(x + 2, y) > n ? F.rimE : F.rim; v = side ? (sky ? F[`skyN${side}`] : F[`N${side}`]) : levels[n].grass ? rim : sky ? F.edge : F.N; }
    else if (side) v = F[below ? side : `up${side}`];
    else v = o(-1, 1) ? F.inSW : o(1, 1) ? F.inSE : top;
    id[c] = v;
  }
  const walk = c => stairs.has(c) || c === door || (grassy(lev[c]) && [L.grass, L.tall, L.flower].includes(id[c])) || (lump.get(c) === 'gap' && id[c] === F.rim);
  // tall grass, for the Pokémon that live up here, in uneven patches, and a few flowers
  const plain = c => id[c] === L.grass && !lump.has(c) && [1, -1, w, -w].every(d => id[c + d] === L.grass || id[c + d] === L.tall);
  for (let k = int(4, 8); k > 0; k--){ const seedAt = find(2, 2, 1); if (!seedAt) break; const patch = new Set([seedAt[1]*w + seedAt[0]]), n = lev[[...patch][0]], size = int(6, 22);
    for (let t = 0; t < 200 && patch.size < size; t++){ const a = [...patch], c = a[int(0, a.length - 1)] + [1, -1, 1, -1, w, -w][int(0, 5)]; if (lev[c] === n && plain(c)) patch.add(c); }
    for (const c of patch) if (plain(c)) id[c] = L.tall; }
  for (let k = int(0, 6); k > 0; k--){ const at = find(1, 1, 1); if (at && plain(at[1]*w + at[0])) id[at[1]*w + at[0]] = L.flower; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){ const c = y*w + x; if (x < w - 1 && !legal[0].has(id[c]*1024 + id[c + 1])) return no(`E ${id[c]} ${id[c + 1]}`); if (y < h - 1 && !legal[1].has(id[c]*1024 + id[c + w])) return no(`S ${id[c]} ${id[c + w]}`); }
  // all of it reached on foot from the cave mouth, and home again, without a ledge
  const seen = new Set([door + w]); for (const c of seen) for (const d of [1, -1, w, -w]) if (walk(c + d) && !seen.has(c + d) && (d === w || d === -w || (!stairs.has(c) && !stairs.has(c + d)))) seen.add(c + d);
  const open = id.map((_, c) => c).filter(walk); if (open.some(c => c !== door && !seen.has(c))) return no('ground cut off');
  const peak = open.filter(c => lev[c] === 0 && id[c] === L.grass); if (!peak.length) return no('no top'); const mid = peak.reduce((s, c) => s + c % w, 0)/peak.length, end = peak.sort((p, q) => Math.floor(p/w) - Math.floor(q/w) || Math.abs(p % w - mid) - Math.abs(q % w - mid))[0];
  const cell = (v, c) => (c === door ? [v, 0, 0] : lump.get(c) === 'water' ? [v, 0, 1] : walk(c) ? [v, 0, 3] : [v, 1, 0]);
  return { w, h, cells:id.map(cell), ways:{ back:door, end }, tiers, ledges, lakes:lakes.map(({ x, y, from }) => ({ x, y, from })) };
}

const api = { summit, STYLES };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldSummit = api;
})(typeof self !== 'undefined' ? self : this);
