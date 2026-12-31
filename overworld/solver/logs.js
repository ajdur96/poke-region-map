// The fallen logs of the forest task (docs/specs/restoration-tasks.md, T2): some logs in the grass of one map of every forest portion, closed until
// the player's helper has carved them. The map's blocks hold them hollow; the game closes them (engine/restorationTasks).
//
//   chooseLogs(solved, portions)   portions: [{ at:{ x, y }, squares:[{ x, y }] }], a forest's restoration spots (encounters/restorationSpots.js).
//                                  Sets `logs` on one square of each: { at:[[x, y] of a log's left end, ...], catcher:[x, y] }, and draws
//                                  the logs in its blocks. Returns the portions without room.
'use strict';

const { reached } = require('./lots.js'), { hash32 } = require('./solver.js');

const SETS = new Set(['petalburg', 'rustboro']);  // the tilesets that have the logs (engine/restorationTasks/drawParkingLot.py)
const LOG = [0x3DD, 0x3E0, 0x3DF];                // left end, hollow middle, right end
const GRASS = [1, 4, 13];                         // plain, flowers, tall
const EDGE = { x:7, y:5 };                        // a neighbour's edge is drawn as laid, with hollow logs: they keep out of sight of it
const MANY = 4, FEW = 2;                          // logs per map, and the least that will do
const NEAR = 9;                                   // tiles from the first log to the others
const id = b => b & 0x3FF, solid = b => (b >> 10) & 3;

/* Ground for up to MANY logs on a square, close together but not in a row: { at, catcher } or null. The way to every place stays open. */
function placeLogs(q, seed = 0){
  const N = q.w, H = q.h, B = q.blocks, rocks = new Set(((q.landmark || {}).rocks || []).map(([x, y]) => y*N + x));
  const walked = B.map((b, c) => !solid(b) && b >> 12 === 3 && !rocks.has(c)), grass = B.map((b, c) => walked[c] && GRASS.includes(id(b)));
  const start = B.findIndex((b, c) => walked[c] && !GRASS.includes(id(b))), from = start < 0 ? walked.indexOf(true) : start; if (from < 0) return null;
  const met = reached(B, N, from), clear = (x, y, w, h) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (!grass[(y + j)*N + x + i] || !met.has((y + j)*N + x + i)) return false; return true; };
  const room = []; for (let y = EDGE.y + 1; y < H - EDGE.y - 1; y++) for (let x = EDGE.x + 1; x < N - EDGE.x - 3; x++) if (clear(x - 1, y - 1, 5, 3)) room.push([x, y]);
  const order = room.map(p => [hash32(seed, p[0], p[1], 0x106), p]).sort((a, b) => a[0] - b[0]).map(p => p[1]); let best = null;
  for (const first of order.slice(0, 60)){
    const at = [first]; let far = 0;
    const others = order.map(p => [Math.abs(p[0] - first[0]) + Math.abs(p[1] - first[1]), p]).filter(([d]) => d <= NEAR).sort((a, b) => a[0] - b[0]);
    for (const [d, p] of others) if (at.length < MANY && at.every(o => (Math.abs(o[0] - p[0]) > 4 || Math.abs(o[1] - p[1]) > 2) && o[0] !== p[0] && o[1] !== p[1])){ at.push(p); far += d; }
    if (at.length < FEW || (best && (at.length < best.at.length || (at.length === best.at.length && far >= best.far)))) continue;
    // everything stays within reach, and somebody can stand by without blocking a way
    const cells = new Set(at.flatMap(([x, y]) => [0, 1, 2].map(i => y*N + x + i))), open = extra => { const b = B.map((v, c) => cells.has(c) || c === extra ? v | 1 << 10 : v), m = reached(b, N, from); return [...met].every(c => m.has(c) || cells.has(c) || c === extra); };
    if (cells.has(from) || !open(-1)) continue;
    const mid = [at.reduce((a, p) => a + p[0] + 1, 0)/at.length, at.reduce((a, p) => a + p[1], 0)/at.length];
    const beside = c => cells.has(c) || cells.has(c - 1) || cells.has(c + 1) || cells.has(c - N) || cells.has(c + N);
    const stand = [...met].filter(c => walked[c] && id(B[c]) === 1 && !beside(c)).sort((a, b) => Math.hypot(a % N - mid[0], ((a/N) | 0) - mid[1]) - Math.hypot(b % N - mid[0], ((b/N) | 0) - mid[1]) || a - b).slice(0, 12).find(open);
    if (stand !== undefined) best = { at, far, catcher:[stand % N, (stand/N) | 0] };
  }
  return best && { at:best.at.sort((a, b) => a[1] - b[1] || a[0] - b[0]), catcher:best.catcher };
}

function chooseLogs(solved, portions){
  const squares = new Map(solved.squares.filter(q => !q.look).map(q => [`${q.x},${q.y}`, q])), without = [];
  for (const portion of portions){
    const far = q => Math.hypot(q.x - portion.at.x, q.y - portion.at.y); let best = null;
    const can = portion.squares.map(s => squares.get(`${s.x},${s.y}`)).filter(q => q && SETS.has(q.secondary || solved.secondary) && !q.lot && !q.deck && !q.sheer && !(q.buildings || []).length).sort((a, b) => far(a) - far(b));
    for (const q of can){ const logs = placeLogs(q, hash32(q.x, q.y)); if (logs && (!best || logs.at.length > best.logs.at.length)) best = { q, logs }; if (best && best.logs.at.length === MANY) break; }
    if (!best){ without.push(portion.at); continue; }
    const { q, logs } = best; q.logs = logs;
    for (const [x, y] of logs.at) LOG.forEach((t, i) => { q.blocks[y*q.w + x + i] = t | 1 << 10; });
  }
  return without;
}

module.exports = { chooseLogs, placeLogs, MANY, FEW };
