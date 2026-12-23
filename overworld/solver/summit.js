// D4: the open top of a mountain. Owner, 2026-12-23: some mountains should "have an additional top floor that is an outdoor peak".
// Drawn as Mt. Pyre's summit is: grass terraces of General cliff, one behind and above the other, bare rock falling away on both sides
// and to the south, and sky behind it all. The way up through the mountain comes out of a cave mouth on the lowest terrace; stairs lead
// from terrace to terrace, and the last one is the peak. Only neighbour pairs Emerald shows; a draw that needs another is drawn anew.
(function (root){
'use strict';

const DRAWS = 4000, SIDE = 8, ABOVE = 7, BELOW = 7;           // rock or sky kept round the ground, more than a screen shows

function rng(seed){ let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; }

// L: rules-cave.json's peak. { w, h, cells:[metatile, collision, elevation], ways:{ back:the cave mouth, end:the highest ground }, tiers } or null
function summit(L, seed){
  const legal = L.legal || (L.legal = [L.east, L.south].map(p => new Set(p.map(([a, b]) => a*1024 + b))));
  for (let n = 0; n < DRAWS; n++){ const s = draw(L, rng((seed + n*7919) >>> 0), legal); if (s){ s.draws = n + 1; return s; } }
  return null;
}

function draw(L, r, legal){
  const int = (a, b) => a + Math.floor(r()*(b - a + 1)), tiers = int(2, 3), grounds = [];
  // the terraces, highest first: each a box, wider and further down than the one above, its front stepping back at both ends. Each begins
  // one tile lower than the last, since Emerald's sky only ever meets a slope that widens with every tile
  let x0 = 0, x1 = int(8, 12), top = 0, foot = int(4, 6);
  const flat = (x0, x1, foot) => { const B = new Map(); for (let x = x0; x <= x1; x++) B.set(x, foot); return B; };
  for (let k = 0; k < tiers; k++){
    grounds.push({ x0, x1, top, B:flat(x0, x1, foot), grass:true });
    if (k < tiers - 1){ x0 -= int(4, 7); x1 += int(4, 7); top++; foot += k === tiers - 2 ? int(8, 10) : int(5, 7); }
  }
  // corners cut from the fronts, a step or two; the higher terraces keep theirs off the ones below
  for (const g of grounds) for (const d of [1, -1]) for (let k = int(0, 2), x = d > 0 ? g.x0 : g.x1; k > 0; k--) for (let run = int(1, 3); run > 0; run--, x += d) g.B.set(x, g.B.get(x) - k);
  // bare rock round them, a tile further out each time and lower on every side
  const rock = []; const low = foot + BELOW, west = x0 - SIDE, east = x1 + SIDE;
  for (let a = x0, b = x1, t = top, f = foot; a > west || b < east || f < low;){ a--; b++; t++; f += int(2, 3); const g = { x0:a, x1:b, top:t, B:new Map() }; for (let x = a; x <= b; x++) g.B.set(x, f - (x < a + 2 || x > b - 2 ? int(0, 1) : 0)); rock.push(g); }
  const all = [...grounds, ...rock], w = east - west + 1, h = low + ABOVE + 1, id = new Array(w*h).fill(L.sky), kind = new Array(w*h).fill('sky');
  const on = (g, x, y) => x >= g.x0 && x <= g.x1 && y >= g.top && y <= g.B.get(x), F = L.face;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++){
    const x = i + west, y = j - ABOVE, n = all.findIndex(g => on(g, x, y)); if (n < 0) continue;
    const g = all[n], c = j*w + i, o = (dx, dy) => !on(g, x + dx, y + dy), N = o(0, -1), S = o(0, 1), W = o(-1, 0), E = o(1, 0), side = W ? 'W' : E ? 'E' : null,
      below = S ? [0, 1] : W ? [-1, 0] : [1, 0], bare = !(all.find(g => on(g, x + below[0], y + below[1])) || {}).grass;
    if ((W && E) || (N && S)) return null;
    const p = S ? (side ? `S${side}` : 'S') : N && side ? `N${side}` : side || (o(-1, 1) ? 'inSW' : o(1, 1) ? 'inSE' : null);
    if (p){ id[c] = F[bare && F[`up${p}`] ? `up${p}` : p]; kind[c] = p; continue; }
    if (N){ const e = o(-2, 0) ? 'rimW' : o(2, 0) ? 'rimE' : 'rim'; id[c] = g.grass ? F[e] : F.edge; kind[c] = g.grass ? 'rim' : 'rock'; continue; }
    id[c] = g.grass ? L.grass : L.rock; kind[c] = g.grass ? n : 'rock';
  }
  // the cave mouth, in a mound on the lowest terrace, with grass all round
  const M = L.mound, mw = M[0].length, mh = M.length, last = tiers - 1, free = (x, y, bw, bh, n) => { for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) if (kind[(y + j)*w + x + i] !== n || id[(y + j)*w + x + i] !== L.grass) return false; return true; };
  const spots = (bw, bh, n) => { const out = []; for (let y = 1; y < h - bh; y++) for (let x = 1; x < w - bw; x++) if (kind[y*w + x] === n && free(x, y, bw, bh, n)) out.push([x, y]); return out; };
  const at = spots(mw + 2, mh + 3, last); if (!at.length) return null; const [mx, my] = at[int(0, at.length - 1)], door = (my + 1 + L.door[1])*w + mx + 1 + L.door[0];
  M.forEach((row, j) => row.forEach((v, i) => { const c = (my + 1 + j)*w + mx + 1 + i; id[c] = v; if (v !== L.grass) kind[c] = 'mound'; }));
  // stairs: one flight, one or two tiles wide, in every front but the lowest
  for (let n = 0; n < last; n++){
    const wide = int(1, 2), run = []; for (let c = 0; c < w*h; c++) if (kind[c] === 'S' && kind[c - w] === n && [-1, ...Array(wide + 1).keys()].every(i => kind[c + i] === 'S' && kind[c + i - w] === n && kind[c + i + w] === n + 1)) run.push(c);
    if (!run.length) return null; const c = run[int(0, run.length - 1)]; for (let i = 0; i < wide; i++){ id[c + i] = L.stairs[Math.min(i, 1)]; kind[c + i] = 'stairs'; }
  }
  // tall grass, for the Pokémon that live up here, clear of the stairs and the cave mouth
  for (let k = int(4, 7), t = 0; k > 0 && t < 60; t++){ const bw = int(3, 6), bh = int(2, 3), n = int(0, last), s = spots(bw + 2, bh + 2, n); if (!s.length) continue; const [x, y] = s[int(0, s.length - 1)];
    for (let j = 1; j <= bh; j++) for (let i = 1; i <= bw; i++) id[(y + j)*w + x + i] = L.tall; k--; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){ const c = y*w + x; if (x < w - 1 && !legal[0].has(id[c]*1024 + id[c + 1])) return L.why ? L.why(`E ${id[c]} ${id[c + 1]}`) : null; if (y < h - 1 && !legal[1].has(id[c]*1024 + id[c + w])) return L.why ? L.why(`S ${id[c]} ${id[c + w]}`) : null; }
  // all of it reached on foot from the cave mouth
  const walk = c => typeof kind[c] === 'number' || kind[c] === 'stairs', seen = new Set([door + w]); for (const c of seen) for (const d of [1, -1, w, -w]) if (walk(c + d) && !seen.has(c + d)) seen.add(c + d);
  const ground = id.map((_, c) => c).filter(walk); if (!walk(door + w) || ground.some(c => !seen.has(c))) return null;
  const peak = ground.filter(c => kind[c] === 0 && id[c] === L.grass), mid = peak.reduce((s, c) => s + c % w, 0)/peak.length, end = peak.sort((p, q) => ((p/w) | 0) - ((q/w) | 0) || Math.abs(p % w - mid) - Math.abs(q % w - mid))[0];
  return { w, h, cells:id.map((v, c) => (c === door ? [v, 0, 0] : walk(c) ? [v, 0, 3] : [v, 1, 0])), ways:{ back:door, end }, tiers };
}

const api = { summit };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldSummit = api;
})(typeof self !== 'undefined' ? self : this);
