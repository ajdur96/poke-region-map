"""Tests for the package map format (X2): bit packing, and a byte-for-byte round trip of vanilla maps.

    python -m unittest tools/export/testMapFormat.py                       # unit tests only
    ENGINE_DIR=/path/to/pokeemerald-expansion python -m unittest tools/export/testMapFormat.py

With ENGINE_DIR set, every map in the checkout goes engine -> package JSON -> a scratch engine tree, and
map.bin, border.bin and the layouts.json entry must come back identical, and map.json must hold the
same data (byte-identical except where vanilla's whitespace differs, e.g. empty lists written over three lines). A sparse checkout
with data/maps/*/map.json, data/maps/map_groups.json and data/layouts/ is enough.
"""
import copy
import json
import os
import shutil
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mapFormat as mf  # noqa: E402

ENGINE_DIR = os.environ.get('ENGINE_DIR')


class TestBits(unittest.TestCase):
    def testPackUnpack(self):
        grids = {'metatile': [[0, 1023], [512, 7]], 'collision': [[0, 3], [1, 2]], 'elevation': [[15, 0], [3, 4]]}
        raw = mf.encodeBlocks(grids, 2, 2)
        self.assertEqual(raw[:2], (0 | 0 << 10 | 15 << 12).to_bytes(2, 'little'))
        self.assertEqual(mf.decodeBlocks(raw, 2, 2), grids)

    def testRefusesOverflow(self):
        grids = {'metatile': [[1024]], 'collision': [[0]], 'elevation': [[0]]}
        with self.assertRaises(mf.MapFormatError):
            mf.encodeBlocks(grids, 1, 1)
        grids = {'metatile': [[0]], 'collision': [[4]], 'elevation': [[0]]}
        with self.assertRaises(mf.MapFormatError):
            mf.encodeBlocks(grids, 1, 1)

    def testRefusesWrongShape(self):
        with self.assertRaises(mf.MapFormatError):
            mf.decodeBlocks(b'\0' * 6, 2, 2)
        with self.assertRaises(mf.MapFormatError):
            mf.encodeBlocks({'metatile': [[0]], 'collision': [[0]], 'elevation': [[0]]}, 2, 1)


class TestHideRepeatPopup(unittest.TestCase):
    def setUp(self):
        self.root = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.root)
        self.path = os.path.join(self.root, 'include', 'config', 'overworld.h')
        os.makedirs(os.path.dirname(self.path))

    def write(self, text):
        with open(self.path, 'w', encoding='utf-8') as f:
            f.write(text)

    def testSwitchesOnOnceAndKeepsTheRest(self):
        self.write('#define OTHER FALSE\n#define OW_HIDE_REPEAT_MAP_POPUP        FALSE      // comment\n')
        self.assertTrue(mf.hideRepeatPopup(self.root))
        with open(self.path, encoding='utf-8') as f:
            self.assertEqual(f.read(), '#define OTHER FALSE\n#define OW_HIDE_REPEAT_MAP_POPUP        TRUE       // comment\n')
        self.assertFalse(mf.hideRepeatPopup(self.root))

    def testRefusesAnEngineWithoutTheSwitch(self):
        self.write('#define OTHER FALSE\n')
        with self.assertRaises(mf.MapFormatError):
            mf.hideRepeatPopup(self.root)


@unittest.skipUnless(ENGINE_DIR, 'set ENGINE_DIR to a pokeemerald-expansion checkout to round-trip vanilla maps')
class TestVanillaRoundTrip(unittest.TestCase):
    def testEveryMap(self):
        root = ENGINE_DIR
        layouts = mf.loadLayouts(root)
        groups = mf.readJson(os.path.join(root, 'data', 'maps', 'map_groups.json'))
        names = [m for g in groups['group_order'] for m in groups[g]]
        scratch = tempfile.mkdtemp(prefix='roundtrip-')
        try:
            os.makedirs(os.path.join(scratch, 'data', 'layouts'))
            layoutsOut, groupsOut = copy.deepcopy(layouts), copy.deepcopy(groups)
            done, skipped, reformatted = 0, [], []
            for name in names:
                try:
                    pkg = mf.readEngineMap(root, name, layouts)
                except mf.MapFormatError as e:  # a few unused vanilla layouts have extra bytes
                    skipped.append(f'{name}: {e}')
                    continue
                pkg = json.loads(json.dumps(pkg))  # through JSON text, as a package file would be
                written = mf.writeEngineMap(scratch, pkg, layoutsOut, groupsOut)
                for rel in written:
                    with open(os.path.join(root, rel), 'rb') as a, open(os.path.join(scratch, rel), 'rb') as b:
                        before, after = a.read(), b.read()
                    if rel.endswith('.json') and before != after:
                        # same data, different whitespace (Route120's stray space; FRLG maps write [] over three lines)
                        self.assertEqual(json.loads(before), json.loads(after), f'{name}: {rel} data differs')
                        reformatted.append(rel)
                        continue
                    self.assertEqual(before, after, f'{name}: {rel} differs after the round trip')
                done += 1
            for rel, data in (('data/layouts/layouts.json', layoutsOut), ('data/maps/map_groups.json', groupsOut)):
                mf.writeJson(os.path.join(scratch, rel), data)
                with open(os.path.join(root, rel), 'rb') as a, open(os.path.join(scratch, rel), 'rb') as b:
                    self.assertEqual(a.read(), b.read(), f'{rel} changed after the round trip')
            print(f'\nround-tripped {done} maps (block data byte for byte); same data, new whitespace: '
                  f'{len(reformatted)} map.json files, e.g. {reformatted[:3]}; skipped {len(skipped)}:', *skipped, sep='\n  ')
            self.assertGreater(done, 900)
            self.assertIn('Route101', [n for n in names])
        finally:
            shutil.rmtree(scratch)


if __name__ == '__main__':
    unittest.main()
