// O8a the Cycling Road: a raised deck for bikes over a normal route, after Emerald's Route 110 (docs/decisions/overworld.md › Cycling Road).
// This first piece is one deck that runs west to east over two squares and crosses the seam between them.
//
//   shape    three straight runs, joined by two bends: up a ramp, east, south, east over the seam, north, east, and down a ramp. Both ramps open to
//            the south. A run is two tiles of floor between rails, with its girder and posts on the south side
//   tiles    engine/cyclingRoad, cut from Emerald's Mauville set: deck.js names each one by the metatile it comes from and by what is added to it
//            (tileName), and `node overworld/solver/deck.js --names` lists them for tools/overworld/buildKantoSets.py. They keep SEAM tiles off the
//            outer edges of the two squares, as any tileset of its own must; over the seam between them the deck just runs on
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
const SEAM = 8, HIGH = 4, BOTH = 15, GROUND = 3;
const LONGER = 1.5, AIM = 1.65;                  // the gate's least, and what the plan asks of itself: a few trees may still give way
const TALL = 2;                                  // how many tiles higher than Route 110's the deck stands
const HEDGE = [N - 2, N + 1];                    // the trees at the seam
const TRIES = 120;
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

// The deck's cells over both squares, for where its runs and bends lie: { cells: Map cell -> { name, coll, elev }, shade: Set, feet, ... }
//   a, b, c   the upper floor row of each run     west, east   the first columns of the bends     rampA, rampC   the left floor column of each ramp
function build(p){
  const at = new Map(), k = (x, y) => y*W + x, put = (x, y, m) => { if (m !== null) at.set(k(x, y), { m }); }, row = (x, y, l) => l.forEach((m, i) => put(x + i, y, m));
  const bend = (b, x, y) => BENDS[b].cells.forEach((l, j) => row(x, y - BENDS[b].row + j, l));
  const run = (y, x0, x1) => { for (let x = x0; x <= x1; x++) [RAIL, 762, 770, LOWER_RAIL, x % 6 === 2 ? 781 : 786].forEach((m, j) => put(x, y - 1 + j, m)); };
  const link = (x, y0, y1) => { for (let y = y0; y <= y1; y++) row(x - 1, y, [808, 741, 766, 742, 809]); [[816, 817], [824, 825], [832, 833], [840, 841]].forEach(([l, r], j) => { put(x - 1, y0 + 1 + j, l); put(x + 3, y0 + 1 + j, r); }); };
  const ramp = (x, y) => { row(x - 1, y + 2, [820, 766, 766, 821]); row(x - 1, y + 3, [828, LANDING, LANDING, 831]); row(x - 1, y + 4, [873, LANDING, LANDING, 874]); for (let j = 0; j < 3 + TALL; j++) row(x - 1, y + 5 + j, [861, LANDING, LANDING, 862]); };
  const { a, b, c, west, east, rampA, rampC } = p, x0 = p.left, x1 = p.right;
  WEST_END.forEach((l, j) => row(x0, a - 1 + j, l)); run(a, x0 + 2, west - 1); bend('eastSouth', west, a - 1); bend('southEast', west, b - 1); run(b, west + 7, east - 1); link(west + 3, a + 5, b - 3);
  bend('eastNorth', east, b - 1); link(east + 1, c + 5, b - 3); bend('northEast', east - 2, c - 1); run(c, east + 5, x1 - 2); EAST_END.forEach((l, j) => row(x1 - 1, c - 1 + j, l));
  ramp(rampA, a); ramp(rampC, c);
  // where the player passes beneath: the straight runs and the ends of the bends that belong to them, but for the hedge
  const beneath = (x, y) => { const [r, from, to] = x < west + 2 && y < a + 4 ? [a, x0 + 2, west + 1] : x > east + 4 && y < c + 4 ? [c, east + 5, x1 - 2] : y < a + 2 && x <= west + 4 ? [a, x0 + 2, west + 4] : y < c + 2 && x >= east ? [c, east, x1 - 2] : [b, west + 2, east + 4];
    return y >= r - 1 && y <= r + 3 && x >= from && x <= to && !(r === b && x >= HEDGE[0] && x <= HEDGE[1]); };
  // the ramp's own floor has no height (0), as every stairway: whoever comes off it takes the height of the next tile, which therefore has to be the deck's
  const cells = new Map(), offRamp = (x, y) => (y === a + 2 && x >= rampA && x <= rampA + 1) || (y === c + 2 && x >= rampC && x <= rampC + 1);
  for (const [q, { m }] of at){ const x = q % W, y = (q/W) | 0, open = beneath(x, y) && !offRamp(x, y);
    if (m === LANDING) cells.set(q, { m, coll:0, elev:0 });
    else if (FLOOR.has(m)) cells.set(q, { m, open, top:offRamp(x, y), coll:0, elev:open ? BOTH : HIGH });
    else if (m === RAIL && y === b - 1 && x >= HEDGE[0] && x <= HEDGE[1]) cells.set(q, { m, woods:true, coll:1, elev:0 });      // the hedge runs on beneath
    else cells.set(q, open && (m === RAIL || m === LOWER_RAIL || m === 786) ? { m, open, coll:0, elev:GROUND } : { m, coll:1, elev:0 }); }
  // one sun: the floor's shadow falls up to 3 tiles east and 3 + TALL south, less down a ramp
  const dark = new Set(), cast = (x, y, f) => { for (let j = 0; j <= Math.round((3 + TALL)*f); j++) for (let i = 0; i < (f < 1 ? 2 + Math.round(2*f) : 4); i++) if ((i || j) && y + j < H && x + i < W) dark.add(k(x + i, y + j)); };
  const slope = 5 + TALL, down = (x, y) => [[rampA, a], [rampC, c]].map(([r, t]) => x >= r && x <= r + 1 && y >= t + 2 ? 1 - (y - t - 1)/(slope + 1) : null).find(f => f !== null) ?? 1;
  for (const [q, v] of cells) if (FLOOR.has(v.m) || v.m === LANDING) cast(q % W, (q/W) | 0, down(q % W, (q/W) | 0));
  // posts, down to the ground: under the girder, and on the side of the bends and ends
  const poles = new Map(), pole = (x, y, half, end) => { const q = k(x, y); poles.set(q, [...(poles.get(q) || []), half + (end ? 'e' : '')]); };
  for (const [q, v] of cells){ const x = q % W, y = (q/W) | 0;
    if (v.m === 781) for (let j = 1; j <= 1 + TALL; j++) if (!cells.has(k(x, y + j))) pole(x, y + j, j === 1 ? 'T' : j === 1 + TALL ? 'F' : 'M');
    if (FEET[v.m]) for (let j = 0; j <= TALL; j++) pole(x, y + j, FEET[v.m], j === TALL); }
  // the trees that part the ground: at the seam from the north down to the deck and from the deck a little on, and south of the deck at both its ends
  return { ...p, cells, dark, poles, seam:[b, b + 1], ramps:[rampA, rampC].map((x, i) => { const y = [a, c][i] + 5 + 2 + TALL; return { foot:[x, y + 1], landing:[[x, y], [x + 1, y]], top:[[x, y - 1], [x + 1, y - 1]] }; }) };
}
// The name of a tile: the metatile it comes from (28: shaded grass), s where the deck's shadow falls on it, u where the player passes beneath,
// t where trees run on under it, r at the top of a ramp, and the posts on it
const tileName = (v, dark, poles) => `${v.m}${dark ? 's' : ''}${v.open ? 'u' : ''}${v.woods ? 't' : ''}${v.top ? 'r' : ''}${poles ? `-${[...poles].sort().join('')}` : ''}`;

// every place a deck of two squares may lie
const RANGE = { a:[9, 10], b:[20, 21], c:[9, 10, 11], west:[21, 22, 23], east:[43, 44, 45], rampA:[13, 14, 15], rampC:[54, 55, 56] };
const params = pick => ({ left:SEAM, right:W - 1 - SEAM, ...Object.fromEntries(Object.entries(RANGE).map(([n, l], i) => [n, l[pick(i) % l.length]])) });
// the deck as tiles: { walls: Map cell -> { name, coll, elev } }, shadows and posts on open ground included. shut(cell): trees stand there, and hide them
function tiles(d, shut = () => false){
  const out = new Map();
  for (const [q, v] of d.cells) out.set(q, { name:tileName(v, d.dark.has(q), d.poles.get(q)), coll:v.coll, elev:v.elev });
  for (const [q, l] of d.poles) if (!out.has(q)) out.set(q, { name:tileName({ m:d.dark.has(q) ? 28 : 1 }, false, l), coll:1, elev:0 });
  for (const q of d.dark) if (!out.has(q) && !shut(q)) out.set(q, { name:'28', coll:0, elev:GROUND });
  return out;
}
// all tiles any deck needs, by name: the tileset's metatiles
function names(){
  const all = new Map(), lists = Object.values(RANGE), total = lists.reduce((n, l) => n*l.length, 1);
  for (let n = 0; n < total; n++){ let r = n; const p = params(i => { const v = r % lists[i].length; r = (r/lists[i].length) | 0; return v; }); for (const v of tiles(build(p)).values()) if (v.name !== '28') all.set(v.name, v); }
  return [...all.values()].sort((a, b) => a.name < b.name ? -1 : 1);
}

// Steps from a start over both squares. ride: on the deck, else on the ground, where the ramps are shut to walkers
function steps(from, open){
  const far = new Int32Array(W*H).fill(-1), q = [...from]; for (const c of from) far[c] = 0;
  for (const c of q) for (const [dx, dy] of DIRS){ const x = c % W + dx, y = ((c/W) | 0) + dy, o = y*W + x; if (x < 0 || y < 0 || x >= W || y >= H || far[o] >= 0 || !open(o)) continue; far[o] = far[c] + 1; q.push(o); }
  return far;
}
// The ground below: Open.OPEN or CLOSED per cell of both squares, the seam's opening, and how long the two ways are; null where the clumps leave no good way
function below(d, seed, ports){
  const wall = tiles(d), k = (x, y) => y*W + x, ground = new Uint8Array(W*H).fill(Open.OPEN), closed = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!d.cells.has(k(x, y))) ground[k(x, y)] = Open.CLOSED; };
  closed(0, 0, W - 1, EDGE - 1); closed(0, H - EDGE, W - 1, H - 1); closed(0, 0, EDGE - 1, H - 1); closed(W - EDGE, 0, W - 1, H - 1);
  closed(HEDGE[0], 0, HEDGE[1], H - 1); closed(d.west - 4, d.b - 1, d.west - 1, H - 1); closed(d.east + 7, d.b - 1, d.east + 10, H - 1);
  const seam = ports.seam; if (seam[0] < d.b + 4) return null;      // the way over the seam lies south of the deck
  for (const y of seam) for (let x = HEDGE[0]; x <= HEDGE[1]; x++) ground[k(x, y)] = Open.OPEN;
  for (const y of ports.W) for (let x = 0; x < EDGE; x++) ground[k(x, y)] = Open.OPEN;
  for (const y of ports.E) for (let x = W - EDGE; x < W; x++) ground[k(x, y)] = Open.OPEN;
  for (const q of d.poles.keys()) if (!d.cells.has(q) && ground[q] === Open.CLOSED) d.poles.delete(q);
  // trees grow in clumps as long as all the open ground stays joined, two tiles wide at least
  const under = q => { const v = d.cells.get(q); return v ? v.open : !(wall.has(q) && wall.get(q).coll) && ground[q] === Open.OPEN; };
  const feet = d.ramps.map(r => k(...r.foot)), keep = new Set(), near = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) keep.add(k(x, y)); };
  for (const r of d.ramps) near(r.foot[0] - 2, r.foot[1] - 1, r.foot[0] + 3, r.foot[1] + 3);
  near(0, ports.W[0], d.ramps[0].foot[0] + 2, ports.W[4]); near(d.ramps[1].foot[0] - 1, ports.E[0], W - 1, ports.E[4]); near(HEDGE[0] - 3, seam[0], HEDGE[1] + 3, seam[4]);
  const free = q => ground[q] === Open.OPEN && !wall.has(q) && !keep.has(q), all = Array.from({ length:W*H }, (_, q) => q).filter(free).length; let taken = 0;
  const wide = q => { const x = q % W, y = (q/W) | 0; for (const [ox, oy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) if ([0, 1].every(j => [0, 1].every(i => under(k(x + ox + i, y + oy + j))))) return true; return false; };
  // until the way is long enough only those that make it longer, then any
  const ride = steps([feet[0]], q => q === feet[1] || (d.cells.has(q) && (FLOOR.has(d.cells.get(q).m) || d.cells.get(q).m === LANDING)))[feet[1]]; let walk = steps([feet[0]], under)[feet[1]];
  for (let n = 0; n < CLUMPS && taken < WOODED*all; n++){
    const long = 3 + hash(seed, n, 1) % 6, short = 3 + hash(seed, n, 2) % 2, flat = hash(seed, n, 3) % 2, w = flat ? long : short, h = flat ? short : long, x0 = EDGE + hash(seed, n, 4) % (W - 2*EDGE - w), y0 = EDGE + hash(seed, n, 5) % (H - 2*EDGE - h), add = [];
    let ok = true; for (let y = y0; y < y0 + h && ok; y++) for (let x = x0; x < x0 + w && ok; x++){ const q = k(x, y); if (ground[q] === Open.CLOSED && !d.cells.has(q)) continue; if (!free(q)) ok = false; else add.push(q); }
    if (!ok || add.length < 6) continue;
    for (const q of add) ground[q] = Open.CLOSED;
    // nothing is cut off, and no way pinches to a single tile beside the clump
    const far = steps([feet[0]], under), round = []; for (let y = y0 - 3; y < y0 + h + 3; y++) for (let x = x0 - 3; x < x0 + w + 3; x++) if (x >= 0 && y >= 0 && x < W && y < H && ground[k(x, y)] === Open.OPEN && under(k(x, y))) round.push(k(x, y));
    let lost = false; for (let q = 0; q < W*H && !lost; q++) if (far[q] < 0 && under(q)) lost = true;
    if (lost || (walk < AIM*ride && far[feet[1]] <= walk) || !round.every(wide)) for (const q of add) ground[q] = Open.OPEN; else { taken += add.length; walk = far[feet[1]]; }
  }
  return walk < AIM*ride ? null : { ground, walk, ride, taken:taken/all };
}

// The deck over squares west and east of a seam, for the solver: what lies in each square, in its own cells. null: no place found
// ports: the rows of the openings W, E and seam, five each: the road's three and a tile of grass on either side
function place(seed, ports){
  for (let n = 0; n < TRIES; n++){
    const s = hash(seed, n, 0xDEC), d = build(params(i => hash(s, i))), under = below(d, s, ports); if (!under) continue;
    const wall = tiles(d, q => under.ground[q] === Open.CLOSED), half = i => q => ((q % W)/N | 0) === i, own = q => ((q/W) | 0)*N + q % W % N, spot = ([x, y]) => [x % N, y];
    const squares = [0, 1].map(i => ({ walls:new Map([...wall].filter(([q]) => half(i)(q)).map(([q, v]) => [own(q), v])), ground:Uint8Array.from({ length:N*N }, (_, c) => under.ground[((c/N) | 0)*W + i*N + c % N]),
      openings:{ W:(i ? ports.seam : ports.W).map(y => y*N), E:(i ? ports.E : ports.seam).map(y => y*N + N - 1) },
      deck:{ side:i ? 'W' : 'E', seam:d.seam, ramp:{ foot:spot(d.ramps[i].foot), landing:d.ramps[i].landing.map(spot), top:d.ramps[i].top.map(spot) } } }));
    return { squares, walk:under.walk, ride:under.ride, wooded:under.taken, plan:d };
  }
  return null;
}

const api = { place, build, below, tiles, names, steps, params, RANGE, N, W, H, SEAM, HIGH, BOTH, GROUND, LONGER, HEDGE };
if (node) module.exports = api; else root.OverworldDeck = api;
if (node && require.main === module && process.argv.includes('--names')) console.log(JSON.stringify(names()));
})(typeof self !== 'undefined' ? self : this);
