// The O4 knowledge base plus every metatile this project adds (engine/*/metatiles.json), for Node. tools/overworld/addedMetatiles.py
// does the same in Python.
'use strict';
const fs = require('fs'), path = require('path');
const { withAdded } = require('./gates.js');

const ROOT = path.join(__dirname, '..', '..'), ENGINE = path.join(ROOT, 'engine');
const load = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const addedSets = () => fs.readdirSync(ENGINE).sort().map(d => path.join(ENGINE, d, 'metatiles.json')).filter(p => fs.existsSync(p)).map(load);
const loadKb = () => addedSets().reduce(withAdded, load(path.join(ROOT, 'overworld', 'metatileKb.json')));
module.exports = { loadKb };
