#!/usr/bin/env python3
"""Signs and trainers as data (X8, scripts first): map headers, events, script bytecode, texts and trainers
for the region block. Used by tools/export/regionBlock.py (--scripts FILE).

The block sits at an address that never changes once the engine is built, so everything here is written as
the engine's own structs and bytecode, with absolute ROM pointers. The struct offsets below are checked
against the engine when it is built (CHECK_OFFSET in engine/regionBlock/files/src/region_block.c).

FILE (poke-region-map-scripts/1):
    {"format": "poke-region-map-scripts/1",
     "maps": [{"map": "Route101",
               "signs":    [{"bgEvent": 0, "text": "..."}],
               "trainers": [{"objectEvent": 0, "trainer": "TRAINER_ALLEN", "facing": "down", "sight": 3,
                             "intro": "...", "defeat": "...", "after": "..."}]}],
     "trainers": [{"id": "TRAINER_ALLEN", "like": "TRAINER_ALLEN", "name": "WREN",
                   "party": [{"species": "SPECIES_POOCHYENA", "level": 3, "ivs": 0}]}]}

- bgEvent and objectEvent count from 0 in the map's compiled bg_events and object_events. The event keeps its
  place and look; only what it does changes. (New events are the next step of X8.)
- facing (up, down, left, right) and sight (in tiles; 0 = only when spoken to) are optional: without them the
  object keeps its movement and never walks up to the player.
- like: the compiled trainer whose class, picture, music, AI and items are used (default: id itself).
- Text: a line break starts the second line; a blank line starts a new message box. {PLAYER} and the other
  names in the engine's charmap.txt work. A character the game's font lacks is refused, not dropped.

Standard library only.
"""
import os
import re
import struct

import mapFormat as mf
from encounters import engineSpecies

FORMAT = 'poke-region-map-scripts/1'
ROM_BASE = 0x08000000

# script bytecode (asm/macros/event.inc)
OP_END, OP_CALL_STD, OP_LOAD_WORD, OP_TRAINERBATTLE = 0x02, 0x09, 0x0F, 0x5C
MSGBOX_SIGN, MSGBOX_AUTOCLOSE = 3, 6
BATTLE_PLAY_MUSIC, BATTLE_FACE_PLAYER = 1 << 2, 1 << 5

MAP_HEADER_SIZE, MAP_EVENTS_SIZE = 28, 20
OBJECT_EVENT_SIZE, BG_EVENT_SIZE = 24, 12
TRAINER_SIZE, TRAINER_MON_SIZE = 52, 36
LAST_SCRIPT_BG_KIND = 4  # BG_EVENT_PLAYER_FACING_WEST; 7 and 8 are hidden items and secret bases
TRAINER_TYPE_NONE, TRAINER_TYPE_NORMAL = 0, 1
FACING = {'up': 7, 'down': 8, 'left': 9, 'right': 10}  # MOVEMENT_TYPE_FACE_*
TRAINER_NAME_LENGTH = 10
PARTY_SIZE = 6
MAX_LEVEL = 100
MAX_SIGHT = 15
RANDOM_GENDER, CLASS_BALL, MAX_DYNAMAX_LEVEL = 3, 28, 10


class RegionScriptError(Exception):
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
                raise RegionScriptError(f'{where}: {token} is not a name in charmap.txt')
            out += names[token[1:-1]]
        elif token in chars:
            out += chars[token]
        else:
            raise RegionScriptError(f'{where}: the game\'s font has no "{token}" (in "{line}")')
    return out


def encodeText(text, charmap, where):
    """Line breaks: first in a box -> second line, later ones scroll; a blank line -> new box."""
    if not text.strip():
        raise RegionScriptError(f'{where}: empty text')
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


def trainerScript(trainerId, intro, defeat, after):
    """trainerbattle_single, then what they say once beaten."""
    battle = struct.pack('<BBBHIIIBHIIIIIB', OP_TRAINERBATTLE, BATTLE_PLAY_MUSIC | BATTLE_FACE_PLAYER,
                         0, trainerId, intro, defeat, 0,  # trainer A; 0 = no script of its own after the battle
                         0, 0, 0, 0, 0,                   # no trainer B
                         0, 0, 0)                         # victory text, too-few-Pokemon text, rival flags
    return battle + msgbox(after, MSGBOX_AUTOCLOSE) + bytes([OP_END])


# ---- trainers ----

def trainerIds(engine):
    text = open(os.path.join(engine, 'include', 'constants', 'opponents.h'), encoding='utf-8').read()
    return {n: int(v) for n, v in re.findall(r'^#define (TRAINER_\w+)\s+(\d+)\s*$', text, re.M)}


def trainerMon(mon, species, where):
    """struct TrainerMon with no moves set: the engine gives the species' level-up moves."""
    name, level, ivs = mon.get('species'), mon.get('level'), mon.get('ivs', 0)
    if not species.get(name):
        raise RegionScriptError(f'{where}: unknown species {name}')
    if not isinstance(level, int) or not 1 <= level <= MAX_LEVEL:
        raise RegionScriptError(f'{where}: {name} has level {level!r}')
    if not isinstance(ivs, int) or not 0 <= ivs <= 31:
        raise RegionScriptError(f'{where}: {name} has ivs {ivs!r} (0 to 31, for all six stats)')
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


# ---- the block's part ----

def mapNumbers(engine):
    """Map folder name -> (group, number), numbered as mapjson does."""
    groups = mf.readJson(os.path.join(engine, 'data', 'maps', 'map_groups.json'))
    return {name: (g, n) for g, group in enumerate(groups['group_order']) for n, name in enumerate(groups[group])}


class Rom:
    """Reads compiled structs from the built ROM by address."""

    def __init__(self, data):
        self.data = data

    def read(self, address, size):
        at = address - ROM_BASE
        if at < 0 or at + size > len(self.data):
            raise RegionScriptError(f'pointer 0x{address:08X} is outside the ROM')
        return bytes(self.data[at:at + size])

    def u32(self, address):
        return struct.unpack('<I', self.read(address, 4))[0]


def pick(events, index, size, what, where):
    count = len(events) // size
    if not isinstance(index, int) or not 0 <= index < count:
        raise RegionScriptError(f'{where}: no {what} {index!r} (the map has {count})')
    return index * size


def build(spec, rom, info, engine, place):
    """Place the spec's scripts and trainers with place(bytes, align) -> address.

    rom: the built ROM's bytes. info: the block header's mapGroups, trainers and trainersCount.
    Returns ([(group, num, header address)], [(trainer id, address)]), trainers sorted by ID.
    """
    if spec.get('format') != FORMAT:
        raise RegionScriptError(f'format is {spec.get("format")!r}, expected {FORMAT!r}')
    rom, charmap = Rom(rom), loadCharmap(engine)
    ids, species, numbers = trainerIds(engine), engineSpecies(engine), mapNumbers(engine)

    def trainerId(name, where):
        if not 0 < ids.get(name, 0) < info['trainersCount']:
            raise RegionScriptError(f'{where}: unknown trainer {name}')
        return ids[name]

    def text(s, where):
        return place(encodeText(s, charmap, where), 1)

    trainers = {}
    for t in spec.get('trainers', []):
        where = t['id']
        tid = trainerId(t['id'], where)
        if tid in trainers:
            raise RegionScriptError(f'{where} is in the file twice')
        name, party = encodeLine(t['name'], charmap, where), t['party']
        if not 0 < len(name) <= TRAINER_NAME_LENGTH:
            raise RegionScriptError(f'{where}: the name "{t["name"]}" takes {len(name)} of {TRAINER_NAME_LENGTH} characters')
        if not 1 <= len(party) <= PARTY_SIZE:
            raise RegionScriptError(f'{where}: {len(party)} Pokemon in the party')
        base = rom.read(info['trainers'] + TRAINER_SIZE * trainerId(t.get('like', t['id']), where), TRAINER_SIZE)
        partyAddress = place(b''.join(trainerMon(m, species, where) for m in party), 4)
        trainers[tid] = place(trainerStruct(base, name, len(party), partyAddress), 4)

    maps, seen, fought = [], set(), {}
    for m in spec.get('maps', []):
        name = m['map']
        if name not in numbers:
            raise RegionScriptError(f'{name} is not a map in this engine')
        if name in seen:
            raise RegionScriptError(f'{name} is in the file twice')
        seen.add(name)
        group, num = numbers[name]
        header = bytearray(rom.read(rom.u32(rom.u32(info['mapGroups'] + 4 * group) + 4 * num), MAP_HEADER_SIZE))
        events = bytearray(rom.read(struct.unpack_from('<I', header, 4)[0], MAP_EVENTS_SIZE))
        objectCount, _, _, bgCount, objectsAt, _, _, bgAt = struct.unpack('<4B4I', events)
        objects = bytearray(rom.read(objectsAt, objectCount * OBJECT_EVENT_SIZE) if objectCount else b'')
        bgs = bytearray(rom.read(bgAt, bgCount * BG_EVENT_SIZE) if bgCount else b'')

        for s in m.get('signs', []):
            where = f'{name} sign {s["bgEvent"]}'
            at = pick(bgs, s['bgEvent'], BG_EVENT_SIZE, 'bg event', where)
            if bgs[at + 5] > LAST_SCRIPT_BG_KIND:
                raise RegionScriptError(f'{where}: this bg event is a hidden item or a secret base, not a sign')
            struct.pack_into('<I', bgs, at + 8, place(signScript(text(s['text'], where)), 1))

        for t in m.get('trainers', []):
            where = f'{name} trainer {t["objectEvent"]}'
            at = pick(objects, t['objectEvent'], OBJECT_EVENT_SIZE, 'object event', where)
            if objects[at + 3]:
                raise RegionScriptError(f'{where}: this object is a clone of one on another map')
            tid = trainerId(t['trainer'], where)
            if tid in fought:
                raise RegionScriptError(f'{where}: {t["trainer"]} is already {fought[tid]}; beating one would beat both')
            fought[tid] = where
            facing, sight = t.get('facing'), t.get('sight', 0)
            if facing is not None:
                if facing not in FACING:
                    raise RegionScriptError(f'{where}: facing {facing!r} (up, down, left or right)')
                objects[at + 9] = FACING[facing]
            if not isinstance(sight, int) or not 0 <= sight <= MAX_SIGHT:
                raise RegionScriptError(f'{where}: sight {sight!r} (0 to {MAX_SIGHT} tiles)')
            script = trainerScript(tid, *(text(t[k], f'{where} {k}') for k in ('intro', 'defeat', 'after')))
            struct.pack_into('<HHI', objects, at + 12, TRAINER_TYPE_NORMAL if sight else TRAINER_TYPE_NONE, sight,
                             place(script, 1))

        if objects:
            struct.pack_into('<I', events, 4, place(bytes(objects), 4))
        if bgs:
            struct.pack_into('<I', events, 16, place(bytes(bgs), 4))
        struct.pack_into('<I', header, 4, place(bytes(events), 4))
        maps.append((group, num, place(bytes(header), 4)))
    return maps, sorted(trainers.items())
