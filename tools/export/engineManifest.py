#!/usr/bin/env python3
"""Engine manifest (X8): the numbers behind the engine's names, for writing regions without the engine source.

Usage (after a build):
    python3 tools/export/engineManifest.py ENGINE [OUT_JSON]        default ENGINE/engine_manifest.json

A map's events are written with names: OBJ_EVENT_GFX_BOY_2, FLAG_HIDE_..., MAP_OLDALE_TOWN_MART,
Common_EventScript_... The compiled ROM holds only numbers and addresses. This asks the compiler for every
such constant and the ELF file for every event script's address, and saves both with the ROM's SHA-1.
The addresses belong to that one ROM: tools/export/regionBlock.py refuses a manifest from another build.

    {"format": "poke-region-map-engine/1", "romSha1": "...",
     "constants": {"FLAG_...": 1, ...}, "scripts": {"Route101_EventScript_Boy": 136886251, ...}}

Needs arm-none-eabi-gcc's tools. Standard library only.
"""
import glob
import hashlib
import json
import os
import re
import struct
import subprocess
import sys
import tempfile

FORMAT = 'poke-region-map-engine/1'
HEADERS = ['event_bg', 'event_object_movement', 'event_objects', 'flags', 'heal_locations', 'items', 'map_event_ids', 'map_types', 'maps',
           'opponents', 'region_map_sections', 'secret_bases', 'songs', 'species', 'trainer_hill', 'trainer_types', 'vars', 'weather', 'berry']
PREFIXES = ('BERRY_TREE_', 'BG_EVENT_', 'COORD_EVENT_WEATHER_', 'FLAG_', 'HEAL_LOCATION_', 'ITEM_', 'LOCALID_', 'MAP_', 'MAPSEC_',
            'MOVEMENT_TYPE_', 'MUS_', 'OBJ_EVENT_GFX_', 'SECRET_BASE_', 'SPECIES_', 'TRAINER_', 'TRIGGER_RUN_', 'VAR_',
            'WARP_ID_', 'WEATHER_')
CPP_FLAGS = ['-iquote', 'include', '-DMODERN=1', '-DTESTING=0', '-DEMERALD', '-std=gnu17']


class ManifestError(Exception):
    pass


def run(cmd, engine, **kw):
    r = subprocess.run(cmd, cwd=engine, capture_output=True, **kw)
    if r.returncode:
        raise ManifestError(f'{cmd[0]} failed:\n' + r.stderr.decode(errors='replace')[-3000:])
    return r.stdout


def constants(engine):
    source = '#include "global.h"\n' + ''.join(f'#include "constants/{h}.h"\n' for h in HEADERS)
    with tempfile.TemporaryDirectory() as tmp:
        c, o, b = (os.path.join(tmp, n) for n in ('names.c', 'names.o', 'names.bin'))
        with open(c, 'w', encoding='utf-8') as f:
            f.write(source)
        text = run(['arm-none-eabi-gcc', '-E', '-dD', '-P', *CPP_FLAGS, c], engine).decode()
        names = set(re.findall(r'^#define (\w+) +\S', text, re.M))
        code = re.sub(r'^#.*$', '', text, flags=re.M)
        for body in re.findall(r'\benum\b[^{};]*\{([^}]*)\}', code):
            names.update(re.findall(r'(?:^|,)\s*(\w+)', body))
        names = sorted(n for n in names if n.startswith(PREFIXES))
        with open(c, 'w', encoding='utf-8') as f:
            f.write(source + 'const unsigned int values[] = {\n' + ''.join(f'(unsigned int)({n}),\n' for n in names) + '};\n')
        run(['arm-none-eabi-gcc', '-c', '-w', '-mthumb', '-mabi=apcs-gnu', *CPP_FLAGS, c, '-o', o], engine)
        run(['arm-none-eabi-objcopy', '-O', 'binary', '-j', '.rodata', o, b], engine)
        with open(b, 'rb') as f:
            data = f.read()
    if len(data) != 4 * len(names):
        raise ManifestError(f'{len(names)} names gave {len(data)} bytes')
    return dict(zip(names, struct.unpack(f'<{len(names)}I', data)))


def scripts(engine):
    """Every symbol called a script, plus whatever else a vanilla map uses as one."""
    used, out = set(), {}
    for path in glob.glob(os.path.join(engine, 'data', 'maps', '*', 'map.json')):
        with open(path, encoding='utf-8') as f:
            used.update(re.findall(r'"script": "(\w+)"', f.read()))
    for line in run(['arm-none-eabi-nm', 'pokeemerald.elf'], engine).decode().splitlines():
        address, kind, name = line.split() if len(line.split()) == 3 else ('', '', '')
        if kind in 'Dd' and ('Script' in name or name in used) and '.' not in name and address.startswith(('08', '09')):
            out[name] = int(address, 16)
    return out


def make(engine):
    with open(os.path.join(engine, 'pokeemerald.gba'), 'rb') as f:
        sha1 = hashlib.sha1(f.read()).hexdigest()
    return {'format': FORMAT, 'romSha1': sha1, 'constants': constants(engine), 'scripts': scripts(engine)}


def main():
    if len(sys.argv) not in (2, 3):
        print(__doc__)
        sys.exit(2)
    engine = os.path.abspath(sys.argv[1])
    out = sys.argv[2] if len(sys.argv) == 3 else os.path.join(engine, 'engine_manifest.json')
    try:
        manifest = make(engine)
    except (ManifestError, OSError) as e:
        print(f'ERROR: {e}')
        sys.exit(1)
    with open(out, 'w', encoding='utf-8') as f:
        json.dump(manifest, f, separators=(',', ':'))
    print(f'{out}: {len(manifest["constants"])} constants, {len(manifest["scripts"])} scripts, ROM {manifest["romSha1"][:7]}')


if __name__ == '__main__':
    main()
