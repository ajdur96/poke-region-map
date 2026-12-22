// O6: solve a fixture (one square and its neighbour), run the gates, write the result.
// Usage: node overworld/solver/runPair.js [FIXTURE] [OUT_JSON]
//   defaults: overworld/solver/fixtures/grassPair.json, overworld/solver/out/grassPair.json
// The output feeds tools/overworld/renderSolverSheet.py (review sheet) and, later, X4 (export).
'use strict';
const fs = require('fs'), path = require('path');
const S = require('./solver.js'), G = require('./gates.js');

const ROOT = path.join(__dirname, '..', '..');
const load = p => JSON.parse(fs.readFileSync(p, 'utf8'));

function runPair(fx, opts = {}){
  const kb = opts.kb || load(path.join(ROOT, 'overworld', 'metatileKb.json'));
  const atlas = opts.atlas || load(path.join(ROOT, 'overworld', 'featureAtlas.json'));
  const R = opts.rules || S.loadRules(load(path.join(__dirname, `rules-${fx.secondary}.json`)));
  const t0 = Date.now(), res = S.solvePair(R, fx, opts), ms = Date.now() - t0;
  if (!res.ok) return { ok:false, ms, log:res.log, reject:res.reject };
  const maps = res.squares.map((q, i) => ({ blocks:S.blocks(R, q.cells), w:fx.N, h:fx.N, ports:q.openings, x:fx.squares[i].x, y:fx.squares[i].y }));
  const technical = G.technical(kb, fx.secondary, maps, fx.seams);
  const gameplay = G.gameplay(kb, fx.secondary, maps, fx.seams);
  const visual = G.visual(atlas, fx.secondary, maps);
  return {
    ok:technical.pass && gameplay.pass, ms, step:res.step, log:res.log,
    gates:{ technical:{ pass:technical.pass, pairsChecked:technical.pairsChecked, issues:technical.issues.slice(0, 50) },
            gameplay:{ pass:gameplay.pass, openings:gameplay.openings, seamOpenings:gameplay.seamOpenings, issues:gameplay.issues.slice(0, 50) }, visual },
    squares:res.squares.map((q, i) => ({ x:fx.squares[i].x, y:fx.squares[i].y, w:fx.N, h:fx.N, blocks:maps[i].blocks,
      openings:q.openings, stamps:q.placed, reserved:Array.from(q.reserved), backtracks:q.backtracks })),
    secondary:fx.secondary, seams:fx.seams, ...(fx.border ? { border:fx.border } : {}),
  };
}

if (require.main === module){
  const fxPath = process.argv[2] || path.join(__dirname, 'fixtures', 'grassPair.json');
  const out = process.argv[3] || path.join(__dirname, 'out', path.basename(fxPath));
  const r = runPair(load(fxPath));
  fs.mkdirSync(path.dirname(out), { recursive:true });
  fs.writeFileSync(out, JSON.stringify(r) + '\n');
  console.log(r.log.join('\n'));
  if (!r.ok && r.reject) console.log(`REJECT ${r.reject}`);
  else console.log(`technical ${r.gates.technical.pass ? 'PASS' : 'FAIL'} (${r.gates.technical.pairsChecked} pairs, ${r.gates.technical.issues.length} issues), ` +
    `gameplay ${r.gates.gameplay.pass ? 'PASS' : 'FAIL'} (${r.gates.gameplay.openings} openings, ${r.gates.gameplay.issues.length} issues), ` +
    `2×2 seen in routes ${(100*r.gates.visual.seenInRoutes).toFixed(1)}%, ${r.ms} ms, rung "${r.step}"`);
  console.log(`[runPair] wrote ${out}`);
  process.exit(r.ok ? 0 : 1);
}
module.exports = { runPair };
