#!/usr/bin/env python3
"""Surf sprites for the engine: one sheet per Pokémon that can learn Surf.

Usage: python engine/surfMons/buildSurfSheets.py ENGINE [--art ZIP_OR_FOLDER] [--report FILE]

--art is a copy of Shiny-Miner/dynamic_surf_ows_masters-expansion, zipped as GitHub gives it or unpacked. Its art isn't
kept in this repo; the builds find it through buildRom.py --surf-art or $SURF_ART.
Every other Surf learner (or every one, without --art) gets a sheet made from the engine's own follower sprite,
lowered into the water. Writes ENGINE/graphics/surf_mons/ and ENGINE/src/data/surf_mons.h. Needs Pillow.

A sheet is one column of the frames a Pokémon needs, each kept once. Its two tables in surf_mons.h pick from them: the
ride, drawn behind the player, and the overlay, what covers the player. Both go south, north, west (and east when it
isn't west mirrored), two frames each (Snorlax: four).
"""
import argparse
import io
import json
import os
import re
import sys
import zipfile

from PIL import Image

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


class Art:
    """The project's files by their path inside it, from a zip or a folder. Nothing is unpacked to disk."""

    HEADER = 'src/surf_mons.h'

    def __init__(self, path):
        self.path, self.zip = path, None
        if os.path.isdir(path):
            self.names = {os.path.relpath(os.path.join(root, n), path).replace(os.sep, '/') for root, _, names in os.walk(path) for n in names}
            self.top = ''
        elif zipfile.is_zipfile(path):
            self.zip = zipfile.ZipFile(path)
            self.names = set(self.zip.namelist())
            self.top = min((n[:-len(self.HEADER)] for n in self.names if n.endswith(self.HEADER)), key=len, default='')
        else:
            raise SurfSheetError(f'surf art {path}: no such folder or zip')
        if self.top + self.HEADER not in self.names:
            raise SurfSheetError(f'surf art {path}: no {self.HEADER} in it')

    def has(self, rel):
        return self.top + rel in self.names

    def read(self, rel):
        if self.zip:
            return self.zip.read(self.top + rel)
        with open(os.path.join(self.path, rel), 'rb') as f:
            return f.read()

    def image(self, rel):
        return Image.open(io.BytesIO(self.read(rel)))

    def drawn(self):
        start = self.top + 'graphics/'
        return {n[len(start):-4] for n in self.names if n.startswith(start) and n.endswith('.png') and '/' not in n[len(start):]}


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


def artOrder(text):
    """name -> (ride frames, overlay frames), as the project's surf_mons.h lists them: some sheets are drawn in another order."""
    order = {}
    for kind, name, body in re.findall(r'SpriteFrameImage gSurfing(Overworld|Overlay)PicTable_(\w+)\[\] = \{(.*?)\};', text, re.S):
        frames = [int(n) for n in re.findall(r'overworld_frame\([^)]*,\s*(\d+)\)', re.sub(r'//.*', '', body))]
        if frames:
            order.setdefault(name.lower(), {}).setdefault(kind, frames)
    return order


def fromArt(art, name, order):
    im = art.image(f'graphics/{name}.png')
    w = im.width
    cut = [im.crop((0, y, w, y + w)) for y in range(0, im.height, w)]
    ride = [cut[i] for i in order['Overworld']]
    overlay = [cut[i] for i in order.get('Overlay', []) if i < len(cut)]
    if len(ride) not in ANIMS or len(overlay) not in (0, len(ride)):
        raise SurfSheetError(f'{name}: {len(ride)} ride frames and {len(overlay)} overlay frames')
    shiny = f'graphics/shiny/{name}Shiny.png'
    return ride, overlay, paletteOf(im), paletteOf(art.image(shiny)) if art.has(shiny) else None


def fromFollower(engine, folder):
    """The engine's follower sprite, cut at the water with a line of foam. The player sits behind its head, going south and sideways."""
    im = Image.open(os.path.join(engine, folder, 'overworld.png'))
    w = im.height
    pals = [readJasc(os.path.join(engine, folder, f'overworld_{k}.pal')) for k in ('normal', 'shiny')]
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
    art = Art(art) if art else None
    order = artOrder(art.read(Art.HEADER).decode('utf-8')) if art else {}
    drawn = art.drawn() if art else set()
    out = os.path.join(engine, 'graphics', 'surf_mons')
    os.makedirs(out, exist_ok=True)
    head, rows = ['// Written by engine/surfMons/buildSurfSheets.py. Do not edit by hand.'], []
    report = {'art': [], 'follower': [], 'none': [], 'noShiny': []}
    for species in sorted((learners | {n.upper() for n in drawn}) & constants):
        name = species.lower()
        if name in drawn:
            ride, overlay, pal, shiny = fromArt(art, name, order.get(name, {'Overworld': range(6), 'Overlay': range(6, 12)}))
            report['art'].append(species)
        else:
            folder = followerFolder(engine, species)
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
        report = build(a.engine, a.art)
    except SurfSheetError as e:
        sys.exit(f'FAIL  {e}')
    print(', '.join(f'{k}: {len(v)}' for k, v in report.items()))
    if a.report:
        with open(a.report, 'w', encoding='utf-8') as f:
            json.dump(report, f, indent=1)


if __name__ == '__main__':
    main()
