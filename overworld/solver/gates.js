// O6 gates (overworld-architecture layer 5): independent validators for solver output. They read the O4 knowledge
// base and the engine's movement rules, never the solver's rule set, so a bug in the solver or in
// buildSolverRules.py can't vouch for itself.
//
//   technical (hard)  every metatile id exists in its tileset; every (metatile, collision, elevation) occurs in vanilla
//                     maps (KB cells) or on a metatile this project added (withAdded); every east and south pair inside each map, and every pair across the seam, is
//                     attested in the KB (General context or the square's secondary; across the seam also KB seam
//                     pairs) or approved by the owner (overworld/approvedPairs.json; counted in the report). Zero illegal pairs or the map is rejected.
//   gameplay (hard)   on the joined maps' real collision, elevation and behaviour, every port (free edge or seam)
//                     reaches every other port (ledges one-way, water and walls blocked, elevation as src/event_object_movement.c:
//                     0 and 15 match anything; a mover keeps its elevation on 15). The seam is open only at the agreed
//                     openings: every walkable edge cell on either side faces a walkable cell, and only at openings.
//                     Nobody surfs off the region: water on an edge with no square behind it, or only scenery, is blocked.
//                     Every square edge without a neighbour is closed outside its ports. A square planned from masses
//                     has at least MIN_REACHED of its land, and all of its tall grass, within reach.
//   visual (score)    share of pairs and 2×2 windows also seen in the six grassland routes; reported, not a gate yet.
(function (root){
'use strict';

const NUM_PRIMARY = 512;
const DIRS = { E:[1, 0], S:[0, 1], W:[-1, 0], N:[0, -1] };
const BRIDGE = /^BRIDGE_OVER/;
const JUMP = { JUMP_SOUTH:'S', JUMP_NORTH:'N', JUMP_EAST:'E', JUMP_WEST:'W' };

function kbIndex(kb, sec, approved = null){
  const pairs = { east:new Set(), south:new Set() }, seam = { east:new Set(), south:new Set() };
  for (const ctx of ['general', sec]){
    for (const d of ['east', 'south']){
      for (const [a, b] of (kb.adjacency[ctx] || {})[d] || []) pairs[d].add(a*1024 + b);
      for (const [a, b] of ((kb.seamAdjacency[ctx] || {})[d]) || []) seam[d].add(a*1024 + b);
    }
  }
  // pairs vanilla never shows, let in by the owner on a review sheet (overworld/approvedPairs.json)
  const extra = new Set();
  const own = ['general', sec, (kb.copies || {})[sec]];          // a tileset that copies another's tiles in other colours stands by what holds for that one
  for (const set of approved ? approved.sets : []) if (own.includes(set.secondary))
    for (const d of ['east', 'south']) for (const [a, b] of set[d]){ if (!pairs[d].has(a*1024 + b)) extra.add(`${d}${a}/${b}`); pairs[d].add(a*1024 + b); }
  // as: [metatile, another] may stand wherever that other one may (a boulder in the same water)
  const as = new Map(); for (const set of approved ? approved.sets : []) if (own.includes(set.secondary)) for (const [m, o] of set.as || []) as.set(o, [...(as.get(o) || []), m]);
  if (as.size) for (const d of ['east', 'south']) for (const p of [...pairs[d]]){ const a = (p/1024) | 0, b = p % 1024;
    for (const x of [a, ...(as.get(a) || [])]) for (const y of [b, ...(as.get(b) || [])]) if (!pairs[d].has(x*1024 + y)){ pairs[d].add(x*1024 + y); extra.add(`${d}${x}/${y}`); } }
  const triple = new Set();
  for (const ctx of ['general', sec]) for (const [id, list] of Object.entries(kb.cells[ctx] || {})) for (const [c, e] of list) triple.add(`${id}:${c}:${e}`);
  // and tiles at another height than Emerald's, for a look brought down to the field
  for (const set of approved ? approved.sets : []) if (own.includes(set.secondary)) for (const c of set.cells || []) triple.add(c.join(':'));
  // does this metatile look like somewhere to go? On Emerald's maps it is open (or water to surf on) at least half the time it is seen
  const looksOpen = id => { let open = 0, all = 0; for (const [c, , n] of (kb.cells[id < NUM_PRIMARY ? 'general' : sec] || {})[id] || []){ all += n; if (!c) open += n; } return all > 0 && open*2 >= all; };
  const nSec = kb.tilesets[sec].length;
  const behaviour = id => id < NUM_PRIMARY ? kb.tilesets.general[id].behaviour : kb.tilesets[sec][id - NUM_PRIMARY].behaviour;
  return { pairs, seam, extra, triple, valid:id => id >= 0 && (id < NUM_PRIMARY ? id < kb.tilesets.general.length : id - NUM_PRIMARY < nSec), behaviour, looksOpen };
}

// The O4 knowledge base plus the metatiles this project adds to a tileset (engine/<set>/metatiles.json, one set at a time). Returns a
// new object; the file itself stays vanilla. tools/overworld/addedMetatiles.py does the same in Python.
function withAdded(kb, added){
  if (added.newTileset && kb.tilesets[added.secondary]) throw new Error(`${added.secondary}: Emerald has a tileset of that name`);
  const sec = added.secondary, from = added.copyOf;
  if (from){                                  // the same tileset in other colours, with everything known of it
    if (kb.tilesets[sec]) throw new Error(`${sec}: Emerald has a tileset of that name`);
    const same = o => ({ ...o, [sec]:o[from] }); kb = { ...kb, tilesets:same(kb.tilesets), cells:same(kb.cells), adjacency:same(kb.adjacency), seamAdjacency:same(kb.seamAdjacency), copies:{ ...kb.copies, [sec]:from } };
  }
  const tiles = (added.newTileset ? [] : kb.tilesets[sec]).slice(), cells = { ...kb.cells[sec] };
  for (const m of added.metatiles){
    if (added.replaces){                      // General is full: takes the place of a metatile no map uses
      if (cells[m.id]) throw new Error(`${sec}: metatile ${m.id} stands in a vanilla map`);
      tiles[m.id] = { ...tiles[m.like] }; cells[m.id] = [[m.collision, m.elevation, 0]]; continue;
    }
    if (m.id - NUM_PRIMARY !== tiles.length) throw new Error(`${sec}: metatile ${m.id} does not follow the ${tiles.length} already there`);
    tiles.push({ ...(m.like < NUM_PRIMARY ? kb.tilesets.general[m.like] : tiles[m.like - NUM_PRIMARY]), ...(m.behaviour ? { behaviour:m.behaviour } : {}) }); cells[m.id] = [[m.collision, m.elevation, 0], ...(m.alsoShut ? [[1, 0, 0]] : [])];
  }
  return { ...kb, tilesets:{ ...kb.tilesets, [sec]:tiles }, cells:{ ...kb.cells, [sec]:cells } };
}

const { seenBy, roadsOf } = require('./deck.js'), DayCare = require('./dayCare.js');
const unpack = b => ({ id:b & 0x3ff, coll:(b >> 10) & 3, elev:b >> 12 });

// maps: [{ blocks:[...N*N], w, h, ports:{side:[cell indices on that edge]}, x, y }], seams: [{ a, b, side:'E' | 'S' }]
// (x, y: the square's region position; without them the maps are a row, the O6 pair)
// Squares may use different secondaries (m.sec, else sec). The game draws a neighbour's edge with the current map's
// tiles, so where two squares differ, cells within SEAM_BAND of their seam must be General tiles.
// Water blocked near an edge the region ends on. Emerald blocks pond fill, sea fill and most sea shores this way, so the
// other shores of the same water may be blocked too, there and nowhere else.
const SHUT_BAND = 7;
// rocks standing in water aren't land; the middle and foot of a larger one are any mound's, so those count only on a sea route
const WATER_ROCKS = new Set([336, 337, 344, 345, 370, 371, 372, 373, 374, 378, 380, 381, 382, 386, 388, 152, 153, 154, 160, 162, 168, 170, 189, 197, 205, 227, 228, 229, 230, 231, 396]), ROCK_MIDDLE = new Set([113, 121]);
const shutShore = (K, id, m, x, y) => /WATER|POND/.test(K.behaviour(id)) && Math.min(x, y, m.w - 1 - x, m.h - 1 - y) < SHUT_BAND;
const SEAM_BAND = 8;
// the cells of a map's corner that the square diagonally across may draw
const corner = (m, side) => Array.from({ length:SEAM_BAND*SEAM_BAND }, (_, k) => { const i = k % SEAM_BAND, j = (k/SEAM_BAND) | 0; return (side[0] === 'S' ? m.h - 1 - j : j)*m.w + (side[1] === 'E' ? m.w - 1 - i : i); });
const DECK = 4, LONGER = 1.5;       // the Cycling Road's floor (deck.js), and how much longer the way below it is than the ride
const MIN_REACHED = 0.36;       // share of a square's land: Petalburg Woods, Emerald's densest forest, on foot
// scenery: look-only strips past a free edge, [{ square, side, w, h, blocks }] (sceneryMaps.js). The square's own tileset draws them,
// General tiles only; every tile must block, and every pair, the edge's included, must be attested. Their collision isn't looked up:
// vanilla blocks plain pond water (Mt. Pyre's summit) but not its banks, and nobody can stand there.
function technical(kb, sec, maps, seams, approved = null, scenery = [], diagonals = []){
  const index = new Map(), of = s => { if (!index.has(s)) index.set(s, kbIndex(kb, s, approved)); return index.get(s); };
  const issues = [], used = new Map();
  let pairsChecked = 0;
  const pair = (K, d, a, b) => { if (K.extra.has(`${d}${a}/${b}`)) used.set(`${d} ${a} ${b}`, (used.get(`${d} ${a} ${b}`) || 0) + 1); return K.pairs[d].has(a*1024 + b); };
  maps.forEach((m, mi) => {
    const K = of(m.sec || sec);
    for (let i = 0; i < m.w*m.h; i++){
      const { id, coll, elev } = unpack(m.blocks[i]), x = i % m.w, y = (i/m.w) | 0;
      if (!K.valid(id)) issues.push({ map:mi, x, y, rule:'metatile id not in tileset', id });
      else if (m.look){                                                    // a square past the edge: seen, never entered
        if (coll === 0) issues.push({ map:mi, x, y, rule:'scenery tile the player could enter', id });
        if (id >= NUM_PRIMARY) issues.push({ map:mi, x, y, rule:'secondary tile in a scenery map', id });
      } else if (!K.triple.has(`${id}:${coll}:${elev}`) && !(coll === 1 && elev === 0 && shutShore(K, id, m, x, y))) issues.push({ map:mi, x, y, rule:'collision/elevation never seen on this metatile', id, coll, elev });
      if (x + 1 < m.w){ pairsChecked++; const o = m.blocks[i + 1] & 0x3ff; if (!pair(K, 'east', id, o)) issues.push({ map:mi, x, y, rule:'unattested east pair', pair:[id, o] }); }
      if (y + 1 < m.h){ pairsChecked++; const o = m.blocks[i + m.w] & 0x3ff; if (!pair(K, 'south', id, o)) issues.push({ map:mi, x, y, rule:'unattested south pair', pair:[id, o] }); }
    }
  });
  for (const s of seams){
    const A = maps[s.a], B = maps[s.b], east = s.side !== 'S', n = east ? A.h : A.w, d = east ? 'east' : 'south', K = of(A.sec || sec), KB = of(B.sec || sec);
    const name = `${s.a}${east ? '|' : '/'}${s.b}`;
    for (let k = 0; k < n; k++){
      pairsChecked++;
      const a = A.blocks[east ? k*A.w + A.w - 1 : (A.h - 1)*A.w + k] & 0x3ff, b = B.blocks[east ? k*B.w : k] & 0x3ff;
      if (!pair(K, d, a, b) && !K.seam[d].has(a*1024 + b) && !KB.seam[d].has(a*1024 + b))
        issues.push({ map:name, x:east ? A.w - 1 : k, y:east ? k : A.h - 1, rule:'unattested pair across the seam', pair:[a, b] });
      if ((A.sec || sec) !== (B.sec || sec)) for (let j = 0; j < SEAM_BAND; j++) for (const [m, mi, c] of [[A, s.a, east ? k*A.w + A.w - 1 - j : (A.h - 1 - j)*A.w + k], [B, s.b, east ? k*B.w + j : j*B.w + k]])
        if ((m.blocks[c] & 0x3ff) >= NUM_PRIMARY) issues.push({ map:mi, x:c % m.w, y:(c/m.w) | 0, rule:'secondary tile where a neighbour with another tileset draws it', id:m.blocks[c] & 0x3ff });
    }
  }
  for (const s of diagonals || []) if ((maps[s.a].sec || sec) !== (maps[s.b].sec || sec)) for (const [i, side] of [[s.a, s.side], [s.b, { SE:'NW', SW:'NE' }[s.side]]]) for (const c of corner(maps[i], side))
    if ((maps[i].blocks[c] & 0x3ff) >= NUM_PRIMARY) issues.push({ map:i, x:c % maps[i].w, y:(c/maps[i].w) | 0, rule:'secondary tile where the square across the corner, with another tileset, draws it', id:maps[i].blocks[c] & 0x3ff });
  for (const s of scenery){
    const m = maps[s.square], K = of(m.sec || sec), name = `${s.square}${s.side} scenery`, ew = s.side === 'E' || s.side === 'W';
    const id = (x, y) => s.blocks[y*s.w + x] & 0x3ff, own = (x, y) => m.blocks[y*m.w + x] & 0x3ff;
    const look = (d, x, y, a, b) => { pairsChecked++; if (!pair(K, d, a, b)) issues.push({ map:name, x, y, rule:`unattested ${d} pair`, pair:[a, b] }); };
    if ((ew ? s.h : s.w) !== (ew ? m.h : m.w)) issues.push({ map:name, x:0, y:0, rule:'scenery map as long as its edge' });
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++){
      if (((s.blocks[y*s.w + x] >> 10) & 3) === 0) issues.push({ map:name, x, y, rule:'scenery tile the player could enter', id:id(x, y) });
      if (id(x, y) >= NUM_PRIMARY) issues.push({ map:name, x, y, rule:'secondary tile in a scenery map', id:id(x, y) });
      if (x + 1 < s.w) look('east', x, y, id(x, y), id(x + 1, y));
      if (y + 1 < s.h) look('south', x, y, id(x, y), id(x, y + 1));
    }
    for (let k = 0; k < (ew ? s.h : s.w); k++){
      if (s.side === 'E') look('east', 0, k, own(m.w - 1, k), id(0, k));
      else if (s.side === 'W') look('east', s.w - 1, k, id(s.w - 1, k), own(0, k));
      else if (s.side === 'S') look('south', k, 0, own(k, m.h - 1), id(k, 0));
      else look('south', k, s.h - 1, id(k, s.h - 1), own(k, 0));
    }
  }
  return { pass:!issues.length, pairsChecked, issues, approvedPairsUsed:Object.fromEntries(used) };
}

// The floors behind the landmark doors (interiors.js): Emerald's own pairs and those the owner approved; rock along the whole edge; every
// way and every tile of dry ground reached on foot from every other, over ledges only the way they are jumped, and all open water, the alcoves and a floor's way on (surfWay) by surfing from there.
const planks = b => { const out = []; if ('x' in b) for (let y = b.y0 + 1; y < b.y1; y++) out.push([b.x, y], [b.x + 1, y]); else for (let x = b.x0 + 1; x < b.x1; x++) out.push([x, b.y], [x, b.y + 1]); return out; };
const VIEW = [19, 17], ALIVE = 14;                       // tiles round the player where the engine keeps objects moving, and how many it can besides the player and a follower
function inside(kb, list, approved = null){
  const floors = list.flatMap(l => l.floors.map(f => ({ ...f, sec:f.secondary || l.secondary, of:l }))), beds = list.filter(l => l.seabed).map(l => ({ ...l.seabed, sec:l.seabed.secondary, of:l })), after = floors.filter(f => f.buttons).map(f => { const blocks = f.blocks.slice(); for (const b of f.buttons){ blocks[b.at[1]*f.w + b.at[0]] = PRESSED; blocks[b.hole[1]*f.w + b.hole[0]] = SHUT_HOLE; } blocks[f.w + 13] = SHUT_DOOR; return { ...f, blocks }; }).concat(floors.filter(f => f.switches).map(f => { const blocks = f.blocks.slice(); for (const [c, b] of f.switches.after) blocks[c] = b; return { ...f, blocks }; })),          // barriers as a statue's switch leaves them, holes and buttons as the last button does
    t = technical(kb, 'general', [...floors, ...beds, ...after], [], approved), issues = t.issues.slice(), onFoot = [], falls = [];
  floors.forEach((f, map) => {
    const K = kbIndex(kb, f.sec), cells = f.blocks.map(unpack), at = ([x, y]) => y*f.w + x, start = at(f.ways.out || f.ways.back), stand = c => cells[c].coll === 0, bad = (c, rule) => issues.push({ map, x:c % f.w, y:(c/f.w) | 0, rule });
    cells.forEach((v, c) => { const x = c % f.w, y = (c/f.w) | 0; if (v.coll === 0 && !f.stairs && (x === 0 || y === 0 || x === f.w - 1 || y === f.h - 1)) bad(c, 'open tile on the edge of a floor'); });
    const through = new Map(); for (const d of f.doors || []) through.set(at(d.from), [...(through.get(at(d.from)) || []), at(d.to)]);          // doors between parts of the same map
    const walk = shut => { const seen = new Set([`${start}:${cells[start].elev}`]), todo = [[start, cells[start].elev]], got = new Set([start]), into = new Map(), jumped = new Set();
      const go = (from, n, u) => { const k = `${n}:${u}`; if (!into.has(k)) into.set(k, []); into.get(k).push(from); if (!seen.has(k)){ seen.add(k); got.add(n); todo.push([n, u]); } };
    for (const [c, e] of todo){ for (const to of through.get(c) || []) go(`${c}:${e}`, to, cells[to].elev); for (const [d, n] of [['N', c - f.w], ['S', c + f.w], ['W', c % f.w ? c - 1 : -1], ['E', (c + 1) % f.w ? c + 1 : -1]]){          // never round the floor's edge into the next row
      const v = cells[n];
      if (v && JUMP[K.behaviour(v.id)] === d){ if (shut.has(2*n - c)) continue; const to = 2*n - c, t = cells[to]; jumped.add(n); if (!t || t.coll || t.elev !== e || JUMP[K.behaviour(t.id)]) bad(n, 'a ledge with nowhere to land'); else go(`${c}:${e}`, to, t.elev); continue; }
      if (!v || v.coll || shut.has(n) || (e && v.elev && v.elev !== 15 && v.elev !== e)) continue;
      if ((d === 'S' && K.behaviour(cells[n].id) === 'IMPASSABLE_NORTH') || (d === 'N' && K.behaviour(cells[c].id) === 'IMPASSABLE_NORTH')) continue;
      let to = n; if (K.behaviour(v.id) === 'ICE') for (const s = n - c; ; to += s){          // slick ice: on until something stops the player, or ground that isn't ice
        got.add(to); const u = cells[to + s]; if (K.behaviour(cells[to].id) !== 'ICE' || !u || u.coll || shut.has(to + s) || JUMP[K.behaviour(u.id)] || (u.elev && u.elev !== 15 && u.elev !== v.elev)) break; }
      go(`${c}:${e}`, to, v.elev === 15 ? e : cells[to].elev);          // 15: a bridge, passed at either height
    } }
    return { seen, got, into, jumped }; };
    if (f.switches){ switched(f, cells, K, bad); return; }
    if (f.puzzle){ tricked(f, cells, K, bad); return; }
    const { seen, got, into, jumped } = walk(new Set()); onFoot[map] = got;
    // cracked ground, which gives way at the first step: everything else is reached without it; the fall is looked at below
    const weak = cells.flatMap((v, c) => (/^CRACKED_FLOOR/.test(K.behaviour(v.id)) ? [c] : [])), told = new Set((f.cracks || []).map(at)); if (weak.length !== told.size || weak.some(c => !told.has(c))) bad(start, 'cracked ground that is not listed');
    if (weak.length){ const dry = walk(told).got; for (const c of got) if (!dry.has(c) && !told.has(c)) bad(c, 'ground only cracked ground leads to'); const k = f.of.floors.findIndex(o => o.name === f.name) + (f.of.goes === 'up' ? -1 : 1); falls.push({ map, thin:weak, w:f.w, below:floors.findIndex(o => o.of === f.of && f.of.floors[k] && o.name === f.of.floors[k].name) }); }
    // a door leads somewhere the way it looks, and back again; nothing looks like one and is none
    if (f.doors){ const ways = new Set([...f.doors.map(d => at(d.at)), ...Object.values(f.ways).map(at), ...Object.entries(f.gates || {}).map(([way]) => at(f.ways[way]) + 1)]);
      for (const d of f.doors){ const a = at(d.at), c = at(d.from), b = K.behaviour(cells[a].id); if (d.key === 'U' ? !/_DOOR$/.test(b) || c !== a + f.w : b !== 'SOUTH_ARROW_WARP' || c !== a) bad(a, 'a door that is none'); if (!stand(c) || cells[c].elev !== 3 || !stand(at(d.to)) || !f.doors.some(q => at(q.from) === at(d.to) && [0, d.key === 'D' ? -1 : 0].some(i => at(q.to) === c + i))) bad(a, 'a door nobody comes back through'); }
      const said = new Set((f.locked || []).map(at)); cells.forEach((v, c) => { if (!ways.has(c) && (/_DOOR$/.test(K.behaviour(v.id)) || (stand(c) && /_ARROW_WARP$/.test(K.behaviour(v.id))))) bad(c, 'a door that leads nowhere'); });
      for (const c of said) if (stand(c) || ![c - f.w, c + f.w].some(n => got.has(n))) bad(c, 'a locked door nobody can try'); }
    // ice that breaks: only in a dead end, whose far end is reached without a step on cracked ice; the fall is looked at below
    const thin = cells.flatMap((v, c) => (/^(THIN|CRACKED)_ICE$/.test(K.behaviour(v.id)) ? [c] : [])), listed = new Set((f.thinIce ? f.thinIce.ice : []).map(at));
    if (thin.length !== listed.size || thin.some(c => !listed.has(c))) bad(start, 'thin ice that is not listed');
    if (thin.length && f.thinIce){ const goal = at([f.thinIce.x, f.thinIce.y]), dry = walk(new Set(thin)).got; for (const c of got) if (!dry.has(c) && !listed.has(c) && c !== goal) bad(c, 'ground only thin ice leads to');
      const way = f.thinIce.way.map(at); if (new Set(way).size !== way.length || !way.includes(goal) || way.some((c, i) => (c !== goal && K.behaviour(cells[c].id) !== 'THIN_ICE') || (i && ![1, f.w].includes(Math.abs(c - way[i - 1])))) || [way[0], way[way.length - 1]].some(c => ![1, -1, f.w, -f.w].some(d => dry.has(c + d)))) bad(goal, 'no way over the thin ice and back'); const k = f.of.floors.findIndex(o => o.name === f.name) + (f.of.goes === 'up' ? -1 : 1); falls.push({ map, thin, w:f.w, below:floors.findIndex(o => o.of === f.of && f.of.floors[k] && o.name === f.of.floors[k].name) }); }
    // no ledge leads where there is no way back, and none is out of reach
    const noReturn = ({ seen, into }) => { const first = `${start}:${cells[start].elev}`, home = new Set([first]), back = [first]; for (const k of back) for (const p of into.get(k) || []) if (!home.has(p)){ home.add(p); back.push(p); }
      for (const k of seen) if (!home.has(k)) bad(+k.split(':')[0], 'no way back from here'); };
    noReturn({ seen, into });
    if (f.objects){            // none in the way, but for rocks right across it that are said to be (way): with all others standing, only the nooks they shut off are out of reach, and each is found
      const barred = f.objects.filter(o => o.way); if (barred.length && walk(new Set(barred.map(o => at([o.x, o.y])))).got.has(at(f.ways.exit || f.ways.on || f.ways.end))) bad(at(f.ways.exit || f.ways.on || f.ways.end), 'rocks across the way on that can be walked round');
      const shut = new Set(f.objects.filter(o => !o.way).map(o => at([o.x, o.y]))), left = walk(shut), nook = new Set(); noReturn(left);
      for (const o of f.objects){ const c = at([o.x, o.y]), v = cells[c]; if (v.coll || v.elev !== 3 || K.behaviour(v.id) !== 'CAVE' || Object.values(f.ways).some(p => Math.abs(p[0] - o.x) + Math.abs(p[1] - o.y) < 2)) bad(c, `a ${o.kind} where none can stand`);
        for (const p of f.objects) if (f.objects.filter(q => q.x >= o.x && q.x < o.x + VIEW[0] && q.y >= p.y && q.y < p.y + VIEW[1]).length > ALIVE) bad(c, 'more rocks and boulders in view than the engine moves'); }
      if (f.objects.filter(o => o.kind === 'rock').length > 15) bad(start, 'more rocks than there are flags for');
      for (const n of f.nooks || []){ const q = [at([n.x, n.y])]; if (left.got.has(q[0]) || shut.has(q[0]) || !got.has(q[0])) bad(q[0], 'a nook that is not shut off'); for (const c of q) if (!nook.has(c)){ nook.add(c); for (const d of [-1, 1, -f.w, f.w]) for (const e of cells[c + d] && JUMP[K.behaviour(cells[c + d].id)] ? [c + 2*d] : [c + d]) if (cells[e] && !left.got.has(e) && got.has(e)) q.push(e); } }
      for (const c of got) if (!left.got.has(c) && !shut.has(c) && !nook.has(c)) bad(c, 'ground shut off by a rock or a boulder');
      for (const [way, p] of Object.entries(f.ways)) if (got.has(at(p)) && !left.got.has(at(p))) bad(at(p), `the way ${way} is shut off by a rock or a boulder`);
    }
    cells.forEach((v, c) => { if (JUMP[K.behaviour(v.id)] && !jumped.has(c)) bad(c, 'a ledge nobody can jump'); });
    const wet = c => cells[c] && stand(c) && cells[c].elev === 1 && /WATER|POND/.test(K.behaviour(cells[c].id)), within = (c, [x0, y0, x1, y1]) => c % f.w >= x0 && c % f.w <= x1 && ((c/f.w) | 0) >= y0 && ((c/f.w) | 0) <= y1, alcove = c => (f.lakes || []).some(l => (l.alcove && within(c, l.alcove)) || (l.more || []).some(b => within(c, b))) || !!(f.dive && within(c, f.dive.chamber));
    cells.forEach((v, c) => { if (stand(c) && !wet(c) && got.has(c) === alcove(c)) if (K.behaviour(v.id) !== 'ICE') bad(c, alcove(c) ? 'an alcove that needs no Surf' : 'open tile nobody can reach'); });
    const afloat = new Set([...seen].filter(k => k.endsWith(':3')).map(k => +k.split(':')[0]));
    const surf = () => { for (const c of afloat) for (const n of [c - f.w, c + f.w, c % f.w ? c - 1 : -1, (c + 1) % f.w ? c + 1 : -1]) if (!afloat.has(n) && (wet(n) || (cells[n] && stand(n) && cells[n].elev === 3))) afloat.add(n); }; surf();
    const bed = f.of.seabed && f.of.floors[f.of.seabed.floor].name === f.name ? f.of.seabed : null; if (!!bed !== !!f.dive) bad(start, 'a pool to dive in without its seabed, or a seabed without its pool');
    if (bed && f.dive){          // down through one pool, along the seabed, up through the other: the chamber has no other way in, and a diver comes up nowhere but in the pools
      if (bed.w !== f.w || bed.h !== f.h) bad(start, 'a seabed of another size than its floor');
      const B = kbIndex(kb, bed.secondary), under = bed.blocks.map(unpack), pool = c => within(c, f.dive.from) || within(c, f.dive.to), first = [...afloat].find(c => within(c, f.dive.from)), swum = new Set(first === undefined ? [] : [first]);
      if ([...afloat].some(c => within(c, f.dive.chamber))) bad(start, 'a hidden chamber that needs no dive');
      for (const c of swum) for (const n of [c - f.w, c + f.w, c - 1, c + 1]) if (under[n] && !under[n].coll) swum.add(n);
      under.forEach((v, c) => { const x = c % f.w, y = (c/f.w) | 0; if (v.coll) return; if (x === 0 || y === 0 || x === f.w - 1 || y === f.h - 1) bad(c, 'open seabed on the edge'); if (!swum.has(c)) bad(c, 'seabed nobody can reach'); if (!/NO_SURFACING/.test(B.behaviour(v.id)) !== pool(c)) bad(c, 'a diver comes up where there is no pool, or not where there is one'); });
      cells.forEach((v, c) => { if (stand(c) && /DEEP_WATER/.test(K.behaviour(v.id)) !== pool(c)) bad(c, 'deep water with no seabed below it, or none where there is one'); if (pool(c) && under[c].coll) bad(c, 'a dive into rock'); });
      for (const c of swum) if (within(c, f.dive.to)) afloat.add(c); surf();
    }
    cells.forEach((v, c) => { if ((wet(c) || (alcove(c) && stand(c))) && !afloat.has(c)) bad(c, 'nobody can surf here'); });
    // a dungeon with two doors leads the way they lie outdoors, on every floor
    if (f.of.heading && !f.outdoor){ const a = f.ways.out || f.ways.back, b = f.ways.exit || f.ways.on, v = [b[0] - a[0], b[1] - a[1]], u = f.of.heading; if ((v[0]*u[0] + v[1]*u[1])/Math.hypot(...v)/Math.hypot(...u) < 0.7) bad(at(b), 'a floor that leads away from its second door'); }
    for (const l of f.lakes || []) if (!wet(at([l.x, l.y])) || !seen.has(`${at(l.from)}:3`)) bad(at([l.x, l.y]), 'a lake nobody steps onto from its shore');
    for (const b of f.bridges || []) for (const [x, y] of planks(b)) for (const e of [3, 4]) if (!seen.has(`${at([x, y])}:${e}`)) bad(at([x, y]), `a bridge nobody walks ${e === 3 ? 'under' : 'over'}`);
    for (const [way, p] of Object.entries(f.ways)){ const swum = f.surfWay && (way === 'on' || way === 'end'); if (swum ? !alcove(at(p)) || !afloat.has(at(p)) : !got.has(at(p))) bad(at(p), `the way ${way} can't be reached`);
      const b = K.behaviour(cells[at(p)].id), gate = (f.gates || {})[way], want = (f.sides || {})[way] === 'arrow' ? 'EAST_ARROW_WARP' : gate ? { N:'NORTH_ARROW_WARP', S:'SOUTH_ARROW_WARP' }[gate] : way === 'out' || way === 'exit' ? 'SOUTH_ARROW_WARP' : way === 'end' ? null : f.outdoor || f.stairs ? 'NON_ANIMATED_DOOR' : 'LADDER'; if (want && b !== want) bad(at(p), `the way ${way} is no ${want}`); if (gate && (K.behaviour(cells[at(p) + 1].id) !== want || !got.has(at(p) + 1))) bad(at(p) + 1, `half of the way ${way} is shut`); }
  });
  for (const { map, thin, w, below } of falls){ const f = floors[below], K = f && kbIndex(kb, f.sec); for (const c of thin){ const x = c % w, y = (c/w) | 0, n = f && x < f.w ? y*f.w + x : -1, v = n >= 0 && f.blocks[n] !== undefined ? unpack(f.blocks[n]) : null; if (!v || v.coll || v.elev !== 3 || K.behaviour(v.id) !== 'CAVE' || !onFoot[below].has(n) || Object.values(f.ways).some(p => p[0] === x && p[1] === y)) issues.push({ map, x, y, rule:'a fall with no open ground below' }); } }
  for (const l of list) if (l.needs && !l.floors.some(f => (l.needs === 'smash' ? (f.objects || []).some(o => o.way) : f.surfWay))) issues.push({ rule:`a door behind ${l.needs} and no floor that asks for it` });
  return { pass:!issues.length, floors:floors.length, pairsChecked:t.pairsChecked, issues, approvedPairsUsed:t.approvedPairsUsed };
}

// A room of a trick house (trick.js), played by the keys: from the mat to the scroll, by it to the door, and from anywhere, however few buttons are pressed, on
// to both; with the door open (all holes are shut then) back to the mat too. Nobody gets by the holes without their buttons.
const PRESSED = 601 | (3 << 12), SHUT_HOLE = 618, SHUT_DOOR = 631 | (1 << 10) | (3 << 12);
function tricked(f, cells, K, bad){
  const w = f.w, at = ([x, y]) => y*w + x, door = at(f.ways.on), start = at(f.ways.out || f.ways.back), scroll = at(f.scroll), button = new Map((f.buttons || []).map((b, k) => [at(b.at), k])), hole = new Map((f.buttons || []).map((b, k) => [at(b.hole), k])), pad = new Map((f.pads || []).flatMap(([a, b]) => [[at(a), at(b)], [at(b), at(a)]]));
  const all = (1 << hole.size) - 1, slick = c => /PUZZLE_8_FLOOR/.test(K.behaviour(cells[c].id)), open = (c, m) => cells[c] && c !== (f.reward ? at(f.reward) : -1) && (hole.has(c) ? m >> hole.get(c) & 1 : !cells[c].coll), slid = new Set();
  const next = ([c, m]) => [1, -1, w, -w].flatMap(d => { const go = q => { const n = q + d; return n >= 0 && n < cells.length && (Math.abs(d) > 1 || ((n/w) | 0) === ((q/w) | 0)) && open(n, m) ? n : null; }; let n = go(c); if (n === null || n === door) return []; while (slick(n)){ slid.add(n); const o = go(n); if (o === null || o === door) break; n = o; } if (pad.has(n)){ slid.add(n); n = pad.get(n); } return [[n, button.has(n) ? m | (1 << button.get(n)) : m]]; });
  const reach = (c, m) => { const seen = new Map([[c*64 + m, [c, m]]]), into = new Map(); for (const [k, s] of seen) for (const n of next(s)){ const o = n[0]*64 + n[1]; if (!into.has(o)) into.set(o, []); into.get(o).push(k); if (!seen.has(o)) seen.set(o, n); } return { seen, into }; };
  const home = ({ seen, into }, goal, rule) => { const got = new Set([...seen].filter(([, s]) => goal(s[0])).map(([k]) => k)); for (const k of got) for (const p of into.get(k) || []) got.add(p); for (const [k, s] of seen) if (!got.has(k)) bad(s[0], rule); }, byScroll = c => [1, -1, w, -w].some(d => c + d === scroll);
  const first = reach(start, 0), later = reach(door + w, all); home(first, byScroll, 'no way to the scroll from here'); home(first, c => c === door + w, 'no way to the door from here'); home(later, c => c === start, 'no way back out from here');
  if (hole.size && [...first.seen.values()].some(([c, m]) => c === door + w && m !== all)) bad(door, 'a door that needs no buttons');
  const stood = new Set([...first.seen.values(), ...later.seen.values()].map(([c]) => c)); cells.forEach((v, c) => { if (!v.coll && c !== door && c !== start + 1 && !stood.has(c) && !slid.has(c) && !slick(c) && c !== (f.reward ? at(f.reward) : -1)) bad(c, 'open tile nobody can reach'); if (/GYM_WARP/.test(K.behaviour(v.id)) !== pad.has(c)) bad(c, 'a warp pad that leads nowhere, or a warp with no pad'); });
  for (const [, c] of Object.entries(f.buttons || []).flatMap(([, b]) => [[0, at(b.hole)]])) if (!cells[c].coll) bad(c, 'a hole the player walks over');
  if (f.reward && ![1, -1, w, -w].some(d => stood.has(at(f.reward) + d))) bad(at(f.reward), 'a reward out of reach'); if (!cells[scroll].coll) bad(scroll, 'a scroll the player walks over');
  if (K.behaviour(cells[door].id) !== 'NON_ANIMATED_DOOR' || K.behaviour(cells[start].id) !== 'SOUTH_ARROW_WARP' || K.behaviour(cells[start + 1].id) !== 'SOUTH_ARROW_WARP') bad(door, 'no door, or no mat');
}

// What lies under the dive spots (diveSpot.js): the diver gets from the square's deep water along the seabed to the reward and back, comes up nowhere but
// where there is water above, and nobody gets to the reward without a dive.
function dives(kb, list, squares, approved = null){
  const rooms = list.flatMap(d => [d.seabed, ...(d.passage ? [d.passage, ...d.rooms] : [])].map(f => ({ ...f, sec:f.secondary, of:d }))), t = technical(kb, 'general', rooms, [], approved), issues = t.issues.slice();
  const flood = (cells, w, from, pass) => { const seen = new Set(from); for (const c of seen) for (const n of [c - w, c + w, c % w ? c - 1 : -1, (c + 1) % w ? c + 1 : -1]) if (cells[n] && !seen.has(n) && pass(cells[n], cells[c])) seen.add(n); return seen; }, dry = v => !v.coll;
  for (const d of list){
    const q = squares[d.square], w = q.w || 36, top = q.blocks.map(unpack), T = kbIndex(kb, q.secondary || 'petalburg'), B = kbIndex(kb, d.seabed.secondary), bed = d.seabed.blocks.map(unpack), at = ([x, y], W = w) => y*W + x, bad = (rule, room = 'Seabed') => issues.push({ square:d.square, room, rule });
    const deep = c => !top[c].coll && /DEEP_WATER/.test(T.behaviour(top[c].id)), within = (c, [x0, y0, x1, y1]) => c % w >= x0 && c % w <= x1 && ((c/w) | 0) >= y0 && ((c/w) | 0) <= y1, light = c => !bed[c].coll && !/NO_SURFACING/.test(B.behaviour(bed[c].id)) && !/DOOR/.test(B.behaviour(bed[c].id));
    if (d.seabed.w !== w || d.seabed.h*w !== top.length){ bad('a seabed of another size than its square'); continue; }
    const door = q.landmark.door, swum = flood(bed, w, [at(door)], dry); bed.forEach((v, c) => { if (v.coll) return; const x = c % w, y = (c/w) | 0; if (!x || !y || x === w - 1 || y === d.seabed.h - 1) bad('open seabed on the edge'); if (!swum.has(c)) bad('seabed nobody can reach');
      if (light(c) && !(within(c, d.seabed.from) || (d.seabed.to && within(c, d.seabed.to)))) bad('a diver comes up where there is no pool'); if (light(c) && (top[c].coll || !/WATER/.test(T.behaviour(top[c].id)))) bad('a diver comes up on land'); });
    top.forEach((v, c) => { if (deep(c) && !light(c)) bad('a dive into rock or to where nobody can come up again'); });
    // on the square: afloat or wading, from the edge of the map to the deep water, and never into a cove
    const wade = v => !v.coll && !JUMP[T.behaviour(v.id)], out = flood(top, w, [at(door)], wade);
    if (d.look === 'cove'){ const up = q.landmark.up, pocket = flood(top, w, [at(up)], wade), prize = at(d.reward);
      if (out.has(at(up)) || [...pocket].some(c => { const x = c % w, y = (c/w) | 0; return !x || !y || x === w - 1 || y === d.seabed.h - 1; })) bad('a cove that needs no dive', 'square'); if (!pocket.has(prize) || top[prize].elev !== 3) bad('a reward out of reach', 'square'); if (!swum.has(at(up)) || !light(at(up))) bad('no way up into the cove'); continue; }
    const P = d.passage, [out1, in1] = d.rooms, mouth = at(d.seabed.mouth), pc = P.blocks.map(unpack), pt = kbIndex(kb, P.secondary), way = flood(pc, P.w, [at(P.back, P.w)], dry);
    if (!swum.has(mouth) || B.behaviour(bed[mouth].id) !== 'NON_ANIMATED_DOOR' || pt.behaviour(pc[at(P.back, P.w)].id) !== 'WATER_SOUTH_ARROW_WARP' || !way.has(at(P.up, P.w)) || /NO_SURFACING/.test(pt.behaviour(pc[at(P.up, P.w)].id))) bad('no way through the cave mouth', P.name);
    for (const [f, start, goal] of [[out1, out1.up, out1.ways.on], [in1, in1.ways.back, in1.reward]]){ const cells = f.blocks.map(unpack), K = kbIndex(kb, f.secondary), got = flood(cells, f.w, [at(start, f.w)], (v, u) => !v.coll && (!v.elev || !u.elev || v.elev === u.elev || v.elev + u.elev === 4)), goalAt = at(goal, f.w);
      if (!got.has(goalAt)) bad('the way on is shut', f.name); cells.forEach((v, c) => { if (!v.coll && !got.has(c)) bad('open tile nobody can reach', f.name); if (!v.coll && /DEEP_WATER/.test(K.behaviour(v.id)) !== !!(f.pool && c % f.w >= f.pool[0] && c % f.w <= f.pool[2] && ((c/f.w) | 0) >= f.pool[1] && ((c/f.w) | 0) <= f.pool[3])) bad('deep water that is not the pool', f.name); }); }
    const beh = (f, p) => kbIndex(kb, f.secondary).behaviour(unpack(f.blocks[at(p, f.w)]).id); if (beh(out1, out1.ways.on) !== 'NON_ANIMATED_DOOR' || beh(in1, in1.ways.back) !== 'SOUTH_ARROW_WARP') bad('no door between the rooms', out1.name);
  }
  return { pass:!issues.length, rooms:rooms.length, pairsChecked:t.pairsChecked, issues };
}

// A floor with barriers that statues or floor buttons switch: found either way round (the switch is one for all floors, and stays), from either end, every tile is reached and left again, and the way on asks for a press.
function switched(f, cells, K, bad){
  const w = f.w, after = f.blocks.slice(); for (const [c, b] of f.switches.after) after[c] = b; const ways = Object.entries(f.ways).map(([way, [x, y]]) => [way, y*w + x]), first = ways[0][1];
  const maps = [cells, after.map(unpack)], n = cells.length, open = (c, s) => maps[s][c] && !maps[s][c].coll, statue = new Set((f.switches.statues || []).map(({ x, y }) => y*w + x)), button = new Map((f.switches.buttons || []).map(({ x, y, sets }) => [y*w + x, sets]));
  const next = k => { const c = k % n, s = (k/n) | 0, out = []; for (const d of [c % w ? -1 : w, (c + 1) % w ? 1 : w, -w, w]){ if (open(c + d, s)) out.push(c + d + (button.get(c + d) ?? s)*n); if (statue.has(c + d)) out.push(c + (1 - s)*n); } return out; };
  const reach = (starts, near) => { const seen = new Set(starts), todo = [...starts]; for (const k of todo) for (const q of near(k)) if (!seen.has(q)){ seen.add(q); todo.push(q); } return seen; };
  const back = new Map(); for (let k = 0; k < 2*n; k++) if (open(k % n, (k/n) | 0)) for (const q of next(k)){ if (!back.has(q)) back.set(q, []); back.get(q).push(k); }
  for (const c of statue){ if (!maps[0][c].coll || !maps[1][c].coll) bad(c, 'a statue the player walks into'); if (![-1, 1, -w, w].some(d => open(c + d, 0) && open(c + d, 1))) bad(c, 'a statue nobody can press'); for (const d of [-1, 1, -w, w]) if (open(c + d, 0) !== open(c + d, 1)) bad(c, 'a barrier that shuts on whoever presses the statue'); }
  for (const [c, sets] of button){ if (!open(c, 0) || !open(c, 1)) bad(c, 'a button nobody can step on'); if (maps[0][c].id === maps[1][c].id) bad(c, 'a button that never looks pressed'); if (![0, 1].includes(sets)) bad(c, 'a button that sets nothing'); for (const d of [-1, 1, -w, w]) if (open(c + d, 0) !== open(c + d, 1)) bad(c, 'a barrier beside a button'); }
  if (!f.switches.after.some(([c]) => cells[c].coll && !maps[1][c].coll) || !f.switches.after.some(([c]) => !cells[c].coll && maps[1][c].coll)) bad(first, 'a switch that does not both open and shut');
  const every = new Set(cells.flatMap((v, c) => (open(c, 0) || open(c, 1) ? [c] : [])));
  for (const [way, c] of ways) for (const s of [0, 1]){ const got = reach([c + s*n], next), on = new Set([...got].map(k => k % n)), home = reach([c, c + n], k => back.get(k) || []);
    for (const q of every) if (!on.has(q)) bad(q, `open tile nobody can reach from the way ${way}`);
    for (const k of got) if (!home.has(k)) bad(k % n, `no way back to the way ${way}`); }
  for (const [way, c] of ways) for (const [other, d] of ways) if (way < other) for (const s of [0, 1]) for (const [a, b] of [[c, d], [d, c]]) if (reach([a + s*n], k => next(k).filter(q => q >= n === k >= n)).has(b + s*n)) bad(b, `the way from ${way} to ${other} needs no switch`);
  for (const [way, c] of ways){ const b = K.behaviour(cells[c].id), want = way === 'out' && !f.stairsOut ? 'SOUTH_ARROW_WARP' : way === 'end' ? null : f.sides ? SIDEWAYS[f.sides[way]] : 'NON_ANIMATED_DOOR'; if (want && b !== want) bad(c, `the way ${way} is no ${want}`); }
}
const SIDEWAYS = { E:'UP_RIGHT_STAIR_WARP', W:'DOWN_LEFT_STAIR_WARP' };

// one of a sheer cliff's own tiles, or General's rock within its frame
const CLIFF_ROCK = new Set([104, 105, 106, 113, 124]);
const cliffTile = (m, i) => { const x = i % m.w, y = (i/m.w) | 0, s = m.sheer, id = m.blocks[i] & 0x3ff; return x >= s.x && y >= s.y && x < s.x + s.w && y < s.y + s.h && (id >= NUM_PRIMARY || CLIFF_ROCK.has(id)); };
// hills: how many squares must have a hill the player can climb (relief.js least)
function gameplay(kb, sec, maps, seams, hills = 0){
  const index = new Map(), of = s => { if (!index.has(s)) index.set(s, kbIndex(kb, s)); return index.get(s); }, issues = [];
  // lay the maps out in one world grid by their region position (x, y); without positions, a row (the O6 pair)
  const N = maps[0].w, H0 = maps[0].h;
  if (maps.some(m => m.w !== N || m.h !== H0)) throw new Error('gates: every square must have the same size');
  const pos = maps.map((m, i) => m.x === undefined ? [i, 0] : [m.x, m.y]);
  const minX = Math.min(...pos.map(p => p[0])), minY = Math.min(...pos.map(p => p[1]));
  const W = (Math.max(...pos.map(p => p[0])) - minX + 1)*N, H = (Math.max(...pos.map(p => p[1])) - minY + 1)*H0;
  const cellOf = (mi, i) => ((pos[mi][1] - minY)*H0 + ((i/N) | 0))*W + (pos[mi][0] - minX)*N + i % N;
  const world = new Array(W*H).fill(null);
  maps.forEach((m, mi) => m.blocks.forEach((b, i) => { const u = unpack(b); world[cellOf(mi, i)] = { ...u, map:mi, beh:of(m.sec || sec).behaviour(u.id) }; }));
  // the Cycling Road's ramps (deck.js) turn walkers back, so for whoever is on foot they are shut
  const yards = maps.map(m => DayCare.open(m.buildings));          // the Day Care: its man keeps everybody out of the yard, which is open to the map's edge
  yards.forEach((d, mi) => { if (d) world[cellOf(mi, d.man[1]*maps[mi].w + d.man[0])] = { ...world[cellOf(mi, d.man[1]*maps[mi].w + d.man[0])], coll:1, man:true }; });
  const inYard = (mi, c) => { const d = yards[mi], x = c % maps[mi].w, y = (c/maps[mi].w) | 0; return !!d && x >= d.x && x < d.x + d.w && y >= d.y && y < d.y + d.h; };
  maps.forEach((m, mi) => { if (m.deck && m.deck.ramp) for (const [x, y] of m.deck.ramp.landing) world[cellOf(mi, y*m.w + x)].bikes = true; });
  // and its squares in order, and where it goes over from one to the next: in the first square's rows or columns (deck.js)
  const roads = roadsOf(maps, seams), inLine = s => roads.some(row => row.some((i, n) => (i === s.a && row[n + 1] === s.b) || (i === s.b && row[n + 1] === s.a))), seamOf = (deck, east) => east || deck.down ? deck.seam : deck.turn.seam;
  const enters = (i, j) => { const [A, B] = [maps[i], maps[j]], n = B.w - 1; return B.x > A.x ? A.deck.seam.map(k => [0, k]) : B.x < A.x ? B.deck.seam.map(k => [n, k]) : B.y > A.y ? seamOf(A.deck, false).map(k => [k, 0]) : seamOf(B.deck, false).map(k => [k, n]); };
  const joined = new Set(seams.flatMap(s => s.side === 'S' ? [`${s.a}S`, `${s.b}N`] : [`${s.a}E`, `${s.b}W`]));
  const passable = t => t !== null && t.coll === 0 && !t.bikes && !JUMP[t.beh] && !t.beh.startsWith('JUMP_') && !t.beh.startsWith('IMPASSABLE') && (t.beh === 'SHALLOW_WATER' || BRIDGE.test(t.beh) || !/WATER|POND|PUDDLE_DEEP|WATERFALL|CURRENT/.test(t.beh));      // shallows are waded
  const fits = (elevNow, t) => elevNow === 0 || t.elev === 0 || t.elev === 15 || t.elev === elevNow;
  // state = cell + elevation the mover carries
  // surf: from field ground (elevation 3) onto open water beside it, over water, and back onto field ground
  // a raised bridge (gorge.js) is ground at the height of its hills, and whoever surfs passes under it
  const surfable = t => t !== null && t.coll === 0 && t.elev === 1 && /WATER|POND/.test(t.beh), under = t => t !== null && t.coll === 0 && t.elev === 15 && BRIDGE.test(t.beh);
  // climb: Rock Climb too, straight up or down a line of holds from one side of a wall to the other
  const reach = (start, surf = false, back = null, climb = false) => {
    const seen = new Set(), q = []; let from = -1;
    const enter = (c, e) => { const k = c*16 + e; if (back && from >= 0){ if (!back.has(k)) back.set(k, []); back.get(k).push(from); } if (!seen.has(k)){ seen.add(k); q.push([c, e]); } };
    const t0 = world[start]; if (!passable(t0)) return new Set();
    enter(start, t0.elev);
    while (q.length){
      const [c, e] = q.pop(), x = c % W, y = (c/W) | 0; from = c*16 + e;
      for (const [side, [dx, dy]] of Object.entries(DIRS)){
        let X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        let t = world[Y*W + X];
        if (climb && dy && t && t.beh === 'ROCK_CLIMB' && !surfable(world[c])){ while (t && t.beh === 'ROCK_CLIMB'){ Y += dy; t = Y < 0 || Y >= H ? null : world[Y*W + X]; } if (passable(t)) enter(Y*W + X, t.elev); continue; }
        if (surf && ((surfable(t) && (e === 3 || e === 1)) || (e === 1 && under(t)))){ enter(Y*W + X, 1); continue; }
        if (e === 1 && (surfable(world[c]) || under(world[c]))){ if (passable(t) && t.elev === 3) enter(Y*W + X, 3); continue; }
        if (t && JUMP[t.beh] === side){ X += dx; Y += dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; t = world[Y*W + X]; }
        if (!passable(t) || !fits(e, t)) continue;
        enter(Y*W + X, t.elev === 15 ? e : t.elev);
      }
    }
    return new Set([...seen].map(k => (k/16) | 0));
  };
  const openings = [];
  // every port, on a free edge or a seam: in a closed region the seam ports are what holds the route network together
  maps.forEach((m, mi) => { for (const [side, cells] of Object.entries(m.ports)) openings.push({ map:mi, side, cell:cellOf(mi, cells[cells.length >> 1]), seam:joined.has(`${mi}${side}`) }); });
  // every opening to every other, both ways (ledges are one-way): on foot between squares that openings join, over water
  // where only a sea route does, or a way over a square's water that needs Surf ('swim': its openings by what joins them on foot)
  const part = new Map(), root = k => { if (!part.has(k)) part.set(k, k); while (part.get(k) !== k) k = part.get(k); return k; }, unite = (a, b) => part.set(root(a), root(b));
  const node = (mi, side) => `${mi}:${maps[mi].swim ? maps[mi].swim.findIndex(g => g.includes(side)) : 0}`;
  for (const s of seams) if (maps[s.a].ports[s.side === 'S' ? 'S' : 'E']) unite(node(s.a, s.side === 'S' ? 'S' : 'E'), node(s.b, s.side === 'S' ? 'N' : 'W'));
  const overWater = maps.map((m, mi) => !!m.sea || (openings.length > 0 && Object.keys(m.ports).some(side => root(node(mi, side)) !== root(node(openings[0].map, openings[0].side))) && maps.some(m => m.swim)));
  const sailed = maps.some(m => m.sea || m.swim) && openings.length ? reach(openings[0].cell, true) : null;
  for (const o of openings){
    const r = reach(o.cell);
    for (const p of openings) if (p !== o && !(root(node(p.map, p.side)) === root(node(o.map, o.side)) ? r : sailed || r).has(p.cell)) issues.push({ rule:'opening does not reach opening', from:`${o.map}${o.side}`, to:`${p.map}${p.side}` });
  }
  // an invisible wall (owner, 2026-12-24: "I want nowhere for the player to be able to run into an invisible wall"): from anywhere the player gets
  // to, on foot or with Surf, a blocked tile that looks open. A building or a landmark is drawn solid, its roof too
  const walked = openings.length ? reach(openings[0].cell, true) : new Set(), anywhere = maps.some(m => m.sheer) && openings.length ? reach(openings[0].cell, true, null, true) : walked, GROUND = new Set([1, 2, 13, 211, 212]), CROWN = 29;      // a tree's crown at a bank, blocked 30 times in Emerald's 71
  const within = (l, x, y) => x >= l.x && y >= l.y && x < l.x + l.w && y < l.y + l.h, met = new Set();
  for (const c of anywhere) for (const [dx, dy] of Object.values(DIRS)){ const X = c % W + dx, Y = ((c/W) | 0) + dy, d = Y*W + X, t = X < 0 || Y < 0 || X >= W || Y >= H ? null : world[d];
    if (!t || !t.coll || met.has(d)) continue;
    const m = maps[t.map], x = X % N, y = Y % H0, solid = [...(m.buildings || []), ...(m.landmark ? [m.landmark] : [])].some(l => within(l, x, y)) && !GROUND.has(t.id) && !/WATER|POND/.test(t.beh);
    if (!solid && !t.man && t.id !== CROWN && of(m.sec || sec).looksOpen(t.id)){ met.add(d); issues.push({ rule:'an invisible wall', map:t.map, x, y, id:t.id }); } }
  const byWater = c => { const x = c % W, y = (c/W) | 0; for (let j = -2; j <= 3; j++) for (let i = -2; i <= 3; i++){ const X = x + i, Y = y + j, t = X >= 0 && Y >= 0 && X < W && Y < H ? world[Y*W + X] : null; if (t && /WATER|POND/.test(t.beh)) return true; } return false; };
  // seam: walkable edge cells only at the openings, and they face walkable cells
  for (const s of seams){
    const A = maps[s.a], east = s.side !== 'S', key = east ? c => (c/N) | 0 : c => c % N;
    const open = new Set((A.ports[east ? 'E' : 'S'] || []).map(key)), over = new Set(((A.over || {})[east ? 'E' : 'S'] || []).map(key));      // over: a hill runs on here, its top and foot walked on both sides
    let onward = 0;
    for (let k = 0; k < (east ? H0 : N); k++){
      const a = world[cellOf(s.a, east ? k*N + N - 1 : (H0 - 1)*N + k)], b = world[cellOf(s.b, east ? k*N : k)];
      const pa = passable(a), pb = passable(b), at = `${s.a}${east ? '|' : '/'}${s.b}`;
      if (open.has(k) && !(pa && pb && fits(a.elev, b) && fits(b.elev, a))) issues.push({ rule:'seam opening blocked', seam:at, k });
      // off the openings an edge is closed: both sides block. By the water they may stay open: nothing solid stands right under a bank, so the player walks on along it
      if (A.deck && maps[s.b].deck && inLine(s) && seamOf(A.deck, east).includes(k)){ if (!(pa && pb && a.elev === DECK && b.elev === DECK)) issues.push({ rule:'a deck that stops at the seam', seam:at, k }); continue; }
      if (over.has(k) && pa === pb){ if (pa && fits(a.elev, b) && fits(b.elev, a)) onward++; continue; }
      if (!open.has(k) && (pa || pb) && !byWater(cellOf(s.a, east ? k*N + N - 1 : (H0 - 1)*N + k))) issues.push({ rule:'seam open outside the agreed openings', seam:at, k });
    }
    if (over.size && onward < 3) issues.push({ rule:'a hill that stops at the edge', seam:`${s.a}|${s.b}` });      // the foot on either side of it, and the top
  }
  // the region's end on water: no edge tile a surfer could cross
  maps.forEach((m, mi) => {
    if (m.look) return;
    for (const [side, [dx, dy]] of Object.entries(DIRS)){
      if (m.x !== undefined && maps.some(o => !o.look && o.x === m.x + dx && o.y === m.y + dy)) continue;
      if (joined.has(`${mi}${side}`) && m.x === undefined) continue;
      for (let k = 0; k < (dy ? m.w : m.h); k++) if (surfable(world[cellOf(mi, side === 'N' ? k : side === 'S' ? (m.h - 1)*m.w + k : side === 'W' ? k*m.w : k*m.w + m.w - 1)])) issues.push({ rule:'open water at the edge of the region', map:mi, side, k });
    }
  });
  // free edges: closed outside the ports
  maps.forEach((m, mi) => {
    const portCells = new Set(Object.values(m.ports).flat());
    for (const side of ['N', 'S', 'E', 'W']){
      if (joined.has(`${mi}${side}`)) continue;
      for (let k = 0; k < (side === 'N' || side === 'S' ? m.w : m.h); k++){
        const i = side === 'N' ? k : side === 'S' ? (m.h - 1)*m.w + k : side === 'W' ? k*m.w : k*m.w + m.w - 1;
        if (inYard(mi, i)) continue;
        if (!portCells.has(i) && passable(world[cellOf(mi, i)]) && (!byWater(cellOf(mi, i)) || anywhere.has(cellOf(mi, i)))) issues.push({ rule:'edge open outside a port', map:mi, side, k });
      }
    }
  });
  // open ground (owner, 2026-12-22): on squares planned from masses the player reaches a minimum share of the land, and
  // every tile of tall grass; other ground out of reach is counted
  const onFoot = openings.length ? reach(openings[0].cell) : new Set();
  // a ledge never leads where there is no way back: from every tile on foot an opening can be reached again
  if (openings.length){
    const back = new Map(), all = reach(openings[0].cell, false, back), home = new Set(), todo = [];
    for (let e = 0; e < 16; e++){ const k = openings[0].cell*16 + e; home.add(k); todo.push(k); }
    for (const k of todo) for (const p of back.get(k) || []) if (!home.has(p)){ home.add(p); todo.push(p); }
    const safe = new Set([...home].map(k => (k/16) | 0)), stuck = [...all].filter(c => !safe.has(c) && c !== openings[0].cell);
    if (stuck.length) issues.push({ rule:'no way back from here', tiles:stuck.length, x:stuck[0] % W, y:(stuck[0]/W) | 0 });
  }
  let climbed = 0;
  const ground = maps.map((m, mi) => {
    if (m.hill){ const up = [m.hill.stairs, m.hill.top].filter(Boolean).map(([x, y]) => cellOf(mi, y*m.w + x)); if (up.every(c => (sailed || onFoot).has(c))) climbed++; else issues.push({ rule:"a hill's stairs out of reach", map:mi }); }
    const g = { land:0, reached:0, walkable:0, tall:0, tallReached:0 };
    for (let i = 0; i < m.w*m.h; i++){ const c = cellOf(mi, i), t = world[c], got = overWater[mi] ? sailed || onFoot : onFoot, L = m.landmark; if (inYard(mi, i)) continue;
      if (L && L.sea && i % m.w >= L.x && i % m.w < L.x + L.w && i >= L.y*m.w && i < (L.y + L.h)*m.w) continue;       // rocks and a wreck aren't ground
      if (/WATER|POND/.test(t.beh)){ if (m.sea && got.has(c)) g.sailed = (g.sailed || 0) + 1; continue; }
      if (t.coll && (WATER_ROCKS.has(t.id) || (m.sea && ROCK_MIDDLE.has(t.id)))) continue;
      if (m.deck && t.id >= NUM_PRIMARY && (t.coll || t.elev === DECK || t.elev === 0)) continue;      // nor is a deck
      const cliff = m.sheer && cliffTile(m, i); if (cliff && t.coll) continue;                // a sheer wall isn't ground; its walkway and its top are, for whoever climbs
      g.land++; if (passable(t)) g.walkable++; if (got.has(c) || (cliff && anywhere.has(c))) g.reached++;
      if (t.beh === 'TALL_GRASS'){ g.tall++; if (got.has(c) || anywhere.has(c)) g.tallReached++; } }
    if (m.sheer){                                            // a sheer cliff (sheer.js): its foot is walked to, its walkway and top only climbed to, and it stands alone
      const at = ([x, y]) => cellOf(mi, y*m.w + x), foot = at(m.sheer.foot), high = [m.sheer.ledge, m.sheer.up, m.sheer.reward].map(at);
      if (!(overWater[mi] ? sailed || onFoot : onFoot).has(foot)) issues.push({ rule:"a sheer cliff's holds out of reach", map:mi });
      if (high.some(c => !anywhere.has(c))) issues.push({ rule:"a sheer cliff's top out of reach", map:mi }); else climbed++;      // it counts as ground that rises
      if (high.some(c => walked.has(c))) issues.push({ rule:'a sheer cliff that needs no Rock Climb', map:mi });
      maps.forEach((o, k) => { if (m.x !== undefined && Math.abs(o.x - m.x) < 2 && Math.abs(o.y - m.y) < 2 && (o.hill || o.raised)) issues.push({ rule:'a hill beside a sheer cliff', map:k }); });
    }
    if (yards[mi]) for (let c = 0; c < m.w*m.h; c++) if (DayCare.seesEnd(yards[mi], c % m.w, (c/m.w) | 0, m.w) || (inYard(mi, c) && ((c/m.w) | 0) < yards[mi].y + yards[mi].h - 1)) if (anywhere.has(cellOf(mi, c)) || onFoot.has(cellOf(mi, c))){ issues.push({ rule:'the end of the Day Care\'s yard is in sight', map:mi, x:c % m.w, y:(c/m.w) | 0 }); break; }
    if (m.landmark && m.landmark.offTop) for (let c = 0; c < 5*m.w; c++) if (onFoot.has(cellOf(mi, c)) || (sailed && sailed.has(cellOf(mi, c)))){ issues.push({ rule:'the top of a mountain is in sight', map:mi, x:c % m.w, y:(c/m.w) | 0 }); break; }
    if (m.landmark && m.landmark.oneWay){                    // a door that only lets the player out: never reached from town, and the town is reached from it, over the ledge
      const [x, y] = m.landmark.door, front = cellOf(mi, (y + 1)*m.w + x), out = reach(front);
      if (onFoot.has(front) || (sailed && sailed.has(front))) issues.push({ rule:'a one-way door that can be walked into', map:mi });
      if (![...out].some(c => (overWater[mi] ? sailed || onFoot : onFoot).has(c))) issues.push({ rule:'no way out from a one-way door', map:mi });
    } else if (m.landmark && m.landmark.behind){             // a door behind a pond or a breakable rock: only that keeps the player from it
      const [x, y] = m.landmark.door, front = cellOf(mi, (y + 1)*m.w + x), rocks = (m.landmark.rocks || []).map(([i, j]) => cellOf(mi, j*m.w + i)), was = rocks.map(c => world[c].coll), smash = m.landmark.behind === 'smash';
      if (!(smash ? onFoot : anywhere).has(front)) issues.push({ rule:'landmark door out of reach', map:mi, look:m.landmark.look });
      for (const c of rocks) world[c].coll = 1; if ((smash ? reach(openings[0].cell) : onFoot).has(front)) issues.push({ rule:`a door behind a ${smash ? 'rock' : 'pond'} that can be walked round`, map:mi }); rocks.forEach((c, k) => { world[c].coll = was[k]; });
    } else if (m.landmark && m.landmark.door){ let [x, y] = m.landmark.door; if ((m.blocks[y*m.w + x] >> 10) & 3) y++;     // a door that opens from in front of it
      if (!(m.landmark.sea || overWater[mi] ? sailed || onFoot : onFoot).has(cellOf(mi, y*m.w + x))) issues.push({ rule:'landmark door out of reach', map:mi, look:m.landmark.look }); }
    if (m.sea && !g.sailed) issues.push({ rule:'sea route square never reached over water', map:mi });
    if (m.planned && g.reached < MIN_REACHED*g.land) issues.push({ rule:'too little of the square can be reached', map:mi, reached:g.reached, land:g.land });
    if (m.planned && g.tallReached < g.tall) issues.push({ rule:'tall grass out of reach', map:mi, tiles:g.tall - g.tallReached });
    return g;
  });
  // the Cycling Road: ridden from ramp to ramp over all its squares and left nowhere else, and quicker than the way below. Where only Surf gets
  // across below, that way needs no winding: it is hard enough to come by
  const decks = roads.map(row => {
    const name = row.join('|'), ends = row.filter(mi => maps[mi].deck.ramp).map(mi => ({ mi, ...maps[mi].deck.ramp })); if (ends.length !== 2 || ends[0].mi !== row[0] || ends[1].mi !== row[row.length - 1]){ issues.push({ rule:'a deck without a ramp at both its ends', seam:name }); return { seam:name }; }
    const at = (mi, [x, y]) => cellOf(mi, y*maps[mi].w + x), landings = new Set(ends.flatMap(e => e.landing.map(p => at(e.mi, p))));
    // step(c, t, e, from): the height whoever goes there has then, or null
    const far = (from, e0, step) => { const d = new Map([[from*16 + e0, 0]]), q = [from*16 + e0]; for (const k of q){ const c = (k/16) | 0, e = k % 16; for (const [dx, dy] of Object.values(DIRS)){ const X = c % W + dx, Y = ((c/W) | 0) + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
      const t = world[Y*W + X]; if (!t || t.coll) continue; const h = step(Y*W + X, t, e, world[c]); if (h === null) continue; const n = (Y*W + X)*16 + h; if (!d.has(n)){ d.set(n, d.get(k) + 1); q.push(n); } } } return c => Math.min(...Array.from({ length:16 }, (_, e) => d.get(c*16 + e) ?? Infinity)); };
    const onTo = may => (c, t, e) => fits(e, t) && may(c, t) ? t.elev === 15 ? e : t.elev : null, walks = onTo((c, t) => passable(t));
    const swims = (c, t, e, was) => e === 1 && (surfable(was) || under(was)) ? surfable(t) || under(t) ? 1 : passable(t) && t.elev === 3 ? 3 : null : e === 3 && surfable(t) ? 1 : walks(c, t, e);
    const [a, b] = ends.map(e => at(e.mi, e.foot)), top = far(at(ends[0].mi, ends[0].top[0]), DECK, onTo(c => !landings.has(c))), onTop = c => top(c) < Infinity;
    const ridden = far(a, world[a].elev, onTo((c, t) => c === b || t.bikes || world[c].id >= NUM_PRIMARY)), ride = ridden(b), walk = far(a, world[a].elev, walks)(b), swim = walk === Infinity ? far(a, world[a].elev, swims)(b) : null;
    // trainers can be got round: a rider reaches the other ramp without being seen by any. And somebody offers the timed ride at both ramps
    const seen = new Set(row.flatMap(mi => (maps[mi].deck.riders || []).flatMap(seenBy).map(p => at(mi, p))));
    if (ride < Infinity && far(a, world[a].elev, onTo((c, t) => !seen.has(c) && (c === b || t.bikes || world[c].id >= NUM_PRIMARY)))(b) === Infinity) issues.push({ rule:'a trainer nobody can ride past', seam:name });
    if (ends.some(e => maps[e.mi].deck.host === null)) issues.push({ rule:'no room for who offers the timed ride', seam:name });
    if (!ends[1].top.every(p => onTop(at(ends[1].mi, p)))) issues.push({ rule:'a deck nobody can ride from end to end', seam:name });
    for (let c = 0; c < W*H; c++) if (onTop(c) && world[c].id < NUM_PRIMARY){ issues.push({ rule:'a deck the rider gets off beside a ramp', seam:name, x:c % W, y:(c/W) | 0 }); break; }
    // a town stays easy to walk, so there the way below may be as short as the ride; the rest of it has to wind
    const comes = row.map((mi, n) => n ? Math.min(...enters(row[n - 1], mi).map(p => ridden(at(mi, p)))) : 0), least = row.reduce((s, mi, n) => s + ((n < row.length - 1 ? comes[n + 1] : ride) - comes[n])*(maps[mi].buildings ? 1 : LONGER), 0);
    if (walk < Infinity && ride < Infinity && walk < least) issues.push({ rule:'a way below the Cycling Road that is too short', seam:name, walk, ride });
    if (walk === Infinity && swim === Infinity) issues.push({ rule:'no way below the Cycling Road', seam:name, ride });
    if (walk === Infinity && !row.some(mi => maps[mi].swim)) issues.push({ rule:'a way below the Cycling Road that nobody can walk', seam:name });
    return { seam:name, ride, ...(walk < Infinity ? { walk } : { swim }) }; });
  if (climbed < hills) issues.push({ rule:'too little of the region rises', hills:climbed, least:hills });
  return { pass:!issues.length, ground, hills:climbed, ...(decks.length ? { decks } : {}), openings:openings.length, seamOpenings:openings.filter(o => o.seam).length, issues };
}

// visual stats against the six grassland routes' 2×2 windows (featureAtlas micro) and pairs (solver rule counts)
function visual(atlas, sec, maps){
  const key = id => id < NUM_PRIMARY ? String(id) : `${sec}:${id}`;
  const micro = new Set(atlas.micro.map(m => m.cells.map(c => `${c[0]}/${c[1]}/${c[2]}`).join(' ')));
  let n = 0, seen = 0;
  for (const m of maps) for (let y = 0; y + 1 < m.h; y++) for (let x = 0; x + 1 < m.w; x++){
    const w = [0, 1, m.w, m.w + 1].map(d => { const u = unpack(m.blocks[y*m.w + x + d]); return `${key(u.id)}/${u.coll}/${u.elev}`; }).join(' ');
    n++; if (micro.has(w)) seen++;
  }
  return { windows2x2:n, seenInRoutes:n ? seen/n : 0 };
}

const api = { SEAM_BAND, corner, MIN_REACHED, technical, inside, dives, gameplay, visual, kbIndex, withAdded, unpack };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldGates = api;
})(typeof self !== 'undefined' ? self : this);
