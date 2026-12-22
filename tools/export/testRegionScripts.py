"""Unit tests for signs and trainers as data (X8). Needs a pinned engine checkout in $ENGINE_DIR (the CI
sparse clone is enough) for charmap.txt and constants; no compiler. The ROM is a stand-in holding one map
with two people and two bg events, and a trainer table.

    ENGINE_DIR=... python -m unittest tools/export/testRegionScripts.py
"""
import copy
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
import regionScripts as rs  # noqa: E402

ENGINE = os.environ.get('ENGINE_DIR')
SCRIPTS = os.path.join(REPO, 'tests', 'fixtures', 'region-scripts', 'route101Scripts.json')
CAPACITY, BLOCK_AT = 0x10000, 0x20000
ALLEN = 333
GROUPS_AT, GROUP_AT, HEADER_AT, EVENTS_AT, OBJECTS_AT, BGS_AT, TRAINERS_AT = 0x100, 0x200, 0x400, 0x440, 0x480, 0x500, 0x1000


def fakeRom(group, num):
    """Route 101 with a person and a clone, a sign and a hidden item; trainer ALLEN."""
    rom = bytearray(0x40000)

    def put(at, fmt, *values):
        struct.pack_into('<' + fmt, rom, at, *values)
    put(GROUPS_AT + 4 * group, 'I', rb.ROM_BASE + GROUP_AT)
    put(GROUP_AT + 4 * num, 'I', rb.ROM_BASE + HEADER_AT)
    put(HEADER_AT, 'IIIIHH', 0x08AAAAAA, rb.ROM_BASE + EVENTS_AT, 0x08BBBBBB, 0x08CCCCCC, 359, 17)
    put(EVENTS_AT, '4B4I', 2, 0, 0, 2, rb.ROM_BASE + OBJECTS_AT, 0, 0, rb.ROM_BASE + BGS_AT)
    for i, kind in enumerate((0, 255)):
        put(OBJECTS_AT + 24 * i, 'BHBhhBBHHHIHH', i + 1, 7, kind, 16, 8, 3, 1, 0, 0, 0, 0x08111111, 0, 0)
    put(BGS_AT, 'HHBBHI', 5, 9, 0, 0, 0, 0x08222222)
    put(BGS_AT + 12, 'HHBBHI', 6, 9, 0, 7, 0, 0x1234)
    at = TRAINERS_AT + 52 * ALLEN
    rom[at:at + 52] = bytes(range(100, 152))
    rom[BLOCK_AT:BLOCK_AT + 12] = rb.MAGIC + struct.pack('<I', CAPACITY)
    put(BLOCK_AT + 0x1C, 'IIHH', rb.ROM_BASE + GROUPS_AT, rb.ROM_BASE + TRAINERS_AT, 855, rb.VERSION)
    return bytes(rom)


@unittest.skipUnless(ENGINE, 'set ENGINE_DIR to a pinned engine checkout')
class RegionScriptsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.charmap = rs.loadCharmap(ENGINE)
        cls.route101 = rs.mapNumbers(ENGINE)['Route101']
        cls.spec = mf.readJson(SCRIPTS)

    def write(self, spec):
        with tempfile.TemporaryDirectory() as tmp:
            base, out, scripts = (os.path.join(tmp, n) for n in ('base.gba', 'out.gba', 'scripts.json'))
            with open(base, 'wb') as f:
                f.write(fakeRom(*self.route101))
            with open(scripts, 'w', encoding='utf-8') as f:
                json.dump(spec, f)
            info = rb.writeRom(base, out, [], ENGINE, scripts)
            with open(out, 'rb') as f:
                return info, f.read()

    def text(self, rom, address):
        at = address - rb.ROM_BASE
        return rom[at:rom.index(b'\xFF', at) + 1]

    def testText(self):
        def encode(s):
            return rs.encodeText(s, self.charmap, 'test')
        a, b, c, d = (self.charmap[0][x] for x in 'abcd')
        self.assertEqual(encode('a\nb\nc\n\nd'), a + b'\xFE' + b + b'\xFA' + c + b'\xFB' + d + b'\xFF')
        self.assertEqual(encode('{PLAYER}\''), b'\xFD\x01\xB4\xFF')
        for bad in ('snow ☃', '{NOBODY}', 'cost $5', ' \n '):
            with self.subTest(bad), self.assertRaises(rs.RegionScriptError):
                encode(bad)

    def testSignAndTrainer(self):
        info, rom = self.write(self.spec)
        self.assertEqual(info['blockOffset'], BLOCK_AT)
        before = fakeRom(*self.route101)
        self.assertEqual(rom[:BLOCK_AT], before[:BLOCK_AT])
        self.assertEqual(rom[BLOCK_AT + CAPACITY:], before[BLOCK_AT + CAPACITY:])
        version, layouts, maps, trainers, mapsAt, trainersAt = struct.unpack_from('<4H2I', rom, BLOCK_AT + 0x0C)
        self.assertEqual((version, layouts, maps, trainers), (rb.VERSION, 0, 1, 1))
        self.assertEqual(rom[BLOCK_AT + 0x1C:BLOCK_AT + 0x28], before[BLOCK_AT + 0x1C:BLOCK_AT + 0x28])

        def at(address, fmt, offset=0):
            self.assertTrue(BLOCK_AT <= address - rb.ROM_BASE < BLOCK_AT + info['used'])
            return struct.unpack_from('<' + fmt, rom, address - rb.ROM_BASE + offset)
        group, num, header = struct.unpack_from('<BBxxI', rom, BLOCK_AT + mapsAt)
        self.assertEqual((group, num), self.route101)
        self.assertEqual(header % 4, 0)
        layout, events, scripts, connections, music, layoutId = at(header, 'IIIIHH')
        self.assertEqual((layout, scripts, connections, music, layoutId), (0x08AAAAAA, 0x08BBBBBB, 0x08CCCCCC, 359, 17))
        counts, objects, bgs = at(events, '4B'), at(events, 'I', 4)[0], at(events, 'I', 16)[0]
        self.assertEqual(counts, (2, 0, 0, 2))

        sign = self.spec['maps'][0]['signs'][0]
        x, y, _, kind, _, script = at(bgs, 'HHBBHI')
        self.assertEqual((x, y, kind), (5, 9, 0))
        op, bank, text, call, std, end = at(script, 'BBIBBB')
        self.assertEqual((op, bank, call, std, end), (0x0F, 0, 0x09, 3, 0x02))
        self.assertEqual(self.text(rom, text), rs.encodeText(sign['text'], self.charmap, ''))
        self.assertEqual(at(bgs, 'I', 12 + 8)[0], 0x1234)  # the hidden item is untouched

        person = self.spec['maps'][0]['trainers'][0]
        self.assertEqual(at(objects, 'BHBhhB'), (1, 7, 0, 16, 8, 3))
        self.assertEqual(at(objects, 'B', 9)[0], rs.FACING['down'])
        trainerType, sight, script = at(objects, 'HHI', 12)
        self.assertEqual((trainerType, sight), (1, 3))
        self.assertEqual(at(objects, 'I', 24 + 16)[0], 0x08111111)  # the other person is untouched
        op, flags, _, opponent, intro, defeat, own = at(script, 'BBBHIII')
        self.assertEqual((op, flags, opponent, own), (0x5C, 0x24, ALLEN, 0))
        op, _, after, call, std, end = at(script, 'BBIBBB', 41)
        self.assertEqual((op, call, std, end), (0x0F, 0x09, 6, 0x02))
        for key, address in (('intro', intro), ('defeat', defeat), ('after', after)):
            self.assertEqual(self.text(rom, address), rs.encodeText(person[key], self.charmap, ''))

        tid, trainer = struct.unpack_from('<HxxI', rom, BLOCK_AT + trainersAt)
        self.assertEqual(tid, ALLEN)
        self.assertEqual(at(trainer, '8B'), tuple(range(100, 108)))  # AI flags kept
        self.assertEqual(at(trainer, 'B', 30)[0] >> 5, 1)
        self.assertEqual(at(trainer, 'B', 30)[0] & 0x1F, 130 & 0x1F)
        self.assertEqual(at(trainer, '11s', 33)[0], rs.encodeLine('WREN', self.charmap, '') + b'\xFF' * 7)
        party = at(trainer, 'I', 8)[0]
        species = rs.engineSpecies(ENGINE)['SPECIES_WURMPLE']
        self.assertEqual(at(party, 'HHHBB', 20), (species, 0, 0, 3, 28))

    def testTrainersAreSorted(self):
        spec = copy.deepcopy(self.spec)
        other = dict(spec['trainers'][0], id='TRAINER_SAWYER_1')  # a lower ID, listed after
        spec['trainers'].append(other)
        _, rom = self.write(spec)
        at = struct.unpack_from('<I', rom, BLOCK_AT + 0x18)[0] + BLOCK_AT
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
        person, sign, trainer = ('maps', 0, 'trainers', 0), ('maps', 0, 'signs', 0), ('trainers', 0)
        cases = {
            'format': change(('format',), 'x'),
            'unknown map': change(('maps', 0, 'map'), 'Nowhere'),
            'no such sign': change((*sign, 'bgEvent'), 2),
            'hidden item as a sign': change((*sign, 'bgEvent'), 1),
            'no such person': change((*person, 'objectEvent'), 2),
            'clone': change((*person, 'objectEvent'), 1),
            'facing': change((*person, 'facing'), 'sideways'),
            'sight': change((*person, 'sight'), 16),
            'unknown trainer': change((*person, 'trainer'), 'TRAINER_NOBODY'),
            'one trainer, two people': change(person[:-1], self.spec['maps'][0]['trainers'] * 2),
            'long name': change((*trainer, 'name'), 'ABCDEFGHIJK'),
            'empty party': change((*trainer, 'party'), []),
            'seven Pokemon': change((*trainer, 'party'), self.spec['trainers'][0]['party'] * 7),
            'species': change((*trainer, 'party', 0, 'species'), 'SPECIES_MISSINGNO'),
            'level': change((*trainer, 'party', 0, 'level'), 101),
        }
        for name, spec in cases.items():
            with self.subTest(name), self.assertRaises(rs.RegionScriptError):
                self.write(spec)


if __name__ == '__main__':
    unittest.main()
