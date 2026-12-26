"""The surf sprite sheets (engine/surfMons/buildSurfSheets.py), on a made-up engine and made-up art.

    python -m unittest tools/export/testSurfSheets.py       (needs Pillow)
"""
import json
import os
import shutil
import sys
import tempfile
import unittest
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(HERE)), 'engine', 'surfMons'))
try:
    from PIL import Image
    import buildSurfSheets as bs
except ImportError:
    Image = None


def frames(size, count, down, first=1):
    """A sheet of plain boxes, each frame in a colour of its own: first, first + 1, ..."""
    im = Image.new('P', (size, size * count) if down else (size * count, size), 0)
    im.putpalette([v for i in range(16) for v in (16 * i, 16 * i, 16 * i)])
    for n in range(count):
        x, y = (0, n * size) if down else (n * size, 0)
        im.paste(first + n, (x + 8, y + 4, x + 24, y + 28))
    return im


@unittest.skipUnless(Image, 'needs Pillow')
class SurfSheetsTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp)
        self.engine = self.path('engine')
        self.write('engine/include/constants/species.h', 'SPECIES_LAPRAS = 131,\nSPECIES_WOOPER_PALDEA = 9,\nSPECIES_EEVEE = 133,\n')
        self.write('engine/src/data/pokemon/all_learnables.json', json.dumps(
            {'LAPRAS': ['MOVE_SURF'], 'WOOPER_PALDEA': ['MOVE_SURF'], 'EEVEE': ['MOVE_TACKLE']}))
        for folder in ('lapras', 'wooper/paldea', 'eevee'):
            self.write(f'engine/graphics/pokemon/{folder}/overworld_normal.pal', self.pal(0))
            self.write(f'engine/graphics/pokemon/{folder}/overworld_shiny.pal', self.pal(8))
            frames(32, 6, False).save(self.path(f'engine/graphics/pokemon/{folder}/overworld.png'))
        table = ', '.join('overworld_frame(&laprasTiles[0], 4, 4, %d)' % n for n in (1, 0, 3, 2, 5, 4))
        self.write('art/src/surf_mons.h', 'const struct SpriteFrameImage gSurfingOverworldPicTable_Lapras[] = {%s};' % table)
        os.makedirs(self.path('art/graphics/shiny'))
        frames(32, 6, True).save(self.path('art/graphics/lapras.png'))
        frames(32, 6, True).save(self.path('art/graphics/shiny/laprasShiny.png'))

    def path(self, rel):
        return os.path.join(self.tmp, rel)

    def write(self, rel, text):
        os.makedirs(os.path.dirname(self.path(rel)), exist_ok=True)
        with open(self.path(rel), 'w', encoding='utf-8') as f:
            f.write(text)

    def pal(self, add):
        return 'JASC-PAL\n0100\n16\n' + ''.join(f'{10*i + add} {10*i + add} {10*i + add}\n' for i in range(16))

    def sheet(self, name):
        with Image.open(os.path.join(self.engine, 'graphics', 'surf_mons', name + '.png')) as im:
            return im.copy()

    def testWithoutArtEveryLearnerIsMadeFromItsFollower(self):
        report = bs.build(self.engine)
        self.assertEqual((report['art'], report['follower'], report['none']), ([], ['LAPRAS', 'WOOPER_PALDEA'], []))
        im = self.sheet('wooper_paldea')
        self.assertEqual((im.width, im.height % 32), (32, 0))
        first = im.crop((0, 0, 32, 32))
        self.assertEqual(first.crop((0, bs.WATERLINE + 2, 32, 32)).getbbox(), None)      # nothing below the water
        with open(os.path.join(self.engine, 'src', 'data', 'surf_mons.h'), encoding='utf-8') as f:
            text = f.read()
        self.assertIn('{SPECIES_WOOPER_PALDEA, SURF_ANIMS_MIRRORED,', text)
        self.assertNotIn('EEVEE', text)

    def testArtFromFolderAndZipIsTheSameAndInItsOwnOrder(self):
        packed = self.path('art.zip')
        with zipfile.ZipFile(packed, 'w') as z:
            for root, _, names in os.walk(self.path('art')):
                for n in names:
                    full = os.path.join(root, n)
                    z.write(full, 'project-master/' + os.path.relpath(full, self.path('art')))
        sheets = []
        for art in (self.path('art'), packed):
            report = bs.build(self.engine, art)
            self.assertEqual((report['art'], report['follower']), (['LAPRAS'], ['WOOPER_PALDEA']))
            sheets.append(self.sheet('lapras'))
        self.assertEqual(sheets[0].tobytes(), sheets[1].tobytes())
        self.assertEqual([sheets[0].getpixel((16, 32 * n + 16)) for n in range(6)], [2, 1, 4, 3, 6, 5])

    def testWrongArtIsNamed(self):
        self.write('other/readme.txt', '')
        for art in (self.path('other'), self.path('missing.zip')):
            with self.assertRaises(bs.SurfSheetError):
                bs.build(self.engine, art)


if __name__ == '__main__':
    unittest.main()
