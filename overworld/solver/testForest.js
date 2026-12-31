// The parts of deep forests (forest.js): every gate holds over many seeds, with and without a second door, and catches what it should.
'use strict';
const fs = require('fs'), path = require('path');
const I = require('./interiors.js'), G = require('./gates.js'), { loadKb } = require('./loadKb.js');
const load = f => JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8')), kb = loadKb(), rules = load('rules-cave.json'), styles = load('../dungeonStyles.json'), approved = load('../approvedPairs.json');
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) bad++; };
const forests = (n, seed, off = null) => I.interiors(Array.from({ length:n }, (_, x) => [{ x, y:5, landmark:{ kind:'deep-forest', look:'woodsGate', door:[17, 9], ...(off ? { exit:[x + off[0], 5 + off[1]] } : {}) } },
  ...(off ? [{ x:x + off[0], y:5 + off[1], landmark:{ kind:'deep-forest', look:'woodsGate', door:[17, 9], exitOf:[x, 5] } }] : [])]).flat(), rules, styles, seed);

const list = forests(24, 4242), g = G.inside(kb, list, approved), floors = list.flatMap(l => l.floors), S = styles.kinds['deep-forest'];
check(g.pass, `24 forests of three parts, ${g.pairsChecked} pairs, only Emerald's own and the approved ones ${JSON.stringify(g.issues.slice(0, 3))}`);
check(list.every(l => l.floors.map(f => f.name).join() === 'Edge,Interior,Heart' && l.floors.every((f, k) => k === 0 || { N:'S', S:'N' }[l.floors[k - 1].gates.on] === f.gates.back)), 'each part goes on the way the one before it was left');
const id = v => v & 1023, count = (f, ids) => f.blocks.filter(v => ids.includes(id(v))).length, shades = rules.shady.shades, grass = [1, rules.shady.grass, ...shades.ground], fern = [13, rules.shady.tall], tall = floors.map(f => count(f, fern)/count(f, [...grass, ...fern]));
check(tall.every(t => t > 0.4), `tall grass on ${Math.round(100*Math.min(...tall))} to ${Math.round(100*Math.max(...tall))}% of the ground`);
const ledges = floors.map(f => (f.ledges || []).length); check(ledges.every(n => n >= 3), `${Math.min(...ledges)} to ${Math.max(...ledges)} ledges a part`);
const ponds = floors.map(f => (f.lakes || []).length); check(ponds.some(Boolean) && ponds.some(n => !n), `ponds in ${ponds.filter(Boolean).length} of ${ponds.length} parts`);
for (const [dx, dy] of [[0, -2], [2, 0], [-2, 1], [0, 2], [2, 2]]){
  const two = [11, 12, 13].flatMap(s => forests(1, s, [dx, dy])), t = G.inside(kb, two, approved); check(t.pass && two.every(l => l.floors[2].ways.exit), `a second door at ${dx}, ${dy}: every part leads there ${JSON.stringify(t.issues.slice(0, 2))}`); }

// dark pines: the looks take turns; no tree in two colours, and a stump or a dead tree has ground all round
const pines = list.filter(l => l.look === 'shady'); check(pines.length === 12 && list.every((l, i) => !i || l.look !== list[i - 1].look), "Petalburg Woods' trees and dark pines take turns");
const green = new Set(shades.body[1]), body = new Set(shades.body.flat()), open = new Set([...grass, ...fern]), stands = new Set([shades.stump, ...shades.dead]); let trees = 0, greens = 0, stood = 0, tight = 0;
for (const f of pines.flatMap(l => l.floors)) f.blocks.forEach((v, c) => { if (body.has(id(v))){ trees++; greens += green.has(id(v)); } if (stands.has(id(v))){ stood++; for (const d of [-f.w - 1, -f.w, -f.w + 1, -1, 1, f.w - 1, f.w, f.w + 1]) if (!open.has(id(f.blocks[c + d])) && !stands.has(id(f.blocks[c + d]))) tight++; } });
check(greens/trees > 0.15 && greens/trees < 0.25 && stood > 0 && !tight, `${Math.round(100*greens/trees)}% of the pines are green; ${stood} tiles of stumps and dead trees, all with open ground round them ${tight}`);
const two = JSON.parse(JSON.stringify(pines[0])), f2 = two.floors[0], c2 = f2.blocks.findIndex(v => id(v) === shades.body[0][0]); f2.blocks[c2] = (f2.blocks[c2] & ~1023) | shades.body[1][0]; check(!G.inside(kb, [two], approved).pass, 'gate: a tree in two colours is caught');

const told = change => { const l = JSON.parse(JSON.stringify(list[0])); change(l.floors[0]); return G.inside(kb, [l], approved).issues.map(i => i.rule).join(); };
check(/half of the way on is shut/.test(told(f => { const [x, y] = f.ways.on; f.blocks[y*f.w + x + 1] |= 1 << 10; })), 'gate: a way on that is half shut is caught');
check(/is no NORTH_ARROW_WARP/.test(told(f => { f.gates.on = f.gates.on === 'N' ? 'S' : 'N'; f.ways.on = f.ways.out; f.gates.on = 'N'; })), 'gate: a way that lets nobody out is caught');
check(S.floors.every(([w, h]) => (w + 15)*(h + 14) <= 10240 && !(w % 2) && !(h % 2)), 'every part fits the engine, in whole trees');
process.exit(bad ? 1 : 0);
