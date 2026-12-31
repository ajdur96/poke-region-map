// The sunken hold of the shipwreck task (docs/specs/restoration-tasks.md, M4): one more floor under the last deck of every wreck, six rooms between steel bulkheads.
// The sea is in the first one. The player rides through the hatches, and lets the sea into one room after the other.
//
//   chooseHolds(solved)   Puts stairs down on the last deck of every wreck, and the hold under it: a floor with `hold`: { hatches:[{ at:[x, y], opens }, ...], sailor:[x, y] }.
//                         Returns the squares of the wrecks without room for the stairs.
//
// The rooms never move: the game (engine/restorationTasks) knows where they are. What differs is from which side each hatch opens: 1 from the room before it, 2 from the
// one after it, reading like a page. Five of them make a tree that reaches every room; the other two only open from the room the player gets to last, and one of those is in the
// first room, so the first hatch one tries may be the wrong one.
'use strict';

const { hash32 } = require('./solver.js'), rules = require('./rules-cave.json');

const L = rules.wreck, W = 25, H = 14, ROOM = [7, 5], AT = [0, 1, 2, 3, 4, 5].map(r => [1 + 8*(r % 3), 2 + 6*((r/3) | 0)]), LANDING = 3, STEEL = 525;      // rooms: their top left tiles; the first has dry ground, so wide
const HATCHES = [[0, 1, 8, 4], [1, 2, 16, 4], [3, 4, 8, 10], [4, 5, 16, 10], [0, 3, 6, 7], [1, 4, 12, 7], [2, 5, 20, 7]];      // between which rooms, and where
const GROUND = 3 << 12, SEA = 1 << 12, WALL = 1 << 10, packed = m => m | L.cells[m][0] << 10 | L.cells[m][1] << 12;

// From which side each hatch opens
function openings(seed){
  const met = [0], opens = Array(HATCHES.length).fill(0); let n = 0;
  while (met.length < 6){      // on from the room met last where that goes, so the way is long; only one way out of the first
    const from = met.slice().reverse().filter(r => r || met.length === 1).find(r => HATCHES.some(([a, b], k) => !opens[k] && (a === r ? !met.includes(b) : b === r && !met.includes(a))));
    const ways = HATCHES.map((h, k) => k).filter(k => { const [a, b] = HATCHES[k]; return a === from ? !met.includes(b) : b === from && !met.includes(a); }), k = ways[hash32(seed, n++) % ways.length], [a, b] = HATCHES[k];
    opens[k] = a === from ? 1 : 2; met.push(a === from ? b : a);
  }
  HATCHES.forEach(([a, b], k) => { if (!opens[k]) opens[k] = met.indexOf(a) > met.indexOf(b) ? 1 : 2; });
  return opens;
}

function hold(seed){
  const blocks = Array(W*H).fill(L.black | WALL), set = (x, y, v) => { blocks[y*W + x] = v; };
  for (let x = 0; x < W; x++) for (const j of [0, 1]) set(x, j, L.hull[j][x % 2] | WALL);
  for (let y = 2; y < H; y++) for (let x = 0; x < W; x++) if (x % 8 === 0 || y === 7 || y === 13) set(x, y, STEEL | WALL);
  for (const [r, [x, y]] of AT.entries()) for (let j = 0; j < ROOM[1]; j++) for (let i = 0; i < ROOM[0]; i++) set(x + i, y + j, r || i < LANDING ? L.floor | GROUND : (i > LANDING ? L.water.fill : L.water.w) | SEA);
  for (const [, , x, y] of HATCHES) set(x, y, L.floor | SEA);      // at the sea's elevation, where somebody who surfs can reach the hatch on it
  L.up.forEach((row, j) => row.forEach((m, i) => set(1 + i, j, packed(m))));
  const opens = openings(seed);
  return { name:'Hold', w:W, h:H, blocks, ways:{ back:[1, 2] }, stairs:true, sides:{ back:'arrow' }, lakes:[], hold:{ hatches:HATCHES.map(([, , x, y], k) => ({ at:[x, y], opens:opens[k] })), sailor:[3, 2] } };
}

function chooseHolds(solved){
  const without = [];
  for (const d of solved.interiors || []){
    if (d.kind !== 'wreck' || d.floors.some(f => f.hold)) continue;
    const f = d.floors[d.floors.length - 1], { w, blocks:B } = f, id = (x, y) => B[y*w + x] & 0x3FF, holes = new Set([L.holeE, L.floor, L.shade]);
    if (![[w - 2, 2], [w - 1, 2], [w - 2, 3], [w - 1, 3]].every(([x, y]) => holes.has(id(x, y))) || f.ways.on){ const q = solved.squares[d.square]; without.push({ x:q.x, y:q.y }); continue; }
    L.down.forEach((row, j) => row.forEach((m, i) => { B[(2 + j)*w + w - 2 + i] = packed(m); })); if (id(w - 1, 4) === L.holeE) B[4*w + w - 1] = packed(L.floor);
    delete f.ways.end; f.ways.on = [w - 2, 2]; f.sides = { ...f.sides, on:'arrow' };
    d.floors.push(hold(hash32(solved.seed || 0, d.square)));
  }
  return without;
}

module.exports = { chooseHolds, openings, hold, HATCHES, AT, ROOM, LANDING, W, H };
