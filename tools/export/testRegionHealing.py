"""Unit tests for Fly and heal locations and for on_transition in the region block writer (X8). Needs a pinned engine
checkout in $ENGINE_DIR (the CI sparse clone is enough); no compiler, no ROM.

    ENGINE_DIR=... python -m unittest tools/export/testRegionHealing.py
"""
import hashlib
import json
import os
import struct
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import mapFormat as mf  # noqa: E402
import regionBlock as rb  # noqa: E402
import regionEvents as re_  # noqa: E402
from testRegionEvents import BLOCK_AT, HEADERS_AT, MANIFEST, NEW_MAPS, fakeRom  # noqa: E402

ENGINE = os.environ.get('ENGINE_DIR')
SCRIPTS_AT = 0x780
RESUME, TRANSITION = 0x08333333, 0x08444444  # Route 101's compiled map scripts
HEAL = {'id': 'HEAL_LOCATION_PETALBURG_CITY', 'map': 'MAP_ROUTE101', 'x': 12, 'y': 9}
HEALER = {'respawn_map': 'MAP_OLDALE_TOWN_HOUSE1', 'respawn_npc': 'LOCALID_NURSE'}


@unittest.skipUnless(ENGINE, 'set ENGINE_DIR to a pinned engine checkout')
class RegionHealingTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        numbers = re_.mapNumbers(ENGINE)
        cls.route101, cls.house = numbers['Route101'], numbers['OldaleTown_House1']
        rom = bytearray(fakeRom(numbers))
        struct.pack_into('<I', rom, HEADERS_AT + 8, rb.ROM_BASE + SCRIPTS_AT)
        struct.pack_into('<BIBIB', rom, SCRIPTS_AT, 5, RESUME, 3, TRANSITION, 0)
        struct.pack_into('<I', rom, HEADERS_AT + 28 + 8, 0)  # the house has no map scripts
        cls.rom = bytes(rom)
        constants = dict(MANIFEST['constants'], MAP_ROUTE101=cls.route101[0] << 8 | cls.route101[1],
                         MAP_OLDALE_TOWN_HOUSE1=cls.house[0] << 8 | cls.house[1], HEAL_LOCATION_PETALBURG_CITY=3,
                         HEAL_LOCATION_OLDALE_TOWN=14, HEAL_LOCATION_NONE=0, FLAG_VISITED_PETALBURG_CITY=0x877, LOCALID_NURSE=1)
        cls.manifest = dict(MANIFEST, constants=constants, romSha1=hashlib.sha1(cls.rom).hexdigest())

    def write(self, maps=(), healLocations=(), mapFiles=()):
        with tempfile.TemporaryDirectory() as tmp:
            base, out, region = (os.path.join(tmp, n) for n in ('base.gba', 'out.gba', 'region.json'))
            with open(base, 'wb') as f:
                f.write(self.rom)
            with open(region, 'w', encoding='utf-8') as f:
                json.dump({'format': re_.FORMAT, 'maps': list(maps), 'healLocations': list(healLocations)}, f)
            rb.writeRom(base, out, mapFiles, ENGINE, region, self.manifest)
            with open(out, 'rb') as f:
                return f.read()

    def testHealLocations(self):
        rom = self.write(healLocations=[dict(HEAL, id='HEAL_LOCATION_OLDALE_TOWN', **HEALER, respawn_y=5), HEAL])
        count, at = struct.unpack_from('<H', rom, BLOCK_AT + 0x32)[0], struct.unpack_from('<I', rom, BLOCK_AT + 0x4C)[0]
        entries = [struct.unpack_from('<HxxI', rom, BLOCK_AT + at + 8 * i) for i in range(count)]
        self.assertEqual([i for i, _ in entries], [3, 14])  # sorted, for the engine's binary search
        plain, healer = (struct.unpack_from('<BBHH2x4HB', rom, address - rb.ROM_BASE) for _, address in entries)
        self.assertEqual(plain, (*self.route101, 12, 9, 0, 0, 0, 0, 0))
        self.assertEqual(healer, (*self.route101, 12, 9, *self.house, 7, 5, 1))

    def testWithoutHealLocations(self):
        self.assertEqual(struct.unpack_from('<H', self.write(), BLOCK_AT + 0x32)[0], 0)

    def testHealRefusals(self):
        cases = {'unknown id': dict(HEAL, id='HEAL_LOCATION_NOWHERE'), 'none': dict(HEAL, id='HEAL_LOCATION_NONE'),
                 'not a heal location': dict(HEAL, id='MAP_ROUTE101'), 'unknown map': dict(HEAL, map='MAP_NOWHERE'),
                 'dynamic map': dict(HEAL, map='MAP_DYNAMIC'), 'no y': {k: v for k, v in HEAL.items() if k != 'y'},
                 'healer without a map': dict(HEAL, respawn_npc='LOCALID_NURSE'), 'healer map without a healer': dict(HEAL, respawn_map='MAP_ROUTE101'),
                 'unknown field': dict(HEAL, z=1), 'unknown healer': dict(HEAL, **dict(HEALER, respawn_npc='LOCALID_NOBODY'))}
        for name, entry in cases.items():
            with self.subTest(name), self.assertRaises(re_.RegionEventError):
                self.write(healLocations=[entry])
        with self.subTest('twice'), self.assertRaises(re_.RegionEventError):
            self.write(healLocations=[HEAL, HEAL])

    def mapScripts(self, rom, group, num):
        """{tag: script address} of a map in the block."""
        count, at = struct.unpack_from('<H', rom, BLOCK_AT + 0x10)[0], struct.unpack_from('<I', rom, BLOCK_AT + 0x18)[0]
        header = dict(struct.unpack_from('<HxxI', rom, BLOCK_AT + at + 8 * i) for i in range(count))[group << 8 | num]
        return re_.compiledMapScripts(re_.Rom(rom), rom[header - rb.ROM_BASE:header - rb.ROM_BASE + 28])

    def testOnTransition(self):
        visit = {'set_flags': ['FLAG_VISITED_PETALBURG_CITY'], 'set_respawn': 'HEAL_LOCATION_PETALBURG_CITY'}
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, 'map.json')
            m = mf.readJson(os.path.join(NEW_MAPS, 'Grass3x3_1_1.json'))
            m['map'].update({key: 0 for key in ('music', 'region_map_section', 'weather', 'map_type', 'battle_scene')}, connections=[])
            mf.writeJson(path, m)
            rom = self.write([{'map': 'Route101', 'on_transition': visit}, {'map': 'OldaleTown_House1', 'on_transition': {'set_flags': [
                'FLAG_VISITED_PETALBURG_CITY']}}, {'map': 'Grass3x3_1_1', 'on_transition': visit}], mapFiles=[path])
        both = struct.pack('<BHBH', 0x29, 0x877, 0x9F, 3)
        scripts = self.mapScripts(rom, *self.route101)
        self.assertEqual((set(scripts), scripts[5]), ({3, 5}, RESUME))  # the map's other scripts stay
        for (group, num), code in ((self.route101, both + struct.pack('<BI', 0x05, TRANSITION)),  # then its own script
                                   (self.house, both[:3] + b'\x02'), (re_.newMapNumbers(ENGINE, 1)[0], both + b'\x02')):
            at = self.mapScripts(rom, group, num)[3] - rb.ROM_BASE
            self.assertEqual(rom[at:at + len(code)], code)

    def testTransitionRefusals(self):
        for name, spec in {'empty': {}, 'unknown field': {'clear_flags': []}, 'unknown flag': {'set_flags': ['FLAG_NOPE']},
                           'not a flag': {'set_flags': ['VAR_TEMP_1']}, 'not a heal location': {'set_respawn': 'MAP_ROUTE101'},
                           'unknown heal location': {'set_respawn': 'HEAL_LOCATION_NOWHERE'}}.items():
            with self.subTest(name), self.assertRaises(re_.RegionEventError):
                self.write([{'map': 'Route101', 'on_transition': spec}])


if __name__ == '__main__':
    unittest.main()
