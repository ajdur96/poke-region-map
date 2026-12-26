"""How a region's maps are spread over map groups (tools/export/solvedRegion.py). No engine needed.

    python3 tools/export/testSolvedRegion.py
"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import solvedRegion


class TestGroups(unittest.TestCase):
    def spread(self, entered, seen):
        maps = [f'in{k}' for k in range(entered)] + [f'seen{k}' for k in range(seen)]
        out = solvedRegion.inGroups('g', maps[:entered], maps[entered:])
        self.assertEqual([m for m, _ in out if m.startswith('in')] + [m for m, _ in out if m.startswith('seen')], maps)
        groups = {}
        for m, g in out:
            groups.setdefault(g, []).append(m)
        for members in groups.values():
            self.assertLessEqual(len(members), 255)
            # the save keeps a map's number in a signed byte, and 0x7F is MAP_DYNAMIC's
            self.assertTrue(all(n < 127 for n, m in enumerate(members) if m.startswith('in')))
        return {g: len(m) for g, m in groups.items()}

    def testOneGroup(self):
        self.assertEqual(self.spread(123, 132), {'g': 255})
        self.assertEqual(self.spread(9, 0), {'g': 9})

    def testMore(self):
        self.assertEqual(self.spread(138, 142), {'g': 127, 'g2': 153})
        self.assertEqual(self.spread(127, 129), {'g': 255, 'g2': 1})
        self.assertEqual(self.spread(130, 600), {'g': 127, 'g2': 255, 'g3': 255, 'g4': 93})
        self.assertEqual(self.spread(0, 0), {})


if __name__ == '__main__':
    unittest.main()
