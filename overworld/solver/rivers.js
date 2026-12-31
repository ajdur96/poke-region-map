// The river full of trash of the river task (docs/specs/restoration-tasks.md, F1): pots, crates and boxes float in the river of one map in every river portion, two
// to a pile. The player rides the helper out and fishes the piles out one by one; a Pokémon that lives off the trash hides in the last one. The trash is objects of
// the map, so its blocks stay as they are (engine/restorationTasks).
//
//   chooseRivers(solved, portions)   portions: as chooseLakes. Sets `river` on one square of each: { piles:[[[x, y], [x, y]], ...], asker:[x, y] }. Returns the
//                                    portions without room.
//
// However narrow the river, the trash never shuts it: with every pile afloat the player still gets everywhere on the water, and to one side of each.
'use strict';

const { hash32 } = require('./solver.js'), { watersOf } = require('./lakes.js');

const PILES = 6, LEAST = 4, APART = [10, 8, 6, 5, 4], CALM = 24, NEAR = 12;      // piles, fewer in a short stream; tiles between two of them, as many as there is room for; open tiles the water has at least; from the asker to the nearest pile

function placeRiver(q, seed = 0){
  const { N, DIR, xy, away, waters, stander } = watersOf(q, CALM), rnd = (...v) => hash32(seed, ...v)/2**32; let best = null;
  for (const { swim, ride, shore } of waters){
    if (!shore.length) continue;
    // all of the water in one piece around the trash, and each piece within reach from it
    const open = trash => { const shut = new Set(trash), from = [...ride].find(c => !shut.has(c)), met = new Set([from]); for (const c of met) for (const d of DIR){ const e = c + d; if (ride.has(e) && !shut.has(e) && !(Math.abs(d) === 1 && ((e/N) | 0) !== ((c/N) | 0))) met.add(e); }
      return met.size === ride.size - shut.size && trash.every(c => DIR.some(d => met.has(c + d))); };
    // a pile: a tile and the one next to it, or cornerwise
    const pairs = [...swim].flatMap(c => { const two = [1, N, N + 1, N - 1, -1, -N, -N - 1, -N + 1].map(d => c + d).filter(e => swim.has(e) && open([c, e])).sort((a, b) => rnd(c, a, 1) - rnd(c, b, 1)); return two.length ? [[c, two[0]]] : []; }).sort((a, b) => rnd(a[0], 2) - rnd(b[0], 2));
    const inRow = pairs.slice().sort((a, b) => a[0] % N - b[0] % N || a[0] - b[0]);       // for a stream with room for no other way
    for (const [most, apart] of Array.from({ length:PILES - LEAST + 1 }, (_, k) => APART.map(a => [PILES - k, a])).flat()){
      let piles = []; for (const order of [pairs, inRow]) if (piles.length < most){ piles = []; for (const p of order) if (piles.length < most && piles.every(o => o.every(a => p.every(b => away(a, b) >= apart))) && open([...piles.flat(), ...p])) piles.push(p); }
      if (piles.length < most) continue;
      const near = c => Math.min(...piles.flat().map(p => away(p, c))), mid = shore.slice().sort((a, b) => near(a) - near(b) || a - b)[0], asker = stander(mid); if (asker === undefined || near(asker) > NEAR) continue;
      const score = most*100 + apart*10 + Math.min(swim.size, 200)/20; if (!best || score > best.score) best = { score, piles:piles.map(p => p.map(xy)), asker:xy(asker) }; break;
    }
  }
  return best;
}

function chooseRivers(solved, portions){
  const without = [];
  for (const p of portions){
    let best = null;
    for (const { x, y } of p.squares){
      const q = solved.squares.find(q => q.x === x && q.y === y && !q.look); if (!q || q.lot || q.lake || q.reef || q.shore || q.logs || q.meadow || q.deck || (q.buildings || []).length) continue;
      const got = placeRiver(q, hash32(x, y)); if (got && (!best || got.score > best.got.score)) best = { q, got };
    }
    if (!best){ without.push(p.at); continue; }
    const { piles, asker } = best.got; best.q.river = { piles, asker };
  }
  return without;
}

module.exports = { chooseRivers, placeRiver, PILES, LEAST };
