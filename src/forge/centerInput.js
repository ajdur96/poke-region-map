// Reads the frame centre typed or pasted into the Forge: "40.591, -111.768", "40.591 -111.768" or "40.591 N, 111.768 W",
// latitude first. Returns { lat, lng }, or { error } with the line to show.
// Loadable in the browser (CenterInput) and in Node.
(function (root){
'use strict';

const MAX_LAT = 85;                          // the web map stops just past this
const PAIR = /^\(?\s*([+-]?\d+(?:\.\d+)?)\s*°?\s*([NS])?\s*[,;\s]\s*([+-]?\d+(?:\.\d+)?)\s*°?\s*([EW])?\s*\)?$/i;

function parse(text){
  const m = PAIR.exec(String(text).trim().replace(/\u2212/g, '-'));
  if (!m) return { error:'Type the center as latitude, longitude in decimal degrees, such as 40.591, -111.768.' };
  const signed = (v, letter, negative) => !letter ? +v : (letter.toUpperCase() === negative ? -1 : 1)*Math.abs(+v);
  const lat = signed(m[1], m[2], 'S'), lng = signed(m[3], m[4], 'W');
  if (Math.abs(lat) > MAX_LAT) return { error:`Latitude comes first and must be between -${MAX_LAT} and ${MAX_LAT}.` };
  if (Math.abs(lng) > 180) return { error:'Longitude must be between -180 and 180.' };
  return { lat, lng };
}
const wrap = lng => lng >= -180 && lng <= 180 ? lng : ((lng + 180)%360 + 360)%360 - 180;      // the map can be panned past the date line
const format = c => `${c.lat.toFixed(5)}, ${wrap(c.lng).toFixed(5)}`;

const api = { parse, format };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CenterInput = api;
})(typeof self !== 'undefined' ? self : this);
