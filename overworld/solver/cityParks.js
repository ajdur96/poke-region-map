// O8a a city's parks, laid by cityLay.js on the ground round its core. The owner, 2026-12-25, on tall grass in towns and cities: "much
// more uniform in blocks rows and columns rather than random and wild ... like a cultivated park", with paths that cross, a
// centerpiece, rows of trees and a hedge or fence, "focusing on not letting grass spaces look too similar".
//
//   parks    drawn whole below, one drawing used once in a region while there are others left
//   blocks   tall grass on the open ground beside them, in one of PATTERNS, another for each square
// Every tile is General's, so a park may stand in a city of any look, and every pair of neighbours is one Emerald shows (testParks.js).
'use strict';

const TALL = 13, FLOWER = 4, BOULDER = 224;
//   .  grass         T  tall grass    F  flowers      =  dirt path        L  mown lawn      o  round-edged pond
//   ~  pond with a bank, a row of grass below it      R  round trees, two by three each     P  small tree, two high
//   #  fence, gates in its upper and lower sides only                     S  boulder
const PARKS = {
  crossing:`
#####.....#####
#.....===.....#
#.TTT.===.TTT.#
#.TTT.===.TTT.#
#.....===.....#
#.===========.#
#.===========.#
#.===========.#
#.....===.....#
#.TTT.===.TTT.#
#.TTT.===.TTT.#
#.....===.....#
#####.....#####`,
  reflectingPool:`
RR.TTTTTTTTT.RR
RR.TTTTTTTTT.RR
RR...........RR
....ooooooo....
.TT.ooooooo.TT.
.TT.ooooooo.TT.
.TT.ooooooo.TT.
....ooooooo....
RR...........RR
RR.TTTTTTTTT.RR
RR.TTTTTTTTT.RR`,
  avenue:`
P.P.P.===.P.P.P
P.P.P.===.P.P.P
......===......
TT.TT.===.TT.TT
TT.TT.===.TT.TT
TT.TT.===.TT.TT
TT.TT.===.TT.TT
TT.TT.===.TT.TT
......===......
P.P.P.===.P.P.P
P.P.P.===.P.P.P`,
  roundWalk:`
.TTTT....TTTT.
.TTTT....TTTT.
..............
.============.
.============.
.==........==.
.==.F.RR.F.==.
.==.F.RR.F.==.
.==.F.RR.F.==.
.==........==.
.============.
.============.
..............
.TTTT....TTTT.
.TTTT....TTTT.`,
  orchard:`
RR..RR..RR..RR
RR..RR..RR..RR
RR..RR..RR..RR
..............
TTTTTTTTTTTTTT
TTTTTTTTTTTTTT
..............
RR..RR..RR..RR
RR..RR..RR..RR
RR..RR..RR..RR`,
  flowerSquares:`
######...######
#.............#
#.TTT.FFF.TTT.#
#.TTT.FFF.TTT.#
#.............#
#.FFF.TTT.FFF.#
#.FFF.TTT.FFF.#
#.............#
#.TTT.FFF.TTT.#
#.TTT.FFF.TTT.#
#.............#
######...######`,
  twinPonds:`
TTT.~~~~~.TTT
TTT.~~~~~.TTT
TTT.~~~~~.TTT
.............
.............
F.RR.LLL.RR.F
F.RR.LLL.RR.F
F.RR.LLL.RR.F
.............
TTT.~~~~~.TTT
TTT.~~~~~.TTT
TTT.~~~~~.TTT
.............`,
  lawns:`
LLLLL.TT.LLLLL
LLLLL.TT.LLLLL
LLLLL.TT.LLLLL
LLLLL.TT.LLLLL
..............
TTTTT.RR.TTTTT
TTTTT.RR.TTTTT
......RR......
LLLLL.TT.LLLLL
LLLLL.TT.LLLLL
LLLLL.TT.LLLLL
LLLLL.TT.LLLLL`,
  rockGarden:`
S..TTTTTTT..S
S..TTTTTTT..S
.............
TT.LLL.LLL.TT
TT.LLL.LLL.TT
TT.LLL.LLL.TT
TT.LLL.LLL.TT
TT.LLL.LLL.TT
.............
S..TTTTTTT..S
S..TTTTTTT..S`,
  hedgedRows:`
PPPPP...PPPPP
PPPPP...PPPPP
.............
TTTTTTTTTTTTT
.............
TTTTTTTTTTTTT
.............
TTTTTTTTTTTTT
.............
PPPPP...PPPPP
PPPPP...PPPPP`,
  pondInGrass:`
TTTTTTTTTTT
TTTTTTTTTTT
TT.......TT
TT.ooooo.TT
TT.ooooo.TT
TT.ooooo.TT
TT.......TT
TTTT...TTTT
TTTT...TTTT`,
  allotment:`
#############
#...........#
#.T.F.T.F.T.#
#.T.F.T.F.T.#
#.T.F.T.F.T.#
#.T.F.T.F.T.#
#...........#
#####...#####`,
  treeCourt:`
TT.FFFF.TT
TT......TT
TT..RR..TT
TT..RR..TT
TT..RR..TT
TT......TT
TT.FFFF.TT`,
  pondside:`
P.~~~~~~.P
P.~~~~~~.P
..~~~~~~..
..........
TTTT..TTTT
TTTT..TTTT`,
  pathAndBeds:`
TTTT.==.TTTT
TTTT.==.TTTT
.....==.....
.FFF.==.FFF.
.....==.....
TTTT.==.TTTT
TTTT.==.TTTT`,
  steps:`
TTTT......FF
TTTT......FF
............
....TTTT....
....TTTT....
............
FF......TTTT
FF......TTTT`,
  lilyPond:`
TT.FFF.TT
TT.....TT
TT.ooo.TT
TT.ooo.TT
TT.ooo.TT
TT.....TT
TT.FFF.TT`,
  bowlingGreen:`
P.LLLL.P
P.LLLL.P
..LLLL..
T.LLLL.T
T.LLLL.T
T.LLLL.T
..LLLL..
P.LLLL.P
P.LLLL.P`,
  walledBed:`
#########
#.P...P.#
#.P...P.#
#.......#
#.TTTTT.#
#.TTTTT.#
#.......#
###...###`,
  grassCross:`
FF.TTT.FF
...TTT...
TTTTTTTTT
TTTTTTTTT
TTTTTTTTT
...TTT...
FF.TTT.FF`,
  stripes:`
TT.RR.TT.RR.TT
TT.RR.TT.RR.TT
TT.RR.TT.RR.TT
TT....TT....TT
TT.FF.TT.FF.TT`,
  treeRing:`
P.P.P.P.P
P.P.P.P.P
.........
P.TTTTT.P
P.TTTTT.P
..TTTTT..
.........
P.P.P.P.P
P.P.P.P.P`,
  twoPools:`
ooo.TT.ooo
ooo.TT.ooo
ooo.TT.ooo
....TT....
FFF.TT.FFF`,
  stoneRows:`
S.S.S.S.S
.........
TTTT.TTTT
TTTT.TTTT
.........
S.S.S.S.S`,
  terraces:`
LLLLLLLLL
LLLLLLLLL
.........
TTT.F.TTT
TTT.F.TTT
.........
LLLLLLLLL
LLLLLLLLL`,
  grove:`
###########
#.RR.T.RR.#
#.RR.T.RR.#
#.RR.T.RR.#
#....T....#
####...####`,
  nineSquares:`
TT.TT.TT
TT.TT.TT
........
TT.LL.TT
TT.LL.TT
........
TT.TT.TT
TT.TT.TT`,
  brickwork:`
#########
#.......#
#.TT.TT.#
#.TT.TT.#
#.......#
###...###`,
};
const blob = (ids, n, s, w, e) => ids[(n ? s ? 3 : 6 : 0) + (w ? e ? 1 : 2 : 0)];
const DIRT = [280, 281, 282, 288, 289, 290, 296, 297, 298], LAWN = [464, 465, 466, 472, 473, 474, 480, 481, 482], ROUND = [200, 201, 202, 208, 209, 210, 216, 217, 218], TREE = [14, 22];
const WALKED = [FLOWER, TALL, ...DIRT, ...LAWN];
// a drawing as metatiles: { w, h, cells, tall }, null where it stays plain grass
function drawn(text){
  const rows = text.trim().split('\n'), w = Math.max(...rows.map(r => r.length)), h = rows.length, at = (x, y) => (rows[y] || '')[x] || '.';
  const cells = Array.from({ length:w*h }, (_, c) => { const x = c % w, y = (c/w) | 0, k = at(x, y), [n, s, l, r] = [at(x, y - 1), at(x, y + 1), at(x - 1, y), at(x + 1, y)].map(o => o === k), back = (dx, dy) => { let n = 0; while (at(x - dx*(n + 1), y - dy*(n + 1)) === k) n++; return n; };
    if (k === '.') return at(x, y - 1) === '~' ? 2 : null;             // a pond's lower bank is drawn on the grass below it
    if (k === 'T') return TALL; if (k === 'F') return FLOWER; if (k === 'S') return BOULDER;
    if (k === '=') return blob(DIRT, n, s, l, r); if (k === 'L') return blob(LAWN, n, s, l, r); if (k === 'o') return blob(ROUND, n, s, l, r);
    if (k === '~') return !n ? (!l ? 176 : !r ? 178 : 177) : !l ? 184 : !r ? 186 : 161;
    if (k === '#') return s && r && !n ? 312 : s && l && !n ? 313 : n && r && !s ? 328 : n && l && !s ? 306 : n || s ? 320 : 329;
    if (k === 'P') return TREE[back(0, 1) % 2];
    const [i, j] = [back(1, 0), back(0, 1) % 3]; return j === 0 ? 462 + i % 2 : !l ? [470, 486][j - 1] : !r ? [471, 487][j - 1] : [[468, 484], [469, 485]][i % 2][j - 1]; });
  // a path through the park's upper or lower side can run on to a street: [x, width] of it
  const way = [0, 1].map(d => { const y = [0, 1].map(k => d ? h - 1 - k : k).find(y => rows[y].includes('=')), x = y === undefined ? -1 : rows[y].indexOf('='), n = x < 0 ? 0 : rows[y].lastIndexOf('=') - x + 1; return n && n < 4 ? { x, y, n } : null; });
  return { w, h, cells, way };
}
const DRAWN = Object.entries(PARKS).map(([name, text]) => ({ name, ...drawn(text) })).sort((a, b) => b.w*b.h - a.w*a.h);

// Tall grass on open ground: blocks of w by h, `right` and `down` from one to the next, every other row moved along by `shift`.
const PATTERNS = [
  { name:'blocks',  w:7,  h:4, right:9,  down:6 }, { name:'columns', w:2, h:9, right:4, down:11 }, { name:'rows',  w:15, h:2, right:17, down:4 }, { name:'squares', w:3, h:3, right:5, down:5 },
  { name:'bricks',  w:6,  h:2, right:8,  down:4, shift:4 }, { name:'chess', w:4, h:4, right:10, down:5, shift:5 }, { name:'beds', w:4, h:7, right:7, down:9 }, { name:'lines', w:9, h:1, right:11, down:3 },
];
// what stands in the fenced gardens by the streets, five tiles by three: each its own while there are others left
const YARDS = ['.FFF.\n.FFF.\n.....', '..RR.\n..RR.\n..RR.', 'F.F.F\nF.F.F\n.....', '.P.P.\n.P.P.\n.....', '.TTT.\n.TTT.\n.....', 'FFFFF\n.....\nF...F'].map(drawn);
const KEEP = 0.6;                                 // of a block: less than that and it is left out
// at(c): open ground of a square a block may stand on, with nothing beside it that tall grass may not touch
function plantBlocks(N, p, at){
  const out = new Uint8Array(N*N);
  for (let n = 0, Y = 2; Y < N - 1; Y += p.down, n++) for (let X = 2 - (n % 2 ? p.right - (p.shift || p.right) : 0); X < N - 1; X += p.right){ let best = null;
    for (let y0 = Y; y0 < Y + p.h; y0++) for (let x0 = X; x0 < X + p.w; x0++){ let wide = p.w;
      for (let y1 = y0; y1 < Y + p.h; y1++){ let k = 0; while (k < wide && x0 + k < X + p.w && x0 + k > 0 && x0 + k < N - 1 && y1 < N - 1 && at(y1*N + x0 + k)) k++; wide = k; if (!wide) break; if (!best || wide*(y1 - y0 + 1) > best[0]) best = [wide*(y1 - y0 + 1), x0, y0, x0 + wide - 1, y1]; } }
    if (best && best[0] >= KEEP*p.w*p.h) for (let y = best[2]; y <= best[4]; y++) for (let x = best[1]; x <= best[3]; x++) out[y*N + x] = 1; }
  return out;
}

const PER_SQUARE = 2, SHARES = 7;                 // parks to a square of the city, at most; each city turns first to a seventh of the drawings, so two cities differ even when solved apart
// at(x, y): ground a park may stand on; by(x, y): or right beside it; middle: of the city; used: the drawings the region has already
// Returns [{ name, x, y, w, h, cells, inside }], cells a map of tile to metatile, null where it stays plain grass.
function placeParks({ M, N, at, by, middle, used, rnd, city = 0 }){
  const out = [], squares = []; for (let y = 0; y < M; y += N) for (let x = 0; x < M; x += N) squares.push([x, y]);
  for (let n = 0; n < PER_SQUARE; n++) for (const [X, Y] of squares){
    const left = DRAWN.filter(p => !used.has(p.name)), fresh = left.length ? left : DRAWN.filter(p => !out.some(o => o.name === p.name)), own = fresh.filter(p => DRAWN.indexOf(p) % SHARES === (city + 1) % SHARES); let best = null;
    for (const pool of own.length ? [own, fresh] : [fresh]){ if (best) break;
    for (const [k, p] of pool.entries()) for (let y = Y + 3; y + p.h <= Y + N - 4; y++) for (let x = X + 3; x + p.w <= X + N - 3; x++){      // below it room for the crowns of the trees at the square's edge
      const score = Math.sqrt(p.w*p.h) + 4*rnd(31, k, X, Y, n) - 0.15*Math.hypot(x + p.w/2 - middle[0], y + p.h/2 - middle[1]); if (best && score <= best.score) continue; let free = true;
      for (let j = -2; j <= p.h + 1 && free; j++) for (let i = -2; i <= p.w + 1; i++) if (!(j < 0 || i < 0 || j >= p.h || i >= p.w ? by : at)(x + i, y + j) || out.some(o => x + i >= o.x - 2 && x + i < o.x + o.w + 2 && y + j >= o.y - 2 && y + j < o.y + o.h + 2)){ free = false; break; }
      if (free) best = { score, p, x, y }; } }
    if (!best) continue;
    const { p, x, y } = best; used.add(p.name); out.push({ name:p.name, x, y, w:p.w, h:p.h, way:p.way, cells:new Map(p.cells.map((t, i) => [(y + ((i/p.w) | 0))*M + x + i % p.w, t])) }); }
  return out;
}
module.exports = { PARKS, DRAWN, YARDS, DIRT, ROUND, PATTERNS, WALKED, TALL, drawn, plantBlocks, placeParks };
