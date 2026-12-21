// O6 gates (overworld-architecture layer 5): independent validators for solver output. They read the O4 knowledge
// base and the engine's movement rules, never the solver's rule set, so a bug in the solver or in
// buildSolverRules.py can't vouch for itself.
//
//   technical (hard)  every metatile id exists in its tileset; every (metatile, collision, elevation) occurs in vanilla
//                     maps (KB cells); every east and south pair inside each map, and every pair across the seam, is
//                     attested in the KB (General context or the square's secondary; across the seam also KB seam
//                     pairs). Zero illegal pairs or the map is rejected.
//   gameplay (hard)   on the joined maps' real collision, elevation and behaviour, every opening reaches every other
//                     opening (ledges one-way, water and walls blocked, elevation as src/event_object_movement.c:
//                     0 and 15 match anything; a mover keeps its elevation on 15). The seam is open only at the agreed
//                     openings: every walkable edge cell on either side faces a walkable cell, and only at openings.
//                     Every square edge without a neighbour is closed outside its ports.
//   visual (score)    share of pairs and 2×2 windows also seen in the six grassland routes; reported, not a gate yet.
(function (root){
'use strict';

const NUM_PRIMARY = 512;
const DIRS = { E:[1, 0], S:[0, 1], W:[-1, 0], N:[0, -1] };
const JUMP = { JUMP_SOUTH:'S', JUMP_NORTH:'N', JUMP_EAST:'E', JUMP_WEST:'W' };

function kbIndex(kb, sec){
  const pairs = { east:new Set(), south:new Set() }, seam = { east:new Set(), south:new Set() };
  for (const ctx of ['general', sec]){
    for (const d of ['east', 'south']){
      for (const [a, b] of (kb.adjacency[ctx] || {})[d] || []) pairs[d].add(a*1024 + b);
      for (const [a, b] of ((kb.seamAdjacency[ctx] || {})[d]) || []) seam[d].add(a*1024 + b);
    }
  }
  const triple = new Set();
  for (const ctx of ['general', sec]) for (const [id, list] of Object.entries(kb.cells[ctx] || {})) for (const [c, e] of list) triple.add(`${id}:${c}:${e}`);
  const nSec = kb.tilesets[sec].length;
  const behaviour = id => id < NUM_PRIMARY ? kb.tilesets.general[id].behaviour : kb.tilesets[sec][id - NUM_PRIMARY].behaviour;
  return { pairs, seam, triple, valid:id => id >= 0 && (id < NUM_PRIMARY ? id < kb.tilesets.general.length : id - NUM_PRIMARY < nSec), behaviour };
}

const unpack = b => ({ id:b & 0x3ff, coll:(b >> 10) & 3, elev:b >> 12 });

// maps: [{ blocks:[...N*N], w, h, ports:{side:[cell indices on that edge]} }], seams: [{ a, b, side:'E' }]
function technical(kb, sec, maps, seams){
  const K = kbIndex(kb, sec), issues = [];
  let pairsChecked = 0;
  maps.forEach((m, mi) => {
    for (let i = 0; i < m.w*m.h; i++){
      const { id, coll, elev } = unpack(m.blocks[i]), x = i % m.w, y = (i/m.w) | 0;
      if (!K.valid(id)) issues.push({ map:mi, x, y, rule:'metatile id not in tileset', id });
      else if (!K.triple.has(`${id}:${coll}:${elev}`)) issues.push({ map:mi, x, y, rule:'collision/elevation never seen on this metatile', id, coll, elev });
      if (x + 1 < m.w){ pairsChecked++; const o = m.blocks[i + 1] & 0x3ff; if (!K.pairs.east.has(id*1024 + o)) issues.push({ map:mi, x, y, rule:'unattested east pair', pair:[id, o] }); }
      if (y + 1 < m.h){ pairsChecked++; const o = m.blocks[i + m.w] & 0x3ff; if (!K.pairs.south.has(id*1024 + o)) issues.push({ map:mi, x, y, rule:'unattested south pair', pair:[id, o] }); }
    }
  });
  for (const s of seams){
    const A = maps[s.a], B = maps[s.b];
    for (let y = 0; y < A.h; y++){
      pairsChecked++;
      const a = A.blocks[y*A.w + A.w - 1] & 0x3ff, b = B.blocks[y*B.w] & 0x3ff;
      if (!K.pairs.east.has(a*1024 + b) && !K.seam.east.has(a*1024 + b)) issues.push({ map:`${s.a}|${s.b}`, x:A.w - 1, y, rule:'unattested pair across the seam', pair:[a, b] });
    }
  }
  return { pass:!issues.length, pairsChecked, issues };
}

function gameplay(kb, sec, maps, seams){
  const K = kbIndex(kb, sec), issues = [];
  // lay the maps side by side in one world grid (O6: a row of squares joined east–west)
  const off = [], H = maps[0].h; let W = 0;
  maps.forEach(m => { off.push(W); W += m.w; });
  const cellOf = (mi, i) => ((i/maps[mi].w) | 0)*W + off[mi] + i % maps[mi].w;
  const world = new Array(W*H);
  maps.forEach((m, mi) => m.blocks.forEach((b, i) => { const u = unpack(b); world[cellOf(mi, i)] = { ...u, beh:K.behaviour(u.id) }; }));
  const joined = new Set(seams.flatMap(s => [`${s.a}E`, `${s.b}W`]));
  const passable = t => t.coll === 0 && !JUMP[t.beh] && !t.beh.startsWith('JUMP_') && !t.beh.startsWith('IMPASSABLE') && !/WATER|POND|PUDDLE_DEEP|WATERFALL|CURRENT/.test(t.beh);
  const fits = (elevNow, t) => elevNow === 0 || t.elev === 0 || t.elev === 15 || t.elev === elevNow;
  // state = cell + elevation the mover carries
  const reach = start => {
    const seen = new Set(), q = [];
    const enter = (c, e) => { const k = c*16 + e; if (!seen.has(k)){ seen.add(k); q.push([c, e]); } };
    const t0 = world[start]; if (!passable(t0)) return new Set();
    enter(start, t0.elev);
    while (q.length){
      const [c, e] = q.pop(), x = c % W, y = (c/W) | 0;
      for (const [side, [dx, dy]] of Object.entries(DIRS)){
        let X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        let t = world[Y*W + X];
        if (JUMP[t.beh] === side){ X += dx; Y += dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; t = world[Y*W + X]; }
        if (!passable(t) || !fits(e, t)) continue;
        enter(Y*W + X, t.elev === 15 ? e : t.elev);
      }
    }
    return new Set([...seen].map(k => (k/16) | 0));
  };
  const openings = [];
  maps.forEach((m, mi) => { for (const [side, cells] of Object.entries(m.ports)) if (!joined.has(`${mi}${side}`)) openings.push({ map:mi, side, cell:cellOf(mi, cells[cells.length >> 1]) }); });
  // every opening to every other, both ways (ledges are one-way)
  for (const o of openings){
    const r = reach(o.cell);
    for (const p of openings) if (p !== o && !r.has(p.cell)) issues.push({ rule:'opening does not reach opening', from:`${o.map}${o.side}`, to:`${p.map}${p.side}` });
  }
  // seam: walkable edge cells only at the openings, and they face walkable cells
  for (const s of seams){
    const A = maps[s.a], B = maps[s.b], open = new Set((A.ports.E || []).map(c => (c/A.w) | 0));
    for (let y = 0; y < H; y++){
      const a = world[y*W + off[s.a] + A.w - 1], b = world[y*W + off[s.b]];
      const pa = passable(a), pb = passable(b);
      if (open.has(y) && !(pa && pb && fits(a.elev, b) && fits(b.elev, a))) issues.push({ rule:'seam opening blocked', y });
      if (!open.has(y) && (pa || pb)) issues.push({ rule:'seam open outside the agreed openings', y });
    }
  }
  // free edges: closed outside the ports
  maps.forEach((m, mi) => {
    const portCells = new Set(Object.values(m.ports).flat());
    for (const side of ['N', 'S', 'E', 'W']){
      if (joined.has(`${mi}${side}`)) continue;
      for (let k = 0; k < (side === 'N' || side === 'S' ? m.w : m.h); k++){
        const i = side === 'N' ? k : side === 'S' ? (m.h - 1)*m.w + k : side === 'W' ? k*m.w : k*m.w + m.w - 1;
        if (!portCells.has(i) && passable(world[cellOf(mi, i)])) issues.push({ rule:'edge open outside a port', map:mi, side, k });
      }
    }
  });
  return { pass:!issues.length, openings:openings.length, issues };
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

const api = { technical, gameplay, visual, kbIndex, unpack };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldGates = api;
})(typeof self !== 'undefined' ? self : this);
