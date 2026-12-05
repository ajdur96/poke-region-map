# Regression gallery for the overworld generator (replan step 1, "freeze and measure", decided 2026-12-05).
#
# Renders the same fixed scenarios on every run, with and without the problem overlay, and writes the audit numbers,
# so a change is judged by pictures and by the same strict checks every time. Read-only: it never changes the generator.
#
# Regions are fixtures: the first run makes each demo region from its seed (demoForge({seed})) and saves
# each demo region (the editor state) to docs/gallery/fixtures/demo_<seed>.json and every later run loads those files.
# Scenarios are then picked by what the square is (tileset, role, relief) — the same squares every run. Real regions
# exported from the Forge (EXPORT JSON → regionMap.json) can be dropped into fixtures/ too (any *.json there is used).
#
# Usage: python3 tools/gallery.py <label>            → docs/gallery/<label>/ (PNGs + report.json + report.md)
#        python3 tools/gallery.py x --plans-only      → the plan check per fixture only, printed
#        python3 tools/gallery.py compare <a> <b>     → docs/gallery/compare_<a>_vs_<b>.html (side by side)
import asyncio, base64, json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUTDIR = os.path.join(ROOT, 'docs', 'gallery')
SEEDS = [1, 2, 3, 4, 5]
# name → test on a fitted square s (and its 3×3 window ws); the first match over SEEDS wins
PICK = r'''(sqs, win) => ({
  grassland:  s => s.tileset === 'petalburg' && !s.town && s.role === 'traverse',
  forest:     s => s.tileset === 'rustboro' && !s.town && s.role !== 'wild',
  desert:     s => s.tileset === 'mauville' && !s.town,
  coast:      s => /sea/.test(s.role) || (s.tileset === 'mossdeep' && !s.town) || (s.waterK && [...s.waterK].filter(v => v === 1).length > 100),
  mountain:   s => s.tileset === 'lavaridge',
  river:      s => s.role === 'river crossing',
  town:       s => !!s.town,
  cliffs:     s => s.stats && s.stats.relief && s.stats.relief.levels.length >= 3,
  mixed:      s => new Set(win(s).map(q => q.tileset)).size >= 3,
  sparse:     s => s.tileset === 'fallarbor',
  wild:       s => s.role === 'wild',
  junction:   s => s.role === 'junction',
})'''

async def run(label):
    from playwright.async_api import async_playwright
    out = os.path.join(OUTDIR, label); os.makedirs(out, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1600, 'height': 1600}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file://' + os.path.join(ROOT, 'demo', 'index.html')); await pg.wait_for_timeout(1500)
        found, report, plans = {}, [], []
        fx = os.path.join(OUTDIR, 'fixtures'); os.makedirs(fx, exist_ok=True)
        for seed in SEEDS:                     # make the demo fixtures once
            f = os.path.join(fx, f'demo_{seed}.json')
            if not os.path.exists(f):
                await pg.evaluate('demoForge({seed:%d})' % seed); await pg.wait_for_timeout(1500)
                open(f, 'w').write(await pg.evaluate('() => JSON.stringify(serialize())'))
        fixtures = sorted(n for n in os.listdir(fx) if n.endswith('.json'))
        async def load(name):
            await pg.evaluate('(t) => loadRegion(JSON.parse(t), "gallery fixture")', open(os.path.join(fx, name)).read()); await pg.wait_for_timeout(800)
        for seed in fixtures:
            await load(seed)
            picks = await pg.evaluate('''(PICK) => { const c0 = { x:0, y:0 }, inp = overworldInput(c0), plan = OverworldGen.planMasses(inp), rp = OverworldGen.planRoutes(inp, plan);
              const fit = OverworldGen.fitTemplates(inp, plan, rp, OW_TEMPLATES, { vocab:OW_TILE_MODEL.edge2 }), at = new Map(fit.squares.map(s => [s.x + ',' + s.y, s]));
              const win = s => { const r = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++){ const q = at.get((s.x + dx) + ',' + (s.y + dy)); if (q) r.push(q); } return r; };
              const tests = eval(PICK)(fit.squares, win), out = {};
              for (const [k, f] of Object.entries(tests)) out[k] = fit.squares.filter(q => { try { return f(q); } catch (e) { return false; } }).slice(0, 30).map(s => ({ x:s.x, y:s.y, tileset:s.tileset, role:s.role, town:s.town || null }));
              return out; }''', PICK)
            pa = await pg.evaluate('''() => { const inp = overworldInput({ x:0, y:0 }), plan = OverworldGen.planMasses(inp), rp = OverworldGen.planRoutes(inp, plan);
              const a = OWValidate.auditPlan(inp, plan, rp, { tilesetOf:OverworldGen.squareTileset });
              return { ok:a.ok, hard:a.hard, totals:a.totals, examples:a.issues.filter(e => e.level === 'hard').slice(0, 40).map(e => `${e.rule}${e.sq ? ' @ ' + e.sq.x + ',' + e.sq.y : ''}: ${e.msg}`) }; }''')
            plans.append({'fixture': seed, **pa})
            for k, vs in picks.items():
                for v in vs:
                    if k in found: break
                    if not any(f['seed'] == seed and f['x'] == v['x'] and f['y'] == v['y'] for f in found.values()): found[k] = {**v, 'seed': seed}
        if PLANS_ONLY:
            await b.close(); print(json.dumps(plans, indent=1)); return
        await pg.click('#owBtn'); await pg.wait_for_timeout(1500)
        await pg.select_option('#owMode', 'tplreal'); await pg.wait_for_timeout(2500)
        for name, sc in sorted(found.items(), key=lambda kv: (kv[1]['seed'], kv[0])):
            await load(sc['seed'])
            for marked in (False, True):
                await pg.evaluate('''([x, y, m]) => { state.sel = null; state.cursor = { x, y }; document.getElementById('owAudit').checked = m; drawMassPlan(); }''', [sc['x'], sc['y'], marked])
                await pg.wait_for_timeout(400)
                for _ in range(20):            # the tile atlases load once; wait for them
                    if await pg.evaluate("() => !!(window.__owLast && window.__owLast.audit)"): break
                    await pg.wait_for_timeout(500); await pg.evaluate('drawMassPlan()')
                url = await pg.evaluate("() => document.getElementById('owCanvas').toDataURL()")
                open(os.path.join(out, f"{name}{'_marked' if marked else ''}.png"), 'wb').write(base64.b64decode(url.split(',')[1]))
            a = await pg.evaluate('''() => { const A = window.__owLast.audit; return { fitMs:window.__owLast.fitMs, tiles:A.tiles.totals, byTileset:Object.fromEntries(Object.entries(A.tiles.byTileset)), layout:A.layout.totals }; }''')
            report.append({'scenario': name, **sc, **a})
        await b.close()
    json.dump({'label': label, 'scenarios': report, 'plans': plans, 'errors': errs[:5]}, open(os.path.join(out, 'report.json'), 'w'), indent=1)
    pc = lambda a, b: f"{100*a/max(1, b):.1f}%"
    md = [f'# Gallery: {label}', '', 'Each scenario is a 3×3 window (centre square named). Audit is read-only; seams inside the window included.', '',
          '| Scenario | Seed, square | Tileset · role | Problem tiles | Pairs | 2×2 | 3×3 | Layout issues | Fit ms |', '|---|---|---|---|---|---|---|---|---|']
    for r in report:
        T = r['tiles']; L = ', '.join(f"{v} {k}" for k, v in r['layout'].items()) or 'none'
        md.append(f"| {r['scenario']} | {r['seed']}: {r['x']},{r['y']} | {r['tileset']} · {r['town'] or r['role']} | {pc(T['badTiles'], T['tiles'])} | {pc(T['badPairs'], T['pairs'])} | {pc(T['bad2'], T['win2'])} | {pc(T['bad3'], T['win3'])} | {L} | {r['fitMs']} |")
    md += ['', '## Plan check per fixture (whole region, before tiles)', '', '| Fixture | Result | Problems |', '|---|---|---|']
    for p in plans:
        md.append(f"| {p['fixture']} | {'passes' if p['ok'] else str(p['hard']) + ' hard'} | {', '.join(f'{v} {k}' for k, v in p['totals'].items()) or 'none'} |")
    md += ['', 'Yardstick: a real Emerald route judged against the other Emerald maps has (median) ~4% pairs, ~12% 2×2 and ~38% 3×3 that no other map shares.',
           f"Not found in these seeds: {', '.join(k for k in ['grassland','forest','desert','coast','mountain','river','town','cliffs','mixed','sparse','wild','junction'] if k not in {r['scenario'] for r in report}) or 'none'}.",
           f"Page errors: {errs[:3] or 'none'}"]
    open(os.path.join(out, 'report.md'), 'w').write('\n'.join(md) + '\n')
    print('\n'.join(md))

def compare(a, b):
    ra = json.load(open(os.path.join(OUTDIR, a, 'report.json'))); names = [r['scenario'] for r in ra['scenarios']]
    rows = ''.join(f'<h3>{n}</h3><div class="r"><figure><img src="{a}/{n}_marked.png"><figcaption>{a}</figcaption></figure>'
                   f'<figure><img src="{b}/{n}_marked.png"><figcaption>{b}</figcaption></figure></div>' for n in names)
    html = (f'<!doctype html><meta charset="utf-8"><title>{a} vs {b}</title><style>body{{font:14px sans-serif;background:#222;color:#eee}}'
            f'.r{{display:flex;gap:8px}}figure{{margin:0;flex:1}}img{{width:100%;image-rendering:pixelated}}</style><h2>{a} vs {b}</h2>{rows}')
    open(os.path.join(OUTDIR, f'compare_{a}_vs_{b}.html'), 'w').write(html)

PLANS_ONLY = '--plans-only' in sys.argv          # just the plan check per fixture, printed (fast)
if __name__ == '__main__':
    if sys.argv[1] == 'compare': compare(sys.argv[2], sys.argv[3])
    else: asyncio.run(run(sys.argv[1]))
