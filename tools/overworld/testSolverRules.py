"""Tests for the O6 solver rule set. Unit tests run anywhere; with ENGINE_DIR set, the committed
overworld/solver/rules-<secondary>.json files must equal a fresh build from the pinned engine.

Usage: python3 -m unittest -v tools/overworld/testSolverRules.py
"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import buildSolverRules as sr  # noqa: E402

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


@unittest.skipUnless(os.environ.get('ENGINE_DIR'), 'set ENGINE_DIR to compare with a fresh build')
class FreshnessTests(unittest.TestCase):
    def testRulesFresh(self):
        for sec in ('petalburg', 'rustboro'):
            with self.subTest(sec):
                fresh = json.loads(json.dumps(sr.build(os.environ['ENGINE_DIR'], sec)))
                self.assertEqual(fresh, json.load(open(RULES.replace('petalburg', sec))))


if __name__ == '__main__':
    unittest.main()
