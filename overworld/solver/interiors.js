// D4: what lies behind a region's landmark doors. Each cave, sea cave and mine gets three floors (cave.js), named as the Forge
// names them for its encounter tables, in the style of its kind (overworld/dungeonStyles.json): 1F, 2F, 3F where the cave goes up, 1F, B1F, B2F where it goes down.
// Browser-loadable (OverworldInteriors).
(function (root){
'use strict';
const Cave = typeof module !== 'undefined' && module.exports ? require('./cave.js') : root.OverworldCave;

const UP = ['mountain', 'volcano'];                                         // entrances of a cave that goes up
const names = goes => (goes === 'up' ? ['1F', '2F', '3F'] : ['1F', 'B1F', 'B2F']);
const hash = (...v) => v.reduce((h, n) => { h = Math.imul(h ^ (n >>> 0), 0x01000193) >>> 0; return (h ^ (h >>> 13)) >>> 0; }, 0x811c9dc5);

// squares: a solved region's; rules: rules-cave.json, styles: dungeonStyles.json. -> [{ square, kind, look, secondary, goes, music, border, floors:[{ name, w, h, blocks, ways }] }]
function interiors(squares, rules, styles, seed){
  const out = [], turn = {};
  for (const [i, q] of squares.entries()){
    const l = q.landmark, style = l && l.door && styles.kinds[l.kind]; if (!style) continue;
    const look = style.looks[(turn[l.kind] = (turn[l.kind] ?? -1) + 1) % style.looks.length];          // several of a kind take its looks in turn
    const L = rules.looks[look], goes = UP.includes(l.look) ? 'up' : 'down', floors = Cave.floors(L, style, goes, hash(seed, q.x, q.y, 0xD4)), name = names(goes);
    if (!floors) throw new Error(`square (${q.x}, ${q.y}): no floors for its ${l.kind} hold together`);
    out.push({ square:i, kind:l.kind, look, secondary:L.secondary, goes, music:L.music, border:L.top, floors:floors.map((f, k) => ({ name:name[k], w:f.w, h:f.h, blocks:f.cells.map(([m, c, e]) => m | (c << 10) | (e << 12)),
      ways:Object.fromEntries(Object.entries(f.ways).map(([way, c]) => [way, [c % f.w, Math.floor(c/f.w)]])), ...(f.bridges.length ? { bridges:f.bridges } : {}), ...(f.lakes.length ? { lakes:f.lakes } : {}), ...(f.ledges.length ? { ledges:f.ledges.map(({ dir, x, y }) => ({ dir, x, y })) } : {}), ...(f.surfWay ? { surfWay:true } : {}) })) });
  }
  return out;
}

const api = { interiors };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldInteriors = api;
})(typeof self !== 'undefined' ? self : this);
