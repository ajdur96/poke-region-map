// O8a city tests: the check testCity.js and testCapital.js share
'use strict';
// a dead end no door asks for: three tiles across, street behind, grass beyond, no building at it
function deadEnds(q, N){
  const road = new Set(); q.reserved.forEach((v, c) => { if (v === 1) road.add(c); }); const has = (x, y) => x < 0 || y < 0 || x >= N || y >= N || road.has(y*N + x), out = [];
  for (const c of road) for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]){
    const x = c % N, y = (c/N) | 0, [i, j] = dy ? [1, 0] : [0, 1], line = [0, 1, 2].map(k => [x + i*k, y + j*k]);
    if (has(x - i, y - j) || has(x + 3*i, y + 3*j) || !line.every(([X, Y]) => has(X, Y) && !has(X + dx, Y + dy) && !q.reserved[(Y + dy)*N + X + dx] && [1, 2, 3].every(k => has(X - dx*k, Y - dy*k)))) continue;
    if (!q.buildings.some(b => line.some(([X, Y]) => X >= b.x - 1 && X <= b.x + b.w && b.door && Y > b.door[1] && Y - b.door[1] <= 4))) out.push([x, y]); }
  return out;
}
module.exports = { deadEnds };
