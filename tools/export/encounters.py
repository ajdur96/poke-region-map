"""Install a Forge wild-encounter export into the engine (X3).

The Forge's ENCOUNTER TABLES button writes two files:
  wild_encounters.json          the engine's format, one table per map and time of day
                                (base labels end in _Morning, _Day, _Evening or _Night)
  <region>_encounters_log.json  seed, generator version, settings and a per-zone build log

A package names them under "encounters" in forge_package.json:

  "encounters": {
    "tables": "encounters/wild_encounters.json",
    "log":    "encounters/encounters_log.json",        (optional; the manifest's source)
    "maps":   {"MAP_ROUTE_1_2": "MAP_ROUTE101"}        (optional)
  }

"maps" picks which Forge maps go in and which engine map each one replaces. Without it every Forge
table goes in under its own map constant, which must already exist in the engine (new maps come with
X4/X5). Either way the engine's vanilla tables for those maps are removed and the Forge tables take
their place in gWildMonHeaders; every other group (Battle Pyramid, Battle Pike) and every other map
is kept, so vanilla areas still have encounters.

Installing also switches on OW_TIME_OF_DAY_ENCOUNTERS (include/config/overworld.h). Vanilla tables
have no time suffix and keep working through the engine's fallback (OW_TIME_OF_DAY_FALLBACK).

Checks, each a HarnessError-style message (EncounterError) naming the table:
  - the slot layout ("fields") matches the engine's exactly
  - every table has as many mons as its method has slots, levels 1-100, min <= max
  - every species constant and map constant exists in the engine
  - base labels are unique, end in a time of day, and don't clash with labels the engine keeps

The manifest (EN-03) is built from the log: region, seed, generator version, settings, export time,
plus what was installed. The Forge does not yet record data versions; the manifest says so.
"""
import json
import os
import re

TIMES = ['Morning', 'Day', 'Evening', 'Night']
MON_TYPES = ['land_mons', 'water_mons', 'rock_smash_mons', 'fishing_mons']
TABLES_REL = os.path.join('src', 'data', 'wild_encounters.json')
CONFIG_REL = os.path.join('include', 'config', 'overworld.h')
SPECIES_REL = os.path.join('include', 'constants', 'species.h')
TOD_DEFINE = 'OW_TIME_OF_DAY_ENCOUNTERS'
LICENCE = ('Generated from Bulbapedia-derived habitat profiles: CC BY-NC-SA 2.5, non-commercial, '
           'credit Bulbapedia (see NOTICE).')


class EncounterError(Exception):
    pass


def readJson(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def readText(path):
    with open(path, encoding='utf-8') as f:
        return f.read()


def writeText(path, text):
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)


def writeJson(path, data):
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(json.dumps(data, indent=2) + '\n')


def engineSpecies(engine):
    """Every SPECIES_ constant in the engine's enum (explicit numbers and aliases), as name -> number."""
    text = readText(os.path.join(engine, SPECIES_REL))
    out = {}
    for name, value in re.findall(r'^\s*(SPECIES_\w+)\s*=\s*(\w+)\s*,', text, re.M):
        if value.isdigit():
            out[name] = int(value)
        elif value in out:
            out[name] = out[value]
    return out


def engineMaps(engine):
    """Map constants (map.json "id") of every map in data/maps/map_groups.json."""
    mapsDir = os.path.join(engine, 'data', 'maps')
    groups = readJson(os.path.join(mapsDir, 'map_groups.json'))
    ids = set()
    for g in groups['group_order']:
        for folder in groups[g]:
            ids.add(readJson(os.path.join(mapsDir, folder, 'map.json'))['id'])
    return ids


def splitLabel(label):
    """'gRoute_1_2_Night' -> ('gRoute_1_2', 'Night'); None when the label has no time suffix."""
    for t in TIMES:
        if label.endswith('_' + t):
            return label[:-len(t) - 1], t
    return None


def safeStem(stem):
    """The engine's header script finds the time by substring ("Day" in label), so a stem holding a time
    word (gDayton_Morning) would be filed under the wrong time. Lower-case the word's first letter."""
    for t in TIMES:
        stem = stem.replace(t, t[0].lower() + t[1:])
    return stem


def mapsGroup(data, where):
    for g in data.get('wild_encounter_groups', []):
        if g.get('for_maps'):
            return g
    raise EncounterError(f'{where}: no wild_encounter_groups entry with "for_maps": true')


def validateTable(e, fields, species, where):
    slots = {f['type']: len(f['encounter_rates']) for f in fields}
    methods = [k for k in MON_TYPES if k in e]
    if not methods:
        raise EncounterError(f'{where}: no encounter method in the table')
    for k in e:
        if k not in ('map', 'base_label') and k not in slots:
            raise EncounterError(f'{where}: unknown method {k!r}')
    for k in methods:
        t = e[k]
        rate = t.get('encounter_rate')
        if not isinstance(rate, int) or not 0 <= rate <= 255:
            raise EncounterError(f'{where} {k}: encounter_rate {rate!r} is not 0-255')
        mons = t.get('mons') or []
        if len(mons) != slots[k]:
            raise EncounterError(f'{where} {k}: {len(mons)} mons, the engine has {slots[k]} slots')
        for m in mons:
            lo, hi, sp = m.get('min_level'), m.get('max_level'), m.get('species')
            if not (isinstance(lo, int) and isinstance(hi, int) and 1 <= lo <= hi <= 100):
                raise EncounterError(f'{where} {k}: levels {lo}-{hi} for {sp}')
            if sp not in species:
                raise EncounterError(f'{where} {k}: {sp} is not a species in this engine')


def switchOnTimeOfDay(engine):
    """Sets OW_TIME_OF_DAY_ENCOUNTERS TRUE. Tables without a time keep working through the engine's fallback."""
    configPath = os.path.join(engine, CONFIG_REL)
    cfg = readText(configPath)
    new, n = re.subn(rf'(#define {TOD_DEFINE}\s+)FALSE\b', r'\1TRUE ', cfg)
    if n == 0 and not re.search(rf'#define {TOD_DEFINE}\s+TRUE\b', cfg):
        raise EncounterError(f'{CONFIG_REL}: {TOD_DEFINE} not found')
    if n:
        writeText(configPath, new)


def pickTables(packageDir, spec, engineFields, species, maps, forge=None):
    """The Forge tables that spec asks for, checked, each under its engine map: [table], {engine map: {Forge maps}}.
    forge: the file's data, when the caller has it already."""
    if not spec.get('tables'):
        raise EncounterError('"encounters" needs "tables" (the Forge\'s wild_encounters.json)')
    forge = forge or readJson(os.path.join(packageDir, spec['tables']))
    forgeGroup = mapsGroup(forge, spec['tables'])
    if forgeGroup.get('fields') != engineFields:
        raise EncounterError(f'{spec["tables"]}: slot layout ("fields") differs from the engine\'s; '
                             f'the Forge and engine slot rates must match')
    remap = spec.get('maps')
    if remap is not None and (not isinstance(remap, dict) or not remap):
        raise EncounterError('"maps" must be an object of Forge map -> engine map')

    picked = []
    for e in forgeGroup.get('encounters', []):
        src = e.get('map')
        if remap is not None and src not in remap:
            continue
        dst = remap[src] if remap is not None else src
        where = f'{spec["tables"]} {e.get("base_label")}'
        if dst not in maps:
            raise EncounterError(f'{where}: map {dst} is not in this engine'
                                 + ('' if remap is not None else ' (map it to an engine map under "maps")'))
        parts = splitLabel(e.get('base_label', ''))
        if not parts:
            raise EncounterError(f'{where}: base_label must end in _Morning, _Day, _Evening or _Night')
        validateTable(e, forgeGroup['fields'], species, where)
        stem, t = parts
        out = dict(e, map=dst, base_label=f'{safeStem(stem)}_{t}')
        picked.append((src, out))
    if remap is not None:
        missing = sorted(set(remap) - {s for s, _ in picked})
        if missing:
            raise EncounterError(f'"maps" names Forge maps with no tables: {", ".join(missing)}')
    if not picked:
        raise EncounterError(f'{spec["tables"]}: no tables to install')

    sources = {}
    for s, e in picked:
        sources.setdefault(e['map'], set()).add(s)
    for dst, srcs in sources.items():
        if len(srcs) > 1:
            raise EncounterError(f'{dst} would get tables from more than one Forge map: {", ".join(sorted(srcs))}')
    return [e for _, e in picked], sources


def install(engine, packageDir, spec, log=print):
    """Apply spec (the package's "encounters" entry) to engine. Returns a summary dict for the report."""
    tablesPath = os.path.join(engine, TABLES_REL)
    eng = readJson(tablesPath)
    engGroup = mapsGroup(eng, TABLES_REL)
    species, maps = engineSpecies(engine), engineMaps(engine)
    picked, sources = pickTables(packageDir, spec, engGroup.get('fields'), species, maps)
    targets = set(sources)
    kept = [e for e in engGroup['encounters'] if e.get('map') not in targets]
    removed = len(engGroup['encounters']) - len(kept)
    labels = {e['base_label'] for g in eng['wild_encounter_groups'] for e in g['encounters']
              if g is not engGroup or e.get('map') not in targets}
    seen = set()
    for e in picked:
        lb = e['base_label']
        if lb in labels or lb in seen:
            raise EncounterError(f'base label {lb} is used twice (or by a table the engine keeps)')
        seen.add(lb)
        # the engine strips the time suffix to pair tables of one map; stems must not collide with kept labels
        if splitLabel(lb)[0] in labels:
            raise EncounterError(f'base label stem {splitLabel(lb)[0]} is also a label the engine keeps')
    engGroup['encounters'] = kept + picked
    writeJson(tablesPath, eng)

    switchOnTimeOfDay(engine)

    byMap = {}
    for e in picked:
        t = splitLabel(e['base_label'])[1]
        byMap.setdefault(e['map'], {})[t] = [k for k in MON_TYPES if k in e]
    log(f'{len(picked)} Forge tables installed on {len(targets)} map(s) ({", ".join(sorted(targets))}); '
        f'{removed} vanilla table(s) replaced; {TOD_DEFINE} TRUE')
    return {'tablesInstalled': len(picked), 'vanillaTablesReplaced': removed,
            'maps': {dst: {'from': sorted(sources[dst]), 'times': byMap[dst]} for dst in sorted(targets)},
            'timeOfDayEncounters': True}


def manifest(packageDir, spec, installed):
    """EN-03: what made these tables, from the Forge log when the package carries one."""
    m = {'format': 'poke-region-map-encounter-manifest/1', 'tables': spec['tables'], 'licence': LICENCE,
         'regionName': None, 'seed': None, 'generator': None, 'exportedAt': None, 'settings': None,
         'dataVersions': None, 'notes': []}
    if spec.get('log'):
        lg = readJson(os.path.join(packageDir, spec['log']))
        summary = lg.get('summary') or {}
        m.update(regionName=lg.get('regionName'), seed=lg.get('seed'), exportedAt=lg.get('exportedAt'),
                 generator=summary.get('version'), settings=summary.get('settings'))
        m['notes'].append('The Forge log does not record data versions (profiles, land cover, climate) yet.')
    else:
        m['notes'].append('No Forge log in the package: seed, generator and settings unknown.')
    m['installed'] = installed
    return m
