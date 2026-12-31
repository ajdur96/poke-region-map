// Checks tracks.js, the raided nests of a polar or alpine portion. Run: node overworld/solver/testTracks.js
'use strict';
const fs = require('fs'), path = require('path');
const { chooseTracks, placeTracks, along, GRASS, ROCK, W, H, TRAILS, BENDS, LEG, AWAY, APART, KEEP } = require('./tracks.js'), { reached } = require('./lots.js'), { runPair } = require('./runPair.js');
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const N = 36, LAWN = 1 | 3 << 12, TREE = 198 | 1 << 10, DIRT = 289 | 3 << 12, id = b => b & 0x3FF, far = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
const field = (x, y, block = () => null, more) => ({ x, y, w:N, h:N, blocks:Array.from({ length:N*N }, (_, c) => { const i = c % N, j = (c/N) | 0; return block(i, j) ?? (i < 2 || j < 2 || i > N - 3 || j > N - 3 ? TREE : j === 17 && i < 5 ? DIRT : (i*7 + j*13) % 61 === 0 ? TREE : LAWN); }), ...more });
const region = (...squares) => ({ secondary:'petalburg', squares }), only = r => [{ at:{ x:1, y:0 }, squares:r.squares.map(({ x, y }) => ({ x, y })) }];

function sound(q, was, what){
  const { rock:[x, y], trails, asker } = q.tracks, tile = ([x, y]) => y*N + x, on = trails.map(along), ends = on.map(t => t[t.length - 1]), box = new Set(Array.from({ length:W*H }, (_, k) => tile([x + k % W, y + ((k/W) | 0)]))), off = ([i, j]) => Math.max(x - i, i - x - W + 1, y - j, j - y - H + 1);
  check(q.blocks.every((b, c) => (box.has(c) ? id(b) === ROCK.flat()[[...box].indexOf(c)] && b >> 10 & 3 && GRASS.includes(id(was[c])) : b === was[c])), `${what}: a rock on grass nobody can climb, and nothing else changes`);
  check(trails.length === TRAILS && trails.every(t => t.length === BENDS + 1 && t.slice(1).every((c, k) => (c[0] === t[k][0]) !== (c[1] === t[k][1]) && far(c, t[k]) >= LEG.least && far(c, t[k]) <= LEG.most)) && on.every(t => t.every(c => !(q.blocks[tile(c)] >> 10 & 3) && q.blocks[tile(c)] >> 12 === 3 && !(id(q.blocks[tile(c)]) >= 200 && id(q.blocks[tile(c)]) <= 218))), `${what}: three trails of ${on.map(t => t.length).join(', ')} tiles, all on dry ground`);
  check(on.every(t => off(t[0]) === 2) && ends.every(e => off(e) >= AWAY) && ends.every((e, k) => on.every((t, i) => i === k || (far(ends[i], e) >= APART && t.every(c => far(c, e) >= KEEP)))), `${what}: from the rock to hiding places well apart`);
  const from = was.findIndex(b => !(b >> 10 & 3) && b >> 12 === 3 && !GRASS.includes(id(b))), before = reached(was, N, from), after = reached(q.blocks.map((b, c) => (c === tile(asker) ? b | 1 << 10 : b)), N, from); check([...before].every(c => box.has(c) || c === tile(asker) || after.has(c)) && on.flat().every(c => after.has(tile(c))), `${what}: nobody is in the way, and every trail can be walked`);
}
check(JSON.stringify(along([[1, 1], [3, 1], [3, 0]])) === '[[1,1],[2,1],[3,1],[3,0]]', 'a trail runs from corner to corner');
{ const r = region(field(0, 0), field(1, 0), field(2, 0)), was = r.squares.map(q => q.blocks.slice()), without = chooseTracks(r, only(r)), [a, b, c] = r.squares;
  check(!without.length && b.tracks && !a.tracks && !c.tracks, 'the nests are on the map in the middle of the portion'); sound(b, was[1], 'a field'); check(b.tracks.trails.every(t => { const [x, y] = t[t.length - 1]; return [-1, 1, -N, N].some(d => b.blocks[y*N + x + d] >> 10 & 3); }), 'every intruder hides beside a tree');
  const again = region(field(0, 0), field(1, 0), field(2, 0)); chooseTracks(again, only(again)); check(JSON.stringify(again) === JSON.stringify(r), 'the same every time'); }
{ const thick = field(1, 0, (i, j) => (j !== 17 && i % 5 === 0 ? TREE : null)), r = region(thick, field(4, 0)); chooseTracks(r, only(r)); check(!thick.tracks && r.squares[1].tracks, 'a map without room leaves it to the next one'); }
{ const r = region(field(0, 0, undefined, { lot:{} }), field(1, 0, undefined, { dens:{} }), field(2, 0, () => null, { buildings:[{}] })); check(chooseTracks(r, only(r)).length === 1, 'a portion without a map for it is named'); }

const s = runPair(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'grass2x2.json')))), room = s.squares.filter(q => !q.look && placeTracks(q, 1)), q = room[0], was = q && q.blocks.slice();
check(s.ok && room.length, `a solved grassland has room on ${room.length} of ${s.squares.length} maps`); if (q){ chooseTracks(s, [{ at:q, squares:[q] }]); sound(q, was, 'a solved map'); }
const read = f => fs.readFileSync(path.join(__dirname, '../../engine/restorationTasks/files', f), 'utf8'), most = +/MAX_BENDS\s+(\d+)/.exec(read('include/constants/restoration_tasks.h'))[1];
check(read('include/constants/restoration_tasks.h').includes(`#define MAX_TRAILS ${TRAILS}\n`) && BENDS < most, 'the game has room for as many trails and corners');
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
