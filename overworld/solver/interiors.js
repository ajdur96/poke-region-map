// D4: what lies behind a region's landmark doors. A deep forest has three parts (forest.js): its Edge, its Interior and its Heart. Each cave, sea cave and mine gets three floors (cave.js), named as the Forge
// names them for its encounter tables, in the style of its kind (overworld/dungeonStyles.json): 1F, 2F, 3F where the cave goes up, 1F, B1F, B2F where it goes down.
// A cave that goes up has a fourth floor above them, its open peak (summit.js). Browser-loadable (OverworldInteriors).
(function (root){
'use strict';
const Cave = typeof module !== 'undefined' && module.exports ? require('./cave.js') : root.OverworldCave;
const Seabed = typeof module !== 'undefined' && module.exports ? require('./seabed.js') : root.OverworldSeabed;
const Summit = typeof module !== 'undefined' && module.exports ? require('./summit.js') : root.OverworldSummit;

const UP = ['mountain', 'volcano'];                                         // entrances of a cave that goes up to an open peak
const TOWER = 'mirageTower';                                                // and of a ruin that goes up
const Forest = typeof module !== 'undefined' && module.exports ? require('./forest.js') : root.OverworldForest;
const Graves = typeof module !== 'undefined' && module.exports ? require('./graves.js') : root.OverworldGraves;
const Chambers = typeof module !== 'undefined' && module.exports ? require('./chambers.js') : root.OverworldChambers;
const Sewer = typeof module !== 'undefined' && module.exports ? require('./sewer.js') : root.OverworldSewer;
const Halls = typeof module !== 'undefined' && module.exports ? require('./halls.js') : root.OverworldHalls;
const Mauville = typeof module !== 'undefined' && module.exports ? require('./mauville.js') : root.OverworldMauville;
const Mansion = typeof module !== 'undefined' && module.exports ? require('./mansion.js') : root.OverworldMansion;
const Pillar = typeof module !== 'undefined' && module.exports ? require('./pillar.js') : root.OverworldPillar;
const Wreck = typeof module !== 'undefined' && module.exports ? require('./wreck.js') : root.OverworldWreck;
const Trick = typeof module !== 'undefined' && module.exports ? require('./trick.js') : root.OverworldTrick;
const Dump = typeof module !== 'undefined' && module.exports ? require('./dump.js') : root.OverworldDump;
const names = goes => (goes === 'up' ? ['1F', '2F', '3F', 'Peak'] : ['1F', 'B1F', 'B2F']);
const hash = (...v) => v.reduce((h, n) => { h = Math.imul(h ^ (n >>> 0), 0x01000193) >>> 0; return (h ^ (h >>> 13)) >>> 0; }, 0x811c9dc5);

// a floor as the export reads it
const packed = f => ({ w:f.w, h:f.h, blocks:f.cells.map(([m, c, e]) => m | (c << 10) | (e << 12)),
      ways:Object.fromEntries(Object.entries(f.ways).map(([way, c]) => [way, [c % f.w, Math.floor(c/f.w)]])), ...(f.bridges.length ? { bridges:f.bridges } : {}), ...(f.lakes.length ? { lakes:f.lakes } : {}), ...(f.ledges.length ? { ledges:f.ledges.map(({ dir, x, y }) => ({ dir, x, y })) } : {}), ...(f.surfWay ? { surfWay:true } : {}), ...Object.fromEntries(['mood', 'fog', 'objects', 'nooks', 'dive', 'rinks', 'thinIce'].filter(k => f[k]).map(k => [k, f[k]])) });

// squares: a solved region's; rules: rules-cave.json, styles: dungeonStyles.json. -> [{ square, kind, look, secondary, goes, music, border, floors:[{ name, w, h, blocks, ways }] }], a floor with mood, fog, and the rocks, boulders and nooks of puzzles.js where it has them; an ice cave's floors list their rinks and thinIce (ice.js); a last floor with a pool to dive in (dive) has seabed:{ name, floor, w, h, blocks, from, to } beside the floors (seabed.js);
// a peak has its own secondary, music and border, outdoor:true, and snow:true where it is cold enough; a forest under snow has its square's level of it, snow:1 to 3 (snow.js) (peakTemp from fromPlan.js, peaks.snowBelow)
function interiors(squares, rules, styles, seed){
  const out = [], turn = {};
  for (const [i, q] of squares.entries()){
    const l = q.landmark, kind = l && l.door && !l.exitOf && l.kind !== 'dive-spot' && styles.kinds[l.kind]; if (!kind) continue;          // a second door leads into the first one's dungeon; a dive spot has none (diveSpot.js)
    const exit = l.exit && squares.findIndex(o => o.x === l.exit[0] && o.y === l.exit[1]), far = l.exit && squares[exit].landmark.door;
    const own = kind.inside && kind.inside[l.look], style = own ? kind.byLook[own] : kind;          // ruins: the kind of ruin that goes with the entrance
    const heading = l.exit ? [0, 1].map(i => (l.exit[i] - [q.x, q.y][i])*(q.w || 36) + far[i] - l.door[i]) : null;          // from door to door, in tiles
    if (l.kind === 'deep-forest' || l.kind === 'swamp'){          // no floors but three parts, each at the end of the one before; Petalburg Woods' trees and dark pines take turns, the region's seed says which first. Under snow it is always Petalburg Woods', whose colours snow can lie on
      const wet = l.kind === 'swamp', look = wet ? 'swamp' : q.snow ? 'woods' : kind.looks[(turn[l.kind] = (turn[l.kind] ?? hash(seed, 0xDD) % kind.looks.length - 1) + 1) % kind.looks.length], L = rules[look], parts = Forest.parts(L, style, hash(seed, q.x, q.y, 0xD4), heading); if (!parts) throw new Error(`square (${q.x}, ${q.y}): no parts for its ${l.kind} hold together`);
      out.push({ square:i, ...(l.exit ? { exit, heading } : {}), kind:l.kind, look, secondary:L.secondary, goes:'level', music:L.music, border:L.border, floors:parts.map((f, k) => ({ name:Forest.NAMES[k], ...packed(f), gates:f.gates, ...(look === 'woods' && !q.snow ? { weather:'shade' } : {}), ...(q.snow ? { snow:q.snow } : {}) })) });
      continue;
    }
    if (l.kind === 'cemetery'){          // up stairs set in the walls; black beyond its edges
      const L = rules.graves, floors = Graves.floors(L, style, hash(seed, q.x, q.y, 0xD4)); if (!floors) throw new Error(`square (${q.x}, ${q.y}): no floors for its cemetery hold together`);
      out.push({ square:i, kind:l.kind, look:'graves', secondary:L.secondary, goes:'up', music:L.music, border:L.black, floors:floors.map((f, k) => ({ name:`${k + 1}F`, ...packed(f), shrines:f.shrines, stairs:true, ...(k ? {} : { gates:{ out:'S' } }) })) });
      continue;
    }
    if (l.kind === 'sewer'){          // Aqua Hideout's walls and brick take turns, the region's seed says which first; down stairs set in the walls; black beyond its edges
      const look = kind.looks[(turn[l.kind] = (turn[l.kind] ?? hash(seed, 0xDC) % kind.looks.length - 1) + 1) % kind.looks.length], L = look === 'brick' ? rules.brickSewer : rules.sewer, floors = Sewer.floors(L, style, hash(seed, q.x, q.y, 0xD4)); if (!floors) throw new Error(`square (${q.x}, ${q.y}): no floors for its sewer hold together`);
      out.push({ square:i, kind:l.kind, look, secondary:L.secondary, goes:'down', music:L.music, border:L.black, floors:floors.map((f, k) => ({ name:names('down')[k], ...packed(f), stairs:true })) });
      continue;
    }
    if (l.kind === 'power-plant'){          // FireRed's halls with thin walls and Emerald's rooms in the dark take turns, the region's seed says which first, both with bars that floor buttons open; up stairs set in the walls; black beyond their edges
      const look = kind.looks[(turn[l.kind] = (turn[l.kind] ?? hash(seed, 0xD8) % kind.looks.length - 1) + 1) % kind.looks.length], dim = look === 'mauville', L = dim ? rules.mauville : rules.halls.plant, floors = (dim ? Mauville : Halls).floors(L, kind.byLook[look], hash(seed, q.x, q.y, 0xD4)); if (!floors) throw new Error(`square (${q.x}, ${q.y}): no floors for its power plant hold together`);
      out.push({ square:i, kind:l.kind, look, secondary:L.secondary, goes:'up', music:L.music, border:dim ? L.tile.black : L.black, floors:floors.map((f, k) => ({ name:names('up')[k], ...packed(f), stairs:true, ...(dim && !k ? { stairsOut:true } : {}), switches:f.switches })) });
      continue;
    }
    if (l.kind === 'mansion'){          // rooms with thin walls and barriers that statues switch; black beyond its edges
      const L = rules.mansion, floors = Mansion.floors(L, style, hash(seed, q.x, q.y, 0xD4)); if (!floors) throw new Error(`square (${q.x}, ${q.y}): no floors for its mansion hold together`);
      out.push({ square:i, kind:l.kind, look:'mansion', secondary:L.secondary, goes:'up', music:L.music, border:L.black, floors:floors.map((f, k) => ({ name:names('up')[k], ...packed(f), stairs:true, sides:f.sides, switches:f.switches })) });
      continue;
    }
    if (l.kind === 'wreck'){          // decks in sections that only cabins join, all on one map; stairs walked into from the side; black beyond its edges
      const L = rules.wreck, floors = Wreck.floors(L, style, hash(seed, q.x, q.y, 0xD4)); if (!floors) throw new Error(`square (${q.x}, ${q.y}): no floors for its shipwreck hold together`);
      out.push({ square:i, kind:l.kind, look:'ship', secondary:L.secondary, goes:'down', music:L.music, border:L.black, floors:floors.map((f, k) => ({ name:names('down')[k], ...packed(f), stairs:true, sides:{ ...(f.ways.back === undefined ? {} : { back:'arrow' }), ...(f.ways.on === undefined ? {} : { on:'arrow' }) }, ...(k ? {} : { gates:{ out:'S' } }), doors:f.doors, locked:f.locked })) });
      continue;
    }
    if (l.kind === 'tower'){          // up stairs set in the walls, over cracked ground that gives way; black beyond its edges
      const L = rules.pillar, floors = Pillar.floors(L, style, hash(seed, q.x, q.y, 0xD4)); if (!floors) throw new Error(`square (${q.x}, ${q.y}): no floors for its tower hold together`);
      out.push({ square:i, kind:l.kind, look:'pillar', secondary:L.secondary, goes:'up', music:L.music, border:L.black, floors:floors.map((f, k) => ({ name:names('up')[k], ...packed(f), stairs:true, ...(k ? {} : { gates:{ out:'S' } }), ...(f.cracks ? { cracks:f.cracks } : {}) })) });
      continue;
    }
    if (l.kind === 'trick-house'){          // three rooms, each with a puzzle of another kind, a scroll and a locked door; behind the last one the player is out in front again
      const L = rules.trick, floors = Trick.floors(L, style, hash(seed, q.x, q.y, 0xD4)); if (!floors) throw new Error(`square (${q.x}, ${q.y}): no rooms for its trick house hold together`);
      const n = turn[l.kind] = (turn[l.kind] ?? hash(seed, 0xDA) % style.rewards.length - 1) + 1;
      out.push({ square:i, kind:l.kind, look:'trick', secondary:L.secondary, goes:'up', music:L.music, border:L.black, item:style.rewards[n % style.rewards.length], floors:floors.map((f, k) => ({ name:names('up')[k], ...packed(f), stairs:true, gates:{ [k ? 'back' : 'out']:'S' }, puzzle:f.puzzle, scroll:f.scroll, ...(f.buttons ? { buttons:f.buttons } : {}), ...(f.pads ? { pads:f.pads } : {}), ...(f.reward ? { reward:f.reward } : {}) })) });
      continue;
    }
    if (l.kind === 'landfill'){          // one big room a floor: a pit in the earth, joined by ladders, and a hall between walls, joined by stairs, take turns; the region's seed says which first
      const look = kind.looks[(turn[l.kind] = (turn[l.kind] ?? hash(seed, 0xDB) % kind.looks.length - 1) + 1) % kind.looks.length], L = rules.landfill[look], floors = Dump.floors(L, style, hash(seed, q.x, q.y, 0xD4)); if (!floors) throw new Error(`square (${q.x}, ${q.y}): no floors for its landfill hold together`);
      out.push({ square:i, kind:l.kind, look, secondary:L.secondary, goes:'down', music:L.music, border:L.top ?? L.black, floors:floors.map((f, k) => ({ name:names('down')[k], ...packed(f), ...(L.stairs ? { stairs:true } : {}) })) });
      continue;
    }
    if (own === 'tanoby'){          // walls of stone on a grid, black beyond them
      const L = rules.chambers, floors = Chambers.floors(L, style, hash(seed, q.x, q.y, 0xD4)); if (!floors) throw new Error(`square (${q.x}, ${q.y}): no floors for its ruins hold together`);
      out.push({ square:i, kind:l.kind, look:own, secondary:L.secondary, goes:'down', music:L.music, border:L.black, floors:floors.map((f, k) => ({ name:names('down')[k], ...packed(f) })) });
      continue;
    }
    const needs = l.exit && squares[exit].landmark.behind;          // what the second door stands behind
    const look = own || style.looks[(turn[l.kind] = (turn[l.kind] ?? -1) + 1) % style.looks.length];          // several of a kind take its looks in turn
    const L = rules.looks[look], peak = UP.includes(l.look), goes = peak || l.look === TOWER ? 'up' : 'down', TRIES = 8;
    let bed = null; const draw = t => { const s = hash(seed, q.x, q.y, 0xD4, ...(t ? [t] : [])), f = Cave.floors(L, style, goes, s, heading, peak, needs), k = f ? f.findIndex(o => o.dive) : -1; if (k < 0) return f; const { from, to } = f[k].dive; bed = Seabed.seabed(rules.seabed, f[k].w, f[k].h, from, to, s); return bed && Object.assign(bed, { floor:k }) && f; },
      inside = Array.from({ length:TRIES }).reduce((f, _, t) => f || draw(t), null), top = peak && Summit.summit(rules.peak, hash(seed, q.x, q.y, 0xD5)), name = names(goes);
    if (!inside || top === null) throw new Error(`square (${q.x}, ${q.y}): no floors for its ${l.kind} hold together`);
    if (hash(seed, q.x, q.y, 0xD6)/2**32 < (style.fog || 0)) { const f = inside[inside.length - 1]; f.fog = true; for (const v of f.cells) v[0] = rules.inFog[v[0]] || v[0]; }          // on the floor furthest in
    const floors = top ? [...inside, { ...top, bridges:[], lakes:[], own:{ ...(l.peakTemp <= styles.peaks.snowBelow ? { snow:true } : {}), secondary:rules.peak.secondary, music:rules.peak.music, border:rules.peak.sky, outdoor:true } }] : inside;
    out.push({ square:i, ...(l.exit ? { exit, heading } : {}), ...(needs ? { needs } : {}), kind:l.kind, look, secondary:L.secondary, goes, music:L.music, border:L.top, ...(bed ? { seabed:{ name:'Seabed', floor:bed.floor, w:bed.w, h:bed.h, blocks:bed.cells.map(([m, c, e]) => m | (c << 10) | (e << 12)), from:bed.from, to:bed.to, secondary:rules.seabed.secondary, music:rules.seabed.music, border:rules.seabed.top } } : {}), floors:floors.map((f, k) => ({ name:name[k], ...packed(f), ...f.own })) });
  }
  return out;
}

const api = { interiors };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldInteriors = api;
})(typeof self !== 'undefined' ? self : this);
