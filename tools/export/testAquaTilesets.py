"""The tilesets from Team Aqua's Asset Repo (engine/aquaTileset.py): three layers into two, and the lists of their metatiles.

    python -m unittest tools/export/testAquaTilesets.py       (needs Pillow; downloads the art unless it is there already)
"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(REPO, 'engine'))
try:
    import aquaTileset as aqua
except ImportError:
    aqua = None

SETS = ('coralReef', 'brickSewer')
SHOWN = {0: (1, 2), 1: (0, 1), 2: (0, 2)}          # METATILE_LAYER_TYPE: which layers its two halves are drawn on


def layers(entries, on, tiles):
    """What each of the three layers shows: 16 rows of 16 (palette, colour), None where it is see-through."""
    out = [[[None]*16 for _ in range(16)] for _ in range(3)]
    for half, layer in enumerate(on):
        for q, e in enumerate(entries[4*half:4*half + 4]):
            t = (e & 0x3ff) - aqua.NUM_PRIMARY
            for y in range(8):
                for x in range(8):
                    v = tiles[t][7 - y if e & 0x800 else y][7 - x if e & 0x400 else x] if t >= 0 else 0
                    if v:
                        out[layer][q//2*8 + y][q % 2*8 + x] = e >> 12, v
    return out


@unittest.skipUnless(aqua, 'needs Pillow')
class AquaTilesetsTest(unittest.TestCase):
    def testNoMetatileLosesAPixel(self):
        for name in SETS:
            spec = aqua.readSpec(name)
            folder = aqua.source(spec)
            tiles, theirs = aqua.readTiles(os.path.join(folder, 'tiles.png')), aqua.threeLayers(folder)
            for m in spec['metatiles']:
                if 'from' in m:
                    two, layerType = aqua.twoLayers(theirs[m['from']], tiles, m['name'])
                    self.assertEqual(layers(two, SHOWN[layerType], tiles), layers(theirs[m['from']], (0, 1, 2), tiles), m['name'])

    def testAMetatileOfOurOwnIsDrawnAsListed(self):
        tiles = [[[0]*8]*8]
        rows = ['%016x' % (k*0x0123456789abcdef % 16**16) for k in range(16)]
        entries = aqua.ownTiles({'palette': 7, 'rows': rows}, tiles)
        shown = layers(entries + [0]*4, (0, 1), tiles)[0]
        self.assertEqual([''.join('0' if v is None else '%x' % v[1] for v in row) for row in shown], rows)
        self.assertEqual({v[0] for row in shown for v in row if v}, {7})

    def testRefusesThreeLayers(self):
        full = [[[1]*8]*8]
        with self.assertRaises(aqua.AquaError):
            aqua.twoLayers([aqua.NUM_PRIMARY]*12, full, 'Test')

    def testOnlyWhatStandsHighBlocksOnAReef(self):
        by = {m['name']: m for m in aqua.readSpec('coralReef')['metatiles']}
        self.assertEqual({n for n in ('sand', 'seaweed', 'light', 'cave mouth', 'red starfish 0 0', 'kelp 0 0') if by[n]['collision']}, set())
        self.assertEqual({n for n in ('rock', 'wall S', 'boulder 0 0', 'kelp 1 0', 'red coral, large 1 1') if not by[n]['collision']}, set())
        # a diver comes up on the light ground and nowhere else
        self.assertEqual([n for n, m in by.items() if not m['collision'] and 'NO_SURFACING' not in m['behaviour']], ['light', 'cave mouth'])

    def testApprovedPairsAreTheRules(self):
        with open(os.path.join(REPO, 'overworld', 'approvedPairs.json'), encoding='utf-8') as f:
            approved = {s['id']: s for s in json.load(f)['sets']}
        with open(os.path.join(REPO, 'overworld', 'solver', 'rules-cave.json'), encoding='utf-8') as f:
            rules = json.load(f)['reef']
        sys.path.insert(0, os.path.join(REPO, 'tools', 'overworld'))
        import buildCaveRules
        for name, pairs in (('coral-reef', rules), ('brick-sewer', buildCaveRules.brickPairs())):
            self.assertEqual([approved[name][d] for d in ('east', 'south')], [pairs[d] for d in ('east', 'south')], name)

    def testArtistsAreCredited(self):
        with open(os.path.join(REPO, 'NOTICE'), encoding='utf-8') as f:
            reef, sewer = f.read().split('Coral reef:')[1].split('Brick sewer:')
        self.assertEqual([a for a in ('Ekat', 'Vurtax', 'Heartlessdragoon') if a not in reef], [])
        self.assertEqual([a for a in ('Magiscarf', 'Kyle Dove', 'Kane89', 'Aveontrainer', 'Rahtak') if a not in sewer], [])


if __name__ == '__main__':
    unittest.main()
