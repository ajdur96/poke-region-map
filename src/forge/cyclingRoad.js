// Where the region's Cycling Road goes (owner, 2026-12-27; docs/decisions/overworld.md › Cycling Road): "the score is all road class and
// lane count, but must meet a minimum number of straight squares."
//
//   roads   every step between two squares keeps the real roads that cross it: their class and their lanes, both directions together
//   runs    squares in one straight line along one road, clear of landmarks. A run may start, end and pass through in towns, and may cross
//           water, but both ends stand on land (owner, 2026-12-29), so water squares at either end are cut off
//   corners a run with enough straight squares follows its road on from both ends, round corners, as far as it goes (owner, 2026-12-31). It never
//           comes back beside itself, and doesn't go on along a lower class, which would count against the whole road
//   survey  the bundled roads know neither lanes nor OpenStreetMap's class, so those are asked for on their own, without shapes, and
//           matched to a run by road number and square
//   winner  the highest road class, then the most lanes, then the longest run, then the region's seed
//
// Loadable in the browser (CyclingRoad) and in Node.
(function (root){
'use strict';

const MIN_SQUARES = 3;                                       // Route 110 is 100 tiles long, about 3 squares of 36
const CLASS = { motorway:3, trunk:2, primary:1 }, WORD = { 3:'motorway', 2:'trunk road', 1:'primary road' };

// Every road number a way carries ("I 80;US 40" is two roads on one way), else its name, else ''
const refsOf = tags => { const refs = (tags.ref || '').split(';').map(s => s.trim()).filter(Boolean); return refs.length ? [...new Set(refs)] : [(tags.name || '').trim()]; };

// Lanes of the whole road. OSM counts one carriageway on a one-way way, and a motorway is one-way unless it says otherwise. null = not tagged
function lanesOf(tags){
  const n = parseInt(tags.lanes, 10); if (!(n > 0)) return null;
  const oneWay = /^(yes|true|1|-1)$/.test(tags.oneway || '') || (tags.highway === 'motorway' && tags.oneway !== 'no');
  return oneWay ? 2*n : n;
}

// steps: Map of step key -> [{ road, cls, lanes }]. A way adds itself to the step it crosses; the carriageways of one road are averaged
function addWay(steps, key, tags){
  const cls = CLASS[tags.highway]; if (!cls) return;
  const lanes = lanesOf(tags); if (!steps.has(key)) steps.set(key, []);
  for (const road of refsOf(tags)){
    let e = steps.get(key).find(o => o.road === road); if (!e) steps.get(key).push(e = { road, cls, lanes:null, n:0 });
    e.cls = Math.max(e.cls, cls);
    if (lanes !== null){ e.lanes = ((e.lanes || 0)*e.n + lanes)/(e.n + 1); e.n++; }
  }
}
const pack = steps => [...steps].map(([k, list]) => [k, list.map(e => [e.road, e.cls, e.lanes === null ? null : +e.lanes.toFixed(2)])]);
const unpack = list => new Map((list || []).map(([k, l]) => [k, l.map(([road, cls, lanes]) => ({ road, cls, lanes, n:lanes === null ? 0 : 1 }))]));

const LOOKED = 4000;                                         // ways on from one end that are looked at, for where a road lies on every square of a city
// The runs of the region: every step the routes take, and every step inside a town, joined into lines of squares along one road
// -> [{ road, squares, routes, cls, lanes }], each as long as it goes, its first square the one furthest west, or north of the other. A run may start, end and pass through
// in towns, so it can lie on several routes: routes has their indexes, the one with most of it first.
// A run counts by its weakest step's class, and by its mean lanes over the steps that have them
function runsOf({ routes, towns = [], steps, free, keyOf, wet = () => false, min = MIN_SQUARES }){
  const out = [], links = new Map(), id = s => s.x + ',' + s.y;                 // "x,y|E" or "x,y|S" -> the step from there: { a, b, route, on }
  const named = (p, q) => { const a = p.x < q.x || p.y < q.y ? p : q; return id(a) + (p.y === q.y ? '|E' : '|S'); };
  const link = (p, q, route) => {
    const [a, b] = p.x < q.x || p.y < q.y ? [p, q] : [q, p], k = named(a, b); if (links.has(k) || !free(a) || !free(b)) return;
    const on = steps.get(keyOf(a, b)); if (on) links.set(k, { a, b, route, on });
  };
  routes.forEach((sq, r) => { for (let i = 1; i < sq.length; i++) link(sq[i-1], sq[i], r); });
  for (const sq of towns) for (const p of sq) for (const q of sq) if (q.x - p.x + q.y - p.y === 1 && (q.x === p.x || q.y === p.y)) link(p, q, null);
  const via = (p, q, road) => { const l = links.get(named(p, q)), e = l && l.on.find(o => o.road === road); return e ? { ...l, e } : null; };
  const to = ({ x, y }, [dx, dy]) => ({ x:x + dx, y:y + dy }), next = p => [[1, 0], [0, 1], [-1, 0], [0, -1]].map(d => to(p, d));
  // the longest way on from the end of a line of squares, the one with the fewest corners among those as long
  const onward = (line, road, cls) => {
    const taken = new Set(line.map(id)), way = []; let best = { way:[], corners:0 }, looked = 0;
    const walk = (was, at, corners) => {
      if (way.length > best.way.length || (way.length === best.way.length && corners < best.corners)) best = { way:way.slice(), corners };
      for (const q of next(at)){ if (taken.has(id(q)) || looked >= LOOKED) continue; const s = via(at, q, road); if (!s || s.e.cls < cls || next(q).some(o => id(o) !== id(at) && taken.has(id(o)))) continue;
        looked++; taken.add(id(q)); way.push(q); walk(at, q, corners + (q.x - at.x !== at.x - was.x ? 1 : 0)); way.pop(); taken.delete(id(q)); }
    };
    walk(line[line.length - 2], line[line.length - 1], 0); return best.way;
  };
  const seen = new Set();
  for (const [k, l] of links) for (const { road } of l.on){
    const d = k.slice(-1) === 'E' ? [1, 0] : [0, 1]; if (via(to(l.a, [-d[0], -d[1]]), l.a, road)) continue;      // already inside a run
    let line = [{ x:l.a.x, y:l.a.y }]; for (let q; via(line[line.length - 1], q = to(line[line.length - 1], d), road);) line.push(q);
    const dry = sq => { const on = sq.slice(); while (on.length && wet(on[0])) on.shift(); while (on.length && wet(on[on.length - 1])) on.pop(); return on; };
    if (dry(line).length >= min){ const cls = Math.min(...line.slice(1).map((q, i) => via(line[i], q, road).e.cls)); line = [...line, ...onward(line, road, cls)]; line = [...onward(line.slice().reverse(), road, cls).reverse(), ...line]; }
    line = dry(line); if (line.length < 2) continue;
    const [a, b] = [line[0], line[line.length - 1]]; if (b.x < a.x || (b.x === a.x && b.y < a.y)) line.reverse();
    const key = road + '|' + line.map(id).join(';'); if (seen.has(key)) continue; seen.add(key);      // two straight runs of one road, joined by a corner
    const run = line.slice(1).map((q, i) => via(line[i], q, road)), count = new Map(); for (const s of run) if (s.route !== null) count.set(s.route, (count.get(s.route) || 0) + 1);
    if (!count.size) continue;                                                   // all of it inside one town
    const ln = run.filter(s => s.e.lanes !== null).map(s => s.e.lanes);
    out.push({ road, squares:line, routes:[...count].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(c => c[0]),
      cls:Math.min(...run.map(s => s.e.cls)), lanes:ln.length ? ln.reduce((a, b) => a + b, 0)/ln.length : null });
  }
  return out;
}
// the most squares a run has in one straight line, and its corners: the indexes of the squares it turns in
const cornersOf = ({ squares:sq }) => sq.map((_, i) => i).filter(i => i && i < sq.length - 1 && (sq[i].x - sq[i-1].x !== sq[i+1].x - sq[i].x));
const straightOf = run => [0, ...cornersOf(run), run.squares.length - 1].reduce((n, c, i, l) => Math.max(n, i ? c - l[i-1] + 1 : 1), 1);

// One key for a road number however it is written: "I-66" and "I 66"; "SR-28", "VA 28" and "Hwy 28" (a state's or province's road)
function numberOf(ref){
  const m = ref.toUpperCase().replace(/[\s.-]/g, '').match(/^([A-Z]*)(\d.*)$/);
  return m ? (m[1].length === 1 || m[1] === 'US' ? m[1] : '#') + m[2] : '';
}
// OpenStreetMap ways without shapes, [{ x, y, tags }], x,y the square of their middle -> Map of "x,y|number" -> { cls:{ class: ways }, lanes:{ lanes: ways } }.
// wanted: the numbers the region's own roads have, so nothing else is kept
function survey(ways, wanted){
  const out = new Map();
  for (const { x, y, tags } of ways){
    const cls = CLASS[tags.highway]; if (!cls) continue; const lanes = lanesOf(tags);
    for (const no of new Set([tags.ref, tags.int_ref].filter(Boolean).flatMap(r => r.split(';')).map(numberOf))){
      if (!no || !wanted.has(no)) continue;
      const k = `${x},${y}|${no}`, e = out.get(k) || { cls:{}, lanes:{} }; out.set(k, e);
      e.cls[cls] = (e.cls[cls] || 0) + 1; if (lanes !== null) e.lanes[lanes] = (e.lanes[lanes] || 0) + 1;
    }
  }
  return out;
}
// The middle one of a tally { value: count }, so a short stretch of turn lanes doesn't count for the whole road. null = nothing in it
function middle(tally){
  const e = Object.entries(tally).map(([v, n]) => [+v, n]).sort((a, b) => a[0] - b[0]); let left = e.reduce((s, [, n]) => s + n, 0)/2;
  for (const [v, n] of e){ left -= n; if (left <= 0) return v; }
  return null;
}
// A run with the surveyed class and lanes; its squares first, their neighbours only if the road isn't in them (the bundled lines are about 1 km off).
// A road the survey doesn't have keeps what it had
function surveyed(run, info){
  const no = numberOf(run.road); if (!info || !no) return run;
  const sum = around => { const seen = new Set(), t = { cls:{}, lanes:{} };
    for (const s of run.squares) for (let dy = -around; dy <= around; dy++) for (let dx = -around; dx <= around; dx++){
      const k = `${s.x + dx},${s.y + dy}|${no}`, e = info.get(k); if (!e || seen.has(k)) continue; seen.add(k);
      for (const f of ['cls', 'lanes']) for (const [v, n] of Object.entries(e[f])) t[f][v] = (t[f][v] || 0) + n;
    } return t; };
  let t = sum(0); if (middle(t.cls) === null) t = sum(1); if (middle(t.cls) === null) return run;
  const lanes = middle(t.lanes); return { ...run, cls:middle(t.cls), lanes:lanes === null ? run.lanes : lanes };
}

// g: { routes: lists of squares, towns: lists of squares, steps, info: a survey or nothing, free(square), wet(square), keyOf(a, b), rand(run): a seeded number for the last tie, min }
// -> every run that is long enough, best first
function rank(g){
  const min = g.min || MIN_SQUARES;
  return runsOf({ ...g, min }).filter(r => straightOf(r) >= min).map(r => surveyed(r, g.info))
    .map(r => ({ r, t:g.rand(r) }))
    .sort((a, b) => b.r.cls - a.r.cls || (b.r.lanes || 0) - (a.r.lanes || 0) || b.r.squares.length - a.r.squares.length || a.t - b.t).map(o => o.r);
}

const goes = run => { const n = cornersOf(run).length; return n ? `round ${n} corner${n > 1 ? 's' : ''}` : run.squares[0].x === run.squares[1].x ? 'north to south' : 'east to west'; };
const describe = run => `${run.road || 'an unnamed road'} (${WORD[run.cls]}${run.lanes === null ? ', lanes unknown' : `, about ${Math.round(run.lanes)} lanes`}), ${run.squares.length} squares ${goes(run)}`;

const api = { MIN_SQUARES, refsOf, lanesOf, addWay, pack, unpack, numberOf, survey, surveyed, runsOf, cornersOf, straightOf, rank, goes, describe };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.CyclingRoad = api;
})(typeof self !== 'undefined' ? self : this);
