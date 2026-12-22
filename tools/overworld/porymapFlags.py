#!/usr/bin/env python3
"""O7: the checkers' flags as a Porymap script, so a region can be reviewed by eye on its own maps.

Usage:
    python3 tools/overworld/regionCheck.py PACKAGE --out REPORT_JSON
    python3 tools/overworld/porymapFlags.py REPORT_JSON PACKAGE OUT_JS

In Porymap, open the engine folder the package was applied to (tools/export/buildRom.py, --no-build is enough), then
Options > Custom Scripts and add OUT_JS. Each map opens with its flags drawn on it: red boxes are fails, yellow ones
are for a person to judge. Tools > "Region check flags" (Ctrl+Shift+F) hides and shows them. The script only draws; it never changes a map.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from regionCheck import REPORT_FORMAT, loadPackage  # noqa: E402

COLOURS = {'fail': '#E02020', 'flag': '#FFD000'}
SCRIPT = '''// Made by tools/overworld/porymapFlags.py from a region check report. Draws only; edits nothing.
const FLAGS = %s;
const COLOURS = %s;
const LAYER = 77;
let shown = true;

function draw(mapName){
  overlay.clear(LAYER);
  for (const f of FLAGS[mapName] || []){
    const colour = COLOURS[f.level], x = f.x*16, y = f.y*16;
    overlay.addRect(x, y, f.w*16, f.h*16, colour, colour.replace('#', '#40'), 0, LAYER);
    overlay.addRect(x, y + f.h*16, f.text.length*5 + 6, 14, '#000000', '#C0000000', 0, LAYER);   // a dark plate, so the label reads on trees
    overlay.addText(f.text, x, y + f.h*16, colour, 8, LAYER);
  }
  overlay.setVisibility(shown, LAYER);
}
export function toggleFlags(){ shown = !shown; overlay.setVisibility(shown, LAYER); }
export function onProjectOpened(projectPath){ utility.registerToggleAction('toggleFlags', 'Region check flags', 'Ctrl+Shift+F', true); }
export function onMapOpened(mapName){
  draw(mapName);
  const n = (FLAGS[mapName] || []).length;
  if (mapName in FLAGS) utility.log(`region check: ${n} flags on ${mapName}`);
}
'''


def build(report, maps):
    if report.get('format') != REPORT_FORMAT:
        raise ValueError(f'not a region check report: {report.get("format")!r}')
    flags = {d['map']['name']: [] for d in maps.values()}
    for f in report['flags']:
        flags[maps[f['map']]['map']['name']].append(
            {'x': f['x'], 'y': f['y'], 'w': f['w'], 'h': f['h'], 'level': f['level'], 'text': f'{f["check"]}: {f["rule"]}'})
    return SCRIPT % (json.dumps(flags, indent=1), json.dumps(COLOURS))


def main(reportPath, packageDir, outPath):
    with open(reportPath, encoding='utf-8') as f:
        report = json.load(f)
    text = build(report, loadPackage(packageDir)[0])
    with open(outPath, 'w', encoding='utf-8') as f:
        f.write(text)
    print(f'wrote {outPath}: {len(report["flags"])} flags')


if __name__ == '__main__':
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    main(*sys.argv[1:])
