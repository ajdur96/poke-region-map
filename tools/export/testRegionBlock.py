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
TILESETS_AT = 0x100


def fakeRom(at=0x1000, size=0x20000):
    rom = bytearray(b'\xff' * size)
    rom[at:at + CAPACITY] = bytes(CAPACITY)
    rom[at:at + 12] = rb.MAGIC + struct.pack('<I', CAPACITY)
    # gMapGroups and gTrainers stay empty here; testRegionEvents.py has some. Tileset i is at 0x08300000 + i.
    count = len(rb.tilesetNames(ENGINE))
    struct.pack_into('<IIIHHH', rom, at + 0x20, 0, 0, rb.ROM_BASE + TILESETS_AT, 0, count, rb.VERSION)
    struct.pack_into(f'<{count}I', rom, TILESETS_AT, *(0x08300000 + i for i in range(count)))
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
        table = at + struct.unpack_from('<I', rom, at + 0x14)[0]
        layoutId, layout = struct.unpack_from('<H2xI', rom, table)
        w, h, border, blocks, primary, secondary, frlg, bw, bh = struct.unpack_from('<iiIIIIBBB', rom, layout - rb.ROM_BASE)
        self.assertEqual((layoutId, w, h, bw, bh, frlg), (17, 20, 20, 0, 0, 0))  # LAYOUT_ROUTE101
        names = rb.tilesetNames(ENGINE)
        self.assertEqual((names[primary - 0x08300000], names[secondary - 0x08300000]), ('gTileset_General', 'gTileset_Petalburg'))
        pkg = mf.readJson(ROUTE101)
        blocks, border = blocks - rb.ROM_BASE, border - rb.ROM_BASE
        self.assertEqual(mf.decodeBlocks(rom[blocks:blocks + 800], 20, 20), pkg['blocks'])
        self.assertEqual(mf.decodeBlocks(rom[border:border + 8], 2, 2), pkg['border'])
        self.assertEqual((blocks % 4, border % 4, layout % 4), (0, 0, 0))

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
        struct.pack_into('<H', rom, 0x1000 + 0x30, rb.VERSION - 1)
        open(self.base, 'wb').write(rom)
        with self.assertRaises(rb.RegionBlockError):
            self.write([ROUTE101])

    def testAnotherCheckoutRefused(self):
        rom = fakeRom()
        struct.pack_into('<H', rom, 0x1000 + 0x2E, 3)  # tilesets in the ROM
        open(self.base, 'wb').write(rom)
        with self.assertRaises(rb.RegionBlockError):
            self.write([ROUTE101])

    def testNoBlock(self):
        open(self.base, 'wb').write(b'\xff' * 0x2000)
        with self.assertRaises(rb.RegionBlockError):
            self.write([ROUTE101])


if __name__ == '__main__':
    unittest.main()
