// The clogged corridor of the sewer task (docs/specs/restoration-tasks.md, SF2): on one floor of every sewer, a flooded stretch of corridor is full of murk, with junk
// stuck in it. The player's helper soaks the murk up patch by patch, and the player pulls out the junk. The floor's blocks hold the corridor dry, on
// ground of its own numbers; the game draws the murk over it (engine/restorationTasks).
//
//   chooseDrains(solved)   Sets `drain` on one floor of every sewer: { junk:[[x, y], ...], worker:[x, y] }, and lays the ground in its blocks. Returns the
//                          squares of the sewers without room.
//
// Every tile of the murk belongs to the piece of junk nearest to it, the first of them where two are as near: the game goes by the same rule. A stretch
// on the way on, which takes a Pokémon that surfs, stays as it is.
'use strict';

const { hash32 } = require('./solver.js'), rules = require('./rules-cave.json');

const MARK = 0x3D0;                                 // engine/restorationTasks/murkTiles.json: copies of the ground, plain and in shadow
const JUNK = [3, 6], WIDE = 4;                      // pieces, one for each cell of three tiles by three; from one cell to the next across
const id = b => b & 0x3FF, solid = b => (b >> 10) & 3, GROUND = 3 << 12;
// the ground of each look in the order of the copies, and what stands at the foot of a wall in water
const { sewer, brickSewer } = rules, H = sewer.tiles, N = brickSewer.names;
const LOOKS = { sewer:{ tall:6, top:2, ground:[H.floor, H.shade, H.top, H.topShade], face:H.face }, bricksewer:{ tall:7, top:3, ground:[N['floor a'], N['floor b'], N['floor, in shadow a'], N['floor, in shadow b']] } };
const DRY = { sewer:{ [H.endWet]:H.end, [H.endEast]:H.end, [H.endWest]:H.end }, bricksewer:{ [N['pipe, foot in water']]:N['pipe, foot'], [N['outlet 1 1, flowing']]:N['outlet 1 1'], [N['outlet 2 1, flowing']]:N['outlet 2 1'] } };

const nearest = (x, y, junk) => junk.map(([i, j], k) => [Math.abs(i - x) + Math.abs(j - y), k]).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0][1];

/* { junk, worker, cells: Map of tile to its new block, score } of a floor, or null. from: a tile the player comes in by. */
function placeDrain(f, set, from, seed = 0){
  const { w, h, blocks:B } = f, L = LOOKS[set], DIR = [1, -1, w, -w], xy = c => [c % w, (c/w) | 0], ways = Object.values(f.ways).map(([x, y]) => y*w + x), away = (a, b) => Math.abs(a % w - b % w) + Math.abs(((a/w) | 0) - ((b/w) | 0));
  const walk = (blocks, shut = new Set()) => { const met = new Set([from]); for (const c of met) for (const d of DIR){ const e = c + d; if (!met.has(e) && !shut.has(e) && !solid(blocks[e]) && blocks[e] >> 12 === 3) met.add(e); } return met; };
  const foot = walk(B), left = new Set(B.flatMap((b, c) => (!solid(b) && b >> 12 === 1 ? [c] : []))); let best = null;
  while (left.size){
    const body = new Set([left.values().next().value]); for (const c of body) for (const d of DIR) if (left.has(c + d)) body.add(c + d); for (const c of body) left.delete(c);
    // the cells it is made of: one piece of junk in the middle of each
    const junk = []; for (let y = L.top + 1; y < h; y += L.tall) for (let x = 2; x < w; x += WIDE) if (body.has(y*w + x)) junk.push([x, y]); if (junk.length < JUNK[0] || junk.length > JUNK[1]) continue;
    const cells = new Map(), now = B.slice(), set3 = (c, v) => { cells.set(c, v); now[c] = v; };
    for (const c of body){ const shade = solid(B[c - w]) > 0, k = set === 'sewer' ? (id(B[c + w]) === L.face ? 2 : 0) + (shade || solid(B[c - 1]) ? 1 : 0) : (shade ? 2 : 0) + c % w % 2; set3(c, MARK + k | GROUND); }
    // walls that stood in it are dry at the foot now, and nothing pours into it; the shore of water next to it is not redrawn, so there can be none
    for (const c of body) for (const d of [0, 1, -1, w, -w, -2*w]){ const e = c + d, to = DRY[set][id(B[e])]; if (to !== undefined && solid(B[e])){ if (set === 'sewer' && [1, -1].some(i => left.has(e + i) || (B[e + i] >> 12 === 1 && !solid(B[e + i]) && !body.has(e + i)))) continue; set3(e, to | B[e] & ~0x3FF); } }
    const shore = [...foot].filter(c => DIR.some(d => body.has(c + d))); if (!shore.length) continue;
    const after = walk(now); if (![...body].every(c => after.has(c)) || ways.some(v => !DIR.some(d => foot.has(v + d)) && DIR.some(d => after.has(v + d)))) continue;
    // each patch in reach once those before it are gone, with its junk in nobody's way
    const at = junk.map(([x, y]) => y*w + x), things = new Set(at), of = c => nearest(...xy(c), junk), met = walk(now, things); if (![...after].every(c => things.has(c) || met.has(c))) continue;
    const open = [...foot].filter(c => ![...body].some(v => away(v, c) < 2) && away(c, shore[0]) < 9 && id(B[c]) === L.ground[0] && ways.every(v => away(v, c) > 3)).sort((a, b) => away(a, shore[0]) - away(b, shore[0]) || a - b).slice(0, 20), worker = open.find(c => { const m = walk(now, new Set([c])); return [...after].every(v => v === c || m.has(v)); }); if (worker === undefined) continue;
    const score = junk.length + (after.size - foot.size - body.size ? 0 : 1) + hash32(seed, at[0])/2**32; if (!best || score > best.score) best = { score, junk, worker:xy(worker), cells, after, patches:new Set([...body].map(of)).size };
  }
  return best;
}

function chooseDrains(solved){
  const without = [];
  for (const d of solved.interiors || []){
    if (d.kind !== 'sewer') continue; let done = false;
    for (const [k, f] of d.floors.entries()){
      const set = f.secondary || d.secondary; if (!LOOKS[set]) continue; const [x, y] = f.ways[k ? 'back' : 'out'], c = y*f.w + x, from = [c, c + f.w, c - f.w].find(t => !solid(f.blocks[t]) && f.blocks[t] >> 12 === 3), got = from !== undefined && placeDrain(f, set, from, hash32(d.square, k)); if (!got) continue;
      const { junk, worker, cells, after } = got; for (const [c, v] of cells) f.blocks[c] = v; f.drain = { junk, worker };
      // the lake that was there is gone, and what it kept from walkers with it
      const reach = ([x0, y0, x1, y1]) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (after.has(y*f.w + x)) return true; return false; };
      const more = (f.lakes || []).flatMap(l => l.more || []).filter(b => !reach(b)); f.lakes = (f.lakes || []).filter(l => f.blocks[l.y*f.w + l.x] >> 12 === 1).map(({ more, alcove, ...l }) => (alcove && !reach(alcove) ? { ...l, alcove } : l)); if (f.lakes.length) f.lakes[0].more = more;
      done = true; break;
    }
    if (!done){ const q = solved.squares[d.square]; without.push({ x:q.x, y:q.y }); }
  }
  return without;
}

module.exports = { chooseDrains, placeDrain, nearest, MARK, JUNK };
