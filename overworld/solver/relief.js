// O8a relief: every region rises somewhere (owner, 2026-12-22: "at least a minimum change in elevation for every region").
//
//   hills    raised rock with stairs up to it, Emerald's General cliff as on Routes 116 and 123, one tier or two. The top is
//            walked on. They stand clear of the route like a landmark's look (landmark.js), and a trail runs to the stairs
//   ledges   the one-way steps of Routes 101 and 102, set in open ground the player can also walk round
//   where    the squares whose real ground rises most come first, and the hill stands by the highest ground in its square
//
// How many (Claude's starting values) comes from Emerald's 17 land routes cut into 42 pieces of a square's size: 38% have
// stairs, 50% have ledges. A square without room passes its turn to the next; the gate holds a region to MIN_HILLS.
(function (root){
'use strict';

const Landmark = typeof module !== 'undefined' && module.exports ? require('./landmark.js') : root.OverworldLandmark;
const Open = typeof module !== 'undefined' && module.exports ? require('./open.js') : root.OverworldOpen;
const HILLS = 0.38, LEDGES = 0.5;               // share of a region's squares, towns left out
const MIN_HILLS = 0.2;                          // what the gate asks for at the least; one hill in the smallest region
const SIZES = [[15, 11, 2], [13, 10, 2], [11, 9, 2], [14, 8, 1], [9, 8, 2], [11, 7, 1], [9, 6, 1], [7, 5, 1], [5, 4, 1]];      // wide, tall, tiers
const ROOM = 4;                                 // tiles kept clear of a hill's open ring along the square's edge, for the trees there
const DRAWS = 40;                               // shapes drawn per size until one holds together

function hash(...vals){
  let h = 0x811c9dc5;
  for (const v of vals){ h = Math.imul(h ^ (v | 0), 0x01000193); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; }
  return h >>> 0;
}
const least = n => Math.max(1, Math.floor(MIN_HILLS*n));

// A hill as a look: { w, h, cells:[state or null], door:[x, y] of its stairs, top:[x, y] on its highest ground, wide, tiers }, or null when this seed gives none.
// Each tier is a rectangle with steps cut from its corners; the second rises from the back of the first, a row further back,
// over its whole width or part of it. T: rules.relief; legal(d, a, b): may b stand east (0) or south (1) of a; grass: around it.
function hill(T, w, h, tiers, seed, legal, grass){
  const roll = (k, n) => hash(seed, k) % n, tier = (x0, y0, x1, y1, k, sides) => {
    const M = new Set(); for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) M.add(y*w + x);
    for (const c of sides) if (roll(k + c, 3)){                            // 0, 1: far corners, 2, 3: near ones; one or two steps
      for (let n = 1 + roll(k + c + 4, 2), dx = 0, dy = 0; n > 0; n--){ dx += 1 + roll(k + c + 8*n, 3); dy++;
        for (let y = 0; y < dy; y++) for (let x = 0; x < dx; x++) M.delete((c < 2 ? y0 + y : y1 - 1 - y)*w + (c % 2 ? x1 - 1 - x : x0 + x)); dx = Math.min(dx, 3); } }
    return M;
  };
  const wall = tiers === 2 ? h - 4 - roll(5, h > 8 ? 2 : 1) : 0, part = tiers === 2 && w > 9 ? roll(12, 3) : 0, cut = part ? 3 + roll(13, 2) : 0;
  const low = tier(0, tiers - 1, w, h, 20, tiers === 2 ? [2, 3] : [0, 1, 2, 3]), high = tiers === 2 ? tier(1 + (part === 1 ? cut : 0), 0, w - 1 - (part === 2 ? cut : 0), wall + 1, 60, [2, 3]) : new Set();
  const out = new Array(w*h).fill(null), on = (M, x, y) => x >= 0 && y >= 0 && x < w && y < h && M.has(y*w + x);
  const face = (M, x, y) => { const n = on(M, x, y - 1), s = on(M, x, y + 1), e = on(M, x + 1, y), o = on(M, x - 1, y); if ((!n && !s) || (!e && !o)) return null;
    return !n ? (!o ? 'NW' : !e ? 'NE' : 'N') : !s ? (!o ? 'SW' : !e ? 'SE' : 'S') : !o ? 'W' : !e ? 'E'
      : !on(M, x - 1, y - 1) ? 'inNW' : !on(M, x + 1, y - 1) ? 'inNE' : !on(M, x - 1, y + 1) ? 'inSW' : !on(M, x + 1, y + 1) ? 'inSE' : 'top'; };
  const UP = { W:'upW', E:'upE', SW:'upSW', S:'upS', SE:'upSE' };
  for (const [M, up] of [[low, false], [high, true]]) for (const c of M){ const k = face(M, c % w, (c/w) | 0); if (!k) return null; out[c] = T.cliff[up && UP[k] ? UP[k] : k]; }
  // no spur or peak two tiles wide, and ground to stand on along the foot of the second tier
  const is = (x, y, k) => out[y*w + x] === T.cliff[k];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){
    if ([['NW', 'NE'], ['SW', 'SE'], ['upSW', 'upSE']].some(([a, b]) => is(x, y, a) && is(x + 1, y, b))) return null;
    if (['upSW', 'upS', 'upSE'].some(k => is(x, y, k)) && !is(x, y + 1, 'top')) return null;
  }
  // stairs on a straight run of a wall, with a tile of it on both sides
  const wide = w >= 8 && roll(6, 2) === 0, stairs = (k, from, salt) => {
    const runs = []; for (let y = from; y < h; y++) for (let x = 1; x < w - (wide ? 2 : 1); x++) if ([-1, 0, 1, ...(wide ? [2] : [])].every(i => out[y*w + x + i] === T.cliff[k])) runs.push([x, y]);
    if (!runs.length) return null; const [x, y] = runs[roll(salt, runs.length)]; out[y*w + x] = T.stairs[0]; if (wide) out[y*w + x + 1] = T.stairs[1]; return [x, y]; };
  const door = stairs('S', h - 1, 7), last = door && tiers === 2 ? stairs('upS', 0, 8) : door; if (!last) return null;
  const at = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? out[y*w + x] : null) ?? grass;
  for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) if (!legal(0, at(x, y), at(x + 1, y)) || !legal(1, at(x, y), at(x, y + 1))) return null;
  // every tile of the top can be walked to from the stairs
  const walk = s => s === T.cliff.top || s === T.stairs[0] || s === T.stairs[1], seen = new Set([door[1]*w + door[0]]), todo = [...seen];
  for (const c of todo) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const x = c % w + i, y = ((c/w) | 0) + j, n = y*w + x; if (x >= 0 && y >= 0 && x < w && y < h && !seen.has(n) && walk(out[n])){ seen.add(n); todo.push(n); } }
  return out.some((s, c) => walk(s) && !seen.has(c)) ? null : { w, h, cells:out, door, top:[last[0], last[1] - 1], wide, tiers, ring:'all' };
}

// The squares hills and ledges are tried in, the ones whose real ground rises most first
function order(fx, salt){
  return fx.squares.map((q, i) => ({ i, q })).filter(({ q }) => !q.town && !q.look && q.mass)
    .sort((a, b) => (b.q.rise || 0) - (a.q.rise || 0) || hash(fx.seed, a.i, salt) - hash(fx.seed, b.i, salt)).map(o => o.i);
}
// A hill's place in square sq, or null. clear, dry: as in landmark.js placeLandmark, whose result this returns with the look.
function placeHill(T, fx, sq, clear, dry, seed, legal, grass){
  for (let k = hash(seed, 0x411) % 5; k < SIZES.length; k++){
    let look = null; for (let n = 0; n < DRAWS && !look; n++) look = hill(T, ...SIZES[k], hash(seed, k, n), legal, grass);
    const at = look && Landmark.placeLandmark({ ...sq, landmark:{ kind:'hill', cell:sq.high } }, fx, look, () => false, clear, dry, hash(seed, 0x9A));
    if (at && !at.why) return { ...at, look };
  }
  return null;
}

// Ledges in a square's open ground, before any tile is chosen: runs of 4 to 9 tiles with open ground above, below and at both
// ends, off the corridors and a tile from any dirt (Emerald only ever sets a ledge against its straight edges), that leave the open ground in one piece,
// and never two below water, whose shore has only tall grass under it, which no ledge follows. Returns [{ x, y, w }] and frees their tiles in ground.
function placeLedges(fx, topo, seed, water){
  const N = fx.N, ground = topo.ground, out = [], open = (x, y) => x > 1 && y > 1 && x < N - 2 && y < N - 2 && ground[y*N + x] === Open.OPEN, want = 1 + hash(seed, 1) % 3;
  for (let tries = 0; tries < 80 && out.length < want; tries++){
    const w = 4 + hash(seed, tries, 2) % 6, x0 = 3 + hash(seed, tries, 3) % (N - 6 - w), y0 = 3 + hash(seed, tries, 4) % (N - 6); let ok = true;
    for (let y = -1; y <= 1 && ok; y++) for (let x = -1; x <= w && ok; x++) { const c = (y0 + y)*N + x0 + x; ok = open(x0 + x, y0 + y) && !(topo.walls && topo.walls.has(c)) && !topo.road.has(c) && topo.reserved[c] !== 1; }
    const cells = Array.from({ length:w }, (_, i) => y0*N + x0 + i);
    if (ok && water && water.any) for (let x = 0; x < w; x++) if (!water.dry(x0 + x, y0 - 2)) ok = false;
    if (!ok || cells.some(c => topo.reserved[c]) || out.some(l => Math.abs(l.y - y0) < 4 && x0 < l.x + l.w + 2 && l.x < x0 + w + 2)) continue;
    if (!Open.staysJoined(ground, N, new Set(cells))) continue;
    for (const c of cells) ground[c] = Open.FREE;
    out.push({ x:x0, y:y0, w });
  }
  return out;
}
// the tiles of a ledge: tile → state
const ledgeCells = (T, l, N) => Array.from({ length:l.w }, (_, i) => [l.y*N + l.x + i, T.ledge[i === 0 ? 0 : i === l.w - 1 ? 2 : 1]]);

const api = { hill, order, placeHill, placeLedges, ledgeCells, least, ROOM, HILLS, LEDGES, MIN_HILLS };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldRelief = api;
})(typeof self !== 'undefined' ? self : this);
