// O8a tests: streams that bend inside a square, or run under a town (Node, picked up by CI).
// Usage: node overworld/solver/testStreams.js
'use strict';
const { bend, unloop } = require('./streams.js'), { crossWater } = require('./plan.js');
const per = 9, W = 4, failures = [], check = (cond, msg) => { if (!cond) failures.push(msg); console.log((cond ? 'PASS ' : 'FAIL ') + msg); };
const draw = rows => rows.join('').split('').map(c => c === '~' ? W : 0), show = m => Array.from({ length:per }, (_, y) => m.slice(y*per, y*per + per).map(v => v === W ? '~' : '.').join('')).join('\n');
const row = y => Array.from({ length:per }, (_, x) => y*per + x), rim = c => c % per === 0 || c % per === per - 1 || c < per || c >= per*(per - 1);
const none = () => false, grass = () => 0, sameRim = (a, b) => a.every((v, c) => !rim(c) || v === b[c]);
const touching = m => { for (let y = 0; y < per - 1; y++) for (let x = 0; x < per - 1; x++){ const w = (i, j) => m[(y + j)*per + x + i] === W; if (w(0, 0) === w(1, 1) && w(1, 0) === w(0, 1) && w(0, 0) !== w(1, 0)) return true; } return false; };

{ // a stream that zigzags across the route: no bridge fits, until it bends
  const mass = draw(['....~....', '....~....', '...~~....', '...~.....', '...~~....', '....~....', '...~~....', '...~.....', '...~.....']), q = { x:0, y:0, mass, ports:{ W:3, E:3 }, path:[], trail:row(3).filter(c => mass[c] !== W), junction:null, cells:[] };
  let stuck = false; try { crossWater(q, mass, per, q.ports); } catch (e){ stuck = true; }
  const b = bend(q, per, q.ports, null, none, grass, 5); check(stuck && b && /bridge/.test(b.why), 'a stream no bridge fits over bends');
  check(crossWater(q, b.mass, per, q.ports).crossings.length > 0, `and then one fits\n${show(b.mass)}`); check(sameRim(b.mass, mass), "where it crosses the square's edge stays"); check(!touching(b.mass), 'its water never meets only at a corner');
  check(JSON.stringify(bend(q, per, q.ports, null, none, grass, 5).mass) === JSON.stringify(b.mass), 'the same seed bends it the same way');
  const dry = new Set([4*per + 4, 5*per + 4]), k = bend(q, per, q.ports, null, c => dry.has(c), grass, 5); check(k && [...dry].every(c => k.mass[c] !== W), 'cells kept dry for a route stay dry');
  check(bend({ ...q, mass:b.mass }, per, q.ports, null, none, grass, 5) === null, 'a stream with room for its bridge stays as it is');
}
{ // a landmark needs dry ground on the route's own bank
  const mass = draw(['.........', '.........', '.........', '~~~~~~~~~', '.........', '.........', '.........', '.........', '.........']), q = { x:0, y:0, mass, ports:{ W:2, E:2 }, path:[], trail:row(2), junction:null, cells:[] };
  check(bend(q, per, q.ports, null, none, grass, 9) === null, 'a stream beside the route stays where it is');
  const low = draw(['.........', '.........', '.........', '.........', '....~~~~~', '....~....', '..~~~....', '..~......', '..~......']), p = { ...q, mass:low }, b = bend(p, per, p.ports, { w:18, h:10, far:1 }, none, grass, 9);
  check(b && /landmark/.test(b.why) && sameRim(b.mass, low), `it bends to leave room for a landmark${b ? '\n' + show(b.mass) : ''}`);
}
{ // a town has no bridges
  const mass = draw(['....~....', '....~....', '....~....', '....~....', '....~....', '....~....', '....~....', '....~....', '....~....']), q = { x:0, y:0, town:{}, mass, ports:{ W:4, E:4 }, path:[], trail:[] };
  const b = bend(q, per, q.ports, null, none, grass, 1); check(b && b.mass.every((v, c) => rim(c) || v !== W) && sameRim(b.mass, mass), 'a stream that would cut a town in two runs under it, and shows at its edges');
  check(bend({ ...q, ports:{ W:4, N:2 } }, per, { W:4, N:2 }, null, none, grass, 1) === null, "one that leaves the town's openings together stays");
}
{ // a ladder of streams
  const m = draw(['.........', '~~~~~~~~.', '..~.~..~.', '..~.~..~.', '~~~~~~~~~', '.........', '.........', '.........', '.........']), n = unloop(m, per);
  check(n === 2 && show(m) === ['.........', '~~~~~~~~.', '..~....~.', '..~....~.', '~~~~~~~~~', '.........', '.........', '.........', '.........'].join('\n'), `streams side by side lose the links between them (${n} cells)\n${show(m)}`);
  const pond = draw(['.........', '.~~~~~~..', '.~~~~~~..', '.~~..~~..', '.~~..~~..', '.~~~~~~..', '.~~~~~~..', '.........', '.........']); check(unloop(pond, per) === 0, 'an island in a lake stays');
}
{ // wide water is no stream
  const mass = draw(['...~~~...', '...~~~...', '...~~~...', '...~~~...', '...~~~...', '...~~~...', '...~~~...', '...~~~...', '...~~~...']), q = { x:0, y:0, mass, ports:{ W:4, E:4 }, path:[], trail:row(4).filter(c => mass[c] !== W), junction:null, cells:[] };
  check(bend(q, per, q.ports, null, none, grass, 1) === null, 'wide water never moves');
}
console.log(failures.length ? `\n${failures.length} failed` : '\nall passed'); process.exit(failures.length ? 1 : 0);
