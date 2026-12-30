"""Wild encounters as data (X8): Forge tables for the region block. Used by tools/export/regionBlock.py.

A region file (tools/export/regionEvents.py) names them the way a package does (tools/export/encounters.py),
with paths from the region file's own folder:
    "encounters": {"tables": "encounters/wild_encounters.json", "maps": {"MAP_ROUTE_1_2": "MAP_ROUTE101"}}
Without "maps", every table goes in under its own map constant. A new map (MAP_JSON) counts like any other.
The checks are encounters.py's.

The engine walks one array of every map's tables, so the block gets the whole array: the compiled entries,
pointers and all, without the maps the Forge tables replace, then the Forge's. The Forge file's "zone_progression"
adds what the game's own rules need per map (PL-09, C2; engine/regionBlock, src/wild_zone.c): the level floor and top,
the evolutions its families can make, and, in files from before habitat restoration, the badges each slot's species
waits for ("unlocks"). A map without an entry there keeps the levels in its tables.

Habitat restoration (encounters, Stage 7): the file's own tables are the ones before it, and "restoration" holds the ones
after it, for the same maps:
    "restoration": {"biomes": {"MAP_ROUTE_1_2": "T2"}, "encounters": [...], "zone_progression": {...}}
Such a map gets two entries in the array. The game uses the second once the biome's flag, FLAG_RESTORED_T2, is set, or
the one of the map's own spot: an optional "spots": {"MAP_ROUTE_1_2": 3} numbers the places a biome is restored from, a
portion at a time (encounters/restorationSpots.js).

Standard library only.
"""
import os
import struct

import encounters

ROM_BASE = 0x08000000
MAX_SPOTS = 93  # RESTORED_SPOTS_MAX, include/constants/flags.h
HEADER_SIZE, TYPES_SIZE, MON_SIZE = 84, 20, 4  # struct WildPokemonHeader, WildEncounterTypes, WildPokemon
TYPE_COUNT = 5  # encounters.MON_TYPES, then DexNav's hidden_mons, which the Forge doesn't make
END = 0xFF      # MAP_GROUP(MAP_UNDEFINED)


def engineGroup(engine):
    return encounters.mapsGroup(encounters.readJson(os.path.join(engine, encounters.TABLES_REL)), encounters.TABLES_REL)


def monBytes(table, constants):
    return b''.join(struct.pack('<BBH', m['min_level'], m['max_level'], constants[m['species']]) for m in table['mons'])


def checkZone(zone, tables, fields, species, where):
    """zone: one map's entry in zone_progression; tables: {time: table} of the same map."""
    unlocks = zone.get('unlocks')
    try:
        floor, top, evolutions = (zone[k] for k in ('floor', 'top_offset', 'evolutions'))
    except KeyError as err:
        raise encounters.EncounterError(f'{where}: no {err} in zone_progression')
    if not (1 <= floor <= 100 and -14 <= top <= 0):
        raise encounters.EncounterError(f'{where}: floor {floor}, top_offset {top}')
    for time, table in tables.items():
        for field in fields:
            kind = field['type']
            if kind not in table or unlocks is None:
                continue
            slots = unlocks.get(time, {}).get(kind)
            if not slots or len(slots) != len(field['encounter_rates']) or not all(0 <= n <= 8 for n in slots):
                raise encounters.EncounterError(f'{where} {time} {kind}: unlocks {slots}')
            # the game rolls until it hits an open slot, so every rod and every other table needs one from the start
            for group, members in field.get('groups', {kind: range(len(slots))}).items():
                if min(slots[i] for i in members) > 0:
                    raise encounters.EncounterError(f'{where} {time} {group}: no species without a badge')
    for e in evolutions:
        if not {e['from'], e['to']} <= species or not 1 <= e['level'] <= 100 or len(e['shares']) != len(encounters.TIMES) \
                or not all(0 <= s <= 255 for s in e['shares']):
            raise encounters.EncounterError(f'{where}: evolution {e}')
    after, seen = {}, set()
    for e in evolutions:
        after.setdefault(e['from'], []).append(e['to'])

    def walk(name, line):
        if name in line:
            raise encounters.EncounterError(f'{where}: {name} evolves in a circle')
        for child in after.get(name, []) if name not in seen else []:
            walk(child, line | {name})
        seen.add(name)
    for name in after:
        walk(name, frozenset())


def placeZone(zone, constants, place):
    """struct WildZone and its struct WildEvolution array; returns the address."""
    evolutions = place(b''.join(struct.pack('<HHB4B3x', constants[e['from']], constants[e['to']], e['level'], *e['shares'])
                                for e in zone['evolutions']), 4)
    return place(struct.pack('<BbHI', zone['floor'], zone['top_offset'], len(zone['evolutions']), evolutions), 4)


def compiledHeaders(rom, address):
    """The array's entries, each as bytes, without the closing one."""
    out = []
    while rom.read(address, 1)[0] != END:
        out.append(rom.read(address, HEADER_SIZE))
        address += HEADER_SIZE
    return out


def decodeHeader(rom, header, slots):
    """(map id, {time index: {method: (rate, mons as bytes)}}) of one entry; slots: {method: count}."""
    times = {}
    for time in range(len(encounters.TIMES)):
        for kind, info in zip(encounters.MON_TYPES, struct.unpack_from(f'<{TYPE_COUNT}I', header, 4 + TYPES_SIZE * time)):
            if info:
                rate, mons = struct.unpack('<B3xI', rom.read(info, 8))
                times.setdefault(time, {})[kind] = rate, rom.read(mons, slots[kind] * MON_SIZE)
    return header[0] << 8 | header[1], times


def build(spec, folder, rom, compiledAt, engine, constants, newMaps, place):
    """Place the tables with place(bytes, align) -> address; returns the array's address and the map constants changed.

    rom: regionEvents.Rom. compiledAt: the build's own array. constants: the manifest's, with the new maps'.
    """
    species = {name for name, value in constants.items() if name.startswith('SPECIES_') and value}
    fields = engineGroup(engine).get('fields')
    maps = encounters.engineMaps(engine) | set(newMaps)
    forge = encounters.readJson(os.path.join(folder, spec['tables'])) if spec.get('tables') else {}

    def tableSet(data):
        """({map: {time index: table}}, {map: its zone_progression entry}), under the engine's map names."""
        tables, _ = encounters.pickTables(folder, spec, fields, species, maps, data)
        zones = data.get('zone_progression', {})
        zones = {target: zones[source] for source, target in (spec.get('maps') or {name: name for name in zones}).items()
                 if source in zones}
        byMap = {}
        for table in tables:
            time = encounters.TIMES.index(encounters.splitLabel(table['base_label'])[1])
            times = byMap.setdefault(table['map'], {})
            if time in times:
                raise encounters.EncounterError(f'{table["map"]} has two {encounters.TIMES[time]} tables')
            times[time] = table
        return byMap, zones

    byMap, zones = tableSet(forge)
    if 'MAP_ALTERING_CAVE' in byMap:
        raise encounters.EncounterError('MAP_ALTERING_CAVE has nine sets of tables that the engine picks by position; use another map')
    biomes, spots, after, afterZones = {}, {}, {}, {}
    if 'restoration' in forge:
        restoration = forge['restoration']
        after, afterZones = tableSet({'wild_encounter_groups': [dict(encounters.mapsGroup(forge, spec['tables']), encounters=restoration['encounters'])],
                                      'zone_progression': restoration['zone_progression']})
        source = {target: name for name, target in (spec.get('maps') or {name: name for name in byMap}).items()}
        for name, times in byMap.items():
            biome = restoration['biomes'].get(source[name])
            flag = constants.get(f'FLAG_RESTORED_{biome}')
            if flag is None:
                raise encounters.EncounterError(f'{source[name]}: no biome called {biome} in this engine')
            missing = [f'{encounters.TIMES[t]} {k}' for t, table in times.items() for k in encounters.MON_TYPES
                       if k in table and k not in after.get(name, {}).get(t, {})]
            if missing:
                raise encounters.EncounterError(f'{source[name]}: no table after restoration for {", ".join(missing)}')
            biomes[name] = flag - constants['FLAG_RESTORED_T1'] + 1
            spots[name] = restoration.get('spots', {}).get(source[name], 0)
            if not 0 <= spots[name] <= MAX_SPOTS:
                raise encounters.EncounterError(f'{source[name]}: restoration spot {spots[name]}, and the game has 1 to {MAX_SPOTS}')
        if len({(spots[name], biomes[name]) for name in biomes}) > len({spots[name] or -biomes[name] for name in biomes}):
            raise encounters.EncounterError('a restoration spot with maps of two biomes')

    def entry(name, times, zone, biome=0, restored=0):
        """One struct WildPokemonHeader, with everything it points to placed."""
        pointers = [0] * (TYPE_COUNT * len(encounters.TIMES))
        if zone:
            checkZone(zone, {encounters.TIMES[t]: table for t, table in times.items()}, fields, species, name)
            zoneAt = placeZone(zone, constants, place)
        for time, table in times.items():
            for i, kind in enumerate(encounters.MON_TYPES):
                if kind in table:
                    mons = place(monBytes(table[kind], constants), 4)
                    unlocks = zone and zone.get('unlocks')
                    levels = (zoneAt if zone else 0, place(bytes(unlocks[encounters.TIMES[time]][kind]), 1) if unlocks else 0)
                    pointers[TYPE_COUNT * time + i] = place(struct.pack('<B3xIII', table[kind]['encounter_rate'], mons, *levels), 4)
        return struct.pack(f'<4B{len(pointers)}I', constants[name] >> 8, constants[name] & 0xFF, biome, restored, *pointers)

    replaced = {constants[name] for name in byMap}
    headers = [h for h in compiledHeaders(rom, compiledAt) if h[0] << 8 | h[1] not in replaced]
    for name, times in byMap.items():
        headers.append(entry(name, times, zones.get(name), biomes.get(name, 0), spots.get(name, 0) << 1))
        if name in biomes:
            headers.append(entry(name, after[name], afterZones.get(name), biomes[name], 1 | spots[name] << 1))
    headers.append(bytes([END, END]) + bytes(HEADER_SIZE - 2))
    return place(b''.join(headers), 4), sorted(byMap)
