// What a region export says about the land of each square, for the overworld maps (overworld/solver/fromPlan.js): yearly mean
// temperature, which decides where a peak has snow, and the built-up share, which keeps raised bridges out of cities,
// and how steep its land is, with the squares that get sheer cliffs.
// Loadable in the browser (SquareLand) and in Node.
(function (root){
'use strict';

const NONE = v => v === null || v === undefined || !Number.isFinite(v);
const round = (list, digits) => Array.from(list, v => (NONE(v) ? null : +v.toFixed(digits)));

const bySquare = (g, k) => { const out = Array(g.w*g.h).fill(null); for (const q of g.steep.by) out[q.y*g.w + q.x] = q[k]; return out; };

// g: { w, h, kmPerSquare, temp (°C by square, NaN where unknown) or null, tempSource, zoneLc (Uint8, nFields to a square, 255 = all of it) or null, nFields, builtUp: its field, estimated: from coarser land cover than WorldCover's own 10 m,
//      steep: what sheerGround.js survey() returns, or left out }
// -> the export's "squareLand": lists by square, row by row, null where a value is unknown
function pack(g){
  const n = g.w*g.h, built = g.zoneLc ? Array.from({ length:n }, (_, i) => g.zoneLc[i*g.nFields + g.builtUp]/255) : null;
  return { width:g.w, height:g.h, kmPerSquare:g.kmPerSquare, temp:g.temp ? round(g.temp, 2) : null, ...(g.temp ? { tempSource:g.tempSource } : {}), builtUp:built && round(built, 3), ...(built && g.estimated ? { builtUpEstimated:true } : {}),
    ...(g.steep ? { slopePixelM:g.steep.pixelM, steepest:bySquare(g, 'deg'), facingNorth:bySquare(g, 'north'), sheer:g.steep.sheer } : {}) };
}

// An export -> { temp, builtUp, kmPerSquare, elev, sub, sheer }, as fromPlan reads them; what an export does not hold is left out.
// Exports from before "squareLand" still give the built-up share, by the land cover saved with them, but no temperature.
function read(out, fields){
  const e = out.editorState || {}, own = out.squareLand, w = own ? own.width : out.emerald.width, h = own ? own.height : out.emerald.height, res = {};
  const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  if (own && own.temp) res.temp = own.temp;
  if (own && own.sheer) res.sheer = own.sheer;
  if (own && own.builtUp) res.builtUp = own.builtUp;
  else if (e.zoneLc) res.builtUp = pack({ w, h, zoneLc:bytes(e.zoneLc.data), nFields:fields.length, builtUp:fields.indexOf('builtUp') }).builtUp;
  const km = own ? own.kmPerSquare : (out.sourceBounds || {}).kmPerSquare; if (!NONE(km)) res.kmPerSquare = km;
  if (e.elev){ res.elev = new Float32Array(bytes(e.elev).buffer); res.sub = Math.round(Math.sqrt(res.elev.length/(w*h))); }
  return res;
}

const api = { pack, read };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.SquareLand = api;
})(typeof self !== 'undefined' ? self : this);
