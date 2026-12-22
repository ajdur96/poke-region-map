"""Unit tests for the Town Map part of the region block writer (X8). Needs a pinned engine checkout in $ENGINE_DIR
(the CI sparse clone is enough) for its map lists and charmap; no compiler, no ROM.

    ENGINE_DIR=... python -m unittest tools/export/testRegionTownMap.py
"""
import hashlib
import json
import os
import shutil
import struct
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import mapFormat as mf  # noqa: E402
import regionBlock as rb  # noqa: E402
import regionEvents as re_  # noqa: E402
import regionTownMap as rt  # noqa: E402
from testRegionEvents import BLOCK_AT, MANIFEST, fakeRom  # noqa: E402

ENGINE = os.environ.get('ENGINE_DIR')
TOWN_MAP = os.path.join(REPO, 'tests', 'fixtures', 'encounter-slice-package', 'townMap')
SECTIONS_AT, INFOS_AT, SECTION_COUNT, INFO_COUNT = 0x10000, 0x11000, 209, 5


def unpackLz77(rom, address):
    """The BIOS's LZ77, back references and all."""
    at = address - rb.ROM_BASE
    size = struct.unpack_from('<I', rom, at)[0]
    assert size & 0xFF == 0x10 and at % 4 == 0
    out, at, size = bytearray(), at + 4, size >> 8
    while len(out) < size:
        flags, at = rom[at], at + 1
        for bit in range(7, -1, -1):
            if len(out) >= size:
                break
            if flags >> bit & 1:
                a, b, at = rom[at], rom[at + 1], at + 2
                for _ in range((a >> 4) + 3):
                    out.append(out[-((a & 15) << 8 | b) - 1])
            else:
                out.append(rom[at])
                at += 1
    return bytes(out)


@unittest.skipUnless(ENGINE, 'set ENGINE_DIR to a pinned engine checkout')
class RegionTownMapTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        rom = bytearray(fakeRom(re_.mapNumbers(ENGINE)))
        for i in range(SECTION_COUNT):
            struct.pack_into('<BBBBI', rom, SECTIONS_AT + 8 * i, i % 28, i % 15, 1, 1, 0x08300000 + i)
        for i in range(INFO_COUNT):
            struct.pack_into('<6IH', rom, INFOS_AT + 28 * i, *(0x08400000 + 16 * i + k for k in range(6)), 64)
        struct.pack_into('<IIHH', rom, BLOCK_AT + 0x40, rb.ROM_BASE + SECTIONS_AT, rb.ROM_BASE + INFOS_AT, SECTION_COUNT, INFO_COUNT)
        cls.rom = bytes(rom)
        cls.export = mf.readJson(os.path.join(TOWN_MAP, 'region_export.json'))
        # any numbers will do, as long as they are each section's own
        ids = {s['id']: 3 * i for i, s in enumerate(cls.export['sections'])}
        cls.constants = dict(MANIFEST['constants'], **ids, MAPSEC_NONE=SECTION_COUNT)
        cls.manifest = dict(MANIFEST, constants=cls.constants, romSha1=hashlib.sha1(cls.rom).hexdigest())

    def write(self, change=None, graphics=None):
        """A ROM with the fixture's Town Map, after change(export) and graphics(folder)."""
        with tempfile.TemporaryDirectory() as tmp:
            folder = os.path.join(tmp, 'townMap')
            shutil.copytree(TOWN_MAP, folder)
            export = json.loads(json.dumps(self.export))
            if change:
                change(export)
            mf.writeJson(os.path.join(folder, 'region_export.json'), export)
            if graphics:
                graphics(os.path.join(folder, 'graphics'))
            base, out, region = (os.path.join(tmp, n) for n in ('base.gba', 'out.gba', 'region.json'))
            with open(base, 'wb') as f:
                f.write(self.rom)
            mf.writeJson(region, {'format': re_.FORMAT, 'townMap': 'townMap'})
            info = rb.writeRom(base, out, [], ENGINE, region, self.manifest)
            with open(out, 'rb') as f:
                return info, f.read()

    def testTownMap(self):
        info, rom = self.write()
        self.assertEqual(rom[BLOCK_AT + 0x40:BLOCK_AT + 0x4C], self.rom[BLOCK_AT + 0x40:BLOCK_AT + 0x4C])
        at = BLOCK_AT + struct.unpack_from('<I', rom, BLOCK_AT + 0x3C)[0]
        sections, maps, layout = (p - rb.ROM_BASE for p in struct.unpack_from('<III', rom, at))
        self.assertTrue(all(BLOCK_AT < p < BLOCK_AT + info['used'] for p in (sections, maps, layout)))

        charmap, named = re_.loadCharmap(ENGINE), {self.constants[s['id']]: s for s in self.export['sections']}
        for i in range(SECTION_COUNT):
            entry = rom[sections + 8 * i:sections + 8 * i + 8]
            if i not in named:
                self.assertEqual(entry, self.rom[SECTIONS_AT + 8 * i:SECTIONS_AT + 8 * i + 8])
                continue
            s, name = named[i], struct.unpack_from('<I', entry, 4)[0] - rb.ROM_BASE
            self.assertEqual(list(entry[:4]), [s['x'], s['y'], s['width'], s['height']])
            self.assertEqual(rom[name:rom.index(b'\xFF', name)], re_.encodeLine(s['name'], charmap, ''))
        self.assertEqual(list(rom[layout:layout + 28 * 15]), [self.constants[n] for row in self.export['layout'] for n in row])

        self.assertEqual(rom[maps + 28:maps + 28 * INFO_COUNT], self.rom[INFOS_AT + 28:INFOS_AT + 28 * INFO_COUNT])
        dexMap, dexTiles, dexPalette, townMap, tiles, palette, paletteSize = struct.unpack_from('<6IH', rom, maps)
        self.assertEqual((dexTiles, dexPalette, paletteSize, palette % 4), (tiles, palette, 96, 0))
        with open(os.path.join(TOWN_MAP, 'graphics', 'map.bin'), 'rb') as f:
            tilemap = f.read()
        self.assertEqual(unpackLz77(rom, townMap), tilemap)
        self.assertEqual([v for v, in struct.iter_unpack('<H', unpackLz77(rom, dexMap))],
                         [tilemap[64 * y + x] for y in range(32) for x in range(32)])
        width, _, pixels = rt.readIndexedPng(os.path.join(TOWN_MAP, 'graphics', 'map.png'))
        unpacked = unpackLz77(rom, tiles)
        self.assertEqual(len(unpacked), 64 * self.export['graphics']['numTiles'])
        for x, y in ((0, 0), (9, 3), (width - 1, 8), (77, 100)):
            self.assertEqual(unpacked[64 * (y // 8 * (width // 8) + x // 8) + y % 8 * 8 + x % 8], pixels[y * width + x])
        with open(os.path.join(TOWN_MAP, 'graphics', 'map.pal'), encoding='utf-8') as f:
            r, g, b = map(int, f.read().split('\n')[3 + 5].split())
        self.assertEqual(struct.unpack_from('<H', rom, palette - rb.ROM_BASE + 10)[0], r // 8 + (g // 8) * 32 + (b // 8) * 1024)

    def testWithoutTownMap(self):
        """A region without one leaves the offset 0: the engine keeps the compiled Town Map."""
        with tempfile.TemporaryDirectory() as tmp:
            base, out, region = (os.path.join(tmp, n) for n in ('base.gba', 'out.gba', 'region.json'))
            with open(base, 'wb') as f:
                f.write(self.rom)
            mf.writeJson(region, {'format': re_.FORMAT})
            rb.writeRom(base, out, [], ENGINE, region, self.manifest)
            with open(out, 'rb') as f:
                self.assertEqual(struct.unpack_from('<I', f.read(), BLOCK_AT + 0x3C)[0], 0)

    def testRefusals(self):
        def section(**values):
            return lambda export: export['sections'][0].update(values)

        def cut(folder):
            with open(os.path.join(folder, 'map.bin'), 'r+b') as f:
                f.truncate(4000)

        def shortPalette(folder):
            path = os.path.join(folder, 'map.pal')
            with open(path, encoding='utf-8') as f:
                lines = f.read().split('\n')
            with open(path, 'w', encoding='utf-8') as f:
                f.write('\n'.join(lines[:20]))
        cases = {
            'format': (lambda e: e.update(format='something/2'), None),
            'layout size': (lambda e: e['layout'].pop(), None),
            'unnamed section on the map': (lambda e: e['layout'][0].__setitem__(0, 'MAPSEC_NOWHERE'), None),
            'section twice': (lambda e: e['sections'].append(e['sections'][0]), None),
            'unknown section': (lambda e: e['sections'].append(dict(e['sections'][0], id='MAPSEC_NOWHERE')), None),
            'off the map': (section(x=28), None),
            'no size': (section(width=0), None),
            'long name': (section(name='SEVENTEEN LETTERS'), None),
            'empty name': (section(name=''), None),
            'too few tiles': (lambda e: e['graphics'].update(numTiles=100), None),
            'too many tiles': (lambda e: e['graphics'].update(numTiles=300), None),
            'tilemap size': (None, cut),
            'palette size': (None, shortPalette)}
        for name, (change, graphics) in cases.items():
            with self.subTest(name), self.assertRaises(rt.TownMapError):
                self.write(change, graphics)
        with self.subTest('letter the font lacks'), self.assertRaises(re_.RegionEventError):
            self.write(section(name='SNOW ☃'))


if __name__ == '__main__':
    unittest.main()
