"""Review sheet for O4's edge sets: one row per set with 4+ clear edge tiles, drawn in real art.

Row: context, scheme, fill A, fill B | core tiles (each with its corner signature) | extras (touch both fills but sit
in no single place). General sets are drawn with the Petalburg secondary. Needs Pillow.

Usage: python3 tools/overworld/edgeSetSheet.py ENGINE_DIR [KB_JSON] [OUT_PNG]
"""
import json
import os
import sys

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
S = 32                      # drawn size of one metatile


def loadRender(engine):
    argv = sys.argv
    sys.argv = [argv[0], engine, '/dev/null']
    ns = {}
    src = open(os.path.join(HERE, '..', 'build_tile_model.py')).read()
    exec(src.split('layouts = [l for l in json.load(')[0], ns)
    sys.argv = argv
    return ns['render']


def fillImage(render, sec, fill):
    if isinstance(fill, int):
        return render('general', sec, fill).resize((S, S), Image.NEAREST)
    a, b, c, d = [int(v) for v in fill.split(':')[1].split('-')]
    im = Image.new('RGB', (32, 32))
    for i, m in enumerate((a, b, c, d)):
        im.paste(render('general', sec, m), ((i % 2)*16, (i//2)*16))
    return im.resize((S, S), Image.NEAREST)


def main(engine, kbPath, outPath):
    render = loadRender(engine)
    kb = json.load(open(kbPath))
    hasArt = lambda ctx: ctx == 'general' or os.path.exists(os.path.join(engine, 'data/tilesets/secondary', ctx, 'tiles.png'))
    rows = [s for s in kb['edgeSets']['sets'] if len(s['tiles']) >= 4 and hasArt(s['context'])]
    skipped = [s['context'] for s in kb['edgeSets']['sets'] if len(s['tiles']) >= 4 and not hasArt(s['context'])]
    if skipped:
        print(f'[edgeSetSheet] no art folder under that name, not drawn: {sorted(set(skipped))}')
    width = 260 + S*2 + 20 + S*16 + 20 + S*8
    sheet = Image.new('RGB', (width, 20 + len(rows)*(S + 22)), (250, 250, 250))
    dr = ImageDraw.Draw(sheet)
    y = 10
    for s in rows:
        sec = 'petalburg' if s['context'] == 'general' else s['context']
        dr.text((6, y + 4), f"{s['context']}  {s['fills'][0]} | {s['fills'][1]}", fill=(0, 0, 0))
        dr.text((6, y + 18), f"{s['scheme']}: {s['why']}"[:40], fill=(90, 90, 90))
        x = 260
        for f in s['fills']:
            sheet.paste(fillImage(render, sec, f), (x, y))
            x += S
        x += 20
        for t in s['tiles'][:16]:
            sheet.paste(render('general', sec, t['tile']).resize((S, S), Image.NEAREST), (x, y))
            dr.text((x, y + S + 1), t['corners'], fill=(0, 0, 160))
            x += S
        x = 260 + S*2 + 20 + S*16 + 20
        for t in s['extras'][:8]:
            sheet.paste(render('general', sec, t['tile']).resize((S, S), Image.NEAREST), (x, y))
            x += S
        y += S + 22
    sheet.save(outPath)
    print(f'[edgeSetSheet] wrote {outPath} ({len(rows)} sets)')


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, '..', '..', 'overworld', 'metatileKb.json'),
         sys.argv[3] if len(sys.argv) > 3 else 'edgeSets.png')
