// Tests for one-value calibration runs. Run: node encounters/testCalibrate.js
'use strict';
const assert = require('assert');
const C = require('./calibrate.js'), EG = require('./encounterGen.js'), PR = require('./profilesData.js');
assert.deepStrictEqual(C.parseValue('2,5'), [2, 5]);
assert.strictEqual(C.parseValue('0.08'), 0.08);
const old = EG.SET.minFit;
assert.throws(() => C.withSetting('noSuchKey', 1, () => 0));
assert.strictEqual(C.withSetting('minFit', 0.5, () => EG.SET.minFit), 0.5);
assert.strictEqual(EG.SET.minFit, old, 'setting restored');
const zr = require('./synthCases.js').buildAll()['Synthetic tiny island'];
const c = C.compare(PR, zr, 'minFit', 0.9, 1);
assert.strictEqual(EG.SET.minFit, old);
const fam = c.rows.find(r => r[0] === 'Families placed');
assert.ok(fam[2] < fam[1], 'a strict minimum fit places fewer families');
assert.ok(C.toMarkdown(c).includes('| Metric | Before | After |'));
console.log('testCalibrate: all passed');
