// Makes the Town Map in tests/fixtures/encounter-slice-package/townMap/ with the Forge's own pokeemerald export.
//   node tools/export/makeTownMapFixture.js [seed] [outDir]          (needs Playwright with Chromium)
// Opens demo/index.html (the offline Forge: fictional regions, same town picking, routing, drawing and export
// code as the full version), forges the seed, and runs exportPokeemerald. The clock and time zone are fixed, so
// the same seed gives the same files.
// The Forge fills up to 24 landmark names but the exporter has 16 slots (register conflict 2, phase R1), so
// landmarks past the 16th are removed first, the way the editor's DELETE tool does it.
const fs = require('fs'), http = require('http'), path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', '..');
const seed = Number(process.argv[2] ?? 1);
const outDir = path.resolve(process.argv[3] ?? path.join(ROOT, 'tests', 'fixtures', 'encounter-slice-package', 'townMap'));
const KEEP = ['region_export.json', 'graphics/map.png', 'graphics/map.pal', 'graphics/map.bin', 'preview.png'];

(async () => {
    const server = http.createServer((req, res) => {
        const file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
        fs.readFile(file, (err, data) => {
            res.writeHead(err ? 404 : 200, { 'content-type': file.endsWith('.html') ? 'text/html' : 'application/octet-stream' });
            res.end(data);
        });
    });
    await new Promise(done => server.listen(0, '127.0.0.1', done));
    const browser = await chromium.launch();
    try {
        const page = await (await browser.newContext({ timezoneId: 'America/New_York' })).newPage();
        await page.clock.setFixedTime('2026-12-21T12:00:00Z');
        await page.goto(`http://127.0.0.1:${server.address().port}/demo/index.html`);
        const result = await page.evaluate(async seed => {
            demoForge({ seed });
            const extra = state.towns.filter(t => t.kind === 'landmark').slice(EM_LANDMARK_SLOTS.length);
            state.towns = state.towns.filter(t => !extra.includes(t));
            renumber();  // drops the removed landmarks' own routes, as the editor does
            const got = {}, fetchPage = window.fetch;
            window.fetch = (url, ...rest) => fetchPage(String(url).startsWith('tools/') ? '/' + url : url, ...rest);
            zipStore = files => { for (const f of files) got[f.name] = Array.from(f.bytes); return new Uint8Array(0); };
            download = () => {};
            await exportPokeemerald();
            return { got, status: document.getElementById('status').textContent, removed: extra.map(t => t.name), region: state.regionName };
        }, seed);
        if (!result.got['region_export.json']) throw new Error('the Forge exported nothing: ' + result.status);
        for (const name of KEEP) {
            const file = path.join(outDir, name);
            fs.mkdirSync(path.dirname(file), { recursive: true });
            fs.writeFileSync(file, Buffer.from(result.got[name]));
        }
        console.log(`${result.region} (seed ${seed}) written to ${outDir}; landmarks removed: ${result.removed.join(', ') || 'none'}`);
    } finally {
        await browser.close();
        server.close();
    }
})();
