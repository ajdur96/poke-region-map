"""Wild encounters as data (X8): Forge tables for the region block. Used by tools/export/regionBlock.py.

A region file (tools/export/regionEvents.py) names them the way a package does (tools/export/encounters.py),
with paths from the region file's own folder:
    "encounters": {"tables": "encounters/wild_encounters.json", "maps": {"MAP_ROUTE_1_2": "MAP_ROUTE101"}}
Without "maps", every table goes in under its own map constant. A new map (MAP_JSON) counts like any other.
The checks are encounters.py's.

The engine walks one array of every map's tables, so the block gets the whole array: the compiled entries,
pointers and all, without the maps the Forge tables replace, then the Forge's. Levels and species are static
here; badge levels and unlocks come on top as runtime hooks (PL-09, C2).

Standard library only.
"""
import os
import struct

import encounters

ROM_BASE = 0x08000000
HEADER_SIZE, TYPES_SIZE, MON_SIZE = 84, 20, 4  # struct WildPokemonHeader, WildEncounterTypes, WildPokemon
TYPE_COUNT = 5  # encounters.MON_TYPES, then DexNav's hidden_mons, which the Forge doesn't make
END = 0xFF      # MAP_GROUP(MAP_UNDEFINED)


def engineGroup(engine):
    return encounters.mapsGroup(encounters.readJson(os.path.join(engine, encounters.TABLES_REL)), encounters.TABLES_REL)


def monBytes(table, constants):
    return b''.join(struct.pack('<BBH', m['min_level'], m['max_level'], constants[m['species']]) for m in table['mons'])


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
    tables, _ = encounters.pickTables(folder, spec, engineGroup(engine).get('fields'), species,
                                      encounters.engineMaps(engine) | set(newMaps))
    byMap = {}
    for table in tables:
        time = encounters.TIMES.index(encounters.splitLabel(table['base_label'])[1])
        times = byMap.setdefault(table['map'], {})
        if time in times:
            raise encounters.EncounterError(f'{table["map"]} has two {encounters.TIMES[time]} tables')
        times[time] = table
    if 'MAP_ALTERING_CAVE' in byMap:
        raise encounters.EncounterError('MAP_ALTERING_CAVE has nine sets of tables that the engine picks by position; use another map')

    replaced = {constants[name] for name in byMap}
    headers = [h for h in compiledHeaders(rom, compiledAt) if h[0] << 8 | h[1] not in replaced]
    for name, times in byMap.items():
        pointers = [0] * (TYPE_COUNT * len(encounters.TIMES))
        for time, table in times.items():
            for i, kind in enumerate(encounters.MON_TYPES):
                if kind in table:
                    mons = place(monBytes(table[kind], constants), 4)
                    pointers[TYPE_COUNT * time + i] = place(struct.pack('<B3xI', table[kind]['encounter_rate'], mons), 4)
        headers.append(struct.pack(f'<BB2x{len(pointers)}I', constants[name] >> 8, constants[name] & 0xFF, *pointers))
    headers.append(bytes([END, END]) + bytes(HEADER_SIZE - 2))
    return place(b''.join(headers), 4), sorted(byMap)
