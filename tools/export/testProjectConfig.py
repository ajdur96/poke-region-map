"""The project's engine settings (C1): engine/projectConfig/config.json, set by engine/enginePatches.py.

    python -m unittest tools/export/testProjectConfig.py
    ENGINE_DIR=/path/to/pokeemerald-expansion python -m unittest tools/export/testProjectConfig.py

With ENGINE_DIR set (include/config/ is enough), the settings are also applied to a copy of the real headers.
"""
import json
import os
import re
import shutil
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(HERE)), 'engine'))
import enginePatches as ep  # noqa: E402

ENGINE_DIR = os.environ.get('ENGINE_DIR')
NAME = 'projectConfig'


def settings():
    with open(os.path.join(ep.HERE, NAME, 'config.json'), encoding='utf-8') as f:
        return {k: v for k, v in json.load(f).items() if k != 'note'}


def defines(path):
    with open(path, encoding='utf-8') as f:
        return dict(re.findall(r'^#define (\w+)[ \t]+(\w+)', f.read(), re.M))


class ProjectConfigTest(unittest.TestCase):
    def setUp(self):
        self.engine = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.engine)

    def write(self, header, lines):
        path = os.path.join(self.engine, header)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'w', encoding='utf-8') as f:
            f.write('\n'.join(lines) + '\n')
        return path

    def fakeEngine(self):
        return {h: self.write(h, ['#define OTHER 5 // stays'] + [f'#define {d}   FALSE   // note' for d in values])
                for h, values in settings().items()}

    def testSetsEverythingAndNothingElse(self):
        paths = self.fakeEngine()
        for _ in range(2):  # a second run changes nothing
            ep.setConfig(self.engine, NAME)
            for header, values in settings().items():
                self.assertEqual(defines(paths[header]), {'OTHER': '5', **values})
        with open(next(iter(paths.values())), encoding='utf-8') as f:
            self.assertIn('  // note', f.read())

    def testMissingSettingChangesNoFile(self):
        paths = self.fakeEngine()
        last = list(settings())[-1]
        self.write(last, ['#define OTHER 5'])
        with self.assertRaises(ep.EnginePatchError):
            ep.setConfig(self.engine, NAME)
        first = next(iter(settings()))
        self.assertEqual(set(defines(paths[first]).values()), {'5', 'FALSE'})

    def testMatchCallStays(self):
        """Missions are delivered by Match Call (ST-05)."""
        self.assertEqual(settings()['include/config/save.h']['FREE_MATCH_CALL'], 'FALSE')

    @unittest.skipUnless(ENGINE_DIR, 'ENGINE_DIR not set')
    def testRealHeaders(self):
        shutil.copytree(os.path.join(ENGINE_DIR, 'include', 'config'), os.path.join(self.engine, 'include', 'config'))
        ep.setConfig(self.engine, NAME)
        for header, values in settings().items():
            before, after = defines(os.path.join(ENGINE_DIR, header)), defines(os.path.join(self.engine, header))
            self.assertEqual(after, {**before, **values})
            if header.endswith('save.h'):  # every FREE_* switch the engine has is chosen, one way or the other
                self.assertEqual({d for d in before if d.startswith('FREE_')}, set(values))


if __name__ == '__main__':
    unittest.main()
