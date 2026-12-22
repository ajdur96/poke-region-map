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

const TownPacking = { TOWN_COUNT, TOWN_GAP, clash, swapInTowns };
if (typeof module !== 'undefined' && module.exports) module.exports = TownPacking;
if (typeof window !== 'undefined') window.TownPacking = TownPacking;
})();
