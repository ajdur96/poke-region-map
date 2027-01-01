// node tests/forge/testCenterInput.js : the frame centre typed into the Forge
const assert = require('assert'), { parse, format } = require('../../src/forge/centerInput.js');
const slc = { lat:40.591, lng:-111.768 };
for (const t of ['40.591, -111.768', ' 40.591,-111.768 ', '40.591 -111.768', '(40.591, -111.768)', '40.591 N, 111.768 W', '40.591° n 111.768° w', '40.591, \u2212111.768']) assert.deepStrictEqual(parse(t), slc, t);
assert.deepStrictEqual(parse('33.9 S, 18.4 E'), { lat:-33.9, lng:18.4 });
for (const t of ['', 'Salt Lake City', '40.591', '40.591, -111.768, 9', '-111.768, 40.591', '40, -200', '89, 0']) assert.ok(parse(t).error, t);
assert.match(parse('-111.768, 40.591').error, /Latitude comes first/);
assert.deepStrictEqual(parse(format(slc)), slc);
assert.strictEqual(format({ lat:10, lng:190 }), '10.00000, -170.00000');
console.log('all passed');
