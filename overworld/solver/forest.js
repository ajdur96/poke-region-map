// D4: the parts of a deep forest: its edge, its interior and its heart, walked one after another. Drawn the way Petalburg Woods
// is: trees two tiles wide and two deep on one grid, so they join into large blocks with twisty passages between them, some wide
// and some very narrow. Only neighbour pairs Emerald shows (rules-cave.json, 'woods'); a draw that needs another is thrown
// away and drawn anew. How big, how winding, how much grass: overworld/dungeonStyles.json. Browser-loadable (OverworldForest).
//
//   passages  a maze from clearing to clearing, with some loops; each passage one, two or three trees wide
//   gates     a dirt path two tiles wide between two short fences, as Petalburg Woods has them, on to the edge of the map. The player
//             walks out of one going north or south and comes in at the next part's going the same way
//   grass     tall grass over most of the ground; the tile behind a tree is walked on under its crown, as in Emerald, but not behind a gate's fence
//   ledges    jumped off to the south, right across a passage where there is another way round, else in the open;
//             from every tile every other can still be reached
//   ponds     in clearings, with a tile of ground or more all round
// The second look is Team Aqua's dark pines (engine/shadyForest), drawn the same way: some trees are green among the blue ones, and stumps and dead trees stand on open ground.
(function (root){
'use strict';

const DRAWS = 300, SIDE = 2, END = 3;            // trees kept round a part: at its sides, and above and below
const OPEN = 1, TREE = 0, PATH = 2, STEP = { N:[0, -1], S:[0, 1], W:[-1, 0], E:[1, 0] };
const LEAD = 0.75, TURN = 0.7;                    // how well a part with a second door must lead towards it; the gate asks for TURN

function rng(seed){ let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; }

// The sides a part is entered and left by. The way in from outdoors and a second way out open to the south, as every door does
// outdoors; a part left to the north is followed by one entered from the south, and the other way round.
function sides(k, last, heading){
  const south = heading && heading[1] > 0 && Math.abs(heading[1]) >= Math.abs(heading[0]), flat = heading && Math.abs(heading[1]) < Math.abs(heading[0]);
  const on = k === last ? 'S' : south || (flat && k % 2) ? 'S' : 'N';
  if (k === 0) return ['S', on];
  const before = sides(k - 1, last, heading)[1]; return [before === 'N' ? 'S' : 'N', on];
}

// One part: { w, h, cells:[metatile, collision, elevation] by tile, ways, ledges, lakes, walked } or null
function part(L, style, k, heading, seed){
  const legal = L.legal || (L.legal = [L.east, L.south].map(p => new Set(p.map(([a, b]) => a*1024 + b))));
  for (let n = 0; n < DRAWS; n++){ const f = draw(L, style, k, heading, rng((seed + n*7919) >>> 0), legal); if (f){ f.draws = n + 1; return f; } }
  return null;
}

function draw(L, style, k, heading, r, legal){
  const [w, h] = style.floors[k], U = w >> 1, V = h >> 1, last = style.floors.length - 1, pick = v => (Array.isArray(v) ? v[k] : v);
  const int = (a, b) => a + Math.floor(r()*(b - a + 1)), at = (i, j) => j*U + i, no = why => { if (style.why) style.why(why); return null; };
  const unit = new Uint8Array(U*V), fixed = new Uint8Array(U*V), set = (i, j, v) => { unit[at(i, j)] = v; fixed[at(i, j)] = 1; };
  const [from, to] = sides(k, last, heading), leaves = k < last || !!heading;

  // the two gates, each with its path to the edge of the map
  const spot = side => ({ side, i:int(SIDE + 2, U - SIDE - 3), j:side === 'N' ? (heading ? int(END, V - END - 4) : END) : heading ? int(END + 3, V - END - 1) : V - END - 1 });
  const gates = []; for (let t = 0, best = null; t < 300; t++){
    const a = spot(from), b = leaves ? spot(to) : null; if (!b){ gates.push(a); break; }
    const v = [2*(b.i - a.i), 2*(b.j - a.j)], far = Math.hypot(...v), lead = heading ? (v[0]*heading[0] + v[1]*heading[1])/far/Math.hypot(...heading) : 1;
    const path = g => (g.side === 'N' ? g.j - END : V - END - 1 - g.j), crossing = (g, o) => Math.abs(g.i - o.i) < 6 && (g.side === 'S' ? o.j > g.j - 3 : o.j < g.j + 3);
    if (lead >= LEAD && far >= 0.55*Math.min(w, h) && !crossing(a, b) && !crossing(b, a) && (!best || path(a) + path(b) < best.cost)) best = { cost:path(a) + path(b), a, b };
    if (best && (!heading || t === 299)){ gates.push(best.a, best.b); break; }
  }
  if (!gates.length) return no('no place for its gates');
  for (const { side, i, j } of gates){ const s = side === 'N' ? -1 : 1;
    for (let v = j + s; v >= 0 && v < V; v += s) for (let u = i - 2; u <= i + 2; u++) set(u, v, u === i ? PATH : TREE);
    for (let u = i - 1; u <= i + 1; u++) for (const v of [j, j - s]) set(u, v, OPEN);
    set(i - 2, j, TREE); set(i + 2, j, TREE); }

  // a swamp has no passages: all of it is open but for trees that stand alone or by twos and threes, and an uneven edge
  function openUp(){
    carve(0, 0, U, V); for (let n = 0; n < 40 && glades.length < 6; n++){ const a = int(...style.clearingWidth), b = int(...style.clearingHeight), x = int(SIDE + 1, U - SIDE - a - 1), y = int(END + 1, V - END - b - 1); if (!glades.some(g => x < g[0] + g[2] + 1 && g[0] < x + a + 1 && y < g[1] + g[3] + 1 && g[1] < y + b + 1)) glades.push([x, y, a, b]); }
    const plant = (i, j) => { if (i >= SIDE && j >= END && i < U - SIDE && j < V - END && !fixed[at(i, j)] && !glades.some(([x, y, a, b]) => i >= x && i < x + a && j >= y && j < y + b)) unit[at(i, j)] = TREE; };
    for (let i = SIDE; i < U - SIDE; i++) for (const [j, s] of [[END, 1], [V - END - 1, -1]]) if (r() < 0.45){ plant(i, j); if (r() < 0.4) plant(i, j + s); }
    for (let j = END; j < V - END; j++) for (const [i, s] of [[SIDE, 1], [U - SIDE - 1, -1]]) if (r() < 0.45){ plant(i, j); if (r() < 0.4) plant(i + s, j); }
    for (let n = Math.round(style.trees*U*V); n > 0; n--){ const i = int(SIDE, U - SIDE - 1), j = int(END, V - END - 1); plant(i, j); if (r() < 0.2) plant(i + (r() < 0.5 ? 1 : -1), j); }
    const met = new Set([at(gates[0].i, gates[0].j)]); for (const c of met) for (const d of [1, -1, U, -U]) if (unit[c + d] === OPEN) met.add(c + d); unit.forEach((v, c) => { if (v === OPEN && !met.has(c) && !fixed[c]) unit[c] = TREE; });          // no pocket behind the trees
  }
  // clearings on a loose grid, and passages between them: a maze first, then loops
  const carve = (i0, j0, i1, j1) => { for (let j = Math.max(END, Math.min(j0, j1)); j <= Math.min(V - END - 1, Math.max(j0, j1)); j++) for (let i = Math.max(SIDE, Math.min(i0, i1)); i <= Math.min(U - SIDE - 1, Math.max(i0, i1)); i++) if (!fixed[at(i, j)]) unit[at(i, j)] = OPEN; };
  const [px, py] = style.pitch, nx = Math.max(2, Math.floor((U - 2*SIDE)/px)), ny = Math.max(2, Math.floor((V - 2*END)/py)), sx = (U - 2*SIDE)/nx, sy = (V - 2*END)/ny, nodes = [];
  for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) nodes.push([SIDE + Math.floor((a + 0.2 + 0.6*r())*sx), END + Math.floor((b + 0.2 + 0.6*r())*sy)]);
  const width = () => { let v = r()*style.passages.reduce((a, b) => a + b, 0), n = 0; while (n < 2 && (v -= style.passages[n]) >= 0) n++; return n; };          // 0, 1 or 2 trees more than one
  const join = ([ax, ay], [bx, by], t = width()) => { const u = width() && t; if (r() < 0.5){ carve(ax, ay, bx + (bx >= ax ? u : -u), ay + t); carve(bx, ay, bx + u, by); } else { carve(ax, ay, ax + u, by); carve(ax, by, bx, by + t); } };
  const seen = new Set([int(0, nodes.length - 1)]), way = [...seen], loops = [];
  const beside = n => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [n % nx + a, ((n/nx) | 0) + b]).filter(([a, b]) => a >= 0 && b >= 0 && a < nx && b < ny).map(([a, b]) => b*nx + a);
  while (way.length){ const n = way[way.length - 1], next = beside(n).filter(m => !seen.has(m)); if (!next.length){ way.pop(); continue; } const m = next[Math.floor(r()*next.length)]; seen.add(m); way.push(m); join(nodes[n], nodes[m]); }
  for (let n = 0; n < nodes.length; n++) for (const m of beside(n)) if (m > n && r() < style.loops) join(nodes[n], nodes[m]);
  const glades = []; if (style.trees) openUp(); else for (const [i, j] of nodes) if (r() < style.clearings){ const a = int(...style.clearingWidth), b = int(...style.clearingHeight), x = i - (a >> 1), y = j - (b >> 1); carve(x, y, x + a - 1, y + b - 1); glades.push([x, y, a, b]); }
  for (const { side, i, j } of gates){ const s = side === 'N' ? 1 : -1, near = nodes.filter(n => (n[1] - j)*s > 1).sort((a, b) => Math.hypot(a[0] - i, a[1] - j) - Math.hypot(b[0] - i, b[1] - j))[0]; if (!near) return no('a gate with nothing beyond it'); carve(i, j + 2*s, i, near[1]); carve(i, near[1], near[0], near[1]); }
  // two trees never meet by a corner alone: Emerald's don't
  const free = (i, j) => i >= 0 && j >= 0 && i < U && j < V && unit[at(i, j)] !== TREE;
  for (let again = 1; again;){ again = 0; for (let j = 0; j < V - 1; j++) for (let i = 0; i < U - 1; i++) for (const [a, b, c, d] of [[[i, j], [i + 1, j + 1], [i + 1, j], [i, j + 1]], [[i + 1, j], [i, j + 1], [i, j], [i + 1, j + 1]]]) if (!free(...a) && !free(...b) && free(...c) && free(...d)){
    const o = [a, b].find(p => !fixed[at(...p)] && p[0] >= SIDE && p[0] < U - SIDE && p[1] >= END && p[1] < V - END); if (!o) return no('trees that meet by a corner'); unit[at(...o)] = OPEN; again = 1; } }

  // tiles
  const id = new Uint16Array(w*h), T = L.tree, tile = (x, y) => y*w + x, soft = new Set(L.mud ? [...Object.values(L.mud), L.mudWet] : []), ground = c => id[c] === L.grass || id[c] === L.tall || id[c] === L.tallFoot || soft.has(id[c]);
  const two = v => (Array.isArray(v) ? v : [v, v]);          // a tile, or its west and its east half
  const mid = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : id[y*w + x]);
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++){
    const v = unit[at(i, j)], up = j ? unit[at(i, j - 1)] : TREE, down = j < V - 1 ? unit[at(i, j + 1)] : TREE, left = free(i - 1, j), right = free(i + 1, j), x = 2*i, y = 2*j, put = (a, b, c, d) => { id[tile(x, y)] = a; id[tile(x + 1, y)] = b; id[tile(x, y + 1)] = c; id[tile(x + 1, y + 1)] = d; };
    if (v === PATH) put(...two(L.path), ...two(L.path));
    else if (v === TREE) put(up === OPEN && left ? T.topW : T.top[0], up === OPEN && right ? T.topE : T.top[1], ...(down === OPEN ? [left ? T.footW : T.foot[0], right ? T.footE : T.foot[1]] : T.body));
    else put(L.grass, L.grass, ...(down === TREE ? T.crown : [L.grass, L.grass]));
  }
  for (const { side, i, j } of gates){ const x = 2*i, y = 2*j; for (let a = -2; a < 4; a++) id[tile(x + a, y)] = a === 0 || a === 1 ? two(L.gate[side])[a] : two(L.low)[a & 1]; if (side === 'S') for (const a of [0, 1]) id[tile(x + a, y + 1)] = two(L.path)[a]; }
  const near = c => gates.some(({ side, i, j }) => { const x = c % w - 2*i, y = ((c/w) | 0) - 2*j; return x > -3 && x < 4 && (side === 'N' ? y >= 0 && y < 4 : y <= 1 && y > -4); });          // kept clear in front of a gate

  // a pond or two, in clearings big enough
  const lakes = [], P = L.pond, wet = new Uint8Array(w*h);
  for (let n = pick(style.ponds), t = 0; n >= 1 || (n > 0 && t === 0 && r() < n); n -= 1) for (t = 0; t < 40; t++){
    const g = glades[Math.floor(r()*glades.length)]; if (!g) break; const a = int(4, 9), b = int(3, 6), x = int(2*g[0] + 1, Math.max(2*g[0] + 1, 2*(g[0] + g[2]) - a - 1)), y = int(2*g[1] + 1, Math.max(2*g[1] + 1, 2*(g[1] + g[3]) - b - 2));
    let ok = true; for (let v = y - 1; ok && v <= y + b; v++) for (let u = x - 1; ok && u <= x + a; u++) if (mid(u, v) !== L.grass || near(tile(u, v))) ok = false;
    if (!ok) continue;
    const cutW = r() < 0.5 && a > 6 && b > 3 ? 2 : 0, cutE = r() < 0.5 && a > 6 && b > 3 ? 2 : 0, own = (u, v) => u >= x && u < x + a && v >= y && v < y + b && !(v === y && (u < x + cutW || u >= x + a - cutE));
    for (let v = y; v < y + b; v++) for (let u = x; u < x + a; u++) if (own(u, v)){ const N = own(u, v - 1), W = own(u - 1, v), E = own(u + 1, v); wet[tile(u, v)] = 1;
      id[tile(u, v)] = !N ? (!W ? P.nw : !E ? P.ne : P.n) : !W ? P.w : !E ? P.e : !own(u - 1, v - 1) ? P.cnw : !own(u + 1, v - 1) ? P.cne : P.fill; }
    for (let u = x; u < x + a; u++) id[tile(u, y + b)] = P.bank;
    lakes.push({ x:x + (a >> 1), y:y + b - 1, from:[x + (a >> 1), y + b] }); break;
  }

  const fits = (x, y) => [[x - 1, y, x, y], [x, y, x + 1, y]].every(([a, b, c, d]) => legal[0].has(mid(a, b)*1024 + mid(c, d))) && [[x, y - 1, x, y], [x, y, x, y + 1]].every(([a, b, c, d]) => legal[1].has(mid(a, b)*1024 + mid(c, d)));
  // mud in patches with grass all round, drawn by which corners of a tile it has
  if (L.mud){ const mud = new Uint8Array((w + 1)*(h + 1)), free0 = (x, y) => mid(x, y) === L.grass && !near(tile(x, y)); let n = 0, want = 0; for (let c = 0; c < w*h; c++) want += id[c] === L.grass; want *= style.mud;
    for (let t = 0; t < 600 && n < want; t++){          // corners between tiles, so that no patch is thinner than its edges
      const cx = int(4, w - 5), cy = int(4, h - 5), a = int(2, 6), b = int(1, 3), own = []; let ok = true;
      for (let y = cy - b; y <= cy + b; y++) for (let x = cx - a; x <= cx + a; x++) if (((x - cx)/(a + 0.5))**2 + ((y - cy)/(b + 0.5))**2 <= 1) own.push([x, y]);
      for (const [x, y] of own) for (const [i, j] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) if (!free0(x + i, y + j)) ok = false;
      if (!ok) continue; const before = mud.slice(); for (const [x, y] of own) mud[y*(w + 1) + x] = 1;
      const kinds = Object.fromEntries(Object.entries({ '':15, N:12, S:3, W:10, E:5, NW:8, NE:4, SW:2, SE:1, inNW:14, inNE:13, inSW:11, inSE:7 }).map(([q, v]) => [v, q])), bits = (x, y) => mud[y*(w + 1) + x] | mud[y*(w + 1) + x + 1] << 1 | mud[(y + 1)*(w + 1) + x] << 2 | mud[(y + 1)*(w + 1) + x + 1] << 3;
      for (let y = cy - b - 1; y <= cy + b && ok; y++) for (let x = cx - a - 1; x <= cx + a && ok; x++){ const q = bits(x, y); if (q && (kinds[q] === undefined || ((q & 12) === 0 && (bits(x, y + 1) & 3) === 0 && bits(x, y + 1)) || ((q & 3) === 0 && (bits(x, y - 1) & 12) === 0 && bits(x, y - 1)) || ((q & 10) === 0 && (bits(x + 1, y) & 5) === 0 && bits(x + 1, y)) || ((q & 5) === 0 && (bits(x - 1, y) & 10) === 0 && bits(x - 1, y)))) ok = false; }          // nor a sliver of grass between two patches
      if (!ok){ mud.set(before); continue; } n = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (bits(x, y)) n++;
      if (n >= want || t === 599) n = Math.max(n, want); mud.kinds = kinds; mud.bits = bits; }
    if (mud.bits) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){ const q = mud.bits(x, y); if (q) id[tile(x, y)] = q === 15 && r() < 0.3 ? L.mudWet : L.mud[mud.kinds[q]]; } }

  // tall grass in patches until enough of the ground is under it
  const plain = []; for (let c = 0; c < w*h; c++) if (id[c] === L.grass && !near(c)) plain.push(c);
  const grows = () => { for (let t = 0, n = L.tallFoot ? plain.filter(c => id[c] !== L.grass).length : 0, want = plain.length*style.tallGrass; t < 400 && n < want; t++){ const c = plain[Math.floor(r()*plain.length)], a = int(2, 5), b = int(1, 3), cx = c % w, cy = (c/w) | 0;
    for (let y = cy - b; y <= cy + b; y++) for (let x = cx - a; x <= cx + a; x++) if (((x - cx)/(a + 0.5))**2 + ((y - cy)/(b + 0.5))**2 <= 1 && mid(x, y) === L.grass && !near(tile(x, y))){ id[tile(x, y)] = L.tall; n++; } } };
  grows();
  for (let y = 1; y < h; y++) for (let x = 0; x < w; x += 2) if (id[tile(x, y)] === T.crown[0] && !L.tallFoot && [0, 1].every(i => mid(x + i, y - 1) === L.tall)) for (const i of [0, 1]) id[tile(x + i, y)] = T.crownTall[i];

  // the lowest tile of very tall grass has a foot of its own; a tile that fits nowhere goes, until all do
  if (L.tallFoot) for (let round = 0; round < 6; round++ < 5 && grows()) for (let again = true; again;){ again = false; for (let c = 0; c < w*h; c++) if (id[c] === L.tall || id[c] === L.tallFoot) id[c] = id[c + w] === L.tall || id[c + w] === L.tallFoot ? L.tall : L.tallFoot;
    for (let c = 0; c < w*h; c++) if ((id[c] === L.tall || id[c] === L.tallFoot) && (!fits(c % w, (c/w) | 0) || (id[c] === L.tallFoot && id[c - w] !== L.tall))){ id[c] = L.grass; again = true; } }
  for (let c = 0; c < w*h; c++) if (id[c] === L.tall && !fits(c % w, (c/w) | 0)) id[c] = L.grass;

  const start = tile(2*gates[0].i, 2*gates[0].j), crown = c => (T.crown.includes(id[c]) || T.crownTall.includes(id[c])) && !two(L.low).includes(id[c - w]), ways4 = new Set([L.gate.N, L.gate.S].flatMap(two)), walks = c => ground(c) || crown(c) || id[c] === P.bank || ways4.has(id[c]), isLedge = c => L.ledge.includes(id[c]);
  const reach = (back = false) => { const dist = new Int32Array(w*h).fill(-1), todo = [start]; dist[start] = 0; for (const c of todo) for (const [dx, dy] of Object.values(STEP)){
    let n = c + dy*w + dx; if (isLedge(n)){ if (dy !== (back ? -1 : 1)) continue; n += dy*w; } if (n >= 0 && n < w*h && walks(n) && dist[n] < 0){ dist[n] = dist[c] + 1; todo.push(n); } } dist.count = todo.length; return dist; };
  const all = id.reduce((n, _, c) => n + walks(c), 0); let dist = reach(); if (dist.count !== all) return no('ground cut off');

  // ledges, each kept only if everything still has a way there and back
  const ledges = [];
  for (let t = 0; t < 900 && ledges.length < pick(style.ledges); t++){
    const c = plain[Math.floor(r()*plain.length)], y = (c/w) | 0; let a = c % w, b = a; const stands = x => ground(tile(x, y)) && ground(tile(x, y - 1)) && ground(tile(x, y + 1)) && !near(tile(x, y)) && !near(tile(x, y + 1)) && !near(tile(x, y - 1));
    if (!stands(a)) continue; while (stands(a - 1)) a--; while (stands(b + 1)) b++;
    const across = !ground(tile(a - 1, y)) && !ground(tile(b + 1, y)) && b - a < 9; if (!across){ const n = int(3, 6); if (b - a < n + 1) continue; a = int(a + 1, b - n); b = a + n - 1; } if (b - a < 1) continue;
    if (!across && ledges.filter(l => !l.across).length*2 >= pick(style.ledges)) continue;
    if (ledges.some(l => Math.abs(l.y - y) < 4 && l.x <= b + 2 && l.to >= a - 2)) continue;
    const old = Array.from({ length:b - a + 1 }, (_, i) => id[tile(a + i, y)]); for (let x = a; x <= b; x++) id[tile(x, y)] = L.ledge[x === a ? 0 : x === b ? 2 : 1];
    let ok = true; for (let x = a; ok && x <= b; x++) ok = fits(x, y);
    if (ok) ok = [reach(), reach(true)].every(d => d.count === all - ledges.reduce((n, l) => n + l.to - l.x + 1, 0) - (b - a + 1));
    if (!ok){ old.forEach((v, i) => { id[tile(a + i, y)] = v; }); continue; } ledges.push({ dir:'S', x:a, y, to:b, across });
  }
  dist = reach();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if ((x < w - 1 && !legal[0].has(mid(x, y)*1024 + mid(x + 1, y))) || (y < h - 1 && !legal[1].has(mid(x, y)*1024 + mid(x, y + 1)))) return no(`a pair Emerald never shows: ${mid(x, y)} by ${mid(x + 1, y)} or over ${mid(x, y + 1)}`);

  const ways = { [k ? 'back' : 'out']:start };
  if (leaves) ways[k === last ? 'exit' : 'on'] = tile(2*gates[1].i, 2*gates[1].j);
  else { let far = -1; for (let c = 0; c < w*h; c++) if (ground(c) && dist[c] > dist[far < 0 ? start : far]) far = c; ways.end = far; }
  const goal = ways.on ?? ways.exit ?? ways.end; if (dist[goal] < pick(style.gateSteps)) return no('its ends too close together');
  const level = new Map([[P.bank, 3], ...L.ledge.map(i => [i, 0]), ...[...ways4].map(i => [i, 0])]);
  const cells = Array.from(id, (m, c) => (wet[c] ? [m, 0, 1] : walks(c) ? [m, 0, level.has(m) ? level.get(m) : 3] : [m, 1, 0]));
  const less = L.shades ? shadeIn() : 0;
  return { w, h, cells, ways, bridges:[], lakes, ledges, walked:all - less, steps:dist[goal], gates:Object.fromEntries(gates.map((g, n) => [Object.keys(ways)[n], g.side])) };

  // some trees in the other colour, ground that varies, and what stands on it with open ground all round. -> how many tiles that takes
  function shadeIn(){
    const S = L.shades, green = Uint8Array.from(unit, v => v === TREE && r() < style.green), tint = (i, j) => (j < V && green[at(i, j)] ? 1 : 0), paint = (c, m) => { cells[c] = [m, cells[c][1], cells[c][2]]; }; let taken = 0;
    for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) for (const e of [0, 1]){ const own = tint(i, j), next = tint(i, j + 1), c = tile(2*i + e, 2*j), low = c + w;
      if (unit[at(i, j)] === TREE){ paint(c, S.body[own][e]); paint(low, id[low] === T.body[e] ? S.footTip[own][next][e] : S.foot[own][e]); }
      else if (id[low] === T.crown[e]) paint(low, S.tip[next][e]); else if (id[low] === T.crownTall[e]) paint(low, S.tipTall[next][e]); }
    const bare = c => id[c] === L.grass && cells[c][0] === L.grass, clear = c => [-w - 1, -w, -w + 1, -1, 0, 1, w - 1, w, w + 1].every(d => ground(c + d) && !near(c + d)) && !Object.values(ways).includes(c);
    for (let t = 0, left = Math.round(style.stands*w*h); t < 2000 && left > 0; t++){ const c = plain[Math.floor(r()*plain.length)], tall = r() < 0.5; if (!bare(c) || !clear(c) || (tall && (!bare(c - w) || !clear(c - w)))) continue;
      cells[c] = [tall ? S.dead[1] : S.stump, 1, 0]; if (tall){ cells[c - w] = [S.dead[0], 0, 3]; id[c - w] = 0; } id[c] = 0; taken++; left--; }          // no longer ground, so nothing else stands beside it
    for (let c = 0; c < w*h; c++) if (bare(c) && r() < style.varied) paint(c, S.ground[r() < 0.8 ? 0 : 1]);
    return taken;
  }
}

// The parts of one forest. heading: from its first door to its second, in tiles; without one the last part is a dead end
function parts(L, style, seed, heading = null){
  const out = style.floors.map((_, k) => part(L, style, k, heading, (seed + k*0x9E3779B1) >>> 0));
  return out.every(Boolean) ? out : null;
}

const api = { parts, sides, NAMES:['Edge', 'Interior', 'Heart'], TURN };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldForest = api;
})(typeof self !== 'undefined' ? self : this);
