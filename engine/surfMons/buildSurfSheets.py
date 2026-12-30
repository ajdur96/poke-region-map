#!/usr/bin/env python3
"""Surf sprites for the engine: one sheet per Pokémon that can learn Surf.

Usage: python engine/surfMons/buildSurfSheets.py ENGINE [--art FOLDER|none] [--report FILE]

The drawn ones are from Team Aqua's Asset Repo, downloaded when needed (surfArt.py); --art is your own copy of it, or none.
Every other Surf learner (or every one, with --art none) gets a sheet made from the engine's own follower sprite,
lowered into the water. Writes ENGINE/graphics/surf_mons/ and ENGINE/src/data/surf_mons.h. Needs Pillow.

A sheet is one column of the frames a Pokémon needs, each kept once. Its two tables in surf_mons.h pick from them: the
ride, drawn behind the player, and the overlay, what covers the player. Both go south, north, west (and east when it
isn't west mirrored), two frames each (Snorlax: four).
"""
import argparse
import json
import os
import re
import sys
from collections import Counter

from PIL import Image

import surfArt

MIRRORED, OWN_EAST, SMOOTH_OWN_EAST = 'SURF_ANIMS_MIRRORED', 'SURF_ANIMS_OWN_EAST', 'SURF_ANIMS_SMOOTH_OWN_EAST'
ANIMS = {6: MIRRORED, 8: OWN_EAST, 16: SMOOTH_OWN_EAST}
SUNK = 0.28                 # the share of a follower's height that is under water, at least
SHOWN_SOUTH = 15            # rows of it above the water when it faces the camera: more would hide the player's face
AHEAD = 6                   # columns it is moved forward when it swims west, where its frame has room
NECK = 13                   # columns of a 32-pixel frame, from the front, that cover the player when it swims west
WATERLINE = 25              # the row of a 32-pixel frame the water reaches; 64-pixel frames: the same place about the middle
MIN_WHITE = 600             # r + g + b a palette's lightest colour needs to pass for foam


class SurfSheetError(Exception):
    pass


def paletteOf(im):
    p = (im.getpalette() or [])[:48]
    return p + [0] * (48 - len(p))


def readText(*path):
    with open(os.path.join(*path), encoding='utf-8') as f:
        return f.read()


def readJasc(path):
    lines = readText(path).split('\n')
    return [int(v) for line in lines[3:19] for v in line.split()]


def stack(frames):
    w = frames[0].width
    sheet = Image.new('P', (w, w * len(frames)))
    for i, f in enumerate(frames):
        sheet.paste(f, (0, i * w))
    return sheet


def save(sheet, palette, path):
    if max(sheet.tobytes()) > 15:
        raise SurfSheetError(f'{path}: more than 16 colours')
    sheet.putpalette(palette)
    sheet.save(path, bits=4)


def shinyPalette(name, im, shiny, follower):
    """The shiny colours for a normal sheet's palette. A shiny sheet may keep its colours in another order: each is looked up at
    the pixels that use it. Where no shiny sheet fits, or it is the normal one again, the engine's follower gives the colours."""
    normal = paletteOf(im)
    if shiny is not None and name not in surfArt.OTHER_SHINY:
        pal = paletteOf(shiny)
        votes = {}
        for a, b in zip(im.tobytes(), shiny.tobytes()):
            votes.setdefault(a, Counter())[b] += 1
        found = [v for i in range(16) for b in [votes[i].most_common(1)[0][0] if i in votes else i] for v in pal[3*b:3*b + 3]]
        if found[3:] != normal[3:]:
            return found
    if follower is None:
        return None
    colours = [[tuple(p[i:i + 3]) for i in range(0, 48, 3)] for p in follower]
    turned = dict(zip(colours[0][:0:-1], colours[1][:0:-1]))
    return normal[:3] + [v for i in range(3, 48, 3) for v in turned.get(tuple(normal[i:i + 3]), normal[i:i + 3])]


def fromArt(name, files, follower):
    im = Image.open(files[0])
    w = im.width
    cut = [im.crop((0, y, w, y + w)) for y in range(0, im.height, w)]
    n = len(cut) if len(cut) == 6 else len(cut) // 2        # six frames: a ride with no overlay
    order = surfArt.ORDER.get(name, range(n))
    if n not in ANIMS or len(order) != n or len(cut) not in (n, 2 * n):
        raise SurfSheetError(f'{name}: {len(cut)} frames')
    ride = [cut[i] for i in order]
    overlay = [cut[n + i] for i in order] if len(cut) > n else []
    return ride, overlay, paletteOf(im), shinyPalette(name, im, Image.open(files[1]) if files[1] else None, follower)


def followerPalettes(engine, folder):
    return [readJasc(os.path.join(engine, folder, f'overworld_{k}.pal')) for k in ('normal', 'shiny')]


def fromFollower(engine, folder):
    """The engine's follower sprite, cut at the water with a line of foam. The player sits behind its head, going south and sideways."""
    im = Image.open(os.path.join(engine, folder, 'overworld.png'))
    w = im.height
    pals = followerPalettes(engine, folder)
    cut = [im.crop((x, 0, x + w, w)) for x in range(0, im.width, w)]
    if len(cut) < 6:
        raise SurfSheetError(f'{folder}: {len(cut)} follower frames')
    cut = cut[:8] if len(cut) == 8 else cut[:6]
    used = set(im.tobytes())
    light = max(range(1, 16), key=lambda i: min(sum(p[3*i:3*i + 3]) for p in pals))
    if min(sum(p[3*light:3*light + 3]) for p in pals) < MIN_WHITE:
        free = [i for i in range(1, 16) if i not in used]
        if free:
            light = free[0]
            for p in pals:
                p[3*light:3*light + 3] = [248, 248, 248]
    water = WATERLINE + (w - 32) // 2
    ride = []
    for n, f in enumerate(cut):
        box = f.point(lambda v: 255 if v else 0, 'L').getbbox()
        if box is None:
            raise SurfSheetError(f'{folder}: empty follower frame {n}')
        height = box[3] - box[1]
        deep = box[3] - max(2, round(height * SUNK))
        if n < 2:
            deep = min(deep, box[1] + SHOWN_SOUTH)
        ahead = 0
        if n in (4, 5):
            ahead = -min(AHEAD, box[0])
        elif n in (6, 7):
            ahead = min(AHEAD, w - box[2])
        out = Image.new('P', (w, w), 0)
        out.paste(f.crop((0, 0, w, deep)), (ahead, water - deep))
        row = [x for x in range(w) if out.getpixel((x, water - 1))] or [x for x in range(w) if out.getpixel((x, water - 2))]
        for x in range(max(0, min(row) - 2), min(w, max(row) + 3)):
            out.putpixel((x, water), light)
            if (x + n) % 3 and min(row) < x < max(row):
                out.putpixel((x, water + 1), light)
        ride.append(out)
    neck = NECK + (w - 32) // 2
    overlay = []
    for n, f in enumerate(ride):
        front = f if n < 2 else Image.new('P', (w, w), 0)
        if n in (4, 5):
            front.paste(f.crop((0, 0, neck, w)), (0, 0))
        elif n in (6, 7):
            front.paste(f.crop((w - neck, 0, w, w)), (w - neck, 0))
        overlay.append(front)
    return ride, overlay, pals[0], pals[1]


def followerFolder(engine, species):
    name = species.lower()
    cuts = [i for i, c in enumerate(name) if c == '_']
    for rel in [name] + [name[:i] + '/' + name[i + 1:] for i in reversed(cuts)]:
        folder = os.path.join('graphics', 'pokemon', rel)
        if os.path.exists(os.path.join(engine, folder, 'overworld.png')) and os.path.exists(os.path.join(engine, folder, 'overworld_normal.pal')):
            return folder
    return None


def build(engine, art=None):
    learners = json.loads(readText(engine, 'src', 'data', 'pokemon', 'all_learnables.json'))
    constants = set(re.findall(r'\bSPECIES_(\w+)', readText(engine, 'include', 'constants', 'species.h')))
    learners = {s for s, moves in learners.items() if 'MOVE_SURF' in moves}
    try:
        drawn = surfArt.sheets(art) if art else {}
    except surfArt.SurfArtError as err:
        raise SurfSheetError(err)
    out = os.path.join(engine, 'graphics', 'surf_mons')
    os.makedirs(out, exist_ok=True)
    head, rows = ['// Written by engine/surfMons/buildSurfSheets.py. Do not edit by hand.'], []
    report = {'art': [], 'follower': [], 'none': [], 'noShiny': []}
    for species in sorted((learners | {n.upper() for n in drawn}) & constants):
        name = species.lower()
        folder = followerFolder(engine, species)
        if name in drawn:
            ride, overlay, pal, shiny = fromArt(name, drawn[name], followerPalettes(engine, folder) if folder else None)
            report['art'].append(species)
        else:
            if folder is None:
                report['none'].append(species)
                continue
            ride, overlay, pal, shiny = fromFollower(engine, folder)
            report['follower'].append(species)
        if shiny is None:
            report['noShiny'].append(species)
        if overlay and not any(any(f.tobytes()) for f in overlay):
            overlay = []
        size = ride[0].width
        kept = {}
        for f in ride + overlay:
            kept.setdefault(f.tobytes(), (len(kept), f))
        sheet = stack([f for _, f in kept.values()])
        save(sheet, pal, os.path.join(out, name + '.png'))
        strip = Image.new('P', (8, 8), 0)
        save(strip, shiny or pal, os.path.join(out, name + '_shiny.png'))
        c = ''.join(p.capitalize() for p in species.split('_'))
        anims, tiles, path = ANIMS[len(ride)], size // 8, f'graphics/surf_mons/{name}'
        head.append(f'static const u32 sPic_{c}[] = INCGFX_U32("{path}.png", ".4bpp", "-mwidth {tiles} -mheight {tiles}");')
        head.append(f'static const u16 sPal_{c}[] = INCGFX_U16("{path}.png", ".gbapal");')
        head.append(f'static const u16 sShinyPal_{c}[] = INCGFX_U16("{path}_shiny.png", ".gbapal");')
        for part, frames, callback in (('Ride', ride, 'UpdateSurfBlobFieldEffect'), ('Overlay', overlay, 'SpriteCallbackDummy')):
            if frames:
                table = ', '.join(f'overworld_frame(sPic_{c}, {tiles}, {tiles}, {kept[f.tobytes()][0]})' for f in frames)
                head.append(f'static const struct SpriteFrameImage s{part}_{c}Pics[] = {{ {table} }};')
                head.append(f'SURF_TEMPLATE(s{part}_{c}, {size}, {anims}, {callback});')
        rows.append(f'    {{SPECIES_{species}, {anims}, sPal_{c}, sShinyPal_{c}, &sRide_{c}, {"&sOverlay_" + c if overlay else "NULL"}}},')
    if not rows:
        raise SurfSheetError('no Surf learner has a sprite')
    head += ['', 'static const struct SurfMon sSurfMons[] =', '{'] + rows + ['};', '']
    with open(os.path.join(engine, 'src', 'data', 'surf_mons.h'), 'w', encoding='utf-8', newline='\n') as f:
        f.write('\n'.join(head))
    return report


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('engine')
    ap.add_argument('--art')
    ap.add_argument('--report')
    a = ap.parse_args()
    try:
        report = build(a.engine, surfArt.find(a.art))
    except (SurfSheetError, surfArt.SurfArtError) as e:
        sys.exit(f'FAIL  {e}')
    print(', '.join(f'{k}: {len(v)}' for k, v in report.items()))
    if a.report:
        with open(a.report, 'w', encoding='utf-8') as f:
            json.dump(report, f, indent=1)


if __name__ == '__main__':
    main()
