// Snow on the ground (snow.js): where it lies, how it thins out, and what a forest under it looks like.
'use strict';
const fs = require('fs'), path = require('path');
const { laySnow } = require('./snow.js'), I = require('./interiors.js'), { fromPlan } = require('./fromPlan.js');
const load = f => JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8')), rules = load('rules-cave.json'), styles = load('../dungeonStyles.json');
let failed = 0; const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) failed++; };

const grid = (w, h) => Array.from({ length:w*h }, (_, i) => ({ x:i % w, y:(i/w) | 0 }));
const row = (squares, y = 0) => squares.filter(q => q.y === y).map(q => q.snow || 0).join('');
check(row(laySnow(grid(6, 1), x => 3*x, 0)) === '321000', 'deep at the limit and below, thinner over the next two squares, then none');
check(row(laySnow(grid(6, 1), () => 5, 0)) === '000000' && row(laySnow(grid(6, 1), () => null, 0)) === '000000' && row(laySnow(grid(6, 1), () => NaN, 0)) === '000000', 'none where it is warm or the temperature is unknown');
check(row(laySnow(grid(7, 1), x => (x % 6 ? 5 : -5), 0)) === '3210123', 'between two cold places the deeper of the two');
let worst = 0; for (let seed = 1; seed <= 200; seed++){ const s = laySnow(grid(8, 8), (x, y) => ((x*73 ^ y*151 ^ seed*37) % 17) - 1, 0), at = (x, y) => (s.find(q => q.x === x && q.y === y) || { snow:null }).snow;
  for (const q of s) for (const [dx, dy] of [[1, 0], [0, 1]]){ const o = at(q.x + dx, q.y + dy); if (o !== null) worst = Math.max(worst, Math.abs((q.snow || 0) - (o || 0))); } }
check(worst === 1, `side by side, two squares are never more than one level apart, in 200 regions (${worst})`);

const forests = snow => I.interiors([0, 1].map(x => ({ x, y:5, landmark:{ kind:'deep-forest', look:'woodsGate', door:[17, 9] }, ...(snow ? { snow } : {}) })), rules, styles, 77);
check(forests(3).every(f => f.look === 'woods' && f.floors.every(p => p.snow === 3 && !p.weather)), "forests under snow have Petalburg Woods' trees, in their square's snow, and no shade");
check(forests().map(f => f.look).sort().join() === 'shady,woods' && forests().every(f => f.floors.every(p => p.snow === undefined)), 'elsewhere the two looks still take turns, without snow');

const per = 9, plan = temp => ({ per, cw:3*per, ch:per, mass:Array(3*per*per).fill(0), temp, squares:grid(3, 1).map(q => ({ ...q, role:'corridor', ports:{ ...(q.x ? { W:4 } : {}), ...(q.x < 2 ? { E:4 } : {}) }, path:Array.from({ length:per }, (_, c) => 4*per + c), trail:[], junction:null })) });
const drawn = temp => row(fromPlan(plan(temp), { seed:5 }).fixture.squares.filter(q => !q.look));
check(drawn([-1, 4, 9]) === '321' && drawn([4, 4, 9]) === '000' && drawn(undefined) === '000', "a region's plan lays it by its squares' temperature");
console.log(failed ? `\n${failed} failed` : '\nall passed'); process.exit(failed ? 1 : 0);
