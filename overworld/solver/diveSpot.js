// D4: what lies under a dive spot, a patch of deep water in open sea. Owner, 2026-12-24: "sometimes the dive spot should come up in a secret
// chamber like that (with some reward obviously) and sometimes it should come up in an outdoor area in the overworld that is otherwise
// inaccessible." Either way a seabed of the square's own size lies under it (seabed.js), joined by the engine's dive and emerge connections.
//   cove      the look has a second patch of deep water in a pocket shut in by rocks (tools/overworld/drawCoves.py), and the reward on an islet there
//   chamber   a cave mouth on the seabed, as Route 127's; behind it Emerald's own way up from the sea and two rooms drawn after the
//             Sealed Chamber: rows of mounds and a pool, then pillars on either side of the way to an altar with the reward before it
// Emerald's sea floor and a coral reef (engine/coralReef) take turns under each, the region's seed says which comes first.
//
// L: rules-cave.json's seabed, reef and sealed. Browser-loadable (OverworldDiveSpot).
(function (root){
'use strict';
const Seabed = typeof module !== 'undefined' && module.exports ? require('./seabed.js') : root.OverworldSeabed;

const WALL = 3, KIND = 'dive-spot';
function rng(seed){ let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; }
const hash = (...v) => v.reduce((h, k) => { h = Math.imul(h ^ k, 0x9E3779B1); return (h ^ (h >>> 15)) >>> 0; }, 0x811C9DC5);
const pack = ([m, c, e]) => m | (c << 10) | (e << 12);

// a room with walls three deep all round, seen from above to the south
function room(L, T, w, h){
  const cells = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){
    const right = w - 1 - x, low = h - 1 - y, m = Math.min(x, right), west = x < right;
    cells.push([y < WALL && m >= y ? (m > y ? T.N : west ? T.NW : T.NE) : low < WALL && m >= low ? (m > low ? (low === WALL - 1 ? T.foot : T.S) : west ? T.SW : T.SE) : m < WALL ? (west ? T.W : T.E) : L.floor, 1, 0]);
    if (cells[cells.length - 1][0] === L.floor) cells[cells.length - 1] = [L.floor, 0, 3]; }
  const put = (x, y, rows, of = m => [m, 1, 0]) => rows.forEach((row, j) => row.forEach((m, i) => { cells[(y + j)*w + x + i] = of(m); }));
  return { w, h, cells, put };
}
// rows of mounds with a way through each, a pool at the south wall, a broken doorway to the north
function outer(L, style, r){
  const T = L.outer, int = (a, b) => a + Math.floor(r()*(b - a + 1)), rows = int(...style.moundRows), w = int(...style.roomWidth) | 1, h = 3*rows + 11, f = room(L, T, w, h), last = w - WALL - 1;
  const door = [int(WALL + 4, last - 4), 2], pool = [int(WALL + 1, last - 5), h - WALL - 3]; f.put(door[0] - 2, 1, T.door); f.cells[door[1]*w + door[0]] = [T.door[1][2], 0, 0];
  const columns = []; for (let x = WALL + int(0, 1); x + 2 <= last;){ const n = Math.min(int(3, 6), last - x + 1); columns.push([x, n]); x += n + 1; }          // the same columns in every row, as in Emerald's; some mounds are missing
  if (columns.length && columns[0][0] === WALL && columns.length === 1) columns[0][1] = Math.max(3, columns[0][1] - 1);
  for (let k = 0; k < rows; k++) for (const [x, n] of columns) if (r() < style.mounds) f.put(x, WALL + 2 + 3*k, T.mound.map(([a, b, c]) => [a, ...Array(n - 2).fill(b), c]));
  f.put(...pool, T.pool, m => [m, 0, 1]); f.put(pool[0], h - WALL, [Array(5).fill(T.under)]);
  return { name:'Chamber', w, h, cells:f.cells, ways:{ on:door }, up:[pool[0] + 2, pool[1] + 2], pool:[pool[0] + 1, pool[1] + 1, pool[0] + 3, pool[1] + 2] };
}
// pillars in pairs, the same on both sides, and an altar in the middle of the north wall
function inner(L, style, r){
  const T = L.inner, int = (a, b) => a + Math.floor(r()*(b - a + 1)), rows = int(...style.pillarRows), w = int(...style.roomWidth) | 1, h = 5*rows + 13, f = room(L, T, w, h), mid = w >> 1, most = mid - WALL - 4;
  f.put(mid - 2, 2, T.altar); const back = [mid, h - WALL - 1]; f.cells[back[1]*w + mid] = [T.mat, 0, 3]; f.put(mid - 1, h - WALL, [T.exit]);
  for (let k = 0; k < rows; k++){ const x = WALL + int(0, most); for (const a of [x, w - 3 - x]) f.put(a, WALL + 4 + 5*k, T.pillar); }
  return { name:'InnerChamber', w, h, cells:f.cells, ways:{ back }, reward:[mid, 5] };
}

// squares: a solved region's; rules: rules-cave.json; styles: dungeonStyles.json. -> [{ square, look:'cove' | 'chamber', item, seabed:{ name, w, h, blocks, from, to | mouth, secondary, music, border },
// reward (on the square, for a cove), passage:{ .., back, up }, rooms:[{ name, w, h, blocks, ways, secondary, music, border, up, pool, reward }] }]
function dives(squares, rules, styles, seed){
  const out = [], style = styles.kinds[KIND], turn = {}, packed = f => ({ ...f, blocks:f.cells.map(pack), cells:undefined });
  const prize = look => { const all = style.rewards[look]; turn[look] = (turn[look] ?? hash(seed, 0xD9, look.length) % all.length - 1) + 1; return all[turn[look] % all.length]; };
  // two and two in turn the other way round, so the first two of a region differ and coves and chambers both get either
  const flip = hash(seed, 0xDA) % 2, bedOf = k => ((k + (k >> 1) + flip) % 2 ? rules.reef : rules.seabed);
  for (const [i, q] of squares.entries()){
    const l = q.landmark; if (!l || l.kind !== KIND || !style) continue;
    const under = ([x, y]) => [x - 1, y - 1, x + 2, y + 2], s = hash(seed, q.x, q.y, 0xD4), look = l.up ? 'cove' : 'chamber', S = bedOf(out.length), L = rules.sealed, bed = Seabed.seabed(S, q.w || 36, q.h || 36, under(l.door), l.up ? under(l.up) : null, s);
    if (!bed) throw new Error(`square (${q.x}, ${q.y}): no seabed for its dive spot holds together`);
    const seabed = { name:'Seabed', ...packed(bed), secondary:S.secondary, music:S.music, border:S.top }; delete seabed.cells; if (l.up) delete seabed.mouth;
    const own = { square:i, look, item:prize(look), seabed };
    if (l.up){ out.push({ ...own, reward:l.reward }); continue; }
    const r = rng(s), P = L.passage, OPEN = new Set([P.cells[P.up[1]][P.up[0]]]), way = { name:'SeabedCave', w:P.cells[0].length, h:P.cells.length, blocks:P.cells.flatMap((row, y) => row.map((m, x) => pack(x === P.back[0] && y === P.back[1] ? [m, 0, 0] : OPEN.has(m) ? [m, 0, 3] : [m, 1, 0]))), back:P.back, up:P.up, secondary:P.secondary, music:P.music, border:P.border };
    const rooms = [outer(L, style, r), inner(L, style, r)].map(f => { const o = { ...packed(f), secondary:L.secondary, music:L.music, border:L.border }; delete o.cells; return o; });
    out.push({ ...own, passage:way, rooms });
  }
  return out;
}

const api = { dives, KIND };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldDiveSpot = api;
})(typeof self !== 'undefined' ? self : this);
