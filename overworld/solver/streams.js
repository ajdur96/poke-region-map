// O8a streams: a stream one or two coarse cells wide that lies where a square can't be built gives way sideways, not up. The real course
// says which edges it crosses and where; between them the square may bend it, the way Emerald's own streams bend round what stands there.
//
//   crossing  a route no bridge fits on (plan.js) gets a stretch of stream it can cross straight
//   landmark  the look has dry ground on the route's own bank, wide enough and with a row in front of its door
//   town      a stream that would part a town's openings runs under it: the town keeps the ends at its edges, and Emerald has no town
//             with a bridge between its houses
//
//   raised    in a rocky square the stream runs straight between two hills, for a bridge from one to the other (gorge.js), wherever the
//             plan's way crosses it; the way then crosses from west to east, the only way Emerald's raised bridges run outdoors
//
//   ladder    streams side by side with short links between them lose the links
//
// Wide water (three cells each way) never moves. Every cell on a square's edge stays, so neighbours still meet.
'use strict';
const { crossWater } = require('./plan.js'), { spots } = require('./gorge.js');

const WATER = 4, CELL = 4, DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const TRIES = 200, TURN = 3, WILD = 6, BRIDGE = 4;      // courses tried; cost of a bend, of the least liked cell, of one more bridge

function rng(seed){ let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; }

function parts(cells, per){                      // cells joined side by side
  const left = new Set(cells), out = [];
  for (const c0 of cells) if (left.delete(c0)){ const part = [c0]; out.push(part);
    for (const c of part) for (const [dx, dy] of DIRS){ const x = c % per + dx, y = ((c/per) | 0) + dy, n = y*per + x; if (x >= 0 && y >= 0 && x < per && y < per && left.delete(n)) part.push(n); } }
  return out;
}
const edge = (c, per) => { const x = c % per, y = (c/per) | 0; return x === 0 || y === 0 || x === per - 1 || y === per - 1; };
// The water that stays: a square's edge, and every block of three cells by three
function fixed(mass, per){
  const wet = (x, y) => mass[y*per + x] === WATER, out = new Set();
  for (let c = 0; c < per*per; c++) if (mass[c] === WATER && edge(c, per)) out.add(c);
  for (let y = 0; y + 2 < per; y++) for (let x = 0; x + 2 < per; x++){ const block = Array.from({ length:9 }, (_, i) => [x + i % 3, y + ((i/3) | 0)]); if (block.every(([a, b]) => wet(a, b))) for (const [a, b] of block) out.add(b*per + a); }
  return out;
}
// Which openings can be walked to from which: the bank each stands on
function banks(mass, per, ports){
  const part = parts(Array.from({ length:per*per }, (_, c) => c).filter(c => mass[c] !== WATER), per), cell = (s, t) => s === 'E' ? t*per + per - 1 : s === 'W' ? t*per : s === 'S' ? (per - 1)*per + t : t;
  return { of:Object.entries(ports).map(([s, t]) => part.find(p => p.includes(cell(s, t)))) };
}
// Dry ground for a look on a bank a corridor runs on, with a row free below it; far: cells kept clear at the edges
function roomFor(mass, per, size, net){
  const w = Math.ceil((size.w + 2)/4), h = Math.ceil((size.h + 2)/4) + 1, far = size.far, bank = parts(Array.from({ length:per*per }, (_, c) => c).filter(c => mass[c] !== WATER), per).filter(p => net.some(c => p.includes(c))).flat(), dry = new Set(bank);
  for (let y = far; y + h <= per; y++) for (let x = far; x + w <= per - far; x++) if (Array.from({ length:w*h }, (_, i) => (y + ((i/w) | 0))*per + x + i % w).every(c => dry.has(c) && !net.includes(c))) return true;
  return false;
}
// Water that only touches at a corner, within the square
const corners = (mass, per) => { let n = 0; for (let y = 0; y + 1 < per; y++) for (let x = 0; x + 1 < per; x++){ const w = i => mass[(y + (i >> 1))*per + x + (i & 1)] === WATER; if (w(0) === w(3) && w(1) === w(2) && w(0) !== w(1)) n++; } return n; };

// One course: the ends of each stream joined again through the square, by the cheapest way over ground nobody liked or disliked but the dice
function course(mass, per, keep, avoid, ground, rand){
  const out = mass.slice(), like = Array.from({ length:per*per }, () => 1 + WILD*rand());
  for (let c = 0; c < per*per; c++) if (mass[c] === WATER && !keep.has(c)) out[c] = ground(c);
  for (const stream of parts(Array.from({ length:per*per }, (_, c) => c).filter(c => mass[c] === WATER), per)){
    const ends = parts(stream.filter(c => keep.has(c)), per); if (ends.length < 2) continue;
    const net = new Set(ends[0]);
    for (const end of ends.slice(1)){
      const D = new Map(), from = new Map(), open = [...net].map(c => [0, c, -1]), done = new Set(), goal = new Set(end); let hit = null;
      for (const [, c, k] of open) D.set(c*5 + k + 1, 0);
      while (open.length && hit === null){ open.sort((a, b) => a[0] - b[0]); const [d, c, k] = open.shift(), id = c*5 + k + 1; if (done.has(id)) continue; done.add(id); if (goal.has(c)){ hit = id; break; }
        DIRS.forEach(([dx, dy], j) => { const x = c % per + dx, y = ((c/per) | 0) + dy, n = y*per + x; if (x < 0 || y < 0 || x >= per || y >= per || (!goal.has(n) && (edge(n, per) || avoid(n)))) return;
          const nd = d + like[n] + (k >= 0 && k !== j ? TURN : 0), m = n*5 + j + 1; if (nd < (D.get(m) ?? Infinity)){ D.set(m, nd); from.set(m, id); open.push([nd, n, j]); } }); }
      if (hit === null) return null;
      for (let id = hit; id !== undefined; id = from.get(id)) net.add(Math.floor(id/5));
      for (const c of end) net.add(c);
    }
    for (const c of net) out[c] = WATER;
  }
  return out;
}

// Room for a raised bridge over a square's stream (gorge.js), with a way over it all the same if the hills find no place: banks run straight there (water.js)
function gorgeRoom(q, mass, per, ports){
  try { if (!crossWater(q, mass, per, ports).crossings.length) return false; } catch (e){ return false; }
  return spots((x, y) => mass[((y/CELL) | 0)*per + ((x/CELL) | 0)] === WATER, per*CELL).length > 0;
}

// q: a square of fromPlan with its mass, raise: it may have a raised bridge; ports: its openings; size: { w, h, far } of its landmark's look, or null.
// avoid(c): a cell kept dry for a route; ground(c): what a cell becomes without its water;
// was: the mass before water gave way to the openings. Returns { mass, why } or null when it can stay as it is.
function bend(q, per, ports, size, avoid, ground, seed, was = q.mass){
  const mass = q.mass, keep = fixed(mass, per), loose = mass.map((m, c) => c).filter(c => mass[c] === WATER && !keep.has(c)); if (!loose.length) return null;
  if (q.town){
    if (new Set(banks(was, per, ports).of).size < 2) return null;
    return { mass:mass.map((m, c) => m === WATER && !keep.has(c) ? ground(c) : m), why:'the stream runs under the town, which it would cut in two' };
  }
  if (q.raise && !gorgeRoom(q, mass, per, ports)){
    const rand = rng(seed ^ 0x4B1D); let best = null;       // three or four rows of cells dry on both sides of a straight stretch, in the middle column, where a hill fits on both sides
    for (const cx of [per >> 1]) for (const [tall, far] of [[2, 4], [1, 3]]) for (const cy of [3, 4, 2, 1, 5]) for (let n = 0; n < TRIES/4; n++){
      const m = course(mass, per, keep, c => avoid(c) || (((c/per) | 0) >= cy - 1 && ((c/per) | 0) <= cy + tall && Math.abs(c % per - cx) < far && c % per !== cx), ground, rand); if (!m || corners(m, per) || !gorgeRoom(q, m, per, ports)) continue;
      const score = m.filter((v, c) => (v === WATER) !== (mass[c] === WATER)).length; if (!best || score < best.score) best = { mass:m, score };
    }
    if (best) return { mass:best.mass, why:'the stream runs straight between two hills, for a raised bridge' };
  } else if (q.raise) return null;
  const fits = m => { let r; try { r = crossWater(q, m, per, ports); } catch (e){ return null; } const net = [...r.path, ...r.trail]; return { bridges:r.crossings.length, room:!size || roomFor(m, per, size, net) }; };
  const now = fits(mass); if (now && now.room) return null;
  const rand = rng(seed); let best = null;
  for (let n = 0; n < TRIES; n++){
    const m = course(mass, per, keep, avoid, ground, rand); if (!m || corners(m, per)) continue;
    const f = fits(m); if (!f || (now && !f.room)) continue;
    const score = m.filter((v, c) => (v === WATER) !== (mass[c] === WATER)).length + BRIDGE*f.bridges + (f.room ? 0 : 1000); if (!best || score < best.score) best = { mass:m, score, room:f.room };
  }
  return best && { mass:best.mass, why:now ? 'the stream bends to leave room for its landmark' : 'the stream bends so a bridge fits' };
}
// Streams that run side by side with short links between them make a ladder of islets no bigger than ISLET cells: the longest arm round each goes.
// cells: the region's masses, w wide; changed in place. Returns the cells of water that went.
const ISLET = 6;
function unloop(cells, w){
  const h = cells.length/w, wet = c => cells[c] === WATER, near = c => DIRS.map(([dx, dy]) => { const x = c % w + dx, y = ((c/w) | 0) + dy; return x < 0 || y < 0 || x >= w || y >= h ? -1 : y*w + x; }), arms = c => near(c).filter(n => n >= 0 && wet(n));
  let gone = 0;
  for (let again = true; again;){
    again = false; const seen = new Uint8Array(cells.length);
    for (let c0 = 0; c0 < cells.length && !again; c0++){
      if (wet(c0) || seen[c0]) continue;
      const land = [c0]; seen[c0] = 1; let shore = false;
      for (const c of land) for (const n of near(c)) if (n < 0) shore = true; else if (!wet(n) && !seen[n]){ seen[n] = 1; land.push(n); }
      if (shore || land.length > ISLET) continue;
      const done = new Set(); let best = [];
      for (const c of new Set(land.flatMap(near).filter(wet))){
        if (done.has(c) || arms(c).length !== 2 || near(c).includes(-1)) continue;
        const arm = [c]; done.add(c); for (const a of arm) for (const n of arms(a)) if (!done.has(n) && arms(n).length === 2 && !near(n).includes(-1)){ done.add(n); arm.push(n); }
        // a straight arm between two others; round a corner it is the stream itself
        const straight = arm.every(a => a % w === c % w) || arm.every(a => ((a/w) | 0) === ((c/w) | 0)); if (straight && arm.length > best.length) best = arm;
      }
      if (best.length){ for (const c of best) cells[c] = cells[land[0]]; gone += best.length; again = true; }
    }
  }
  return gone;
}
module.exports = { bend, unloop, gorgeRoom };
