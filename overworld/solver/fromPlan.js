// O8a: a whole region's plan (overworldGen.js planMasses + planRoutes, plus the towns) made into the solver's input.
//
//   towns     take the openings their route neighbours ask for
//   cities    a town of several squares is planned as one place (cityPlan.js, cityLay.js); a park of its own gets a pond where the ground is dry
//   dirt      runs the whole length of a route, from one town or landmark to the next, or not at all (owner, 2026-12-22): a
//             route gets it when enough of it follows real roads; the others are grass trails, and a town's street ends at
//             its last door on their side
//   water     coarse water is tidied before any tile is chosen: no two bodies touching only at a corner, and dry ground for
//             every opening (the fewest cells of water give way, as a causeway would)
//   streams   a narrow stream bends inside its square where no bridge or landmark would fit, and runs under a town it would cut (streams.js)
//   crossings paths cross water only where a bridge fits (plan.js); where none does, the player surfs straight across (owner,
//             2026-12-23), and only where that can't be done either does a little water give way
//   raised    in a rocky square that isn't mostly built up a crossing is marked for a bridge high up between two hills (gorge.js)
//   sea       a body of water that touches a square of plan.ocean, or a landmark that stands at sea, is drawn as sea; every other
//             one as a river or pond. A body with a bridge, or under the Cycling Road, stays a river: Emerald has no bridge over the sea
//   landmarks a square's dungeon entrance or trailhead marker, by kind (overworld/landmarks.json); lakes are the water itself
//   exits     some caves and forests come out again in another square (exits.js), behind a door of their own
//   sheer     the squares of plan.sheer get a sheer cliff (sheer.js) where no town, landmark or sea route has them, and nothing else that rises. Around them no hill
//             or range stands either, only ledges (owner, 2026-12-29: "no regular hill squares should border these")
//   sea       a boundary the plan crosses by sea stays water; its squares get no road there, only ground to land on
//   relief    with plan.elev, each square's rise (the spread of its land's height, highest and lowest tenth left out) and its
//             highest cell: where the hills go first (relief.js). Without it every square counts as level, and hills still stand
//   snow      squares cold enough for it, and the two round them, lie under snow (snow.js)
//   cycling   the squares of plan.cyclingRoad, the Forge's pick, get the Cycling Road's deck (deck.js), as far as it can be built: cyclingStretch
//   beyond    squares past the region's edge that the player sees water in are drawn too ("look": nobody can enter them), and those round rocky squares, for a mountain to run off the edge
//   diagonal  squares that meet at a wet corner are drawn past it, so no border trees stand in the water
'use strict';
const { crossWater, slidePorts } = require('./plan.js');
const { bend, unloop, gorgeRoom } = require('./streams.js');
const { cityPlan } = require('./cityPlan.js');
const { secondExits } = require('./exits.js'), { HILLS } = require('./relief.js');
const { laySnow } = require('./snow.js'), { peaks:PEAKS } = require('../dungeonStyles.json');
const { MIN_SQUARES, straightOf } = require('../../src/forge/cyclingRoad.js');
const Landmark = require('./landmark.js'), SEA = 368;             // General's plain sea
const { kinds:LOOKS, looks:SHAPES } = require('../landmarks.json');
const DOWN = ['pit', ...[LOOKS.cave].flat()];                    // the looks of a cave that goes down; one that goes up is a mountain
const UP = ['mountain', 'volcano'], MARKER = 'roundTrees';
const ALWAYS = { mine:'pit', volcanic:'volcano' };              // owner, 2026-12-23: "mines should always be pits", volcanoes always go up

const WATER = 4, SEEN = 4, CORNER = 3;           // cells: how far past a boundary water counts as seen; how near a corner
const OUT = { E:[1, 0], S:[0, 1], W:[-1, 0], N:[0, -1] }, MATE = { E:'W', W:'E', N:'S', S:'N' };
const DRY = 0.6, BACK = { cave:'mound', 'ice-cave':'mound', volcanic:'lavaCave', 'deep-forest':'woodsGate' };      // land a second door's square needs, and its look
const BUILT_UP = 0.5;                            // a square with more of it built up than this keeps a flat bridge
const ROAD_SHARE = 0.25;                         // share of a route on real roads that makes it a dirt road
const key = (x, y) => `${x},${y}`;

// plan: { per, cw, ch, mass:[...cw*ch], squares:[planRoutes squares], towns:[{ x, y, buildings }] or cities (cityPlan.js) with trees,
//         routes:[{ squares:[{ x, y }] from end to end, roadShare }], landmarks:[{ x, y, kind, cell?, goes? }], ocean:[{ x, y }],
//         elev, terrain, sub: metres and terrain class (0 sea) per sub-cell, sub to a square's side,
//         temp: yearly mean temperature of each square, °C, row by row (the Forge's CHELSA copy; NaN or null where unknown), kmPerSquare,
//         sheer:[{ x, y }] the squares whose real ground is steep enough for a sheer cliff (src/forge/sheerGround.js),
//         cyclingRoad:{ squares:[{ x, y }] } the squares of the region's Cycling Road from end to end, each beside the one before, or null,
//         builtUp, trees: share of each square that is built up, or under trees, row by row (the Forge's WorldCover count) }
// src/forge/squareLand.js reads elev, sub, temp, kmPerSquare, builtUp and sheer from a region the Forge exported
// opts: { keep(q) → bool, seed, secondary, border, bikeShop }
function fromPlan(plan, opts){
  const { per, cw, ch } = plan, cells = Uint8Array.from(plan.mass), notes = [], links = unloop(cells, cw);
  if (links) notes.push(`${links} cells of water between streams side by side are land`);
  const clamp = (v, hi) => v < 0 ? 0 : v >= hi ? hi - 1 : v;
  // region cells, past the plan's own frame too (its edge carries on)
  const extra = new Map(), at = (x, y) => extra.has(key(x, y)) ? extra.get(key(x, y)) : cells[clamp(y, ch)*cw + clamp(x, cw)];
  const set = (x, y, v) => { if (x >= 0 && y >= 0 && x < cw && y < ch) cells[y*cw + x] = v; else extra.set(key(x, y), v); };
  let squares = plan.squares.map(q => ({ ...q, ports:{ ...q.ports } })); const has = new Map(squares.map(q => [key(q.x, q.y), q]));
  for (const t of plan.cities ? cityPlan(plan.cities, landOf(plan, per), per) : plan.towns || []){
    const q = has.get(key(t.x, t.y)); if (q){ q.town = t; continue; }
    const n = { x:t.x, y:t.y, town:t, ports:{}, path:[], trail:[], junction:null, cells:[] }; squares.push(n); has.set(key(t.x, t.y), n);
  }
  for (const q of squares.filter(q => q.town)) for (const [s, [dx, dy]] of Object.entries(OUT)){
    const n = has.get(key(q.x + dx, q.y + dy)); if (!n) continue;
    if (n.town) q.ports[s] = (per/2) | 0; else if (n.ports[MATE[s]] !== undefined) q.ports[s] = n.ports[MATE[s]];
  }
  const shown = {}, nextLook = (k, goes) => { if (ALWAYS[k]) return ALWAYS[k]; if (goes === 'up') return 'mountain'; const all = k === 'cave' && goes ? DOWN : [LOOKS[k]].flat(); if ((SHAPES[all[0]] || {}).sea && !(SHAPES[all[1]] || {}).sea) return all[0]; shown[k] = (shown[k] ?? (k === 'dive-spot' ? opts.seed % all.length : 0) - 1) + 1; return all[shown[k] % all.length]; };       // several looks take turns; which dive spot comes first is up to the seed, for a region may have only one
  for (const l of plan.landmarks || []){
    const q = has.get(key(l.x, l.y)); if (!q || q.town || q.landmark) continue;
    if (LOOKS[l.kind]) q.landmark = { kind:l.kind, look:nextLook(l.kind, l.goes), ...(l.cell === undefined ? {} : { cell:l.cell }) };
    else { notes.push(`square (${l.x}, ${l.y}): no look for a ${l.kind} yet`); continue; }
    const cold = UP.includes(q.landmark.look) ? peakTemp(plan, l.x, l.y, per) : null; if (cold !== null) q.landmark.peakTemp = cold;      // whether its peak has snow (interiors.js)
  }
  if (opts.keep) squares = squares.filter(opts.keep);
  // the largest part joined by openings; an opening onto nothing closes
  const near = (q, s) => { const n = has.get(key(q.x + OUT[s][0], q.y + OUT[s][1])); return n && squares.includes(n) && n.ports[MATE[s]] !== undefined ? n : null; };
  const seen = new Set(); let best = [];
  for (const q of squares) if (!seen.has(q)){ const part = [q]; seen.add(q);
    for (const a of part) for (const s of Object.keys(a.ports)){ const n = near(a, s); if (n && !seen.has(n)){ seen.add(n); part.push(n); } }
    if (part.length > best.length) best = part; }
  if (best.length < squares.length) notes.push(`${squares.length - best.length} squares are not joined to the rest`);
  squares = squares.filter(q => best.includes(q));
  for (const q of squares) for (const s of Object.keys(q.ports)) if (!near(q, s)) delete q.ports[s];
  const real = new Set(squares.map(q => key(q.x, q.y)));
  if (plan.cyclingRoad) cyclingStretch(squares, plan.cyclingRoad, near, notes);

  const wet = (x, y) => at(x, y) === WATER;
  const clear = (x, y) => { let v = 0; for (const [dx, dy] of Object.values(OUT)) if (!wet(x + dx, y + dy)) v = at(x + dx, y + dy); set(x, y, v); };
  // ---- openings: by sea where the route itself runs on water there, else on dry ground
  const given = new Set();                                                  // cells kept dry for an opening
  for (const q of squares) for (const [s, dx, dy] of [['E', 1, 0], ['S', 0, 1]]){
    const t = q.ports[s], o = near(q, s); if (t === undefined || !o) continue;
    const X = k => dx ? q.x*per + per - 1 : q.x*per + k, Y = k => dx ? q.y*per + k : q.y*per + per - 1;
    const zone = k => Array.from({ length:(q.town ? 5 : 3) + (o.town ? 5 : 2) }, (_, i) => i - (q.town ? 4 : 2)).flatMap(d => [k - 1, k].map(j => [X(j) + dx*d, Y(j) + dy*d]));      // what slidePorts asks to be dry; a town's street runs further in
    if (wet(X(t), Y(t)) && wet(X(t) + dx, Y(t) + dy) && [q, o].every(r => r.role === 'sea route')){ delete q.ports[s]; delete o.ports[MATE[s]]; (q.sea = q.sea || []).push(s); (o.sea = o.sea || []).push(MATE[s]); continue; }
    let pick = null, cost = Infinity;
    for (let k = 2; k <= per - 3; k++){ const c = 3*zone(k).filter(([x, y]) => wet(x, y)).length + Math.abs(k - t); if (c < cost){ cost = c; pick = k; } }
    const gone = zone(pick).filter(([x, y]) => wet(x, y)); for (const [x, y] of gone) clear(x, y);
    // under the Cycling Road the bank stays straight: the water gives way along it, as far as there is land behind it
    for (const [x, y] of gone.slice()) for (const [r, out] of [[q, -1], [o, 1]]) if (r.deck && !r.town && Math.floor(x/per) === r.x && Math.floor(y/per) === r.y) for (const way of [-1, 1])
      for (let i = x + dy*way, j = y + dx*way; Math.floor(i/per) === r.x && Math.floor(j/per) === r.y && (wet(i, j) || gone.some(([a, b]) => a === i && b === j)) && !wet(i - dx*out, j - dy*out); i += dy*way, j += dx*way) if (wet(i, j)){ clear(i, j); given.add(key(i, j)); gone.push([i, j]); } for (const [x, y] of zone(pick)) given.add(key(x, y)); q.ports[s] = o.ports[MATE[s]] = pick;
    if (gone.length) notes.push(`squares (${q.x}, ${q.y}) and (${o.x}, ${o.y}): ${gone.length} cells of water give way to the route`);
  }
  // how a door hides in a town without mountains: each kind in turn by the squares' places. Only caves have floors that ask for Rock Smash or Surf
  const tucked = e => (e.from.landmark.kind === 'cave' ? ['townLedge', 'townSmash', 'townSurf'][(e.to.x*7 + e.to.y*3 + e.from.x + e.from.y) % 3] : 'townLedge');
  // ---- second ways out, once it is known which openings are walked
  const dryShare = q => { let n = 0; for (let y = 0; y < per; y++) for (let x = 0; x < per; x++) if (!wet(q.x*per + x, q.y*per + y)) n++; return n/(per*per); };
  for (const e of secondExits(squares, q => Object.keys(q.ports).map(s => near(q, s)).filter(Boolean), (q, from) => !q.deck && (!q.town || (q.town.city === undefined && from.landmark.kind !== 'deep-forest' && !q.town.start && !Object.keys(q.ports).some(s => (near(q, s) || {}).town))) && q.role !== 'sea route' && !q.sea && dryShare(q) >= DRY)){
    // in a town: in a mountain where the land round it is hilly, else over a ledge that only lets the player out (townCave.js)
    e.to.landmark = { kind:e.from.landmark.kind, look:!e.to.town ? BACK[e.from.landmark.kind] : hilly(plan, squares, e.to, per) ? 'townRock' : tucked(e), exitOf:[e.from.x, e.from.y] }; e.from.landmark.exit = [e.to.x, e.to.y];
    if (e.to.town) notes.push(`town (${e.to.x}, ${e.to.y}): the way out ${e.to.landmark.look === 'townRock' ? 'stands in a mountain, for the land round it is hilly' : { townLedge:'is shut in by a ledge, one way only', townSmash:'stands behind a breakable rock', townSurf:'stands behind a pond' }[e.to.landmark.look]}`);
    notes.push(`square (${e.from.x}, ${e.from.y}): its ${e.from.landmark.kind} comes out again in square (${e.to.x}, ${e.to.y}), ${e.walk} squares' walk for ${e.straight} straight across`);
  }
  markSheer(plan, squares, notes);
  markRocky(plan, squares, per, notes);
  if (plan.routes) layDirt(squares, plan.routes, per, near);
  for (const q of squares) if (q.deck && !q.town) Object.assign(q, { path:[], trail:[...new Set([...q.path, ...q.trail])], junction:null, cells:[] });      // no dirt runs under the Cycling Road
  // ---- bodies of water never touch only at a corner: of the four cells there, the one whose change leaves the fewest
  // such corners flips; a cell a route uses never floods
  const keepDry = new Set(squares.flatMap(q => (q.town ? Array.from({ length:per*per }, (_, c) => c) : [...q.path, ...q.trail]).map(c => key(q.x*per + c % per, q.y*per + ((c/per) | 0)))));
  const corner = (x, y) => { const a = wet(x, y), b = wet(x + 1, y); return a === wet(x + 1, y + 1) && b === wet(x, y + 1) && a !== b; };
  const flip = (x, y) => wet(x, y) ? clear(x, y) : set(x, y, WATER);
  const tidy = () => { for (let n = 0; n < 20; n++){ let again = false;
    for (const k of all()){ const [gx, gy] = k.split(',').map(Number);
      for (let y = gy*per - 1; y < gy*per + per; y++) for (let x = gx*per - 1; x < gx*per + per; x++){
        if (!corner(x, y)) continue;
        let pick = null, left = Infinity;
        for (const [X, Y] of [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]]){
          if (!wet(X, Y) && (keepDry.has(key(X, Y)) || given.has(key(X, Y)))) continue;
          const old = at(X, Y); flip(X, Y); let c = 0; for (let j = -1; j <= 0; j++) for (let i = -1; i <= 0; i++) if (corner(X + i, Y + j)) c++; set(X, Y, old);
          if (c < left){ left = c; pick = [X, Y]; }
        }
        flip(...pick); again = true; } }
    if (!again) return; } };
  const beyond = new Set(), all = () => [...real, ...beyond];
  // ---- squares past the edge the player sees water in
  for (const q of squares) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++){
    const gx = q.x + dx, gy = q.y + dy; if (real.has(key(gx, gy)) || beyond.has(key(gx, gy))) continue;
    const lo = (d, g) => d > 0 ? g*per - 2 : d < 0 ? g*per + per - SEEN : g*per - 2, hi = (d, g) => d > 0 ? g*per + SEEN - 1 : d < 0 ? g*per + per + 1 : g*per + per + 1;
    let any = false; for (let y = lo(dy, gy); y <= hi(dy, gy) && !any; y++) for (let x = lo(dx, gx); x <= hi(dx, gx) && !any; x++) any = wet(x, y);
    if (any) beyond.add(key(gx, gy));
  }
  tidy();
  const massOf = (x, y, town) => Array.from({ length:per*per }, (_, c) => { const m = at(x*per + c % per, y*per + ((c/per) | 0)); return town && town.district !== 'park' && m === 1 ? 0 : m; });      // a town's ground is cleared, a park keeps its trees
  // ---- paths, straight over the water by bridge or by Surf; where neither can be, the least water gives way to a strip of ground between
  // the openings, clear of the square's corners as a path has to be (plan.js), and the square is planned again
  const causeway = q => {
    const cell = (s, t) => s === 'E' ? [per - 1, t] : s === 'W' ? [0, t] : s === 'S' ? [t, per - 1] : [t, 0], ends = Object.entries(q.ports).map(([s, t]) => cell(s, t));
    const X0 = q.x*per, Y0 = q.y*per, bare = (x, y) => [[0, 0], [-1, 0], [0, -1], [-1, -1]].filter(([i, j]) => x + i >= 0 && y + j >= 0).map(([i, j]) => [X0 + x + i, Y0 + y + j]);
    let n = 0;
    for (const end of ends.slice(1)){
      const D = new Map([[key(...ends[0]), 0]]), from = new Map(), open = [[0, ends[0]]], done = new Set();
      while (open.length){ open.sort((a, b) => a[0] - b[0]); const [d, [x, y]] = open.shift(); if (done.has(key(x, y))) continue; done.add(key(x, y));
        for (const [dx, dy] of Object.values(OUT)){ const X = x + dx, Y = y + dy, inner = X > 0 && Y > 0 && X < per - 1 && Y < per - 1 && !((X < 2 || X > per - 3) && (Y < 2 || Y > per - 3)); if (!inner && !(X === end[0] && Y === end[1])) continue;
          const nd = d + 1 + 6*bare(X, Y).filter(c => wet(...c)).length; if (nd < (D.get(key(X, Y)) ?? Infinity)){ D.set(key(X, Y), nd); from.set(key(X, Y), [x, y]); open.push([nd, [X, Y]]); } } }
      for (let c = end; c; c = from.get(key(...c))) for (const [x, y] of bare(...c)){ given.add(key(x, y)); if (wet(x, y)){ clear(x, y); n++; } }
    }
    notes.push(`square (${q.x}, ${q.y}): ${n} cells of water give way, no straight way over it`); return n;
  };
  // ---- streams that leave no room for a bridge, a landmark or a town
  { for (const q of squares) q.mass = massOf(q.x, q.y, q.town);
    const at0 = slidePorts(squares, per); let moved = 0;
    squares.forEach((q, i) => { if (q.sea || !q.mass.includes(WATER)) return;
      const l = q.landmark && SHAPES[q.landmark.look], size = l && l.cells && !l.sea ? { w:l.cells[0].length, h:l.cells.length, far:l.secondary ? 2 : 1 } : null, X = q.x*per, Y = q.y*per, dry = c => { let v = 0; for (const [dx, dy] of Object.values(OUT)){ const m = at(X + c % per + dx, Y + ((c/per) | 0) + dy); if (m !== WATER) v = m; } return v; };
      // where a raised bridge may go (owner, 2026-12-24): rocky ground that isn't mostly built up; the land cover rules out nothing else
      if (q.rocky && !q.landmark && !q.town && !((plan.builtUp ? plan.builtUp[q.y*(plan.cw/per) + q.x] : 0) > BUILT_UP)) q.raise = true;
      const b = bend(q, per, at0[i], size, c => given.has(key(X + c % per, Y + ((c/per) | 0))), dry, (opts.seed ^ (q.x*7919 + q.y*104729)) >>> 0, massIn(plan, q, per)); if (!b) return;
      b.mass.forEach((m, c) => { if ((m === WATER) !== (q.mass[c] === WATER)) set(X + c % per, Y + ((c/per) | 0), m); }); moved++; notes.push(`square (${q.x}, ${q.y}): ${b.why}`); });
    // a square the player crosses by sea has little land of its own: where its landmark finds no room, the least water gives way for it
    for (const q of squares){ const l = q.sea && q.landmark && SHAPES[q.landmark.look]; if (!l || !l.cells || l.sea || !q.mass.includes(WATER)) continue;
      const far = l.secondary ? 2 : 1, w = Math.ceil((l.cells[0].length + 2)/4) + 1, h = Math.ceil((l.cells.length + 2)/4) + 1, X = q.x*per, Y = q.y*per; let best = null;
      for (let y = far; y + h <= per - far; y++) for (let x = far; x + w <= per - far; x++){ const under = Array.from({ length:w*h }, (_, c) => [X + x + c % w, Y + y + ((c/w) | 0)]).filter(([a, b]) => wet(a, b)); if (!best || under.length < best.length) best = under; }
      if (!best || !best.length) continue;
      for (const [x, y] of best) clear(x, y); moved++; notes.push(`square (${q.x}, ${q.y}): ${best.length} cells of water give way to its ${q.landmark.kind}`); }
    if (moved) tidy(); }
  for (const q of squares) if (q.town && q.town.pond){
    const [px, py, w, h] = q.town.pond, X = q.x*per, Y = q.y*per; let dry = true;
    for (let y = -2; y < h + 2; y++) for (let x = -2; x < w + 2; x++) if (wet(X + px + x, Y + py + y)) dry = false;
    if (dry) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) set(X + px + x, Y + py + y, WATER); else delete q.town.pond;
  }
  let bad = [], out = [], ports = null;
  for (let round = 0; round < 4; round++){
    bad = []; out = [];
    for (const q of squares) q.mass = massOf(q.x, q.y, q.town);
    ports = slidePorts(squares, per);
    squares.forEach((q, i) => {
      const base = { x:q.x, y:q.y, role:q.town ? 'town' : q.role, ports:ports[i], ...(q.quiet && q.quiet.length ? { quiet:q.quiet } : {}), mass:q.mass.join(''), water:q.mass.map(m => m === WATER ? 1 : 0).join(''), ...(q.sea ? { sea:q.sea } : {}), ...(q.deck ? { deck:q.deck } : {}), ...(q.turn ? { turn:q.turn } : {}), ...(q.landmark ? { landmark:q.landmark } : {}), ...(q.rocky ? { rocky:true } : {}), ...(q.sheer ? { sheer:true } : {}), ...(q.flat ? { flat:true } : {}) };
      if (q.town){ out.push({ ...base, path:[], trail:[], junction:null, crossings:[], town:{ buildings:q.town.buildings, ...(q.town.district ? { district:q.town.district, city:q.town.city, built:q.town.built, ...(q.town.look ? { look:q.town.look } : {}), ...(q.town.pond ? { pond:q.town.pond } : {}) } : {}) } }); return; }
      // a map has room for one tileset beside General, and the bridge is Rustboro's: a marker by it takes a look of General's, and by any other look the player surfs
      // under the Cycling Road, whose tiles are a set of their own, nobody crosses by bridge either
      for (const swim of q.deck ? ['only'] : [false, true, 'only']) try {
        const way = crossWater(q, q.mass, per, ports[i], swim), own = q.landmark && SHAPES[q.landmark.look] || {};
        if (way.crossings.length && q.sheer) continue;
        if (way.crossings.length && own.secondary && own.secondary !== 'rustboro'){ if (own.door) continue; base.landmark = { ...q.landmark, look:MARKER }; }
        out.push({ ...base, ...way, ...(!q.deck ? {} : q.mass.includes(WATER) ? { trail:used(way.trail, ports[i], per) } : { path:[], trail:[], junction:null }) }); return; } catch (e){ if (swim === 'only') bad.push([q, e.message]); }
    });
    if (!bad.length || !bad.some(([q]) => causeway(q))) break;
    tidy();
  }
  for (const q of out) if (q.swim) notes.push(`square (${q.x}, ${q.y}): the way over its water needs Surf (${q.swim.map(g => g.join('')).join(' to ')})`);
  // the solver builds a bridge from hill to hill where both hills fit (gorge.js)
  out.forEach((q, i) => { if (squares[i].raise && !q.deck && gorgeRoom(squares[i], squares[i].mass, per, q.ports)) q.raised = true; });
  for (const q of out) if (q.sea) land(q, per);
  if (plan.elev) for (const q of out) if (!q.town) Object.assign(q, rise(plan, q, per));
  const past = new Set(pastRocky(squares));
  for (const k of new Set([...beyond, ...past])){ const [x, y] = k.split(',').map(Number), m = massOf(x, y, false);
    out.push({ x, y, role:'beyond', look:true, ...(past.has(k) ? { rocky:true } : {}), ports:{}, path:[], trail:[], junction:null, crossings:[], mass:m.join(''), water:m.map(v => v === WATER ? 1 : 0).join('') }); }
  markSea(out, per, plan.ocean || [], notes);
  if (plan.temp){ const w = cw/per, h = ch/per; laySnow(out, (x, y) => plan.temp[clamp(y, h)*w + clamp(x, w)], PEAKS.snowBelow); }
  const { seams, diagonals } = joins(out, per, wet);
  return { fixture:{ format:'poke-region-map-solver-fixture/1', source:opts.source || 'fromPlan', ...(opts.bikeShop ? { bikeShop:true } : {}), N:per*4, per, cell:4, seed:opts.seed, secondary:opts.secondary || 'rustboro', pathWidth:3, trailWidth:2,
    border:opts.border || [[198, 199], [199, 198]], relief:true, squares:out, seams, diagonals }, notes, bad };
}
// A trail without its dead ends: below the Cycling Road the openings move (cyclingPlan.js), and the stretch to an old one would run along the square's edge
function used(trail, ports, per){
  const left = new Set(trail), open = new Set(Object.entries(ports).map(([s, t]) => s === 'E' ? t*per + per - 1 : s === 'W' ? t*per : s === 'S' ? (per - 1)*per + t : t)), next = c => [c % per ? c - 1 : -1, c % per < per - 1 ? c + 1 : -1, c - per, c + per].filter(k => left.has(k));
  for (let again = true; again;){ again = false; for (const c of left) if (!open.has(c) && next(c).length < 2 && left.size > 1){ left.delete(c); again = true; } }
  return [...left];
}
// What cityPlan.js asks of the land
function landOf(plan, per){
  const w = plan.cw/per, share = a => (x, y) => a ? a[y*w + x] : 0; return { built:share(plan.builtUp), trees:share(plan.trees) };
}
// The squares round the rocky ones that aren't in the region: a range runs on into them, so a mountain needn't fit on ground the
// player walks (owner, 2026-12-23: "that's why we have the scenery squares, so that things look right without needing to use up playable space")
const AROUND = [-1, 0, 1].flatMap(dy => [-1, 0, 1].map(dx => [dx, dy])).filter(([x, y]) => x || y);
function pastRocky(squares){
  const real = new Set(squares.map(q => key(q.x, q.y))), out = new Set();
  for (const q of squares) if (q.rocky) for (const [dx, dy] of AROUND) if (!real.has(key(q.x + dx, q.y + dy)) && !squares.some(s => s.sheer && Math.abs(s.x - q.x - dx) < 2 && Math.abs(s.y - q.y - dy) < 2)) out.add(key(q.x + dx, q.y + dy));
  return [...out];
}
// Which squares touch along an edge, and which are to see each other past a corner. wet(x, y): a coarse cell of water
function joins(out, per, wet = () => false){
  const idx = new Map(out.map((q, i) => [key(q.x, q.y), i])), seams = [], diagonals = [];
  out.forEach((q, i) => { for (const [s, dx, dy] of [['E', 1, 0], ['S', 0, 1]]){ const b = idx.get(key(q.x + dx, q.y + dy)); if (b !== undefined) seams.push({ a:i, b, side:s }); } });
  out.forEach((q, i) => { for (const [s, dx] of [['SE', 1], ['SW', -1]]){ const b = idx.get(key(q.x + dx, q.y + 1)); if (b === undefined || (q.look && out[b].look)) continue;
    const cx = (q.x + (dx > 0 ? 1 : 0))*per, cy = (q.y + 1)*per; let any = false;
    for (let y = cy - CORNER; y < cy + CORNER; y++) for (let x = cx - CORNER; x < cx + CORNER; x++) if (wet(x, y)) any = true;
    // where a range may run past a corner they see each other over it too: four rocky squares, or three and up with scenery among them
    const four = [q, out[b], out[idx.get(key(q.x, q.y + 1))], out[idx.get(key(q.x + dx, q.y))]];
    // and in the middle of a city, where the border block's trees would stand
    if (four.every(o => o && o.town && o.town.city !== undefined && o.town.city === q.town?.city)) any = true;
    if (four.every(Boolean) && (four.every(o => o.rocky) || four.some(o => o.rocky && o.look))) any = true;
    if (any) diagonals.push({ a:i, b, side:s }); } });
  return { seams, diagonals };
}
// The yearly mean temperature at a square's highest ground, °C: the climate map's, which holds for the mean height of the few
// kilometres one of its pixels covers, and colder by LAPSE for each kilometre above that. null where the plan has no climate or height
const LAPSE = 6.5, PIXEL = 4.6;                  // °C per km (the standard atmosphere's); km across a pixel of data/chelsa
function peakTemp(plan, x, y, per){
  const w = plan.cw/per, h = plan.ch/per, t = plan.temp && plan.temp[y*w + x]; if (!plan.elev || t === null || !Number.isFinite(t)) return null;
  const { sub } = plan, r = Math.max(0, Math.round((PIXEL/(plan.kmPerSquare || PIXEL) - 1)/2)); let sum = 0, n = 0, top = -Infinity;
  for (let Y = Math.max(0, y - r); Y <= Math.min(h - 1, y + r); Y++) for (let X = Math.max(0, x - r); X <= Math.min(w - 1, x + r); X++)
    for (let c = 0; c < sub*sub; c++){ const i = (Y*sub + ((c/sub) | 0))*w*sub + X*sub + c % sub; if (plan.terrain && plan.terrain[i] === 0) continue;
      sum += plan.elev[i]; n++; if (X === x && Y === y) top = Math.max(top, plan.elev[i]); }
  return Number.isFinite(top) ? Math.round((t - LAPSE*(top - sum/n)/1000)*10)/10 : null;
}
// A square's masses as the plan has them
const massIn = (plan, q, per) => Array.from({ length:per*per }, (_, c) => plan.mass[(q.y*per + ((c/per) | 0))*plan.cw + q.x*per + c % per]);
// How much a square's land rises, in metres, and the coarse cell of its highest ground
function rise(plan, q, per){
  const { sub } = plan, W = (plan.cw/per)*sub, land = [];
  for (let y = 0; y < sub; y++) for (let x = 0; x < sub; x++){ const i = (q.y*sub + y)*W + q.x*sub + x; if (!plan.terrain || plan.terrain[i] !== 0) land.push([plan.elev[i], x, y]); }
  if (land.length < 4) return {};
  land.sort((a, b) => a[0] - b[0]); const at = f => land[Math.round((land.length - 1)*f)], [top, x, y] = at(0.9), mid = v => Math.floor((v + 0.5)*per/sub);
  return { rise:Math.round(top - at(0.1)[0]), high:mid(y)*per + mid(x) };
}
// How steep the land round a square is: the mean rise of it and its neighbours, and whether that is among the top share that gets hills
function steepness(plan, squares, per){
  if (!plan.elev) return () => false;
  const own = new Map(squares.map(q => [q, rise(plan, q, per).rise ?? 0])), area = new Map(squares.map(q => { const near = squares.filter(o => Math.abs(o.x - q.x) < 2 && Math.abs(o.y - q.y) < 2); return [q, near.reduce((n, o) => n + own.get(o), 0)/near.length]; }));
  return q => { const mine = area.get(q); return mine > 0 && squares.filter(o => area.get(o) > mine).length < HILLS*squares.length; };
}
const hilly = (plan, squares, town, per) => steepness(plan, squares, per)(town);
// How much of the Forge's pick is built: its longest stretch without a landmark, a town of several squares or open sea, which no deck
// crosses yet, with land at both ends and three straight squares somewhere in it. In a square it turns in, the deck from west to east leaves by the side turn says. ways: the coarse cell where the way below goes over each seam, for the deck needs room beside it (cyclingPlan.js). Its squares get the deck; less than MIN_SQUARES of them, and the region has no Cycling Road
function cyclingStretch(squares, { squares:road, ways }, near, notes){
  const at = new Map(squares.map(q => [key(q.x, q.y), q])), towards = (p, q) => p.y === q.y ? (q.x > p.x ? 'E' : 'W') : q.y > p.y ? 'S' : 'N', name = q => `(${q.x}, ${q.y})`, parts = [[]], stops = [];
  const why = q => !q ? 'is not in the region' : q.landmark ? 'holds a landmark' : q.town && q.town.city !== undefined ? 'belongs to a city of several squares' : q.sea ? 'is open sea' : null;
  for (const p of road){
    const q = at.get(key(p.x, p.y)), no = why(q), part = parts[parts.length - 1], last = part[part.length - 1];
    if (no){ stops.push(`${name(p)} ${no}`); parts.push([]); } else if (last && near(last, towards(last, q)) !== q){ stops.push(`no way leads from ${name(last)} to ${name(p)}`); parts.push([q]); } else part.push(q);
  }
  const wet = q => q.role === 'sea route'; for (const part of parts){ while (part.length && wet(part[0])) part.shift(); while (part.length && wet(part[part.length - 1])) part.pop(); }
  const best = parts.reduce((a, b) => b.length > a.length ? b : a), ok = best.length >= MIN_SQUARES && straightOf({ squares:best }) >= MIN_SQUARES;
  if (ok) for (const [n, q] of best.entries()){ const sides = [best[n - 1], best[n + 1]].filter(Boolean).map(o => towards(q, o)), up = sides.find(s => 'NS'.includes(s)); q.deck = sides.some(s => 'WE'.includes(s)) ? true : 'down'; if (q.deck === true && up) q.turn = up;
    q.flat = true; if (ways && n < best.length - 1){ const on = towards(q, best[n + 1]); q.ports[on] = best[n + 1].ports[MATE[on]] = ways[n]; } }
  notes.push(`the Cycling Road: ${ok ? `${best.length} of ${road.length} squares, from ${name(best[0])} to ${name(best[best.length - 1])}` : `not built, for none of its stretches has ${MIN_SQUARES} straight squares`}${stops.length ? `; ${stops.join(', ')}` : ''}`);
}
// Squares with a sheer cliff, and the ones round them, which stay without hills
function markSheer(plan, squares, notes){
  const steep = squares.filter(q => (plan.sheer || []).some(s => s.x === q.x && s.y === q.y) && !q.town && !q.landmark && !q.sea && !q.deck && q.role !== 'sea route');
  for (const q of steep){ q.sheer = true; for (const o of squares) if (Math.abs(o.x - q.x) < 2 && Math.abs(o.y - q.y) < 2) o.flat = true; }
  if (steep.length) notes.push(`${steep.map(q => `(${q.x}, ${q.y})`).join(' ')}: ground steep enough for a sheer cliff`);
}
// Squares whose closed ground is a mountain range (range.js) instead of woods. Owner, 2026-12-23: "The whole area between the two entrances
// should seem mountainous, or rocky and terraced": every square from a mountain cave to its door in a mountainy town, and hilly squares that touch another
function markRocky(plan, squares, per, notes){
  const steep = steepness(plan, squares, per), dry = q => q.role !== 'sea route', up = squares.filter(q => dry(q) && steep(q)), rocky = new Set(up.filter(q => up.some(o => Math.abs(o.x - q.x) + Math.abs(o.y - q.y) === 1)));
  for (const a of squares) if (a.landmark && a.landmark.exit && UP.includes(a.landmark.look)){ const [x, y] = a.landmark.exit, b = squares.find(q => q.x === x && q.y === y); if (!b || b.landmark.look !== 'townRock') continue;
    for (const q of squares) if (dry(q) && (q.x - a.x)*(q.x - x) <= 0 && (q.y - a.y)*(q.y - y) <= 0) rocky.add(q); }
  for (const q of rocky) if (q.flat) rocky.delete(q); else q.rocky = true;
  if (rocky.size) notes.push(`${rocky.size} of ${squares.length} squares are rocky`);
}
// Is there open sea for the square's look? Plain sea starts one tile off the shore; banks only ever widen the water.
function roomAtSea(q, per, look = q.landmark.look){
  if (!q.wide) return false;
  const l = SHAPES[look], wet = (x, y) => { const c = v => Math.min(per - 1, Math.max(0, Math.floor(v/4))); return q.wide[c(y)*per + c(x)] === 1; };
  const sea = (x, y) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (!wet(x + i, y + j)) return false; return true; };
  return !Landmark.placeAtSea(q, { N:per*4 }, { w:l.cells[0].length, h:l.cells.length, cells:l.cells.flat().map(id => id === SEA ? null : id) }, id => id >= 512, sea, 0).why;
}
// The cells of each body of water that is sea, as a square's `ocean`, laid out like its `water`.
function markSea(squares, per, ocean, notes){
  const at = new Map(squares.map(q => [key(q.x, q.y), q])), seen = new Set(), atSea = q => q.landmark && (SHAPES[q.landmark.look] || {}).sea;
  const from = squares.filter(q => atSea(q) || ocean.some(o => o.x === q.x && o.y === q.y));
  for (const q0 of from) for (let c0 = 0; c0 < per*per; c0++){
    const X0 = q0.x*per + c0 % per, Y0 = q0.y*per + ((c0/per) | 0); if (q0.water[c0] !== '1' || seen.has(key(X0, Y0))) continue;
    const body = [[X0, Y0]], cells = []; seen.add(key(X0, Y0));
    for (const [X, Y] of body){ const q = at.get(key(Math.floor(X/per), Math.floor(Y/per))); cells.push([q, (Y - q.y*per)*per + X - q.x*per]);
      for (const [dx, dy] of Object.values(OUT)){ const x = X + dx, y = Y + dy, n = at.get(key(Math.floor(x/per), Math.floor(y/per)));
        if (n && !seen.has(key(x, y)) && n.water[(y - n.y*per)*per + x - n.x*per] === '1'){ seen.add(key(x, y)); body.push([x, y]); } } }
    if (cells.some(([q, c]) => (q.crossings || []).some(b => b.cells.includes(c)))){ notes.push(`square (${q0.x}, ${q0.y}): its water has a bridge, so it stays a river`); continue; }
    if (cells.some(([q]) => q.deck)){ notes.push(`square (${q0.x}, ${q0.y}): its water runs under the Cycling Road, so it stays a river`); continue; }
    for (const [q, c] of cells){ q.wide = q.wide || new Uint8Array(per*per); q.wide[c] = 1; }
  }
  for (const q of squares){
    if (atSea(q) && !roomAtSea(q, per)){
      const other = [LOOKS[q.landmark.kind]].flat().find(l => (SHAPES[l].sea ? l !== q.landmark.look && roomAtSea(q, per, l) : true));
      if (other) q.landmark.look = other; else { notes.push(`square (${q.x}, ${q.y}): no open sea wide enough for its ${q.landmark.kind}`); delete q.landmark; }
    }
    if (q.wide){ q.ocean = Array.from(q.wide).join(''); delete q.wide; }
  }
}
// Which openings carry dirt, square by square; then each square's path is what joins those, and the rest is trail.
function layDirt(squares, routes, per, near){
  const at = new Map(squares.map(q => [key(q.x, q.y), q])), dirt = new Map(squares.map(q => [q, new Set()]));
  for (const r of routes) if (r.roadShare >= ROAD_SHARE){
    const steps = r.squares.slice(1).map((b, k) => { const a = r.squares[k], q = at.get(key(a.x, a.y)), s = Object.keys(OUT).find(s => a.x + OUT[s][0] === b.x && a.y + OUT[s][1] === b.y);
      return q && s && q.ports[s] !== undefined && near(q, s) ? [q, s, near(q, s)] : null; });
    if (steps.every(Boolean)) for (const [q, s, o] of steps){ dirt.get(q).add(s); dirt.get(o).add(MATE[s]); }     // the whole way, or not at all
  }
  for (const q of squares) if (q.town) for (const s of Object.keys(q.ports)){ const o = near(q, s); if (o && o.town) dirt.get(q).add(s); }     // a town of two squares is one town
  const cell = (s, t) => s === 'E' ? t*per + per - 1 : s === 'W' ? t*per : s === 'S' ? (per - 1)*per + t : t;
  for (const q of squares){
    const on = dirt.get(q); if (q.town){ q.quiet = Object.keys(q.ports).filter(s => !on.has(s)); continue; }
    const was = [...new Set([...q.path, ...q.trail])]; q.path = [...on].map(s => cell(s, q.ports[s]));
    q.trail = was.filter(c => !q.path.includes(c));
    if (!on.size) q.junction = null;
  }
}
// A sea square's ground: every bank worth landing on gets a trail from its middle to the shore, and one place to land.
const LANDING = 4;                               // cells of land a bank needs for that
function land(q, per){
  const wet = c => q.water[c] === '1', xy = c => [c % per, (c/per) | 0], id = (x, y) => y*per + x, inside = (x, y) => x >= 0 && y >= 0 && x < per && y < per;
  const inner = c => { const [x, y] = xy(c); return x > 0 && y > 0 && x < per - 1 && y < per - 1; };
  const seen = new Set(); q.landings = [];
  for (let c0 = 0; c0 < per*per; c0++){
    if (wet(c0) || seen.has(c0)) continue;
    const bank = [c0]; seen.add(c0);
    for (const c of bank) for (const [dx, dy] of Object.values(OUT)){ const [x, y] = xy(c), n = id(x + dx, y + dy); if (inside(x + dx, y + dy) && !wet(n) && !seen.has(n)){ seen.add(n); bank.push(n); } }
    const inPath = bank.filter(c => q.path.includes(c) || q.trail.includes(c));
    if (bank.length < LANDING && !inPath.length) continue;
    // shores: an inner cell with water on one side; the nearest to the bank's middle (or to its path)
    const mid = inPath.length ? xy(inPath[0]) : [0, 1].map(i => bank.reduce((t, c) => t + xy(c)[i], 0)/bank.length);
    const away = c => Math.abs(xy(c)[0] - mid[0]) + Math.abs(xy(c)[1] - mid[1]);
    const shore = bank.filter(inner).flatMap(c => Object.entries(OUT).filter(([, [dx, dy]]) => wet(id(xy(c)[0] + dx, xy(c)[1] + dy))).map(([side]) => ({ cell:c, side }))).sort((a, b) => away(a.cell) - away(b.cell) || a.cell - b.cell)[0];
    if (!shore) continue;
    const home = inPath.length ? inPath[0] : bank.filter(inner).sort((a, b) => away(a) - away(b) || a - b)[0];
    const from = new Map([[shore.cell, -1]]), todo = [shore.cell];
    for (const c of todo) for (const [dx, dy] of Object.values(OUT)){ const [x, y] = xy(c), n = id(x + dx, y + dy); if (inside(x + dx, y + dy) && (inner(n) || n === home) && bank.includes(n) && !from.has(n)){ from.set(n, c); todo.push(n); } }
    if (!from.has(home)) continue;
    for (let c = home; c !== -1; c = from.get(c)) if (!q.path.includes(c) && !q.trail.includes(c)) q.trail.push(c);
    q.landings.push(shore);
  }
}
module.exports = { fromPlan, pastRocky, joins };
