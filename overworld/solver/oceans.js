// The lost net of the open ocean task (docs/specs/restoration-tasks.md, M2): on one map of every open ocean portion a big fishing net drifts with a Pokémon caught in
// the middle. The player rides up to it, and the helper bites through it part by part, the middle last. The map's blocks hold clear water with the lake's mark for
// water under a net (lakes.js); the game draws the net over what isn't cut yet (engine/restorationTasks).
//
//   chooseOceans(solved, portions)   portions: as chooseLakes. Sets `net` on one square of each: { box:[x, y, w, h], middle:[x, y], asker:[x, y] }, and marks the
//                                    box in its blocks. Returns the portions without room.
//
// There may be no land for whoever asks, so they tread water beside the net. Open water lies all round it: the player gets at every part, and past it.
'use strict';

const { hash32 } = require('./solver.js'), { NET, WATER, OPEN_SEA } = require('./lakes.js');

const SETS = new Set(['petalburg', 'rustboro', 'fortree']);     // the tilesets that have the net (engine/restorationTasks/drawLake.py)
const DARK = new Set(['petalburg', 'rustboro']);                // and the ones that have it on the open sea's dark water (drawReef.py)
const SEA_NET = 0x3A9, SIZES = [[9, 7], [7, 7], [6, 6]], ROUND = 2, EDGE = { x:7, y:5 };      // in thirds both ways; open tiles round it; a neighbour's edge is drawn as laid, without the net
const id = b => b & 0x3FF, solid = b => (b >> 10) & 3;

function placeNet(q, seed = 0, dark = true){
  const N = q.w, H = q.h, B = q.blocks, DIR = [1, -1, N, -N], rnd = (...v) => hash32(seed, ...v)/2**32, water = c => !solid(B[c]) && B[c] >> 12 === 1;
  // the largest water, which the others can't be ridden to from
  let sea = new Set(); const left = new Set(B.flatMap((b, c) => (water(c) ? [c] : [])));
  while (left.size){ const met = new Set([left.values().next().value]); for (const c of met) for (const d of DIR){ const e = c + d; if (left.has(e) && !(Math.abs(d) === 1 && ((e/N) | 0) !== ((c/N) | 0))) met.add(e); } for (const c of met) left.delete(c); if (met.size > sea.size) sea = met; }
  for (const [w, h] of SIZES){
    const fits = []; for (let y = EDGE.y; y + h <= H - EDGE.y; y++) for (let x = EDGE.x; x + w <= N - EDGE.x; x++){
      let ok = true; for (let j = -ROUND; ok && j < h + ROUND; j++) for (let i = -ROUND; ok && i < w + ROUND; i++){ const c = (y + j)*N + x + i, inside = i >= 0 && j >= 0 && i < w && j < h; ok = sea.has(c) && (!inside || id(B[c]) === WATER || (dark && id(B[c]) === OPEN_SEA)); }
      if (ok) fits.push([Math.abs(x + w/2 - N/2) + Math.abs(y + h/2 - H/2) + 6*rnd(x, y), x, y]);
    }
    if (!fits.length) continue; const [, x, y] = fits.sort((a, b) => a[0] - b[0])[0];
    // whoever asks is two tiles off, so the way round the net stays open
    const spots = []; for (let j = -ROUND; j < h + ROUND; j++) for (let i = -ROUND; i < w + ROUND; i++) if (i === -ROUND || j === -ROUND || i === w + 1 || j === h + 1) spots.push([rnd(i, j, 2), x + i, y + j]);
    const asker = spots.sort((a, b) => a[0] - b[0]).map(v => v.slice(1)).find(([i, j]) => DIR.every(d => sea.has(j*N + i + d))); if (!asker) continue;
    return { box:[x, y, w, h], middle:[x + (w >> 1), y + (h >> 1)], asker };
  }
  return null;
}

function chooseOceans(solved, portions){
  const without = [];
  for (const p of portions){
    let done = false; const far = s => Math.hypot(s.x - p.at.x, s.y - p.at.y);
    for (const { x, y } of p.squares.slice().sort((a, b) => far(a) - far(b))){
      const q = solved.squares.find(q => q.x === x && q.y === y && !q.look); if (!q || !SETS.has(q.secondary || solved.secondary) || q.lot || q.lake || q.reef || q.shore || q.river || q.logs || q.meadow || q.deck) continue;
      const net = placeNet(q, hash32(x, y), DARK.has(q.secondary || solved.secondary)); if (!net) continue; q.net = net; const [l, t, w, h] = net.box; done = true;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++){ const c = (t + j)*q.w + l + i; q.blocks[c] = q.blocks[c] & ~0x3FF | (id(q.blocks[c]) === OPEN_SEA ? SEA_NET : NET); } break;
    }
    if (!done) without.push(p.at);
  }
  return without;
}

module.exports = { chooseOceans, placeNet, ROUND, SEA_NET };
