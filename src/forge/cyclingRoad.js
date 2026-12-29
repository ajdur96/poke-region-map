// Where the region's Cycling Road goes (owner, 2026-12-27; docs/decisions/overworld.md › Cycling Road): "the score is all road class and
// lane count, but must meet a minimum number of straight squares."
//
//   roads   every step between two squares keeps the real roads that cross it: their class and their lanes, both directions together
//   runs    a route's squares in one straight line along one road, clear of towns and landmarks. The deck may cross water, but both ends
//           stand on land (owner, 2026-12-29), so water squares at either end are cut off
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

// The straight runs of one route: squares in order -> [{ road, squares, cls, lanes }], each as long as it goes.
// A run counts by its weakest step's class, and by its mean lanes over the steps that have them
function runsOf(squares, steps, free, keyOf, wet = () => false){
  const out = [], n = squares.length;
  const at = i => i < 1 || i >= n || !free(squares[i-1]) || !free(squares[i]) ? [] : steps.get(keyOf(squares[i-1], squares[i])) || [];
  const dir = i => (squares[i].x - squares[i-1].x) + ',' + (squares[i].y - squares[i-1].y);
  const goesOn = (i, road) => i > 1 && i < n && dir(i) === dir(i-1) && at(i).some(e => e.road === road);
  for (let i = 1; i < n; i++) for (const { road } of at(i)){
    if (goesOn(i, road) && at(i-1).some(e => e.road === road)) continue;           // already inside a run
    let j = i; while (goesOn(j + 1, road)) j++;
    let a = i - 1, b = j; while (a < b && wet(squares[a])) a++; while (b > a && wet(squares[b])) b--;
    if (a === b) continue;
    const es = []; for (let k = a + 1; k <= b; k++) es.push(at(k).find(e => e.road === road));
    const ln = es.filter(e => e.lanes !== null).map(e => e.lanes);
    out.push({ road, squares:squares.slice(a, b + 1), cls:Math.min(...es.map(e => e.cls)), lanes:ln.length ? ln.reduce((a, b) => a + b, 0)/ln.length : null });
  }
  return out;
}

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

// g: { routes: lists of squares, steps, info: a survey or nothing, free(square), wet(square), keyOf(a, b), rand(run): a seeded number for the last tie, min }
// -> every run that is long enough, best first, each with its route's index
function rank(g){
  const min = g.min || MIN_SQUARES;
  return g.routes.flatMap((sq, route) => runsOf(sq, g.steps, g.free, g.keyOf, g.wet).filter(r => r.squares.length >= min).map(r => ({ route, ...surveyed(r, g.info) })))
    .map(r => ({ r, t:g.rand(r) }))
    .sort((a, b) => b.r.cls - a.r.cls || (b.r.lanes || 0) - (a.r.lanes || 0) || b.r.squares.length - a.r.squares.length || a.t - b.t).map(o => o.r);
}

const goes = run => run.squares[0].x === run.squares[1].x ? 'north to south' : 'east to west';
const describe = run => `${run.road || 'an unnamed road'} (${WORD[run.cls]}${run.lanes === null ? ', lanes unknown' : `, about ${Math.round(run.lanes)} lanes`}), ${run.squares.length} squares ${goes(run)}`;

const api = { MIN_SQUARES, refsOf, lanesOf, addWay, pack, unpack, numberOf, survey, surveyed, runsOf, rank, goes, describe };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.CyclingRoad = api;
})(typeof self !== 'undefined' ? self : this);
