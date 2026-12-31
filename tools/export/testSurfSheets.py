"""The surf sprite sheets (engine/surfMons/buildSurfSheets.py), on a made-up engine and made-up art.

    python -m unittest tools/export/testSurfSheets.py       (needs Pillow)
"""
import json
import os
import shutil
import sys
import tempfile
import unittest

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
        self.write('engine/include/constants/species.h', 'SPECIES_LAPRAS = 131,\nSPECIES_WOOPER_PALDEA = 9,\nSPECIES_EEVEE = 133,\nSPECIES_WAILORD = 321,\n')
        self.write('engine/src/data/pokemon/all_learnables.json', json.dumps(
            {'LAPRAS': ['MOVE_SURF'], 'WOOPER_PALDEA': ['MOVE_SURF'], 'EEVEE': ['MOVE_TACKLE']}))
        for folder in ('lapras', 'wooper/paldea', 'eevee'):
            self.write(f'engine/graphics/pokemon/{folder}/overworld_normal.pal', self.pal(0))
            self.write(f'engine/graphics/pokemon/{folder}/overworld_shiny.pal', self.pal(8))
            frames(32, 6, False).save(self.path(f'engine/graphics/pokemon/{folder}/overworld.png'))
        for artist, name, first in (('Avara', 'lapras', 1), ('Various Artists (HGSS Edits)', 'lapras', 7), ('pokets', 'wailord', 1)):
            self.art(artist, name, frames(32, 6, True, first))
            self.art(artist, name + 'Shiny', frames(32, 6, True, first))

    def art(self, artist, name, im):
        path = self.path(f'art/{bs.surfArt.FOLDER}/{artist}/{name}.png')
        os.makedirs(os.path.dirname(path), exist_ok=True)
        im.save(path)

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

    def testArtComesFromTheNamedArtistAndInTheSheetsOwnOrder(self):
        report = bs.build(self.engine, self.path('art'))
        self.assertEqual((report['art'], report['follower']), (['LAPRAS', 'WAILORD'], ['WOOPER_PALDEA']))
        for name, order in (('lapras', [1, 2, 3, 4, 5, 6]), ('wailord', [2, 1, 4, 3, 6, 5])):
            im = self.sheet(name)
            self.assertEqual([im.getpixel((16, 32 * n + 16)) for n in range(6)], order)

    def shiny(self, name, normal, shiny, follower=None):
        return bs.shinyPalette(name, normal, shiny, follower)

    def testShinyColoursKeptInAnotherOrderAreFound(self):
        normal, shiny = frames(32, 6, True), frames(32, 6, True).point(lambda v: 7 - v if v else 0)
        pal = self.shiny('lapras', normal, shiny)
        self.assertEqual([pal[3*i] for i in range(7)], [0] + [16 * (7 - i) for i in range(1, 7)])

    def testWithoutAShinySheetThatFitsTheFollowersColoursAreUsed(self):
        grey = [v for i in range(16) for v in (16 * i,) * 3]
        follower = (grey[:6] + [1] * 42, [v + 5 for v in grey])
        for name, shiny in (('rhyhorn', None), ('starmie', frames(32, 6, True)), ('lapras', frames(32, 6, True))):
            pal = self.shiny(name, frames(32, 6, True), shiny, follower)
            self.assertEqual((pal[3], pal[6]), (21, 32))        # one the follower has, one it hasn't

    def testWrongArtIsNamed(self):
        self.write('other/readme.txt', '')
        for art in (self.path('other'), self.path('missing')):
            with self.assertRaises(bs.SurfSheetError):
                bs.build(self.engine, art)

    def testNoticeCreditsEveryArtistFolder(self):
        with open(os.path.join(os.path.dirname(os.path.dirname(HERE)), 'NOTICE'), encoding='utf-8') as f:
            notice = f.read()
        self.assertEqual([a for a in bs.surfArt.ARTISTS if f'\n  {a}' not in notice], [])


if __name__ == '__main__':
    unittest.main()
