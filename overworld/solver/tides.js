// The silted tide channel of the sea cave task (docs/specs/restoration-tasks.md, SM1): on one floor of every sea cave, a channel leads from the foot of a wall, where
// the sea comes in, to a pool on a beach. Plugs of sand shut it, so the pool is dry. The player's helper digs them out, and the water runs on as far as the first
// plug that is left. The floor's blocks hold the finished state, channel and pool full; the game draws sand over what is dry (engine/restorationTasks).
//
//   chooseTides(solved)   Sets `tide` on one floor of every sea cave: { from:[x, y], to:[x, y], pool:[x, y, w, h], plugs:[[x, y], ...], worker:[x, y] }, and lays the
//                         channel in its blocks. Returns the squares of the sea caves without room.
//
// The channel runs down from `from`, then along the row of `to`, the tile beside the pool: the game goes by the same rule.
'use strict';

const { hash32 } = require('./solver.js'), rules = require('./rules-cave.json');

const PLUGS = [3, 5], APART = 3, LONG = 18;         // how many; tiles from one to the next; the longest channel
const DEEP_OFF = 3;                                 // no plug nearer to deep water: the player and the helper beside it must not stand where it rises
const id = b => b & 0x3FF, solid = b => (b >> 10) & 3, GROUND = 3 << 12;
const L = rules.looks.shoal, SHALLOW = L.pool[4], SAND = L.sand[4], POOL = new Set([...L.pool, ...L.deep]), FLOOR = new Set([L.low, ...L.sand]), FOOT = new Set([L.wall.S[0], L.wall.S[1]]);

const route = ([x0, y0], [x1, y1]) => { const out = []; for (let y = y0; y !== y1; y += Math.sign(y1 - y0)) out.push([x0, y]); for (let x = x0; x !== x1; x += Math.sign(x1 - x0)) out.push([x, y1]); return out.concat([[x1, y1]]); };

/* { from, to, pool, plugs, worker, way: the channel's tiles } of a floor, or null. start: a tile the player comes in by. */
function placeTide(f, start, seed = 0){
  const { w, h, blocks:B } = f, DIR = [1, -1, w, -w], at = ([x, y]) => y*w + x, wet = c => POOL.has(id(B[c])) && !solid(B[c]), ways = Object.values(f.ways).map(at), away = (a, b) => Math.abs(a % w - b % w) + Math.abs(((a/w) | 0) - ((b/w) | 0));
  const things = new Set((f.objects || []).map(o => at([o.x, o.y]))), deep = B.flatMap((b, c) => (wet(c) && b >> 12 === 1 ? [c] : [])), left = new Set(B.flatMap((_, c) => (wet(c) ? [c] : []))); let best = null;
  const walk = shut => { const met = new Set([start]); for (const c of met) for (const d of DIR){ const e = c + d; if (!met.has(e) && !shut.has(e) && !solid(B[e]) && B[e] >> 12 === 3) met.add(e); } return met; }, open = walk(new Set());
  const plain = c => !solid(B[c]) && B[c] >> 12 === 3 && FLOOR.has(id(B[c])) && open.has(c) && !things.has(c) && ways.every(v => away(v, c) > 3);
  while (left.size){
    const body = new Set([left.values().next().value]); for (const c of body) for (const d of DIR) if (left.has(c + d)) body.add(c + d); for (const c of body) left.delete(c);
    const xs = [...body].map(c => c % w), ys = [...body].map(c => (c/w) | 0), x0 = Math.min(...xs), y0 = Math.min(...ys), x1 = Math.max(...xs), y1 = Math.max(...ys); if (body.size !== (x1 - x0 + 1)*(y1 - y0 + 1) || (f.lakes || []).some(l => body.has(at([l.x, l.y])) && (l.alcove || l.more))) continue;
    const ends = []; for (let y = y0 + 1; y < y1; y++) ends.push([x0 - 1, y], [x1 + 1, y]);
    for (const to of ends) if (plain(at(to))) for (let x = to[0]; plain(at([x, to[1]])) && Math.abs(x - to[0]) < LONG; x += to[0] < x0 ? -1 : 1){
      let y = to[1]; while (plain(at([x, y - 1]))) y--; const from = [x, y]; if (!FOOT.has(id(B[at([x, y - 1])])) || !solid(B[at([x, y - 1])])) continue;
      const way = route(from, to).map(at); if (way.length > LONG || way.length < 2 + APART*(PLUGS[0] - 1) + 1) continue;
      // the first plug two tiles down, so the water that waits behind it is seen
      const plugs = []; for (let k = 2; k < way.length && plugs.length < PLUGS[1]; k += APART) if (deep.every(v => !body.has(v) || away(v, way[k]) >= DEEP_OFF)) plugs.push(way[k]); if (plugs.length < PLUGS[0]) continue;
      const shut = new Set(plugs), met = walk(shut); if (![...open].every(c => shut.has(c) || met.has(c)) || !plugs.every(c => DIR.some(d => met.has(c + d)))) continue;
      const line = new Set(way), near = [...open].filter(c => plain(c) && !line.has(c) && !DIR.some(d => line.has(c + d)) && away(c, plugs[0]) < 7 && !body.has(c) && DIR.every(d => !body.has(c + d))).sort((a, b) => away(a, plugs[0]) - away(b, plugs[0]) || a - b).slice(0, 20);
      const worker = near.find(c => { const m = walk(new Set([...shut, c])); return [...met].every(v => v === c || m.has(v)); }); if (worker === undefined) continue;
      const score = plugs.length*2 + (deep.some(v => body.has(v)) ? 4 : 0) + Math.min(body.size, 80)/40 + hash32(seed, way[0], way.length)/2**32; if (!best || score > best.score) best = { score, from, to, pool:[x0, y0, x1 - x0 + 1, y1 - y0 + 1], plugs:plugs.map(c => [c % w, (c/w) | 0]), worker:[worker % w, (worker/w) | 0], way };
    }
  }
  return best;
}

function chooseTides(solved){
  const without = [];
  for (const d of solved.interiors || []){
    if (d.kind !== 'sea-cave') continue; let best = null;
    for (const [k, f] of d.floors.entries()){
      const [x, y] = f.ways[k ? 'back' : 'out'], c = y*f.w + x, start = [c, c + f.w, c - f.w, c + 1, c - 1].find(t => !solid(f.blocks[t]) && f.blocks[t] >> 12 === 3), got = start !== undefined && placeTide(f, start, hash32(d.square, k)); if (got && (!best || got.score > best.got.score)) best = { f, got };
    }
    if (!best){ const q = solved.squares[d.square]; without.push({ x:q.x, y:q.y }); continue; }
    const { f, got:{ from, to, pool, plugs, worker, way } } = best; for (const c of way) f.blocks[c] = SHALLOW | GROUND;
    const side = to[1]*f.w + (to[0] < pool[0] ? pool[0] : pool[0] + pool[2] - 1); f.blocks[side] = SHALLOW | GROUND;       // no shore where it runs in
    f.tide = { from, to, pool, plugs, worker };
  }
  return without;
}

module.exports = { chooseTides, placeTide, route, PLUGS, DEEP_OFF, SHALLOW, SAND, POOL };
