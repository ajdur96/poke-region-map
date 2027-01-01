// How the Cycling Road the Forge picked fits over its real squares (docs/decisions/overworld.md › Cycling Road › From the Forge).
//
// The Forge knows where the road runs, not what stands in its way: where the routes cross from square to square, which streets and rivers run
// below. So this tries the deck on the solver's own ground (solveRegion with deckOnly, no other tile is chosen) until it fits:
//
//   road     the Forge's pick, and where no stretch of it fits, the next in the Forge's order
//   stretch  the whole road first, then every shorter stretch of it, down to the three squares a Cycling Road has at the least
//   ways     where the way below goes over each seam between two of its squares: to one side of the deck, or from side to side. A town with a
//            street to one side has both its ways over on that side, so the deck runs past its streets; any other has them to the
//            south, for houses stand north of a street. Round a corner the way below comes in on the outside and goes out on the inside, so it has
//            to cross under the deck; a town's street stays on one side
'use strict';
const S = require('./solver.js'), fs = require('fs'), path = require('path');
const BikeShop = require('./bikeShop.js'), { fromPlan } = require('./fromPlan.js'), { MIN_SQUARES, straightOf } = require('../../src/forge/cyclingRoad.js');

const SIDE = [2, 6], NORTH = 3, LAYOUTS = 6;                 // coarse cells to one side of a deck and the other; ways tried for one stretch; NORTH: where a town the road runs past needs room north of its street

// row: a stretch's squares as the fixture has them -> lists of coarse cells, one cell for each seam, best first
function waysOver(row, per){
  const down = row[0].deck === 'down', [BACK, ON, LOW, TOP] = down ? ['N', 'S', 'W', 'E'] : ['W', 'E', 'N', 'S'], seams = row.length - 1, side = t => (t <= per >> 1 ? 0 : 1);
  const wants = row.map(q => { if (!q.town) return null; const a = q.ports[LOW] !== undefined, b = q.ports[TOP] !== undefined; return a && b ? 'both' : a ? 0 : b ? 1 : 'same'; });
  const between = k => [k, k + 1].some(n => n > 0 && n < seams && row[n].town), all = [];
  for (let n = 0; n < 1 << seams; n++){
    const l = Array.from({ length:seams }, (_, k) => n >> k & 1); let ok = true, far = 0;
    wants.forEach((w, k) => { if (w === null) return; const own = [l[k - 1], l[k]].filter(v => v !== undefined); if (own.length > 1 && own[0] !== own[1]) ok = false; if (typeof w === 'number' && own.some(v => v !== w)) ok = false; if (w === 'both' && own.length > 1) ok = false; });
    l.forEach((v, k) => { if (v !== side(row[k].ports[ON])) far++; });
    if (!down) wants.forEach((w, k) => { if (w === 'same' && [l[k - 1], l[k]].includes(0)) far += seams + 1; });
    if (ok) all.push([far, n, l.map((v, k) => (!v && !down && between(k) ? NORTH : SIDE[v]))]);
  }
  // a bend takes all the rows there are: the road comes down on the south side then, and every way over lies to the north of it
  const best = all.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, LAYOUTS).map(a => a[2]);
  return [...(!down && all.some(a => a[1] === 0) ? [all.find(a => a[1] === 0)[2], ...[SIDE[0], NORTH].map(t => Array(seams).fill(t))].filter((l, i, m) => m.findIndex(o => o.join() === l.join()) === i).filter(l => !best.some(b => b.join() === l.join())) : []), ...best];
}

// the same for a stretch that turns (deck.js): every seam to either side, the seams from north to south by their columns
const OUTER = { N:1, S:0 };                                  // on which side of its run from west to east the outside of a corner lies: 0 north, 1 south
function waysRound(row, per){
  const seams = row.length - 1, side = t => (t <= per >> 1 ? 0 : 1), to = row.slice(1).map((q, k) => (q.x === row[k].x ? (q.y > row[k].y ? 'S' : 'N') : q.x > row[k].x ? 'E' : 'W')), all = [], BACK = { N:'S', S:'N', W:'E', E:'W' };
  const middle = k => 'WE'.includes(to[k]) && [k, k + 1].some(n => n > 0 && n < seams && row[n].town && !row[n].turn);
  for (let n = 0; n < 1 << seams; n++){
    const l = Array.from({ length:seams }, (_, k) => n >> k & 1); let bad = 0, ok = true;
    row.forEach((q, i) => { if (i === 0 || i === seams) return; const [a, b] = [{ s:BACK[to[i-1]], v:l[i-1] }, { s:to[i], v:l[i] }];
      if (!q.turn){ if (q.town && a.v !== b.v) ok = false; const sides = q.deck === 'down' ? ['W', 'E'] : ['N', 'S'], streets = [0, 1].filter(v => q.ports[sides[v]] !== undefined); if (q.town && (streets.length > 1 || (streets.length && streets[0] !== a.v))) ok = false; return; }
      const [h, v] = 'WE'.includes(a.s) ? [a, b] : [b, a], out = h.v === OUTER[v.s], beyond = (v.v === 1) === (h.s === 'W');      // does the way lie outside the corner at its run, and at its way out
      if (q.town){ if (out !== beyond) ok = false; } else bad += (out ? 0 : 2) + (beyond ? 1 : 0); });
    l.forEach((v, k) => { if (v !== side(row[k].ports[to[k]])) bad += 0.5; });
    if (ok) all.push([bad, n, l.map((v, k) => (!v && middle(k) ? NORTH : SIDE[v]))]);
  }
  return all.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, LAYOUTS).map(a => a[2]);
}

// plan, opts: as fromPlan takes them -> { fixture, notes, bad, road }, the fixture with the longest Cycling Road that fits, or with none.
// plan.cyclingRoad: { road: its name, squares, next: the roads that come after it in the Forge's order, for where it has no room at all }
// opts.near: only the squares within so many of the road that is built
function cyclingPlan(plan, opts){
  const R = S.loadRules(JSON.parse(fs.readFileSync(path.join(__dirname, `rules-${opts.secondary || 'rustboro'}.json`), 'utf8'))), refused = [];
  for (const road of plan.cyclingRoad ? [plan.cyclingRoad, ...(plan.cyclingRoad.next || [])] : []){
    const t = along(R, plan, road, opts.near === undefined ? opts : { ...opts, keep:q => road.squares.some(r => Math.abs(r.x - q.x) <= opts.near && Math.abs(r.y - q.y) <= opts.near) }); if (t.why){ refused.push(`${road.road || 'an unnamed road'} has no room (${t.why})`); continue; }
    t.notes = [...t.notes.filter(n => !n.startsWith('the Cycling Road: ')), ...refused.map(r => `the Cycling Road: ${r}`), `the Cycling Road: ${t.said}`]; return t;
  }
  const none = fromPlan({ ...plan, cyclingRoad:null }, opts); none.notes.push(...refused.map(r => `the Cycling Road: ${r}`), 'the Cycling Road: none'); return none;
}
// whether the deck has room. Where the bike shop comes to a town on the road and its large building has none there, one of the houses is the shop
function fit(R, fx, bends){
  const t = S.solveRegion(R, fx, { deckOnly:true, bends }), shop = BikeShop.plan(fx); if (!t.ok || !shop.town || !shop.town.some(i => fx.squares[i].deck)) return t;
  if (!S.solveRegion(R, shop.fx, { deckOnly:'all', bends }).ok) fx.bikeShop = 'house';
  return t;
}
// the ways over for one stretch, in which the squares it no longer turns in run straight; none where it has too few straight squares
function layoutsOf(part, per){
  if (straightOf({ squares:part }) < MIN_SQUARES) return {};
  const line = part.every(q => q.y === part[0].y) ? true : part.every(q => q.x === part[0].x) ? 'down' : null;
  return line ? { ways:waysOver(part.map(q => ({ ...q, deck:line })), per), turned:false } : { ways:waysRound(part.map((q, i) => (i && i < part.length - 1 ? q : { ...q, turn:null })), per), turned:true };
}
// the longest stretch of one road that fits, or { why }
function along(R, plan, road, opts){
  const { squares } = road, whole = fromPlan({ ...plan, cyclingRoad:{ squares } }, opts), place = q => squares.findIndex(s => s.x === q.x && s.y === q.y), name = q => `(${q.x}, ${q.y})`;
  const row = whole.fixture.squares.filter(q => q.deck).sort((a, b) => place(a) - place(b)); let why = row.length ? null : whole.notes.find(n => n.startsWith('the Cycling Road: ')).slice(18);
  for (let count = row.length; count >= MIN_SQUARES; count--) for (let from = 0; from + count <= row.length; from++){
    const part = row.slice(from, from + count), { turned, ways:list } = layoutsOf(part, whole.fixture.per); if (!list) continue;
    const layouts = list.map(ways => fromPlan({ ...plan, cyclingRoad:{ squares:part.map(({ x, y }) => ({ x, y })), ways } }, opts));
    for (const bends of turned || part[0].x === part[1].x ? [0] : [2, 1, 0]) for (const made of layouts){
      const t = fit(R, made.fixture, bends);
      if (!t.ok){ why = why || t.reject; continue; }
      if (bends) made.fixture.bends = bends;
      return { ...made, road, said:`${road.road || 'an unnamed road'}, ${count} of its ${squares.length} squares, from ${name(part[0])} to ${name(part[count - 1])}${turned ? `, round ${part.slice(1, -1).filter(q => q.turn).length} of its corners` : ''}` };
    }
  }
  return { why };
}
module.exports = { cyclingPlan, waysOver, waysRound };
