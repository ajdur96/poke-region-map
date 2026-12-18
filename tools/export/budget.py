#!/usr/bin/env python3
"""Budget checker: does an engine checkout (after a package is applied) fit the engine's hard limits?

Usage:
    python tools/export/budget.py /path/to/pokeemerald-expansion [--json]

Checks (limits read from the checkout where the source states them; see overworld > Engine facts):
  mapsecs      region_map_sections.json entries + MAPSEC_NONE stay below METLOC_SPECIAL_EGG (0xFD),
               because met locations share the one-byte MAPSEC space
  mapGroups    at most 255 groups and 255 maps per group (one byte each; 0xFF/0xFF is MAP_UNDEFINED),
               and group 0x7F map 0x7F stays free (MAP_DYNAMIC)
  mapDataSize  every layout: (width + MAP_OFFSET_W) * (height + MAP_OFFSET_H) <= MAX_MAP_DATA_SIZE
  tilesets     every tileset's metatile count fits its slot (primary 512, FRLG primary 640, secondary
               the rest of NUM_METATILES_TOTAL); every metatile ID a layout uses exists in its tilesets

The pinned vanilla engine already breaks some of these (unused layouts, FRLG maps borrowing Emerald
tilesets) and still builds. Those problems are listed in budgetBaseline.json and reported as "known";
only problems that are not in the baseline fail the check.

    --json              print the results as JSON
    --write-baseline    record every current problem as known (run once on the clean pinned engine)

Exit code 0 when no new problems, 1 otherwise. Standard library only.
"""
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mapFormat import decodeBlocks, borderSize, readJson  # noqa: E402


def readDefines(path):
    """#define NAME value pairs with plain integer values (decimal or hex), plus MAP_OFFSET_W/H."""
    text = open(path, encoding='utf-8').read()
    out = {name: int(val, 0) for name, val in re.findall(r'#define\s+(\w+)\s+(0x[0-9A-Fa-f]+|\d+)\b', text)}
    if 'MAP_OFFSET' in out:
        out.setdefault('MAP_OFFSET_W', out['MAP_OFFSET'] * 2 + 1)
        out.setdefault('MAP_OFFSET_H', out['MAP_OFFSET'] * 2)
    return out


def tilesetMetatileCounts(root):
    """gTileset_X -> number of metatiles, from headers.h (.metatiles symbol) and metatiles.h (INCBIN path)."""
    headers = open(os.path.join(root, 'src', 'data', 'tilesets', 'headers.h'), encoding='utf-8').read()
    metatilesH = open(os.path.join(root, 'src', 'data', 'tilesets', 'metatiles.h'), encoding='utf-8').read()
    symbolPath = dict(re.findall(r'(gMetatiles_\w+)\[\]\s*=\s*INCBIN_U16\("([^"]+)"\)', metatilesH))
    counts, missing = {}, []
    for name, body in re.findall(r'const struct Tileset (gTileset_\w+)\s*=\s*\{(.*?)\};', headers, re.S):
        sym = re.search(r'\.metatiles\s*=\s*(gMetatiles_\w+)', body)
        secondary = re.search(r'\.isSecondary\s*=\s*TRUE', body) is not None
        path = symbolPath.get(sym.group(1)) if sym else None
        full = os.path.join(root, path) if path else None
        if not full or not os.path.exists(full):
            missing.append(name)
            continue
        counts[name] = {'metatiles': os.path.getsize(full) // (2 * 8), 'secondary': secondary}
    return counts, missing


def check(root):
    results = []

    def add(name, ok, detail, problems=()):
        results.append({'check': name, 'ok': ok, 'detail': detail, 'problems': list(problems)})

    # ---- MAPSECs ----
    sections = readJson(os.path.join(root, 'src', 'data', 'region_map', 'region_map_sections.json'))['map_sections']
    tmplPath = os.path.join(root, 'src', 'data', 'region_map', 'region_map_sections.constants.json.txt')
    firstSpecial = readDefines(tmplPath).get('METLOC_SPECIAL_EGG') if os.path.exists(tmplPath) else None
    if firstSpecial is None:
        add('mapsecs', False, 'could not read METLOC_SPECIAL_EGG from region_map_sections.constants.json.txt')
    else:
        used = len(sections) + 1  # + MAPSEC_NONE
        ids = [s['id'] for s in sections]
        dupes = sorted({i for i in ids if ids.count(i) > 1})
        add('mapsecs', used < firstSpecial and not dupes,
            f'{len(sections)} sections + MAPSEC_NONE = {used} of {firstSpecial} IDs below METLOC_SPECIAL_EGG',
            [f'duplicate section {d}' for d in dupes])

    # ---- map groups and numbers ----
    groups = readJson(os.path.join(root, 'data', 'maps', 'map_groups.json'))
    order = groups['group_order']
    problems = []
    if len(order) > 255:
        problems.append(f'{len(order)} groups; at most 255')
    for gi, g in enumerate(order):
        n = len(groups.get(g, []))
        if n > 255:
            problems.append(f'{g} has {n} maps; at most 255')
        if gi == 0x7F and n > 0x7F:
            problems.append(f'{g} is group 0x7F and has map 0x7F, which collides with MAP_DYNAMIC')
    allMaps = [m for g in order for m in groups.get(g, [])]
    dupes = sorted({m for m in allMaps if allMaps.count(m) > 1})
    problems += [f'{m} is listed in more than one place' for m in dupes]
    biggest = max(order, key=lambda g: len(groups.get(g, [])))
    add('mapGroups', not problems,
        f'{len(order)} groups, {len(allMaps)} maps; largest group {biggest} has {len(groups[biggest])}', problems)

    # ---- map data size ----
    fieldmap = readDefines(os.path.join(root, 'include', 'fieldmap.h'))
    layouts = readJson(os.path.join(root, 'data', 'layouts', 'layouts.json'))['layouts']
    real = [l for l in layouts if 'width' in l]  # the table has placeholder entries without a size
    limit = fieldmap['MAX_MAP_DATA_SIZE']
    ow, oh = fieldmap['MAP_OFFSET_W'], fieldmap['MAP_OFFSET_H']
    sizes = [((l['width'] + ow) * (l['height'] + oh), l['id']) for l in real]
    over = [f'{lid}: {s} > {limit}' for s, lid in sizes if s > limit]
    top = max(sizes) if sizes else (0, '-')
    add('mapDataSize', not over, f'{len(real)} layouts; largest {top[1]} uses {top[0]} of {limit}', over)

    # ---- tilesets ----
    counts, missing = tilesetMetatileCounts(root)
    primaryCap = fieldmap['NUM_METATILES_IN_PRIMARY']
    primaryCapFrlg = fieldmap.get('NUM_METATILES_IN_PRIMARY_FRLG', primaryCap)
    total = fieldmap['NUM_METATILES_TOTAL']
    problems = []
    usedTilesets = {l[k] for l in real for k in ('primary_tileset', 'secondary_tileset')}
    problems += [f'{t}: metatiles file not found' for t in missing if t in usedTilesets]
    checkedLayouts = 0
    for l in real:
        frlg = l.get('layout_version') == 'frlg'
        pCap = primaryCapFrlg if frlg else primaryCap
        p, s = counts.get(l['primary_tileset']), counts.get(l['secondary_tileset'])
        if p and p['metatiles'] > pCap:
            problems.append(f'{l["id"]}: {l["primary_tileset"]} has {p["metatiles"]} metatiles > primary slot {pCap}')
        if s and s['metatiles'] > total - pCap:
            problems.append(f'{l["id"]}: {l["secondary_tileset"]} has {s["metatiles"]} metatiles > secondary slot {total - pCap}')
        if not (p and s):
            continue
        blockPath = os.path.join(root, l.get('blockdata_filepath', ''))
        borderPath = os.path.join(root, l.get('border_filepath', ''))
        if not (os.path.isfile(blockPath) and os.path.isfile(borderPath)):
            continue
        ids = set()
        for path, (w, h) in ((blockPath, (l['width'], l['height'])), (borderPath, borderSize(l))):
            raw = open(path, 'rb').read()
            if len(raw) < w * h * 2:
                problems.append(f'{l["id"]}: {os.path.basename(path)} is {len(raw)} bytes; {w}x{h} needs {w * h * 2}')
                continue
            # the engine reads only width x height blocks, so extra bytes (some vanilla layouts have them) are harmless
            ids.update(v for row in decodeBlocks(raw[:w * h * 2], w, h)['metatile'] for v in row)
        bad = sorted(i for i in ids if not (i < p['metatiles'] or pCap <= i < pCap + s['metatiles']))
        if bad:
            problems.append(f'{l["id"]}: metatile IDs {bad[:8]}{"..." if len(bad) > 8 else ""} not in '
                            f'{l["primary_tileset"]} (0..{p["metatiles"] - 1}) or {l["secondary_tileset"]} '
                            f'({pCap}..{pCap + s["metatiles"] - 1})')
        checkedLayouts += 1
    add('tilesets', not problems, f'{len(counts)} tilesets read; metatile IDs checked in {checkedLayouts} layouts', problems)
    return results


BASELINE_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'budgetBaseline.json')


def applyBaseline(results, baselinePath=BASELINE_PATH):
    """Split each check's problems into new and known; a check passes when it has no new problems."""
    known = set(readJson(baselinePath)['problems']) if os.path.exists(baselinePath) else set()
    for r in results:
        r['known'] = [p for p in r['problems'] if p in known]
        r['problems'] = [p for p in r['problems'] if p not in known]
        if r['check'] != 'mapsecs' or r['problems']:  # mapsecs can fail with no problem lines (limit not found)
            r['ok'] = r['ok'] or not r['problems']
    return results


def formatReport(results):
    lines = []
    for r in results:
        known = f' ({len(r["known"])} known in vanilla)' if r.get('known') else ''
        lines.append(f'{"PASS" if r["ok"] else "FAIL"}  {r["check"]:<12} {r["detail"]}{known}')
        lines += [f'        - {p}' for p in r['problems'][:50]]
        if len(r['problems']) > 50:
            lines.append(f'        ... and {len(r["problems"]) - 50} more')
    return '\n'.join(lines)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if len(args) != 1:
        print(__doc__)
        sys.exit(2)
    results = check(os.path.abspath(args[0]))
    if '--write-baseline' in sys.argv:
        problems = sorted({p for r in results for p in r['problems']})
        with open(BASELINE_PATH, 'w', encoding='utf-8', newline='\n') as f:
            f.write(json.dumps({'engine': 'pokeemerald-expansion 1.17.2 (79dd436)', 'problems': problems}, indent=2) + '\n')
        print(f'wrote {len(problems)} known problems to {BASELINE_PATH}')
    applyBaseline(results)
    print(json.dumps(results, indent=2) if '--json' in sys.argv else formatReport(results))
    sys.exit(0 if all(r['ok'] for r in results) else 1)


if __name__ == '__main__':
    main()
