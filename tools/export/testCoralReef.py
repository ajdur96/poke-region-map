"""The coral reef's tileset (engine/coralReef/buildReef.py): three layers into two, and the list of its metatiles.

    python -m unittest tools/export/testCoralReef.py       (needs Pillow; downloads the art unless it is there already)
"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(REPO, 'engine', 'coralReef'))
try:
    import buildReef as reef
except ImportError:
    reef = None

SHOWN = {0: (1, 2), 1: (0, 1), 2: (0, 2)}          # METATILE_LAYER_TYPE: which layers its two halves are drawn on


def layers(entries, on, tiles):
    """What each of the three layers shows: 16 rows of 16 (palette, colour), None where it is see-through."""
    out = [[[None]*16 for _ in range(16)] for _ in range(3)]
    for half, layer in enumerate(on):
        for q, e in enumerate(entries[4*half:4*half + 4]):
            t = (e & 0x3ff) - reef.NUM_PRIMARY
            for y in range(8):
                for x in range(8):
                    v = tiles[t][7 - y if e & 0x800 else y][7 - x if e & 0x400 else x] if t >= 0 else 0
                    if v:
                        out[layer][q//2*8 + y][q % 2*8 + x] = e >> 12, v
    return out


@unittest.skipUnless(reef, 'needs Pillow')
class CoralReefTest(unittest.TestCase):
    def testNoMetatileLosesAPixel(self):
        folder = reef.source()
        tiles, theirs = reef.readTiles(os.path.join(folder, 'tiles.png')), reef.threeLayers(folder)
        for m in reef.readSpec()['metatiles']:
            two, layerType = reef.twoLayers(theirs[m['from']], tiles, m['name'])
            self.assertEqual(layers(two, SHOWN[layerType], tiles), layers(theirs[m['from']], (0, 1, 2), tiles), m['name'])

    def testRefusesThreeLayers(self):
        full = [[[1]*8]*8]
        with self.assertRaises(reef.ReefError):
            reef.twoLayers([reef.NUM_PRIMARY]*12, full, 'Test')

    def testOnlyWhatStandsHighBlocks(self):
        by = {m['name']: m for m in reef.readSpec()['metatiles']}
        self.assertEqual({n for n in ('sand', 'seaweed', 'light', 'cave mouth', 'red starfish 0 0', 'kelp 0 0') if by[n]['collision']}, set())
        self.assertEqual({n for n in ('rock', 'wall S', 'boulder 0 0', 'kelp 1 0', 'red coral, large 1 1') if not by[n]['collision']}, set())
        # a diver comes up on the light ground and nowhere else
        self.assertEqual([n for n, m in by.items() if not m['collision'] and 'NO_SURFACING' not in m['behaviour']], ['light', 'cave mouth'])

    def testApprovedPairsAreTheRules(self):
        with open(os.path.join(REPO, 'overworld', 'approvedPairs.json'), encoding='utf-8') as f:
            approved = next(s for s in json.load(f)['sets'] if s['id'] == 'coral-reef')
        with open(os.path.join(REPO, 'overworld', 'solver', 'rules-cave.json'), encoding='utf-8') as f:
            rules = json.load(f)['reef']
        self.assertEqual([approved[d] for d in ('east', 'south')], [rules[d] for d in ('east', 'south')])

    def testArtistsAreCredited(self):
        with open(os.path.join(REPO, 'NOTICE'), encoding='utf-8') as f:
            notice = f.read().split('Coral reef:')[1]
        self.assertEqual([a for a in ('Ekat', 'Vurtax', 'Heartlessdragoon') if a not in notice], [])


if __name__ == '__main__':
    unittest.main()
