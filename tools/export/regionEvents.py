#!/usr/bin/env python3
"""Maps as data (X8): a map's header, connections, people, signs, triggers and warps, their scripts and
texts, and trainers, for the region block. Used by tools/export/regionBlock.py (--region FILE --manifest MANIFEST).

The block sits at an address that never changes once the engine is built, so everything here is written as
the engine's own structs and bytecode, with absolute ROM pointers. The struct offsets below are checked
against the engine when it is built (CHECK_OFFSET in engine/regionBlock/files/src/region_block.c), and
the encoders against every compiled map (tests/emu/regionEventTest.py).

FILE (poke-region-map-region/1):
    {"format": "poke-region-map-region/1",
     "maps": [{"map": "Route101",
               "music": "MUS_ROUTE101", "weather": "WEATHER_RAIN", ...,
               "connections": [{"map": "MAP_OLDALE_TOWN", "offset": 0, "direction": "up"}],
               "object_events": [...], "warp_events": [...], "coord_events": [...], "bg_events": [...]}],
     "trainers": [{"id": "TRAINER_ALLEN", "like": "TRAINER_ALLEN", "name": "WREN",
                   "party": [{"species": "SPECIES_POOCHYENA", "level": 3, "ivs": 0}]}],
     "encounters": {"tables": "wild_encounters.json"},               (regionEncounters.py)
     "townMap": "townMap",                                           (regionTownMap.py)
     "healLocations": [...]}                                         (regionHealing.py)

- A map takes the engine's own map.json fields and constant names (Porymap writes the same). A list replaces
  all of the map's events of that kind. Whatever is left out stays as compiled,
  or for a new map (regionBlock.py's MAP_JSON) as in its own file. Layouts come from MAP_JSON only.
- Header fields: music, night_music, region_map_section, weather, map_type, floor_number, battle_scene,
  allow_cycling, allow_escaping, allow_running, show_map_name, write_specialvar_iseffect, requires_flash.
- A connection needs its way back: the other map must connect to this one from the opposite side, with the
  opposite offset, in the file or as compiled.
- "on_transition": {"set_flags": ["FLAG_VISITED_PETALBURG_CITY"], "set_respawn": "HEAL_LOCATION_PETALBURG_CITY"}
  happens whenever the player enters the map: a town marks itself visited, which puts it on the Fly map, and a
  Pokemon Center makes itself the place a blackout leads to. A compiled map's own script runs after it.
- "script" is the name of a script in the engine, "0x0" for none, or one of these:
    {"sign": TEXT}                                      on a sign
    {"talk": TEXT}                                      on a person: they turn to the player and speak
    {"message": TEXT, "set": ["VAR_TEMP_1", 1]}         on a trigger; "set" stops it from repeating
    {"trainer": ID, "intro": TEXT, "defeat": TEXT, "after": TEXT}
  A trainer walks up to the player when their event has TRAINER_TYPE_NORMAL and a sight above 0.
- like: the compiled trainer whose class, picture, music, AI and items are used (default: id itself).
- TEXT: a line break starts the second line; a blank line starts a new message box. {PLAYER} and the other
  names in the engine's charmap.txt work. A character the game's font lacks is refused, not dropped.

Constant names and script addresses come from the engine manifest (engineManifest.py), made from the same
build as the ROM. Standard library only.
"""
import os
import re
import struct

import mapFormat as mf

FORMAT = 'poke-region-map-region/1'
ROM_BASE = 0x08000000

# script bytecode (asm/macros/event.inc)
OP_END, OP_GOTO, OP_CALL_STD, OP_LOAD_WORD, OP_SET_VAR, OP_TRAINERBATTLE = 0x02, 0x05, 0x09, 0x0F, 0x16, 0x5C
OP_SET_FLAG, OP_LOCK_ALL, OP_RELEASE_ALL, OP_SET_RESPAWN = 0x29, 0x69, 0x6B, 0x9F
MAP_SCRIPT_ON_TRANSITION = 3
MSGBOX_NPC, MSGBOX_SIGN, MSGBOX_DEFAULT, MSGBOX_AUTOCLOSE = 2, 3, 4, 6
BATTLE_PLAY_MUSIC, BATTLE_FACE_PLAYER = 1 << 2, 1 << 5

MAP_HEADER_SIZE, MAP_EVENTS_SIZE = 28, 20
OBJECT_EVENT_SIZE, WARP_EVENT_SIZE, COORD_EVENT_SIZE, BG_EVENT_SIZE = 24, 8, 16, 12
TRAINER_SIZE, TRAINER_MON_SIZE = 52, 36
OBJ_KIND_NORMAL, OBJ_KIND_CLONE = 0, 255
BG_HIDDEN_ITEM, BG_SECRET_BASE = 7, 8
MAX_OBJECT_EVENTS = 64  # OBJECT_EVENT_TEMPLATES_COUNT: the save holds this many per map
EVENT_LISTS = ('object_events', 'warp_events', 'coord_events', 'bg_events')
EVENT_SIZES = (OBJECT_EVENT_SIZE, WARP_EVENT_SIZE, COORD_EVENT_SIZE, BG_EVENT_SIZE)
HEADER_FIELDS = {  # map.json name -> (offset in struct MapHeader, struct format)
    'music': (16, 'H'), 'region_map_section': (20, 'B'), 'weather': (21, 'B'), 'map_type': (22, 'B'),
    'floor_number': (23, 'b'), 'night_music': (24, 'H'), 'battle_scene': (27, 'B')}
HEADER_FLAGS_AT = 26
HEADER_FLAGS = ('allow_cycling', 'allow_escaping', 'allow_running', 'show_map_name', 'write_specialvar_iseffect',
                'requires_flash')  # from bit 0 up
CONNECTION_SIZE = 12
DIRECTIONS = {'down': 1, 'up': 2, 'left': 3, 'right': 4, 'dive': 5, 'emerge': 6}  # CONNECTION_*
OPPOSITE = {1: 2, 2: 1, 3: 4, 4: 3, 5: 6, 6: 5}
TRAINER_NAME_LENGTH = 10
NEW_MAP_FIELDS = ('music', 'region_map_section', 'weather', 'map_type', 'battle_scene', 'allow_cycling', 'allow_escaping',
                  'allow_running', 'show_map_name', 'requires_flash')  # no default in mapjson either
MAPS_PER_GROUP = 128  # the save keeps map group and number as signed bytes
MAX_GROUPS = 127      # MAP_DYNAMIC is group 127
PARTY_SIZE = 6
MAX_LEVEL = 100
RANDOM_GENDER, CLASS_BALL, MAX_DYNAMAX_LEVEL = 3, 28, 10


class RegionEventError(Exception):
    pass


# ---- text ----

def loadCharmap(engine):
    """charmap.txt -> (single characters, {NAMES}), each name -> bytes."""
    chars, names = {}, {}
    for line in open(os.path.join(engine, 'charmap.txt'), encoding='utf-8'):
        m = re.match(r"\s*('(?:\\.|[^'])'|\w+)\s*=\s*((?:[0-9A-Fa-f]{2}\s*)+)(?:@.*)?$", line)
        if not m:
            continue
        key, value = m.group(1), bytes.fromhex(m.group(2))
        if not key.startswith("'"):
            names[key] = value
        elif len(key) == 3:
            chars[key[1]] = value
        elif key == "'\\''":
            chars["'"] = value
    for special in '$':  # the terminator is ours to write
        chars.pop(special, None)
    return chars, names


NEW_LINE, SCROLL, NEW_BOX, TERMINATOR = b'\xFE', b'\xFA', b'\xFB', b'\xFF'


def encodeLine(line, charmap, where):
    chars, names = charmap
    out = b''
    for token in re.findall(r'\{[^}]*\}|.', line):
        if len(token) > 1:
            if token[1:-1] not in names:
                raise RegionEventError(f'{where}: {token} is not a name in charmap.txt')
            out += names[token[1:-1]]
        elif token in chars:
            out += chars[token]
        else:
            raise RegionEventError(f'{where}: the game\'s font has no "{token}" (in "{line}")')
    return out


def encodeText(text, charmap, where):
    """Line breaks: first in a box -> second line, later ones scroll; a blank line -> new box."""
    if not text.strip():
        raise RegionEventError(f'{where}: empty text')
    boxes = []
    for box in re.split(r'\n\s*\n', text.strip('\n')):
        out = b''
        for i, line in enumerate(box.split('\n')):
            out += (b'' if i == 0 else NEW_LINE if i == 1 else SCROLL) + encodeLine(line, charmap, where)
        boxes.append(out)
    return NEW_BOX.join(boxes) + TERMINATOR


# ---- scripts ----

def msgbox(textAddress, kind):
    return struct.pack('<BBIBB', OP_LOAD_WORD, 0, textAddress, OP_CALL_STD, kind)


def signScript(textAddress):
    return msgbox(textAddress, MSGBOX_SIGN) + bytes([OP_END])


def talkScript(textAddress):
    return msgbox(textAddress, MSGBOX_NPC) + bytes([OP_END])


def messageScript(textAddress, var=None, value=0):
    """A trigger's message; the variable is set first, so the trigger is off once the player can move."""
    setVar = struct.pack('<BHH', OP_SET_VAR, var, value) if var is not None else b''
    return bytes([OP_LOCK_ALL]) + setVar + msgbox(textAddress, MSGBOX_DEFAULT) + bytes([OP_RELEASE_ALL, OP_END])


def transitionScript(spec, names, following, where):
    """Set the flags and the respawn point, then go on with the compiled script at address following, if any."""
    if not isinstance(spec, dict) or not spec or set(spec) - {'set_flags', 'set_respawn'}:
        raise RegionEventError(f'{where} on_transition: takes set_flags and set_respawn')
    out = b''
    for flag in spec.get('set_flags', []):
        number = names.number(flag, 16, f'{where} on_transition') if str(flag).startswith('FLAG_') else 0
        if not number:
            raise RegionEventError(f'{where} on_transition: {flag} is not a flag')
        out += struct.pack('<BH', OP_SET_FLAG, number)
    if 'set_respawn' in spec:
        if not str(spec['set_respawn']).startswith('HEAL_LOCATION_'):
            raise RegionEventError(f'{where} on_transition: {spec["set_respawn"]} is not a heal location')
        out += struct.pack('<BH', OP_SET_RESPAWN, names.number(spec['set_respawn'], 16, f'{where} on_transition'))
    return out + (struct.pack('<BI', OP_GOTO, following) if following else bytes([OP_END]))


def compiledMapScripts(rom, header):
    """A compiled map's script table: {MAP_SCRIPT_* tag: address}."""
    at, out = struct.unpack_from('<I', header, 8)[0], {}
    while at and (tag := rom.read(at, 1)[0]):
        out.setdefault(tag, struct.unpack('<I', rom.read(at + 1, 4))[0])  # the engine takes the first of a kind
        at += 5
    return out


def trainerScript(trainerId, intro, defeat, after):
    """trainerbattle_single, then what they say once beaten."""
    battle = struct.pack('<BBBHIIIBHIIIIIB', OP_TRAINERBATTLE, BATTLE_PLAY_MUSIC | BATTLE_FACE_PLAYER,
                         0, trainerId, intro, defeat, 0,  # trainer A; 0 = no script of its own after the battle
                         0, 0, 0, 0, 0,                   # no trainer B
                         0, 0, 0)                         # victory text, too-few-Pokemon text, rival flags
    return battle + msgbox(after, MSGBOX_AUTOCLOSE) + bytes([OP_END])


# ---- trainers ----

def trainerMon(mon, species, where):
    """struct TrainerMon with no moves set: the engine gives the species' level-up moves."""
    name, level, ivs = mon.get('species'), mon.get('level'), mon.get('ivs', 0)
    if not str(name).startswith('SPECIES_') or not species.get(name):
        raise RegionEventError(f'{where}: unknown species {name}')
    if not isinstance(level, int) or not 1 <= level <= MAX_LEVEL:
        raise RegionEventError(f'{where}: {name} has level {level!r}')
    if not isinstance(ivs, int) or not 0 <= ivs <= 31:
        raise RegionEventError(f'{where}: {name} has ivs {ivs!r} (0 to 31, for all six stats)')
    packedIvs = sum(ivs << (5 * i) for i in range(6))
    #                  nick ev iv       moves   species        item ability lvl    ball        friendship
    return struct.pack('<III8xHHHBBBBBBI', 0, 0, packedIvs, species[name], 0, 0, level, CLASS_BALL, 0,
                       RANDOM_GENDER << 5, 0, MAX_DYNAMAX_LEVEL, 0)


def trainerStruct(base, name, partySize, partyAddress):
    """A compiled struct Trainer with another name and party; class, picture, music, AI and items stay."""
    out = bytearray(base)
    struct.pack_into('<I', out, 8, partyAddress)
    out[30] = (out[30] & 0x1F) | (partySize << 5)
    out[33:33 + TRAINER_NAME_LENGTH + 1] = name.ljust(TRAINER_NAME_LENGTH + 1, TERMINATOR)
    out[44:50] = bytes(6)  # no party pool, no other trainer's party
    return bytes(out)


# ---- the built ROM ----

def mapNumbers(engine):
    """Map folder name -> (group, number), numbered as mapjson does."""
    groups = mf.readJson(os.path.join(engine, 'data', 'maps', 'map_groups.json'))
    return {name: (g, n) for g, group in enumerate(groups['group_order']) for n, name in enumerate(groups[group])}


def newMapNumbers(engine, count):
    """Numbers for maps the build doesn't have: from the first group after the engine's own."""
    first = len(mf.readJson(os.path.join(engine, 'data', 'maps', 'map_groups.json'))['group_order'])
    if count > (MAX_GROUPS - first) * MAPS_PER_GROUP:
        raise RegionEventError(f'{count} new maps; there are numbers for {(MAX_GROUPS - first) * MAPS_PER_GROUP}')
    return [(first + i // MAPS_PER_GROUP, i % MAPS_PER_GROUP) for i in range(count)]


class Rom:
    """Reads compiled structs from the built ROM by address."""

    def __init__(self, data):
        self.data = data

    def read(self, address, size):
        at = address - ROM_BASE
        if at < 0 or at + size > len(self.data):
            raise RegionEventError(f'pointer 0x{address:08X} is outside the ROM')
        return bytes(self.data[at:at + size])

    def u32(self, address):
        return struct.unpack('<I', self.read(address, 4))[0]


# ---- events ----

class Names:
    """Constant names and script names -> numbers, from the engine manifest."""

    def __init__(self, manifest):
        self.constants, self.scripts = manifest['constants'], manifest['scripts']

    def number(self, value, bits, where, signed=False):
        """A map.json value (number, digits or constant name) that must fit its field."""
        if isinstance(value, str):
            text = value.strip()
            if re.fullmatch(r'-?\d+|0[xX][0-9A-Fa-f]+', text):
                value = int(text, 0)
            elif text in self.constants:
                value = self.constants[text]
            else:
                raise RegionEventError(f'{where}: the engine has no {value}')
        if not isinstance(value, int):
            raise RegionEventError(f'{where}: {value!r} is not a number or a name')
        low, high = (-(1 << (bits - 1)), (1 << (bits - 1)) - 1) if signed else (0, (1 << bits) - 1)
        if not low <= value <= high:
            raise RegionEventError(f'{where}: {value} does not fit ({low} to {high})')
        return int(value)

    def script(self, name, where):
        if name in ('0x0', '0', 'NULL', 0):
            return 0
        if name not in self.scripts:
            raise RegionEventError(f'{where}: the engine has no script {name}')
        return self.scripts[name]


def encodeEvents(mapEvents, names, scriptAddress, where):
    """map.json's four event lists -> the engine's four arrays, as bytes (asm/macros/map.inc).

    scriptAddress(script, where) gives the address for an event's "script".
    """
    def event(kind, i, e):
        at = f'{where} {kind} {i}'

        def number(key, bits, default=None, signed=False):
            if key not in e and default is None:
                raise RegionEventError(f'{at}: no {key}')
            return names.number(e.get(key, default), bits, f'{at} {key}', signed)

        def position():
            return number('x', 16, signed=True), number('y', 16, signed=True)
        return at, number, position

    objects = warps = coords = bgs = b''
    for i, e in enumerate(mapEvents.get('object_events') or []):
        at, number, position = event('object', i, e)
        graphics, kind = number('graphics_id', 16), e.get('type', 'object')
        if kind == 'clone':
            target = number('target_map', 16)
            objects += struct.pack('<BHBhhB3xHH8x', i + 1, graphics, OBJ_KIND_CLONE, *position(),
                                   number('target_local_id', 8), target & 0xFF, target >> 8)
        elif kind == 'object':
            objects += struct.pack('<BHBhhBBBxHHIH2x', i + 1, graphics, OBJ_KIND_NORMAL, *position(),
                                   number('elevation', 8), number('movement_type', 8),
                                   number('movement_range_y', 4) << 4 | number('movement_range_x', 4),
                                   number('trainer_type', 16), number('trainer_sight_or_berry_tree_id', 16),
                                   scriptAddress(e.get('script'), at), number('flag', 16))
        else:
            raise RegionEventError(f'{at}: type {kind!r}')
    for i, e in enumerate(mapEvents.get('warp_events') or []):
        at, number, position = event('warp', i, e)
        target = number('dest_map', 16)
        warps += struct.pack('<hhBBBB', *position(), number('elevation', 8), number('dest_warp_id', 8), target & 0xFF, target >> 8)
    for i, e in enumerate(mapEvents.get('coord_events') or []):
        at, number, position = event('trigger', i, e)
        kind = e.get('type')
        if kind == 'trigger':
            var, value, script = number('var', 16), number('var_value', 16), scriptAddress(e.get('script'), at)
        elif kind == 'weather':
            var, value, script = number('weather', 16), 0, 0
        else:
            raise RegionEventError(f'{at}: type {kind!r}')
        coords += struct.pack('<hhBxHH2xI', *position(), number('elevation', 8), var, value, script)
    for i, e in enumerate(mapEvents.get('bg_events') or []):
        at, number, position = event('sign', i, e)
        kind = e.get('type')
        if kind == 'sign':
            facing, value = number('player_facing_dir', 8), scriptAddress(e.get('script'), at)
        elif kind == 'hidden_item':
            first = names.number('FLAG_HIDDEN_ITEMS_START', 16, at)
            flag = names.number(number('flag', 16) - first, 13, f'{at} flag')
            facing = BG_HIDDEN_ITEM
            value = number('item', 11) | flag << 11 | number('quantity', 7, 1) << 24 | number('underfoot', 1, False) << 31
        elif kind == 'secret_base':
            facing, value = BG_SECRET_BASE, number('secret_base_id', 32)
        else:
            raise RegionEventError(f'{at}: type {kind!r}')
        bgs += struct.pack('<hhBB2xI', *position(), number('elevation', 8), facing, value)
    if len(objects) > MAX_OBJECT_EVENTS * OBJECT_EVENT_SIZE:
        raise RegionEventError(f'{where}: {len(objects) // OBJECT_EVENT_SIZE} people and objects; a map holds {MAX_OBJECT_EVENTS}')
    counts = [len(objects) // OBJECT_EVENT_SIZE, len(warps) // WARP_EVENT_SIZE, len(coords) // COORD_EVENT_SIZE,
              len(bgs) // BG_EVENT_SIZE]
    if max(counts) > 255:
        raise RegionEventError(f'{where}: {max(counts)} events of one kind; the limit is 255')
    return objects, warps, coords, bgs


def encodeHeader(mapJson, compiled, names, where):
    """A compiled map header with map.json's fields written over it. Pointers and the layout stay."""
    out = bytearray(compiled)
    for key, (offset, fmt) in HEADER_FIELDS.items():
        if key in mapJson:
            value = names.number(mapJson[key], 8 * struct.calcsize(fmt), f'{where} {key}', signed=fmt.islower())
            struct.pack_into('<' + fmt, out, offset, value)
    for bit, key in enumerate(HEADER_FLAGS):
        if key in mapJson:
            if not isinstance(mapJson[key], bool):
                raise RegionEventError(f'{where} {key}: {mapJson[key]!r} is not true or false')
            out[HEADER_FLAGS_AT] = out[HEADER_FLAGS_AT] & ~(1 << bit) | mapJson[key] << bit
    return bytes(out)


def encodeConnections(connections, names, where):
    out = b''
    for i, c in enumerate(connections):
        at = f'{where} connection {i}'
        if c.get('direction') not in DIRECTIONS:
            raise RegionEventError(f'{at}: direction {c.get("direction")!r}')
        target = names.number(c.get('map'), 16, f'{at} map')
        out += struct.pack('<B3xiBB2x', DIRECTIONS[c['direction']], names.number(c.get('offset'), 32, f'{at} offset', signed=True),
                           target >> 8, target & 0xFF)
    return out


def compiledConnections(rom, header):
    address = struct.unpack_from('<I', header, 12)[0]
    if not address:
        return b''
    count, array = struct.unpack('<iI', rom.read(address, 8))
    return rom.read(array, count * CONNECTION_SIZE) if count else b''


def checkConnections(maps, rom, mapGroups):
    """Every connection in the file must be there from the other side too, or the player crosses and can't return."""
    known = {(group, num): connections for group, num, _, connections in maps}

    def others(group, num):
        if (group, num) not in known:
            header = compiledHeader(rom, mapGroups, group, num)
            known[group, num] = compiledConnections(rom, header) if header else b''
        return struct.iter_unpack('<B3xiBB2x', known[group, num])
    for group, num, name, connections in maps:
        for i, (direction, offset, toGroup, toNum) in enumerate(struct.iter_unpack('<B3xiBB2x', connections)):
            if (OPPOSITE[direction], -offset, group, num) not in others(toGroup, toNum):
                raise RegionEventError(f'{name} connection {i}: the other map has no connection back with offset {-offset}')


def compiledHeader(rom, mapGroups, group, num):
    """A compiled map's header, or None when this build left the map out."""
    if group >= 128:  # no such group; the table is not that long
        return None
    maps = rom.u32(mapGroups + 4 * group)
    address = rom.u32(maps + 4 * num) if maps else 0
    return rom.read(address, MAP_HEADER_SIZE) if address else None


def compiledEvents(rom, header):
    """A compiled map's four event arrays, as bytes."""
    fields = struct.unpack('<4B4I', rom.read(struct.unpack_from('<I', header, 4)[0], MAP_EVENTS_SIZE))
    counts, pointers = fields[:4], fields[4:]
    return tuple(rom.read(p, n * size) if n else b'' for n, size, p in zip(counts, EVENT_SIZES, pointers))


def checkWarps(maps, names, rom, mapGroups):
    """Every warp must lead to a warp that exists, in the file or in the compiled map; the game doesn't check."""
    counts = {(g, n): len(warps) // WARP_EVENT_SIZE for g, n, _, (_, warps, _, _) in maps}
    dynamic = names.number('MAP_DYNAMIC', 16, 'warps')
    for _, _, name, (_, warps, _, _) in maps:
        for i, (warpId, num, group) in enumerate(struct.iter_unpack('<5xBBB', warps)):
            if group << 8 | num == dynamic:
                continue
            if (group, num) not in counts:
                header = compiledHeader(rom, mapGroups, group, num)
                counts[group, num] = len(compiledEvents(rom, header)[1]) // WARP_EVENT_SIZE if header else 0
            if warpId >= counts[group, num]:
                raise RegionEventError(f'{name} warp {i}: leads to warp {warpId} of a map with {counts[group, num]}')


# ---- the block's part ----

def build(spec, rom, info, engine, manifest, place, newMaps=()):
    """Place the spec's maps and trainers, and new maps, with place(bytes, align) -> address.

    rom: the built ROM's bytes. info: the block header's mapGroups, trainers and trainersCount.
    manifest: engineManifest.py's, from the same build. newMaps: [(map.json, layout ID, layout address)].
    Returns ([(group << 8 | num, header address)], [(trainer id, address)], the constants with the new maps').
    """
    spec = spec or {'format': FORMAT}
    if spec.get('format') != FORMAT:
        raise RegionEventError(f'format is {spec.get("format")!r}, expected {FORMAT!r}')
    rom, charmap, names, numbers = Rom(rom), loadCharmap(engine), Names(manifest), mapNumbers(engine)
    changes = {m['map']: m for m in spec.get('maps', [])}
    if len(changes) != len(spec.get('maps', [])):
        raise RegionEventError('a map is in the file twice')
    new = {}
    names.constants = dict(names.constants)
    for (mapJson, layoutId, layoutAddress), number in zip(newMaps, newMapNumbers(engine, len(newMaps))):
        name, mapId = mapJson['name'], mapJson.get('id')
        if name in numbers or mapId in names.constants or not str(mapId).startswith('MAP_'):
            raise RegionEventError(f'{name}: the name or the id {mapId} is already taken, or the id is missing')
        missing = [key for key in NEW_MAP_FIELDS if key not in mapJson]
        if missing:
            raise RegionEventError(f'{name} is new, so it needs {", ".join(missing)}')
        new[name] = layoutId, layoutAddress
        numbers[name] = number
        names.constants[mapId] = number[0] << 8 | number[1]
        own = {key: value for key, value in mapJson.items() if key not in ('id', 'name', 'layout', 'region')}
        changes[name] = {'night_music': 'MUS_NONE', **own, **changes.get(name, {}), 'map': name}

    def trainerId(name, where):
        tid = names.constants.get(name, 0) if str(name).startswith('TRAINER_') else 0
        if not 0 < tid < info['trainersCount']:
            raise RegionEventError(f'{where}: unknown trainer {name}')
        return tid

    def text(s, where):
        return place(encodeText(s, charmap, where), 1)

    trainers = {}
    for t in spec.get('trainers', []):
        where = t['id']
        tid = trainerId(t['id'], where)
        if tid in trainers:
            raise RegionEventError(f'{where} is in the file twice')
        name, party = encodeLine(t['name'], charmap, where), t['party']
        if not 0 < len(name) <= TRAINER_NAME_LENGTH:
            raise RegionEventError(f'{where}: the name "{t["name"]}" takes {len(name)} of {TRAINER_NAME_LENGTH} characters')
        if not 1 <= len(party) <= PARTY_SIZE:
            raise RegionEventError(f'{where}: {len(party)} Pokemon in the party')
        base = rom.read(info['trainers'] + TRAINER_SIZE * trainerId(t.get('like', t['id']), where), TRAINER_SIZE)
        partyAddress = place(b''.join(trainerMon(m, names.constants, where) for m in party), 4)
        trainers[tid] = place(trainerStruct(base, name, len(party), partyAddress), 4)

    fought = {}

    def scriptAddress(script, where):
        if not isinstance(script, dict):
            return names.script(script, where)
        kinds = {'sign': {'sign'}, 'talk': {'talk'}, 'message': {'message', 'set'},
                 'trainer': {'trainer', 'intro', 'defeat', 'after'}}
        kind = next((k for k in kinds if k in script), None)
        if kind is None or set(script) - kinds[kind]:
            raise RegionEventError(f'{where}: script with {", ".join(script) or "nothing in it"}')
        if kind == 'sign':
            return place(signScript(text(script['sign'], where)), 1)
        if kind == 'talk':
            return place(talkScript(text(script['talk'], where)), 1)
        if kind == 'message':
            var, value = script.get('set', (None, 0))
            if var is not None:
                var, value = names.number(var, 16, where), names.number(value, 16, where)
            return place(messageScript(text(script['message'], where), var, value), 1)
        tid = trainerId(script['trainer'], where)
        if tid in fought:
            raise RegionEventError(f'{where}: {script["trainer"]} is already {fought[tid]}; beating one would beat both')
        fought[tid] = where
        return place(trainerScript(tid, *(text(script[k], f'{where} {k}') for k in ('intro', 'defeat', 'after'))), 1)

    encoded = []
    for name, m in changes.items():
        if name not in numbers:
            raise RegionEventError(f'{name} is not a map in this engine, and no map file for it was given')
        unknown = set(m) - {'map', 'connections', 'on_transition', *EVENT_LISTS, *HEADER_FIELDS, *HEADER_FLAGS}
        if unknown:
            raise RegionEventError(f'{name}: unknown or not supported yet: {", ".join(sorted(unknown))}')
        if name in new:  # no map scripts, and nothing else until its own file fills it in
            header = struct.pack('<IIIIHH8x', new[name][1], 0, 0, 0, 0, new[name][0])
            oldEvents, oldConnections = (b'',) * len(EVENT_LISTS), b''
        else:
            header = compiledHeader(rom, info['mapGroups'], *numbers[name])
            if header is None:
                raise RegionEventError(f'{name} is not in this build')
            oldEvents, oldConnections = compiledEvents(rom, header), compiledConnections(rom, header)
        events = tuple(changed if key in m else old for key, changed, old in zip(
            EVENT_LISTS, encodeEvents(m, names, scriptAddress, name), oldEvents))
        connections = encodeConnections(m['connections'] or [], names, name) if 'connections' in m else oldConnections
        header = bytearray(encodeHeader(m, header, names, name))
        if 'on_transition' in m:
            scripts = compiledMapScripts(rom, header)
            scripts[MAP_SCRIPT_ON_TRANSITION] = place(
                transitionScript(m['on_transition'], names, scripts.get(MAP_SCRIPT_ON_TRANSITION), name), 1)
            struct.pack_into('<I', header, 8, place(b''.join(struct.pack('<BI', *s) for s in scripts.items()) + b'\0', 1))
        encoded.append((*numbers[name], name, events, connections, header))
    checkWarps([e[:4] for e in encoded], names, rom, info['mapGroups'])
    checkConnections([(*e[:3], e[4]) for e in encoded], rom, info['mapGroups'])

    maps = []
    for group, num, _, events, connections, header in encoded:
        pointers = [place(data, 4) if data else 0 for data in events]
        counts = [len(data) // size for data, size in zip(events, EVENT_SIZES)]
        eventsAt = place(struct.pack('<4B4I', *counts, *pointers), 4)
        connectionsAt = 0
        if connections:
            connectionsAt = place(struct.pack('<iI', len(connections) // CONNECTION_SIZE, place(connections, 4)), 4)
        struct.pack_into('<I', header, 4, eventsAt)
        struct.pack_into('<I', header, 12, connectionsAt)
        maps.append((group << 8 | num, place(bytes(header), 4)))
    return maps, list(trainers.items()), names.constants
