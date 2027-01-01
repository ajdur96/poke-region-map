// The Cycling Road's deck (deck.js): its shapes and tiles, the way below, the gates that hold both, and a solved pair of squares.
// Usage: node overworld/solver/testDeck.js
'use strict';
const fs = require('fs'), path = require('path');
const Deck = require('./deck.js'), Open = require('./open.js'), S = require('./solver.js'), G = require('./gates.js'), { runPair } = require('./runPair.js'), { loadKb } = require('./loadKb.js'), { REGIONS } = require('./makeFixture.js');
const approved = require('../../tools/overworld/approveCyclingRoad.js').make(), load = p => JSON.parse(fs.readFileSync(p, 'utf8'));
let failures = 0; const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) failures++; };
const { W, H, N, SEAM, HIGH, BOTH } = Deck, PORTS = { W:[19, 20, 21, 22, 23], E:[19, 20, 21, 22, 23], seam:[27, 28, 29, 30, 31] };

{ // every shape
  const names = new Set(load(path.join(__dirname, '..', '..', 'engine', 'cyclingRoad', 'metatiles.json')).metatiles.map(m => m.name)), lists = Object.values(Deck.RANGE), total = lists.reduce((n, l) => n*l.length, 1);
  let known = true, inside = true, over = true, rails = true, firm = true;
  for (let n = 0; n < total; n++){ let r = n; const d = Deck.build(Deck.params(i => { const v = r % lists[i].length; r = (r/lists[i].length) | 0; return v; })), t = Deck.tiles(d);
    for (const [q, v] of t){ const x = q % W, y = (q/W) | 0; if (v.name !== '28'){ known = known && names.has(v.name); inside = inside && x >= SEAM && x < W - SEAM && y >= SEAM && y < H - SEAM; } }
    for (const x of [N - 1, N]) over = over && [d.runs[1], d.runs[1] + 1].every(y => { const v = d.cells.get(y*W + x); return v && !v.coll && v.elev === HIGH; });
    const floor = v => v && !v.coll && (v.elev === HIGH || v.elev === BOTH || v.elev === 0);
    for (const [q, v] of d.cells) if (floor(v)) for (const o of [q - 1, q + 1, q - W, q + W]){ const u = d.cells.get(o), foot = d.ramps.some(p => p.landing.some(([x, y]) => y*W + x === q) && o === q + W); if (!foot && !(floor(u) || (u && (u.coll || u.elev === Deck.GROUND)))) rails = false; }
    // off a ramp's own floor, which has no height, the rider steps on tiles at the deck's height only
    for (const [q, v] of d.cells) if (v.elev === 0 && !v.coll) for (const o of [q - 1, q + 1, q - W, q + W]){ const u = d.cells.get(o); if (u && !u.coll && u.elev !== 0 && u.elev !== HIGH) firm = false; } }
  check(known, `all ${total} shapes use tiles the tileset has`); check(inside, `their tiles keep ${SEAM} tiles off the outer edges`); check(over, 'the floor runs on over the seam at the height of the deck');
  check(rails, 'the floor is railed in everywhere but at the feet of the ramps'); check(firm, 'a ramp leads onto the deck, not under it');
}
{ // approved pairs
  const at = load(path.join(__dirname, '..', 'approvedPairs.json')).sets.find(s => s.id === approved.id); check(JSON.stringify(at) === JSON.stringify(approved), 'the approved pairs are those the deck needs (tools/overworld/approveCyclingRoad.js)');
}
{ // the way below, as planned
  const all = [1, 2, 3, 4, 5, 6].map(s => Deck.place(s, PORTS)); check(all.every(Boolean), 'six seeds find a place'); check(all.every(p => p && p.walk >= Deck.LONGER*p.ride), `the way below is ${Deck.LONGER} times the ride or longer (${all.map(p => p && (p.walk/p.ride).toFixed(2)).join(' ')})`);
  check(JSON.stringify([...Deck.place(3, PORTS).squares[1].walls]) === JSON.stringify([...all[2].squares[1].walls]), 'the same seed gives the same deck'); check(new Set(all.map(p => p && JSON.stringify([...p.squares[0].ground]))).size === 6, 'and other seeds other ground');
  check(!Deck.place(1, { ...PORTS, seam:[11, 12, 13, 14, 15] }), 'no deck where the way over the seam would run through it');
}
{ // a region
  const kb = loadKb(), fx = load(path.join(__dirname, 'fixtures', 'cyclingRoad.json')), r = runPair(fx, { kb });
  check(JSON.stringify(REGIONS.cyclingRoad()) === JSON.stringify(fx), 'the fixture regenerates'); check(r.ok, `solved, all gates pass (${r.reject || r.step})`);
  if (r.ok){
    const maps = () => r.squares.map(q => ({ ...q, blocks:q.blocks.slice(), ports:q.openings, sec:q.secondary, planned:true })), rules = ms => G.gameplay(kb, fx.secondary, ms, fx.seams).issues.map(i => i.rule), at = ([x, y]) => y*N + x, set = (b, coll, elev) => (b & 0x3ff) | (coll << 10) | (elev << 12);
    check(r.squares.every(q => q.secondary === 'cyclingroad'), 'both squares have its tileset'); check(rules(maps()).length === 0, 'the gates pass it as it is');
    { const made = new Map(require('../../engine/cyclingRoad/metatiles.json').metatiles.map(m => [m.id, m])), top = [0, 1].flatMap(q => { const b = r.squares[q].blocks, x = r.squares[q].deck.ramp.landing[0][0]; let y = r.squares[q].deck.ramp.landing[0][1]; while (b[y*N + x] >> 12 === 0) y--; return [b[y*N + x], b[y*N + x + 1]]; });
      check(top.every(b => b >> 12 === 4 && made.get(b & 0x3ff).attributes >> 12 === 1), 'the tile at the top of a ramp lies under the rider, whose head would else vanish on the tile below it'); }
    { const id = (q, x, y) => r.squares[q].blocks[y*N + x] & 0x3ff, row = r.squares[0].deck.seam[0] - 2, trees = y => [[0, N - 2], [0, N - 1], [1, 0], [1, 1]].every(([q, x]) => [198, 199].includes(id(q, x, y))); check(trees(row) && trees(row + 6), 'the hedge at the seam runs under the deck: treetops right up to the rail, and out again below the girder'); }
    const { ride, walk } = r.gates.gameplay.decks[0]; check(walk >= 1.5*ride, `ride ${ride} steps, walk ${walk}`);
    // each gate can fail
    let ms = maps(); const y = ms[0].deck.seam[0]; for (const k of ms[0].deck.seam) ms[0].blocks[k*N + 30] = set(ms[0].blocks[k*N + 30], 1, 0); check(rules(ms).includes('a deck nobody can ride from end to end'), 'a deck shut half way fails');
    ms = maps(); ms[0].blocks[y*N + N - 1] = set(ms[0].blocks[y*N + N - 1], 1, 0); check(rules(ms).includes('a deck that stops at the seam'), 'a deck shut at the seam fails');
    ms = maps(); ms[0].blocks[(y - 1)*N + 31] = set(ms[0].blocks[(y - 1)*N + 31], 0, 0); check(rules(ms).includes('a deck the rider gets off beside a ramp'), 'a gap in the rail fails');
    ms = maps(); for (const [m, xs] of [[0, [34, 35]], [1, [0, 1]]]) for (const x of xs) for (const k of [y - 1, y, y + 1]) ms[m].blocks[k*N + x] = set(ms[m].blocks[k*N + x], 0, k === y - 1 ? 3 : 15); check(rules(ms).some(i => /too short|stops at the seam/.test(i)), 'a short cut under the deck fails');
    ms = maps(); { const t = ms[0].deck.riders[0]; for (const [x] of Deck.seenBy(t)) for (const r of ms[0].deck.seam) if (r !== t.y) ms[0].blocks[r*N + x] = set(ms[0].blocks[r*N + x], 1, 0); } check(rules(ms).includes('a trainer nobody can ride past'), 'a trainer in the only free lane fails');
    ms = maps(); ms[1].deck = { ...ms[1].deck, host:null }; check(rules(ms).includes('no room for who offers the timed ride'), 'a ramp without its timekeeper fails');
    ms = maps(); ms[0].blocks[at([ms[0].deck.ramp.foot[0], ms[0].deck.ramp.foot[1] + 1])] = set(1, 1, 0); check(rules(ms).length > 0, 'an invisible wall before the ramp fails');
  }
}
{ // longer shapes: every tile is there, the floor is railed in, and nobody walks from the bank onto the water
  const names = new Set(load(path.join(__dirname, '..', '..', 'engine', 'cyclingRoad', 'metatiles.json')).metatiles.map(m => m.name).concat('28')); let n = 0, known = true, rails = true, dry = true;
  for (const d of Deck.samples()){ if (!d.lies) continue; n++; const V = d.wide, floor = v => v && !v.coll && [HIGH, BOTH, 0].includes(v.elev), foot = new Set(d.ramps.flatMap(r => r.landing.map(([x, y]) => (y + 1)*V + x)));
    for (const v of Deck.tiles(d).values()) known = known && names.has(v.name);
    for (const [q, v] of d.cells) for (const o of [q - 1, q + 1, q - V, q + V]){ const u = d.cells.get(o); if (!floor(v)) continue;
      if (!foot.has(o) && !(floor(u) || (u && (u.coll || u.elev === Deck.GROUND || u.elev === Deck.WATER)))) rails = false;
      if (v.elev === BOTH && u && u.elev === BOTH && !!d.lies(q % V, (q/V) | 0) !== !!d.lies(o % V, (o/V) | 0)) dry = false; } }
  check(n > 300 && known, `${n} longer shapes over a river use tiles the tileset has`); check(rails, 'their floor is railed in'); check(dry, 'the floor over a bank is shut to whoever is below it');
}
{ // the trainers on a deck, and who offers the timed ride
  let n = 0, most = 0, past = true, straight = true, own = true, lanes = true;
  for (const d of Deck.samples()){ const all = Deck.riders(d, 7), V = d.wide; n++; most = Math.max(most, all.length); own = own && new Set(all.map(t => t.n)).size === all.length || !!d.forks;
    all.forEach((t, i) => { const on = u => Deck.seenBy(u).map(([x, y]) => d.down ? (u.n*N + y)*V + x : y*V + u.n*N + x), seen = on(t), along = u => 'NS'.includes(u.face), inFirst = u => along(u) ? u.x === Deck.linkAt(d, u.n*N + u.y) + 1 : d.down ? d.runs.includes(u.n*N + u.y) : Deck.runsAt(d, u.n*N + u.x).includes(u.y), first = inFirst(t), other = (along(t) ? 1 : V)*(first ? 1 : -1); if (Deck.seenBy(t).some(([x, y]) => x < 0 || x >= N || y < 0 || y >= N)) own = false;
      for (const q of seen){ if (![HIGH, BOTH].includes((d.cells.get(q) || {}).elev)) straight = false; const o = d.cells.get(q + other); if (!o || o.coll || all.some(u => u !== t && on(u).includes(q + other))) past = false; }
      if (d.ramps.some(r => seen.some(q => Math.abs(q % V - r.foot[0]) < 3 && Math.abs(((q/V) | 0) - r.top[0][1]) < 3))) straight = false;
      if (i && !d.forks && first === inFirst(all[i - 1])) lanes = false; }); }
  check(own, `on ${n} shapes no square has more than one trainer, who sees nothing beyond it (at most ${most} on three squares)`); check(straight, 'they stand on straight stretches, away from the ramps'); check(past, 'the other lane is free of them'); check(lanes, 'and they change lanes');
  const field = (...shut) => { const b = Array(N*N).fill(1 | 3 << 12); for (const [x, y] of shut) b[y*N + x] |= 1 << 10; return b; };
  check(JSON.stringify(Deck.host(field(), N, [14, 20])) === '{"x":16,"y":20,"face":"W"}', 'the timekeeper stands beside the ramp and faces who comes to it');
  check(Deck.host(field(...[0, 1, 2].flatMap(k => [12, 13, 16, 17].map(x => [x, 20 + k]))), N, [14, 20]) === null, 'and nowhere where trees stand');
}
{ // town, river, town
  const kb = loadKb(), fx = load(path.join(__dirname, 'fixtures', 'deckTowns.json')), r = runPair(fx, { kb });
  check(JSON.stringify(REGIONS.deckTowns()) === JSON.stringify(fx), 'the fixture of two towns regenerates'); check(r.ok, `solved, all gates pass (${r.reject || r.step})`);
  if (r.ok){
    const own = r.squares.slice(0, 3), look = r.squares.map((q, i) => ({ ...q, blocks:q.blocks.slice(), ports:q.openings, sec:q.secondary, planned:!fx.squares[i].look })), maps = () => look.map(q => ({ ...q, blocks:q.blocks.slice() })), rules = ms => G.gameplay(kb, fx.secondary, ms, fx.seams).issues.map(i => i.rule);
    check(own.every(q => q.secondary === 'cyclingroad' && q.deck) && own.map(q => !!q.deck.ramp).join() === 'true,false,true', 'a deck over all three, with a ramp in each town'); check(own[0].buildings.length === 3 && own[2].buildings.length === 3, 'both towns keep all their buildings');
    check(own.every(q => (q.buildings || []).every(b => { for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) if ((q.blocks[y*N + x] & 0x3ff) >= 512 && !(b.id === 'bikeShop' && (q.blocks[y*N + x] & 0x3ff) >= 768)) return false; return true; })), 'no house stands under it');
    check(rules(maps()).length === 0, 'the gates pass it as it is'); const { ride, walk, swim } = r.gates.gameplay.decks[0]; check(walk === undefined && swim < Infinity, `ride ${ride} steps, the way below ${swim} by Surf`);
    let ms = maps(); delete ms[1].swim; check(rules(ms).includes('a way below the Cycling Road that nobody can walk'), 'a way that needs Surf where no route may ask for it fails');
    ms = maps(); ms[2].deck = { ...ms[2].deck, ramp:undefined }; check(rules(ms).includes('a deck without a ramp at both its ends'), 'a deck without its second ramp fails');
    ms = maps(); for (let y = 0; y < N; y++) for (let x = 14; x < 18; x++) if ((ms[1].blocks[y*N + x] & 0x3ff) < 512 || ms[1].blocks[y*N + x] >> 12 !== 15) ms[1].blocks[y*N + x] |= 1 << 10; for (const y of ms[1].deck.seam) ms[1].blocks[y*N + 15] = (ms[1].blocks[y*N + 15] & 0xfff) | 4 << 12;
    check(rules(ms).includes('no way below the Cycling Road'), 'a river nobody gets across fails');
  }
}
{ // long stretches of open land: over squares joined any way, the way below winds, and nothing is cut off
  const names = new Set(load(path.join(__dirname, '..', '..', 'engine', 'cyclingRoad', 'metatiles.json')).metatiles.map(m => m.name).concat('28')), rows = p => Array.from({ length:5 }, (_, k) => p*4 - 1 + k), ports = [[5, 7], [7, 6], [6, 2], [2, 7], [7, 5]].map(([w, e]) => ({ W:rows(w), E:rows(e) }));
  for (const count of [3, 5]){ let w = null, d = null; const own = ports.slice(0, count), shut = (x, y) => own.some((o, n) => [[o.W, 0], [o.E, N - 1]].some(([l, c]) => Math.abs(x - n*N - c) < 4 && y >= l[0] - 1 && y <= l[4] + 1));
    for (const s of Deck.shapes(5, { count, top:3, foot:N - 4, lies:() => null, shut, known:k => names.has(k), middle:Deck.MIDDLE })){ w = Deck.wind(s, 5, 0, count - 1, own); if (w && !w.short){ d = Deck.wooded(s, [w]); break; } }
    check(d && w.walk >= Deck.LONGER*w.ride, `over ${count} open squares: ride ${w && w.ride} steps, the way below ${w && w.walk}`);
    check(d && [...d.tiles.values()].every(v => names.has(v.name)), 'its rows of trees use tiles the tileset has');
    const treed = x => d.d.hedges.some(h => x >= h && x < h + 4); check(d && [...d.d.cells].every(([q, v]) => v.m !== 781 || !treed(q % d.d.wide)), 'no post comes down in a row of trees'); }
}
{ // swings between the ends of a road from west to east
  const names = new Set(load(path.join(__dirname, '..', '..', 'engine', 'cyclingRoad', 'metatiles.json')).metatiles.map(m => m.name).concat('28')), rows = p => Array.from({ length:5 }, (_, k) => p*4 - 1 + k), own = [[5, 7], [7, 6], [6, 2], [2, 7]].map(([w, e]) => ({ W:rows(w), E:rows(e) }));
  const view = { count:4, top:3, foot:N - 4, lies:() => null, shut:() => false, known:k => names.has(k), middle:Deck.MIDDLE }, swung = snake => [...function*(){ let n = 0; for (const d of Deck.shapes(5, { ...view, snake })){ if (!d.snaking || ++n > 24) return; yield d; } }()];
  const all = swung([true, true, true, true]), rail = new Set([808, 809, 816, 817, 824, 825, 832, 833, 840, 841]), x = b => b + 3;
  check(all.length > 0 && all[0].bends.length > 4, `${all.length} shapes swing, the first with ${all[0] && all[0].bends.length} bends over four squares`);
  check(all.every(d => [...Deck.tiles(d).values()].every(v => names.has(v.name)) && Deck.rideOf(d) > 130), 'each is ridden from end to end, on tiles the tileset has');
  check(all.every(d => d.runs.every((r, i) => { for (let c = i ? x(d.bends[i-1]) + 4 : d.left + 4; c < (i < d.bends.length ? d.bends[i] - 2 : d.right - 4); c++) for (const y of [r, r + 1]) if (rail.has((d.cells.get(y*d.wide + c) || {}).m)) return false; return true; })), 'and no post of a bend stands on the run below it');
  const some = swung([true, true, false, true]); check(some.length > 0 && some.every(d => !d.bends.some(b => b >= 2*N && b < 3*N)), 'none swings over a square that may not, a town or a river');
  let w = null; for (const d of all){ w = Deck.wind(d, 5, 0, 3, own); if (w && !w.short) break; } check(w && w.walk >= Deck.LONGER*w.ride, `below one of them the way still winds: ride ${w && w.ride} steps, walk ${w && w.walk}`);
}
{ // from north to south: over open land, and from a town over a river to another town
  const names = new Set(load(path.join(__dirname, '..', '..', 'engine', 'cyclingRoad', 'metatiles.json')).metatiles.map(m => m.name).concat('28')), own = Deck.samples(), downs = [...own].filter(d => d.down);
  check(downs.length > 0 && downs.every(d => [...Deck.tiles(d).values()].every(v => names.has(v.name))), `${downs.length} decks from north to south use tiles the tileset has`);
  const swings = downs.map(d => d.runs.length - 2); check(Math.max(...swings) > 1 && downs.some(d => d.lies && d.runs.slice(1, -1).some(r => d.lies(18, r) === 'f')), 'they swing from side to side, over a river too');
  check(downs.every(d => [...d.poles.keys()].every(q => !d.lies || !/^[ns]$/.test(d.lies(q % d.wide, (q/d.wide) | 0) || ''))), 'no post stands on a bank'); check(downs.every(d => d.free.size > 0 && [...d.free].every(y => [...d.poles.keys()].every(q => ((q/d.wide) | 0) !== y || Math.abs(q % d.wide - Deck.linkAt(d, y) - 2) > 3))), 'nor in the rows where they pass beneath');
  for (const name of ['deckSouth', 'deckRiverSouth']){
    const kb = loadKb(), fx = load(path.join(__dirname, 'fixtures', `${name}.json`)), r = runPair(fx, { kb }), river = name === 'deckRiverSouth';
    check(JSON.stringify(REGIONS[name]()) === JSON.stringify(fx), `the fixture ${name} regenerates`); check(r.ok, `solved, all gates pass (${r.reject || r.step})`); if (!r.ok) continue;
    const { ride, walk, swim } = r.gates.gameplay.decks[0], maps = () => r.squares.map((q, i) => ({ ...q, blocks:q.blocks.slice(), ports:q.openings, sec:q.secondary, planned:!fx.squares[i].look })), rules = ms => G.gameplay(kb, fx.secondary, ms, fx.seams).issues.map(i => i.rule);
    check(river ? walk === undefined && swim < Infinity : walk >= Deck.LONGER*ride, `ride ${ride} steps, the way below ${river ? `${swim} by Surf` : walk}`); check(r.squares.filter(q => q.deck).map(q => !!q.deck.ramp).join() === 'true,false,false,true', 'a ramp in the first square and in the last');
    const ms = maps(), n = ms.findIndex(m => m.deck && !m.deck.ramp); for (const x of ms[n].deck.seam) ms[n].blocks[(N - 1)*N + x] |= 1 << 10; check(rules(ms).length > 0, 'a deck shut at a seam fails'); }
}
{ // round all four kinds of corner
  const names = new Set(load(path.join(__dirname, '..', '..', 'engine', 'cyclingRoad', 'metatiles.json')).metatiles.map(m => m.name).concat('28')), sides = ['N', 'S'];
  for (const [a, b] of [[null, 'N'], [null, 'S'], ['N', null], ['S', null], ['N', 'S'], ['S', 'N']]){ const turns = [a, b].map(side => side && { side }); let n = 0, known = true, led = true;
    for (const d of Deck.shapes(3, { count:3, top:3, foot:N - 4, lies:() => null, shut:() => false, known:k => names.has(k), turns, columns:[[5, 30], [8, 32]] })){ if (++n > 12) break;
      if (![...Deck.tiles(d).values()].every(v => names.has(v.name))) known = false; if (!(Deck.rideOf(d) > 60)) led = false; }
    check(n > 0 && known && led, `a leg that leaves by ${[a, b].map(s => s || 'a ramp').join(' and ')} is ridden from end to end, on tiles the tileset has (${Math.min(n, 12)} shapes)`); }
  const squares = [[2, 0, true, 'S'], [1, 0, true], [0, 0, true], [2, 1, 'down'], [2, 2, true, 'N'], [1, 2, true]].map(([x, y, deck, turn]) => ({ x, y, deck, turn })), seams = [[2, 1, 'E'], [1, 0, 'E'], [0, 3, 'S'], [3, 4, 'S'], [5, 4, 'E']].map(([a, b, side]) => ({ a, b, side }));
  check(Deck.roadsOf(squares, seams).join('|') === '2,1,0,3,4,5', 'its squares come in order, also where it turns back west'); check(!Deck.roadsOf(squares.map(q => ({ ...q, turn:undefined })), seams).some(r => r.length > 3), 'without the corners it falls apart');
  const kb = loadKb(), fx = load(path.join(__dirname, 'fixtures', 'deckCorners.json')), r = runPair(fx, { kb }); check(JSON.stringify(REGIONS.deckCorners()) === JSON.stringify(fx), 'the fixture deckCorners regenerates'); check(r.ok, `solved, all gates pass (${r.reject || r.step})`);
  if (r.ok){ const { ride, walk, seam } = r.gates.gameplay.decks[0], maps = () => r.squares.map(q => ({ ...q, deck:{ ...q.deck }, blocks:q.blocks.slice(), ports:q.openings, sec:q.secondary, planned:true })), rules = ms => G.gameplay(kb, fx.secondary, ms, fx.seams).issues.map(i => i.rule);
    check(seam.split('|').length === 10 && walk >= Deck.LONGER*ride, `one road over ten squares: ride ${ride} steps, walk ${walk}`); check(r.squares.map(q => q.deck.turn ? q.deck.turn.side : '').join('') === 'SNNS' && r.squares.map(q => +!!q.deck.ramp).join('') === '1000000001', 'four corners, and a ramp at either end');
    for (const side of sides){ const ms = maps(), q = ms.find(m => m.deck.turn && m.deck.turn.side === side); for (const x of q.deck.turn.seam) q.blocks[(side === 'N' ? 0 : N - 1)*N + x] |= 1 << 10; check(rules(ms).includes('a deck that stops at the seam'), `a corner shut where it leaves ${side === 'N' ? 'north' : 'south'} fails`); } }
}
const set3 = () => 1 | 3 << 12;      // plain grass
{ // where the road parts in two
  const kb = loadKb(), fx = load(path.join(__dirname, 'fixtures', 'deckFork.json')), plans = [], wind = Deck.wind; Deck.wind = (...a) => { const w = wind(...a); if (w) plans.push([a[0], w]); return w; }; const r = runPair(fx, { kb }); Deck.wind = wind;
  check(JSON.stringify(REGIONS.deckFork()) === JSON.stringify(fx), 'the fixture deckFork regenerates'); check(r.ok, `solved, all gates pass (${r.reject || r.step})`);
  const [d, under] = plans.filter(([d, w]) => d.forks && !w.short).pop() || []; check(!!d, 'its road forks');
  if (r.ok && d){ const [f] = d.forks, { ride, walk } = r.gates.gameplay.decks[0], maps = () => r.squares.map(q => ({ ...q, blocks:q.blocks.slice(), ports:q.openings, sec:q.secondary, planned:true })), rules = ms => G.gameplay(kb, fx.secondary, ms, fx.seams).issues.map(i => i.rule);
    check(walk >= Deck.LONGER*ride, `ride ${ride} steps, walk ${walk}`); check(f.bends.length > 1 && d.bends.filter(b => b > f.L && b < f.R).length > 1, 'both ways have bends of their own');
    // each way alone leads from ramp to ramp: shut in the middle, the other still does
    const mid = (f.L + f.R) >> 1, [own, other] = Deck.runsAt(d, mid), shut = y => { const c = { ...d, cells:new Map(d.cells) }; for (const k of [0, 1]) c.cells.set((y + k)*d.wide + mid, { m:786, coll:1, elev:0 }); return c; }; check(Deck.rideOf(shut(own)) > 0 && Deck.rideOf(shut(other)) > 0, 'either way leads to the other ramp');
    const forked = r.squares.flatMap((q, i) => (q.deck.riders || []).filter(t => t.fork).map(t => ({ ...t, n:i }))), lengths = [shut(other), shut(own)].map(Deck.rideOf), ways = [own, other].map((_, i) => forked.filter(t => { const at = t.n*N + t.x; return Math.abs(Deck.runsAt(d, at)[i] + 0.5 - t.y) < 1; }).length);
    check(ways[0] + ways[1] === 3 && ways[lengths[0] <= lengths[1] ? 0 : 1] === 2, `two trainers on the shorter way, one on the longer (${ways.join(' and ')}; ${lengths.join(' and ')} steps)`);
    check(r.squares.some(q => q.deck.seam.length === 4), 'both ways go over a seam'); const ms = maps(), m = ms.find(q => q.deck.seam.length === 4); m.blocks[m.deck.seam[3]*N + N - 1] |= 1 << 10; check(rules(ms).includes('a deck that stops at the seam'), 'one of them shut there fails'); }
}
{ // no tree has its top cut off by the deck: where trees stand right under it, they go on north of it
  const TREE = [22, 23, 198, 199]; for (const name of ['deckFork', 'deckMixed', 'deckTowns']){ const r = runPair(load(path.join(__dirname, 'fixtures', `${name}.json`)), { kb:loadKb() }); let cut = 0;
    for (const q of r.ok ? r.squares.filter(q => q.deck) : []) for (let c = N; c < N*N; c++) if (TREE.includes(q.blocks[c] & 0x3ff)){ let o = c - N; while (o >= 0 && (q.blocks[o] & 0x3ff) >= 512) o -= N; if (o >= 0 && o !== c - N && !TREE.includes(q.blocks[o] & 0x3ff)) cut++; }
    check(r.ok && cut === 0, `${name}: no tree's top is cut off by the deck`); }
}
for (const [name, towns] of [['deckRoute', 0], ['deckMixed', 2]]){
  const kb = loadKb(), fx = load(path.join(__dirname, 'fixtures', `${name}.json`)), r = runPair(fx, { kb });
  check(JSON.stringify(REGIONS[name]()) === JSON.stringify(fx), `the fixture ${name} regenerates`); check(r.ok, `solved, all gates pass (${r.reject || r.step})`); if (!r.ok) continue;
  const { ride, walk } = r.gates.gameplay.decks[0], maps = () => r.squares.map(q => ({ ...q, blocks:q.blocks.slice(), ports:q.openings, sec:q.secondary, planned:true })), rules = ms => G.gameplay(kb, fx.secondary, ms, fx.seams).issues.map(i => i.rule);
  check(walk >= (towns ? 1.25 : Deck.LONGER)*ride, `ride ${ride} steps, walk ${walk}`); check(rules(maps()).length === 0, 'the gates pass it as it is');
  // without its trees the way below runs straight
  const ms = maps(); for (const m of ms) if (m.deck) for (let y = 2; y < N - 2; y++) for (let x = 0; x < N; x++) if ([198, 199, 214, 215].includes(m.blocks[y*N + x] & 0x3ff) || (m.blocks[y*N + x] >> 10 & 3 && (m.blocks[y*N + x] & 0x3ff) < 512 && !m.buildings)) m.blocks[y*N + x] = set3(m.blocks[y*N + x]);
  check(rules(ms).includes('a way below the Cycling Road that is too short'), 'without its trees the way below is too short');
}
console.log(failures ? `\n${failures} failed` : '\nall passed'); process.exit(failures ? 1 : 0);
