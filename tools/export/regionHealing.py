"""Fly and heal locations as data (X8) for the region block. Used by tools/export/regionBlock.py.

A region file (tools/export/regionEvents.py) lists the ones it changes, in the fields of the engine's own
src/data/heal_locations.json:
    "healLocations": [{"id": "HEAL_LOCATION_PETALBURG_CITY", "map": "MAP_ROUTE_1_2", "x": 12, "y": 9,
                       "respawn_map": "MAP_...", "respawn_npc": "LOCALID_PETALBURG_NURSE", "respawn_x": 7, "respawn_y": 4}]

- map, x, y: where Fly lands and Teleport leads, normally the cell in front of the town's Pokemon Center.
- respawn_*: where a blackout ends: the healer's map, their local ID there (a LOCALID_* name, or their place in the
  map's object_events, from 1) and the cell in front of them (default 7,4). Without them, or with respawn_npc 0, it ends at map, x, y.

There is nothing else to write for Fly. The Forge's towns reuse Hoenn's town map sections, and the engine's code
ties each of those to one visited flag and one heal location (region_map.c): a town in MAPSEC_PETALBURG_CITY is on
the Fly map once FLAG_VISITED_PETALBURG_CITY is set, and Fly then leads to HEAL_LOCATION_PETALBURG_CITY. Two sections
have two: MAPSEC_LITTLEROOT_TOWN goes by the player's gender (..._BRENDANS_HOUSE, ..._MAYS_HOUSE), and the left end of
MAPSEC_EVER_GRANDE_CITY leads to ..._POKEMON_LEAGUE once FLAG_LANDMARK_POKEMON_LEAGUE is set.
A map sets the flag, and a Pokemon Center its blackout point, with "on_transition" (regionEvents.py).

Standard library only.
"""
import struct

import regionEvents

CENTER_X, CENTER_Y = 7, 4  # DEFAULT_POKEMON_CENTER_X, _Y (src/data/heal_locations.json.txt)
RESPAWN = ('respawn_map', 'respawn_npc', 'respawn_x', 'respawn_y')


def encodeLocation(entry, names, where):
    """struct RegionBlockHealLocation."""
    unknown = set(entry) - {'id', 'map', 'x', 'y', *RESPAWN}
    if unknown:
        raise regionEvents.RegionEventError(f'{where}: unknown {", ".join(sorted(unknown))}')
    if any(key in entry for key in RESPAWN) and not ('respawn_map' in entry and 'respawn_npc' in entry):
        raise regionEvents.RegionEventError(f'{where}: a healer needs both respawn_map and respawn_npc')

    def mapNumber(key):
        value = names.number(entry[key], 16, f'{where} {key}')
        if value >> 8 >= regionEvents.MAX_GROUPS:
            raise regionEvents.RegionEventError(f'{where} {key}: {entry[key]} is not a place')
        return value
    for key in ('map', 'x', 'y'):
        if key not in entry:
            raise regionEvents.RegionEventError(f'{where} has no {key}')
    place, healer, center = mapNumber('map'), 0, (0, 0, 0, 0)
    if 'respawn_map' in entry:
        healer = names.number(entry['respawn_npc'], 8, f'{where} respawn_npc')
        inside = mapNumber('respawn_map')
        center = (inside >> 8, inside & 0xFF, names.number(entry.get('respawn_x', CENTER_X), 16, f'{where} respawn_x'),
                  names.number(entry.get('respawn_y', CENTER_Y), 16, f'{where} respawn_y'))
    return struct.pack('<BBHH2x4HB3x', place >> 8, place & 0xFF, names.number(entry['x'], 16, f'{where} x'),
                       names.number(entry['y'], 16, f'{where} y'), *center, healer)


def build(entries, constants, place):
    """Place the entries with place(bytes, align) -> address; returns [(heal location ID, address)]."""
    names, out = regionEvents.Names({'constants': constants, 'scripts': {}}), {}
    for entry in entries:
        name = entry.get('id')
        number = constants.get(name, 0) if str(name).startswith('HEAL_LOCATION_') else 0
        if not number:
            raise regionEvents.RegionEventError(f'{name} is not a heal location of this engine')
        if number in out:
            raise regionEvents.RegionEventError(f'{name} is in the file twice')
        out[number] = place(encodeLocation(entry, names, name), 4)
    return list(out.items())
