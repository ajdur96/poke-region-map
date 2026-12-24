// D4: which dungeons can be walked through, and where they come out. Owner, 2026-12-23: caves, ice caves, volcanoes and deep forests
// may have a second way out, the others have one; "probably not all caves should get 2 entrances, but we can make the ratio similar to
// emerald and firered."
//
//   share   of the two games' natural caves 10 in 18 have two ways out (Artisan Cave, Fiery Path, Meteor Falls, Rusturf Tunnel, both
//           Victory Roads, Diglett's Cave, Mt. Moon, Rock Tunnel, Seafoam Islands; not Altering Cave twice, Cave of Origin, Granite Cave,
//           Scorched Slab, Cerulean Cave, Icefall Cave, Lost Cave), of their forests 3 in 4 (Petalburg Woods, Viridian Forest, Pattern Bush;
//           not Berry Forest)
//   where   the square within REACH whose detour is the longest: squares walked from door to door over squares straight across. It takes
//           a detour of DETOUR at least, so the way through is always a short cut and never the only way
'use strict';
const GROUPS = [{ kinds:['cave', 'ice-cave', 'volcanic'], share:10/18 }, { kinds:['deep-forest'], share:3/4 }];
const REACH = 4, DETOUR = 2;                     // Claude's starting values, told to the owner

// squares: [{ x, y, landmark? }]; next(q) → the squares its openings lead to; fits(q, from): room there for the second door of the dungeon in square from.
// Returns [{ from, to, walk, straight }], one for every dungeon that gets a second way out.
function secondExits(squares, next, fits){
  const out = [], taken = new Set();
  for (const { kinds, share } of GROUPS){
    const all = squares.filter(q => q.landmark && kinds.includes(q.landmark.kind)), found = [];
    for (const from of all){
      const walk = new Map([[from, 0]]); for (const [q, d] of walk) for (const n of next(q)) if (!walk.has(n)) walk.set(n, d + 1);
      const best = [...walk].map(([to, d]) => ({ from, to, walk:d, straight:Math.abs(to.x - from.x) + Math.abs(to.y - from.y) }))
        .filter(e => e.straight > 0 && e.straight <= REACH && e.walk >= DETOUR*e.straight && !e.to.landmark && fits(e.to, from)).sort(longest);
      if (best.length) found.push(best);
    }
    let left = Math.round(share*all.length); found.sort((a, b) => longest(a[0], b[0]));
    for (const best of found){ const e = left > 0 && best.find(e => !taken.has(e.to)); if (e){ taken.add(e.to); out.push(e); left--; } }
  }
  return out;
}
const longest = (a, b) => b.walk/b.straight - a.walk/a.straight || b.walk - a.walk || a.to.y - b.to.y || a.to.x - b.to.x;

module.exports = { secondExits, GROUPS, REACH, DETOUR };
