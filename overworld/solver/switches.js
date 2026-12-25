// D4: barriers that a switch opens and shuts, on a floor cut into rooms. The rooms and the barriers between them are looked at as a graph, once for each way round the barriers can stand.
// Browser-loadable (OverworldSwitches).
//
//   state     0 or 1, one for all floors: a barrier is shut in the one and open in the other
//   switches  either a Set of rooms with a statue, which turns the one state into the other (mansion.js), or a Map of rooms with floor buttons to the states they set: 1 for state 0, 2 for state 1, 3 for a button of each (plants)
(function (root){
'use strict';
const TRIES = 260;

// links: [room, room, when it is shut: 0 or 1, null for never]. Presses from every start (room, 0 or 1) to every room, or null where a room can't be reached or can't be left again, or a barrier never stands open to anybody
function solve(rooms, links, switches, starts, goalOf){
  const near = Array.from({ length:rooms }, () => []); links.forEach(([a, b, shut]) => { near[a].push([b, shut]); near[b].push([a, shut]); });
  const turns = (a, t) => switches.has(a) && (switches instanceof Set || !!(switches.get(a) & (2 - t)));          // state 1 is set by the bit 2, state 0 by the bit 1
  const from = (room, s) => { const d = new Array(rooms*2).fill(-1), q = [[room*2 + s, 0]]; d[room*2 + s] = 0;
    for (let i = 0; i < q.length; i++){ const [k, n] = q[i]; if (d[k] !== n) continue; const a = k >> 1, t = k & 1;
      const go = (j, m) => { if (d[j] < 0 || d[j] > m){ d[j] = m; if (m === n) q.splice(i + 1, 0, [j, m]); else q.push([j, m]); } };
      for (const [b, shut] of near[a]) if (shut !== t) go(b*2 + t, n); if (turns(a, t)) go(a*2 + 1 - t, n + 1); }
    return d; };
  const whole = d => { for (let a = 0; a < rooms; a++) if (d[a*2] < 0 && d[a*2 + 1] < 0) return false; return true; };
  const all = new Map(), get = (a, t) => { const k = a*2 + t; if (!all.has(k)) all.set(k, from(a, t)); return all.get(k); }, out = [];
  for (const a of starts) for (const t of [0, 1]){ const d = get(a, t); if (!whole(d) || links.some(([p, , shut]) => shut !== null && d[p*2 + 1 - shut] < 0)) return null; for (let k = 0; k < rooms*2; k++) if (d[k] >= 0 && !whole(get(k >> 1, k & 1))) return null;
    const g = goalOf(a); out.push(Math.min(...[d[g*2], d[g*2 + 1]].filter(n => n >= 0))); }
  return out;
}

// The best of many draws: which links (pairs of rooms) get a barrier, shut in which state, and which of the rooms in 'able' a switch, so that the way from room A to room B, and back, takes the most presses. Null if none takes any.
function choose({ rooms, links, able, A, B, style, r, buttons }){
  const int = (a, b) => a + Math.floor(r()*(b - a + 1)), [least, most] = buttons ? style.buttons : style.statues; let best = null; if (A === B || able.length < least) return null;
  for (let t = 0; t < TRIES; t++){ const n = Math.min(able.length, int(least, most)), pool = able.slice(), switches = buttons ? new Map() : new Set();
    while (switches.size < n){ const q = pool.splice(int(0, pool.length - 1), 1)[0]; if (buttons) switches.set(q, r() < 0.2 ? 3 : int(1, 2)); else switches.add(q); }
    const shut = links.map(([a, b]) => (a !== b && r() < style.barriers ? int(0, 1) : null)); if (shut.filter(v => v !== null).length < 3 || ![0, 1].every(v => shut.includes(v))) continue;
    const presses = solve(rooms, links.map((q, i) => [...q, shut[i]]), switches, [A, B], a => (a === A ? B : A)); if (!presses || Math.min(...presses) < 1) continue;
    const score = presses[0] + presses[1] + 0.5*(presses[2] + presses[3]) - 0.6*n + 0.15*shut.filter(v => v !== null).length + r()*0.5; if (!best || score > best.score) best = { score, shut, switches, presses }; }
  return best;
}

const api = { solve, choose };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.OverworldSwitches = api;
})(typeof self !== 'undefined' ? self : this);
