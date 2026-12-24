// O8a: the route plan made ready for water. The kept planner (overworldGen.js planRoutes) draws paths over river cells
// without saying how they get across. This re-routes each square's path and trails on the same 9×9 cells so that water is
// only ever crossed straight, bank to bank, where a bridge fits; everything else it planned (ports, junction, beats)
// stays. Reads mass and river from planMasses. A square whose ports can't be joined this way is a plan error.
'use strict';
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]], SIDES = ['E', 'S', 'W', 'N'];
const COST = { meadow:1, forest:2.2, other:1.5, bridge:14, swim:60, onPath:0.25, turn:0.3 };
const MIN_BANKS = 0.75;                          // share of a square's land on banks its paths reach
const MAX_SPAN = 2;                              // river cells one bridge may span (8 tiles; Route 104's longest is 13)

// Ports the plan put in or right behind water slide along their edge to the nearest place where both squares have dry
// ground (proto-1's rule, 2026-11-25). squares: planRoutes squares with their masses; changes nothing, returns new ports.
function slidePorts(squares, per){
  const at = new Map(squares.map(q => [`${q.x},${q.y}`, q])), ports = new Map(squares.map(q => [q, { ...q.ports }]));
  const dry = (q, x, y) => { for (let j = -1; j <= 0; j++) for (let i = -1; i <= 0; i++){ const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && q.mass[Y*per + X] === 4) return false; } return true; };
  for (const q of squares) for (const [side, mate, dx, dy] of [['E', 'W', 1, 0], ['S', 'N', 0, 1]]){
    const o = at.get(`${q.x + dx},${q.y + dy}`), t = q.ports[side]; if (t === undefined || !o || o.ports[mate] === undefined) continue;
    const fits = k => [0, 1].every(d => dx ? dry(q, per - 1 - d, k) && dry(o, d, k) : dry(q, k, per - 1 - d) && dry(o, k, d));
    let best = null; for (let k = 2; k <= per - 3; k++) if (fits(k) && (best === null || Math.abs(k - t) < Math.abs(best - t))) best = k;
    if (best === null) throw new Error(`squares (${q.x}, ${q.y}) and (${o.x}, ${o.y}): no dry place on their shared edge for the route`);
    ports.get(q)[side] = best; ports.get(o)[mate] = best;
  }
  return squares.map(q => ports.get(q));
}

// q: a planRoutes square. mass: its 81 plan masses (4 = water). Returns { path, trail, crossings } or throws. With 'swim', water too
// wide for a bridge is crossed as well, straight from bank to bank by Surf: then also { landings, swim }, the shores the way leaves and
// lands on, and the openings by what joins them on foot. swim 'only': no bridges at all.
function crossWater(q, mass, per, newPorts = q.ports, swim = false){
  const wet = c => mass[c] === 4, xy = c => [c % per, (c/per) | 0], id = (x, y) => y*per + x, inside = (x, y) => x >= 0 && y >= 0 && x < per && y < per;
  const isWet = (x, y) => inside(x, y) && wet(id(x, y));
  // a road keeps to the top-left of its cells, so it needs dry ground on those sides; a trail fits any land cell
  // the four corners of a square stay clear: they hold the scenery trees all four neighbours share (solver.js scenery)
  const corner = c => { const [x, y] = xy(c); return (x < 2 || x > per - 3) && (y < 2 || y > per - 3); };
  const trailFits = c => !wet(c) && !corner(c);
  const roadFits = c => { const [x, y] = xy(c); return trailFits(c) && !isWet(x - 1, y) && !isWet(x, y - 1) && !isWet(x - 1, y - 1); };
  const base = c => mass[c] === 0 ? COST.meadow : mass[c] === 1 ? COST.forest : COST.other;
  const path = new Set(), trail = new Set(), crossings = new Map(), swims = new Map();
  const name = (cells, dir) => `${dir}:${cells.join()}`;
  const route = (from, to, isRoad) => {
    const fits = isRoad ? roadFits : trailFits;
    const D = new Map([[from, 0]]), P = new Map(), open = [[0, from]], done = new Set();
    if (!fits(from) || !fits(to)) throw new Error(`square (${q.x}, ${q.y}): cell ${fits(from) ? to : from} is no place for a ${isRoad ? 'road' : 'trail'} (water)`);
    while (open.length){
      open.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const [d, c] = open.shift(); if (done.has(c)) continue; done.add(c); if (c === to) break;
      const [x, y] = xy(c), prev = P.has(c) ? P.get(c).step : null;
      DIRS.forEach(([dx, dy], k) => {
        const turn = prev !== null && prev !== k ? COST.turn : 0;
        const step = (cells, cost, cross) => { const n = cells[cells.length - 1], nd = d + cost + turn; if (nd < (D.has(n) ? D.get(n) : Infinity) - 1e-9){ D.set(n, nd); P.set(n, { from:c, cells, step:k, cross }); open.push([nd, n]); } };
        const at = j => [x + dx*j, y + dy*j];
        if (inside(...at(1)) && fits(id(...at(1)))){ const n = id(...at(1)); step([n], base(n)*(path.has(n) ? COST.onPath : 1), null); }
        // by Surf: straight over any stretch of water; where a road can't end right at a bank, it runs on a cell further
        if (swim){
          const a = isWet(...at(1)) ? 0 : inside(...at(1)) && !fits(id(...at(1))) && trailFits(id(...at(1))) && isWet(...at(2)) ? 1 : -1; let b = a + 1; while (isWet(...at(b))) b++;
          const lands = j => inside(...at(j)) && fits(id(...at(j))), e = lands(b) ? b : lands(b + 1) ? b + 1 : 0;
          if (a >= 0 && e && inside(...at(b)) && trailFits(id(...at(b)))){ const n = id(...at(a)), m = id(...at(b)), key = `${Math.min(n, m)}-${Math.max(n, m)}`;
            step(Array.from({ length:e }, (_, j) => id(...at(j + 1))), swims.has(key) ? 1 : COST.swim + b, { key, swim:[{ cell:n, side:SIDES[k] }, { cell:m, side:SIDES[(k + 2) % 4] }] }); }
        }
        // a bridge: straight over 1 to MAX_SPAN river cells. The bank south or east of it is a cell the road can only
        // cross straight (its lane touches the water), so that one is part of the step, whichever way it is walked
        if (swim === 'only') return;
        const lead = dx + dy < 0 ? 1 : 0;
        if (lead && (!inside(...at(1)) || isWet(...at(1)))) return;
        let span = 0; while (span < MAX_SPAN + 1 && isWet(...at(lead + span + 1))) span++;
        if (!span || span > MAX_SPAN || !fits(c)) return;
        const first = lead, last = lead + span + 1, end = last + (lead ? 0 : 1);     // the two banks, and where the step lands
        if (!inside(...at(last)) || isWet(...at(last)) || !inside(...at(end)) || !fits(id(...at(end)))) return;
        const side = dx ? [0, 1] : [1, 0];                                  // both banks run straight past the bridge
        const straight = [-1, 1].every(s => { const o = j => [at(j)[0] + side[0]*s, at(j)[1] + side[1]*s];
          return inside(...o(first)) && !isWet(...o(first)) && !isWet(...o(last)) && Array.from({ length:span }, (_, j) => isWet(...o(first + j + 1))).every(Boolean); });
        if (!straight) return;
        const cells = Array.from({ length:end }, (_, j) => id(...at(j + 1))), river = cells.filter(wet).sort((a, b) => a - b), dir = dx ? 'EW' : 'NS', key = name(river, dir);
        step(cells, crossings.has(key) ? 1 : COST.bridge, { dir, cells:river, key });
      });
    }
    if (!done.has(to)) throw new Error(`square (${q.x}, ${q.y}): no way from cell ${from} to cell ${to} that crosses the water straight`);
    const cells = [from];
    const back = []; for (let c = to; c !== from; c = P.get(c).from) back.push(P.get(c));
    for (const s of back.reverse()){ cells.push(...s.cells); if (s.cross && s.cross.swim) swims.set(s.cross.key, s.cross.swim); else if (s.cross) crossings.set(s.cross.key, { dir:s.cross.dir, cells:s.cross.cells }); }
    return cells;
  };
  const portCell = (s, from = newPorts) => { const t = from[s]; return s === 'E' ? id(per - 1, t) : s === 'W' ? id(0, t) : s === 'S' ? id(t, per - 1) : id(t, 0); };
  const old = new Set(q.path), sides = Object.keys(q.ports), ports = sides.map(s => portCell(s));
  const roadPorts = sides.filter(s => old.has(portCell(s, q.ports))).map(s => portCell(s));
  const nearest = c => {                                                    // the closest inner cell a road fits
    if (roadFits(c)) return c;
    const [hx, hy] = xy(c); let best = null, bd = Infinity;
    for (let y = 1; y <= per - 2; y++) for (let x = 1; x <= per - 2; x++){ const d = Math.abs(x - hx) + Math.abs(y - hy); if (roadFits(id(x, y)) && d < bd){ bd = d; best = id(x, y); } }
    if (best === null) throw new Error(`square (${q.x}, ${q.y}): no dry cell for a road`);
    return best;
  };
  let hub = q.junction ? id(q.junction[0], q.junction[1]) : null;
  if (hub !== null) hub = nearest(hub);
  const ends = [...roadPorts, ...(q.cells || []).filter(e => old.has(e.c) && !roadPorts.includes(e.c) && (e.deadEnd || e.kind)).map(e => nearest(e.c))];
  const link = (a, b) => { for (const c of route(a, b, true)) path.add(c); };
  if (hub !== null) for (const e of ends) link(e, hub);
  else for (let i = 1; i < ends.length; i++) link(ends[0], ends[i]);
  if (!path.size) for (const e of ends) path.add(e);
  // trails: every trail end the plan had, joined to the nearest part of what is there
  const oldPort = new Set(sides.map(s => portCell(s, q.ports)));
  const oldTrail = new Set([...q.trail.filter(c => !oldPort.has(c)), ...ports.filter(c => !roadPorts.includes(c))]), net = () => new Set([...path, ...trail]);
  const deg = c => { const [x, y] = xy(c); return DIRS.filter(([dx, dy]) => inside(x + dx, y + dy) && (oldTrail.has(id(x + dx, y + dy)) || old.has(id(x + dx, y + dy)))).length; };
  for (const c of [...oldTrail].filter(c => trailFits(c) && (deg(c) <= 1 || ports.includes(c))).sort((a, b) => a - b)){
    const N = net(); if (N.has(c)) continue;
    if (!N.size){ trail.add(c); continue; }
    const [x, y] = xy(c), order = [...N].filter(p => !wet(p)).sort((a, b) => { const d = p => Math.abs(xy(p)[0] - x) + Math.abs(xy(p)[1] - y); return d(a) - d(b) || a - b; });
    for (const p of order.slice(0, 6)){ try { for (const s of route(p, c, false)) if (!path.has(s)) trail.add(s); break; } catch (e){ /* the next nearest */ } }
  }
  // every opening is on the one net of paths and trails
  { const N = net(), start = ports.find(c => N.has(c)), got = new Set([start]), todo = [start];
    while (todo.length){ const [x, y] = xy(todo.pop()); for (const [dx, dy] of DIRS){ const n = id(x + dx, y + dy); if (inside(x + dx, y + dy) && N.has(n) && !got.has(n)){ got.add(n); todo.push(n); } } }
    for (const [i, c] of ports.entries()) if (!got.has(c)) throw new Error(`square (${q.x}, ${q.y}): no way to its ${sides[i]} opening that crosses the water straight`); }
  // a river that cuts the square off from its own far bank: a trail crosses it, largest cut-off bank first, until the
  // paths are on banks holding MIN_BANKS of the land (the player must be able to reach a share of every square)
  const land = Array.from({ length:per*per }, (_, c) => c).filter(c => !wet(c)), bankOf = new Map();
  for (const c of land) if (!bankOf.has(c)){ const todo = [c]; bankOf.set(c, c);
    while (todo.length){ const [x, y] = xy(todo.pop()); for (const [dx, dy] of DIRS){ const X = x + dx, Y = y + dy, n = id(X, Y); if (inside(X, Y) && !wet(n) && !bankOf.has(n)){ bankOf.set(n, c); todo.push(n); } } } }
  for (const skip = new Set();;){
    const on = new Set([...net()].filter(c => !wet(c)).map(c => bankOf.get(c)));
    if (!on.size || land.filter(c => on.has(bankOf.get(c))).length >= MIN_BANKS*land.length) break;
    const cut = new Map(); for (const c of land) if (!on.has(bankOf.get(c)) && !skip.has(bankOf.get(c))) cut.set(bankOf.get(c), [...(cut.get(bankOf.get(c)) || []), c]);
    if (!cut.size) break;
    const [bank, cells] = [...cut].sort((a, b) => b[1].length - a[1].length || a[0] - b[0])[0]; skip.add(bank);
    const mid = [0, 1].map(i => cells.reduce((t, c) => t + xy(c)[i], 0)/cells.length), away = c => Math.abs(xy(c)[0] - mid[0]) + Math.abs(xy(c)[1] - mid[1]);
    const inner = c => { const [x, y] = xy(c); return x > 0 && y > 0 && x < per - 1 && y < per - 1; };
    const goals = cells.filter(c => inner(c) && trailFits(c)).sort((a, b) => away(a) - away(b) || a - b).slice(0, 6);
    const from = [...net()].filter(c => trailFits(c)).sort((a, b) => a - b);
    let best = null;
    for (const g of goals) for (const p of from){ if (best) break; try { best = route(p, g, false); } catch (e){ /* the next pair */ } }
    if (best) for (const s of best) if (!path.has(s)) trail.add(s);
  }
  if (swims.size){                                                            // nothing is drawn on the water that is swum
    const over = new Set([...crossings.values()].flatMap(c => c.cells)); for (const S of [path, trail]) for (const c of [...S]) if (wet(c) && !over.has(c)) S.delete(c);
    const N = net(), group = new Map(), groups = [];
    for (const [i, c0] of ports.entries()){ if (!group.has(c0)){ const g = []; groups.push(g); group.set(c0, g); const todo = [c0]; while (todo.length){ const [x, y] = xy(todo.pop()); for (const [dx, dy] of DIRS){ const n = id(x + dx, y + dy); if (inside(x + dx, y + dy) && N.has(n) && !group.has(n)){ group.set(n, g); todo.push(n); } } } }
      group.get(c0).push(sides[i]); }
    return { path:[...path], trail:[...trail], junction:hub === null ? null : xy(hub), crossings:[...crossings.values()], landings:[...swims.values()].flat(), swim:groups };
  }
  return { path:[...path], trail:[...trail], junction:hub === null ? null : xy(hub), crossings:[...crossings.values()] };
}

module.exports = { crossWater, slidePorts, MAX_SPAN };
