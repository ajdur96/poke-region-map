"""Unit tests for the region block writer (X7, X8). Needs a pinned engine checkout in $ENGINE_DIR (the CI
sparse clone is enough) for layout IDs and tileset names; no compiler, no ROM.

    ENGINE_DIR=... python -m unittest tools/export/testRegionBlock.py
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

ENGINE = os.environ.get('ENGINE_DIR')
ROUTE101 = os.path.join(REPO, 'tests', 'fixtures', 'route101-package', 'maps', 'Route101.json')
CAPACITY = 0x10000
COMPILED = (0, 0, 0)  # gMapGroups, gTrainers, trainer count: testRegionScripts.py uses real ones


def fakeRom(at=0x1000, size=0x20000):
    rom = bytearray(b'\xff' * size)
    rom[at:at + CAPACITY] = bytes(CAPACITY)
    rom[at:at + 12] = rb.MAGIC + struct.pack('<I', CAPACITY)
    struct.pack_into('<IIHH', rom, at + 0x1C, *COMPILED, rb.VERSION)
    return rom


@unittest.skipUnless(ENGINE, 'set ENGINE_DIR to a pinned engine checkout')
class RegionBlockTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.base = os.path.join(self.tmp.name, 'base.gba')
        open(self.base, 'wb').write(fakeRom())

    def tearDown(self):
        self.tmp.cleanup()

    def write(self, maps):
        out = os.path.join(self.tmp.name, 'out.gba')
        return rb.writeRom(self.base, out, maps, ENGINE), open(out, 'rb').read()

    def testRoute101RoundTrip(self):
        info, rom = self.write([ROUTE101])
        at = info['blockOffset']
        self.assertEqual(at, 0x1000)
        version, count = struct.unpack_from('<HH', rom, at + 12)
        self.assertEqual((version, count), (rb.VERSION, 1))
        lid, w, h, bw, bh, p, s, blockOff, borderOff, frlg = struct.unpack_from('<HHHBBHHIIB3x', rom, at + rb.HEADER_SIZE)
        self.assertEqual((lid, w, h, bw, bh, frlg), (17, 20, 20, 0, 0, 0))  # LAYOUT_ROUTE101
        names = rb.tilesetNames(ENGINE)
        self.assertEqual((names[p], names[s]), ('gTileset_General', 'gTileset_Petalburg'))
        pkg = mf.readJson(ROUTE101)
        self.assertEqual(mf.decodeBlocks(rom[at + blockOff:at + blockOff + 800], 20, 20), pkg['blocks'])
        self.assertEqual(mf.decodeBlocks(rom[at + borderOff:at + borderOff + 8], 2, 2), pkg['border'])
        self.assertEqual(blockOff % 4, 0)
        self.assertEqual(borderOff % 4, 0)

    def testOnlyTheBlockChanges(self):
        before = open(self.base, 'rb').read()
        info, rom = self.write([ROUTE101])
        end = info['blockOffset'] + info['capacity']
        self.assertEqual(rom[:info['blockOffset']], before[:info['blockOffset']])
        self.assertEqual(rom[end:], before[end:])

    def testEmptyBlockStaysEmpty(self):
        info, rom = self.write([])
        self.assertEqual(info['changedBytes'], 0)

    def testRefusals(self):
        pkg = mf.readJson(ROUTE101)
        cases = {
            'unknown layout': ('layout', 'id', 'LAYOUT_NOWHERE'),
            'FRLG tileset in an Emerald build': ('layout', 'secondary_tileset', 'gTileset_BerryForest'),
            'too big': ('layout', 'width', 600),
        }
        for name, (a, b, value) in cases.items():
            with self.subTest(name):
                bad = copy.deepcopy(pkg)
                bad[a][b] = value
                if b == 'id':
                    bad['map']['layout'] = value
                path = os.path.join(self.tmp.name, 'bad.json')
                json.dump(bad, open(path, 'w'))
                with self.assertRaises(rb.RegionBlockError):
                    self.write([path])
        with self.assertRaises(rb.RegionBlockError):
            self.write([ROUTE101, ROUTE101])

    def testOtherFormatRefused(self):
        rom = fakeRom()
        struct.pack_into('<H', rom, 0x1000 + 0x26, rb.VERSION - 1)
        open(self.base, 'wb').write(rom)
        with self.assertRaises(rb.RegionBlockError):
            self.write([ROUTE101])

    def testNoBlock(self):
        open(self.base, 'wb').write(b'\xff' * 0x2000)
        with self.assertRaises(rb.RegionBlockError):
            self.write([ROUTE101])


if __name__ == '__main__':
    unittest.main()
