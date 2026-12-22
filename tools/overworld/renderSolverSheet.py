"""O6 review sheet: solver output (overworld/solver/runPair.js) drawn in real Emerald art, squares side by side as the
game joins them, with an overlay copy that marks the reserved corridors (path yellow, trail cyan), the openings (red)
and the hard stamps (white boxes, labelled with their atlas id).

Usage: python3 tools/overworld/renderSolverSheet.py ENGINE_DIR [SOLVED_JSON] [OUT_PNG]
       (defaults overworld/solver/out/grassPair.json, /tmp/o6-sheet.png; needs Pillow, like the classifier)
"""
import json
import os
import sys

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..')
sys.path.insert(0, HERE)
from measureForestSecondaries import loadClassifier   # noqa: E402
from addedMetatiles import addToRenderer               # noqa: E402

TS = 16


def drawMaps(render, solved):
    sqs, sec = solved['squares'], solved['secondary']
    W, H = sum(q['w'] for q in sqs), sqs[0]['h']
    im = Image.new('RGB', (W*TS, H*TS))
    ox = 0
    for q in sqs:
        for i, b in enumerate(q['blocks']):
            im.paste(render('general', sec, b & 0x3FF), ((ox + i % q['w'])*TS, (i // q['w'])*TS))
        ox += q['w']
    return im


def overlay(base, solved):
    im = base.convert('RGBA')
    lay = Image.new('RGBA', im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    ox = 0
    for q in solved['squares']:
        w = q['w']
        for i, r in enumerate(q['reserved']):
            if r:
                x, y = (ox + i % w)*TS, (i // w)*TS
                d.rectangle([x, y, x + TS - 1, y + TS - 1], fill=(255, 220, 0, 70) if r == 1 else (0, 220, 255, 70))
        for cells in q['openings'].values():
            for c in cells:
                x, y = (ox + c % w)*TS, (c // w)*TS
                d.rectangle([x, y, x + TS - 1, y + TS - 1], outline=(255, 40, 40, 255), width=2)
        for s in q['stamps']:
            x, y = (ox + s['x'])*TS, s['y']*TS
            d.rectangle([x - 1, y - 1, x + 3*TS, y + 3*TS], outline=(255, 255, 255, 255), width=2)
            d.text((x + 2, y + 1), s['id'], fill=(255, 255, 255, 255))
        ox += w
    d.line([(sum(q['w'] for q in solved['squares'][:1])*TS, 0), (solved['squares'][0]['w']*TS, im.size[1])], fill=(255, 0, 255, 160), width=1)
    return Image.alpha_composite(im, lay).convert('RGB')


def main(engine, solvedPath, outPath):
    solved = json.load(open(solvedPath))
    ns = loadClassifier(engine)
    addToRenderer(ns)
    base = drawMaps(ns['render'], solved)
    ov = overlay(base, solved)
    pad = 24
    sheet = Image.new('RGB', (base.size[0], 2*base.size[1] + 2*pad), (30, 30, 30))
    d = ImageDraw.Draw(sheet)
    g = solved['gates']
    d.text((6, 6), f"O6 solver: {len(solved['squares'])} squares, rung '{solved['step']}', technical "
                   f"{'PASS' if g['technical']['pass'] else 'FAIL'}, gameplay {'PASS' if g['gameplay']['pass'] else 'FAIL'}, "
                   f"2x2 seen in routes {100*g['visual']['seenInRoutes']:.1f}%", fill=(230, 230, 230))
    sheet.paste(base, (0, pad))
    d.text((6, pad + base.size[1] + 6), 'Overlay: path yellow, trail cyan, openings red, stamps white, seam magenta',
           fill=(230, 230, 230))
    sheet.paste(ov, (0, 2*pad + base.size[1]))
    sheet.save(outPath)
    print(f'[solverSheet] wrote {outPath}')


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, 'overworld', 'solver', 'out', 'grassPair.json'),
         sys.argv[3] if len(sys.argv) > 3 else '/tmp/o6-sheet.png')
