"""Tests for the O6 solver rule set. Unit tests run anywhere; with ENGINE_DIR set, the committed
overworld/solver/rules-<secondary>.json files must equal a fresh build from the pinned engine.

Usage: python3 -m unittest -v tools/overworld/testSolverRules.py
"""
import json
import os
import re
import struct
import subprocess
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import addedMetatiles  # noqa: E402
import buildSolverRules as sr  # noqa: E402
import cutTileset  # noqa: E402  (addedMetatiles puts engine/ on the path)

RULES = os.path.join(HERE, '..', '..', 'overworld', 'solver', 'rules-petalburg.json')


class UnitTests(unittest.TestCase):
    def testWalkInfo(self):
        self.assertEqual(sr.walkInfo('NORMAL', 0), (True, None))
        self.assertEqual(sr.walkInfo('NORMAL', 1), (False, None))
        self.assertEqual(sr.walkInfo('TALL_GRASS', 0), (True, None))
        self.assertEqual(sr.walkInfo('JUMP_SOUTH', 0), (False, 's'))
        self.assertEqual(sr.walkInfo('JUMP_SOUTHWEST', 0), (False, None))
        self.assertEqual(sr.walkInfo('POND_WATER', 0), (False, None))
        self.assertEqual(sr.walkInfo('IMPASSABLE_EAST', 0), (False, None))

    def testCommittedShape(self):
        r = json.load(open(RULES))
        self.assertEqual(r['format'], sr.RULES_FORMAT)
        n = len(r['states'])
        for d in ('east', 'south'):
            self.assertTrue(all(0 <= a < n and 0 <= b < n for a, b, _c in r[d]))
        self.assertTrue(all(s['cls'] in sr.FREE_CLASSES for s in r['states'] if s['free']))


class CoveTests(unittest.TestCase):
    def testCovesFresh(self):
        """overworld/landmarks.json holds the coves tools/overworld/drawCoves.py draws."""
        r = subprocess.run([sys.executable, os.path.join(HERE, 'drawCoves.py'), '--check'], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)


@unittest.skipUnless(os.environ.get('ENGINE_DIR'), 'set ENGINE_DIR to compare with a fresh build')
class FreshnessTests(unittest.TestCase):
    def testAddedMetatilesUseVanillaPieces(self):
        for path in addedMetatiles.ADDED:
            with self.subTest(path):
                added = addedMetatiles.readJson(path)
                (self.checkCut if added.get('newTileset') else self.checkCopy if 'copyOf' in added else self.checkPieces)(added)

    def checkCut(self, added):
        """A tileset of our own: it fits Emerald's layout, and every tile is cut whole from what the engine carries."""
        tiles, palettes = cutTileset.cut(os.environ['ENGINE_DIR'], added)
        self.assertLessEqual(len(tiles), 512)
        self.assertLessEqual(len(palettes), 7)
        self.assertTrue(all(len(p) == 16 for p in palettes))
        self.assertTrue(all(v for t, spec in zip(tiles, added['tiles']) for p in spec.get('parts', [])
                            for i in range(64) if int(p.split(':')[5], 16) >> i & 1 for v in [t[i//8][i % 8]]), 'a part takes a see-through pixel')
        self.assertEqual([m['id'] for m in added['metatiles']], list(range(512, 512 + len(added['metatiles']))))
        for m in added['metatiles']:
            for e in m['entries']:
                if e & 0x3FF >= 512:
                    self.assertLess((e & 0x3FF) - 512, len(tiles), m['name'])
                    self.assertEqual(e >> 12, added['tiles'][(e & 0x3FF) - 512]['palette'], m['name'])

    def checkCopy(self, added):
        """Another tileset's tiles in colours of our own: whole palettes from the engine's, its own metatiles behind the other's, their tiles in the shared sheet."""
        palettes = cutTileset.recoloured(os.environ['ENGINE_DIR'], added)
        self.assertTrue(all(len(palettes[int(k)]) == 16 for k in added['palettes']))
        self.assertEqual([m['id'] for m in added['metatiles']], list(range(added['firstId'], added['firstId'] + len(added['metatiles']))))
        self.assertTrue(all(len(t) == 8 and all(len(r) == 8 for r in t) and 512 <= int(k) < 1024 for k, t in added.get('drawnTiles', {}).items()))

    def checkPieces(self, added):
        folder = os.path.join(os.environ['ENGINE_DIR'], 'data', 'tilesets')

        def table(name, size, fmt):
            out = {}
            for first, sub in ((0, 'primary/general'), (512, 'secondary/' + added['secondary']))[:1 if added.get('replaces') else 2]:
                data = open(os.path.join(folder, sub, name), 'rb').read()
                out.update({first + i: struct.unpack_from(fmt, data, i*size) for i in range(len(data)//size)})
            return out
        entries, attrs = table('metatiles.bin', 16, '<8H'), table('metatile_attributes.bin', 2, '<H')
        plain = lambda e: e & ~0xC00   # noqa: E731  (tile and palette, whichever way it is flipped)
        pieces = {plain(e) for es in entries.values() for e in es}
        if added.get('tilesFrom'):          # tiles copied from another tileset, or our own: each entry is one of them or the tileset's
            room = 512 + added['vanillaTiles'] + len(added['tiles']) + len(added.get('drawnTiles', [])) + len(added.get('turnedTiles', {}).get('tiles', []))
            self.assertLessEqual(room, 1024)
            self.assertTrue(all(len(t) == 8 and all(len(r) == 8 for r in t) for t in added.get('drawnTiles', [])))
            source = open(os.path.join(os.environ['ENGINE_DIR'], added['tilesFrom'], 'metatile_attributes.bin'), 'rb').read()
            for m in added['metatiles']:
                self.assertTrue(all((e & 0x3FF) < room for e in m['entries']), m['name'])
                likes = {attrs[m['like']][0] & 0xFF if m['like'] in attrs else None}
                if 0 <= m['like'] - 512 < len(source)//2:
                    likes.add(struct.unpack_from('<H', source, 2*(m['like'] - 512))[0] & 0xFF)
                self.assertIn(m['attributes'] & 0xFF, likes, m['name'])
            return
        # 8x8 tiles made from two of the tileset's own, in the place of ones no metatile of General or of a tileset beside it uses
        own = {t['id'] for t in added.get('tiles', [])}
        self.assertFalse(own & self.usedTiles() if own else set(), 'a metatile uses it')
        for m in added['metatiles']:
            self.assertLessEqual({plain(e) for e in m['entries'] if e & 0x3FF not in own}, pieces, m['name'])
            self.assertEqual((m['attributes'],), attrs[m['like']], m['name'])
            if added.get('replaces'):
                self.assertEqual(tuple(m['was']), entries[m['id']], m['name'])
                self.assertNotIn(m['id'], self.used(), 'a vanilla map draws it')

    def usedTiles(self):
        """Every 8x8 tile that General's metatiles use, or those of a tileset some layout sets beside it."""
        engine, out = os.environ['ENGINE_DIR'], set()
        layouts = json.load(open(os.path.join(engine, 'data', 'layouts', 'layouts.json')))['layouts']
        paths = {'data/tilesets/primary/general/metatiles.bin'}
        with open(os.path.join(engine, 'src', 'data', 'tilesets', 'headers.h')) as f:
            headers = dict(re.findall(r'const struct Tileset (gTileset_\w+)\s*=\s*\{.*?\.metatiles = gMetatiles_(\w+)', f.read(), re.S))
        with open(os.path.join(engine, 'src', 'data', 'tilesets', 'metatiles.h')) as f:
            files = dict(re.findall(r'gMetatiles_(\w+)\[\] = INCBIN_U16\("([^"]+)"', f.read()))
        paths |= {files[headers[lay['secondary_tileset']]] for lay in layouts if lay.get('primary_tileset') == 'gTileset_General' and lay['secondary_tileset'] in headers}
        for p in paths:
            data = open(os.path.join(engine, p), 'rb').read()
            out |= {v & 0x3FF for v in struct.unpack(f'<{len(data)//2}H', data)}
        return out

    def used(self):
        """Every General metatile an Emerald layout or its border draws."""
        engine, out = os.environ['ENGINE_DIR'], set()
        for lay in json.load(open(os.path.join(engine, 'data', 'layouts', 'layouts.json')))['layouts']:
            if lay.get('primary_tileset') == 'gTileset_General':
                for k in ('blockdata_filepath', 'border_filepath'):
                    data = open(os.path.join(engine, lay[k]), 'rb').read()
                    out |= {v & 0x3FF for v in struct.unpack(f'<{len(data)//2}H', data)}
        return out

    def testRulesFresh(self):
        for sec in ('petalburg', 'rustboro'):
            with self.subTest(sec):
                fresh = json.loads(json.dumps(sr.build(os.environ['ENGINE_DIR'], sec)))
                self.assertEqual(fresh, json.load(open(RULES.replace('petalburg', sec))))


if __name__ == '__main__':
    unittest.main()
