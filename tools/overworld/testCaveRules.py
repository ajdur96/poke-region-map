"""python3 -m unittest tools/overworld/testCaveRules.py (standard library only)"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import buildCaveRules as rules  # noqa: E402


class CaveRules(unittest.TestCase):
    def testCommittedFileIsFresh(self):
        with open(os.path.join(rules.OVERWORLD, 'metatileKb.json'), encoding='utf-8') as f:
            kb = json.load(f)
        with open(os.path.join(rules.OVERWORLD, 'solver', 'rules-cave.json'), encoding='utf-8') as f:
            self.assertEqual(json.load(f), json.loads(json.dumps(rules.build(kb))))


if __name__ == '__main__':
    unittest.main()
