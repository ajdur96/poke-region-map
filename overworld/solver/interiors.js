// D4: what lies behind a region's landmark doors. Each cave, sea cave and mine gets three floors (cave.js), named as the Forge
// names them for its encounter tables: 1F, 2F, 3F where the cave goes up, 1F, B1F, B2F where it goes down.
// Browser-loadable (OverworldInteriors).
(function (root){
'use strict';
const Cave = typeof module !== 'undefined' && module.exports ? require('./cave.js') : root.OverworldCave;

const LOOK = { cave:'granite', 'sea-cave':'shoal', mine:'origin' };        // Granite Cave, Shoal Cave, Cave of Origin
const UP = ['mountain', 'volcano'];                                         // entrances of a cave that goes up
const names = goes => (goes === 'up' ? ['1F', '2F', '3F'] : ['1F', 'B1F', 'B2F']);
const hash = (...v) => v.reduce((h, n) => { h = Math.imul(h ^ (n >>> 0), 0x01000193) >>> 0; return (h ^ (h >>> 13)) >>> 0; }, 0x811c9dc5);

// squares: a solved region's; rules: rules-cave.json. -> [{ square, kind, look, secondary, goes, music, border, floors:[{ name, w, h, blocks, ways }] }]
function interiors(squares, rules, seed){
  const out = [];
  for (const [i, q] of squares.entries()){
    const l = q.landmark, look = l && l.door && LOOK[l.kind]; if (!look) continue;
    const L = rules.looks[look], goes = UP.includes(l.look) ? 'up' : 'down', floors = Cave.floors(L, goes, hash(seed, q.x, q.y, 0xD4)), name = names(goes);
    if (!floors) throw new Error(`square (${q.x}, ${q.y}): no floors for its ${l.kind} hold together`);
    out.push({ square:i, kind:l.kind, look, secondary:L.secondary, goes, music:L.music, border:L.top, floors:floors.map((f, k) => ({ name:name[k], w:f.w, h:f.h, blocks:f.cells.map(([m, c, e]) => m | (c << 10) | (e << 12)),
      ways:Object.fromEntries(Object.entries(f.ways).map(([way, c]) => [way, [c % f.w, Math.floor(c/f.w)]])) })) });
  }
  return out;
}

const api = { interiors, LOOK };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldInteriors = api;
})(typeof self !== 'undefined' ? self : this);
