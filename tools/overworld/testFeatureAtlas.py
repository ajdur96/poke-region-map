"""Tests for the O5 Feature Atlas. Unit tests run anywhere; with ENGINE_DIR set, the committed
overworld/featureCandidates.json and overworld/featureAtlas.json must equal fresh builds from the pinned engine.

Usage: python3 -m unittest -v tools/overworld/testFeatureAtlas.py
"""
import json
import os
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import buildFeatureAtlas as fa  # noqa: E402

OW = os.path.join(HERE, '..', '..', 'overworld')
ATLAS = os.path.join(OW, 'featureAtlas.json')


def tinyKb(east=(), south=(), cells=None):
    return fa.Kb({'adjacency': {'general': {'east': [[a, b, 1] for a, b in east], 'south': [[a, b, 1] for a, b in south]}},
                  'cells': {'general': cells or {}}})


def tinyRoute(ids, w, cl):
    h = len(ids) // w
    return {'route': 'R', 'sec': 'petalburg', 'w': w, 'h': h, 'cl': cl, 'ids': ids,
            'cells': [(i, 0, 3) for i in ids]}


class ValidatorTests(unittest.TestCase):
    def stamp(self):
        # 2x1 stamp (10 11) in the middle of a 4x1 strip 1 10 11 2
        return {'kind': 'boulder', 'w': 4, 'h': 1, 'cells': ['.', [10, 0, 3], [11, 0, 3], '.'],
                'sources': [{'route': 'R', 'x': 0, 'y': 0}]}

    def testValidStamp(self):
        kb = tinyKb(east=[(1, 10), (10, 11), (11, 2)], south=[(5, 10), (10, 5), (5, 11), (11, 5)],
                    cells={'10': [[0, 3, 1]], '11': [[0, 3, 1]]})
        probs, domains, _ = fa.validateStamp(self.stamp(), [tinyRoute([1, 10, 11, 2], 4, 'GKKG')], kb)
        self.assertEqual(probs, [])
        self.assertEqual(len(domains), 6)

    def testUnattestedInsidePairFails(self):
        kb = tinyKb(east=[(1, 10), (11, 2)], south=[(5, 10), (10, 5), (5, 11), (11, 5)],
                    cells={'10': [[0, 3, 1]], '11': [[0, 3, 1]]})
        probs, _, _ = fa.validateStamp(self.stamp(), [tinyRoute([1, 10, 11, 2], 4, 'GKKG')], kb)
        self.assertTrue(any('not attested' in p for p in probs))

    def testWrongElevationFails(self):
        kb = tinyKb(east=[(1, 10), (10, 11), (11, 2)], south=[(5, 10), (10, 5), (5, 11), (11, 5)],
                    cells={'10': [[0, 4, 1]], '11': [[0, 3, 1]]})
        probs, _, _ = fa.validateStamp(self.stamp(), [tinyRoute([1, 10, 11, 2], 4, 'GKKG')], kb)
        self.assertTrue(any('never has collision' in p for p in probs))

    def testDriftedSourceFails(self):
        kb = tinyKb(east=[(1, 10), (10, 11), (11, 2), (10, 12), (12, 2)], south=[(5, 10), (10, 5), (5, 11), (11, 5)],
                    cells={'10': [[0, 3, 1]], '11': [[0, 3, 1]]})
        probs, _, _ = fa.validateStamp(self.stamp(), [tinyRoute([1, 10, 12, 2], 4, 'GKKG')], kb)
        self.assertTrue(any('differs' in p for p in probs))


class AtlasTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.atlas = json.load(open(ATLAS))

    def testPicks(self):
        self.assertEqual([f['id'] for f in self.atlas['features']], [p[0] for p in fa.PICKS])
        self.assertEqual(len(self.atlas['features']), 31)

    def testEveryHardStampValidated(self):
        stamps = [f for f in self.atlas['features'] if f['type'] == 'hardStamp']
        self.assertEqual(len(stamps), 22)
        for f in stamps:
            self.assertTrue(f['validated'], f['id'])
            self.assertTrue(all(d['allowed'] > 0 for d in f['borderDomains']), f['id'])

    def testRecordsWhatTheArchitectureAsks(self):
        need = {'hardStamp': {'footprint', 'surrounds', 'ports', 'cells', 'sources', 'secondaries'},
                'softTemplate': {'classes', 'cells', 'sources', 'secondaries'}}
        for f in self.atlas['features']:
            self.assertFalse(need[f['type']] - set(f), f['id'])
            self.assertEqual(len(f['cells']), f['w']*f['h'], f['id'])

    def testStairsHaveWalkablePorts(self):
        for f in self.atlas['features']:
            if f['kind'] == 'stairs':
                sides = {p['side'] for p in f['ports'] if p['walkable']}
                self.assertEqual(sides, {'north', 'south'}, f['id'])


@unittest.skipUnless(os.environ.get('ENGINE_DIR'), 'set ENGINE_DIR to check freshness')
class FreshnessTests(unittest.TestCase):
    def testCandidatesAndAtlasAreFresh(self):
        import mineFeatureCandidates as mine
        engine = os.environ['ENGINE_DIR']
        with tempfile.TemporaryDirectory() as tmp:
            cand = os.path.join(tmp, 'c.json')
            mine.main(engine, cand, None)
            self.assertEqual(json.load(open(cand)), json.load(open(os.path.join(OW, 'featureCandidates.json'))))
            atlas = os.path.join(tmp, 'a.json')
            fa.main(engine, atlas, None)
            self.assertEqual(json.load(open(atlas)), json.load(open(ATLAS)))


if __name__ == '__main__':
    unittest.main()
