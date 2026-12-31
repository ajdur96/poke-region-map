// The collapsed roost of the cave task (docs/specs/restoration-tasks.md, S1): a dead end on one floor of every cave where the cave's flyers used to
// sleep, shut by a rockfall until the player's helper has smashed a way through. The floor's blocks hold it open, with daylight on the
// ground from a hole in the roof; the game puts the rocks in (engine/restorationTasks).
//
//   chooseRoosts(solved)   Sets `roost` on one floor of every cave: { fall:[[x, y], ...], light:[x, y] (its top left tile of 2x2), flyers:[[x, y], ...], hiker:[x, y] },
//                          and draws the ground of the way in and the light in its blocks. Returns the squares of the caves without room.
//
// Nothing the player needs is in there: it is a dead end of puzzles.js' kind, and one behind breakable rocks gets the fall in their
// place. One behind boulders is only taken where a floor has no other.
'use strict';

const { reached } = require('./lots.js'), { hash32 } = require('./solver.js'), LOOKS = require('./rules-cave.json').looks;

const KINDS = new Set(['cave', 'volcanic']);          // the dungeons of the biome (encounters/habitatNames.js, S1)
const SETS = new Set(['cave', 'volcanocave']);        // the tilesets that have the fall (engine/restorationTasks/roostTiles.json)
const WAY = 0x3EE, LIGHT = [0x3F1, 0x3F2, 0x3F3, 0x3F4];
const POCKET = [14, 150], ROWS = 3, MOST = 6;         // tiles in the dead end; how deep the fall is, and its tiles at most
const FLYERS = 3, ROCKS = 11, NEAR = 7;               // rocks that keep off the flags of the flyers (FLAG_TEMP_1C on); other people and rocks in sight of the fall
const id = b => b & 0x3FF, solid = b => (b >> 10) & 3, GROUND = 3 << 12;
const ledgeIds = new Set(Object.values(LOOKS).flatMap(l => JSON.stringify(l.ledge || []).match(/\d+/g) || []).map(Number));

/* The roost of a floor: { fall, light, flyers, hiker, pocket } or null. from: the tile the player comes in by. */
function placeRoost(f, low, from, seed = 0){
  const { w, h, blocks:B } = f, DIR = [1, -1, w, -w], open = c => c >= 0 && c < w*h && !solid(B[c]), plain = c => open(c) && id(B[c]) === low && B[c] >> 12 === 3;
  const xy = c => [c % w, (c/w) | 0], away = (a, b) => Math.max(Math.abs(a % w - b % w), Math.abs(((a/w) | 0) - ((b/w) | 0))), ways = Object.values(f.ways).map(([x, y]) => y*w + x), objects = f.objects || [], things = new Map(objects.map(o => [o.y*w + o.x, o.kind]));
  const met = reached(B.map((b, c) => (things.has(c) || (open(c) && B[c] >> 12 === 0) ? b | 1 << 10 : b)), w, from), found = [];
  const across = (c, d) => { const run = [c]; while (plain(run[run.length - 1] + d)) run.push(run[run.length - 1] + d); return run; }, walled = (run, d) => run.length < 4 && !open(run[0] - d) && !open(run[run.length - 1] + d);
  for (let c = 0; c < w*h; c++) for (const [d, e] of [[1, w], [w, 1]]) for (const side of [e, -e]){
    // from wall to wall with the player's side in front, then on into the dead end while the walls keep on
    if (!plain(c) || open(c - d)) continue; const run = across(c, d); if (run.length < 2 || !walled(run, d) || !run.every(k => plain(k - side) && met.has(k - side) && !things.has(k - side))) continue;
    const fall = run.slice(); for (let k = 1; k < ROWS && fall.length + run.length <= MOST; k++){ const next = run.map(v => v + k*side); if (!next.every(plain) || !walled(next, d)) break; fall.push(...next); }
    const shut = new Set(run), pocket = new Set([run[0] + side]); let ok = plain(run[0] + side);
    for (const v of pocket){ if (!ok || pocket.size > POCKET[1]) { ok = false; break; } for (const t of DIR){ const n = v + t; if (ledgeIds.has(id(B[n]))) ok = false; if (open(n) && !shut.has(n)) pocket.add(n); } }
    if (!ok || run.some(k => pocket.has(k - side)) || pocket.size - fall.length + run.length < POCKET[0]) continue;
    if ([...pocket].some(v => B[v] >> 12 !== 3 || ways.includes(v)) || run.some(k => ways.some(v => away(v, k) < 3))) continue;
    const room = [...pocket].filter(v => !fall.includes(v)), inside = new Set([...room, ...fall]), left = objects.filter(o => !inside.has(o.y*w + o.x)), near = left.filter(o => Math.abs(o.x - run[0] % w) <= 9 && Math.abs(o.y - ((run[0]/w) | 0)) <= 7).length; if (near > NEAR) continue;
    // the light in sight of the fall if it can be, else in the middle of the room, and clear of the fall
    const mid = xy(0).map((_, i) => room.reduce((a, v) => a + xy(v)[i], 0)/room.length), far = v => Math.hypot(v % w + .5 - mid[0], ((v/w) | 0) + .5 - mid[1]), clear = v => plain(v) && room.includes(v) && fall.every(o => Math.abs(o % w - v % w) + Math.abs(((o/w) | 0) - ((v/w) | 0)) > 1);
    const dim = v => run.some(k => Math.abs(v % w - k % w) > 5 || Math.abs(((v/w) | 0) - ((k/w) | 0)) > 3);
    const light = room.filter(v => [0, 1, w, w + 1].every(i => clear(v + i))).sort((a, b) => dim(a) - dim(b) || far(a) - far(b) || a - b)[0]; if (light === undefined) continue;
    // the flyers round it, in sight of each other but apart, each with a tile the player can talk to it from
    const lit = [0, 1, w, w + 1].map(i => light + i), perch = room.filter(v => clear(v) && !lit.includes(v)).sort((a, b) => Math.min(...lit.map(l => away(l, a))) - Math.min(...lit.map(l => away(l, b))) || hash32(seed, a) - hash32(seed, b)), flyers = [];
    for (const v of perch) if (flyers.length < FLYERS && flyers.every(o => away(o, v) > 1)){ const all = [...flyers, v], m = reached(B.map((b, k) => (all.includes(k) ? b | 1 << 10 : b)), w, run[0]); if (all.every(o => DIR.some(t => room.includes(o + t) && m.has(o + t))) && room.every(o => all.includes(o) || m.has(o))) flyers.push(v); }
    if (!flyers.length) continue;
    // who asks for help: beside the way there, never in it
    const front = run.map(k => k - side), stand = [...met].filter(v => plain(v) && !inside.has(v) && !things.has(v) && !front.includes(v) && away(v, run[0]) <= 5 && ways.every(o => away(o, v) > 2)).sort((a, b) => Math.hypot(a % w - front[0] % w, ((a - front[0])/w) | 0) - Math.hypot(b % w - front[0] % w, ((b - front[0])/w) | 0) || a - b).slice(0, 25)
      .find(v => { const m = reached(B.map((b, k) => (k === v || things.has(k) || inside.has(k) ? b | 1 << 10 : b)), w, from); return [...met].every(k => k === v || inside.has(k) || B[k] >> 12 !== 3 || m.has(k)); });
    if (stand === undefined) continue;
    found.push({ fall, light, flyers, hiker:stand, inside, score:Math.min(fall.length, 4)*10 + flyers.length*10 - Math.abs(room.length - 30)/4 - (run.some(k => things.has(k)) ? 6 : 0) - ([...inside].some(k => things.get(k) === 'boulder') ? 40 : 0) + (side === -w ? 4 : 0) + hash32(seed, c, side + w)/2**32 });
  }
  const best = found.sort((a, b) => b.score - a.score)[0];
  return best ? { fall:best.fall.sort((a, b) => a - b).map(xy), light:xy(best.light), flyers:best.flyers.sort((a, b) => a - b).map(xy), hiker:xy(best.hiker), inside:best.inside } : null;
}

function chooseRoosts(solved){
  const without = [];
  for (const d of solved.interiors || []){
    if (!KINDS.has(d.kind)) continue; let done = false;
    for (const [k, f] of d.floors.entries()){
      if (!SETS.has(f.secondary || d.secondary) || f.outdoor || f.fog || f.thinIce) continue;
      const [x, y] = f.ways[k ? 'back' : 'out'], c = y*f.w + x, from = [c - f.w, c + f.w, c - 1, c + 1].find(t => !solid(f.blocks[t]) && f.blocks[t] >> 12 === 3), roost = from !== undefined && placeRoost(f, LOOKS[d.look].low, from, hash32(d.square, k)); if (!roost) continue;
      const { inside, ...own } = roost, is = o => inside.has(o.y*f.w + o.x), nooks = (f.nooks || []).filter(o => !is(o)); f.roost = own;
      // no rocks but the fall's, and the loose ones that would need a flag of the flyers' go: they come last
      let rocks = 0; const kept = (f.objects || []).filter(o => !is(o) && (o.kind !== 'rock' || ++rocks <= ROCKS)); if (f.objects) f.objects = kept; if (f.nooks) f.nooks = nooks;
      for (const [i, j] of own.fall) f.blocks[j*f.w + i] = WAY | GROUND;
      LIGHT.forEach((t, i) => { f.blocks[(own.light[1] + (i >> 1))*f.w + own.light[0] + i % 2] = t | GROUND; });
      done = true; break;
    }
    if (!done){ const q = solved.squares[d.square]; without.push({ x:q.x, y:q.y }); }
  }
  return without;
}

module.exports = { chooseRoosts, placeRoost, WAY, LIGHT, ROCKS };
