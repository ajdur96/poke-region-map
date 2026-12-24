// D4: the floors of a cave. Rooms and passages are carved out of solid rock, then drawn with one of Emerald's own cave looks
// (rules-cave.json, from tools/overworld/buildCaveRules.py). How big, how winding, how many terraces and bridges: each kind of
// dungeon has its own numbers in overworld/dungeonStyles.json. Only neighbour pairs Emerald shows; a draw that needs another is
// thrown away and drawn anew, never repaired. Browser-loadable (OverworldCave).
//
//   ground    low floor, and terraces one level up that stairs lead to
//   bridges   Victory Road's, west to east or turned north to south (engine/caveTiles), from terrace to terrace, always two walls up; the player walks over them and, on the low floor, under them
//   lakes     deep water to surf on; 'surfWay' puts the way on beyond one: in an alcove behind the rock, or on an island
//   shores    a beach or a lake leans on as many walls as 'wallsTouched' draws for it: none, one, two that meet, or three
//   lava      a volcano's look has lava where others have lakes: solid, and in a basin one or two walls below the floor, the way Terra Cave
//             and Magma Hideout draw it: rock faces down to it on three sides, the floor's rim over it to the south
//   ledges    jumped off one way: down, to the west or to the east. From wall to wall where there is another way round, else in the open;
//             from every tile every other can still be reached
//   walls     rock stands one level above what it borders, with a second and third wall behind the first here and there
//   ways      the first floor opens to the south, where the player came in; ladders join the floors, and the ladder on lies
//             far from the way in. A dungeon with a second way out has it on the last floor, far from the ladder: Mt. Moon's too
//             opens to the south from a floor below the first
(function (root){
'use strict';

const { puzzles } = typeof module !== 'undefined' && module.exports ? require('./puzzles.js') : root.OverworldPuzzles;
const { rinks, thinIce } = typeof module !== 'undefined' && module.exports ? require('./ice.js') : root.OverworldIce;

const DRAWS = 6000, MARGIN = 4;            // least rock kept round a floor for its outer walls
const LOW = 0, HIGH = 1;

function rng(seed){ let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; }

// One floor's numbers out of a style.
function spec(style, k, goes, exit = null, peak = false){
  const pick = v => (Array.isArray(v) ? v[k] : v), [w, h] = style.floors[k];
  return { wallsTouched:[2, 3, 3, 2], ...style, w, h, rooms:pick(style.rooms), bridges:pick(style.bridges), beaches:pick(style.beaches), machines:pick(style.machines || 0), lakes:pick(style.lakes || 0), ledges:pick(style.ledges || 0), surfWay:pick(style.surfWays || 0), nooks:pick(style.nooks || 0), rinks:pick(style.rinks || 0), smash:pick(style.smash || 0), strength:pick(style.strength || 0), rubble:pick(style.rubble || 0), steps:pick(style.ladderSteps), goes, entrance:k === 0, last:k === style.floors.length - 1 && !peak, exit:!!exit && k === style.floors.length - 1, heading:exit, dive:!!style.dive && k === style.floors.length - 1 };
}

const DEEP = 0.5;                              // the share of lava that lies two walls down
const THIN = 5;                                // draws of a floor until it has room for thin ice
const NORTH_SOUTH = 0.5;                       // the share of bridges that run north to south (owner, 2026-12-24, asked for some)
// The walls a beach or a lake leans on, N, S, W, E: how many by the chances in 'touched', and never just two that face each other,
// so its dry side stays in one piece.
const LAVA = [[[8, 14], [6, 8]], [[14, 20], [4, 5]], [[12, 16], [5, 6]], [[8, 9], [8, 11]]];          // a pool, two rivers across and one down: wide, tall
const LEANS = [[''], ['N', 'S', 'W', 'E'], ['NW', 'NE', 'SW', 'SE'], ['SWE', 'NWE', 'NSW', 'NSE']];
function leansOn(touched, r){ let v = r()*touched.reduce((a, b) => a + b, 0), n = 0; while (n < 3 && (v -= touched[n]) >= 0) n++; return LEANS[n][Math.floor(r()*LEANS[n].length)]; }

// One floor: { w, h, cells:[metatile, collision, elevation] by tile, ways:{ out, back, on, end }, bridges, walked } or null. ways: the
// tile of the way outside (first floor), of the ladder back and of the ladder on, or the far end of the last floor.
function floor(L, s, seed){
  const legal = L.legal || (L.legal = [L.east, L.south].map(p => new Set(p.map(([a, b]) => a*1024 + b))));
  for (let n = 0; n < DRAWS; n++){ const f = draw(L, s, rng((seed + n*7919) >>> 0), legal); if (f){ f.draws = n + 1; return f; } }
  return null;
}

function draw(L, spec, r, legal){
  const { w, h } = spec, no = why => { if (spec.why) spec.why(why); return null; };
  const int = (a, b) => a + Math.floor(r()*(b - a + 1)), at = (x, y) => y*w + x, N8 = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
  const mask = () => new Uint8Array(w*h), has = (m, x, y, out) => (x < 0 || y < 0 || x >= w || y >= h ? out : m[at(x, y)]), even = v => v & ~1;
  // what a block of 4 by 3 (or 3 by 3) fits into: drops every sliver a wall can't be drawn round
  const open = (m, bw) => { const o = mask(); for (let y = -2; y < h; y++) for (let x = 1 - bw; x < w; x++){ let ok = 1; for (let j = 0; j < 3 && ok; j++) for (let i = 0; i < bw && ok; i++) ok = has(m, x + i, y + j, 1); if (ok) for (let j = 0; j < 3; j++) for (let i = 0; i < bw; i++) if (has(m, x + i, y + j, 0)) o[at(x + i, y + j)] = 1; } return o; };
  const inner = (m, keep) => { const o = mask(); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o[at(x, y)] = m[at(x, y)] && N8.every(([i, j]) => has(m, x + i, y + j, 1)) && (!keep || keep[at(x, y)]) ? 1 : 0; return open(o, 3); };

  // everything starts and ends on an even column, so a wall never steps sideways by a single tile: Emerald's rims don't
  const air = mask(), high = mask(), tall = mask(), rooms = [], steps = int(...spec.wallHeight), edge = Math.max(MARGIN, even(steps + 2)), left = edge, right = even(w - edge) - 1, top = edge, foot = h - edge - 1;
  const carve = (x0, y0, x1, y1, m = air, v = 1) => { for (let y = Math.max(top, y0); y <= Math.min(foot, y1); y++) for (let x = Math.max(left, even(x0)); x <= Math.min(right, x1 | 1); x++) m[at(x, y)] = v; };
  const place = (bw, bh, gap) => { for (let t = 0; t < 80; t++){ const a = { w:bw, h:bh, x:even(int(left, right - bw + 1)), y:int(top, foot - bh + 1) }; if (a.x + bw - 1 > right || a.y + bh - 1 > foot || a.y < top) return null;
    if (rooms.every(b => a.x >= b.x + b.w + gap || b.x >= a.x + a.w + gap || a.y >= b.y + b.h + gap || b.y >= a.y + a.h + gap)) return a; } return null; };

  // where the player lands who falls through thin ice on the floor above
  const clear = new Set(); if (spec.under){ const [x0, y0, x1, y1] = spec.under, a = { x:even(x0) - 2, y:y0 - 1 }; a.w = (x1 | 1) + 3 - a.x; a.h = y1 + 2 - a.y; if (a.x < left || a.y < top || a.x + a.w - 1 > right || a.y + a.h - 1 > foot) return no('a fall into rock');
    carve(a.x, a.y, a.x + a.w - 1, a.y + a.h - 1); rooms.push({ ...a, cx:a.x + (a.w >> 1), cy:a.y + (a.h >> 1), fixed:true }); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) clear.add(at(x, y)); }
  // a pit's landing: the way in stands two walls up, on ground that runs along the north and down one side to the south wall; stairs lead down from there
  const landing = spec.pit && L.stairs ? [] : null, guard = [];
  if (landing){
    const lw = even(int(17, 21)), lh = int(11, 13), side = 8, deep = lh - 5, west = r() < 0.5, a = { w:lw, h:lh, x:west ? left : right - lw + 1, y:r() < 0.5 ? foot - lh + 1 : int(top, foot - lh + 1) }, THICK = 7;      // against the outer rock, and as much above and below: the wall behind it is a third step up
    carve(a.x, a.y, a.x + lw - 1, a.y + lh - 1); const x0 = west ? a.x : a.x + lw - side, x1 = x0 + side - 1;
    for (const m of [high, tall]){ carve(a.x, a.y, a.x + lw - 1, a.y + deep - 1, m); carve(x0, a.y, x1, a.y + lh - 1, m); }
    landing.push(a.x, a.y, a.x + lw - 1, a.y + lh - 1);
    const back = west ? [a.x, a.y - THICK, a.x + lw + THICK - 1, a.y + deep] : [a.x - THICK, a.y - THICK, a.x + lw - 1, a.y + deep], under = [x0 - (west ? 0 : 1), a.y + lh, x1 + (west ? 1 : 0), a.y + lh + THICK - 1];
    for (const [i0, j0, i1, j1] of [back, under]){ guard.push([i0, j0, i1, j1]); rooms.push({ x:i0, y:j0, w:i1 - i0 + 1, h:j1 - j0 + 1, rock:true }); }
    rooms.push({ ...a, cx:west ? a.x + ((lw + side) >> 1) : a.x + ((lw - side) >> 1), cy:a.y + lh - 2, fixed:true });
  }
  // a bridge's place: two terraces, each two walls high, with a gully between them and low ground all round. One may have no stairs
  const bridges = [];
  for (let k = 0; k < (L.bridge ? spec.bridges : 0); k++){
    if (L.bridgeNS && r() < NORTH_SOUTH){                    // one terrace north of the other, the bridge from its front to the other's rim
      const wide = [even(int(8, 13)), even(int(8, 13))], deep = [int(6, 7), int(6, 7)], gap = int(4, 7), bw = Math.max(...wide), a = place(bw + 4, deep[0] + gap + deep[1] + 5, 3); if (!a) return no('no room for a bridge');
      carve(a.x, a.y, a.x + a.w - 1, a.y + a.h - 1); const xs = wide.map(v => a.x + 2 + even(int(0, bw - v))), north = a.y + 2, y0 = north + deep[0], y1 = y0 + gap;
      for (const m of [high, tall]){ carve(xs[0], north, xs[0] + wide[0] - 1, y0 - 1, m); carve(xs[1], y1, xs[1] + wide[1] - 1, y1 + deep[1] - 1, m); }
      bridges.push({ ns:true, y0:y0 - 1, y1, cols:[Math.max(...xs) + 1, Math.min(xs[0] + wide[0], xs[1] + wide[1]) - 3], alone:r() < 0.6 ? (r() < 0.5 ? 'north' : 'south') : null, north:[xs[0] + 3, north + 2], south:[xs[1] + 3, y1 + 2] });
      rooms.push({ ...a, cx:a.x + 1, cy:y0 + (gap >> 1), fixed:true }); continue;
    }
    const wide = [even(int(8, 11)), even(int(4, 9)), even(int(8, 11))], deep = int(6, 7), a = place(wide[0] + wide[1] + wide[2] + 4, deep + 5, 3); if (!a) return no('no room for a bridge');
    carve(a.x, a.y, a.x + a.w - 1, a.y + a.h - 1); const y0 = a.y + 2, wx = a.x + 2, bx = wx + wide[0], ex = bx + wide[1];
    for (const m of [high, tall]){ carve(wx, y0, bx - 1, y0 + deep - 1, m); carve(ex, y0, ex + wide[2] - 1, y0 + deep - 1, m); }
    bridges.push({ x0:bx - 1, x1:ex, rows:[y0 + 1, y0 + deep - 4], alone:r() < 0.6 ? (r() < 0.5 ? 'west' : 'east') : null, west:[wx + 3, y0 + 2], east:[ex + 3, y0 + 2] });
    rooms.push({ ...a, cx:bx + (wide[1] >> 1), cy:a.y + a.h - 2, fixed:true });
  }
  // room for a beach or a lake of 'aw' by 'ah' tiles, with dry ground on the sides where it leans on no wall
  const coves = [], DRY = 3;
  const shore = (aw, ah, sides) => { const on = Object.fromEntries([...'NSWE'].map(d => [d, sides.includes(d)])), pad = d => (on[d] ? 0 : d === 'W' || d === 'E' ? DRY + 1 : DRY), a = place(even(aw + 1) + pad('W') + pad('E'), ah + pad('N') + pad('S'), 4); if (!a) return null;
    carve(a.x, a.y, a.x + a.w - 1, a.y + a.h - 1); const z = { on, walls:sides, x0:a.x + pad('W'), y0:a.y + pad('N'), x1:a.x + a.w - 1 - pad('E'), y1:a.y + a.h - 1 - pad('S') };
    const mx = (z.x0 + z.x1) >> 1, my = (z.y0 + z.y1) >> 1, [cx, cy] = !on.N ? [mx, a.y + 1] : !on.W ? [a.x + 1, my] : !on.E ? [a.x + a.w - 2, my] : [mx, a.y + a.h - 2];
    coves.push(Object.assign(z, { box:[on.W ? a.x - 3 : z.x0 - 1, on.N ? a.y - 3 : z.y0 - 1, on.E ? a.x + a.w + 2 : z.x1 + 1, on.S ? a.y + a.h + 2 : z.y1 + 1] })); rooms.push({ ...a, cx, cy, fixed:true, cove:!on.N }); return z; };
  const walled = z => { const { on, x0, y0, x1, y1 } = z; for (let x = x0; x <= x1; x++) if ((on.N && part[at(x, y0 - 1)] !== 'S1') || (on.S && part[at(x, y1 + 1)] !== 'N1')) return false; for (let y = y0; y <= y1; y++) if ((on.W && part[at(x0 - 1, y)] !== 'E1') || (on.E && part[at(x1 + 1, y)] !== 'W1')) return false; return true; };
  // a pool to dive in, and a chamber no way leads to but from the seabed (seabed.js), with its own pool
  const pools = [];
  if (spec.dive && L.dive){
    const z = shore(even(int(4, 6)), 3, 'S'); if (!z) return no('no room to dive'); z.holes = []; z.any = z.dive = true; pools.push(z);
    const a = place(even(int(10, 13)), int(8, 10), 5); if (!a) return no('no room for a chamber'); carve(a.x, a.y, a.x + a.w - 1, a.y + a.h - 1);
    const n = even(int(5, 7)), x = a.x + int(2, a.w - n - 2), y1 = a.y + a.h - 1, own = { on:{ N:false, S:true, W:false, E:false }, walls:'S', x0:x, y0:y1 - 2, x1:x + n - 1, y1, holes:[], any:true, dive:true, sealed:true, alcove:[a.x, a.y, a.x + a.w - 1, y1] };
    pools.push(own); guard.push([a.x - 4, a.y - 4, a.x + a.w + 3, a.y + a.h + 3]); rooms.push({ ...a, rock:true });
  }
  const beaches = [];
  for (let k = 0; k < (L.sand ? spec.beaches : 0); k++){
    const sea = L.deep && r() < (spec.deepPools || 0), lean = leansOn(spec.wallsTouched, r), open = 2 - lean.includes('W') - lean.includes('E'), z = shore((sea ? int(12, 18) : int(8, 13)) + open*(sea ? 5 : 2), sea ? (/[NS]/.test(lean) ? int(8, 11) : int(10, 12)) : int(5, 8), lean); if (!z) return no('no room for a beach');
    z.deep = sea; beaches.push(z);
  }
  // lakes: in a cove against the south wall, some with a neck narrower than the water, or anywhere, some with an island
  const lakes = [];
  const overWater = !!L.lake && !L.lava && spec.surfWay > 0 && r() < spec.surfWay;                // the way on lies beyond the first lake
  const basins = [];
  if (L.lava) for (let k = Math.floor(spec.lakes); k > 0; k--){
    const lean = leansOn(spec.wallsTouched, r), d = r() < DEEP ? 2 : 1, [lw, lh] = LAVA[int(0, LAVA.length - 1)], z = shore(even(int(...lw)) + 2*d, int(...lh) + 2*d, lean); if (!z){ if (basins.length < 2) return no('no room for lava'); break; }
    basins.push({ z, d, lean });
  }
  if (L.lake && !L.lava) for (let k = Math.max(overWater ? 1 : 0, Math.floor(spec.lakes) + (r() < spec.lakes % 1 ? 1 : 0)); k > 0; k--){
    // with an alcove: dry ground north of the water, behind rock, that only a surfing player gets to
    const far = overWater && !lakes.length, hid = !L.lava && (far || r() < (spec.alcoves || 0)), lean = leansOn(spec.wallsTouched, r);
    if (lean !== 'SWE'){
      const iw = far ? even(int(6, 9)) : even(int(4, 7)), ih = far ? int(5, 6) : int(4, 5), [lw, lh] = L.lava ? LAVA[int(0, LAVA.length - 1)] : [[8, 15], [6, 9]], z = shore(hid ? iw + int(5, 9) : int(...lw), hid ? ih + int(5, 7) : int(...lh), lean); if (!z) return no('no room for a lake');
      z.holes = []; z.any = true; const zw = z.x1 - z.x0 + 1, zh = z.y1 - z.y0 + 1;
      if (hid){ const x = z.x0 + 2 + int(0, zw - iw - 4), y = z.y0 + 2 + int(0, zh - ih - 4); z.alcove = [x, y, x + iw - 1, y + ih - 1]; z.holes.push(z.alcove); }
      // a corner on dry ground on both sides may be cut off, so the water isn't a plain box
      for (const [v, u] of ['NW', 'NE', 'SW', 'SE']) if (!z.on[v] && !z.on[u] && r() < (L.lava ? 0.85 : 0.6)){ const cw = hid ? 2 : even(int(2, Math.max(2, L.lava ? (zw >> 1) - 1 : zw >> 2))), ch = hid ? 1 : int(1, L.lava ? Math.max(1, (zh >> 1) - 1) : 2); z.holes.push([u === 'W' ? z.x0 : z.x1 - cw + 1, v === 'N' ? z.y0 : z.y1 - ch + 1, u === 'W' ? z.x0 + cw - 1 : z.x1, v === 'N' ? z.y0 + ch - 1 : z.y1]); }
      lakes.push(z); continue;
    }
    const n = even(far ? int(14, 19) : hid ? int(12, 17) : int(8, 15)), t = int(5, 8), up = hid ? 9 : 4, a = place(n, t + up, 4); if (!a) return no('no room for a lake');
    carve(a.x, a.y, a.x + n - 1, a.y + a.h - 1); const y0 = a.y + up, lake = { ...a, y0 }; let cx = a.x + (n >> 1);
    if (hid){ const west = r() < 0.5, m = even(far ? int(6, n - 8) : int(4, n - 7)), ax = west ? a.x : a.x + n - m, nx = west ? a.x + m + 4 : a.x, nw = n - m - 4;      // alcove, 4 of rock, neck
      carve(west ? a.x : a.x + nw, a.y + 3, west ? a.x + m + 3 : a.x + n - 1, y0 - 1, air, 0); carve(ax, y0 - 3, ax + m - 1, y0 - 1); lake.alcove = [ax, y0 - 3, ax + m - 1, y0 - 1]; cx = nx + (nw >> 1); }
    else { const step = int(2, 3); for (const [x, on] of [[a.x, r() < 0.5], [a.x + n - 2, n > 10 && r() < 0.5]]) if (on) carve(x, a.y, x + 1, y0 + step - 1, air, 0); }
    lakes.push(lake); coves.push({ box:[a.x - 3, a.y + 3, a.x + a.w + 2, a.y + a.h + 2] }); rooms.push({ ...a, cx, cy:a.y + 1, fixed:true, cove:true });
  }
  lakes.push(...pools);
  // places for nooks, kept clear of everything else: the floor gets its first rooms, then a nook and a room by turns
  const nooks = [], FIRST = 5; let toPlace = spec.nooks || 0;
  // the first one, where thin ice goes: larger, and above ground of the floor below (spec.thin, a box)
  if (spec.thin){ let a = null; for (let t = 0; t < 30 && !a; t++){ a = place(even(int(6, 9)), int(5, 6), 4); if (a && (a.x < spec.thin[0] || a.y < spec.thin[1] || a.x + a.w - 1 > spec.thin[2] || a.y + a.h - 1 > spec.thin[3])) a = null; } if (!a) return no('no room for thin ice');
    a.cx = a.x + (a.w >> 1); a.cy = a.y + (a.h >> 1); a.box = [a.x - 3, a.y - 3, a.x + a.w + 2, a.y + a.h + 2]; a.rock = a.thin = true; nooks.push(a); guard.push(a.box); rooms.push(a); for (let y = a.y; y < a.y + a.h; y++) for (let x = a.x; x < a.x + a.w; x++) clear.add(at(x, y)); }
  const nook = () => { const a = place(even(int(4, 9)), int(3, 6), 4); if (!a) return toPlace = 0; a.cx = a.x + (a.w >> 1); a.cy = a.y + (a.h >> 1); a.box = [a.x - 3, a.y - 3, a.x + a.w + 2, a.y + a.h + 2]; a.rock = true; nooks.push(a); guard.push(a.box); rooms.push(a); return toPlace--; };
  for (let k = rooms.filter(a => !a.rock).length; k < spec.rooms; k++){
    if (k >= FIRST && toPlace) nook();
    const bw = even(int(...spec.roomWidth) + 1), a = place(bw, spec.square ? bw - int(0, 1) : int(...spec.roomHeight), spec.gap || 3); if (!a) break;
    a.cx = a.x + (a.w >> 1); a.cy = a.y + (a.h >> 1); carve(a.x, a.y, a.x + a.w - 1, a.y + a.h - 1);
    // most of a rough cave's rooms lose a corner or grow a bay
    if (r() < spec.roughness) for (let i = int(1, 2); i > 0; i--){ const q = int(0, 3), cw = even(int(2, Math.max(2, a.w >> 1))), ch = int(1, Math.max(1, a.h >> 1)), east = q & 1, south = q & 2;
      if (r() < 0.5) carve(east ? a.x + a.w - cw : a.x, south ? a.y + a.h - ch : a.y, (east ? a.x + a.w : a.x + cw) - 1, (south ? a.y + a.h : a.y + ch) - 1, air, 0);
      else carve(east ? a.x + a.w - 2 : a.x - cw + 2, a.y + int(0, 1), east ? a.x + a.w + cw - 3 : a.x + 1, a.y + a.h - 1 - int(0, 1)); }
    rooms.push(a);
  }
  while (toPlace) nook();
  for (let k = rooms.length - 1; k >= 0; k--) if (rooms[k].rock) rooms.splice(k, 1);          // the rock round a landing only kept them off
  if (rooms.length < 4) return no('too few rooms');
  // each room joined to the nearest one before it by a passage with a bend, and a few more passages for ways round
  const keep = mask(); for (const [x0, y0, x1, y1] of [...coves.map(z => z.box), ...guard]) for (let y = Math.max(0, y0); y <= Math.min(h - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(w - 1, x1); x++) keep[at(x, y)] = 1;
  const was = air.slice();
  // 'apart' (ruins): a passage that comes within two tiles of another room or passage counts as many tiles as it does, so rooms stay rooms and passages narrow
  const nearby = (legs, a, b) => { let n = 0; const own = (x, y) => [a, b].some(z => x >= z.x - 3 && x < z.x + z.w + 3 && y >= z.y - 3 && y < z.y + z.h + 3); for (const [x0, y0, x1, y1] of legs) for (let y = y0 - 2; y <= y1 + 2; y++) for (let x = x0 - 2; x <= x1 + 2; x++) if (has(air, x, y, 0) && !own(x, y)) n++; return n; };
  const cost = legs => { let n = 0; for (const [x0, y0, x1, y1] of legs) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) n += has(keep, x, y, 1) + has(high, x, y, 0); return n; };
  const legsOf = (a, b, wide, across) => { const t = Math.max(1, wide - 1), up = a.cove || b.cove ? t - 1 : 0; const x = even(across ? b.cx : a.cx), y = (across ? a.cy : b.cy) - up; return [[even(Math.min(a.cx, b.cx)), y, Math.max(a.cx, b.cx) + 1, y + t], [x, Math.min(a.cy, b.cy) - up, x + t, Math.max(a.cy, b.cy) + 1]]; };      // to a cove along its north side
  const join = (a, b, wide = int(...spec.passageWidth), clear = false) => { const first = r() < 0.5;
    const legs = across => legsOf(a, b, wide, across);
    const one = legs(first), two = legs(!first), price = l => cost(l) + (spec.apart ? nearby(l, a, b) : 0); const best = price(two) < price(one) ? two : one; if (spec.apart && clear === 'apart' && price(best)) return false; if (clear === true && cost(best)) return false; for (const l of best) carve(...l); return true; };
  const far = (a, b) => Math.abs(a.cx - b.cx) + Math.abs(a.cy - b.cy), order = rooms.slice(); for (let i = order.length - 1; i > 0; i--){ const j = int(0, i); [order[i], order[j]] = [order[j], order[i]]; }
  const toll = (a, b) => Math.min(...[true, false].map(k => nearby(legsOf(a, b, 2, k), a, b)));
  const joined = [order.shift()];
  while (order.length){ let best = null; for (const a of order) for (const b of joined) { const d = far(a, b) + (spec.apart ? toll(a, b) : 0); if (!best || d < best[2]) best = [a, b, d]; } join(best[0], best[1]); joined.push(best[0]); order.splice(order.indexOf(best[0]), 1); }
  for (let k = Math.round(spec.loops*rooms.length); k > 0; k--){ const a = rooms[int(0, rooms.length - 1)], near = rooms.filter(b => b !== a).sort((p, q) => far(a, p) - far(a, q)); join(a, near[int(spec.apart ? 0 : 1, Math.min(3, near.length - 1))], undefined, spec.apart ? 'apart' : false); }
  // a passage that runs into a terrace joins nothing below it: rooms still apart get another one that keeps clear of terraces and water
  for (let t = 0; t < rooms.length; t++){
    const seen = mask(), q = [at(joined[0].cx, joined[0].cy)], dry = c => air[c] && !high[c] && !keep[c]; seen[q[0]] = 1; for (const c of q) for (const d of [-1, 1, -w, w]) if (dry(c + d) && !seen[c + d]){ seen[c + d] = 1; q.push(c + d); }
    const [on, off] = [1, 0].map(v => joined.filter(b => (seen[at(b.cx, b.cy)] || 0) === v)); if (!off.length) break;
    const pairs = off.flatMap(b => on.map(o => [b, o, far(b, o)])).sort((p, q) => p[2] - q[2]); if (!pairs.some(([b, o]) => join(b, o, undefined, true))) return no('rooms that stay apart');
  }
  // the nooks, each at the end of a narrow passage of its own; the one with thin ice last, so no other passage runs through it
  nooks.sort((a, b) => !!a.thin - !!b.thin);
  for (const a of nooks){ const [x0, y0, x1, y1] = a.box; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (has(keep, x, y, 0)) keep[at(x, y)] = 0;
    if (rooms.filter(b => !b.cove).sort((p, q) => far(a, p) - far(a, q)).slice(0, 5).some(to => join(a, to, 2, true))) carve(a.x, a.y, a.x + a.w - 1, a.y + a.h - 1); else if (a.thin) return no('no way to thin ice'); }
  for (let c = 0; c < w*h; c++) if (keep[c]) air[c] = was[c];
  // terraces: a room or a part of one, a level up; more than 1 goes round the rooms again
  if (L.stairs) for (let more = spec.terraces; more > 0; more--) for (const a of rooms) if (!a.fixed && a.h >= 5 && r() < more){ const part = a.w >= 10 && r() < 0.6 ? even(int(4, a.w - 4)) : 0, west = r() < 0.5; carve(a.x + (west ? 0 : part) - 2, a.y - 1, a.x + a.w - 1 - (west ? part : 0) + (part ? 0 : 2), a.y + a.h - int(2, 3), high); }

  const rock = open(air.map(v => 1 - v), 4), up1 = mask();
  for (let c = 0; c < w*h; c++) up1[c] = rock[c] || high[c] ? 1 : 0;
  const R1 = open(up1, 4), R2 = inner(R1, rock.map((v, c) => v | tall[c])), levels = [R1, R2], low = R1.map(v => 1 - v);
  while (levels.length < steps) levels.push(inner(levels[levels.length - 1], rock));     // the outer walls, a step further back each time

  // the walls: every tile of a level that borders ground below it
  const cand = new Array(w*h).fill(null), part = new Array(w*h).fill(null);
  for (let k = 0; k < levels.length; k++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){
    const m = levels[k]; if (!m[at(x, y)]) continue;
    const o = (i, j) => !has(m, x + i, y + j, 1), N = o(0, -1), S = o(0, 1), W = o(-1, 0), E = o(1, 0); if ((N && S) || (E && W)) return no('a wall too thin');
    const p = S ? (E ? 'SE' : W ? 'SW' : 'S') : N ? (W ? 'NW' : E ? 'NE' : 'N') : E ? 'E' : W ? 'W' : o(1, 1) ? 'inSE' : o(-1, 1) ? 'inSW' : o(1, -1) || o(-1, -1) ? 'inN' : null;
    if (!p) continue; if (part[at(x, y)]) return no('two walls on one tile');
    part[at(x, y)] = p + (k + 1); cand[at(x, y)] = (k && L.raised ? L.raised : L.wall)[p];          // raised: a look with walls of its own behind the first
  }
  // bridges from wall to wall, two tiles deep, over low ground that goes on to the north and south
  const terrace = c => !part[c] && R1[c] && (R2[c] ? tall[c] : 1), span = new Map(), stair = new Set(), fixed = new Map();
  for (const b of bridges){
    if (b.ns){
      const rows = [[b.y0 - 1, 'S2', 'wall'], [b.y0, 'S1', 'wall'], [b.y1, 'N1', 'rim'], [b.y1 + 1, 'N2', 'lip']], cols = [];
      for (let x = b.cols[0]; x <= b.cols[1]; x++) if (rows.every(([y, p]) => [-1, 0, 1, 2].every(i => part[at(x + i, y)] === p)) && [0, 1].every(i => terrace(at(x + i, b.y0 - 2)) && terrace(at(x + i, b.y1 + 2)))) cols.push(x);
      if (!cols.length) return no('a bridge without its banks');
      const x = b.x = cols[int(0, cols.length - 1)], put = (y, kind, over) => { for (const i of [0, 1]){ fixed.set(at(x + i, y), L.bridgeNS[kind][i]); span.set(at(x + i, y), over ? 'over' : 'bank'); } };      // the planks end at the terrace's rim (lip), which is stepped over
      for (const [y,, kind] of rows) put(y, kind, false);
      for (let y = b.y0 + 1; y < b.y1; y++){ if (![-1, 0, 1, 2].every(i => low[at(x + i, y)])) return no('no way under a bridge'); put(y, 'mid', true); }
      continue;
    }
    const [west, mid, east] = [0, 1, 2].map(i => L.bridge.map(row => row[i])), tiles = [west, west, mid, east, east], xs = [b.x0 - 1, b.x0, null, b.x1, b.x1 + 1];
    // the rows where both ends stand in walls that Emerald sets a bridge beside
    const good = y => ['E2', 'E1', null, 'W1', 'W2'].every((p, i) => !p || [0, 1].every(j => part[at(xs[i], y + j)] === p) && (cand[at(xs[i], y - 1)] || []).some(v => legal[1].has(v*1024 + tiles[i][0])) && (cand[at(xs[i], y + 2)] || []).some(v => legal[1].has(tiles[i][1]*1024 + v)))
      && [0, 1].every(j => terrace(at(b.x0 - 2, y + j)) && terrace(at(b.x1 + 2, y + j)));
    const rows = []; for (let y = b.rows[0]; y <= b.rows[1]; y++) if (good(y)) rows.push(y); if (!rows.length) return no('a bridge without its banks');
    b.y = rows[int(0, rows.length - 1)];
    for (const j of [0, 1]) for (let x = b.x0 - 1; x <= b.x1 + 1; x++){ const i = x < b.x0 ? 0 : x === b.x0 ? 1 : x < b.x1 ? 2 : x === b.x1 ? 3 : 4, c = at(x, b.y + j);
      if (i === 2 && !(low[at(x, b.y - 1)] && low[c] && low[at(x, b.y + 2)])) return no('no way under a bridge'); fixed.set(c, tiles[i][j]); span.set(c, i === 2 ? 'over' : 'bank'); }
  }
  // stairs: in a straight front of every terrace that has one, but for the one a bridge alone leads to
  // none out of an alcove: it is a surfer's own
  const pocket = c => lakes.some(l => l.alcove && c % w >= l.alcove[0] && c % w <= l.alcove[2] && Math.floor(c/w) >= l.alcove[1] && Math.floor(c/w) <= l.alcove[3]);
  const seen = new Int32Array(w*h), groups = [];
  for (let c = 0; c < w*h; c++) if (terrace(c) && !seen[c]){ const g = [c]; seen[c] = groups.length + 1; for (const d of g) for (const e of [d - 1, d + 1, d - w, d + w]) if (terrace(e) && !seen[e]){ seen[e] = seen[c]; g.push(e); } groups.push(g); }
  const alone = new Set(bridges.filter(b => b.alone).map(b => seen[at(...b[b.alone])]));
  for (const [i, g] of groups.entries()){
    const up = tall[g[0]] ? 2 : 1; if (!L.stairs || g.length < (up > 1 ? 6 : 12) || alone.has(i + 1)) continue;
    const spots = g.map(c => c + w).filter(c => [-1, 0, 1].every(i => part[c + i] === `S${up}` && part[c + i + (up - 1)*w] === 'S1') && low[c + up*w] && low[c + (up + 1)*w] && ![-2, -1, 0, 1, 2].some(i => fixed.has(c + i)) && !pocket(c + up*w) && !basins.some(({ z }) => c % w > z.x0 - 2 && c % w < z.x1 + 2 && [up, up + 1].some(j => Math.floor(c/w) + j >= z.y0 && Math.floor(c/w) + j <= z.y1)));
    if (!spots.length) continue;                                             // nobody gets up there: plain rock
    const c = spots[int(0, spots.length - 1)]; for (let k = 0; k < up; k++) stair.add(c + k*w);
  }
  // who gets where: on the low ground, on terraces, by stairs between them, over and under bridges. A place is a tile and a height
  const lvl = (c, wet) => (wet && water.has(c) ? [LOW] : span.get(c) === 'over' ? [LOW, HIGH] : span.get(c) === 'bank' ? [HIGH] : stair.has(c) ? [LOW, HIGH] : low[c] ? [LOW] : terrace(c) ? [HIGH] : []);
  const walk = (from, height, wet = false) => { const d = new Int32Array(w*h*2).fill(-1), q = [from*2 + height]; d[q[0]] = 0;
    for (const s of q){ const c = s >> 1, v = s & 1; for (const e of [c - 1, c + 1, c - w, c + w]){ const st = stair.has(c) || stair.has(e); if (st && Math.abs(e - c) !== w) continue; for (const u of lvl(e, wet)) if (d[e*2 + u] < 0 && (u === v || stair.has(c))){ d[e*2 + u] = d[s] + 1; q.push(e*2 + u); } } } return d; };
  const near = (d, c) => { const a = d[c*2], b = d[c*2 + 1]; return a < 0 ? b : b < 0 ? a : Math.min(a, b); };
  // the water of the lakes: no floor any more. South of it the rim that Emerald sets there, from wall to wall
  const water = new Map(), wet = [], hidden = new Set(), lips = new Set();       // lips: ground right south of water
  for (const z of lakes) if (z.any){
    if (!walled(z)) return no('a lake without its walls');
    const is = new Set(), P = L.shore; for (let y = z.y0; y <= z.y1; y++) for (let x = z.x0; x <= z.x1; x++) if (!z.holes.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1)) is.add(at(x, y));
    const own = [...is], dry = c => !is.has(c); if (own.some(c => !low[c])) return no('a lake over rock');
    for (const c of own){ const N = dry(c - w), S = dry(c + w), W = dry(c - 1), E = dry(c + 1);
      if ([[N, c - w], [W, c - 1], [E, c + 1], [S, c + w]].some(([d, e]) => d && !part[e] && !low[e])) return no('a lake without its ground');
      water.set(c, P[N ? (W ? 'NW' : E ? 'NE' : 'N') : W ? (dry(c + w - 1) && !dry(c - w - 1) && !part[c - 1] ? 'outSW' : 'W') : E ? (dry(c + w + 1) && !dry(c - w + 1) && !part[c + 1] ? 'outSE' : 'E') : dry(c - w - 1) ? 'inNW' : dry(c - w + 1) ? 'inNE' : 'mid']);
      if (z.dive && !N && !W && !E) water.set(c, L.dive.mid);
      if (S){ if (z.dive) cand[c + w] = [L.dive.foot]; else if (part[c + w]) cand[c + w] = W || E ? [L.lake.rimEnd] : [L.lake.rim, L.lake.rimEnd]; else lips.add(c + w); } }
    // the whole wall, corner to corner
    if (z.dive) for (const d of [-1, 1]){ let c = at(d < 0 ? z.x0 - 1 : z.x1 + 1, z.y1 + 1); while (part[c] === 'N1'){ cand[c] = [L.dive.beside]; c += d; } if (part[c] !== 'inN1') return no('a pool without its wall'); cand[c] = [L.dive.end[d < 0 ? 0 : 1]]; }
    if (z.on.S && !z.dive) for (const [d, x] of [['W', z.x0 - 1], ['E', z.x1 + 1]]) if (z.on[d]) cand[at(x, z.y1 + 1)] = [L.lake.rimEnd];
    const [hx0, hy0, hx1, hy1] = z.alcove || [1, 1, 0, 0]; for (let y = hy0; y <= hy1; y++) for (let x = hx0; x <= hx1; x++) hidden.add(at(x, y));
    if (z.sealed || L.lava) continue;
    // where to step onto it: from open ground, with more water beyond
    const from = []; for (const c of own) for (const d of [-w, -1, 1, w]) if (!is.has(c + d) && low[c + d] && !hidden.has(c + d) && is.has(c - d)) from.push([c, c + d]); if (!from.length) return no('a lake without a shore');
    wet.push({ own, i:lakes.indexOf(z), walls:z.walls, from:from[int(0, from.length - 1)], ...(z.alcove ? { alcove:z.alcove } : {}) });
  }
  for (const a of lakes) if (!a.any){
    const y1 = a.y + a.h - 1, own = []; for (let y = a.y0; y <= y1; y++) for (let x = a.x; x < a.x + a.w; x++) if (low[at(x, y)]) own.push(at(x, y));
    const is = new Set(own), dry = c => !is.has(c);
    for (const c of own){ const N = dry(c - w), W = dry(c - 1), E = dry(c + 1); if ((W && !part[c - 1]) || (E && !part[c + 1]) || (N && !part[c - w] && !low[c - w])) return no('a lake without its walls');
      water.set(c, L.lake[N ? (W ? 'NW' : E ? 'NE' : 'N') : W ? 'W' : E ? 'E' : dry(c - w - 1) ? 'inNW' : dry(c - w + 1) ? 'inNE' : 'mid']); }
    for (let x = a.x - 1; x <= a.x + a.w; x++){ const c = at(x, y1 + 1), side = x < a.x || x >= a.x + a.w; if (part[c] !== (side ? 'inN1' : 'N1')) return no('a lake without its rim'); cand[c] = [side || x === a.x || x === a.x + a.w - 1 ? L.lake.rimEnd : L.lake.rim]; }
    const [hx0, hy0, hx1, hy1] = a.alcove || [1, 1, 0, 0], inside = c => c % w >= hx0 && c % w <= hx1 && Math.floor(c/w) >= hy0 && Math.floor(c/w) <= hy1;
    for (let y = hy0; y <= hy1; y++) for (let x = hx0; x <= hx1; x++){ if (!low[at(x, y)]) return no('an alcove without its ground'); hidden.add(at(x, y)); }
    const bank = own.filter(c => low[c - w] && !is.has(c - w)), shore = bank.filter(c => !inside(c - w)); if (!shore.length) return no('a lake without a shore'); if (L.lava) continue;
    const c = shore[shore.length >> 1]; wet.push({ own, i:lakes.indexOf(a), walls:'SWE', from:[c, c - w], ...(a.alcove ? { alcove:a.alcove } : {}) });
  }
  // lava down in its basin: 'd' walls to the north, west and east; to the south the floor's rim hides them, and lava comes right up to it
  const rimAt = new Map(), smooth = new Set(), sunk = new Map();                                  // smooth: bare floor along the rim; sunk: what lies down in a basin and is no lava
  for (const { z, d, lean } of basins){
    if (!walled(z)) return no('lava without its walls');
    const x0 = z.x0 + d, x1 = z.x1 - d, y0 = z.y0 + d, y1 = z.y1 - d, P = L.lake, rim = y1 + 1, lava = new Set(), low1 = new Map(), down = d > 1 || lean === 'SWE' ? sunk : low1; for (let y = z.y0; y <= z.y1; y++) for (let x = z.x0; x <= z.x1; x++) if (!low[at(x, y)] || water.has(at(x, y))) return no('lava over rock');
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) lava.add(at(x, y));
    // its corners on open ground cut off: steps of two or more in the wall to the north, a slant in the rim to the south, a tile a row to the west and more to the east
    const cut = side => { if (z.on.N || z.on[side < 0 ? 'W' : 'E'] || r() < 0.15) return; const n = int(1, 2), ch = side < 0 ? int(1, 2) : 1; let cw = 0; for (let k = 0; k < n; k++) cw += 2*int(1, 2); cw = Math.min(cw, even(((x1 - x0 + 1) >> 1) - 1)); for (let k = 0; k < n && cw > 0; k++, cw -= 2) for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) lava.delete(at(side < 0 ? x0 + i : x1 - i, y0 + k*ch + j)); };
    cut(-1); cut(1);
    const full = new Set(lava), rows = Math.min(3, (y1 - y0) >> 1), west = int(1, rows), rim0 = x0 + west, east = int(0, Math.min(rows, Math.floor((x1 - rim0 - 3)/3))), foot = []; let e = x1;          // rim0: where the rim starts below the last row of lava
    for (let k = 0; k < west; k++){ const y = rim - west + k, x = x0 + 1 + k; for (let i = x0 - 1; i <= x; i++) lava.delete(at(i, y)); foot.push([x, y, P.slantW], [x - 1, y, L.wall.inN[0]]); if (!k) foot.push([x0 - 1, y, L.wall.inN[0]]); else for (let i = x0 - 1; i < x - 1; i++) foot.push([i, y, L.high]); }
    let last = null; for (let k = 0; k < east; k++){ const y = rim - east + k, a = e - 2 - int(0, 1); for (let i = a; i <= x1 + 1; i++) lava.delete(at(i, y)); foot.push([a, y, P.slantE]); for (let i = a + 1; i <= (last === null ? x1 : last - 1); i++) foot.push([i, y, P.rim]); foot.push([last === null ? x1 + 1 : last, y, L.wall.inN[0]]); for (let i = (last === null ? x1 + 1 : last) + 1; i <= x1 + 1; i++) foot.push([i, y, L.high]); last = a; e = a - 1; }
    for (let i = x0 - 1; i <= x1 + 1; i++) foot.push([i, rim, i < rim0 ? L.high : i === rim0 ? L.wall.inN[0] : i < (last ?? x1 + 1) ? P.rim : i === (last ?? x1 + 1) ? L.wall.inN[0] : L.high]);
    for (const [x, y, v] of foot) (v === P.slantW || v === P.slantE ? sunk : down).set(at(x, y), v);
    // the walls round it, the inner one first
    const under = new Set(foot.map(([x, y]) => at(x, y))), pit = new Set([...full, ...under]), walls = (own, to) => { const ring = []; for (let y = z.y0; y <= z.y1; y++) for (let x = z.x0; x <= z.x1; x++){ const c = at(x, y); if (own.has(c)) continue; const o = (i, j) => own.has(c + j*w + i), N = o(0, -1), S = o(0, 1), W = o(-1, 0), E = o(1, 0); if ((N && S) || (E && W)) return null;
      const p = S ? (E ? 'SE' : W ? 'SW' : 'S') : N ? (W ? 'NW' : E ? 'NE' : 'N') : E ? 'E' : W ? 'W' : o(1, 1) ? 'inSE' : o(-1, 1) ? 'inSW' : o(1, -1) || o(-1, -1) ? 'inN' : null; if (p && y <= to && !under.has(c)) ring.push([c, p]); } return ring; };
    const one = walls(full, y1); if (!one) return no('a basin wall too thin'); for (const [c, p] of one){ part[c] = `${p}0`; cand[c] = L.wall[p]; pit.add(c); }
    if (d > 1){ const two = walls(pit, z.y1); if (!two) return no('a basin wall too thin'); for (const [c, p] of two){ part[c] = `${p}00`; cand[c] = L.wall[p]; } for (const e of [at(z.x0 - 1, z.y1), at(z.x1 + 1, z.y1)]) if (low[e] && !part[e]) smooth.add(e); }
    const dry = c => !lava.has(c) && part[c]; for (const c of lava){ const N = dry(c - w), W = dry(c - 1), E = dry(c + 1); water.set(c, P[N ? (W ? 'NW' : E ? 'NE' : 'N') : W ? 'W' : E ? 'E' : dry(c - w - 1) ? 'inNW' : dry(c - w + 1) ? 'inNE' : 'mid']); }
    // with one wall, its rim is floor like the rest
    if (d < 2) for (const [c, v] of low1){ smooth.add(c); rimAt.set(c, v); for (const e of [c - 1, c + 1, c + w]) if (low[e] && !lava.has(e) && !part[e] && !pit.has(e)) smooth.add(e); }
  }
  for (const c of sunk.keys()) low[c] = 0;
  for (let c = 0; c < w*h; c++) if (part[c]) low[c] = 0;
  wet.sort((a, b) => a.i - b.i);                                               // the one the way on lies over goes first
  for (const c of water.keys()) low[c] = 0;
  const lows = []; for (let c = 0; c < w*h; c++) if (low[c]) lows.push(c);
  if (lows.length < 90) return no('too little floor');
  const all = walk(lows.find(c => !hidden.has(c)), LOW), reach = c => near(all, c) >= 0; if (lows.some(c => (all[c*2] < 0) !== hidden.has(c))) return no('ground cut off');
  for (const c of span.keys()) if (all[c*2 + 1] < 0) return no('a bridge nobody gets onto');
  const mid = new Array(w*h).fill(0);
  for (let c = 0; c < w*h; c++) mid[c] = water.has(c) ? water.get(c) : sunk.has(c) ? sunk.get(c) : rimAt.has(c) ? rimAt.get(c) : smooth.has(c) ? L.high : stair.has(c) ? L.stairs : fixed.has(c) ? fixed.get(c) : cand[c] ? 0 : low[c] ? (lips.has(c) ? L.shore.lip : L.low) : terrace(c) && reach(c) ? L.high : L.top;

  // the way outside: a gap of light in the rim south of the low floor, as far south as there is one
  const ways = {}; let start = null, exit = null;
  // towards a second way out: every floor leads within 45 degrees of where it lies outdoors, and so do all of them together
  const [hx, hy] = spec.heading || [0, 0], along = c => (c % w)*hx + Math.floor(c/w)*hy, heads = (a, b) => { const x = b % w - a % w, y = Math.floor(b/w) - Math.floor(a/w); return !spec.heading || x*hx + y*hy >= Math.SQRT1_2*Math.hypot(x, y)*Math.hypot(hx, hy); };
  const gap = (onward = 0) => {
    const gaps = lows.filter(c => [0, -1, 1].every(i => part[c + w + i] === 'N1' && low[c + i] && !span.has(c + i) && !hidden.has(c + i)) && low[c - w] && !keep[c]); if (!gaps.length) return null;
    const y = Math.max(...gaps.map(c => Math.floor(c/w))), row = onward ? gaps.sort((a, b) => onward*(along(b) - along(a)) || a - b).slice(0, 6) : gaps.filter(c => Math.floor(c/w) === y), c = row[int(0, row.length - 1)];
    [0, 1, 2].forEach(i => { cand[c + w - 1 + i] = [L.exit[i]]; }); mid[c] = L.exitFloor; return c; };
  // on a pit's landing, in a strip of the low ground's floor from wall to wall: Emerald sets its doors and ladders in that, and it meets the high floor only to the west and east
  const onLanding = c => { const [x0, y0, x1, y1] = landing, x = c % w, y = Math.floor(c/w); return terrace(c) && reach(c) && tall[c] && x >= x0 && x <= x1 && y >= y0 && y <= y1; };
  const strip = c => { const out = []; for (const x of [c - 1, c, c + 1]){ let a = x, b = x; while (onLanding(a - w)) a -= w; while (onLanding(b + w)) b += w; if (!/^S\d/.test(part[a - w] || '') || !/^[SN]\d/.test(part[b + w] || '') || stair.has(b + w)) return null; for (let k = a; k <= b; k += w) out.push(k); } return out; };
  const pave = c => { for (const k of strip(c)) mid[k] = L.low; };
  const gapHigh = () => { const gaps = []; for (let c = w; c < w*h - w; c++) if ([-2, -1, 0, 1, 2].every(i => onLanding(c + i) && onLanding(c - w + i) && /^N\d/.test(part[c + w + i] || '')) && strip(c)) gaps.push(c); if (!gaps.length) return null;
    const c = gaps[int(0, gaps.length - 1)]; pave(c); [0, 1, 2].forEach(i => { cand[c + w - 1 + i] = [L.exit[i]]; }); mid[c] = L.exitFloor; return c; };
  if (spec.entrance && landing){ if ((start = ways.out = gapHigh()) === null) return no('nowhere to come in on the landing'); }
  else if (spec.entrance && (start = ways.out = gap(spec.heading ? -1 : 0)) === null) return no('nowhere to come in');
  if (spec.exit && (exit = ways.exit = gap(1)) === null) return no('nowhere to come out');
  const sands = new Set(); for (const z of beaches) for (let y = z.y0; y <= z.y1; y++) for (let x = z.x0; x <= z.x1; x++) sands.add(at(x, y));
  // ladders: with floor on every side, off the beaches
  const roomy = c => reach(c) && !clear.has(c) && c !== start && c !== exit && N8.concat([[0, 0]]).every(([i, j]) => { const e = c + j*w + i; return !span.has(e) && !stair.has(e) && !sands.has(e) && (low[c] ? low[e] : terrace(e)) && mid[e] !== L.exitFloor; });
  for (const g of groups) if (reach(g[0])) for (const c of g) if ([c - 1, c + 1, c - w, c + w].some(e => !terrace(e) && !part[e] && !low[e] && !water.has(e))) return no('a terrace with no wall behind it');      // rock at the same height would stop the player for no reason they see
  const spots = lows.concat(L.stairs ? [].concat(...groups) : []).filter(roomy); if (spots.length < 6) return no('nowhere for a ladder');
  const holds = (c, dir) => L[dir][low[c] ? 'low' : 'high'] !== undefined, ladder = (c, dir) => { mid[c] = L[dir][low[c] ? 'low' : 'high']; return c; };
  const back = spec.goes === 'up' ? 'down' : 'up', away = spec.exit ? walk(exit, LOW) : null, can = spots.filter(c => (landing ? onLanding(c) && strip(c) : holds(c, back)) && (!away || (near(away, c) >= spec.steps && heads(c, exit))));
  if (spec.heading && !spec.exit) can.sort((a, b) => along(a) - along(b) || a - b).splice(Math.max(6, can.length >> 2));          // from the far side, so there is a way to go
  if (!spec.entrance && !can.length) return no('nowhere for a ladder');
  let dist = null, byFar = [];
  for (let t = spec.entrance ? 1 : 8; t > 0 && !byFar.length; t--){
    if (!spec.entrance) start = can[int(0, can.length - 1)];
    dist = walk(start, low[start] ? LOW : HIGH); byFar = spots.filter(c => c !== start && !(landing && !low[c]) && near(dist, c) >= spec.steps && (spec.last || holds(c, spec.goes)) && (spec.exit || heads(start, c)));
  }
  if (overWater){                                                              // in the alcove of the first lake, for a surfing player
    const [x0, y0, x1, y1] = lakes[0].alcove; dist = walk(start, low[start] ? LOW : HIGH, true); byFar = [];
    for (let y = y0 + 1; y < y1; y++) for (let x = x0 + 1; x < x1; x++) if (near(dist, at(x, y)) >= spec.steps && mid[at(x, y)] === L.low && (spec.last || holds(at(x, y), spec.goes)) && (spec.exit || heads(start, at(x, y)))) byFar.push(at(x, y));
  }
  if (!byFar.length) return no('the way on too near'); if (!spec.entrance){ if (landing){ pave(start); mid[start] = L[back].low; ways.back = start; } else ways.back = ladder(start, back); }
  byFar.sort((a, b) => near(dist, b) - near(dist, a)); const end = byFar[int(0, Math.min(5, byFar.length - 1))];
  if (!spec.last) ways.on = ladder(end, spec.goes); else ways.end = end;                  // the last floor has a far end, for what waits there

  // beaches, with a pool of shallow water in them, and strips of sand two tiles deep. Emerald's sand meets bare rock floor to its west
  // and east only at its corners: a side on dry ground steps in or out on every row, but for one place where two rows end alike
  const deep = new Set(), plain = c => low[c] && mid[c] === L.low && !hidden.has(c) && !clear.has(c), lay = (T, X, Y, W2, H2, under) => { for (let j = 0; j < H2; j++) for (let i = 0; i < W2; i++) mid[at(X + i, Y + j)] = T[(j === 0 ? 0 : j === H2 - 1 && under ? 2 : 1)*3 + (i === 0 ? 0 : i === W2 - 1 ? 2 : 1)]; };
  const free = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!plain(at(x, y))) return false; return true; };
  for (const z of beaches){
    const { on, x0, y0, x1, y1 } = z, t = y1 - y0 + 1; if (!walled(z)) return no('a beach without its walls'); if (!free(x0, y0, x1, y1)) return no('no room for a beach');
    const side = (on, wide) => { if (on) return new Array(t).fill(0); const p = int(t >> 2, t - 2 - (t >> 2)), o = new Array(t).fill(0); for (let j = p - 1; j >= 0; j--) o[j] = o[j + 1] + (r() < wide ? 2 : 1); for (let j = p + 2; j < t; j++) o[j] = o[j - 1] + (r() < 0.25 ? 2 : 1); return o; };
    const w0 = side(on.W, 0.25), e0 = side(on.E, 0),                 // no tile for a step of two in a north-east side
      sand = new Set(); for (let j = 0; j < t; j++){ if (x1 - e0[j] - x0 - w0[j] < 3) return no('a beach too narrow'); for (let x = x0 + w0[j]; x <= x1 - e0[j]; x++) sand.add(at(x, y0 + j)); }
    for (const c of sand){ const y = Math.floor(c/w), N = !sand.has(c - w), W = !sand.has(c - 1), E = !sand.has(c + 1), S = !sand.has(c + w) && !(on.S && y === y1 && !(W && !on.W) && !(E && !on.E)); mid[c] = L.sand[(N && !(on.N && y === y0 && (S || !(W || E))) ? 0 : S ? 2 : 1)*3 + (W ? 0 : E ? 2 : 1)]; }
    // its pool: right up to some of the walls, or two tiles inside the sand
    const flush = d => on[d] && r() < 0.65, f = { N:flush('N'), S:flush('S'), W:flush('W'), E:flush('E') }; let best = null;
    for (let a = f.N ? 0 : 2; a < t - 2; a++) for (let b = a + 2; b <= t - (f.S ? 1 : 3); b++){ if (f.N && a) continue; if (f.S && b !== t - 1) continue;
      const rows = [...Array(t).keys()].slice(Math.max(0, a - 1), b + 2), l = f.W ? x0 : x0 + 2 + Math.max(...rows.map(j => w0[j])), q = f.E ? x1 : x1 - 2 - Math.max(...rows.map(j => e0[j])), size = (q - l + 1)*(b - a + 1); if (q - l < 3) continue; if (!best || size > best.size) best = { size, l, q, a:y0 + a, b:y0 + b }; }
    if (!best){ if (z.deep) return no('a beach with no room for its pool'); continue; }
    const { l, q, a, b } = best; for (let y = a; y <= b; y++) for (let x = l; x <= q; x++){ const W = x === l && !f.W, E = x === q && !f.E; mid[at(x, y)] = L.pool[(y === a && !f.N ? 0 : y === b && !f.S ? 2 : 1)*3 + (W ? 0 : E ? 2 : 1)]; }
    // its deep middle, shallows all round it
    if (z.deep){ const dx = l + 1, dy = a + 1, dw = q - l - 1, dh = b - a - (f.S ? 1 : 2), own = []; if (dw < 3 || dh < 3) return no('a beach with no room for its pool');
      for (let j = 0; j < dh; j++) for (let i = 0; i < dw; i++){ const c = at(dx + i, dy + j), k = (j === 0 ? 0 : j === dh - 1 ? 2 : 1)*3 + (i === 0 ? 0 : i === dw - 1 ? 2 : 1); mid[c] = L.deep[k]; if (k < 6){ deep.add(c); own.push(c); } }
      const c = at(dx + (dw >> 1), dy); wet.push({ own, walls:z.walls, from:[c, c - w] }); }
  }

  // the squares of sand of Dotted Hole and Mirage Tower, in the middle of a room
  if (L.rug) for (const a of rooms) if (!a.fixed && !a.rock && r() < spec.rugs){ const size = Math.min(a.w, a.h) - (spec.rugEdge || 4) - int(0, 1), x = a.x + ((a.w - size) >> 1), y = a.y + ((a.h - size) >> 1); if (size >= 3 && free(x - 1, y - 1, x + size, y + size)) lay(L.rug, x, y, size, size, true); }
  if (L.sand || L.rug) for (let t = 0, n = 0; t < 200 && n < spec.sandStrips; t++){ const sw = int(3, 8), c = lows[int(0, lows.length - 1)], x = c % w, y = Math.floor(c/w); if (!free(x - 1, y - 1, x + sw, y + 2)) continue; lay(L.sand || L.rug, x, y, sw, 2, true); n++; }

  // every wall tile the first of its kind that Emerald sets beside what already stands
  for (let c = 0; c < w*h; c++) if (cand[c] && !stair.has(c) && !fixed.has(c)) mid[c] = -1;
  const ok = (d, a, b) => a === -1 || b === -1 || legal[d].has(a*1024 + b);
  const fits = (c, v) => { const x = c % w, y = Math.floor(c/w); return (x === 0 || ok(0, mid[c - 1], v)) && (x === w - 1 || ok(0, v, mid[c + 1])) && (y === 0 || ok(1, mid[c - w], v)) && (y === h - 1 || ok(1, v, mid[c + w])); };
  for (let c = 0; c < w*h; c++) if (mid[c] === -1){ const v = cand[c].find(v => fits(c, v)); if (v === undefined) return no(`${part[c]} between ${mid[c - 1]}, ${mid[c + 1]}, ${mid[c - w]}, ${mid[c + w]}`); mid[c] = v; }
  for (let c = 0; c < w*h; c++) if (!fits(c, mid[c])) return no(`${mid[c]} between ${mid[c - 1]}, ${mid[c + 1]}, ${mid[c - w]}, ${mid[c + w]}`);
  // gems in the side walls
  if (L.gems) for (let t = 0, n = 0; t < spec.gems*30 && n < spec.gems; t++){ const c = int(0, w*h - 1), k = Object.keys(L.gems).find(id => +id === mid[c]); if (!k) continue; const v = L.gems[k][int(0, L.gems[k].length - 1)]; if (fits(c, v)){ mid[c] = v; n++; } }
  // the rock's own top closes the map's edge
  for (let x = 0; x < w; x++) for (const y of [0, h - 1]) if (mid[at(x, y)] !== L.top) return no('a wall on the edge');
  for (let y = 0; y < h; y++) for (const x of [0, w - 1]) if (mid[at(x, y)] !== L.top) return no('a wall on the edge');

  const inBox = (c, x0, y0, x1, y1) => c % w >= x0 && c % w <= x1 && Math.floor(c/w) >= y0 && Math.floor(c/w) <= y1;
  // machines, each whole, with open floor all round it
  const solid = new Set();
  for (let t = 0, n = 0; L.machines && t < spec.machines*30 && n < spec.machines; t++){
    const m = L.machines[int(0, L.machines.length - 1)], c = lows[int(0, lows.length - 1)], x = c % w, y = Math.floor(c/w); if (!free(x - 1, y - 1, x + m[0].length, y + m.length) || (ways.end !== undefined && inBox(ways.end, x - 1, y - 1, x + m[0].length, y + m.length))) continue;
    m.forEach((row, j) => row.forEach((v, i) => { mid[at(x + i, y + j)] = v; solid.add(at(x + i, y + j)); })); n++;
  }
  // ledges: rows jumped off to the south, columns to the west or east, some rows with a column at one end
  const ledges = [], byLedge = new Set(), jumps = new Map();                   // jumps: ledge tile -> the way over it
  if (L.ledge && spec.ledges){
    const heights = c => (solid.has(c) || hidden.has(c) ? [] : lvl(c)), JUMP = [-1, 1, -w, w];
    // every tile and height the player gets to from the start, and can come back from
    const round = () => { const from = start*2 + (low[start] ? LOW : HIGH), seen = new Set([from]), q = [from], into = new Map();
      for (const s of q){ const c = s >> 1, v = s & 1, to = [];
        for (const d of JUMP){ const e = c + d; if (jumps.get(e) === d){ to.push((e + d)*2 + LOW); continue; } const st = stair.has(c) || stair.has(e); if (st && Math.abs(d) !== w) continue;
          for (const u of heights(e)) if (u === v || stair.has(c)) to.push(e*2 + u); }
        for (const t of to){ if (!into.has(t)) into.set(t, []); into.get(t).push(s); if (!seen.has(t)){ seen.add(t); q.push(t); } } }
      const home = new Set([from]), b = [from]; for (const s of b) for (const t of into.get(s) || []) if (!home.has(t)){ home.add(t); b.push(t); }
      return { seen, whole:home.size === seen.size }; };
    const floorAt = c => plain(c) && !solid.has(c) && !span.has(c) && !stair.has(c) && !byLedge.has(c) && !Object.values(ways).some(k => Math.abs(k % w - c % w) < 3 && Math.abs(Math.floor(k/w) - Math.floor(c/w)) < 3) && !wet.some(l => l.from[1] === c);
    const all = round().seen, T = L.ledge;
    for (let t = 0; t < spec.ledges*60 && ledges.length < spec.ledges; t++){
      const c = lows[int(0, lows.length - 1)], dir = 'SSSSWE'[int(0, 5)], along = dir === 'S' ? 1 : w, jump = dir === 'S' ? w : dir === 'W' ? -1 : 1, fine = e => floorAt(e) && floorAt(e - jump) && floorAt(e + jump); if (!fine(c)) continue;
      let a = c, b = c; while (fine(a - along)) a -= along; while (fine(b + along)) b += along;
      const wallA = !!part[a - along], wallB = !!part[b + along]; let n = (b - a)/along + 1;
      // the whole way across, for the first tries only where that shuts a passage; later a piece, held to a wall or free
      const across = wallA && wallB && n <= 14; if (!across && t < spec.ledges*20) continue;
      if (!across || (t >= spec.ledges*20 && r() < 0.5)){ const m = int(4, 8), from = wallA && r() < 0.5 ? 0 : wallB && r() < 0.5 ? n - m : int(0, Math.max(0, n - m)); if (n < m || from < 0) continue; a += from*along; n = m; }
      if (n < 2) continue;
      const put = new Map(), run = Array.from({ length:n }, (_, i) => a + i*along), P = T[dir];
      run.forEach((e, i) => put.set(e, { over:jump, from:i === 0 ? P.first : i === n - 1 ? P.last : [P.mid] }));
      if (dir === 'S' && n >= 3 && r() < 0.7) for (const [e, side, d] of r() < 0.5 ? [[run[0], 'W', -1], [run[n - 1], 'E', 1]] : [[run[n - 1], 'E', 1], [run[0], 'W', -1]]){          // round a corner
        const up = Array.from({ length:int(2, 5) }, (_, i) => e - (i + 1)*w), Q = T[side]; if (part[e + d] || !up.every(u => floorAt(u) && floorAt(u - d) && floorAt(u + d)) || !floorAt(e + d) || !floorAt(up[up.length - 1] - w)) continue;
        put.set(e, { over:0, from:[Q.corner] }); up.forEach((u, i) => put.set(u, { over:d, from:i === up.length - 1 ? Q.first : [Q.mid] })); break; }
      const was = [...put.keys()].map(e => [e, mid[e]]); for (const e of put.keys()) mid[e] = -1;
      let good = [...put].every(([e, { from }]) => { const v = from.find(v => fits(e, v)); if (v !== undefined) mid[e] = v; return v !== undefined; });
      if (good){ for (const [e, { over }] of put){ solid.add(e); if (over) jumps.set(e, over); } const { seen, whole } = round(); good = whole && [...all].every(s => seen.has(s) || solid.has(s >> 1)); }
      if (!good){ for (const [e, v] of was){ mid[e] = v; solid.delete(e); jumps.delete(e); } continue; }
      for (const e of put.keys()) for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) byLedge.add(e + j*w + i);
      const m = run[n >> 1]; ledges.push({ dir, n, x:m % w, y:Math.floor(m/w), across });
    }
  }
  // loose rocks, where nobody has to go round them
  const RING = [-w - 1, -w, -w + 1, 1, w + 1, w, w - 1, -1];
  for (let t = 0, n = 0; L.rocks.length && t < spec.rocks*10 && n < spec.rocks; t++){
    const c = lows[int(0, lows.length - 1)], v = L.rocks[int(0, L.rocks.length - 1)]; if (!plain(c) || solid.has(c) || !fits(c, v) || [-1, 1, -w, w].some(d => jumps.has(c + d))) continue;
    // its open neighbours, taken round it, must hang together in one stretch
    const ring = RING.map(d => (low[c + d] && !solid.has(c + d) ? 1 : 0)), turns = ring.filter((v, i) => v !== ring[(i + 7) % 8]).length;
    if (turns !== 2 || RING.some(d => stair.has(c + d) || span.has(c + d)) || Object.values(ways).some(k => Math.abs(k % w - c % w) < 3 && Math.abs(Math.floor(k/w) - Math.floor(c/w)) < 3)) continue;
    mid[c] = v; solid.add(c); n++;
  }

  if ([...clear].some(c => mid[c] !== L.low || !low[c] || hidden.has(c))) return no('a fall into rock');
  // a pit's landing has no bridge and nothing below it to walk under: it has the height of the floor, as Emerald gives the tiles of its doors and ladders
  const flat = new Set(landing ? [start] : []); for (const c of flat) for (const d of [1, -1, w, -w]) if (terrace(c + d) && reach(c + d) && !flat.has(c + d)) flat.add(c + d);
  const dives = lakes.filter(z => z.dive).map(z => [z.x0 + 1, z.y0 + 1, z.x1 - 1, z.y1]);       // the deep water of each
  const cells = mid.map((v, c) => (water.has(c) || deep.has(c) ? [v, L.lava ? 1 : 0, 1] : span.has(c) ? [v, 0, span.get(c) === 'over' ? 15 : 4] : stair.has(c) ? [v, 0, 0] : solid.has(c) ? [v, 1, 0] : low[c] || flat.has(c) ? [v, 0, 3] : terrace(c) && reach(c) ? [v, 0, 4] : [v, 1, 0]));
  return { w, h, cells, ways, jumps, ...(clear.size ? { clear } : {}), ...(spec.thin ? { thinRoom:nooks.filter(a => a.thin).map(a => [a.x, a.y, a.x + a.w - 1, a.y + a.h - 1])[0] } : {}), ...(dives.length ? { dive:{ from:dives[0], to:dives[1], chamber:lakes.find(z => z.sealed).alcove } } : {}), ...(overWater ? { surfWay:true } : {}), walked:cells.filter((c, i) => !c[1] && c[2] !== 1 && !hidden.has(i)).length, steps:near(dist, end), stairs:stair.size, ledges, bridges:bridges.map(b => (b.ns ? { x:b.x, y0:b.y0, y1:b.y1 } : { x0:b.x0, x1:b.x1, y:b.y })),
    lakes:wet.map(l => { const [c, d] = l.from; return { x:c % w, y:Math.floor(c/w), from:[d % w, Math.floor(d/w)], size:l.own.length, walls:l.walls, ...(l.alcove ? { alcove:l.alcove } : {}) }; }) };      // where to step onto the water, and from where
}

// A kind's floors may each have a character of their own ('moods': numbers that stand in for the kind's), no two floors of a dungeon the same one
function moods(style, seed){
  const all = Object.entries(style.moods || {}).map(([name, v]) => ({ name, ...v })), r = rng((seed ^ 0x300D) >>> 0); for (let i = all.length - 1; i > 0; i--){ const j = Math.floor(r()*(i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  return style.floors.map((_, k) => all[k % (all.length || 1)] || {});
}

// The three floors of a cave, top to bottom or bottom to top: 'up' or 'down' as the Forge says.
// exit: null, or where the second way out lies from the first, [x, y] in tiles outdoors; every floor then leads that way
// needs: 'surf' or 'smash' where the second way out stands behind water or a breakable rock (townCave.js): the way on asks for that move on one floor too
function floors(L, style, goes, seed, exit = null, peak = false, needs = null){
  if (needs === 'surf') style = { ...style, surfWays:style.floors.map((_, k) => (k === 1 ? 1 : 0)) };
  // an ice cave's floors settle before they are drawn whether the way on lies over water: drawn anew each time, most would end up without (owner: "surfing should be common")
  if (L.rink && style.surfWays){ const roll = rng((seed ^ 0x50F) >>> 0); style = { ...style, surfWays:style.floors.map((_, k) => +(roll() < (Array.isArray(style.surfWays) ? style.surfWays[k] : style.surfWays))) }; }
  const mood = moods(style, seed), draw = (k, bar, under, thin, again = 0) => { const own = { ...spec({ ...style, ...mood[k] }, k, goes, exit, peak), bar, under, thin }, f = floor(L, own, (seed + k*1009 + again*0x9E3779) >>> 0); if (!f) return f; if (thin && !thinIce(f, L, (seed + 0x7418) >>> 0) && again < THIN) return draw(k, bar, under, thin, again + 1); if (L.rink && own.rinks) rinks(f, L, own, (seed + k*1009 + 0x1CE) >>> 0); return puzzles(Object.assign(f, mood[k].name ? { mood:mood[k].name } : {}), L.low, own, (seed + k*1009 + 0x5057) >>> 0); };
  // thin ice on the floor highest up: whoever breaks through lands on the one below it, in a room made for that. In ruins every floor but the lowest collapses so ('collapses')
  const order = style.floors.map((_, k) => k), most = style.wallHeight[1] + 5, out = []; if (goes === 'up') order.reverse();
  const has = L.thin && rng((seed ^ 0x7417) >>> 0)() < (style.thinIce || 0); let above = null;
  order.forEach((k, n) => { const next = style.floors[order[n + 1]], thin = has && next && (!n || style.collapses); out[k] = draw(k, undefined, above && above.thinIce ? above.thinIce.box : null, thin ? [most, most, next[0] - most - 1, next[1] - most - 1] : null); above = out[k]; });
  if (out.some(f => !f)) return null; if (needs !== 'smash') return out;
  for (const k of [1, 0, 2]){ const f = draw(k, true); if (f){ out[k] = f; return out; } }
  return null;
}

const api = { floor, floors, spec };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldCave = api;
})(typeof self !== 'undefined' ? self : this);
