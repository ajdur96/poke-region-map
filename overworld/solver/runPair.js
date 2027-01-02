// O6: solve a fixture (one square and its neighbour), run the gates, write the result.
// Usage: node overworld/solver/runPair.js [FIXTURE] [OUT_JSON]
//   defaults: overworld/solver/fixtures/grassPair.json, overworld/solver/out/grassPair.json
// The output feeds tools/overworld/renderSolverSheet.py (review sheet) and, later, X4 (export).
'use strict';
const fs = require('fs'), path = require('path');
const S = require('./solver.js'), G = require('./gates.js');
const Relief = require('./relief.js'), Deck = require('./deck.js'), BikeShop = require('./bikeShop.js'), DayCare = require('./dayCare.js');
const { interiors } = require('./interiors.js'), { dives } = require('./diveSpot.js');
const { loadKb } = require('./loadKb.js');

const ROOT = path.join(__dirname, '..', '..');
const load = p => JSON.parse(fs.readFileSync(p, 'utf8'));

// collision on, elevation 0: how Mt. Pyre's summit blocks its pond water
const sceneryBlocks = blocks => blocks.map(b => (b & 0x3ff) | (1 << 10));

// water past the line of rocks at the region's edge: collision on, as Emerald blocks the sea at the edge of its routes
const shutBlocks = (blocks, shut) => { const out = blocks.slice(); for (const c of shut) if (!((out[c] >> 10) & 3)) out[c] = (out[c] & 0x3ff) | (1 << 10); return out; };

// a dungeon with two ways out, and the square with its second door, know of each other
const ways = l => ({ ...(l.exit ? { exit:l.exit } : {}), ...(l.exitOf ? { exitOf:l.exitOf } : {}), ...(l.peakTemp !== undefined ? { peakTemp:l.peakTemp } : {}) });

// The trees the solver sets free near a seam may cut the way below the Cycling Road short. Such a region is drawn anew from another seed
const AGAIN = 2;
function runPair(fx, opts = {}){
  opts = { ...opts, kb:opts.kb || loadKb() }; let r = drawPair(fx, opts), log = r.log;
  for (let k = 1; !r.ok && k <= AGAIN && fx.squares.some(q => q.deck); k++){ r = drawPair({ ...fx, seed:S.hash32(fx.seed, 0xDEC, k) }, opts); log = [...log, `the Cycling Road is drawn anew (${k})`, ...r.log]; }
  return { ...r, log };
}
// the Day Care's town is the smallest one with room for it, and a region without any goes without. Each is tried with the whole region; where that fails for a
// reason that doesn't name the town, the region is drawn without the Day Care first, for one that fails then too has nothing to gain from another town
function drawPair(asked, opts){
  const shop = BikeShop.plan(asked), towns = asked.dayCare ? DayCare.candidates(shop.fx, shop.town || []) : [], log = []; let bare = null;
  for (const t of towns){
    const q = shop.fx.squares[t.i], r = drawOnce({ fx:DayCare.plan(shop.fx, t), town:shop.town }, opts, t.i);
    if (r.ok && r.dayCare) return { ...r, log:[...log, ...r.log] };
    const own = (r.reject || '').startsWith(`square (${q.x}, ${q.y}):`); log.push(own ? `no Day Care to the ${t.side}: ${r.reject}` : `square (${q.x}, ${q.y}): not solved with the Day Care to the ${t.side}: ${r.reject || r.step}`);
    if (!own && !bare){ bare = drawOnce(shop, opts); if (!bare.ok) break; }
  }
  const r = bare || drawOnce(shop, opts); return { ...r, log:[...log, ...(asked.dayCare ? ['no town has the Day Care'] : []), ...r.log] };
}
function drawOnce({ fx, town }, opts, care = null){
  const kb = opts.kb;
  const atlas = opts.atlas || load(path.join(ROOT, 'overworld', 'featureAtlas.json'));
  const R = opts.rules || S.loadRules(load(path.join(__dirname, `rules-${fx.secondary}.json`)));
  const approved = opts.approved || load(path.join(ROOT, 'overworld', 'approvedPairs.json'));
  const t0 = Date.now(), res = S.solvePair(R, fx, opts), ms = Date.now() - t0;
  if (!res.ok) return { ok:false, ms, log:res.log, reject:res.reject };
  const stands = ([x, y]) => res.squares.some((q, i) => q.landmark && fx.squares[i].x === x && fx.squares[i].y === y);           // a town without room for the second door has none
  res.squares.forEach((q, i) => { if (q.landmark) q.landmark = { ...q.landmark, ...ways(fx.squares[i].landmark || {}) }; });
  for (const q of res.squares) if (q.landmark && q.landmark.exit && !stands(q.landmark.exit)) delete q.landmark.exit;
  const maps = res.squares.map((q, i) => ({ blocks:shutBlocks(S.blocks(R, q.cells), q.shut), w:fx.N, h:fx.N, ports:q.openings, x:fx.squares[i].x, y:fx.squares[i].y, planned:!!fx.squares[i].mass && !fx.squares[i].look,
    ...(fx.squares[i].look ? { look:true, blocks:sceneryBlocks(S.blocks(R, q.cells)) } : {}), ...(fx.squares[i].sea ? { sea:fx.squares[i].sea } : {}), ...(fx.squares[i].swim ? { swim:fx.squares[i].swim } : {}), ...(q.landmark ? { landmark:q.landmark } : {}), ...(q.raised ? { raised:q.raised } : {}), ...(q.sheer ? { sheer:q.sheer } : {}), ...(q.deck ? { deck:q.deck } : {}), ...(q.buildings ? { buildings:q.buildings } : {}), ...(q.parks ? { parks:q.parks } : {}), ...(q.hill ? { hill:q.hill } : {}), ...(q.over ? { over:q.over } : {}) }));
  // a square that draws nothing of the rule set's secondary, and sees none of it over a seam, is a plain Petalburg
  // square (OW-10); the game draws a neighbour's edge with the current map's tiles, so both sides need the set there
  // a landmark's look may bring another secondary (landmark.js keeps its tiles away from the edges)
  const drawn = res.squares.map(q => { const s = Array.from(q.cells).find(s => R.states[s].sec); return s === undefined ? null : R.states[s].sec; });      // a city's own tileset
  for (const [i, m] of maps.entries()) m.sec = m.landmark && m.landmark.secondary ? m.landmark.secondary : m.raised ? m.raised.secondary : drawn[i] ? drawn[i] : m.blocks.some(b => (b & 0x3ff) >= 512) ? fx.secondary : 'petalburg';
  const own = maps.map(m => m.sec), B = G.SEAM_BAND, N = fx.N;
  for (const s of fx.seams) for (const [m, o, far] of [[s.a, s.b, true], [s.b, s.a, false]])
    if (own[m] !== 'petalburg' && maps[m].blocks.some((b, c) => { const k = s.side === 'E' ? c % N : (c/N) | 0; return (b & 0x3ff) >= 512 && (far ? k >= N - B : k < B); })) maps[o].sec = own[m];
  // the same over a corner, where the game draws the square diagonally across
  for (const s of fx.diagonals || []) for (const [m, o] of [[s.a, s.b], [s.b, s.a]]) if (maps[o].sec === 'petalburg' && own[m] !== 'petalburg' && G.corner(maps[m], m === s.a ? s.side : { SE:'NW', SW:'NE' }[s.side]).some(c => (maps[m].blocks[c] & 0x3ff) >= 512)) maps[o].sec = own[m];
  // the bike shop's sign goes up before the gates look
  const shop = BikeShop.open(town, maps.map((m, i) => ({ blocks:m.blocks, w:m.w, x:m.x, y:m.y, buildings:res.squares[i].buildings, pairs:() => G.kbIndex(kb, m.sec, approved).pairs })));
  // scenery maps: every tile blocks, so the river can't be surfed out of the region
  const scenery = res.scenery.map(s => ({ square:s.square, side:s.side, w:s.w, h:s.h, blocks:sceneryBlocks(S.blocks(R, s.cells)) }));
  // the Cycling Road: who offers the timed ride at each ramp, on the ground as it was solved, and how long the ride is
  for (const m of maps) if (m.deck && m.deck.ramp) m.deck.host = Deck.host(m.blocks, m.w, m.deck.ramp.foot);
  const technical = G.technical(kb, fx.secondary, maps, fx.seams, approved, scenery, fx.diagonals);
  const gameplay = G.gameplay(kb, fx.secondary, maps, fx.seams, fx.relief ? Relief.least(Relief.order(fx, 0).filter(i => !fx.squares[i].deck).length) : 0);
  // round corners the squares' places don't tell which comes after which
  for (const d of gameplay.decks || []) d.seam.split('|').forEach((i, k, row) => { if (row.some(j => maps[j].deck.turn)) maps[i].deck.at = k; if (maps[i].deck.ramp) Object.assign(maps[i].deck, { end:k ? 'E' : 'W', ride:d.ride }); });
  const visual = G.visual(atlas, fx.secondary, maps);
  const placed = res.squares.map((q, i) => ({ ...q, x:fx.squares[i].x, y:fx.squares[i].y })), caveRules = load(path.join(__dirname, 'rules-cave.json')), styles = load(path.join(ROOT, 'overworld', 'dungeonStyles.json'));
  const inside = interiors(placed, caveRules, styles, fx.seed), indoors = G.inside(kb, inside, approved);
  const under = dives(placed, caveRules, styles, fx.seed), dived = G.dives(kb, under, res.squares.map((q, i) => ({ ...q, w:fx.N, blocks:maps[i].blocks, secondary:maps[i].sec })), approved);
  return {
    ok:technical.pass && gameplay.pass && indoors.pass && dived.pass, ms, step:res.step, log:res.log,
    gates:{ technical:{ pass:technical.pass, pairsChecked:technical.pairsChecked, issues:technical.issues.slice(0, 50), approvedPairsUsed:technical.approvedPairsUsed },
            gameplay:{ pass:gameplay.pass, openings:gameplay.openings, seamOpenings:gameplay.seamOpenings, ground:gameplay.ground, hills:gameplay.hills, ...(gameplay.decks ? { decks:gameplay.decks } : {}), issues:gameplay.issues.slice(0, 50) }, visual,
            ...(inside.length ? { inside:{ ...indoors, issues:indoors.issues.slice(0, 50) } } : {}), ...(under.length ? { dives:{ ...dived, issues:dived.issues.slice(0, 50) } } : {}) },
    squares:res.squares.map((q, i) => ({ x:fx.squares[i].x, y:fx.squares[i].y, w:fx.N, h:fx.N, blocks:maps[i].blocks,
      secondary:maps[i].sec, ...(maps[i].look ? { look:true } : {}), ...(maps[i].sea ? { sea:maps[i].sea } : {}), ...(maps[i].swim ? { swim:maps[i].swim } : {}), openings:q.openings, stamps:q.placed, reserved:Array.from(q.reserved), ...(q.buildings ? { buildings:q.buildings } : {}), ...(q.parks ? { parks:q.parks } : {}), ...(q.landmark ? { landmark:q.landmark } : {}), ...(q.raised ? { raised:q.raised } : {}), ...(q.sheer ? { sheer:q.sheer } : {}), ...(q.deck ? { deck:q.deck } : {}), ...(q.hill ? { hill:q.hill } : {}), ...(q.over ? { over:q.over } : {}), ...(q.ledges ? { ledges:q.ledges } : {}), backtracks:q.backtracks })),
    secondary:fx.secondary, seams:fx.seams, ...(fx.marts ? { marts:fx.marts } : {}), ...(care !== null && DayCare.open(res.squares[care].buildings) ? { dayCare:{ square:care, ...DayCare.open(res.squares[care].buildings) } } : {}), ...(shop ? { bikeShop:shop } : {}), ...(fx.border ? { border:fx.border } : {}), ...(scenery.length ? { scenery } : {}), ...(fx.diagonals && fx.diagonals.length ? { diagonals:fx.diagonals } : {}), ...(inside.length ? { interiors:inside } : {}), ...(under.length ? { dives:under } : {}),
  };
}

if (require.main === module){
  const fxPath = process.argv[2] || path.join(__dirname, 'fixtures', 'grassPair.json');
  const out = process.argv[3] || path.join(__dirname, 'out', path.basename(fxPath));
  const r = runPair(load(fxPath));
  fs.mkdirSync(path.dirname(out), { recursive:true });
  fs.writeFileSync(out, JSON.stringify(r) + '\n');
  console.log(r.log.join('\n'));
  if (!r.ok && r.reject) console.log(`REJECT ${r.reject}`);
  else console.log(`technical ${r.gates.technical.pass ? 'PASS' : 'FAIL'} (${r.gates.technical.pairsChecked} pairs, ${r.gates.technical.issues.length} issues), ` +
    `gameplay ${r.gates.gameplay.pass ? 'PASS' : 'FAIL'} (${r.gates.gameplay.openings} openings, ${r.gates.gameplay.issues.length} issues), ` +
    `2×2 seen in routes ${(100*r.gates.visual.seenInRoutes).toFixed(1)}%, ${r.ms} ms, rung "${r.step}"`);
  if (r.gates && r.gates.inside) console.log(`inside ${r.gates.inside.pass ? 'PASS' : 'FAIL'} (${r.gates.inside.floors} floors, ${r.gates.inside.pairsChecked} pairs, ${r.gates.inside.issues.length} issues)`);
  console.log(`[runPair] wrote ${out}`);
  process.exit(r.ok ? 0 : 1);
}
module.exports = { runPair };
