"""Unit tests for new maps, headers, connections, events and trainers as data (X8). Needs a pinned engine
checkout in $ENGINE_DIR (the CI sparse clone is enough) for charmap.txt and map numbers; no compiler. The ROM and the manifest are
stand-ins with two maps and a trainer table.

    ENGINE_DIR=... python -m unittest tools/export/testRegionEvents.py
"""
import copy
import hashlib
import json
import os
import struct
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import mapFormat as mf  # noqa: E402
import regionBlock as rb  # noqa: E402
import encounters as enc  # noqa: E402
import regionEncounters as ren  # noqa: E402
import regionEvents as re_  # noqa: E402

ENGINE = os.environ.get('ENGINE_DIR')
REGION = os.path.join(REPO, 'tests', 'fixtures', 'region-events', 'route101Events.json')
RESTORATION_TABLES = os.path.join(REPO, 'tests', 'fixtures', 'restoration', 'wild_encounters.json')
FORGE_TABLES = os.path.join(REPO, 'tests', 'fixtures', 'encounter-slice-package', 'encounters', 'wild_encounters.json')
NEW_MAPS = os.path.join(REPO, 'tests', 'fixtures', 'grass3x3-package', 'maps')
CAPACITY, BLOCK_AT = 0x10000, 0x20000
ALLEN = 333
GROUPS_AT, GROUP_AT, HEADERS_AT, EVENTS_AT, WARPS_AT, TRAINERS_AT = 0x100, 0x200, 0x600, 0x680, 0x700, 0x1000
WILD_AT = 0x18000
OLD_SIGN, WOMAN = 0x08111111, 0x08222222
MANIFEST = {
    'constants': {
        'OBJ_EVENT_GFX_WOMAN_2': 11, 'OBJ_EVENT_GFX_YOUNGSTER': 12, 'MOVEMENT_TYPE_FACE_UP': 7, 'MOVEMENT_TYPE_FACE_DOWN': 8,
        'MOVEMENT_TYPE_FACE_LEFT': 9, 'TRAINER_TYPE_NONE': 0, 'TRAINER_TYPE_NORMAL': 1, 'BG_EVENT_PLAYER_FACING_ANY': 0,
        'VAR_TEMP_1': 0x4001, 'TRAINER_ALLEN': ALLEN, 'TRAINER_SAWYER_1': 1, 'SPECIES_WURMPLE': 265, 'FLAG_HIDDEN_ITEMS_START': 500,
        'FLAG_HIDDEN_ITEM_X': 503, 'ITEM_POTION': 28, 'MAP_DYNAMIC': 0x7F7F, 'SECRET_BASE_RED_CAVE1_1': 1,
        'COORD_EVENT_WEATHER_SUNNY': 2, 'MUS_ROUTE120': 361, 'WEATHER_RAIN': 3, 'MAPSEC_ROUTE_120': 35,
        'MUS_NONE': 65535},
    'scripts': {'Route101_EventScript_RouteSign': OLD_SIGN, 'OldaleTown_House1_EventScript_Woman': WOMAN}}


def fakeRom(numbers):
    """Route 101 and the house, each with a header and one warp; trainer ALLEN."""
    rom = bytearray(0x40000)

    def put(at, fmt, *values):
        struct.pack_into('<' + fmt, rom, at, *values)
    for i, name in enumerate(('Route101', 'OldaleTown_House1')):
        group, num = numbers[name]
        table = GROUP_AT + 0x100 * i
        put(GROUPS_AT + 4 * group, 'I', rb.ROM_BASE + table)
        put(table + 4 * num, 'I', rb.ROM_BASE + HEADERS_AT + 28 * i)
        put(HEADERS_AT + 28 * i, 'IIIIHH', 0x08AAAAAA, rb.ROM_BASE + EVENTS_AT + 20 * i, 0x08BBBBBB, 0, 359, 17)
        put(EVENTS_AT + 20 * i, '4B4I', 0, 1, 0, 0, 0, rb.ROM_BASE + WARPS_AT, 0, 0)
    # the one warp both share leads to warp 0 of Route 101
    put(WARPS_AT, 'hhBBBB', 1, 1, 0, 0, numbers['Route101'][1], numbers['Route101'][0])
    at = TRAINERS_AT + 52 * ALLEN
    rom[at:at + 52] = bytes(range(100, 152))
    rom[BLOCK_AT:BLOCK_AT + 12] = rb.MAGIC + struct.pack('<I', CAPACITY)
    put(BLOCK_AT + 0x20, 'IIIHHH', rb.ROM_BASE + GROUPS_AT, rb.ROM_BASE + TRAINERS_AT, rb.ROM_BASE, 855,
        len(rb.tilesetNames(ENGINE)), rb.VERSION)
    # wild tables: Route 101 has 12 land slots at one time of day, the house (not that it has grass) none
    put(BLOCK_AT + 0x34, 'I', rb.ROM_BASE + WILD_AT)
    put(WILD_AT, 'BB2xI', *numbers['Route101'], rb.ROM_BASE + WILD_AT + 0x200)
    put(WILD_AT + 84, 'BB', *numbers['OldaleTown_House1'])
    put(WILD_AT + 168, 'BB', 0xFF, 0xFF)
    put(WILD_AT + 0x200, 'B3xI', 20, rb.ROM_BASE + WILD_AT + 0x210)
    put(WILD_AT + 0x210, '12I', *[0x01090202] * 12)
    return bytes(rom)


@unittest.skipUnless(ENGINE, 'set ENGINE_DIR to a pinned engine checkout')
class RegionEventsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.charmap = re_.loadCharmap(ENGINE)
        numbers = re_.mapNumbers(ENGINE)
        cls.route101, cls.house = numbers['Route101'], numbers['OldaleTown_House1']
        cls.rom = fakeRom(numbers)
        constants = dict(MANIFEST['constants'], MAP_ROUTE101=cls.route101[0] << 8 | cls.route101[1],
                         MAP_OLDALE_TOWN_HOUSE1=cls.house[0] << 8 | cls.house[1])
        cls.manifest = dict(MANIFEST, constants=constants, romSha1=hashlib.sha1(cls.rom).hexdigest())
        cls.spec = mf.readJson(REGION)

    def write(self, spec, manifest=None, maps=()):
        with tempfile.TemporaryDirectory() as tmp:
            base, out, region = (os.path.join(tmp, n) for n in ('base.gba', 'out.gba', 'region.json'))
            with open(base, 'wb') as f:
                f.write(self.rom)
            with open(region, 'w', encoding='utf-8') as f:
                json.dump(spec, f)
            info = rb.writeRom(base, out, maps, ENGINE, region, manifest or self.manifest)
            with open(out, 'rb') as f:
                return info, f.read()

    def text(self, rom, address):
        at = address - rb.ROM_BASE
        return rom[at:rom.index(b'\xFF', at) + 1]

    def testText(self):
        def encode(s):
            return re_.encodeText(s, self.charmap, 'test')
        a, b, c, d = (self.charmap[0][x] for x in 'abcd')
        self.assertEqual(encode('a\nb\nc\n\nd'), a + b'\xFE' + b + b'\xFA' + c + b'\xFB' + d + b'\xFF')
        self.assertEqual(encode('{PLAYER}\''), b'\xFD\x01\xB4\xFF')
        for bad in ('snow ☃', '{NOBODY}', 'cost $5', ' \n '):
            with self.subTest(bad), self.assertRaises(re_.RegionEventError):
                encode(bad)

    def testRegion(self):
        info, rom = self.write(self.spec)
        self.assertEqual(rom[:BLOCK_AT], self.rom[:BLOCK_AT])
        self.assertEqual(rom[BLOCK_AT + CAPACITY:], self.rom[BLOCK_AT + CAPACITY:])
        version, layouts, maps, trainers, _, mapsAt, trainersAt = struct.unpack_from('<4H3I', rom, BLOCK_AT + 0x0C)
        self.assertEqual((version, layouts, maps, trainers), (rb.VERSION, 0, 2, 1))
        self.assertEqual(rom[BLOCK_AT + 0x20:BLOCK_AT + 0x4C], self.rom[BLOCK_AT + 0x20:BLOCK_AT + 0x4C])

        def at(address, fmt, offset=0):
            self.assertTrue(BLOCK_AT <= address - rb.ROM_BASE < BLOCK_AT + info['used'], hex(address))
            return struct.unpack_from('<' + fmt, rom, address - rb.ROM_BASE + offset)

        def message(script, std, offset=0):
            op, bank, text, call, kind = at(script, 'BBIBB', offset)
            self.assertEqual((op, bank, call, kind), (0x0F, 0, 0x09, std))
            return self.text(rom, text)

        def encoded(s):
            return re_.encodeText(s, self.charmap, '')
        number, header = struct.unpack_from('<HxxI', rom, BLOCK_AT + mapsAt)
        self.assertEqual((number >> 8, number & 0xFF), self.route101)
        self.assertEqual(header % 4, 0)
        layout, events, scripts, connections, music, layoutId = at(header, 'IIIIHH')
        self.assertEqual((layout, scripts, connections, music, layoutId), (0x08AAAAAA, 0x08BBBBBB, 0, 359, 17))
        *counts, objects, warps, coords, bgs = at(events, '4B4I')
        self.assertEqual(counts, [2, 1, 1, 2])
        route = self.spec['maps'][0]

        self.assertEqual(at(warps, 'hhBBBB'), (9, 6, 0, 0, self.house[1], self.house[0]))
        self.assertEqual(at(bgs, 'hhBBxxI'), (5, 9, 0, 0, OLD_SIGN))
        x, y, script = at(bgs, 'hh4xI', 12)
        self.assertEqual((x, y, message(script, 3)), (7, 9, encoded(route['bg_events'][1]['script']['sign'])))
        *trigger, script = at(coords, 'hhBxHHxxI')
        self.assertEqual(trigger, [8, 8, 3, 0x4001, 0])
        self.assertEqual(at(script, 'BBHH'), (0x69, 0x16, 0x4001, 1))
        self.assertEqual(message(script, 4, 6), encoded(route['coord_events'][0]['script']['message']))
        self.assertEqual(at(script, 'BB', 14), (0x6B, 0x02))

        *person, script, flag = at(objects, 'BHBhhBBBxHHIH')
        self.assertEqual((person, flag), ([1, 11, 0, 10, 8, 3, 9, 0, 0, 0], 0))
        self.assertEqual(message(script, 2), encoded(route['object_events'][0]['script']['talk']))
        *person, script, flag = at(objects, 'BHBhhBBBxHHIH', 24)
        self.assertEqual((person, flag), ([2, 12, 0, 10, 11, 3, 7, 0, 1, 3], 0))
        battle = route['object_events'][1]['script']
        op, flags, _, opponent, intro, defeat, own = at(script, 'BBBHIII')
        self.assertEqual((op, flags, opponent, own), (0x5C, 0x24, ALLEN, 0))
        self.assertEqual(self.text(rom, intro), encoded(battle['intro']))
        self.assertEqual(self.text(rom, defeat), encoded(battle['defeat']))
        self.assertEqual(message(script, 6, 41), encoded(battle['after']))

        header = struct.unpack_from('<I', rom, BLOCK_AT + mapsAt + 12)[0]
        *counts, objects, warps, coords, bgs = at(at(header, 'I', 4)[0], '4B4I')
        self.assertEqual((counts, coords, bgs), ([1, 2, 0, 0], 0, 0))
        self.assertEqual(at(objects, 'I', 16)[0], WOMAN)

        tid, trainer = struct.unpack_from('<HxxI', rom, BLOCK_AT + trainersAt)
        self.assertEqual(tid, ALLEN)
        self.assertEqual(at(trainer, '8B'), tuple(range(100, 108)))  # AI flags kept
        self.assertEqual(at(trainer, 'B', 30)[0], 1 << 5 | 130 & 0x1F)
        self.assertEqual(at(trainer, '11s', 33)[0], re_.encodeLine('WREN', self.charmap, '') + b'\xFF' * 7)
        self.assertEqual(at(at(trainer, 'I', 8)[0], 'HHHBB', 20), (265, 0, 0, 3, 28))

    def testOtherEvents(self):
        names = re_.Names(self.manifest)
        objects, _, coords, bgs = re_.encodeEvents({
            'object_events': [{'type': 'clone', 'graphics_id': '0', 'x': -1, 'y': 2, 'target_local_id': 4, 'target_map': 'MAP_ROUTE101'}],
            'coord_events': [{'type': 'weather', 'x': 1, 'y': 2, 'elevation': 3, 'weather': 'COORD_EVENT_WEATHER_SUNNY'}],
            'bg_events': [{'type': 'hidden_item', 'x': 1, 'y': 2, 'elevation': 3, 'item': 'ITEM_POTION', 'flag': 'FLAG_HIDDEN_ITEM_X',
                           'quantity': 5, 'underfoot': True},
                          {'type': 'secret_base', 'x': 1, 'y': 2, 'elevation': 3, 'secret_base_id': 'SECRET_BASE_RED_CAVE1_1'}],
        }, names, names.script, 'test')
        self.assertEqual(struct.unpack('<BHBhhB3xHH8x', objects), (1, 0, 255, -1, 2, 4, self.route101[1], self.route101[0]))
        self.assertEqual(struct.unpack('<hhBxHH2xI', coords), (1, 2, 3, 2, 0, 0))
        self.assertEqual(struct.unpack('<hhBB2xI', bgs[:12]), (1, 2, 3, 7, 28 | 3 << 11 | 5 << 24 | 1 << 31))
        self.assertEqual(struct.unpack('<hhBB2xI', bgs[12:]), (1, 2, 3, 8, 1))

    def testHeaderAndConnections(self):
        road = {'map': 'MAP_OLDALE_TOWN_HOUSE1', 'offset': -4, 'direction': 'up'}
        back = {'map': 'MAP_ROUTE101', 'offset': 4, 'direction': 'down'}
        spec = {'format': re_.FORMAT, 'maps': [
            {'map': 'Route101', 'music': 'MUS_ROUTE120', 'weather': 'WEATHER_RAIN', 'region_map_section': 'MAPSEC_ROUTE_120',
             'allow_running': True, 'connections': [road]},
            {'map': 'OldaleTown_House1', 'connections': [back]}]}
        _, rom = self.write(spec)
        header = struct.unpack_from('<I', rom, BLOCK_AT + struct.unpack_from('<I', rom, BLOCK_AT + 0x18)[0] + 4)[0] - rb.ROM_BASE
        layout, events, scripts, connections, music, layoutId, *rest = struct.unpack_from('<IIIIHHBBBbHBB', rom, header)
        self.assertEqual((layout, scripts, music, layoutId), (0x08AAAAAA, 0x08BBBBBB, 361, 17))
        self.assertEqual(rest, [35, 3, 0, 0, 0, 4, 0])
        count, array = struct.unpack_from('<iI', rom, connections - rb.ROM_BASE)
        self.assertEqual((count, struct.unpack_from('<B3xiBB', rom, array - rb.ROM_BASE)), (1, (2, -4, *self.house)))
        # events left out stay as compiled
        counts = struct.unpack_from('<4B', rom, events - rb.ROM_BASE)
        warps = struct.unpack_from('<I', rom, events - rb.ROM_BASE + 8)[0] - rb.ROM_BASE
        self.assertEqual(counts, (0, 1, 0, 0))
        self.assertEqual(rom[warps:warps + 8], self.rom[WARPS_AT:WARPS_AT + 8])

        for name, change in {'one way': {'connections': []}, 'offset': {'connections': [dict(back, offset=3)]},
                             'direction': {'connections': [dict(back, direction='north')]}, 'layout': {'layout': 'LAYOUT_ROUTE101'},
                             'flag': {'allow_running': 1}}.items():
            bad = copy.deepcopy(spec)
            bad['maps'][1].update(change)
            with self.subTest(name), self.assertRaises(re_.RegionEventError):
                self.write(bad)

    def testNewMaps(self):
        """Two maps the engine doesn't have, one of them joined to Route 101 by the region file."""
        with tempfile.TemporaryDirectory() as tmp:
            def package(change=lambda m: None):
                paths = []
                for y in (0, 1):
                    m = mf.readJson(os.path.join(NEW_MAPS, f'Grass3x3_1_{y}.json'))
                    m['map'].update({key: 0 for key in ('music', 'region_map_section', 'weather', 'map_type', 'battle_scene')})
                    m['map']['connections'] = [{'map': f'MAP_GRASS3X3_1_{1 - y}', 'offset': 0, 'direction': 'up' if y else 'down'}]
                    change(m)
                    paths.append(os.path.join(tmp, f'{y}.json'))
                    mf.writeJson(paths[-1], m)
                return paths
            spec = {'format': re_.FORMAT, 'maps': [
                {'map': 'Route101', 'connections': [{'map': 'MAP_GRASS3X3_1_1', 'offset': 7, 'direction': 'left'}]},
                {'map': 'Grass3x3_1_1', 'weather': 'WEATHER_RAIN', 'connections': [
                    {'map': 'MAP_GRASS3X3_1_0', 'offset': 0, 'direction': 'up'},
                    {'map': 'MAP_ROUTE101', 'offset': -7, 'direction': 'right'}]}]}
            info, rom = self.write(spec, maps=package())
            self.assertEqual(info['newMaps'], ['Grass3x3_1_0', 'Grass3x3_1_1'])
            _, layouts, maps, _, layoutsAt, mapsAt = struct.unpack_from('<4H2I', rom, BLOCK_AT + 0x0C)
            layouts = dict(struct.unpack_from('<HxxI', rom, BLOCK_AT + layoutsAt + 8 * i) for i in range(layouts))
            maps = dict(struct.unpack_from('<HxxI', rom, BLOCK_AT + mapsAt + 8 * i) for i in range(maps))
            compiledLayouts, compiledGroups = len(mf.loadLayouts(ENGINE)['layouts']), max(g for g, _ in re_.mapNumbers(ENGINE).values()) + 1
            self.assertEqual(sorted(layouts), [compiledLayouts + 1, compiledLayouts + 2])
            numbers = [compiledGroups << 8, compiledGroups << 8 | 1]
            self.assertEqual(sorted(maps), [self.route101[0] << 8 | self.route101[1], *numbers])

            for i, (number, weather, count) in enumerate(zip(numbers, (0, 3), (1, 2))):
                header = struct.unpack_from('<IIIIHHBBBbHBB', rom, maps[number] - rb.ROM_BASE)
                layout, events, scripts, connections, _, layoutId, _, gotWeather, _, _, nightMusic, flags, _ = header
                self.assertEqual((layout, scripts, layoutId), (layouts[compiledLayouts + 1 + i], 0, compiledLayouts + 1 + i))
                self.assertEqual((gotWeather, nightMusic, flags), (weather, 65535, 0b101))
                self.assertEqual(rom[events - rb.ROM_BASE:events - rb.ROM_BASE + 20], bytes(20))
                self.assertEqual(struct.unpack_from('<i', rom, connections - rb.ROM_BASE)[0], count)
                self.assertEqual(struct.unpack_from('<ii', rom, layout - rb.ROM_BASE), (36, 36))

            for name, change in {
                    'id taken': lambda m: m['map'].update(id='MAP_ROUTE101'),
                    'no weather': lambda m: m['map'].pop('weather'),
                    'unknown field': lambda m: m['map'].update(shared_events_map='Route101'),
                    'too big': lambda m: m['layout'].update(width=600)}.items():
                with self.subTest(name), self.assertRaises((re_.RegionEventError, rb.RegionBlockError)):
                    self.write(spec, maps=package(change))
            with self.subTest('no file for the map'), self.assertRaises(re_.RegionEventError):
                self.write(spec)
            with self.subTest('no manifest'), self.assertRaises(rb.RegionBlockError):
                self.write(spec, dict(self.manifest, romSha1=''), package())
        numbers = re_.newMapNumbers(ENGINE, 129)
        self.assertEqual((numbers[127][1], numbers[128]), (127, (numbers[0][0] + 1, 0)))
        with self.assertRaises(re_.RegionEventError):
            re_.newMapNumbers(ENGINE, 128 * 127)

    def testEncounters(self):
        """Forge tables on Route 101 and on a new map; the house's compiled entry stays."""
        forge = mf.readJson(FORGE_TABLES)
        tables = {t['base_label']: t for t in enc.mapsGroup(forge, '')['encounters']}
        used = [t for label, t in tables.items() if label.startswith(('gRoute_1_2_', 'gRoute_1_3_'))]
        species = sorted({m['species'] for t in used for k in enc.MON_TYPES if k in t for m in t[k]['mons']}
                         | {e[k] for z in forge['zone_progression'].values() for e in z['evolutions'] for k in ('from', 'to')})
        constants = dict(self.manifest['constants'], **{s: 1000 + i for i, s in enumerate(species)})
        manifest = dict(self.manifest, constants=constants)
        spec = {'format': re_.FORMAT, 'encounters': {'tables': FORGE_TABLES, 'maps': {
            'MAP_ROUTE_1_2': 'MAP_ROUTE101', 'MAP_ROUTE_1_3': 'MAP_GRASS3X3_1_1'}}}
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, 'map.json')
            m = mf.readJson(os.path.join(NEW_MAPS, 'Grass3x3_1_1.json'))
            m['map'].update({key: 0 for key in ('music', 'region_map_section', 'weather', 'map_type', 'battle_scene')}, connections=[])
            mf.writeJson(path, m)
            _, rom = self.write(spec, manifest, [path])
            reader = re_.Rom(rom)
            slots = {f['type']: len(f['encounter_rates']) for f in enc.mapsGroup(forge, '')['fields']}
            headers = ren.compiledHeaders(reader, rb.ROM_BASE + BLOCK_AT + struct.unpack_from('<I', rom, BLOCK_AT + 0x38)[0])
            self.assertEqual(headers[0], self.rom[WILD_AT + 84:WILD_AT + 168])
            new = re_.newMapNumbers(ENGINE, 1)[0]
            for header, (group, num), stem in zip(headers[1:], (self.route101, new), ('gRoute_1_2_', 'gRoute_1_3_'), strict=True):
                want = {i: {k: (tables[stem + t][k]['encounter_rate'], ren.monBytes(tables[stem + t][k], constants))
                            for k in enc.MON_TYPES if k in tables[stem + t]} for i, t in enumerate(enc.TIMES)}
                self.assertEqual(ren.decodeHeader(reader, header, slots), (group << 8 | num, want))
                # badge levels, unlocks and evolutions (C2), the same zone for every table of the map
                progression = forge['zone_progression']['MAP_' + stem[1:-1].upper()]
                evolutions = [(constants[e['from']], constants[e['to']], e['level'], *e['shares']) for e in progression['evolutions']]
                for i, methods in want.items():
                    for kind in methods:
                        info = struct.unpack_from('<I', header, 4 + 20 * i + 4 * enc.MON_TYPES.index(kind))[0]
                        zone, unlocks = struct.unpack('<II', reader.read(info + 8, 8))
                        self.assertEqual(list(reader.read(unlocks, slots[kind])), progression['unlocks'][enc.TIMES[i]][kind])
                        floor, top, count, at = struct.unpack('<BbHI', reader.read(zone, 8))
                        self.assertEqual((floor, top), (progression['floor'], progression['top_offset']))
                        self.assertEqual(list(struct.iter_unpack('<HHB4B3x', reader.read(at, 12 * count))), evolutions)
            self.assertEqual(want[0]['water_mons'][1][:4], struct.pack('<BBH', *(
                tables['gRoute_1_3_Morning']['water_mons']['mons'][0][k] for k in ('min_level', 'max_level')),
                constants[tables['gRoute_1_3_Morning']['water_mons']['mons'][0]['species']]))

            for name, maps in {'unknown map': {'MAP_ROUTE_1_2': 'MAP_NOWHERE'}, 'no such Forge map': {'MAP_X': 'MAP_ROUTE101'},
                               'altering cave': {'MAP_ROUTE_1_2': 'MAP_ALTERING_CAVE'}}.items():
                bad = dict(spec, encounters=dict(spec['encounters'], maps=maps))
                with self.subTest(name), self.assertRaises(enc.EncounterError):
                    self.write(bad, manifest)
            zone = forge['zone_progression']['MAP_ROUTE_1_2']
            night = dict(zone['unlocks'], Night=dict(zone['unlocks']['Night'], land_mons=[1] * 12))
            for name, change in {'no open species': {'unlocks': night}, 'floor': {'floor': 0},
                                 'missing unlocks': {'unlocks': {}},
                                 'circle': {'evolutions': [{'from': a, 'to': b, 'level': 20, 'shares': [255] * 4} for a, b in (
                                     ('SPECIES_HOPPIP', 'SPECIES_SKIPLOOM'), ('SPECIES_SKIPLOOM', 'SPECIES_HOPPIP'))]}}.items():
                tablesPath = os.path.join(tmp, 'tables.json')
                mf.writeJson(tablesPath, dict(forge, zone_progression={'MAP_ROUTE_1_2': dict(zone, **change)}))
                bad = dict(spec, encounters={'tables': tablesPath, 'maps': {'MAP_ROUTE_1_2': 'MAP_ROUTE101'}})
                with self.subTest(name), self.assertRaises(enc.EncounterError):
                    self.write(bad, manifest)
        with self.subTest('unknown species'), self.assertRaises(enc.EncounterError):
            self.write(spec, self.manifest, [])

    def testRestoration(self):
        """A map with a biome gets two entries, before and after restoration, each with its own tables and zone."""
        forge = mf.readJson(RESTORATION_TABLES)
        rest, name = forge['restoration'], 'MAP_ROUTE_1_2'
        sets = [enc.mapsGroup(forge, '')['encounters'], rest['encounters']], [forge['zone_progression'], rest['zone_progression']]
        species = sorted({m['species'] for tables in sets[0] for t in tables for k in enc.MON_TYPES if k in t for m in t[k]['mons']}
                         | {e[k] for zones in sets[1] for z in zones.values() for e in z['evolutions'] for k in ('from', 'to')})
        self.assertEqual(rest['biomes'][name], 'T4')
        spot = rest['spots'][name]
        self.assertGreater(spot, 0)
        constants = dict(self.manifest['constants'], FLAG_RESTORED_T1=0x21, FLAG_RESTORED_T4=0x24, **{s: 1000 + i for i, s in enumerate(species)})
        manifest = dict(self.manifest, constants=constants)
        spec = {'format': re_.FORMAT, 'encounters': {'tables': RESTORATION_TABLES, 'maps': {name: 'MAP_ROUTE101'}}}
        _, rom = self.write(spec, manifest)
        reader = re_.Rom(rom)
        slots = {f['type']: len(f['encounter_rates']) for f in enc.mapsGroup(forge, '')['fields']}
        headers = ren.compiledHeaders(reader, rb.ROM_BASE + BLOCK_AT + struct.unpack_from('<I', rom, BLOCK_AT + 0x38)[0])
        self.assertEqual([tuple(h[:4]) for h in headers[1:]], [(*self.route101, 4, spot << 1), (*self.route101, 4, 1 | spot << 1)])
        for header, tables, zones in zip(headers[1:], *sets, strict=True):
            labels = {t['base_label']: t for t in tables}
            want = {i: {k: (labels['gRoute_1_2_' + t][k]['encounter_rate'], ren.monBytes(labels['gRoute_1_2_' + t][k], constants))
                        for k in enc.MON_TYPES if k in labels['gRoute_1_2_' + t]} for i, t in enumerate(enc.TIMES)}
            self.assertEqual(ren.decodeHeader(reader, header, slots)[1], want)
            zone, unlocks = struct.unpack('<II', reader.read(struct.unpack_from('<I', header, 4)[0] + 8, 8))
            self.assertEqual((struct.unpack('<BbH', reader.read(zone, 4))[2], unlocks), (len(zones[name]['evolutions']), 0))
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, 'tables.json')
            for what, change in {'unknown biome': {'biomes': {name: 'T99'}}, 'no biome': {'biomes': {}}, 'no such spot': {'spots': {name: 94}},
                                 'no night after': {'encounters': [t for t in rest['encounters'] if t['base_label'] != 'gRoute_1_2_Night']}}.items():
                mf.writeJson(path, dict(forge, restoration=dict(rest, **change)))
                with self.subTest(what), self.assertRaises(enc.EncounterError):
                    self.write({'format': re_.FORMAT, 'encounters': {'tables': path, 'maps': {name: 'MAP_ROUTE101'}}}, manifest)

    def testManifestOfAnotherRomRefused(self):
        with self.assertRaises(rb.RegionBlockError):
            self.write(self.spec, dict(self.manifest, romSha1='0' * 40))

    def testTrainersAreSorted(self):
        spec = copy.deepcopy(self.spec)
        other = dict(spec['trainers'][0], id='TRAINER_SAWYER_1')  # a lower ID, listed after
        spec['trainers'].append(other)
        _, rom = self.write(spec)
        at = struct.unpack_from('<I', rom, BLOCK_AT + 0x1C)[0] + BLOCK_AT
        ids = [struct.unpack_from('<H', rom, at + 8 * i)[0] for i in range(2)]
        self.assertEqual(ids, sorted(ids))

    def testRefusals(self):
        def change(path, value):
            spec = copy.deepcopy(self.spec)
            at = spec
            for key in path[:-1]:
                at = at[key]
            at[path[-1]] = value
            return spec
        route, trainer = ('maps', 0), ('trainers', 0)
        person, battle = (*route, 'object_events', 0), (*route, 'object_events', 1)
        warp, sign = (*route, 'warp_events', 0), (*route, 'bg_events', 1)
        objects = self.spec['maps'][0]['object_events']
        cases = {
            'format': change(('format',), 'x'),
            'unknown map': change((*route, 'map'), 'Nowhere'),
            'misspelt list': change((*route, 'object_event'), []),
            'unknown graphics': change((*person, 'graphics_id'), 'OBJ_EVENT_GFX_NOBODY'),
            'number too big': change((*person, 'elevation'), 256),
            'unknown engine script': change((*person, 'script'), 'Route101_EventScript_Nobody'),
            'unknown script kind': change((*person, 'script'), {'shout': 'a'}),
            'extra script field': change((*person, 'script'), {'talk': 'a', 'set': ['VAR_TEMP_1', 1]}),
            'sign type': change((*sign, 'type'), 'poster'),
            'warp to a missing warp': change((*warp, 'dest_warp_id'), 2),
            'warp to an unknown map': change((*warp, 'dest_map'), 'MAP_NOWHERE'),
            '65 people': change((*route, 'object_events'), objects[:1] * 65),
            'unknown trainer': change((*battle, 'script', 'trainer'), 'TRAINER_NOBODY'),
            'one trainer, two people': change((*route, 'object_events'), objects[1:] * 2),
            'long name': change((*trainer, 'name'), 'ABCDEFGHIJK'),
            'empty party': change((*trainer, 'party'), []),
            'seven Pokemon': change((*trainer, 'party'), self.spec['trainers'][0]['party'] * 7),
            'species': change((*trainer, 'party', 0, 'species'), 'SPECIES_MISSINGNO'),
            'level': change((*trainer, 'party', 0, 'level'), 101),
        }
        for name, spec in cases.items():
            with self.subTest(name), self.assertRaises(re_.RegionEventError):
                self.write(spec)


if __name__ == '__main__':
    unittest.main()
