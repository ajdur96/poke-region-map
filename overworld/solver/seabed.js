// D4: the seabed under a sea cave's deepest floor. Owner, 2026-12-24: "the deepest floor should have a dive spot", which leads to a sealed
// chamber. The seabed has the floor's own size and each of its tiles lies right under the floor's, so a dive and a climb need only the
// engine's dive and emerge connections. Light sand is where a diver can come up: only right under the two pools. A dive spot (diveSpot.js) has
// one too, under its square; without a second patch of deep water it leads to a cave mouth in a wall instead.
//
// A coral reef (engine/coralReef; owner, 2026-12-30: a blanket yes to Team Aqua's art) is the same seabed in other tiles, with coral, kelp and
// sponges on its sand and its rock. They stand clear of rock and of each other, so nothing is ever shut off by one.
//
// L: rules-cave.json's seabed or reef, General's and the underwater tileset's own tiles and pairs. Browser-loadable (OverworldSeabed).
(function (root){
'use strict';

const TRIES = 200, EDGE = 3, ROCK = 3, FAR = 16;                        // rock kept along the map's edge, and the thinnest there is
function rng(seed){ let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; }

// from, to: [x0, y0, x1, y1], the deep water of the pool dived into and of the sealed one, or null for a cave mouth (mouth, the tile swum into, at least FAR tiles away). { w, h, cells:[metatile, collision, elevation], from, to or mouth } or null
function seabed(L, w, h, from, to, seed){
  const legal = [L.east, L.south].map(p => new Set(p.map(([a, b]) => a*1024 + b)));
  for (let t = 0; t < TRIES; t++){ const f = draw(L, legal, w, h, from, to, (seed + Math.imul(t, 0x9E3779B1)) >>> 0); if (f) return f; }
  return null;
}
function draw(L, legal, w, h, from, light2, seed){
  const r = rng(seed), int = (a, b) => a + Math.floor(r()*(b - a + 1)), blind = [int(EDGE + 4, w - EDGE - 8), int(EDGE + 6, h - EDGE - 8)], to = light2 || [...blind, blind[0] + 3, blind[1] + 3], at = (x, y) => y*w + x, open = new Uint8Array(w*h);
  const carve = (x0, y0, x1, y1) => { for (let y = Math.max(EDGE, Math.min(y0, y1)); y <= Math.min(h - 1 - EDGE, Math.max(y0, y1)); y++) for (let x = Math.max(EDGE, Math.min(x0, x1)); x <= Math.min(w - 1 - EDGE, Math.max(x0, x1)); x++) open[at(x, y)] = 1; };
  const mid = ([x0, y0, x1, y1]) => [(x0 + x1) >> 1, (y0 + y1) >> 1], room = ([x0, y0, x1, y1]) => carve(x0 - int(3, 6), y0 - int(3, 5), x1 + int(3, 6), y1 + int(3, 5));
  // a room under each pool and a winding way between them, wider here and there
  room(from); room(to); const [ax, ay] = mid(from), [bx, by] = mid(to), stops = [[ax, ay]], turns = int(1, 3);
  for (let k = 1; k <= turns; k++) stops.push([Math.round(ax + (bx - ax)*k/(turns + 1)) + int(-8, 8), Math.round(ay + (by - ay)*k/(turns + 1)) + int(-8, 8)].map((v, i) => Math.max(EDGE + 4, Math.min((i ? h : w) - EDGE - 5, v)))); stops.push([bx, by]);
  for (let k = 1; k < stops.length; k++){ const [px, py] = stops[k - 1], [qx, qy] = stops[k], a = int(1, 2), b = int(1, 2); if (r() < 0.5){ carve(px, py - a, qx, py + b); carve(qx - a, py, qx + b, qy); } else { carve(px - a, py, px + b, qy); carve(px, qy - a, qx, qy + b); }
    if (k < stops.length - 1) carve(qx - int(2, 5), qy - int(2, 4), qx + int(2, 5), qy + int(2, 4)); }
  // no rock thinner than ROCK: it is worn away
  const rock = new Uint8Array(w*h); for (let y = 0; y + ROCK <= h; y++) for (let x = 0; x + ROCK <= w; x++){ let all = true; for (let j = 0; j < ROCK && all; j++) for (let i = 0; i < ROCK && all; i++) all = !open[at(x + i, y + j)]; if (all) for (let j = 0; j < ROCK; j++) for (let i = 0; i < ROCK; i++) rock[at(x + i, y + j)] = 1; }
  const low = (x, y) => x >= 0 && y >= 0 && x < w && y < h && !rock[at(x, y)], within = (x, y, b) => x >= b[0] && y >= b[1] && x <= b[2] && y <= b[3], light = (x, y) => within(x, y, from) || (!!light2 && within(x, y, to));
  const cand = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){
    if (low(x, y)){ cand.push([light(x, y) ? L.light : light(x, y + 1) ? L.shade.N : light(x, y - 1) ? L.shade.S : light(x + 1, y) ? L.shade.W : light(x - 1, y) ? L.shade.E : (L.shade.SE && (light(x + 1, y + 1) ? L.shade.NW : light(x - 1, y + 1) ? L.shade.NE : light(x + 1, y - 1) ? L.shade.SW : light(x - 1, y - 1) ? L.shade.SE : null)) || L.dark]); continue; }
    const N = low(x, y - 1), S = low(x, y + 1), W = low(x - 1, y), E = low(x + 1, y); if ((N && S) || (W && E)) return null;
    cand.push(S ? L.wall[W ? 'SW' : E ? 'SE' : 'S'] : N ? L.wall[W ? 'NW' : E ? 'NE' : 'N'] : E ? L.wall.E : W ? L.wall.W : low(x + 1, y + 1) ? L.wall.inSE : low(x - 1, y + 1) ? L.wall.inSW : low(x + 1, y - 1) ? L.wall.inNE : low(x - 1, y - 1) ? L.wall.inNW : [L.top]);
  }
  const ids = cand.map(v => (v.length === 1 ? v[0] : -1)), ok = (d, a, b) => a === -1 || b === -1 || legal[d].has(a*1024 + b);
  const fits = (c, v) => { const x = c % w, y = (c/w) | 0; return (!x || ok(0, ids[c - 1], v)) && (x === w - 1 || ok(0, v, ids[c + 1])) && (!y || ok(1, ids[c - w], v)) && (y === h - 1 || ok(1, v, ids[c + w])); };
  for (let c = 0; c < w*h; c++){ if (ids[c] === -1){ const v = cand[c].find(v => fits(c, v)); if (v === undefined) return null; ids[c] = v; } else if (!fits(c, ids[c])) return null; }
  // clumps of seaweed on the dark sand, where Emerald's divers meet its Pokémon
  const floor = ids.flatMap((v, c) => (v === L.dark ? [c] : [])); if (floor.length < 60) return null;
  for (let k = Math.round(floor.length/(L.clump || 60)); k > 0; k--){ const c = floor[int(0, floor.length - 1)], [x, y] = [c % w, (c/w) | 0], a = int(2, 4), b = int(1, 3); for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++){ const e = at(x + i, y + j); if (r() < 0.9 && ids[e] === L.dark && fits(e, L.weed)) ids[e] = L.weed; } }
  // what grows on a reef: whole pieces on bare sand or bare rock. Every tile round the solid part of one is open, or rock where it grows on rock
  const solid = new Uint8Array(w*h), hard = new Set(L.solid || []), grow = () => { for (const [ground, pieces, per] of [[L.dark, L.onSand, L.sandPer], [L.top, L.onRock, L.rockPer]]) if (pieces){
    const bare = ids.flatMap((v, c) => (v === ground ? [c] : []));
    for (let k = Math.round(bare.length/per); k > 0; k--){ const p = pieces[int(0, pieces.length - 1)], c = bare[int(0, bare.length - 1)], x0 = c % w, y0 = (c/w) | 0, mine = p.flatMap((row, j) => row.map((v, i) => [x0 + i, y0 + j, v]));
      const free = mine.every(([x, y, v]) => { if (x >= w || y >= h || ids[at(x, y)] !== ground) return false; if (!hard.has(v)) return true;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++){ const e = at(x + i, y + j); if (x + i < 0 || y + j < 0 || x + i >= w || y + j >= h || solid[e] || (ground === L.top ? !rock[e] : rock[e])) return false; } return true; });
      if (!free) continue; const was = mine.map(([x, y]) => ids[at(x, y)]); mine.forEach(([x, y, v]) => { ids[at(x, y)] = v; });
      if (mine.every(([x, y, v]) => fits(at(x, y), v))) mine.forEach(([x, y, v]) => { if (hard.has(v)) solid[at(x, y)] = 1; }); else mine.forEach(([x, y], i) => { ids[at(x, y)] = was[i]; }); } } };
  // from pool to pool
  const start = at(...mid(from)), seen = new Set([start]); for (const c of seen) for (const d of [1, -1, w, -w]) if (!rock[c + d]) seen.add(c + d); if (!seen.has(at(...mid(to))) || rock.some((v, c) => !v && !seen.has(c))) return null;
  let mouth = null; if (!light2){          // in a wall to the north with room for its rise, as far off as one is found
    const M = L.mouth, [mx, my] = M.at, mw = M.cells[0].length, far = new Map([[start, 0]]); for (const [c, n] of far) for (const d of [1, -1, w, -w]) if (!rock[c + d] && !far.has(c + d)) far.set(c + d, n + 1);
    for (const [c, n] of far){ const x = c % w - mx, y = ((c/w) | 0) - my - 1; if (n < FAR || (mouth && n <= mouth.n) || x < 1 || y < 1 || x + mw >= w) continue;
      let ok = true; for (let j = -1; j <= my && ok; j++) for (let i = -1; i <= mw && ok; i++) ok = ids[at(x + i, y + j)] === (j === my ? L.wall.S[0] : L.top); if (ok) mouth = { n, x, y }; }
    if (!mouth) return null;
    M.cells.forEach((row, j) => row.forEach((v, i) => { ids[at(mouth.x + i, mouth.y + j)] = v; })); mouth = [mouth.x + mx, mouth.y + my]; grow();
    for (let c = 0; c < w*h; c++) if ((c % w && !ok(0, ids[c - 1], ids[c])) || (c >= w && !ok(1, ids[c - w], ids[c]))) return null;
    const c = at(...mouth); return { w, h, cells:ids.map((v, k) => (k === c ? [v, 0, 0] : rock[k] || solid[k] ? [v, 1, 0] : [v, 0, 3])), from, mouth };
  }
  grow(); return { w, h, cells:ids.map((v, c) => (rock[c] || solid[c] ? [v, 1, 0] : [v, 0, 3])), from, to };
}

const api = { seabed };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldSeabed = api;
})(typeof self !== 'undefined' ? self : this);
