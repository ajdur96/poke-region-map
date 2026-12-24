// Rivers and streams on the region's sub-grid. Pure: lines in, marked cells out.
// Plain script and Node module, like townPacking.js, until F2 brings ES modules.
(() => {
'use strict';
const MIN_NAMED = 3, MIN_UNNAMED = 6;         // squares inside the frame a waterway must run for, so short bits don't clutter

// Below this frame width streams join the rivers: the bundled map has only the world's big rivers, and streams are where a
// road gets a bridge. On wider frames a square is over 2 km across and most streams would be noise.
const STREAM_FRAME_KM = 60;
// Rivers and named streams from OpenStreetMap. No canals or ditches (dug, and often beside a real river), and nothing
// that is dry for part of the year.
const overpassQuery = bb => `[out:json][timeout:40];(way["waterway"="river"]["intermittent"!="yes"](${bb});way["waterway"="stream"]["name"]["intermittent"!="yes"](${bb}););out tags geom;`;
const isWaterway = tags => (tags.waterway === 'river' || (tags.waterway === 'stream' && !!tags.name)) && tags.intermittent !== 'yes';

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// ways: [{ id, tags:{ waterway, name? }, geometry:[{ lat, lon }] }]; toSq(lat, lon) → { x, y } in squares; grid: { MW, MH, SUB }.
// Ways of one name count as one waterway. Returns { river:Uint8Array per sub-cell, names:Map square → name }.
function traceWaterways(ways, toSq, { MW, MH, SUB }){
  const SW = MW*SUB, SH = MH*SUB, inSub = (x, y) => x >= 0 && y >= 0 && x < SW && y < SH;
  const river = new Uint8Array(SW*SH), names = new Map(), groups = new Map();
  for (const w of ways){
    const key = w.tags.name || ('#' + w.id);
    const pts = w.geometry.map(p => toSq(p.lat, p.lon));
    let len = 0;
    for (let i = 0; i < pts.length-1; i++){
      const mx = (pts[i].x + pts[i+1].x)/2, my = (pts[i].y + pts[i+1].y)/2;
      if (mx >= 0 && my >= 0 && mx < MW && my < MH) len += dist(pts[i], pts[i+1]);
    }
    if (!groups.has(key)) groups.set(key, { name:w.tags.name || null, len:0, lines:[] });
    const g = groups.get(key); g.len += len; g.lines.push(pts);
  }
  for (const g of groups.values()){
    if (g.len < (g.name ? MIN_NAMED : MIN_UNNAMED)) continue;
    const mark = (x, y) => {
      if (!inSub(x, y)) return;
      river[y*SW + x] = 1;
      if (g.name) names.set(Math.floor(y/SUB)*MW + Math.floor(x/SUB), g.name);
    };
    for (const pts of g.lines){
      let prev = null;
      for (let i = 0; i < pts.length-1; i++){
        const a = { x:pts[i].x*SUB, y:pts[i].y*SUB }, b = { x:pts[i+1].x*SUB, y:pts[i+1].y*SUB };
        const steps = Math.max(1, Math.ceil(dist(a, b)/0.5));
        for (let s = 0; s <= steps; s++){
          const x = Math.floor(a.x + (b.x-a.x)*s/steps), y = Math.floor(a.y + (b.y-a.y)*s/steps);
          if (!inSub(x, y)){ prev = null; continue; }
          if (prev && prev.x !== x && prev.y !== y) mark(x, prev.y);   // keep the line 4-connected
          mark(x, y); prev = { x, y };
        }
      }
    }
  }
  return { river, names };
}

const Waterways = { STREAM_FRAME_KM, overpassQuery, isWaterway, MIN_NAMED, MIN_UNNAMED, traceWaterways };
if (typeof module !== 'undefined' && module.exports) module.exports = Waterways;
if (typeof window !== 'undefined') window.Waterways = Waterways;
})();
