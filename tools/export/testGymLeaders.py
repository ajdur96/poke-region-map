"""The gym leaders' sprites (engine/gymLeaders/addGymLeaders.py): the list against the decided rosters, and the pictures it takes.

    python -m unittest tools/export/testGymLeaders.py       (needs Pillow)
"""
import os
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(REPO, 'engine', 'gymLeaders'))
try:
    from PIL import Image
    import addGymLeaders as gl
except ImportError:
    Image = None


@unittest.skipUnless(Image, 'needs Pillow')
class GymLeadersTest(unittest.TestCase):
    def picture(self, mode, colours):
        path = os.path.join(tempfile.mkdtemp(), 'leader.png')
        im = Image.new('P', (64, 64), 9)
        im.putpalette([v for i in range(256) for v in (i, 255 - i, i // 2)])
        for x in range(colours):
            im.putpixel((x, 5), x if x < 9 else x + 1)
        im.convert(mode).save(path)
        return path

    def testListIsTheDecidedRosters(self):
        with open(os.path.join(REPO, 'docs', 'decisions', 'story.md'), encoding='utf-8') as f:
            rows = f.read().split('| Habitat (HM) | Gen 1 |')[1].split('\n\n')[0].splitlines()[2:]
        rows = [row.split('|') for row in rows]
        for gen in (2, 4):
            decided = {row[gen + 1].strip().split()[-1] for row in rows}
            self.assertEqual({leader['name'] for leader in gl.loadLeaders()['leaders'] if leader['gen'] == gen}, decided)

    def testBackgroundBecomesColourZero(self):
        im = gl.readSprite(self.picture('P', 15), 'Test')
        self.assertEqual((im.getpixel((0, 0)), im.getpixel((0, 5)), im.getpixel((14, 5))), (0, 1, 15))
        self.assertEqual(im.getpalette()[:6], [9, 246, 4, 0, 255, 0])

    def testRefusesTooManyColoursAndPlainRgb(self):
        for path in (self.picture('P', 16), self.picture('RGB', 3)):
            with self.assertRaises(gl.GymLeaderError):
                gl.readSprite(path, 'Test')

    def testEveryArtistIsCredited(self):
        with open(os.path.join(REPO, 'NOTICE'), encoding='utf-8') as f:
            notice = f.read()
        artists = {leader[part].split('/')[1] for leader in gl.loadLeaders()['leaders'] for part in ('walk', 'battle')}
        self.assertEqual([a for a in artists if f'\n  {a}' not in notice], [])


if __name__ == '__main__':
    unittest.main()
