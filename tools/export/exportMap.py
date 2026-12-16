#!/usr/bin/env python3
"""Export maps from a pokeemerald-expansion checkout into a package (X2's vanilla round trip).

Usage:
    python tools/export/exportMap.py /path/to/engine OUT_DIR Route101 [Route102 ...]

Writes OUT_DIR/maps/<Name>.json (poke-region-map-map/1) for each map and OUT_DIR/forge_package.json
listing them. Applying that package to a clean engine with buildRom.py changes no file, which is the
proof that the format carries everything the engine needs for those maps.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mapFormat as mf  # noqa: E402

PACKAGE_FORMAT = 'poke-region-map-package/1'
ENGINE_PIN = {'repo': 'https://github.com/rh-hideout/pokeemerald-expansion', 'tag': 'expansion/1.17.2',
              'commit': '79dd436920845ebc145577649de624f65298c209'}


def writePackageMap(path, pkgMap):
    """Grids one row per line, so a diff of a package map shows which rows changed."""
    head = {k: v for k, v in pkgMap.items() if k not in ('blocks', 'border')}
    text = json.dumps(head, indent=2)[:-2]  # drop the closing "\n}"
    for key in ('blocks', 'border'):
        parts = []
        for layer in ('metatile', 'collision', 'elevation'):
            rows = ',\n'.join('      ' + json.dumps(r, separators=(',', ':')) for r in pkgMap[key][layer])
            parts.append(f'    "{layer}": [\n{rows}\n    ]')
        text += f',\n  "{key}": {{\n' + ',\n'.join(parts) + '\n  }'
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(text + '\n}\n')


def main():
    if len(sys.argv) < 4:
        print(__doc__)
        sys.exit(2)
    engine, outDir, names = sys.argv[1], sys.argv[2], sys.argv[3:]
    layouts = mf.loadLayouts(engine)
    entries = []
    for name in names:
        pkgMap = mf.readEngineMap(engine, name, layouts)
        rel = f'maps/{name}.json'
        writePackageMap(os.path.join(outDir, rel), pkgMap)
        assert json.load(open(os.path.join(outDir, rel), encoding='utf-8')) == pkgMap
        entries.append({'file': rel})
        print(f'{name}: {pkgMap["layout"]["width"]}x{pkgMap["layout"]["height"]}, '
              f'{pkgMap["layout"]["primary_tileset"]} + {pkgMap["layout"]["secondary_tileset"]} -> {rel}')
    manifest = {'format': PACKAGE_FORMAT, 'engine': ENGINE_PIN, 'maps': entries}
    mf.writeJson(os.path.join(outDir, 'forge_package.json'), manifest)
    print(f'wrote {os.path.join(outDir, "forge_package.json")}')


if __name__ == '__main__':
    main()
