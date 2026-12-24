// D4: a dungeon's second door in a town. Owner, 2026-12-23: "only in towns that are already in mountainy areas (so they have a
// natural place for the cave), or are tucked away by surf, cut, or rock smash [...], or blocked by a ledge so they can exit into the town
// but can't go back in."
//
//   rock    in a town on hilly ground: the door stands in a free-standing mountain (mountain.js), open both ways; the clump below where
//           the town has no room for one
//   ledge   anywhere else: a cave mouth in a clump of trees, shut in but for a ledge, which is only jumped on the way out
//   smash   the same clump, with one breakable rock in its only gap
//   surf    the same clump, with a pond across its front
//
// The last two are open both ways, and only for a cave with a floor that asks for the same move (interiors.js), so whoever comes through
// can always get on. A door behind a tree to Cut waits until something at the dungeon's other end asks for Cut.
(function (root){
'use strict';

const Mountain = typeof module !== 'undefined' && module.exports ? require('./mountain.js') : root.OverworldMountain;
const ROCKS = [[17, 15], [14, 13]], SPOTS = 14, EDGE = 2;          // sizes of the mountain, widest first; places tried; tiles kept clear of the square's edge

function hash(...vals){ let h = 0x811c9dc5; for (const v of vals){ h = Math.imul(h ^ (v | 0), 0x01000193); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; } return h >>> 0; }

// The clump as a look, w by h: crowns, trunks, the cave's mound, ground, the ledge from side to side. Each tile is the first of its kind
// that fits those before it, in an order the seed picks. states: rules.states; T: rules.relief; legal(d, a, b); grass: the state around it
const FRONT = { ledge:['bgggggggb', 'b<=====>b', 't.......t'], smash:['bgggggggb', 'bcccgcccb', 'bbbbgbbbb', 'ttttgtttt'], surf:['bgggggggk', 'bqqqqqqqk', 'bxxxxxxxk', 'bxxxxxxxk', 'bsssssssk', 't.......t'] };
function clump(states, T, legal, grass, seed, by = 'ledge'){
  const of = (...ids) => states.map((s, i) => i).filter(i => ids.includes(states[i].id) && states[i].free), K = T.cliff, one = v => [v], w = 9, any = (...ids) => states.map((s, i) => i).filter(i => ids.includes(states[i].id) && !states[i].coll), sill = states.findIndex(s => s.id === 100);
  const kinds = { k:of(14, 15, 198, 199, 22, 23), q:any(176, 177, 178), x:any(184, 161, 186), s:any(2, 211, 212).filter(i => states[i].elev === 3), c:of(14, 15), b:of(198, 199), t:of(22, 23), g:one(grass), 1:one(K.NW), 2:one(K.N), 3:one(K.NE), 4:one(K.upW), 5:one(T.rock.top), 6:one(K.upE), 7:one(K.W), 8:one(K.upSW), 9:one(sill), a:one(K.upSE), d:one(K.E),
    e:one(K.SW), f:one(K.S), h:one(T.rock.door), i:one(T.rock.foot), j:one(K.SE), '<':one(T.ledge[0]), '=':one(T.ledge[1]), '>':one(T.ledge[2]) };
  const rows = ['ccccccccc', 'bbbbbbbbb', 'btttttttb', 'bgggggggb', 'bgg123ggb', 'bg14563gb', 'bg789adgb', 'bgefhijgb', ...FRONT[by]], h = rows.length, cells = new Array(w*h).fill(null);
  const at = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? cells[y*w + x] : null) ?? grass;
  const put = c => { if (c === w*h) return true; const x = c % w, y = (c/w) | 0, k = rows[y][x]; if (k === '.') return put(c + 1);
    const a = kinds[k]; for (let i = 0; i < a.length; i++){ const v = a[(i + hash(seed, c)) % a.length];
      if (!legal(0, at(x - 1, y), v) || !legal(1, at(x, y - 1), v) || (x === w - 1 && !legal(0, v, grass)) || ((y === h - 1 || rows[y + 1][x] === '.') && !legal(1, v, grass)) || (x < w - 1 && rows[y][x + 1] === '.' && !legal(0, v, grass))) continue;
      cells[c] = v; if (put(c + 1)) return true; cells[c] = null; }
    return false; };
  return put(0) ? { w, h, cells, door:[4, 7], ...(by === 'ledge' ? { sill:[4, 9], oneWay:true } : { behind:by, foot:[4, h], ...(by === 'smash' ? { rocks:[[4, 10]] } : {}) }) } : null;
}
// The looks a town's square may try, best first
function looks(kind, R, legal, grass, seed){
  if (kind !== 'rock') return [...new Set([kind, 'ledge'])].map(by => clump(R.states, R.relief, legal, grass, seed, by)).filter(Boolean);
  return [...ROCKS.map(([w, h], k) => Mountain.peak(R.relief, w, h, hash(seed, k), legal, grass)), clump(R.states, R.relief, legal, grass, seed)].filter(Boolean);
}
// Where one may stand: clear ground with a tile to spare all round, off the main street, the ones furthest from the middle first
function spots(look, N, free, seed){
  const out = []; for (let y = EDGE; y + look.h <= N - EDGE - 2; y++) for (let x = EDGE; x + look.w <= N - EDGE; x++){
    let ok = true; for (let j = -1; j <= look.h + 1 && ok; j++) for (let i = -1; i <= look.w && ok; i++) ok = free(x + i, y + j); if (!ok) continue;
    out.push([x, y, Math.hypot(x + look.w/2 - N/2, y + look.h/2 - N/2) + (hash(seed, x, y) % 1000)/250]); }
  out.sort((a, b) => b[2] - a[2]); const far = []; for (const s of out) if (far.length < SPOTS && far.every(o => Math.abs(o[0] - s[0]) + Math.abs(o[1] - s[1]) > 2)) far.push(s); return far;
}

const api = { looks, spots };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldTownCave = api;
})(typeof self !== 'undefined' ? self : this);
