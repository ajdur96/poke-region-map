// Fitting a region's 16 towns on the grid. Pure: squares in, squares out.
// Plain script and Node module, like encounters/dungeonPlace.js, until F2 brings ES modules.
(() => {
'use strict';
const TOWN_COUNT = 16;        // every region has 16 towns, no more and no fewer (PL-15)
// Towns and cities keep at least two empty squares between them (Chebyshev distance ≥ 3 between footprints),
// so every pair has room for a route.
const TOWN_GAP = 3;
const clash = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) < TOWN_GAP;

// Room for more: swap one pick for two others wherever that fits the gap, giving up the smallest picks first.
// Picking biggest first can box places in, leaving a region short although 16 real places would fit it.
// chosen, pool: [{ x, y, score }], pool in order of preference; returns up to `want` picks.
function swapInTowns(chosen, pool, want){
  let grew = true;
  while (chosen.length < want && grew){
    grew = false;
    for (const out of chosen.slice().sort((a, b) => a.score - b.score)){
      const rest = chosen.filter(o => o !== out), seen = new Set();
      const fits = pool.filter(c => c !== out && !rest.some(o => clash(o, c)) && !seen.has(c.x + ',' + c.y) && seen.add(c.x + ',' + c.y));
      let pair = null;
      for (let i = 0; i < fits.length && !pair; i++){ const mate = fits.slice(i + 1).find(c => !clash(c, fits[i])); if (mate) pair = [fits[i], mate]; }
      if (pair){ chosen = [...rest, ...pair]; grew = true; break; }
    }
  }
  return chosen;
}

// Fills a region that comes up short, with real names only:
//   1. a crowded-out place moves to the nearest free square, up to MAX_SHIFT squares away
//   2. any town still missing gets the free square farthest from the others, and the name of the nearest place not on
//      the map yet: one inside the frame first, then one outside it
//   3. out of land, towns float on the water like Pacifidlog: a real place takes the water square nearest to it, and
//      once those run out, a place from outside the frame takes the one farthest from the other towns
// chosen, names, outside: [{ name, x, y, score }] with true positions (outside ones lie off the grid); land: free squares
// [{ x, y }] a town may stand on; water: the same at sea. Floating towns get `floating`. Moved towns get `moved` (squares), names from outside the frame get `borrowed`.
// Returns fewer than `want` only when the squares or the names run out.
const MAX_SHIFT = 4;
const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function fillTowns(chosen, names, outside, land, want, water = []){
  let towns = chosen.slice();
  const free = (squares = land) => squares.filter(q => !towns.some(o => clash(o, q)));
  const onMap = c => towns.some(t => t.name === c.name);
  while (towns.length < want){
    let best = null; const squares = free();
    for (const c of names) if (!onMap(c)) for (const q of squares){
      const d = apart(c, q); if (d <= MAX_SHIFT && (!best || d < best.d || (d === best.d && c.score > best.c.score))) best = { c, q, d };
    }
    if (!best) break;
    towns.push({ ...best.c, x:best.q.x, y:best.q.y, moved:Math.round(best.d) });
  }
  while (towns.length < want){
    const squares = free();
    if (squares.length){
      const room = q => towns.length ? Math.min(...towns.map(t => apart(t, q))) : 0;
      const q = squares.reduce((a, b) => room(b) > room(a) ? b : a);
      towns.push({ x:q.x, y:q.y, score:0 });
    } else {                                        // boxed in: a rearranged region may hold more
      const more = swapInTowns(towns, land.map(q => ({ x:q.x, y:q.y, score:0 })), want);
      if (more.length === towns.length) break;
      towns = more;
    }
  }
  while (towns.length < want){
    const squares = free(water); if (!squares.length) break;
    let best = null;
    for (const c of names) if (!onMap(c)) for (const q of squares){
      const d = apart(c, q); if (!best || d < best.d || (d === best.d && c.score > best.c.score)) best = { c, q, d };
    }
    if (best) towns.push({ ...best.c, x:best.q.x, y:best.q.y, moved:Math.round(best.d), floating:true });
    else {
      const room = q => towns.length ? Math.min(...towns.map(t => apart(t, q))) : 0;
      const q = squares.reduce((a, b) => room(b) > room(a) ? b : a);
      towns.push({ x:q.x, y:q.y, score:0, floating:true });
    }
  }
  for (const list of [names, outside]) for (;;){
    let best = null;
    for (const t of towns) if (!t.name) for (const c of list) if (!onMap(c)){ const d = apart(c, t); if (!best || d < best.d) best = { c, t, d }; }
    if (!best) break;
    towns[towns.indexOf(best.t)] = { ...best.c, x:best.t.x, y:best.t.y, floating:best.t.floating, ...(list === outside ? { borrowed:true } : { moved:Math.round(best.d) }) };
  }
  return towns.filter(t => t.name);
}

const TownPacking = { TOWN_COUNT, TOWN_GAP, MAX_SHIFT, clash, swapInTowns, fillTowns };
if (typeof module !== 'undefined' && module.exports) module.exports = TownPacking;
if (typeof window !== 'undefined') window.TownPacking = TownPacking;
})();
