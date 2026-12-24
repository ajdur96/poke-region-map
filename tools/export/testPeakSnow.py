"""The snowy colours engine/peakSnow works out from Emerald's palettes (engine/enginePatches.py)."""
import os
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(HERE)), 'engine'))
import cutTileset  # noqa: E402
import enginePatches as ep  # noqa: E402


class PeakSnowTest(unittest.TestCase):
    def testColours(self):
        grass, rock, shade, flower, sky = (115, 197, 164), (238, 213, 205), (98, 65, 82), (205, 65, 82), (115, 189, 246)
        self.assertGreater(min(ep.snowColour(grass)), 180)
        self.assertGreater(min(ep.snowColour(rock)), min(rock))
        for c in (shade, flower, sky, (255, 255, 255), (0, 0, 0)):
            self.assertEqual(ep.snowColour(c), c)

    def testPalettesAreWritten(self):
        with tempfile.TemporaryDirectory() as engine:
            own = [(k, 197, 164) for k in range(16)]
            general = os.path.join(engine, 'data', 'tilesets', 'primary', 'general')
            for k in range(16):
                ep.writePalette(os.path.join(general, 'palettes', f'{k:02d}.pal'), own)
            effects = os.path.join(engine, 'graphics', 'field_effects', 'palettes')
            ep.writePalette(os.path.join(effects, 'general_1.pal'), own)
            ep.snowPalettes(engine)
            snowy = [ep.snowColour(c) for c in own]
            self.assertEqual(cutTileset.readPalettes(general + '_snow'), [snowy]*16)
            self.assertEqual(cutTileset.readPalettes(general), [own]*16)
            with open(os.path.join(effects, 'general_1_snow.pal'), encoding='ascii') as f:
                self.assertEqual(f.read().split()[3:], [str(v) for c in snowy for v in c])


if __name__ == '__main__':
    unittest.main()
