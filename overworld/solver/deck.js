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
const SEAM = 8, HIGH = 4, BOTH = 15, GROUND = 3, WATER = 1, BANK = /[we]/;
const LONGER = 1.5, AIM = 1.65;                  // the gate's least, and what the plan asks of itself: a few trees may still give way
const TALL = 2;                                  // how many tiles higher than Route 110's the deck stands
const HEDGE = [N - 2, N + 1];                    // the trees at the seam
const TRIES = 120, LONG = 600, ROWED = 300;                   // plans tried for one pair of squares; longer shapes that name the tiles, over a river and over rows of trees
const EDGE = 2;                                  // tiles along the outer edges that stay with the trees
const CLUMPS = 500, WOODED = 0.4;                // clumps tried, and the share of the open ground they may take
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
const GIRDER = new Set([781, 786]), RAIL = 754, LOWER_RAIL = 778;

// The deck's cells, for where its runs and bends lie: { cells: Map cell -> { m, coll, elev, .. }, dark: Set, poles: Map, .. }
//   wide    tiles across all its squares     runs    the upper floor row of each of its three runs     bends   the first column of the two bends
//   ramps   the left floor column of the ramp at each end     left, right   its outermost columns     phase   the column of six its posts stand in
//   hedges  the first of the four columns of trees at each seam it crosses
//   lies    what lies under a cell: null for land, 'f' for open water, 'w' or 'e' for water along its west or east bank (shapeAt)
function build(p){
  const { wide, runs, bends, ramps, left:x0, right:x1, phase = 2, hedges = [], lies = () => null } = p;
  const at = new Map(), k = (x, y) => y*wide + x, put = (x, y, m) => { if (m !== null) at.set(k(x, y), { m }); }, row = (x, y, l) => l.forEach((m, i) => put(x + i, y, m));
  const bend = (b, x, y) => BENDS[b].cells.forEach((l, j) => row(x, y - BENDS[b].row + j, l));
  const hedged = x => hedges.some(h => x >= h && x < h + 4);      // no post comes down in a row of trees
  const run = (y, x0, x1) => { for (let x = x0; x <= x1; x++) [RAIL, 762, 770, LOWER_RAIL, x % 6 === phase && !hedged(x) ? 781 : 786].forEach((m, j) => put(x, y - 1 + j, m)); };
  const link = (x, y0, y1) => { for (let y = y0; y <= y1; y++) row(x - 1, y, [808, 741, 766, 742, 809]); [[816, 817], [824, 825], [832, 833], [840, 841]].forEach(([l, r], j) => { put(x - 1, y0 + 1 + j, l); put(x + 3, y0 + 1 + j, r); }); };
  const ramp = (x, y) => { row(x - 1, y + 2, [820, 766, 766, 821]); row(x - 1, y + 3, [828, LANDING, LANDING, 831]); row(x - 1, y + 4, [873, LANDING, LANDING, 874]); for (let j = 0; j < 3 + TALL; j++) row(x - 1, y + 5 + j, [861, LANDING, LANDING, 862]); };
  WEST_END.forEach((l, j) => row(x0, runs[0] - 1 + j, l));
  // spans: where the player passes beneath, the straight runs and the ends of the bends that belong to them: [row, from, to, rows from the upper rail]
  let from = x0 + 2; const spans = [];
  bends.forEach((x, i) => { const [y, z] = [runs[i], runs[i + 1]]; run(y, from, x - 1);
    if (z > y){ bend('eastSouth', x, y - 1); bend('southEast', x, z - 1); link(x + 3, y + 5, z - 3); spans.push([y, from, x + 1, 5], [y, from, x + 4, 3]); from = x + 7; spans.push([z, x + 2, from, 5]); }
    else { bend('eastNorth', x, y - 1); link(x + 1, z + 5, y - 3); bend('northEast', x - 2, z - 1); spans.push([y, from, x + 4, 5]); from = x + 5; spans.push([z, x, from, 3], [z, from, from, 5]); } });
  const last = runs[bends.length]; run(last, from, x1 - 2); spans.push([last, from, x1 - 2, 5]); EAST_END.forEach((l, j) => row(x1 - 1, last - 1 + j, l));
  const tops = [runs[0], last]; ramps.forEach((x, i) => ramp(x, tops[i]));
  const beneath = (x, y) => !hedged(x) && spans.some(([r, a, b, n]) => y >= r - 1 && y < r - 1 + n && x >= a && x <= b);
  // the ramp's own floor has no height (0), as every stairway: whoever comes off it takes the height of the next tile, which therefore has to be the deck's
  const cells = new Map(), offRamp = (x, y) => ramps.some((r, i) => y === tops[i] + 2 && x >= r && x <= r + 1);
  for (const [q, { m }] of at){ const x = q % wide, y = (q/wide) | 0, under = lies(x, y), open = beneath(x, y) && !offRamp(x, y);
    if (m === LANDING) cells.set(q, { m, coll:0, elev:0 });
    // over a bank the floor is the deck's alone: at both heights a walker would go from the grass onto the water beneath it
    else if (FLOOR.has(m)) cells.set(q, { m, open:open && !BANK.test(under), top:offRamp(x, y), coll:0, elev:open && !BANK.test(under) ? BOTH : HIGH, ...(under === 'f' && open ? { under } : {}) });
    else if (m === RAIL && hedged(x) && runs.some(r => y === r - 1)) cells.set(q, { m, woods:true, coll:1, elev:0 });      // the hedge runs on beneath
    else cells.set(q, open && (m === RAIL || m === LOWER_RAIL || m === 786) ? { m, open:true, coll:0, elev:under ? WATER : GROUND, ...(under ? { under } : {}) } : { m, coll:1, elev:0, ...(under ? { under } : {}) }); }
  // one sun: the floor's shadow falls up to 3 tiles east and 3 + TALL south, less down a ramp
  const dark = new Set(), cast = (x, y, f) => { for (let j = 0; j <= Math.round((3 + TALL)*f); j++) for (let i = 0; i < (f < 1 ? 2 + Math.round(2*f) : 4); i++) if ((i || j) && y + j < H && x + i < wide) dark.add(k(x + i, y + j)); };
  const slope = 5 + TALL, down = (x, y) => ramps.map((r, i) => x >= r && x <= r + 1 && y >= tops[i] + 2 ? 1 - (y - tops[i] - 1)/(slope + 1) : null).find(f => f !== null) ?? 1;
  for (const [q, v] of cells) if (FLOOR.has(v.m) || v.m === LANDING) cast(q % wide, (q/wide) | 0, down(q % wide, (q/wide) | 0));
  // posts, down to the ground: under the girder, and on the side of the bends and ends
  const poles = new Map(), pole = (x, y, half, end) => { const q = k(x, y); poles.set(q, [...(poles.get(q) || []), half + (end ? 'e' : '')]); };
  for (const [q, v] of cells){ const x = q % wide, y = (q/wide) | 0;
    if (v.m === 781) for (let j = 1; j <= 1 + TALL; j++) if (!cells.has(k(x, y + j))) pole(x, y + j, j === 1 ? 'T' : j === 1 + TALL ? 'F' : 'M');
    if (FEET[v.m]) for (let j = 0; j <= TALL; j++) pole(x, y + j, FEET[v.m], j === TALL); }
  return { ...p, cells, dark, poles, ramps:ramps.map((x, i) => { const y = tops[i] + 5 + 2 + TALL; return { foot:[x, y + 1], landing:[[x, y], [x + 1, y]], top:[[x, y - 1], [x + 1, y - 1]] }; }) };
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
  for (const q of d.dark) if (!out.has(q) && !shut(q)) out.set(q, { name:tileName({ m:28, under:under(q) }), coll:0, elev:under(q) ? WATER : GROUND });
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
  for (let n = 0; n < ONWARD; n++){
    const pick = (i, a, b) => a + hash(seed, n, i, 0x10D) % (b - a + 1), b = middle ? pick(1, ...middle) : pick(1, top + 1 + quay, foot - 6 - quay), ends = Array.from({ length:foot - low - top }, (_, i) => top + 1 + i).filter(y => Math.abs(y - b) >= FAR); if (!ends.length) continue;
    // each end close to its ramp, and the ramp close to its bend, so the rest of the square is free for houses
    const rows = [ends[pick(2, 0, ends.length - 1)], b, ends[pick(3, 0, ends.length - 1)]], bends = [pick(6, SEAM + 11, N - 11), pick(7, last + 6, last + 11)], ramps = [pick(8, Math.max(SEAM + 5, bends[0] - 9), bends[0] - 6), pick(9, bends[1] + 9, Math.min(bends[1] + 12, wide - 8 - SEAM))];
    const left = pick(4, Math.max(SEAM, ramps[0] - 8), ramps[0] - 5), right = pick(5, ramps[1] + 7, Math.min(ramps[1] + 10, wide - 1 - SEAM));
    const p = { wide, left, right, runs:rows, bends, ramps, phase:pick(10, 0, 5), hedges, lies }, d = build(p), all = new Set([...d.cells.keys(), ...d.poles.keys(), ...d.dark]);
    let ok = true;
    for (const q of all){ const x = q % wide, y = (q/wide) | 0, v = d.cells.get(q), l = lies(x, y);
      if (y < top || y > foot || shut(x, y) || (!l && lies(x, y - 1))) ok = false;      // land right below water has a bank of its own
      else if (l && (l === '?' || y < b - 1 || x < bends[0] + 8 || x > bends[1] - 3 || (BANK.test(l) && (d.poles.has(q) || (v && v.m === 781))))) ok = false;
      if (!ok) break; }
    if (!ok) continue;
    for (const v of tiles(d).values()) if (!known(v.name)){ ok = false; break; }
    if (ok) yield d;
  }
}
// A shape with the rows of trees of its open stretches (wind) running beneath it. ground: a stretch's cells, null elsewhere
function wooded(d, stretches){
  const at = build({ ...d, ramps:d.ramps.map(r => r.foot[0]), hedges:[...d.hedges, ...stretches.flatMap(s => s.hedges)] }), shut = q => stretches.some(s => q % d.wide >= s.from && q % d.wide <= s.to && s.ground[q] === Open.CLOSED);
  for (const q of at.poles.keys()) if (!at.cells.has(q) && shut(q)) at.poles.delete(q);
  return { d:at, tiles:tiles(at, shut) };
}
// The ground below a stretch of open squares of a longer deck. d: a shape (shapes), first .. last: the squares; ports: per square of the row, the rows of
// its openings W and E and the columns of N and S. Rows of trees from the deck's far side to the edge, each with a gap at one end, send the way below
// back and forth under the deck until it is long enough; then clumps grow. Returns { from, to: its columns, hedges: under the deck, ground: for the whole row, walk, ride, short: how
// many steps the way below lacks }, or null where something would be cut off. shut(x, y): trees stand there anyway. more: steps it has to be longer than it would else
const ENOUGH = 1.55;                            // the way below against the ride: a little over LONGER
const MIDDLE = [10, 21];                        // where the middle run goes over open land, so rows of trees fit on both sides of it
const GAP = [4, 6], APART = 4, ROWS = 16;       // how wide a gap is, the tiles between two rows of trees, and the places tried for each
// may a row of trees stand in columns x to x + 3? Off the ramps, the seams and the other rows, and right beside a bend or well off it
const room = (d, x, rows) => !d.ramps.some(({ foot:[r] }) => x <= r + 4 + APART && x + 3 >= r - 3 - APART) && ![...d.hedges, ...rows].some(h => Math.abs(h - x) < 4 + APART) && x > APART + 1 && x < d.wide - 5 - APART
  && !d.bends.some(b => { const off = Math.max(b - x - 4, x - b - 7); return off !== 0 && off < APART; });
function wind(d, seed, first, last, ports, shut = () => false, more = 0){
  const W = d.wide, k = (x, y) => y*W + x, from = first*N, to = last*N + N - 1, [, b] = d.runs, rows = [], ramps = d.ramps.map(r => r.foot[0]), p = { ...d, ramps };
  const has = [first === 0, (last + 1)*N === W];      // which ramps stand in it
  const rim = []; for (let y = 0; y < H; y++) for (let x = from; x <= to; x++) if (shut(x, y)) rim.push([x, y]);
  const lay = rows => {
    const at = build({ ...p, hedges:[...d.hedges, ...rows.map(r => r.x)] }), ground = new Uint8Array(W*H).fill(Open.OPEN), set = (x0, y0, x1, y1, v) => { for (let y = y0; y <= y1; y++) for (let x = Math.max(from, x0); x <= Math.min(to, x1); x++) if (v === Open.OPEN || !at.cells.has(k(x, y))) ground[k(x, y)] = v; };
    set(from, 0, to, EDGE - 1, Open.CLOSED); set(from, H - EDGE, to, H - 1, Open.CLOSED);
    for (let n = first; n <= last + 1; n++) set(n*N - EDGE, 0, n*N + EDGE - 1, H - 1, Open.CLOSED);
    for (const r of rows) set(r.x, r.y0, r.x + 3, r.y1, Open.CLOSED);
    for (const [x, y] of rim) set(x, y, x, y, Open.CLOSED);
    for (let n = first; n <= last; n++){ const o = ports[n], x = n*N; for (const y of o.W || []) set(x, y, x + EDGE - 1, y, Open.OPEN); for (const y of o.E || []) set(x + N - EDGE, y, x + N - 1, y, Open.OPEN);
      for (const c of o.N || []) set(x + c, 0, x + c, EDGE - 1, Open.OPEN); for (const c of o.S || []) set(x + c, H - EDGE, x + c, H - 1, Open.OPEN); }
    for (const q of at.poles.keys()) if (!at.cells.has(q) && ground[q] === Open.CLOSED) at.poles.delete(q);
    return { at, ground, wall:tiles(at) };
  };
  const keep = new Set(), near = keeper(keep, W);
  d.ramps.forEach((r, i) => { if (has[i]) near(r.foot[0] - 2, r.foot[1] - 1, r.foot[0] + 3, r.foot[1] + 3); });
  for (let n = first; n <= last; n++){ const o = ports[n], x = n*N; if (o.W) near(x, o.W[0], x + EDGE + 2, o.W[4]); if (o.E) near(x + N - EDGE - 3, o.E[0], x + N - 1, o.E[4]);
    if (o.N) near(x + o.N[0], 0, x + o.N[4], EDGE + 2); if (o.S) near(x + o.S[0], H - EDGE - 3, x + o.S[4], H - 1); }
  // the way to each ramp from the edge its road comes in by
  if (has[0] && ports[first].W) near(0, ports[first].W[0], ramps[0] + 2, ports[first].W[4]);
  if (has[1] && ports[last].E) near(ramps[1] - 1, ports[last].E[0], W - 1, ports[last].E[4]);
  const start = has[0] ? k(...d.ramps[0].foot) : k(from, ports[first].W[2]), goal = has[1] ? k(...d.ramps[1].foot) : k(to, ports[last].E[2]);
  const floor = steps([has[0] ? start : k(from, b)], q => q === goal || (q % W >= from && q % W <= to && onDeck(d, q)), W), ride = floor[has[1] ? goal : k(to, b)], least = AIM*ride + more;
  const measure = l => { const under = beneathOf(l.at, l.wall, l.ground), own = q => q % W >= from && q % W <= to && under(q), far = steps([start], own, W); for (let q = 0; q < W*H; q++) if (far[q] < 0 && own(q)) return -1; return far[goal]; };
  let laid = lay(rows), walk = measure(laid); if (walk < 0) return null;
  for (let turn = 0; walk < least && turn < 3*(last - first + 1); turn++){
    let best = null;
    for (let n = 0; n < ROWS*(last - first + 1); n++){
      const x = 2*(((from + hash(seed, turn, n, 1) % (to - from - 2))/2) | 0), north = hash(seed, turn, n, 2) % 2, gap = GAP[0] + hash(seed, turn, n, 3) % (GAP[1] - GAP[0] + 1), y0 = north ? EDGE + gap : 0, y1 = north ? H - 1 : H - 1 - EDGE - gap;
      if (x < from || x + 3 > to || (north ? y0 > b - 1 : y1 < b + 3) || !room(d, x, rows.map(r => r.x))) continue;
      let ok = true; for (let y = y0; y <= y1 && ok; y++) for (let i = 0; i < 4; i++) if (keep.has(k(x + i, y))) ok = false; if (!ok) continue;
      const l = lay([...rows, { x, y0, y1 }]), w = measure(l); if (w > (best ? best.w : walk)) best = { w, l, row:{ x, y0, y1 } };
    }
    if (!best) break; rows.push(best.row); laid = best.l; walk = best.w;
  }
  const grown = clumps({ d:laid.at, wall:laid.wall, ground:laid.ground, keep, seed, W, from, to, start, goal, least });
  return { short:Math.max(0, ENOUGH*ride + more - grown.walk), from, to, hedges:rows.map(r => r.x), ground:laid.ground, walk:grown.walk, ride, taken:grown.taken };
}
// all tiles any deck needs, by name: the tileset's metatiles
function names(){
  const all = new Map(); for (const d of samples()) for (const v of tiles(d).values()) if (v.name !== '28') all.set(v.name, v);
  return [...all.values()].sort((a, b) => a.name < b.name ? -1 : 1);
}
// shapes that between them hold every tile and every pair of tiles: all those over two squares, and longer ones over a river as wide as may be, its
// banks in every place a post doesn't stand
function* samples(){
  const lists = Object.values(RANGE), total = lists.reduce((n, l) => n*l.length, 1);
  for (let n = 0; n < total; n++){ let r = n; yield build(params(i => { const v = r % lists[i].length; r = (r/lists[i].length) | 0; return v; })); }
  for (let n = 0; n < LONG; n++){
    const from = N + 4 + hash(n, 1) % 10, to = 2*N - 5 - hash(n, 2) % 10, lies = (x, y) => x < from || x > to ? null : x === from ? 'w' : x === to ? 'e' : 'f';
    for (const d of shapes(hash(n, 0x5A), { count:3, top:3, foot:N - 4, lies, shut:() => false, known:() => true })){ yield d; break; } }
  // and over open land, with rows of trees beneath wherever wind may put them
  for (let n = 0; n < ROWED; n++) for (const d of shapes(hash(n, 0x3A), { count:3, top:3, foot:N - 4, lies:() => null, shut:() => false, known:() => true, middle:MIDDLE })){
    const rows = []; for (let k = 0; k < 60; k++){ const x = 2*(hash(n, k, 0x0A) % (d.wide/2)); if (room(d, x, rows)) rows.push(x); }
    yield build({ ...d, ramps:d.ramps.map(r => r.foot[0]), hedges:[...d.hedges, ...rows] }); break; }
}

// Steps from a start over both squares. ride: on the deck, else on the ground, where the ramps are shut to walkers
function steps(from, open, W = 2*N){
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
// Trees grow in clumps in the columns from .. to, as long as all the open ground stays joined, two tiles wide at least. They change ground.
// start, goal: the way below runs between them, and until it takes the least steps only clumps that make it longer are let in, then any
function clumps({ d, wall, ground, keep, seed, W, from, to, start, goal, least }){
  const k = (x, y) => y*W + x, under = beneathOf(d, wall, ground), span = to - from + 1, inside = q => q % W >= from && q % W <= to, own = q => inside(q) && under(q);
  const free = q => ground[q] === Open.OPEN && !wall.has(q) && !keep.has(q), all = Array.from({ length:W*H }, (_, q) => q).filter(q => inside(q) && free(q)).length; let taken = 0;
  const wide = q => { const x = q % W, y = (q/W) | 0; for (const [ox, oy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) if ([0, 1].every(j => [0, 1].every(i => own(k(x + ox + i, y + oy + j))))) return true; return false; };
  let walk = steps([start], own, W)[goal];
  for (let n = 0; n < CLUMPS*span/(2*N) && taken < WOODED*all; n++){
    const long = 3 + hash(seed, n, 1) % 6, short = 3 + hash(seed, n, 2) % 2, flat = hash(seed, n, 3) % 2, w = flat ? long : short, h = flat ? short : long, x0 = from + EDGE + hash(seed, n, 4) % (span - 2*EDGE - w), y0 = EDGE + hash(seed, n, 5) % (H - 2*EDGE - h), add = [];
    let ok = true; for (let y = y0; y < y0 + h && ok; y++) for (let x = x0; x < x0 + w && ok; x++){ const q = k(x, y); if (ground[q] === Open.CLOSED && !d.cells.has(q)) continue; if (!free(q)) ok = false; else add.push(q); }
    if (!ok || add.length < 6) continue;
    for (const q of add) ground[q] = Open.CLOSED;
    // nothing is cut off, and no way pinches to a single tile beside the clump
    const far = steps([start], own, W), round = []; for (let y = y0 - 3; y < y0 + h + 3; y++) for (let x = x0 - 3; x < x0 + w + 3; x++) if (x >= from && y >= 0 && x <= to && y < H && ground[k(x, y)] === Open.OPEN && under(k(x, y))) round.push(k(x, y));
    let lost = false; for (let q = 0; q < W*H && !lost; q++) if (far[q] < 0 && own(q)) lost = true;
    if (lost || (walk < least && far[goal] <= walk) || !round.every(wide)) for (const q of add) ground[q] = Open.OPEN; else { taken += add.length; walk = far[goal]; }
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
      deck:{ side:i ? 'W' : 'E', seam:[d.runs[1], d.runs[1] + 1], ramp:{ foot:spot(d.ramps[i].foot), landing:d.ramps[i].landing.map(spot), top:d.ramps[i].top.map(spot) }, ...riderOf(people, i) } }));
    return { squares, walk:under.walk, ride:under.ride, wooded:under.taken, plan:d };
  }
  return null;
}

// The trainers on a deck, one to a square at most: { n: the square, x, y: in its own cells, face, sight }. Each stands in one of the two lanes of a
// straight stretch and looks along it, so whoever takes the other lane gets past unseen. They keep off the bends and the ramps, and what they
// see stays in their own square (the game knows a square's people only once the player is in it). They change lanes from one to the next
const SIGHT = 3, ROOM = 2, RAMP = 3, OFFING = 8;      // OFFING: this far from a seam the player doesn't see them appear
function riders(d, seed){
  const { runs, bends, wide } = d, out = [], after = i => bends[i] + (runs[i + 1] > runs[i] ? 7 : 5);
  const straight = runs.map((_, i) => [i ? after(i - 1) : d.left + 2, i < bends.length ? bends[i] - 1 : d.right - 2]), ramp = [d.ramps[0].foot[0], ...bends.slice(1).map(() => null), d.ramps[1].foot[0]];
  for (let n = 0; n < wide/N; n++){
    const all = [];
    straight.forEach(([a, b], i) => { for (let x = Math.max(a, n*N); x <= Math.min(b, n*N + N - 1); x++) for (const [face, dx] of [['W', -1], ['E', 1]]){
      const eye = x + dx*SIGHT, from = Math.min(x, eye), to = Math.max(x, eye); if (from - ROOM < a || to + ROOM > b || from < n*N || to > n*N + N - 1) continue;
      if (ramp[i] !== null && to >= ramp[i] - RAMP && from <= ramp[i] + 1 + RAMP) continue;
      all.push({ x, face, run:i, off:Math.min(OFFING, x - n*N, n*N + N - 1 - x) }); } });
    if (!all.length) continue;
    const far = Math.max(...all.map(t => t.off)), best = all.filter(t => t.off === far), t = best[hash(seed, n, 0x71D) % best.length];
    out.push({ n, x:t.x - n*N, y:runs[t.run] + out.length % 2, face:t.face, sight:SIGHT });
  }
  return out;
}
const riderOf = (all, n) => { const t = all.find(t => t.n === n); return t ? { rider:{ x:t.x, y:t.y, face:t.face, sight:t.sight } } : {}; };
const seenBy = t => Array.from({ length:t.sight + 1 }, (_, k) => [t.x + (t.face === 'W' ? -k : k), t.y]);      // where a trainer stands, and what they see
// Who offers the timed ride beside a ramp's foot: { x, y, face } on open grass, off everybody's way; null: no room
function host(blocks, n, foot){
  const open = (x, y) => x >= 0 && y >= 0 && x < n && y < n && !(blocks[y*n + x] >> 10 & 3) && [0, GROUND].includes(blocks[y*n + x] >> 12), RING = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
  for (const [dx, face] of [[2, 'W'], [-1, 'E'], [3, 'W'], [-2, 'E']]) for (const down of [0, 1, 2]){
    const x = foot[0] + dx, y = foot[1] + down; if (!open(x, y) || !open(x + (dx > 0 ? -1 : 1), y) || ![1, 28].includes(blocks[y*n + x] & 0x3ff)) continue;
    // the tiles round this one stay joined without it
    const ring = RING.map(([i, j]) => open(x + i, y + j)), parts = ring.filter((v, k) => v && !ring[(k + 7) % 8]).length; if (parts <= 1) return { x, y, face }; }
  return null;
}

// how many steps it is from foot to foot over a deck
function rideOf(d){
  const k = ([x, y]) => y*d.wide + x, [a, b] = d.ramps.map(r => k(r.foot)), far = new Map([[a, 0]]), q = [a];
  for (const c of q) for (const o of [c - 1, c + 1, c - d.wide, c + d.wide]){ const v = d.cells.get(o); if (!far.has(o) && (o === b || (v && !v.coll && (FLOOR.has(v.m) || v.m === LANDING)))){ far.set(o, far.get(c) + 1); q.push(o); } }
  return far.get(b);
}

const api = { MIDDLE, place, wind, wooded, riders, riderOf, seenBy, host, rideOf, shapes, samples, build, below, tiles, names, steps, params, RANGE, N, W, H, SEAM, HIGH, BOTH, GROUND, WATER, LONGER, HEDGE };
if (node) module.exports = api; else root.OverworldDeck = api;
if (node && require.main === module && process.argv.includes('--names')) console.log(JSON.stringify(names()));
})(typeof self !== 'undefined' ? self : this);
