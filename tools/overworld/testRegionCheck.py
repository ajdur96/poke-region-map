"""O7 checker tests: python3 -m unittest -v tools/overworld/testRegionCheck.py (standard library only).

Each checker is shown a region with one fault put in on purpose, and the shipped 3x3 must pass."""
import collections
import copy
import glob
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import porymapFlags  # noqa: E402
import regionCheck as rc  # noqa: E402

PACKAGE = os.path.join(HERE, '..', '..', 'tests', 'fixtures', 'grass3x3-package')
KB = rc.loadKb()
GRASS, TREE = (1, 0, 3), (198, 1, 0)
MIDDLE = 'MAP_GRASS3X3_1_1'


def put(maps, m, x, y, cell):
    for k, v in zip(('metatile', 'collision', 'elevation'), cell):
        maps[m]['blocks'][k][y][x] = v


class Packages(unittest.TestCase):
    def testEnginePatchesComeWithWhatTheyNeed(self):
        """A committed package lists every engine patch another one of its patches needs: a tileset that gains a need makes older packages stale."""
        root = os.path.join(HERE, '..', '..')
        for path in sorted(glob.glob(os.path.join(root, 'tests', 'fixtures', '*', 'forge_package.json'))):
            with open(path, encoding='utf-8') as f:
                patches = json.load(f).get('enginePatches', [])
            for name in patches:
                added = os.path.join(root, 'engine', name, 'metatiles.json')
                if os.path.exists(added):
                    with open(added, encoding='utf-8') as f, self.subTest(package=path, patch=name):
                        self.assertLessEqual(set(json.load(f).get('needs', [])), set(patches))


class RegionCheck(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.maps, cls.start, cls.ports, _ = rc.loadPackage(PACKAGE)

    def run_(self, change=None):
        maps = copy.deepcopy(self.maps)
        if change:
            change(maps)
        return rc.check(rc.Region(maps, KB), self.start, self.ports)

    def rules(self, report):
        return {f['rule'] for f in report['flags']}

    def testShippedRegionPasses(self):
        r = self.run_()
        self.assertTrue(r['pass'], r['counts'])
        self.assertEqual(r['treeCutsOffScreen'], 0)
        self.assertNotIn('corner shows the border, not the square there', self.rules(r))

    def testInvisibleWallIsCaught(self):
        m, x, y = self.start
        r = self.run_(lambda maps: put(maps, m, x + 1, y, (1, 1, 0)))
        self.assertIn('an invisible wall', self.rules(r))
        self.assertFalse(r['pass'])

    def testTreeHalvesMatchVanilla(self):
        """Every rule in TREE_NEEDS holds for at least 95% of vanilla's General neighbour pairs (rare tiles: all but one)."""
        seen = {d: collections.defaultdict(collections.Counter) for d in rc.STEP}
        for ctx in KB['adjacency'].values():
            for axis, ahead, behind in (('east', 'right', 'left'), ('south', 'down', 'up')):
                for a, b, n in ctx[axis]:
                    if a < rc.NUM_PRIMARY and b < rc.NUM_PRIMARY:
                        seen[ahead][a][b] += n
                        seen[behind][b][a] += n
        for d, table in rc.TREE_NEEDS.items():
            for tile, partners in table.items():
                c = seen[d][tile]
                total, ok = sum(c.values()), sum(n for b, n in c.items() if b in partners)
                self.assertGreater(total, 0, (d, tile))
                self.assertTrue(ok/total >= 0.95 or total - ok <= 1, (d, tile, ok, total))

    def testOldBorderCutsTrees(self):
        """Route 101's round-tree border, which the squares weren't solved against, cuts trees on screen."""
        def change(maps):
            for m in maps.values():
                m['border']['metatile'] = [[468, 469], [476, 477]]
        r = self.run_(change)
        self.assertIn('tree cut against the border', self.rules(r))
        self.assertIn('corner shows the border, not the square there', self.rules(r))

    def testCutInsideAndAcrossSeam(self):
        x, y = self.start[1], self.start[2]
        r = self.run_(lambda maps: put(maps, MIDDLE, x + 2, y, TREE))
        self.assertIn('tree cut inside a map', self.rules(r))
        row = next(c for m, s, c in self.ports if m == MIDDLE and s == 'up')[1][0]
        r = self.run_(lambda maps: put(maps, MIDDLE, row, 0, TREE))
        self.assertIn('tree cut across a seam', self.rules(r))
        self.assertIn('open on one side only', self.rules(r))

    def testBlockedOpening(self):
        cells = next(c for m, s, c in self.ports if m == 'MAP_GRASS3X3_2_0' and s == 'left')

        def change(maps):
            for x, y in cells:
                put(maps, 'MAP_GRASS3X3_2_0', x, y, TREE)
        r = self.run_(change)
        self.assertFalse(r['pass'])
        self.assertTrue({'map never reached', 'opening not reached'} <= self.rules(r))

    def testNoWayBack(self):
        """A one-cell pit entered over a ledge: in, and never out."""
        x, y = self.start[1], self.start[2]

        def change(maps):
            for dx, dy in ((-1, 1), (1, 1), (0, 2), (-1, 0), (1, 0)):
                put(maps, MIDDLE, x + dx, y + dy, (224, 1, 0))
            put(maps, MIDDLE, x, y, next((i, 0, 3) for i, t in enumerate(KB['tilesets']['general']) if t['behaviour'] == 'JUMP_SOUTH'))
        maps = copy.deepcopy(self.maps)
        change(maps)
        r = rc.check(rc.Region(maps, KB), (MIDDLE, x, y - 2), self.ports)
        self.assertIn('no way back out', self.rules(r))

    def testConnectionMate(self):
        def change(maps):
            c = maps[MIDDLE]['map']['connections']
            c.remove(next(e for e in c if e['direction'] == 'left'))
        self.assertIn('connection without its mate', self.rules(self.run_(change)))

    def testSignText(self):
        r = self.run_()
        f = next(f for f in r['flags'] if f['rule'] == 'sign with nothing to read')

        def change(maps):
            maps[f['map']]['map']['bg_events'].append({'type': 'sign', 'x': f['x'], 'y': f['y'], 'elevation': 0})
        n = r['counts']['polish: sign with nothing to read']
        self.assertEqual(self.run_(change)['counts'].get('polish: sign with nothing to read', 0), n - 1)

    def testPorymapScript(self):
        r = self.run_()
        text = porymapFlags.build(r, self.maps)
        self.assertEqual(text.count('"text"'), len(r['flags']))
        self.assertIn('"Grass3x3_1_1"', text)
        with self.assertRaises(ValueError):
            porymapFlags.build({'format': 'other'}, self.maps)


if __name__ == '__main__':
    unittest.main()
