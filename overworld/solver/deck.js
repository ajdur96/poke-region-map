// O8a the Cycling Road: a raised deck for bikes over a normal route, after Emerald's Route 110 (docs/decisions/overworld.md › Cycling Road).
// It runs west to east. Over two squares of open land it is planned with all the ground below it (place); over longer rows, through towns and over
// rivers, only its shape is (shapes), and solver.js lays the squares round it.
//
//   shape    three straight runs, joined by two bends: up a ramp, east, south, east over the seam, north, east, and down a ramp. Both ramps open to
//            the south. A run is two tiles of floor between rails, with its girder and posts on the south side
//   tiles    engine/cyclingRoad, cut from Emerald's Mauville set: deck.js names each one by the metatile it comes from and by what is added to it
//            (tileName), and `node overworld/solver/deck.js --names` lists them for tools/overworld/buildKantoSets.py. They keep SEAM tiles off the
//            outer edges of its squares, as any tileset of its own must; over the seams between them the deck just runs on
//   heights  the floor lies at HIGH, or at BOTH where the player may also pass beneath; rails and girders lie at the ground's own height, so a rider
//            can't leave the floor and a walker can walk under them
//   below    the player passes under the straight runs, between the posts. Not under the bends, nor under the hedge at the seam: trees stand against
//            the deck on both sides there. Trees also part the ground south of the deck, so the way below leads north round the first run, back under
//            the deck, along its south side, under it again and round the last run, with clumps of trees in between
//   length   from ramp to ramp the shortest way below is at least LONGER times the ride (owner: "ideally the cycling road should be easier to
//            traverse than the path below it"; the number is a starting guess)
(function (root){
'use strict';

const node = typeof module !== 'undefined' && module.exports, { hash } = node ? require('./landmark.js') : root.OverworldLandmark, Open = node ? require('./open.js') : root.OverworldOpen;
const N = 36, W = 2*N, H = N;
const SEAM = 8, HIGH = 4, BOTH = 15, GROUND = 3, WATER = 1, BANK = /^[wens]$/;
const LONGER = 1.5, AIM = 1.65;                  // the gate's least, and what the plan asks of itself: a few trees may still give way
const TALL = 2;                                  // how many tiles higher than Route 110's the deck stands
const HEDGE = [N - 2, N + 1];                    // the trees at the seam
const TRIES = 120, LONG = 600, ROWED = 300, PARTED = 60;                   // plans tried for one pair of squares; longer shapes that name the tiles, over a river, over rows of trees and where the road forks
const EDGE = 2;                                  // tiles along the outer edges that stay with the trees
const CLUMPS = 1100, WOODED = 0.4;                // clumps tried, and the share of the open ground they may take
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

// Route 110's bends, as its map has them (null: nothing of the deck); 'row' is where the run's upper rail lies in them
const BENDS = {
  eastSouth:{ row:0, cells:[[754, 754, 754, 754, 754, 755, 756], [762, 762, 762, 762, 762, 763, 764], [770, 770, 770, 770, 770, 742, 827], [778, 778, 822, 733, 766, 742, 835], [786, 786, 828, 741, 766, 742, 843], [null, null, 838, 741, 766, 742, 811], [null, null, 743, 741, 766, 742, 743]] },
  southEast:{ row:2, cells:[[null, null, 840, 741, 766, 742, 841], [null, null, 804, 741, 766, 742, 805], [752, 753, 812, 741, 766, 742, 813], [760, 757, 758, 709, 766, 718, 762], [768, 765, 766, 766, 770, 770, 770], [776, 777, 778, 778, 778, 778, 778], [784, 785, 786, 786, 781, 786, 786]] },
  eastNorth:{ row:1, cells:[[804, 741, 766, 742, 805, null, null], [812, 741, 766, 742, 813, 837, 756], [762, 709, 766, 710, 758, 759, 764], [770, 770, 766, 766, 766, 767, 772], [778, 778, 778, 778, 774, 775, 780], [786, 786, 786, 786, 786, 787, 788]] },
  northEast:{ row:0, cells:[[752, 753, 754, 754, 754, 754, 754], [760, 757, 758, 758, 762, 762, 762], [768, 765, 766, 766, 766, 770, 770], [776, 777, 820, 725, 766, 726, 823], [784, 785, 828, 741, 766, 742, 831], [null, null, 838, 741, 766, 742, 839]] }
};
const WEST_END = [[848, 849], [856, 757], [864, 765], [872, 777], [880, 881]], EAST_END = [[850, 851], [759, 859], [767, 867], [779, 875], [882, 883]];
const FLOOR = new Set([762, 770, 766, 741, 742, 709, 710, 718, 725, 726, 733, 757, 758, 759, 763, 765, 767]), LANDING = 724, FOOT = 873;      // 724: a ramp's own floor
const FEET = { 784:'L', 788:'R', 840:'L', 841:'R', 842:'L', 843:'R', 872:'L', 875:'R' };      // the posts seen from the side, which end in these: on their left or right half
const RAIL = 754, LOWER_RAIL = 778, SIDE_RAIL = new Set([808, 809]);
const APIECE = 12;                               // rows from one pair of posts to the next down a long stretch from north to south

// The deck's cells, for where its runs and bends lie: { cells: Map cell -> { m, coll, elev, .. }, dark: Set, poles: Map, .. }
//   wide    tiles across all its squares     runs    the upper floor row of each of its three runs     bends   the first column of the two bends
//   ramps   the left floor column of the ramp at each end     left, right   its outermost columns     phase   the column of six its posts stand in
//   hedges  the first of the four columns of trees at each seam it crosses
//   lies    what lies under a cell: null for land, 'f' for open water, 'w', 'e' or 'n' for water along its west, east or north bank,
//           's' for the land right below water, which has the south bank at its top
// A road from north to south (down) goes down in straight stretches and swings to the side between them, as Route 110 does:
//   tall    tiles down all its squares     runs    the rows of its runs from side to side: the first and the last lead to the ramps, the others are its swings
//   links   the first column of each straight stretch, five with its rails, one between every two runs     sides   which side of the road each ramp is on, W or E
//   ends    the outermost column of the first and the last run on that side     the hedges are rows here
// A road that turns from square to square is laid in legs, one after another: from west to east, and from north to south between those. A corner's square
// belongs to the leg from west to east, whose run ends there in one of the same four bends and leaves over the square's upper or lower edge:
//   turns   at each end of a leg from west to east, null for a ramp or { side: N or S, col: the first column of the five that leave }
//   through at each end of a leg from north to south, null for a ramp or the first of those five columns, where it comes in from a corner
const FAR_OFF = 5;                              // rows outside its squares where such a leg's first run would lie
const feetOf = d => d.ramps.map(r => r && r.foot[0]);
const runAt = ({ runs, bends }, x) => runs[bends.filter(b => x >= b + 3).length];      // the run a road from west to east has in this column
// forks: where a road from west to east parts in two and comes together again: { L, R: the first of the five columns in which the other way leaves the road and comes back to it,
//   up: does it lie above the road, runs, bends: its own, as the road has them }
const passing = f => x => f.runs[f.bends.filter(b => x >= b + 3).length];      // the run the other way has in this column
const runsAt = (d, x) => [runAt(d, x), ...(d.forks || []).filter(f => x >= f.L + 5 && x < f.R).map(f => passing(f)(x))];
// the columns its bends take, curves and all: one that goes down keeps to its right, one that goes up starts two to its left
const swingsOf = ({ runs, bends }) => bends.map((b, i) => (runs[i + 1] > runs[i] ? b : b - 2));
const bendsOf = d => [...swingsOf(d), ...(d.forks || []).flatMap(f => [f.L - 2, f.up ? f.R - 2 : f.R, ...swingsOf(f)])];
const linkAt = ({ links, runs }, y) => links[Math.max(0, runs.slice(1, -1).filter(r => y >= r).length)];      // the column its straight stretch has in this row
function build(p){
  const { wide, tall = H, down = false, runs, bends = [], ramps, left:x0, right:x1, phase = 2, hedges = [], lies = () => null, turns = [null, null], bars = [], forks = [] } = p;
  const at = new Map(), k = (x, y) => y*wide + x, put = (x, y, m) => { if (m !== null) at.set(k(x, y), { m }); }, row = (x, y, l) => l.forEach((m, i) => put(x + i, y, m));
  const bend = (b, x, y) => BENDS[b].cells.forEach((l, j) => row(x, y - BENDS[b].row + j, l));
  const corner = turns.filter(Boolean).map(t => ({ L:t.col, h:t.side === 'N' ? -2 : tall - 2, free:new Set() })), over = (x, y) => corner.some(t => y >= t.h && y < t.h + 4 && x >= t.L - 2 && x <= t.L + 6) || bars.some(t => y >= t.y && y < t.y + 4 && x >= t.col - 2 && x <= t.col + 6);      // a corner's way out, and the trees beneath it: at the seam there, and the rows of them further in (wind)
  const hedged = (x, y) => hedges.some(h => (down ? y : x) >= h && (down ? y : x) < h + 4) || over(x, y);      // no post comes down in a row of trees
  const run = (y, x0, x1) => { for (let x = x0; x <= x1; x++) [RAIL, 762, 770, LOWER_RAIL, x % 6 === phase && !hedged(x, y + 3) ? 781 : 786].forEach((m, j) => put(x, y - 1 + j, m)); };
  const posts = (x, y) => [[816, 817], [824, 825], [832, 833], [840, 841]].forEach(([l, r], j) => { put(x - 1, y + j, l); put(x + 3, y + j, r); });
  const fitted = (x, y) => { if (p.stands || [0, 1, 2, 3].every(j => (at.get(k(x - 1, y + j)) || {}).m === 808 && (at.get(k(x + 3, y + j)) || {}).m === 809)) posts(x, y); };      // a short bend has no room for a pair of its own: they would stand on the run below
  const link = (x, y0, y1) => { for (let y = y0; y <= y1; y++) row(x - 1, y, [808, 741, 766, 742, 809]); };
  // between two rows of trees beneath a corner's way out some of it has to stay free of posts
  const passes = (L, y, first, last) => { let a = y, b = y; while (a > first && !hedged(L, a - 1)) a--; while (b < last && !hedged(L, b + 1)) b++; return b - a + 1 > 7 + TALL; };
  // a long stretch from north to south, which the player passes beneath between its posts: free, its rows
  const stretch = (L, first, last, from, free) => { link(L + 1, first, last); for (let y = from; y <= last; y++) if (!hedged(L, y) && !BANK.test(lies(L, y))) free.add(y);
    for (let y = first + 1; y + 3 + TALL <= last; y++){ if (([0, 3 + TALL].some(j => hedged(L, y + j)) || Array.from({ length:4 + TALL }, (_, j) => lies(L, y + j)).some(l => BANK.test(l))) || (!down && !passes(L, y, first, last))) continue; posts(L + 1, y); for (let j = -1; j <= 3 + TALL; j++) free.delete(y + j); y += APIECE - 1; } };
  const ramp = (x, y) => { row(x - 1, y + 2, [820, 766, 766, 821]); row(x - 1, y + 3, [828, LANDING, LANDING, 831]); row(x - 1, y + 4, [873, LANDING, LANDING, 874]); for (let j = 0; j < 3 + TALL; j++) row(x - 1, y + 5 + j, [861, LANDING, LANDING, 862]); };
  const west = (x, y) => WEST_END.forEach((l, j) => row(x, y - 1 + j, l)), east = (x, y) => EAST_END.forEach((l, j) => row(x - 1, y - 1 + j, l));
  // spans: where the player passes beneath, the straight runs and the ends of the bends that belong to them: [row, from, to, rows from the upper rail]
  // free: the rows of a road's long stretch from north to south between its posts, where they pass beneath from side to side
  const spans = [], free = new Set(); let tops;
  if (down){
    const { links } = p;
    [runs[0], runs[runs.length - 1]].forEach((v, i) => { const e = p.ends[i], L = links[i ? links.length - 1 : 0]; if (e === null) return;      // it comes in from a corner
      if (p.sides[i] === 'W'){ west(e, v); run(v, e + 2, L - (i ? 1 : 3)); if (i){ bend('eastNorth', L, v - 1); spans.push([v, e + 2, L + 4, 5]); } else { bend('eastSouth', L - 2, v - 1); spans.push([v, e + 2, L - 1, 5], [v, e + 2, L + 2, 3]); } }
      else { east(e, v); run(v, L + 5, e - 2); if (i){ bend('southEast', L - 2, v - 1); spans.push([v, L, e - 2, 5]); } else { bend('northEast', L - 2, v - 1); spans.push([v, L, L + 5, 3], [v, L + 5, e - 2, 5]); } } });
    // a swing: out of one bend and into the other
    runs.slice(1, -1).forEach((v, i) => { const [A, B] = [links[i], links[i + 1]];
      if (B > A){ bend('southEast', A - 2, v - 1); run(v, A + 5, B - 3); bend('eastSouth', B - 2, v - 1); spans.push([v, A, B - 1, 5], [v, A, B + 2, 3]); }
      else { bend('northEast', B - 2, v - 1); run(v, B + 5, A - 1); bend('eastNorth', A, v - 1); spans.push([v, B, B + 5, 3], [v, B + 5, A + 4, 5]); } });
    links.forEach((L, i) => { const first = Math.max(0, runs[i] + 5); stretch(L, first, Math.min(tall - 1, runs[i + 1] - 3), first + (i ? 2 : 0), free); });
    tops = [runs[0], runs[runs.length - 1]];
  } else {
    let from = x0 + 2; const last = runs[bends.length], [A, B] = turns;
    if (!A) west(x0, runs[0]); else { bend(A.side === 'N' ? 'southEast' : 'northEast', A.col - 2, runs[0] - 1); spans.push(...(A.side === 'N' ? [[runs[0], A.col, from, 5]] : [[runs[0], A.col, from, 3], [runs[0], from, from, 5]])); }
    const wave = (runs, bends, from) => { bends.forEach((x, i) => { const [y, z] = [runs[i], runs[i + 1]]; run(y, from, x - 1);
      if (z > y){ bend('eastSouth', x, y - 1); bend('southEast', x, z - 1); link(x + 3, y + 5, z - 3); fitted(x + 3, y + 6); spans.push([y, from, x + 1, 5], [y, from, x + 4, 3]); from = x + 7; spans.push([z, x + 2, from, 5]); }
      else { bend('eastNorth', x, y - 1); link(x + 1, z + 5, y - 3); fitted(x + 1, z + 6); bend('northEast', x - 2, z - 1); spans.push([y, from, x + 4, 5]); from = x + 5; spans.push([z, x, from, 3], [z, from, from, 5]); } }); return from; };
    from = wave(runs, bends, from);
    if (!B){ run(last, from, x1 - 2); spans.push([last, from, x1 - 2, 5]); east(x1, last); }
    else if (B.side === 'S'){ run(last, from, B.col - 3); bend('eastSouth', B.col - 2, last - 1); spans.push([last, from, B.col - 1, 5], [last, from, B.col + 2, 3]); }
    else { run(last, from, B.col - 1); bend('eastNorth', B.col, last - 1); spans.push([last, from, B.col + 4, 5]); }
    turns.filter(Boolean).forEach((t, i) => { const v = t === A ? runs[0] : last; if (t.side === 'S') stretch(t.col, v + 5, tall - 1, v + 7, corner[i].free); else stretch(t.col, 0, v - 3, 0, corner[i].free); });
    // a fork: the rail opens, as at the inner side of a bend, and the other way runs on its own from there
    for (const { L, R, up, runs:own, bends:bent } of forks){ const end = own[own.length - 1], [y, z] = [L, R].map(c => runAt(p, c));
      if (up){ bend('northEast', L - 2, own[0] - 1); link(L + 1, own[0] + 5, y - 3); fitted(L + 1, own[0] + 6); spans.push([own[0], L, L + 5, 3], [own[0], L + 5, L + 5, 5]); const at = wave(own, bent, L + 5); run(end, at, R - 3); bend('eastSouth', R - 2, end - 1); link(R + 1, end + 5, z - 3); fitted(R + 1, end + 6); spans.push([end, at, R - 1, 5], [end, at, R + 2, 3]);
        for (const [c, v] of [[L, y], [R, z]]) [[804, 741, 766, 742, 805], [812, 741, 766, 742, 813], [762, 709, 766, 718, 762]].forEach((l, j) => row(c, v - 2 + j, l)); }
      else { bend('southEast', L - 2, own[0] - 1); link(L + 1, y + 5, own[0] - 3); fitted(L + 1, y + 6); spans.push([own[0], L, L + 5, 5]); const at = wave(own, bent, L + 5); run(end, at, R - 1); bend('eastNorth', R, end - 1); link(R + 1, z + 5, end - 3); fitted(R + 1, z + 6); spans.push([end, at, R + 4, 5]);
        for (const [c, v] of [[L, y], [R, z]]) [[778, 733, 766, 726, 778], [822, 741, 766, 742, 823], [828, 741, 766, 742, 831], [838, 741, 766, 742, 839]].slice(1).forEach((l, j) => row(c, v + 2 + j, j ? l : [822, 733, 766, 726, 823])); } }
    tops = [runs[0], last];
  }
  // a swing brings posts of its own: no two within four columns
  if (down) for (const v of runs){ let was = -9; for (let x = 0; x < wide; x++) if ((at.get(k(x, v + 3)) || {}).m === 781){ if (x - was < 5) at.set(k(x, v + 3), { m:786 }); else was = x; } }
  ramps.forEach((x, i) => { if (x !== null) ramp(x, tops[i]); });
  const crossed = (x, y) => down ? free.has(y) && x >= linkAt(p, y) && x < linkAt(p, y) + 5 : corner.some(t => t.free.has(y) && x >= t.L && x < t.L + 5), parted = (x, y) => forks.some(f => [f.L, f.R].some(c => x >= c && x < c + 5 && (f.up ? y < runAt(p, c) && y > runAt(p, c) - 4 : y > runAt(p, c) + 1 && y < runAt(p, c) + 5))), beneath = (x, y) => !hedged(x, y) && !parted(x, y) && (spans.some(([r, a, b, n]) => y >= r - 1 && y < r - 1 + n && x >= a && x <= b) || crossed(x, y));
  // the ramp's own floor has no height (0), as every stairway: whoever comes off it takes the height of the next tile, which therefore has to be the deck's
  const cells = new Map(), offRamp = (x, y) => ramps.some((r, i) => r !== null && y === tops[i] + 2 && x >= r && x <= r + 1);
  for (const [q, { m }] of at){ const x = q % wide, y = (q/wide) | 0, under = lies(x, y), open = beneath(x, y) && !offRamp(x, y);
    if (m === LANDING) cells.set(q, { m, coll:0, elev:0 });
    // over a bank the floor is the deck's alone: at both heights a walker would go from the grass onto the water beneath it
    else if (FLOOR.has(m)) cells.set(q, { m, open:open && !BANK.test(under), top:offRamp(x, y), coll:0, elev:open && !BANK.test(under) ? BOTH : HIGH, ...(under === 'f' && open ? { under } : {}) });
    else if (m === RAIL && !down && hedged(x, y) && !over(x, y) && [...runs, ...forks.flatMap(f => f.runs)].some(r => y === r - 1)) cells.set(q, { m, woods:true, coll:1, elev:0 });      // the hedge runs on beneath
    else cells.set(q, open && (m === RAIL || m === LOWER_RAIL || m === 786 || (SIDE_RAIL.has(m) && crossed(x, y))) ? { m, open:true, coll:0, elev:under ? WATER : GROUND, ...(under ? { under } : {}) } : { m, coll:1, elev:0, ...(under ? { under } : {}) }); }
  // one sun: the floor's shadow falls up to 3 tiles east and 3 + TALL south, less down a ramp
  const dark = new Set(), cast = (x, y, f) => { for (let j = 0; j <= Math.round((3 + TALL)*f); j++) for (let i = 0; i < (f < 1 ? 2 + Math.round(2*f) : 4); i++) if ((i || j) && y + j >= 0 && y + j < tall && x + i < wide) dark.add(k(x + i, y + j)); };
  const slope = 5 + TALL, light = (x, y) => ramps.map((r, i) => r !== null && x >= r && x <= r + 1 && y >= tops[i] + 2 ? 1 - (y - tops[i] - 1)/(slope + 1) : null).find(f => f !== null) ?? 1;
  for (const [q, v] of cells) if (FLOOR.has(v.m) || v.m === LANDING) cast(q % wide, (q/wide) | 0, light(q % wide, (q/wide) | 0));
  for (const L of down ? (p.ends[0] === null ? [p.links[0]] : []) : turns.filter(t => t && t.side === 'N').map(t => t.col)) for (const i of [1, 2, 3]) cast(L + i, -1, 1);      // and that of the leg above it
  // posts, down to the ground: under the girder, and on the side of the bends and ends
  const poles = new Map(), pole = (x, y, half, end) => { const q = k(x, y); poles.set(q, [...(poles.get(q) || []), half + (end ? 'e' : '')]); };
  for (const [q, v] of cells){ const x = q % wide, y = (q/wide) | 0;
    if (v.m === 781) for (let j = 1; j <= 1 + TALL; j++) if (!cells.has(k(x, y + j))) pole(x, y + j, j === 1 ? 'T' : j === 1 + TALL ? 'F' : 'M');
    if (FEET[v.m]) for (let j = 0; j <= TALL; j++) pole(x, y + j, FEET[v.m], j === TALL); }
  return { ...p, tall, down, free, cells, dark, poles, ramps:ramps.map((x, i) => { if (x === null) return null; const y = tops[i] + 5 + 2 + TALL; return { foot:[x, y + 1], landing:[[x, y], [x + 1, y]], top:[[x, y - 1], [x + 1, y - 1]] }; }) };
}
// Which squares a Cycling Road runs over, one list for each road, in order from the end furthest west, or north of the other. squares: as the solver's input
// has them (deck: true from west to east, 'down' from north to south; turn: the side a corner leaves by) or its output (deck: { down, turn })
function roadsOf(squares, seams){
  const kind = q => !q.deck ? null : typeof q.deck === 'object' ? { down:!!q.deck.down, turn:q.deck.turn && q.deck.turn.side } : { down:q.deck === 'down', turn:q.turn }, K = squares.map(kind), next = new Map();
  for (const { a, b, side } of seams){ const [A, B] = [K[a], K[b]]; if (!A || !B) continue;
    if (side === 'E' ? !A.down && !B.down : (A.down || A.turn === 'S') && (B.down || B.turn === 'N')) for (const [i, j] of [[a, b], [b, a]]) next.set(i, [...(next.get(i) || []), j]); }
  const out = [], seen = new Set(), before = (i, j) => squares[i].x - squares[j].x || squares[i].y - squares[j].y;
  for (const i of [...next.keys()].filter(i => next.get(i).length === 1).sort(before)){ if (seen.has(i)) continue; const row = [i]; for (const k of row){ seen.add(k); const n = next.get(k).find(o => !seen.has(o)); if (n !== undefined) row.push(n); } out.push(row); }
  return out.sort((p, q) => p[0] - q[0]);
}
// The name of a tile: the metatile it comes from (28: shaded grass), s where the deck's shadow falls on it, u where the player passes beneath,
// t where trees run on under it, r at the top of a ramp, the posts on it, and after a ~ the water under it (28~f: water in shade)
const tileName = (v, dark, poles) => `${v.m}${dark ? 's' : ''}${v.open ? 'u' : ''}${v.woods ? 't' : ''}${v.top ? 'r' : ''}${poles ? `-${[...poles].sort().join('')}` : ''}${v.under ? `~${v.under}` : ''}`;

// every place a deck of two squares may lie
const RANGE = { a:[9, 10], b:[20, 21], c:[9, 10, 11], west:[21, 22, 23], east:[43, 44, 45], rampA:[13, 14, 15], rampC:[54, 55, 56] };
const params = pick => { const { a, b, c, west, east, rampA, rampC } = Object.fromEntries(Object.entries(RANGE).map(([n, l], i) => [n, l[pick(i) % l.length]])); return { wide:W, left:SEAM, right:W - 1 - SEAM, runs:[a, b, c], bends:[west, east], ramps:[rampA, rampC], hedges:[HEDGE[0]] }; };
// the deck as tiles: { walls: Map cell -> { name, coll, elev } }, shadows and posts on open ground included. shut(cell): trees stand there, and hide them
function tiles(d, shut = () => false){
  const out = new Map();
  for (const [q, v] of d.cells) out.set(q, { name:tileName(v, d.dark.has(q), d.poles.get(q)), coll:v.coll, elev:v.elev });
  const under = q => (d.lies ? d.lies(q % d.wide, (q/d.wide) | 0) : null) || undefined;
  for (const [q, l] of d.poles) if (!out.has(q)) out.set(q, { name:tileName({ m:d.dark.has(q) ? 28 : 1, under:under(q) }, false, l), coll:1, elev:0 });
  for (const q of d.dark) if (!out.has(q) && !shut(q)) out.set(q, { name:tileName({ m:28, under:under(q) }), coll:0, elev:under(q) && under(q) !== 's' ? WATER : GROUND });
  return out;
}
// ---- a longer deck: over any number of squares, through towns and over a river ----
//   Nobody walks under a bend, so both bends stand on dry land, one in the first square and one in the last, and the middle run goes straight over
//   whatever lies between. What the squares hold already it keeps off: streets, openings, rocks. Towns lay their houses round it afterwards.
const FAR = 9;                                   // rows between two runs that a bend joins, at the least
const ONWARD = 1500;                             // shapes looked at
// view: { count: squares, top, foot: the rows its tiles may take, lies(x, y): as build has it, '?' where no deck may stand over the water,
//   quay: how many rows further in the middle run stays (a river ends in a line of rocks), shut(x, y): held by something else, known(name): is there such a tile, middle: [from, to], the rows the middle run is wanted in }, all in tiles of the squares laid side by side. Yields shapes that fit
function* shapes(seed, view){
  const { count, top, foot, quay = 0, lies, shut, known, middle } = view, wide = count*N, last = wide - N, low = 7 + TALL + 2, hedges = Array.from({ length:count - 1 }, (_, i) => (i + 1)*N - 2);
  // does a deck with these measures stand clear of all that is there?
  const fits = (p, b, from = 0, to = wide) => { const d = build(p), all = new Set([...d.cells.keys(), ...d.poles.keys(), ...d.dark]), [dry0, dry1] = p.dry || [p.bends[0] + 8, p.bends[p.bends.length - 1] - 3], leaves = (x, y) => !!p.turns && p.turns.some(t => t && x >= t.col - 2 && x <= t.col + 8 && (t.side === 'N' ? y < b : y > b));
    for (const q of all){ const x = q % wide, y = (q/wide) | 0; if (x < from || x >= to) continue; const v = d.cells.get(q), l = lies(x, y);
      if (!leaves(x, y) && (y < top || y > foot) || shut(x, y) || (!l && lies(x, y - 1))) return null;      // land right below water has a bank of its own,
      if (l && !lies(x, y + 1) && !all.has(q + wide)) return null;                            // also where the deck's shadow ends on that water
      if (!l && ((lies(x + 1, y) && !all.has(q + 1)) || (lies(x - 1, y) && !all.has(q - 1)))) return null;      // and where it ends beside a bank
      if (l && (l === '?' || y < runAt(p, x) - 1 || p.bends.some(c => x >= c - 2 && x <= c + 9) || (p.forks || []).some(f => x >= f.L - 2 && x <= f.R + 9) || x < dry0 || x > dry1 || (BANK.test(l) && (d.poles.has(q) || (v && v.m === 781))))) return null; }
    return d; };
  const named = d => { for (const v of tiles(d).values()) if (!known(v.name)) return false; return true; };
  if (view.snake) yield* snakes(seed, { ...view, wide, hedges, fits, named });
  let found = 0;
  if (!view.past && !view.turns) for (let n = 0; n < ONWARD; n++){
    const pick = (i, a, b) => a + hash(seed, n, i, 0x10D) % (b - a + 1), b = middle ? pick(1, ...middle) : pick(1, top + 1 + quay, foot - 6 - quay), ends = Array.from({ length:foot - low - top }, (_, i) => top + 1 + i).filter(y => Math.abs(y - b) >= FAR); if (!ends.length) continue;
    // each end close to its ramp, and the ramp close to its bend, so the rest of the square is free for houses
    const rows = [ends[pick(2, 0, ends.length - 1)], b, ends[pick(3, 0, ends.length - 1)]], bends = [pick(6, SEAM + 11, N - 11), pick(7, last + 6, last + 11)], ramps = [pick(8, Math.max(SEAM + 5, bends[0] - 9), bends[0] - 6), pick(9, bends[1] + 9, Math.min(bends[1] + 12, wide - 8 - SEAM))];
    const left = pick(4, Math.max(SEAM, ramps[0] - 8), ramps[0] - 5), right = pick(5, ramps[1] + 7, Math.min(ramps[1] + 10, wide - 1 - SEAM));
    const d = fits({ wide, left, right, runs:rows, bends, ramps, phase:pick(10, 0, 5), hedges, lies }, b); if (d && named(d)){ found++; yield d; }
  }
  // on crowded ground hardly any shape drawn at random fits: there the middle run is laid first, and then what fits at either end of it
  if (!found) for (const d of crowded(seed, { ...view, wide, low, hedges, fits, named })) yield d;
}
// A fork between the columns x0 and x1, on a road that is in row b at both its ends: the road swings away to one side, the other way leaves it to the other
// side with bends of its own, and both are back together before x1. null: this draw has no room. Each way keeps a free row from the other
const PARTS = { of:30, drawn:400, kept:16, long:46, rest:60 };      // shapes forks are drawn for, how many for each, how many forks are given; the fewest columns from where the ways part to where they join; ways drawn for the rest of the road round each
const ROUND = 1.12, DETOUR = 27, PLENTY = 1.65, STRAIGHT = 40;      // STRAIGHT: columns without a bend, past which a road looks too straight (owner); the rest measured over many of them: how long the way below is against the ride without any row of trees, the steps each row adds, and how long it should look before a shape is laid out
const reaches = (w, x0, x1, c) => { const ys = []; swingsOf(w).forEach((lo, i) => { if (c >= lo - 1 && c <= lo + 7) ys.push(w.runs[i], w.runs[i + 1]); }); if (!ys.length) ys.push(w.runs[w.bends.filter(b => c >= b + 3).length]); return [Math.min(...ys) - 1, Math.max(...ys) + 3 + TALL]; };
// the rows for its two swings: [the road's, the other way's, those the other way may have before and after its swing]
const ROWS_OF = new Map();
function rowsOf(...at){
  const key = at.join(); if (ROWS_OF.has(key)) return ROWS_OF.get(key);
  const [b, near, far, to, along, lowest, highest] = at, all = Array.from({ length:highest - lowest + 1 }, (_, i) => lowest + i), out = [];
  for (const away of all.filter(y => (along ? (y - b)*to : (b - y)*to) >= FAR)) for (const apart of all.filter(y => (y - away)*to >= FAR)){ const ends = all.filter(y => (y - near)*to >= 0 && (far - y)*to >= 0 && Math.abs(y - apart) >= FAR); if (ends.length) out.push([away, apart, ends]); }
  ROWS_OF.set(key, out); return out;
}
function forkAt(pick, L, R, b, [lowest, highest], next, may, o){
  const up = pick(2, 0, 1) === 1, to = up ? -1 : 1, near = b + to*FAR, far = up ? lowest : highest, other = up ? highest : lowest; if ((far - near)*to < 0) return null;
  // either the road swings away first and comes back last, and in between the other way has the room for a swing towards it; or the other way does, and the road swings after it
  const along = (far - near)*to >= FAR && ((other - b)*-to < FAR || pick(12, 0, 1) === 1); if (!along && (other - b)*-to < FAR) return null;
  const pairs = rowsOf(b, near, far, to, along, lowest, highest).filter(([y, z]) => may(y) && may(z)), one = (i, l) => l[pick(i, 0, l.length - 1)], least = [8, 8, 12, 10, 10], cols = []; let at = L, spare = (R - L - least.reduce((n, v) => n + v, 0)) >> 1; if (o === null && spare < 0) return null;
  // o: the first column of two squares: there the bends stand as close as they may, three in each, so both ways go over the seam between in the rows they swing to
  // (off the trees at the seams on their east side, where the way below comes through them)
  if (o !== null){ const a = L + 6 + 2*pick(3, 0, (o + 24 - L - 14) >> 1), c = a + 8 + 2*pick(4, 0, (o + 24 - a - 8) >> 1), up1 = up !== along, third = o + (pick(13, 0, 3) ? 42 : 38) + (up1 ? 2 : 0); R = o + (up ? 62 : 60) - 2*pick(5, 0, 1); const last = third + (up1 ? 8 : 10) + 2*pick(6, 0, (R - 6 - third - 10) >> 1); if (last > R - 6) return null; cols.push(a, c, third, last); }
  else for (let i = 0; i < 4; i++){ const more = pick(3 + i, 0, Math.min(spare, 5)); spare -= more; cols.push(at = next(at + least[i] + 2*more)); }
  if (cols[3] > R - (o === null ? least[4] : 6) || !pairs.length) return null;
  const [away, apart, ends] = one(8, pairs), first = one(9, ends), last = one(10, ends);
  const road = { runs:[b, away, b], bends:along ? [cols[1], cols[2]] : [cols[0], cols[3]] }, fork = { L, R, up, runs:[first, apart, last], bends:along ? [cols[0], cols[3]] : [cols[1], cols[2]] };
  for (let x = L + 7; x < R - 2; x++){ const [p, q] = reaches(road, 0, 0, x), [v, w] = reaches(fork, 0, 0, x); if (up ? w >= p - 1 : v <= q + 1) return null; }
  return { fork, road };
}
// The same shapes with swings between their ends, as a road from north to south has them: the middle run goes up and down in the squares that snake says,
// land without a town, and is back in its own row wherever it goes into another. Those with the most bends come first
const SNAKES = { of:10, drawn:60, each:12 }, WAVE = [9, 18];      // shapes they are made from, rows drawn for each, how many of them are given for every number of bends; how far a swing goes up or down
function* snakes(seed, view){
  const { top, foot, snake, wide, hedges, fits, named, shut, lies } = view; let n = 0; const all = [], forked = [], rows = Array.from({ length:foot - 6 - top }, (_, i) => top + 1 + i);
  // of two forked roads the one with more bends and no long straight stretch, as long as the way below can still be made long enough: as it runs round the curves, and with a detour for each row of trees there is room for
  const worth = g => { const d = { ...g, down:false, ramps:g.ramps.map(r => (r === null ? null : { foot:[r] })) }, l = []; for (let x = 0; x < wide; x += 2) if (room(d, x, l)) l.push(x);
    const ride = wide + g.runs.reduce((n, y, i) => n + (i ? Math.abs(y - g.runs[i - 1]) : 0), 0), long = ROUND + DETOUR*l.length/ride; const ends = [g.left, ...g.bends, g.right], straight = Math.max(...ends.map((x, i) => (i ? x - ends[i - 1] : 0)));
    return long < PLENTY ? long : PLENTY + bendsOf(g).length - Math.max(0, straight - STRAIGHT)/4; };
  for (const d of shapes(seed, { ...view, snake:null })){ if (n++ >= (view.few || (view.fork ? PARTS.of : SNAKES.of))) break;
    const p = { ...d, ramps:feetOf(d) }, west = d.turns && d.turns[0] ? d.turns[0].col : d.bends.length && d.bends[0] < N ? d.bends[0] : d.ramps[0].foot[0] - 1, east = d.turns && d.turns[1] ? d.turns[1].col : d.bends.length && d.bends[d.bends.length - 1] >= wide - N ? d.bends[d.bends.length - 1] : d.ramps[1].foot[0] - 1, b = runAt(d, Math.min(wide - N, N));
    const before = d.bends.filter(x => x <= west), after = d.bends.filter(x => x >= east && !before.includes(x)), inner = before.length;
    // the stretches it may swing in
    const parts = []; snake.forEach((may, k) => { if (!may) return; const last = parts[parts.length - 1]; if (last && last[1] === k*N - 1) last[1] = k*N + N - 1; else parts.push([k*N, k*N + N - 1]); });
    const open = parts.map(([x0, x1]) => [Math.max(x0 + 4, west + 9), Math.min(x1 - 4, east - 4)]), given = [];
    const level = [top + 1, foot - 6], where = view.fork ? open.filter(([x0, x1]) => x1 - x0 >= PARTS.long + 8) : [], off = lo => hedges.every(x => { const far = Math.max(lo - x - 4, x - lo - 7); return far >= 0 && (far === 0 || far >= APART || x >= lo + 10); });
    const next = x => { while (x < wide && !(off(x) && off(x - 2))) x += 2; return x; };      // the first column from here on where a bend keeps off the trees at the seams
    const clearAt = (x, y) => { for (const i of [-1, 0]) for (let j = y - 1; j <= y + 3 + TALL; j++) if (shut(x + i, j) || lies(x + i, j) === '?') return false; return true; };      // is there room for the road in row y where it goes over the seam before column x
    // the rows a fork can lie round: the road's own, or one that it goes into first and out of again after, in one bend or two
    const centres = rows.filter(y => (y - FAR >= level[0] && y + FAR <= level[1]) || y - 2*FAR >= level[0] || y + 2*FAR <= level[1]), parting = where.length && centres.length > 0;
    for (let t = n <= SNAKES.of ? 0 : SNAKES.drawn; t < SNAKES.drawn || parting && t < SNAKES.drawn + PARTS.drawn; t++){ const pick = (i, a, c) => a + hash(seed, n, t, i, 0x5A4) % (Math.max(a, c) - a + 1), forks = []; let ways = open, best = null;
      if (t >= SNAKES.drawn){ const s = where[pick(90, 0, where.length - 1)], count = pick(89, 0, 1) + 2, o = N*pick(88, Math.ceil((s[0] - 4)/N), Math.floor((s[1] + 5)/N) - count), more = (i, n) => 2*pick(i, 0, n);
        const [L, R] = count === 2 ? [o + (pick(87, 0, 3) ? 8 : 4), o + 58] : [next(Math.max(o + 4 + more(87, 3), s[0] + 2)), next(Math.min(o + count*N - 12 - more(86, 4), s[1] - 6))]; if (o < 0 || R - L < PARTS.long || L < s[0] || R + 5 > s[1]) continue;
        const fitting = centres.filter(y => (o < s[0] || clearAt(o, y)) && (o + count*N > s[1] || clearAt(o + count*N, y))), c = fitting.includes(b) && pick(91, 0, 2) ? b : fitting[pick(92, 0, fitting.length - 1)]; if (c === undefined) continue;
        const g = forkAt((i, a, c) => pick(100 + i, a, c), L, R, c, level, next, y => { for (let k = 1; k < count; k++) if (!clearAt(o + k*N, y)) return false; return true; }, count === 2 ? o : null); if (!g) continue;
        // into that row and out of it in the squares before and after, and the swings between lie in one square, for the way over the seam may be in their rows
        if (c !== b){ const reach = (i, p, q, lo, hi) => { const l = [...(Math.abs(p - q) >= FAR ? [[]] : []), ...rows.filter(y => Math.abs(y - p) >= FAR && Math.abs(y - q) >= FAR).map(y => [y])], v = l[pick(i, 0, l.length - 1)]; if (!v) return null; const at = [next(lo + 2*pick(i + 2, 0, v.length ? 1 : 6))]; if (v.length) at.push(next(at[0] + 12 + 2*pick(i + 4, 0, 2))); return at[at.length - 1] + 8 > hi ? null : { v, at }; };
          const a = reach(93, b, c, Math.max(o - N + 4, s[0] + s[0] % 2), o), z = reach(94, c, b, o + count*N + 4, Math.min(o + count*N + N, s[1])); if (!a || !z) continue;
          g.road.bends = [...a.at, ...g.road.bends, ...z.at]; g.road.runs = [b, ...a.v, ...g.road.runs, ...z.v, b]; }
        g.from = Math.min(g.fork.L, g.road.bends[0]) - 8; g.to = Math.max(g.fork.R, g.road.bends[g.road.bends.length - 1]) + 8;
        const own = { runs:g.road.runs, bends:g.road.bends, forks:[g.fork] }; if (!bendsOf(own).every(off)) continue;
        let free = true; for (let x = g.from + 8; x < g.to - 8 && free; x++) for (const y of runsAt(own, x)) for (let j = y - 1; j <= y + 3 + TALL && free; j++) if (shut(x, j) || lies(x, j) === '?') free = false;
        if (!free) continue;
        forks.push(g); ways = open.flatMap(o => (o !== s ? [o] : [[s[0], g.from], [g.to, s[1]]])); }
      // round a fork the rest of the road swings as often as it can
      for (let u = 0; u < (forks.length ? PARTS.rest : 1); u++){ const bends = [], runs = []; let i = 200*u;
        for (const [x0, x1] of ways){ if (forks.length && x0 === forks[0].to){ bends.push(...forks[0].road.bends); runs.push(...forks[0].road.runs.slice(1)); } const at = [], own = [];
          for (let o = ((x0/N) | 0)*N; o < x1; o += N){ const m = pick(i++, 0, 3), a = o + 10 + 2*pick(i++, 0, m > 1 ? 2 : 9); for (const x of m > 1 ? [a, a + 12 + 2*pick(i++, 0, 3)] : m ? [a] : []) if (x >= x0 && x + 4 <= x1 && !(at.length && x < at[at.length - 1] + 12)) at.push(x); }      // off the trees at the seams, and in even columns as they are: so a row of them fits right beside each
          const holds = (j, was, y) => at[j] + (y > was ? 7 : 4) <= Math.min(x1, ((at[j]/N) | 0)*N + N - 5);      // a bend that goes down takes more room
          // nothing stands in its way until the next bend, as the trees beside an opening would
          const clear = (j, y) => { for (let x = at[j]; x < Math.min(x1, j + 1 < at.length ? at[j + 1] : x1); x++) for (let r = y - 1; r <= y + 3 + TALL; r++) if (shut(x, r) || lies(x, r) === '?') return false; return true; };
          const swings = (was, y) => Math.abs(y - was) >= WAVE[0] && Math.abs(y - was) <= WAVE[1];
          for (let was = b; own.length < at.length; was = own[own.length - 1]){ const j = own.length, to = rows.filter(y => swings(was, y) && holds(j, was, y) && clear(j, y) && (at.length - j !== 2 || (swings(y, b) && holds(j + 1, y, b)))); if (to.length) own.push(to[pick(i++, 0, to.length - 1)]); else { at.splice(j, 1); if (!j && !at.length) break; } }
          // the last bend that can brings it back into its row
          for (let n = own.length - 1; n > 0; n--) if (swings(own[n-1], b) && holds(n, own[n-1], b) && (!forks.length || own.slice(0, n).every((y, j) => clear(j, y)))){ bends.push(...at.slice(0, n + 1)); runs.push(...own.slice(0, n), b); break; } }
        const g = { ...p, b, snaking:true, bends:[...before, ...bends, ...after], runs:[...d.runs.slice(0, inner + 1), ...runs, ...d.runs.slice(inner + 1)], at:t, ...(forks.length ? { forks:[forks[0].fork] } : {}) }; if (forks.length) g.worth = worth(g);
        if (bends.length && (!best || g.worth > best.worth)) best = g; }
      if (best) (forks.length ? forked : given).push(best); }
    all.push(...given); }
  let parts = 0; for (const g of forked.sort((p, q) => q.worth - p.worth)){ if (parts >= PARTS.kept) break; const d = fits(g, g.b); if (d && named(d) && riders(d, seed).filter(t => t.fork).length === FORKED){ parts++; yield d; } }
  const kept = new Map(), count = g => g.bends.length; for (const g of all.sort((p, q) => count(q) - count(p))){ if ((kept.get(count(g)) || 0) >= SNAKES.each) continue; const d = fits(g, g.b); if (d && named(d)){ kept.set(count(g), (kept.get(count(g)) || 0) + 1); yield d; } }
}
// past: the road runs past a town between its ends, whose houses need the room: then the middle run keeps as far to one side as it can.
// Where the ground is crowded with streets and water, an end may also go straight down its ramp, without a bend: that takes 13 rows, and a bend 20
const CROWDED = { drawn:260, kept:4 };         // ends drawn for each side of a middle run, and how many of them are kept
// turns: an end that leaves over the square's upper or lower edge has neither ramp nor bend of its own; columns: where such a corner may lie
function* crowded(seed, { top, foot, least = 0, turns = [null, null], columns = [[SEAM, N - 1 - SEAM], [SEAM, N - 1 - SEAM]], past = false, quay = 0, lies, shut, middle, wide, low, hedges, fits, named }){
  const last = wide - N, [from, to] = [top + 1, foot - 6], off = y => (past ? -Math.abs(y - (from + to)/2) : middle ? Math.max(0, middle[0] - y, y - middle[1]) : Math.max(0, quay - (y - from), quay - (to - y))), rows = Array.from({ length:to - from + 1 }, (_, i) => from + i), bad = (x, y) => shut(x, y) || lies(x, y) === '?';
  const free = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (bad(x, y)) return false; return true; };      // the deck alone, a first look before all of it is built
  const plan = (b, a, c, phase) => turns[0] || turns[1] ? { wide, left:a.end, right:c.end, runs:[...(a.bend ? [a.y] : []), b, ...(c.bend ? [c.y] : [])], bends:[a.bend, c.bend].filter(Boolean), ramps:[a.ramp, c.ramp], turns:[a.turn || null, c.turn || null], dry:[a.turn ? a.turn.col + 8 : (a.bend || a.ramp) + 8, c.turn ? c.turn.col - 3 : (c.bend || c.ramp) - 3], phase, hedges, lies } : ({ wide, left:a.end, right:c.end, runs:[...(a.bend ? [a.y] : []), b, ...(c.bend ? [c.y] : [])], bends:[a.bend, c.bend].filter(Boolean), ramps:[a.ramp, c.ramp], dry:[(a.bend || a.ramp) + 8, (c.bend || c.ramp) - 3], phase, hedges, lies });
  // the middle runs that have room, the best rows first, each with the ends that fit beside it
  const found = rows.sort((p, q) => off(p) - off(q) || hash(seed, p, 0xC0D) - hash(seed, q, 0xC0D)).filter(b => free(N - 1, b - 1, last, b + 3)).map(b => {
    const ys = Array.from({ length:N }, (_, y) => y).filter(y => Math.abs(y - b) >= FAR && y > top && y <= foot - low);
    return { b, ends:[0, 1].map(side => [true, false].map(bent => { const out = []; if (turns[side] ? false : bent ? !ys.length : b > foot - low) return out;
      if (turns[side]){ if (!bent && least) return out; const t = turns[side], o = side ? last : 0, [from, to] = columns[side], all = t.col === undefined ? Array.from({ length:Math.max(0, to - from - 3) }, (_, i) => o + from + i) : [o + t.col];
        for (const col of all.sort((p, q) => hash(seed, b, side, p, 0xC0A) - hash(seed, b, side, q, 0xC0A))){ const on = side ? [last, col + 4] : [col, N - 1]; if (!bent && free(on[0], b - 1, on[1], b + 3) && (t.side === 'N' ? free(col, 0, col + 4, b) : free(col, b, col + 4, N - 1))) out.push({ y:b, bend:null, ramp:null, end:side ? col - 1 : col + 3, turn:{ side:t.side, col } }); }
        return out; }
      for (let n = 0; n < CROWDED.drawn && out.length < 8*CROWDED.kept; n++){ const pick = (i, a, c) => a + hash(seed, b, side, n, i, bent ? 0xC0E : 0xC0F) % (Math.max(a, c) - a + 1), y = bent ? ys[pick(0, 0, ys.length - 1)] : b, up = y < b;
        const bend = !bent ? null : side ? pick(1, last + 6, last + 11) : pick(1, SEAM + 11, N - 11), ramp = !bent ? (side ? pick(2, last + 5, wide - 8 - SEAM) : pick(2, SEAM + 5, N - 7)) : side ? pick(2, bend + 9, Math.min(bend + 12, wide - 8 - SEAM)) : pick(2, Math.max(SEAM + 5, bend - 9), bend - 6);
        const end = side ? pick(3, ramp + 7, Math.min(ramp + 10, wide - 1 - SEAM)) : pick(3, Math.max(SEAM, ramp - 8), ramp - 5), on = bent ? [bend, bend + 4] : side ? [last, last] : [N - 1, N - 1];
        if (free(Math.min(end, on[0]), y - 1, Math.max(end, on[1]), y + 3) && free(ramp - 1, y, ramp + 2, y + low - 1) && (!bent || free(bend, up ? y : b, bend + 4, up ? b : y))) out.push({ y, bend, ramp, end }); }
      return out; })) }; });
  for (const [l, r] of [[0, 0], [0, 1], [1, 0], [1, 1]].filter(([l, r]) => 2 - l - r >= least)) for (const { b, ends:[west, east] } of found){ const A = west[l], C = east[r]; if (!A.length || !C.length) continue;
    // each end on its own, over the first and the last square
    for (let phase = 0; phase < 6; phase++){ if (!fits(plan(b, A[0], C[0], phase), b, N, last)) continue;
      const own = [A.filter(a => fits(plan(b, a, C[0], phase), b, 0, N)).slice(0, CROWDED.kept), C.filter(c => fits(plan(b, A[0], c, phase), b, last, wide)).slice(0, CROWDED.kept)];
      for (const a of own[0]) for (const c of own[1]){ const d = fits(plan(b, a, c, phase), b); if (d && named(d)) yield d; } } }
}
// A shape with the rows of trees of its open stretches (wind) running beneath it. ground: a stretch's cells, null elsewhere
function wooded(d, stretches){
  const at = build({ ...d, ramps:feetOf(d), hedges:[...d.hedges, ...stretches.flatMap(s => s.hedges)], ...(d.turns ? { bars:stretches.flatMap(s => s.bars) } : {}) }), along = q => d.down ? (q/d.wide) | 0 : q % d.wide, shut = q => stretches.some(s => along(q) >= s.from && along(q) <= s.to && s.ground[q] === Open.CLOSED);
  for (const q of at.poles.keys()) if (!at.cells.has(q) && shut(q)) at.poles.delete(q);
  return { d:at, tiles:tiles(at, shut) };
}
const SWINGS = [[[1, 2], 6], [[1], 40], [[0, 1], 6], [[0], 6]];      // how many swings each square between the ends may have, the most first, and the shapes given of each kind; none in a town
const SWING = [8, 18], BETWEEN = 14, LEAST = 12;      // how far a swing goes to the side, the rows from one to the next, and from one to the next square
// The shapes of a road from north to south over any number of squares, as shapes gives those from west to east: a run with a ramp in the first square, one
// in the last, and the straight stretch between them. left, right: the columns its tiles may take; its shadow is
// General's own grass and may fall further. towns: which squares are towns; at the ends of the road the ramp there stands by the way on, so the rest is free for houses
// through: the ends that come in from a corner have no ramp, and their squares may swing as those between the ends do: null for a ramp, {} or { col }, the column it has to be
function* shapesDown(seed, view){
  const { count, top, foot, left, right, lies, shut, known, towns = [], most = 2, through = [null, null] } = view, tall = count*N, [T0, T1] = through, hedges = [...(T0 ? [-2] : []), ...Array.from({ length:count - 1 }, (_, i) => (i + 1)*N - 2), ...(T1 ? [tall - 2] : [])], low = 7 + TALL + 2, last = tall - N;
  // as many swings as fit come first
  for (const [level, [options, each]] of SWINGS.entries()){ let found = 0; if (options[0] > most) continue;
  for (let n = 0; n < 3*ONWARD && found < each; n++){
    const pick = (i, a, b) => a + hash(seed, level, n, i, 0xD03) % (Math.max(a, b) - a + 1), sides = [pick(1, 0, 1), pick(2, 0, 1)].map(i => 'WE'[i]);
    const near = N - 6 - low, swings = Array.from({ length:count - (T0 ? 0 : 1) - (T1 ? 0 : 1) }, (_, i) => i - (T0 ? 1 : 0)).map(k => { const m = towns[k + 1] ? 0 : options[pick(20 + k, 0, options.length - 1)], o = (k + 1)*N, a = pick(k < 0 ? 18 : 40 + 2*k, SEAM + 1, SEAM + (m > 1 ? 2 : 16)); return m > 1 ? [o + a, o + a + pick(k < 0 ? 19 : 41 + 2*k, BETWEEN, N - LEAST - a)] : m ? [o + a] : []; }).flat();
    const runs = [T0 ? -FAR_OFF : towns[0] ? pick(4, near - 4, near) : pick(4, top + 1, near - APART), ...swings, T1 ? tall + FAR_OFF - 2 : last + (towns[count - 1] ? pick(5, SEAM + 2, SEAM + 6) : pick(5, SEAM + 2, foot - low))];
    if (swings.some(r => Array.from({ length:11 + TALL }, (_, j) => lies(N >> 1, r - 2 + j)).some(l => l && l !== 'f'))) continue;      // over a bank only a straight stretch
    const links = [T0 && T0.col !== undefined ? T0.col : pick(3, left, right - 4)]; for (let k = 0; k < swings.length; k++){ const c = links[k], to = Array.from({ length:right - 5 - left }, (_, x) => left + 2 + x).filter(x => Math.abs(x - c) >= SWING[0] && Math.abs(x - c) <= SWING[1]); if (!to.length) break; links.push(k === swings.length - 1 && T1 && to.includes(T1.col) ? T1.col : to[pick(60 + k, 0, to.length - 1)]); }
    if (links.length <= swings.length || (T1 && T1.col !== undefined && links[swings.length] !== T1.col)) continue;
    const at = i => links[i ? links.length - 1 : 0], ramps = [0, 1].map(i => through[i] ? null : sides[i] === 'W' ? at(i) - (i ? 6 : 8) - pick(6 + i, 0, 4) : at(i) + 7 + pick(6 + i, 0, 4)), ends = [0, 1].map(i => through[i] ? null : ramps[i] + (sides[i] === 'W' ? -pick(8 + i, 5, 8) : pick(8 + i, 7, 10)));
    if ([0, 1].some(i => !through[i] && (ends[i] < left || ends[i] > right || (sides[i] === 'W' ? at(i) + 6 : at(i) - 2) > right || (sides[i] === 'E' && at(i) - 2 < left)))) continue;
    const d = build({ down:true, wide:N, tall, links, runs, sides, ramps, ends, phase:pick(10, 0, 5), hedges, lies }); let ok = true;
    for (const q of new Set([...d.cells.keys(), ...d.poles.keys(), ...d.dark])){ const x = q % N, y = (q/N) | 0; if (x < left || x > (d.cells.has(q) || d.poles.has(q) ? right : N - EDGE - 2) || (y < top && !T0) || (y > last + foot && !T1) || shut(x, y)) { ok = false; break; }
      // over water only the stretches between the ramps, with every row the same from side to side; those over a bank are straight already
      const l = lies(x, y); if (l && (l === '?' || /[we]/.test(l) || y < runs[0] + 13 || y > runs[runs.length - 1] - 5 || l !== lies(linkAt(d, y), y))) { ok = false; break; } }
    if (!ok) continue;
    for (const v of tiles(d).values()) if (!known(v.name)){ ok = false; break; }
    if (ok){ found++; yield d; }
  } }
}
// The ground below a stretch of open squares of a longer deck. d: a shape (shapes), first .. last: the squares; ports: per square of the row, the rows of
// its openings W and E and the columns of N and S. Rows of trees from the deck's far side to the edge, each with a gap at one end, send the way below
// back and forth under the deck until it is long enough; then clumps grow. Returns { from, to: its columns, hedges: under the deck, ground: for the whole row, walk, ride, short: how
// many steps the way below lacks }, or null where something would be cut off. shut(x, y): trees stand there anyway. more: steps it has to be longer than it would else
const ENOUGH = 1.55;                            // the way below against the ride: a little over LONGER
const MIDDLE = [10, 21];                        // where the middle run goes over open land, so rows of trees fit on both sides of it
const GAP = [4, 6], APART = 4, ROWS = 16, PAIR = 26;       // how wide a gap is, the tiles between two rows of trees, and the places tried for each; PAIR: how far apart two that go together may stand
// may a row of trees stand in columns x to x + 3 (rows, below a road from north to south)? Off the ramps, the seams and the other rows, and right
// beside a bend or well off it
const POSTS = 4 + TALL;      // rows a pair of posts takes
const room = (d, x, rows) => ![...d.hedges, ...rows].some(h => Math.abs(h - x) < 4 + APART) && x > APART + 1 && (d.down
  ? x > d.runs[0] + 6 + POSTS && x + 3 < d.runs[d.runs.length - 1] - 3 - APART && d.runs.slice(1, -1).every(r => x + 3 < r - 3 || x > r + 6 + TALL)
  : x < d.wide - 5 - APART && !feetOf(d).some(r => r !== null && x <= r + 4 + APART && x + 3 >= r - 3 - APART) && !(d.turns || []).some((t, i) => t && (i ? x + 3 > t.col - 3 - APART : x < t.col + 7 + APART)) && (d.snaking ? !bendsOf(d).some(lo => { const off = Math.max(lo - x - 4, x - lo - 7); return off < 0 || (off && off < APART && x < lo + 10); })      // its curves and all
    : !d.bends.some(b => { const off = Math.max(b - x - 4, x - b - 7); return off !== 0 && off < APART; })));
function wind(d, seed, first, last, ports, shut = () => false, more = 0){
  // along the road and across it: x and y, or y and x where it runs from north to south
  const { wide:W, tall:T, down } = d, k = (x, y) => y*W + x, at = (a, c) => down ? k(c, a) : k(a, c), size = W*T, along = q => down ? (q/W) | 0 : q % W;
  const from = first*N, to = last*N + N - 1, mid = a => down ? linkAt(d, a) + 1 : runAt(d, a), upper = a => down ? mid(a) : Math.min(...runsAt(d, a)), lower = a => down ? mid(a) : Math.max(...runsAt(d, a)), rows = [], p = { ...d, ramps:feetOf(d) };
  const [BACK, ON, LOW, TOP] = down ? 'NSWE' : 'WENS', inside = q => along(q) >= from && along(q) <= to;
  const has = [first === 0 && !!d.ramps[0], (last + 1)*N === (down ? T : W) && !!d.ramps[1]];      // which ramps stand in it
  const bent = [first === 0, (last + 1)*N === (down ? T : W)].map((v, i) => (v && d.turns && d.turns[i]) || null), leave = (t, c) => k(c, t.side === 'N' ? 0 : N - 1);      // and which corners
  const rim = []; for (let a = from; a <= to; a++) for (let c = 0; c < N; c++) if (down ? shut(c, a) : shut(a, c)) rim.push([a, c]);
  const lay = rows => {
    const bars = rows.filter(r => r.bar), at0 = build({ ...p, hedges:[...d.hedges, ...rows.filter(r => !r.bar).map(r => r.a)], bars:bars.map(r => r.bar) }), ground = new Uint8Array(size).fill(Open.OPEN), set = (a0, c0, a1, c1, v) => { for (let c = c0; c <= c1; c++) for (let a = Math.max(from, a0); a <= Math.min(to, a1); a++) if (v === Open.OPEN || !at0.cells.has(at(a, c))) ground[at(a, c)] = v; };
    set(from, 0, to, EDGE - 1, Open.CLOSED); set(from, N - EDGE, to, N - 1, Open.CLOSED);
    for (let n = first; n <= last + 1; n++) set(n*N - EDGE, 0, n*N + EDGE - 1, N - 1, Open.CLOSED);
    for (const r of rows) if (r.bar) set(r.a0, r.bar.y, r.a1, r.bar.y + 3, Open.CLOSED); else set(r.a, r.c0, r.a + 3, r.c1, Open.CLOSED);
    for (const [a, c] of rim) set(a, c, a, c, Open.CLOSED);
    for (let n = first; n <= last; n++){ const o = ports[n], a = n*N; for (const c of o[BACK] || []) set(a, c, a + EDGE - 1, c, Open.OPEN); for (const c of o[ON] || []) set(a + N - EDGE, c, a + N - 1, c, Open.OPEN);
      for (const c of o[LOW] || []) set(a + c, 0, a + c, EDGE - 1, Open.OPEN); for (const c of o[TOP] || []) set(a + c, N - EDGE, a + c, N - 1, Open.OPEN); }
    for (const q of at0.poles.keys()) if (!at0.cells.has(q) && ground[q] === Open.CLOSED) at0.poles.delete(q);
    return { at:at0, ground, wall:tiles(at0) };
  };
  const keep = new Set(), near = keeper(keep, W), nearBy = (a0, c0, a1, c1) => down ? near(c0, a0, c1, a1) : near(a0, c0, a1, c1);
  d.ramps.forEach((r, i) => { if (has[i]) near(r.foot[0] - 2, r.foot[1] - 1, r.foot[0] + 3, r.foot[1] + 3); });
  for (let n = first; n <= last; n++){ const o = ports[n], a = n*N; if (o[BACK]) nearBy(a, o[BACK][0], a + EDGE + 2, o[BACK][4]); if (o[ON]) nearBy(a + N - EDGE - 3, o[ON][0], a + N - 1, o[ON][4]);
    if (o[LOW]) nearBy(a + o[LOW][0], 0, a + o[LOW][4], EDGE + 2); if (o[TOP]) nearBy(a + o[TOP][0], N - EDGE - 3, a + o[TOP][4], N - 1); }
  // the way to each ramp from the edge its road comes in by
  if (!down){ if (has[0] && ports[first].W) near(0, ports[first].W[0], p.ramps[0] + 2, ports[first].W[4]);
    if (has[1] && ports[last].E) near(p.ramps[1] - 1, ports[last].E[0], W - 1, ports[last].E[4]); }
  const gate = (i, a, n, side) => has[i] ? [0, 1].map(() => k(...d.ramps[i].foot)) : bent[i] ? [k(ports[n][bent[i].side].map(c => c + n*N)[2], bent[i].side === 'N' ? 0 : N - 1), leave(bent[i], bent[i].col + 2)] : [at(a, ports[n][side][2]), at(a, mid(a))], [[start, above], [goal, beyond]] = [gate(0, from, first, BACK), gate(1, to, last, ON)];      // where the two ways come in and go out
  const floor = steps([above], q => q === goal || (inside(q) && onDeck(d, q)), W, T), ride = floor[beyond], least = AIM*ride + more;
  const measure = l => { const under = beneathOf(l.at, l.wall, l.ground), own = q => inside(q) && under(q), far = steps([start], own, W, T); for (let q = 0; q < size; q++) if (far[q] < 0 && own(q)) return -1; return far[goal]; };
  let laid = lay(rows), walk = measure(laid); if (walk < 0) return null;
  for (let turn = 0; walk < least && turn < 3*(last - first + 1); turn++){
    let best = null;
    // between swings there are few places for a row, so all of them are tried
    const spots = d.snaking ? Array.from({ length:(to - from - 2) >> 1 }, (_, i) => from + 2*i).filter(a => room(d, a, rows.filter(r => !r.bar).map(r => r.a))) : null;
    const width = (low, wide) => [low ? EDGE + wide : 0, low ? N - 1 : N - 1 - EDGE - wide], fitsRow = (a, c0, c1) => { for (let c = c0; c <= c1; c++) for (let i = 0; i < 4; i++) if (keep.has(at(a + i, c))) return false; return true; };
    for (let n = 0; n < (spots ? 4*spots.length : (down ? 3 : 1)*ROWS*(last - first + 1)); n++){
      const a = spots ? spots[n >> 2] : 2*(((from + hash(seed, turn, n, 1) % (to - from - 2))/2) | 0), low = spots ? n & 1 : hash(seed, turn, n, 2) % 2, wide = spots ? GAP[n >> 1 & 1] : down ? GAP[0] : GAP[0] + hash(seed, turn, n, 3) % (GAP[1] - GAP[0] + 1), c0 = low ? EDGE + wide : 0, c1 = low ? N - 1 : N - 1 - EDGE - wide;
      if (a < from || a + 3 > to || (low ? c0 > upper(a) - (down || spots ? 3 : 1) : c1 < lower(a) + (down ? 5 : 3)) || !room(d, a, rows.filter(r => !r.bar).map(r => r.a))) continue;
      let ok = true; for (let c = c0; c <= c1 && ok; c++) for (let i = 0; i < 4; i++) if (keep.has(at(a + i, c))) ok = false; if (!ok) continue;
      const l = lay([...rows, { a, c0, c1 }]), w = measure(l); if (w > (best ? best.w : walk)) best = { w, l, row:{ a, c0, c1 } };
    }
    // beside a corner's way out also rows from side to side, which run on beneath it
    for (const [e, t] of bent.entries()) if (t) for (let y = EDGE; y + 3 < N - EDGE; y++) for (const low of [0, 1]) for (const wide of GAP){
      const o = (e ? last : first)*N, v = runAt(d, o + (e ? 0 : N - 1)), a0 = low ? o + EDGE + wide : o, a1 = low ? o + N - 1 : o + N - 1 - EDGE - wide; if (a0 > t.col - 2 || a1 < t.col + 6 || (t.side === 'S' ? y < v + 7 || y + 3 > N - 3 - APART : y + 3 > v - 3 || y < 2 + APART) || rows.some(r => r.bar && Math.abs(r.bar.y - y) < 4 + APART)) continue;
      let ok = true; for (let a = a0; a <= a1 && ok; a++) for (let i = 0; i < 4; i++) if (keep.has(at(a, y + i))) ok = false; if (!ok) continue;
      const row = { bar:{ y, col:t.col }, a0, a1 }, l = lay([...rows, row]), w = measure(l); if (w > (best ? best.w : walk)) best = { w, l, row };
    }
    // where no single row makes it longer, two in turn, with their gaps at either end
    if (!best && spots) for (const a of spots) for (const b of spots) if (b >= a + 4 + APART && b < a + PAIR) for (const low of [0, 1]){
      const pair = [[a, low], [b, 1 - low]].map(([a, low]) => { const [c0, c1] = width(low, GAP[0]); return { a, c0, c1, low }; }); if (!pair.every(r => fitsRow(r.a, r.c0, r.c1) && !(r.low ? r.c0 > upper(r.a) - 3 : r.c1 < lower(r.a) + 3))) continue;
      const l = lay([...rows, ...pair]), w = measure(l); if (w > (best ? best.w : walk)) best = { w, l, row:pair[0], more:pair[1] };
    }
    if (!best) break; rows.push(best.row, ...(best.more ? [best.more] : [])); laid = best.l; walk = best.w;
  }
  const grown = clumps({ d:laid.at, wall:laid.wall, ground:laid.ground, keep, seed, W, from, to, start, goal, least });
  return { short:Math.max(0, ENOUGH*ride + more - grown.walk), spare:grown.walk - ENOUGH*ride, from, to, hedges:rows.filter(r => !r.bar).map(r => r.a), bars:rows.filter(r => r.bar).map(r => r.bar), ground:laid.ground, walk:grown.walk, ride, taken:grown.taken };
}
// all tiles any deck needs, by name: the tileset's metatiles
function names(){
  const all = new Map(); for (const d of samples()) for (const v of tiles(d).values()) if (v.name !== '28') all.set(v.name, v);
  return [...all.values()].sort((a, b) => a.name < b.name ? -1 : 1);
}
// shapes that between them hold every tile and every pair of tiles: all those over two squares, and longer ones over a river as wide as may be, its
// banks in every place a post doesn't stand. Each also with the posts that short bends had at first (stands): the tileset keeps their tiles, so no number in it changes
function* samples(){ for (const d of sampled()){ yield d; if (!d.down && !d.forks) yield build({ ...d, ramps:feetOf(d), stands:true }); } }
function* sampled(){
  const lists = Object.values(RANGE), total = lists.reduce((n, l) => n*l.length, 1);
  for (let n = 0; n < total; n++){ let r = n; yield build(params(i => { const v = r % lists[i].length; r = (r/lists[i].length) | 0; return v; })); }
  for (let n = 0; n < LONG; n++){
    const from = N + 4 + hash(n, 1) % 10, to = 2*N - 5 - hash(n, 2) % 10, lies = (x, y) => x < from || x > to ? null : x === from ? 'w' : x === to ? 'e' : 'f';
    for (const d of shapes(hash(n, 0x5A), { count:3, top:3, foot:N - 4, lies, shut:() => false, known:() => true })){ yield d; break; } }
  // and over open land, with rows of trees beneath wherever wind may put them
  for (let n = 0; n < ROWED; n++) for (const d of shapes(hash(n, 0x3A), { count:3, top:3, foot:N - 4, lies:() => null, shut:() => false, known:() => true, middle:MIDDLE })){
    const rows = []; for (let k = 0; k < 60; k++){ const x = 2*(hash(n, k, 0x0A) % (d.wide/2)); if (room(d, x, rows)) rows.push(x); }
    yield build({ ...d, ramps:d.ramps.map(r => r.foot[0]), hedges:[...d.hedges, ...rows] }); break; }
  // where the road forks
  for (let n = 0; n < PARTED; n++){ const count = 4 + n % 3; for (const d of shapes(hash(n, 0x3C), { count, top:3, foot:N - 4, lies:() => null, shut:() => false, known:() => true, middle:MIDDLE, snake:Array(count).fill(true), fork:true, few:2 })){ if (!d.forks) break;
    const rows = []; for (let k = 0; k < 90; k++){ const x = 2*(hash(n, k, 0x0C) % (d.wide/2)); if (room(d, x, rows)) rows.push(x); }
    yield build({ ...d, ramps:feetOf(d), hedges:[...d.hedges, ...rows] }); } }
  // the same from north to south
  for (let n = 0; n < ROWED; n++) for (const d of shapesDown(hash(n, 0x3B), { count:3, top:3, foot:N - 4, left:3, right:N - 4, lies:() => null, shut:() => false, known:() => true })){
    const rows = []; for (let k = 0; k < 60; k++){ const y = 2*(hash(n, k, 0x0B) % (d.tall/2)); if (room(d, y, rows)) rows.push(y); }
    yield build({ ...d, ramps:d.ramps.map(r => r.foot[0]), hedges:[...d.hedges, ...rows] }); break; }
  // and over a river
  for (let n = 0; n < ROWED; n++){ const broad = n % 2, from = N + 4 + (broad ? 0 : hash(n, 3) % 10), to = 2*N - 5 - (broad ? 0 : hash(n, 4) % 10), lies = (x, y) => y < from || y > to + 1 ? null : y === from ? 'n' : y > to ? 's' : 'f';
    for (const d of shapesDown(hash(n, 0x5B), { count:3, top:3, foot:N - 4, left:3, right:N - 4, lies, shut:() => false, known:() => true, most:broad })){ yield d; break; } }
}

// Steps from a start over both squares. ride: on the deck, else on the ground, where the ramps are shut to walkers
function steps(from, open, W = 2*N, H = N){
  const far = new Int32Array(W*H).fill(-1), q = [...from]; for (const c of from) far[c] = 0;
  for (const c of q) for (const [dx, dy] of DIRS){ const x = c % W + dx, y = ((c/W) | 0) + dy, o = y*W + x; if (x < 0 || y < 0 || x >= W || y >= H || far[o] >= 0 || !open(o)) continue; far[o] = far[c] + 1; q.push(o); }
  return far;
}
// The ground below: Open.OPEN or CLOSED per cell of both squares, the seam's opening, and how long the two ways are; null where the clumps leave no good way
function below(d, seed, ports){
  const wall = tiles(d), k = (x, y) => y*W + x, [, b] = d.runs, [west, east] = d.bends, ground = new Uint8Array(W*H).fill(Open.OPEN), closed = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!d.cells.has(k(x, y))) ground[k(x, y)] = Open.CLOSED; };
  closed(0, 0, W - 1, EDGE - 1); closed(0, H - EDGE, W - 1, H - 1); closed(0, 0, EDGE - 1, H - 1); closed(W - EDGE, 0, W - 1, H - 1);
  closed(HEDGE[0], 0, HEDGE[1], H - 1); closed(west - 4, b - 1, west - 1, H - 1); closed(east + 7, b - 1, east + 10, H - 1);      // trees part the ground at both ends of the middle run
  const seam = ports.seam; if (seam[0] < b + 4) return null;      // the way over the seam lies south of the deck
  for (const y of seam) for (let x = HEDGE[0]; x <= HEDGE[1]; x++) ground[k(x, y)] = Open.OPEN;
  for (const y of ports.W) for (let x = 0; x < EDGE; x++) ground[k(x, y)] = Open.OPEN;
  for (const y of ports.E) for (let x = W - EDGE; x < W; x++) ground[k(x, y)] = Open.OPEN;
  for (const q of d.poles.keys()) if (!d.cells.has(q) && ground[q] === Open.CLOSED) d.poles.delete(q);
  const feet = d.ramps.map(r => k(...r.foot)), keep = new Set(), near = keeper(keep, W);
  for (const r of d.ramps) near(r.foot[0] - 2, r.foot[1] - 1, r.foot[0] + 3, r.foot[1] + 3);
  near(0, ports.W[0], d.ramps[0].foot[0] + 2, ports.W[4]); near(d.ramps[1].foot[0] - 1, ports.E[0], W - 1, ports.E[4]); near(HEDGE[0] - 3, seam[0], HEDGE[1] + 3, seam[4]);
  const ride = steps([feet[0]], q => q === feet[1] || onDeck(d, q))[feet[1]], at = clumps({ d, wall, ground, keep, seed, W, from:0, to:W - 1, start:feet[0], goal:feet[1], least:AIM*ride });
  return at.walk < AIM*ride ? null : { ground, walk:at.walk, ride, taken:at.taken };
}
const keeper = (keep, W) => (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) keep.add(y*W + x); };
const onDeck = (d, q) => d.cells.has(q) && (FLOOR.has(d.cells.get(q).m) || d.cells.get(q).m === LANDING);
// may whoever walks below stand here? wall: the deck's tiles (tiles)
const beneathOf = (d, wall, ground) => q => { const v = d.cells.get(q); return v ? v.open : !(wall.has(q) && wall.get(q).coll) && ground[q] === Open.OPEN; };
// What clumps of trees look like (owner: "more creative with the tree clump shapes"); each is laid as it is, turned round or upside down
const CLUMP = [
  ['  ######  ', ' ######## ', '####  ####', '###    ###', '##      ##', '##        ', '###       ', ' ###      '],
  ['#####    ', '#######  ', '   #####', '     ####', '      ###', '     ###', '   ####  ', '   ##    '],
  ['   ##   ', '  ####  ', ' ###### ', '########', '########', ' ###### ', '  ###   '],
  ['##        ', '####      ', ' #####    ', '   #####  ', '     #####', '       ###', '        ##'],
  ['   ##### ', '  #######', '  ###  ##', '  ####   ', '   ##### ', '     ####', '##   ####', '######## ', ' #####   '],
  ['   #####   ', ' ######### ', '####   ####', '###     ###', '##       ##', '##       ##', '###        ', '#####  ##  ', ' ########  ', '   ####    '],
  ['###########', ' ######### ', '    ###    ', '    ###    ', '   ####    ', '   ##      '],
  ['  ### ', ' #####', '######', '####  ', ' ##   '],
  ['  ###      ###  ', ' #####   #######', '################', '###  ######  ###'],
  ['##            ##', '####        ####', '######    ######', '################'],
  ['##       ##', '###     ###', ' ####  ### ', '  ####### ', '    ####  ', '     ##   ']];
const RAGGED = 2;      // one in so many of them is a small bump on the edge of trees that stand there already
// Trees grow in clumps in the columns from .. to, as long as all the open ground stays joined, two tiles wide at least. They change ground.
// start, goal: the way below runs between them, and until it takes the least steps only clumps that make it longer are let in; any others after that, or once half have been tried
function clumps({ d, wall, ground, keep, seed, W, from, to, start, goal, least }){
  const { down, tall:H } = d, [x1, y1, x2, y2] = down ? [0, from, W - 1, to] : [from, 0, to, H - 1], [wideness, height] = [x2 - x1 + 1, y2 - y1 + 1];
  const k = (x, y) => y*W + x, under = beneathOf(d, wall, ground), span = to - from + 1, inside = q => q % W >= x1 && q % W <= x2 && q >= y1*W && q < (y2 + 1)*W, own = q => inside(q) && under(q);
  const free = q => ground[q] === Open.OPEN && !wall.has(q) && !keep.has(q), all = Array.from({ length:W*H }, (_, q) => q).filter(q => inside(q) && free(q)).length; let taken = 0;
  const wide = q => { const x = q % W, y = (q/W) | 0; for (const [ox, oy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) if ([0, 1].every(j => [0, 1].every(i => own(k(x + ox + i, y + oy + j))))) return true; return false; };
  let walk = steps([start], own, W, H)[goal];
  const tries = CLUMPS*span/(2*N);
  for (let n = 0; n < tries && taken < WOODED*all; n++){
    const bump = n % RAGGED === 0, kind = CLUMP[hash(seed, n, 1) % CLUMP.length], [mirror, turned] = [hash(seed, n, 2) % 2, hash(seed, n, 3) % 2], w = bump ? 2 + hash(seed, n, 1) % 4 : Math.max(...kind.map(l => l.length)), h = bump ? 1 + hash(seed, n, 2) % 2 : kind.length, add = [];
    const x0 = x1 + EDGE + hash(seed, n, 4) % (wideness - 2*EDGE - w), y0 = y1 + EDGE + hash(seed, n, 5) % (height - 2*EDGE - h), has = (i, j) => bump || kind[turned ? h - 1 - j : j][mirror ? w - 1 - i : i] === '#';
    let ok = true, joins = 0; for (let j = 0; j < h && ok; j++) for (let i = 0; i < w && ok; i++) if (has(i, j)){ const q = k(x0 + i, y0 + j); if (ground[q] === Open.CLOSED && !d.cells.has(q)) continue; if (!free(q)) ok = false; else add.push(q); }
    if (ok && bump) for (const q of add) for (const o of [q - 1, q + 1, q - W, q + W]) if (inside(o) && ground[o] === Open.CLOSED && !d.cells.has(o)) joins++;
    // no tree's top under the deck or in its shade, unless the trees go on north of it
    const topped = q => { let o = q - W; if (!wall.has(o) && !d.cells.has(o)) return true; while (o >= 0 && (wall.has(o) || d.cells.has(o))) o -= W; return o < 0 || ground[o] === Open.CLOSED; };
    if (ok && !add.every(topped)) continue;
    if (!ok || (bump ? joins < 2 : add.length < 6)) continue;
    for (const q of add) ground[q] = Open.CLOSED;
    // nothing is cut off, and no way pinches to a single tile beside the clump
    const far = steps([start], own, W, H), round = []; for (let y = y0 - 3; y < y0 + h + 3; y++) for (let x = x0 - 3; x < x0 + w + 3; x++) if (x >= x1 && y >= y1 && x <= x2 && y <= y2 && ground[k(x, y)] === Open.OPEN && under(k(x, y))) round.push(k(x, y));
    let lost = false; for (let q = 0; q < W*H && !lost; q++) if (far[q] < 0 && own(q)) lost = true;
    if (lost || (walk < least && n < tries/2 && far[goal] <= walk) || !round.every(wide)) for (const q of add) ground[q] = Open.OPEN; else { taken += add.length; walk = far[goal]; }
  }
  return { walk, taken:taken/all };
}

// The deck over squares west and east of a seam, for the solver: what lies in each square, in its own cells. null: no place found
// ports: the rows of the openings W, E and seam, five each: the road's three and a tile of grass on either side
function place(seed, ports){
  for (let n = 0; n < TRIES; n++){
    const s = hash(seed, n, 0xDEC), d = build(params(i => hash(s, i))), under = below(d, s, ports); if (!under) continue;
    const wall = tiles(d, q => under.ground[q] === Open.CLOSED), half = i => q => ((q % W)/N | 0) === i, own = q => ((q/W) | 0)*N + q % W % N, spot = ([x, y]) => [x % N, y], people = riders(d, s);
    const squares = [0, 1].map(i => ({ walls:new Map([...wall].filter(([q]) => half(i)(q)).map(([q, v]) => [own(q), v])), ground:Uint8Array.from({ length:N*N }, (_, c) => under.ground[((c/N) | 0)*W + i*N + c % N]),
      openings:{ W:(i ? ports.seam : ports.W).map(y => y*N), E:(i ? ports.E : ports.seam).map(y => y*N + N - 1) },
      deck:{ side:i ? 'W' : 'E', seam:[d.runs[1], d.runs[1] + 1], ramp:{ foot:spot(d.ramps[i].foot), landing:d.ramps[i].landing.map(spot), top:d.ramps[i].top.map(spot) }, ...ridersOf(people, i) } }));
    return { squares, walk:under.walk, ride:under.ride, wooded:under.taken, plan:d };
  }
  return null;
}

// The trainers on a deck, one to a square: { n: the square, x, y: in its own cells, face, sight }. Each stands in one of the two lanes of a
// straight stretch and looks along it, so whoever takes the other lane gets past unseen. They keep off the bends and the ramps, and what they
// see stays in their own square (the game knows a square's people only once the player is in it). They change lanes from one to the next.
// Where the road forks both ways have some of their own, the shorter way more (owner), and two and one (fork: true). Nobody else stands in the squares it lies in
const FORKED = 3;
const SIGHT = 3, ROOM = 2, RAMP = 3, OFFING = 8;      // OFFING: this far from a seam the player doesn't see them appear
function riders(d, seed){
  const { runs, bends, wide, down } = d, out = [], feet = feetOf(d), ends = (w, x0, x1) => w.runs.map((y, i) => [i ? w.bends[i - 1] + (w.runs[i] > w.runs[i - 1] ? 7 : 5) : x0, i < w.bends.length ? w.bends[i] - 1 : x1, y]);
  // each straight stretch: from, to, its first lane, and the ramp that leaves it
  const straight = down ? [...d.links.map((L, i) => [runs[i] + 7, runs[i + 1] - 5, L + 1, null, true]), ...runs.slice(1, -1).map((y, i) => [Math.min(d.links[i], d.links[i + 1]) + 5, Math.max(d.links[i], d.links[i + 1]) - 1, y, null, false])] : ends(d, d.left + 2, d.right - 2).map((l, i) => [...l, [...(i === 0 ? [feet[0]] : []), ...(i === bends.length ? [feet[1]] : [])].filter(r => r !== null)]);
  // where a trainer may stand in square n, those furthest from its seams first
  const places = (n, straight) => { const all = [];
    straight.forEach(([a, b, lane, ramp, along = false]) => { const o = down && !along ? 0 : n*N; if (down && !along && ((lane/N) | 0) !== n) return; for (let x = Math.max(a, o); x <= Math.min(b, o + N - 1); x++) for (const [face, dx] of along ? [['N', -1], ['S', 1]] : [['W', -1], ['E', 1]]){
      const eye = x + dx*SIGHT, from = Math.min(x, eye), to = Math.max(x, eye); if (from - ROOM < a || to + ROOM > b || from < o || to > o + N - 1) continue;
      if (ramp && ramp.some(r => to >= r - RAMP && from <= r + 1 + RAMP)) continue;
      const off = down && !along ? lane - n*N : x - o; all.push({ x, face, lane, along, off:Math.min(OFFING, off, N - 1 - off) }); } });
    return all; };
  const post = (n, all, more = {}) => { const far = Math.max(...all.map(t => t.off)), best = all.filter(t => t.off === far), t = best[hash(seed, n, 0x71D) % best.length], lane = t.lane + (out.length % 2)*(t.along ? 2 : 1);      // from north to south there are three lanes: an outer one
    out.push({ n, ...(t.along ? { x:lane, y:t.x - n*N } : down ? { x:t.x, y:lane - n*N } : { x:t.x - n*N, y:lane }), face:t.face, sight:SIGHT, ...more }); };
  const [fork] = d.forks || [], split = fork && ((k, w) => ends(w, fork.L + 7, fork.R - 3).map(([a, b, y]) => [Math.max(a, fork.L + 7), Math.min(b, fork.R - 3), y]).filter(([a, b]) => b > a));
  const ways = fork ? [split(0, d), split(1, fork)].map((l, i) => ({ l, long:legLength(d, i) })).sort((a, b) => a.long - b.long) : [];
  for (let n = 0; n < (down ? d.tall : wide)/N; n++){
    if (fork && (n + 1)*N > fork.L && n*N < fork.R + 5) continue;
    const all = places(n, straight); if (all.length) post(n, all); }
  // as far apart as they can, off the seams where there is room
  ways.forEach(({ l }, i) => { const all = []; for (let n = (fork.L/N) | 0; n*N < fork.R; n++) all.push(...places(n, l).map(t => [n, t])); const far = Math.max(...all.map(([, t]) => t.off)), best = all.filter(([, t]) => t.off >= Math.min(far, SIGHT)).sort((a, b) => a[1].x - b[1].x); if (!best.length) return;
    const [a, z] = [best[0], best[best.length - 1]], mid = (fork.L + fork.R)/2; for (const [n, t] of i ? [best.reduce((a, b) => (Math.abs(b[1].x - mid) < Math.abs(a[1].x - mid) ? b : a))] : z[1].x - a[1].x > 2*SIGHT + 2 ? [a, z] : [a]) post(n, [t], { fork:true }); });
  return out.sort((a, b) => a.n - b.n);
}
// how many steps the road (0) or its other way (1) has from where they part to where they join
const legLength = (d, i) => { const { L, R, runs, bends } = d.forks[0], y = runAt(d, L), z = runAt(d, R), own = i ? [y, ...runs, z] : [y, ...d.bends.map((b, k) => [b, d.runs[k + 1]]).filter(([b]) => b > L && b < R).map(([, r]) => r)]; return R - L + own.reduce((n, r, k) => n + (k ? Math.abs(r - own[k - 1]) : 0), 0); };
const ridersOf = (all, n) => { const own = all.filter(t => t.n === n).map(({ x, y, face, sight, fork }) => ({ x, y, face, sight, ...(fork ? { fork } : {}) })); return own.length ? { riders:own } : {}; };
const seenBy = t => Array.from({ length:t.sight + 1 }, (_, k) => [t.x + (t.face === 'W' ? -k : t.face === 'E' ? k : 0), t.y + (t.face === 'N' ? -k : t.face === 'S' ? k : 0)]);      // where a trainer stands, and what they see
// Who offers the timed ride beside a ramp's foot: { x, y, face } on open grass, off everybody's way; null: no room
function host(blocks, n, foot){
  const open = (x, y) => x >= 0 && y >= 0 && x < n && y < n && !(blocks[y*n + x] >> 10 & 3) && [0, GROUND].includes(blocks[y*n + x] >> 12), RING = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
  for (const [dx, face] of [[2, 'W'], [-1, 'E'], [3, 'W'], [-2, 'E']]) for (const down of [0, 1, 2]){
    const x = foot[0] + dx, y = foot[1] + down; if (!open(x, y) || !open(x + (dx > 0 ? -1 : 1), y) || ![1, 28].includes(blocks[y*n + x] & 0x3ff)) continue;
    // the tiles round this one stay joined without it
    const ring = RING.map(([i, j]) => open(x + i, y + j)), parts = ring.filter((v, k) => v && !ring[(k + 7) % 8]).length; if (parts <= 1) return { x, y, face }; }
  return null;
}

// how many steps it is from foot to foot over a deck, or to where a leg of it goes on in the next
function rideOf(d){
  const k = ([x, y]) => y*d.wide + x, out = i => d.turns && d.turns[i] ? [d.turns[i].col + 2, d.turns[i].side === 'N' ? 0 : N - 1] : [linkAt(d, i ? d.tall - 1 : 0) + 2, i ? d.tall - 1 : 0], [a, b] = d.ramps.map((r, i) => k(r ? r.foot : out(i))), far = new Map([[a, 0]]), q = [a];
  for (const c of q) for (const o of [c - 1, c + 1, c - d.wide, c + d.wide]){ const v = d.cells.get(o); if (!far.has(o) && (o === b || (v && !v.coll && (FLOOR.has(v.m) || v.m === LANDING)))){ far.set(o, far.get(c) + 1); q.push(o); } }
  return far.get(b);
}

const api = { roadsOf, shapesDown, linkAt, runAt, runsAt, MIDDLE, place, wind, wooded, riders, ridersOf, seenBy, host, rideOf, shapes, samples, build, below, tiles, names, steps, params, RANGE, N, W, H, SEAM, HIGH, BOTH, GROUND, WATER, LONGER, HEDGE };
if (node) module.exports = api; else root.OverworldDeck = api;
if (node && require.main === module && process.argv.includes('--names')) console.log(JSON.stringify(names()));
})(typeof self !== 'undefined' ? self : this);
