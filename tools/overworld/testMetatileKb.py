"""Tests for the O4 metatile knowledge base. Unit tests run anywhere; with ENGINE_DIR set, the committed
overworld/metatileKb.json must equal a fresh extraction from the pinned engine.

Usage: python3 -m unittest -v tools/overworld/testMetatileKb.py
"""
import collections
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import buildMetatileKb as kbMod  # noqa: E402
import edgeSets  # noqa: E402

KB_PATH = os.path.join(HERE, '..', '..', 'overworld', 'metatileKb.json')


def pairs(east=(), south=()):
    return {'east': collections.Counter(dict(east)), 'south': collections.Counter(dict(south))}


class PieceTests(unittest.TestCase):
    def testTwoByTwoPiece(self):
        p = pairs(east={(600, 601): 5, (602, 603): 5}, south={(600, 602): 5, (601, 603): 5})
        self.assertEqual(kbMod.piecesFrom(p, needSecondary=True),
                         [[[600, 0, 0], [601, 1, 0], [602, 0, 1], [603, 1, 1]]])

    def testTooRareIsNoPiece(self):
        p = pairs(south={(600, 602): kbMod.PIECE_MIN_SEEN - 1})
        self.assertEqual(kbMod.piecesFrom(p, needSecondary=True), [])

    def testSharedPartnerBreaksLink(self):
        # 602 sits under 600 and under 601, so neither link is forced
        p = pairs(south={(600, 602): 5, (601, 602): 5})
        self.assertEqual(kbMod.piecesFrom(p, needSecondary=True), [])

    def testGeneralOnlyPieceNeedsGeneralContext(self):
        p = pairs(south={(10, 18): 5})
        self.assertEqual(kbMod.piecesFrom(p, needSecondary=True), [])
        self.assertEqual(kbMod.piecesFrom(p, needSecondary=False), [[[10, 0, 0], [18, 0, 1]]])

    def testContext(self):
        self.assertEqual(kbMod.context(1, 511, 'rustboro'), 'general')
        self.assertEqual(kbMod.context(1, 512, 'rustboro'), 'rustboro')


def tile(i, corners, sides, contradictory=False, step=0.0):
    return {'tile': i, 'corners': corners, 'sides': sides, 'contradictory': contradictory, 'stepShare': step, 'seen': 9}


class SchemeTests(unittest.TestCase):
    def testCornerFixedIsSixteen(self):
        tiles = [tile(1, 'AAAB', 'AABB'), tile(2, 'AABB', 'ABBB'), tile(3, 'AABA', 'ABAB'), tile(4, 'BBAA', 'BBBA')]
        self.assertEqual(edgeSets.nameScheme(tiles)[0], '16-tile')

    def testSameCornersDifferentSidesIsFortySeven(self):
        tiles = [tile(1, 'AAAB', 'AABB'), tile(2, 'AAAB', 'AAAB'), tile(3, 'AABA', 'ABAB'), tile(4, 'BBAA', 'BBBA')]
        self.assertEqual(edgeSets.nameScheme(tiles)[0], '47-tile')

    def testHeightStepIsRuleBased(self):
        tiles = [tile(i, c, 'AABB', step=0.9) for i, c in enumerate(['AAAB', 'AABB', 'AABA', 'BBAA'])]
        self.assertEqual(edgeSets.nameScheme(tiles)[0], 'rule-based')

    def testDecorationsAreExtrasNotCore(self):
        tiles = [tile(1, 'AAAB', 'AABB'), tile(2, 'A.AB', 'A..B'), tile(3, 'AAAA', 'AAAA'), tile(4, 'AABB', 'ABBB', True)]
        self.assertEqual([edgeSets.isCore(t) for t in tiles], [True, False, False, False])
        self.assertEqual(edgeSets.nameScheme(tiles)[0], 'rule-based')

    def testPeriodicFillFound(self):
        ids = [[468, 469][x % 2] if y % 2 == 0 else [476, 477][x % 2] for y in range(6) for x in range(6)]
        m = {'w': 6, 'h': 6, 'ids': ids, 'secondary': 'petalburg'}
        blocks = {b for _, _, b in edgeSets.periodicBlocks(m)}
        self.assertEqual(blocks, {(468, 469, 476, 477)})


@unittest.skipUnless(os.environ.get('ENGINE_DIR'), 'set ENGINE_DIR to a pinned engine checkout')
class EngineTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fresh = json.loads(json.dumps(kbMod.buildKb(os.environ['ENGINE_DIR'])))
        cls.committed = json.load(open(KB_PATH))

    def testCommittedKbIsFresh(self):
        self.assertEqual(self.fresh, self.committed, 'rerun tools/overworld/buildMetatileKb.py and commit the result')

    def testEveryPairIdExistsInItsTilesets(self):
        tilesets = self.fresh['tilesets']
        for ctx, dirs in self.fresh['adjacency'].items():
            for d in ('east', 'south'):
                for a, b, n in dirs[d]:
                    for i in (a, b):
                        if i < kbMod.NUM_PRIMARY:
                            self.assertLess(i, len(tilesets['general']), (ctx, i))
                        elif ctx in tilesets:
                            self.assertLess(i - kbMod.NUM_PRIMARY, len(tilesets[ctx]), (ctx, i))

    def testSandPathIsSixteenTile(self):
        sets = {(s['context'], str(s['fills'])): s for s in self.fresh['edgeSets']['sets']}
        self.assertEqual(sets[('general', '[1, 289]')]['scheme'], '16-tile')

    def testRoute101Pairing(self):
        maps = {e['map'] for e in self.fresh['pairings']['petalburg']}
        self.assertIn('MAP_ROUTE101', maps)


if __name__ == '__main__':
    unittest.main()
