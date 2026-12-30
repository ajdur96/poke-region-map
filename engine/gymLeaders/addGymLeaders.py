#!/usr/bin/env python3
"""Gym leaders the engine has no sprites for: a walking sprite and a battle sprite each (leaders.json, ST-20).

Usage: python engine/gymLeaders/addGymLeaders.py ENGINE [--art FOLDER]

The art comes from Team Aqua's Asset Repo (engine/teamAqua.py), or from FOLDER, your own copy of it. NOTICE credits the
artists. Writes the PNGs into the engine and adds
OBJ_EVENT_GFX_LEADER_<NAME> and TRAINER_PIC_LEADER_<NAME> behind the engine's own, so none of its ids change. A trainer in
trainers.party asks for the battle sprite with "Pic: Leader <Name>". Needs Pillow.
"""
import argparse
import json
import os
import re
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import teamAqua  # noqa: E402

OBJECTS = os.path.join('src', 'data', 'object_events')
WALK_FRAMES = 0, 1, 2, 0, 0, 1, 1, 2, 2         # a sheet that only stands: Emerald's own leaders do the same
WIDTHS = {144: 16, 48: 16, 288: 32}              # sheet width: frame width


class GymLeaderError(Exception):
    pass


def loadLeaders():
    with open(os.path.join(HERE, 'leaders.json'), encoding='utf-8') as f:
        return json.load(f)


def readSprite(path, name):
    """An indexed picture whose colour 0 is its background, in 16 colours."""
    im = Image.open(path)
    if im.mode != 'P':
        raise GymLeaderError(f'{name}: {path} is not an indexed picture')
    palette = im.getpalette()
    background = im.getpixel((0, 0))
    used = [i for i in sorted(set(im.tobytes())) if i != background]
    if len(used) > 15:
        raise GymLeaderError(f'{name}: {path} has {len(used)} colours and a background, more than 16')
    to = bytearray(256)
    for k, i in enumerate(used, 1):
        to[i] = k
    out = Image.frombytes('P', im.size, im.tobytes().translate(bytes(to)))
    colours = [palette[3*i:3*i + 3] for i in [background] + used]
    out.putpalette([v for c in colours + [[0, 0, 0]]*(16 - len(colours)) for v in c])
    return out


def insert(engine, rel, pattern, text):
    """Put text in front of the one place pattern matches."""
    path = os.path.join(engine, rel)
    with open(path, encoding='utf-8') as f:
        old = f.read()
    found = list(re.finditer(pattern, old, re.M))
    if len(found) != 1:
        raise GymLeaderError(f'{rel}: "{pattern}" found {len(found)} times, expected once')
    at = found[0].start()
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(old[:at] + text + old[at:])


def append(engine, rel, text):
    with open(os.path.join(engine, rel), 'a', encoding='utf-8', newline='\n') as f:
        f.write('\n' + text)


def graphicsInfo(name, tag, width):
    return f'''const struct ObjectEventGraphicsInfo gObjectEventGraphicsInfo_Leader{name} = {{
    .tileTag = TAG_NONE,
    .paletteTag = {tag},
    .reflectionPaletteTag = OBJ_EVENT_PAL_TAG_NONE,
    .size = {width*32//2},
    .width = {width},
    .height = 32,
    .paletteSlot = PALSLOT_NPC_SPECIAL,
    .shadowSize = SHADOW_SIZE_M,
    .inanimate = FALSE,
    .compressed = FALSE,
    .tracks = TRACKS_FOOT,
    .oam = &gObjectEventBaseOam_{width}x32,
    .subspriteTables = sOamTables_{width}x32,
    .anims = sAnimTable_Standard,
    .images = sPicTable_Leader{name},
    .affineAnims = gDummySpriteAffineAnimTable,
}};
'''


def build(engine, art=None):
    spec = loadLeaders()
    art = art or teamAqua.fetch([leader[part] for leader in spec['leaders'] for part in ('walk', 'battle')])
    leaders, firstTag = spec['leaders'], int(spec['firstPaletteTag'], 16)
    with open(os.path.join(engine, 'include', 'constants', 'event_objects.h'), encoding='utf-8') as f:
        header = f.read()
    if 'OBJ_EVENT_GFX_LEADER_' in header:
        raise GymLeaderError('the engine already has these leaders (applied twice?)')
    taken = {int(v, 16) for v in re.findall(r'^#define OBJ_EVENT_PAL_TAG_\w+\s+(0x[0-9A-Fa-f]+)', header, re.M)}
    if taken & set(range(firstTag, firstTag + len(leaders))):
        raise GymLeaderError(f'palette tags from {firstTag:#x} on are taken')

    people, fronts = 'graphics/object_events/pics/people/aqua_leaders', 'graphics/trainers/front_pics'
    os.makedirs(os.path.join(engine, people), exist_ok=True)
    rows = {k: [] for k in ('gfx', 'tags', 'pics', 'tables', 'infos', 'externs', 'pointers', 'palettes', 'trainerIds', 'trainerPics', 'trainerInfos')}
    for k, leader in enumerate(leaders):
        name, upper = leader['name'], leader['name'].upper()
        walk, battle = (readSprite(os.path.join(art, *leader[part].split('/')), name) for part in ('walk', 'battle'))
        if walk.width not in WIDTHS or walk.height != 32 or battle.size != (64, 64):
            raise GymLeaderError(f'{name}: sizes {walk.size} and {battle.size} are not what the engine draws')
        width = WIDTHS[walk.width]
        frames = range(9) if walk.width//width == 9 else WALK_FRAMES
        walk.save(os.path.join(engine, people, f'{name.lower()}.png'), bits=4)
        battle.save(os.path.join(engine, fronts, f'leader_{name.lower()}.png'), bits=4)
        tag = f'OBJ_EVENT_PAL_TAG_LEADER_{upper}'
        rows['gfx'].append(f'    OBJ_EVENT_GFX_LEADER_{upper},\n')
        rows['tags'].append(f'#define {tag:<41} {firstTag + k:#x}\n')
        rows['pics'] += [f'const u32 gObjectEventPic_Leader{name}[] = INCGFX_U32("{people}/{name.lower()}.png", ".4bpp", "-mwidth {width//8} -mheight 4");\n',
                         f'const u16 gObjectEventPal_Leader{name}[] = INCGFX_U16("{people}/{name.lower()}.png", ".gbapal");\n']
        rows['tables'].append(f'static const struct SpriteFrameImage sPicTable_Leader{name}[] = {{\n'
                              + ''.join(f'    overworld_frame(gObjectEventPic_Leader{name}, {width//8}, 4, {f}),\n' for f in frames) + '};\n')
        rows['infos'].append(graphicsInfo(name, tag, width))
        rows['externs'].append(f'extern const struct ObjectEventGraphicsInfo gObjectEventGraphicsInfo_Leader{name};\n')
        rows['pointers'].append(f'    [OBJ_EVENT_GFX_LEADER_{upper}] = &gObjectEventGraphicsInfo_Leader{name},\n')
        rows['palettes'].append(f'    {{gObjectEventPal_Leader{name}, {tag}}},\n')
        rows['trainerIds'].append(f'    TRAINER_PIC_LEADER_{upper},\n')
        rows['trainerPics'] += [f'const u32 gTrainerFrontPic_Leader{name}[] = INCGFX_U32("{fronts}/leader_{name.lower()}.png", ".4bpp.smol");\n',
                                f'const u16 gTrainerPalette_Leader{name}[] = INCGFX_U16("{fronts}/leader_{name.lower()}.png", ".gbapal");\n']
        rows['trainerInfos'].append(f'    [TRAINER_PIC_LEADER_{upper}] =\n    {{\n        .frontPic = TRAINER_FRONT_PIC(gTrainerFrontPic_Leader{name}, gTrainerPalette_Leader{name}),\n    }},\n')
    text = {k: ''.join(v) for k, v in rows.items()}

    insert(engine, 'include/constants/event_objects.h', r'^    NUM_OBJ_EVENT_GFX,$', text['gfx'])
    insert(engine, 'include/constants/event_objects.h', r'^#define OBJ_EVENT_PAL_TAG_NONE\s', text['tags'])
    append(engine, os.path.join(OBJECTS, 'object_event_graphics.h'), text['pics'])
    append(engine, os.path.join(OBJECTS, 'object_event_pic_tables.h'), text['tables'])
    append(engine, os.path.join(OBJECTS, 'object_event_graphics_info.h'), text['infos'])
    pointers = os.path.join(OBJECTS, 'object_event_graphics_info_pointers.h')
    insert(engine, pointers, r'^const struct ObjectEventGraphicsInfo \*const gObjectEventGraphicsInfoPointers\[', text['externs'] + '\n')
    insert(engine, pointers, r'^\};\n\nconst struct ObjectEventGraphicsInfo \*const gMauvilleOldManGraphicsInfoPointers', text['pointers'])
    insert(engine, 'src/event_object_movement.c', r'^#ifdef BUGFIX\n    \{NULL,\s+OBJ_EVENT_PAL_TAG_NONE\},', text['palettes'])
    insert(engine, 'include/constants/trainers.h', r'^    TRAINER_PIC_COUNT,$', text['trainerIds'])
    insert(engine, 'src/data/graphics/trainers.h', r'^const struct TrainerPicInfo gTrainerPicInfo\[', text['trainerPics'] + '\n')
    path = os.path.join(engine, 'src', 'data', 'graphics', 'trainers.h')
    with open(path, encoding='utf-8') as f:
        old = f.read().rstrip()
    if not old.endswith('};'):
        raise GymLeaderError('src/data/graphics/trainers.h does not end with gTrainerPicInfo')
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(old[:-2] + text['trainerInfos'] + '};\n')
    return [leader['name'] for leader in leaders]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('engine')
    ap.add_argument('--art')
    a = ap.parse_args()
    try:
        print(f'{len(build(a.engine, a.art))} gym leaders added')
    except (GymLeaderError, teamAqua.DownloadError, OSError) as e:
        sys.exit(f'FAIL  {e}')


if __name__ == '__main__':
    main()
