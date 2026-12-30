/*
 * Where a region's habitats are restored, a portion at a time (docs/decisions/encounters.md > Stage 7).
 *
 * A spot is one place with a restoration task. Finishing it gives the maps of its portion their tables after restoration; the last one completes the habitat.
 *   towns                       one spot each, for the whole town; an urban dungeon belongs to the nearest town
 *   caves, mines, sewers, ...   one spot each, for every floor
 *   open habitats               one for every so many families that live there after restoration, but never more than there are maps. The
 *                               region sets that number for itself, the same for all its habitats, so that it has about SPOTS spots in all.
 *                               Each covers the maps nearest to it; a cemetery, ruins or tower goes with the map it stands on
 *
 * Pure functions, no DOM: runs in the browser (window.RestorationSpots) and in Node.
 */
(function (root){
'use strict';

const SPOTS = 55;                            // in a region (owner, 2026-12-29)
const EVEN = 1.5;                            // a portion is at most this many times the average one (Claude's)
const MAX = 93;                              // flags the game has for them (engine/regionBlock, FLAG_RESTORED_SPOT_1)
const PLACES = new Set(['S1', 'S2', 'SF1', 'SF2', 'SM1', 'M4']);     // biomes that are all indoors
const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), key = s => `${s.x},${s.y}`;

/* k of the squares, spread out, each with the squares nearest to it: [{ at, squares }]. The squares are the same for the same list, whatever its order. */
function portions(list, k){
  const squares = list.slice().sort((a, b) => a.y - b.y || a.x - b.x), sum = (s, all) => all.reduce((n, o) => n + apart(s, o), 0);
  const middle = all => all.reduce((best, s) => { const d = sum(s, all); return !best || d < best.d - 1e-9 ? { s, d } : best; }, null).s;
  let at = [middle(squares)], own;
  while (at.length < k) at.push(squares.reduce((best, s) => { const d = Math.min(...at.map(a => apart(a, s))); return !best || d > best.d + 1e-9 ? { s, d } : best; }, null).s);
  const room = Math.ceil(EVEN*squares.length/k);
  const share = () => { const out = at.map(() => []), left = new Set(squares), pairs = squares.flatMap((s, n) => at.map((a, i) => [apart(a, s), i, n])).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
    for (const [, i, n] of pairs) if (left.has(squares[n]) && out[i].length < room){ out[i].push(squares[n]); left.delete(squares[n]); } return out; };
  for (let t = 0; t < 30; t++){ own = share(); const next = own.map(middle); if (next.every((s, i) => s === at[i])) break; at = next; }
  own = share();
  return at.map((s, i) => ({ at:s, squares:own[i] })).sort((a, b) => a.at.y - b.at.y || a.at.x - b.at.x);
}

/* habitats: [{ families, maps }], each to get a spot for every `rate` families; want: spots for all of them together
   -> the rate that comes nearest to that, the larger one of two. */
const spotsAt = (h, rate) => Math.min(h.maps, Math.max(1, Math.ceil(h.families/rate - 1e-9)));
function rateFor(habitats, want){
  const rates = [...new Set(habitats.flatMap(h => Array.from({ length:h.maps }, (_, n) => h.families/(n + 1))))].filter(q => q > 0).sort((a, b) => b - a); let best = null;
  for (const rate of rates){ const off = Math.abs(habitats.reduce((n, h) => n + spotsAt(h, rate), 0) - want); if (!best || off < best.off) best = { rate, off }; }
  return best ? best.rate : 1;
}

/* zones: ZoneProfiles' zones; biomeOf: zone id -> biome code; after: generate's zones after restoration
   -> { list:[{ number, biome, at:{ x, y }, zones:[ids] }], of:{ zone id: number }, rate }, numbered from 1 */
function choose(zones, biomeOf, after){
  const families = {}, groups = [], byBiome = {};
  for (const z of after){ const s = families[biomeOf(z.id)] = families[biomeOf(z.id)] || new Set(); for (const byT of Object.values(z.tables)) for (const l of Object.values(byT)) l.forEach(n => s.add(n)); }
  for (const z of zones){ const b = biomeOf(z.id); if (b) (byBiome[b] = byBiome[b] || []).push(z); }
  const byOwner = list => { const o = new Map(); for (const z of list){ const k = z.kind + z.ownerId; if (!o.has(k)) o.set(k, []); o.get(k).push(z); } return [...o.values()]; };
  const nearest = (from, z) => from.reduce((a, g) => { const d = Math.min(...g.zones.map(q => apart(q.square, z.square))); return !a || d < a.d - 1e-9 ? { g, d } : a; }, null).g;
  const mapsOf = list => { const maps = list.some(z => z.kind !== 'dungeon') ? list.filter(z => z.kind !== 'dungeon') : list; return [...new Map(maps.map(z => [key(z.square), z.square])).values()]; };
  const single = biome => biome === 'T7' || PLACES.has(biome), open = Object.keys(byBiome).filter(b => !single(b)).map(biome => ({ biome, squares:mapsOf(byBiome[biome]), families:(families[biome] || new Set()).size }));
  const placed = {}; for (const [biome, list] of Object.entries(byBiome)) if (single(biome)){
    const towns = list.filter(z => z.kind === 'town'), rest = list.filter(z => z.kind !== 'town'), own = placed[biome] = byOwner(towns.length ? towns : list).map(g => ({ biome, at:g[0].square, zones:g }));
    if (towns.length){ const homes = own.map(o => ({ o, zones:o.zones.slice() })); for (const z of rest) nearest(homes, z).o.zones.push(z); }
  }
  const sizes = open.map(o => ({ families:o.families, maps:o.squares.length })), rate = rateFor(sizes, SPOTS - Object.values(placed).reduce((n, l) => n + l.length, 0));
  open.forEach(({ biome, squares }, n) => {
    const spots = portions(squares, spotsAt(sizes[n], rate)), at = new Map(spots.flatMap((s, i) => s.squares.map(q => [key(q), i]))), own = placed[biome] = spots.map(s => ({ biome, at:s.at, zones:[] }));
    const homes = own.map((o, i) => ({ o, zones:spots[i].squares.map(square => ({ square })) }));
    for (const z of byBiome[biome]) (at.has(key(z.square)) ? own[at.get(key(z.square))] : nearest(homes, z).o).zones.push(z);
  });
  for (const biome of Object.keys(byBiome)) groups.push(...placed[biome]);
  const list = groups.map((g, i) => ({ number:i + 1, biome:g.biome, at:{ x:g.at.x, y:g.at.y }, zones:g.zones.map(z => z.id) }));
  if (list.length > MAX) throw new Error(`${list.length} restoration spots, and the game has room for ${MAX}`);
  return { list, of:Object.fromEntries(list.flatMap(s => s.zones.map(id => [id, s.number]))), rate };
}

const api = { SPOTS, MAX, choose, portions, rateFor, spotsAt };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.RestorationSpots = api;
})(typeof self !== 'undefined' ? self : this);
