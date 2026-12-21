"""Tests for the encounter installer (X3).

    python -m unittest tools/export/testEncounters.py
    ENGINE_DIR=/path/to/pokeemerald-expansion python -m unittest tools/export/testEncounters.py

The unit tests build a tiny stand-in engine tree. With ENGINE_DIR set (a sparse checkout with
src/data/wild_encounters.json, include/ and data/maps/ is enough), the encounter-slice fixture is also
installed into a copy of the real files and checked.
"""
import copy
import json
import os
import shutil
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import encounters as enc  # noqa: E402

ENGINE_DIR = os.environ.get('ENGINE_DIR')
FIXTURE = os.path.join(REPO, 'tests', 'fixtures', 'encounter-slice-package')
FIELDS = [{'type': 'land_mons', 'encounter_rates': [60, 40]},
          {'type': 'water_mons', 'encounter_rates': [100]}]


def mons(*species, lv=5):
    return [{'min_level': lv, 'max_level': lv, 'species': s} for s in species]


def table(mapConst, label, land=('SPECIES_A', 'SPECIES_B')):
    return {'map': mapConst, 'base_label': label, 'land_mons': {'encounter_rate': 20, 'mons': mons(*land)}}


class FakeEngine:
    def __init__(self, root):
        self.root = root
        os.makedirs(os.path.join(root, 'include', 'constants'))
        os.makedirs(os.path.join(root, 'include', 'config'))
        os.makedirs(os.path.join(root, 'src', 'data'))
        open(os.path.join(root, enc.SPECIES_REL), 'w').write(
            'enum Species {\n    SPECIES_NONE = 0,\n    SPECIES_A = 1,\n    SPECIES_B = 2,\n'
            '    SPECIES_C_FORM = 3,\n    SPECIES_C = SPECIES_C_FORM,\n};\n')
        open(os.path.join(root, enc.CONFIG_REL), 'w').write(
            '#define OW_TIME_OF_DAY_ENCOUNTERS       FALSE        // comment\n')
        groups = {'group_order': ['gMapGroup_A'], 'gMapGroup_A': ['Route1', 'Route2']}
        for folder, mid in (('Route1', 'MAP_ROUTE1'), ('Route2', 'MAP_ROUTE2')):
            os.makedirs(os.path.join(root, 'data', 'maps', folder))
            json.dump({'id': mid}, open(os.path.join(root, 'data', 'maps', folder, 'map.json'), 'w'))
        json.dump(groups, open(os.path.join(root, 'data', 'maps', 'map_groups.json'), 'w'))
        self.vanilla = {'wild_encounter_groups': [
            {'label': 'gWildMonHeaders', 'for_maps': True, 'fields': FIELDS,
             'encounters': [table('MAP_ROUTE1', 'gRoute1'), table('MAP_ROUTE2', 'gRoute2')]},
            {'label': 'gBattlePikeWildMonHeaders', 'for_maps': False, 'encounters': [table(None, 'gPike')]}]}
        enc.writeJson(os.path.join(root, enc.TABLES_REL), self.vanilla)

    def tables(self):
        return enc.readJson(os.path.join(self.root, enc.TABLES_REL))


class TestInstall(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.eng = FakeEngine(os.path.join(self.tmp, 'engine'))
        self.pkg = os.path.join(self.tmp, 'pkg')
        os.makedirs(self.pkg)

    def tearDown(self):
        shutil.rmtree(self.tmp)

    def forge(self, encounters, fields=FIELDS):
        enc.writeJson(os.path.join(self.pkg, 'w.json'), {'wild_encounter_groups': [
            {'label': 'gWildMonHeaders', 'for_maps': True, 'fields': fields, 'encounters': encounters}]})

    def install(self, **spec):
        return enc.install(self.eng.root, self.pkg, dict({'tables': 'w.json'}, **spec), log=lambda m: None)

    def testRemapReplacesOnlyThatMap(self):
        self.forge([table('MAP_TOWN_1', f'gTown_1_{t}') for t in enc.TIMES]
                   + [table('MAP_TOWN_2', 'gTown_2_Day')])
        out = self.install(maps={'MAP_TOWN_1': 'MAP_ROUTE1'})
        self.assertEqual(out['tablesInstalled'], 4)
        self.assertEqual(out['vanillaTablesReplaced'], 1)
        got = self.eng.tables()
        labels = [e['base_label'] for e in got['wild_encounter_groups'][0]['encounters']]
        self.assertEqual(labels, ['gRoute2'] + [f'gTown_1_{t}' for t in enc.TIMES])
        self.assertTrue(all(e['map'] == 'MAP_ROUTE1' for e in got['wild_encounter_groups'][0]['encounters'][1:]))
        self.assertEqual(got['wild_encounter_groups'][1], self.eng.vanilla['wild_encounter_groups'][1])
        cfg = open(os.path.join(self.eng.root, enc.CONFIG_REL)).read()
        self.assertIn('#define OW_TIME_OF_DAY_ENCOUNTERS       TRUE         // comment', cfg)

    def testWithoutMapsEveryMapMustExist(self):
        self.forge([table('MAP_TOWN_1', 'gTown_1_Day')])
        with self.assertRaisesRegex(enc.EncounterError, 'MAP_TOWN_1 is not in this engine'):
            self.install()
        self.forge([table('MAP_ROUTE2', 'gR2_Day')])
        self.assertEqual(self.install()['maps']['MAP_ROUTE2']['times'], {'Day': ['land_mons']})

    def testAliasSpeciesAccepted(self):
        self.forge([table('MAP_ROUTE2', 'gR2_Day', land=('SPECIES_C', 'SPECIES_C_FORM'))])
        self.install()
        self.assertEqual(enc.engineSpecies(self.eng.root)['SPECIES_C'], 3)

    def testRejects(self):
        cases = [
            ([table('MAP_ROUTE2', 'gR2_Day', land=('SPECIES_A',))], 'mons, the engine has 2 slots'),
            ([table('MAP_ROUTE2', 'gR2_Day', land=('SPECIES_A', 'SPECIES_ZZZ'))], 'SPECIES_ZZZ is not a species'),
            ([table('MAP_ROUTE2', 'gR2')], 'must end in _Morning'),
            ([table('MAP_ROUTE2', 'gR2_Day'), table('MAP_ROUTE2', 'gR2_Day')], 'used twice'),
            ([table('MAP_ROUTE1', 'gRoute2_Day')], 'stem gRoute2 is also a label'),
            ([table('MAP_ROUTE1', 'gPike_Day')], 'stem gPike is also a label'),
        ]
        for tables, msg in cases:
            self.forge(tables)
            with self.subTest(msg=msg), self.assertRaisesRegex(enc.EncounterError, msg):
                self.install()
        bad = copy.deepcopy(table('MAP_ROUTE2', 'gR2_Day'))
        bad['land_mons']['mons'][0]['max_level'] = 101
        self.forge([bad])
        with self.assertRaisesRegex(enc.EncounterError, 'levels'):
            self.install()
        self.forge([table('MAP_ROUTE2', 'gR2_Day')], fields=FIELDS[:1])
        with self.assertRaisesRegex(enc.EncounterError, 'slot layout'):
            self.install()
        self.forge([table('MAP_A', 'gA_Day'), table('MAP_B', 'gB_Day')])
        with self.assertRaisesRegex(enc.EncounterError, 'more than one Forge map'):
            self.install(maps={'MAP_A': 'MAP_ROUTE1', 'MAP_B': 'MAP_ROUTE1'})
        with self.assertRaisesRegex(enc.EncounterError, 'no tables: MAP_C'):
            self.install(maps={'MAP_A': 'MAP_ROUTE1', 'MAP_C': 'MAP_ROUTE2'})

    def testTimeWordInStem(self):
        # the engine's header script finds the time by substring; "Dayton" would file Morning under Day
        self.forge([table('MAP_X', 'gDayton_Morning'), table('MAP_X', 'gDayton_Night')])
        self.install(maps={'MAP_X': 'MAP_ROUTE1'})
        labels = [e['base_label'] for e in self.eng.tables()['wild_encounter_groups'][0]['encounters'][1:]]
        self.assertEqual(labels, ['gdayton_Morning', 'gdayton_Night'])
        for lb in labels:
            hits = [t for t in enc.TIMES if t in lb]
            self.assertEqual(len(hits), 1, lb)

    def testManifest(self):
        json.dump({'regionName': 'R', 'seed': 5, 'exportedAt': 'x', 'summary': {'version': 'v', 'settings': {'T': 1}}},
                  open(os.path.join(self.pkg, 'log.json'), 'w'))
        m = enc.manifest(self.pkg, {'tables': 'w.json', 'log': 'log.json'}, {'tablesInstalled': 1})
        self.assertEqual((m['seed'], m['generator'], m['settings'], m['dataVersions']), (5, 'v', {'T': 1}, None))
        self.assertIn('CC BY-NC-SA', m['licence'])
        self.assertIsNone(enc.manifest(self.pkg, {'tables': 'w.json'}, {})['seed'])


@unittest.skipUnless(ENGINE_DIR, 'set ENGINE_DIR to a pokeemerald-expansion checkout')
class TestFixtureOnEngine(unittest.TestCase):
    def testEncounterSlice(self):
        with tempfile.TemporaryDirectory() as tmp:
            for rel in (enc.TABLES_REL, enc.CONFIG_REL, enc.SPECIES_REL):
                os.makedirs(os.path.dirname(os.path.join(tmp, rel)), exist_ok=True)
                shutil.copy2(os.path.join(ENGINE_DIR, rel), os.path.join(tmp, rel))
            shutil.copytree(os.path.join(ENGINE_DIR, 'data', 'maps'), os.path.join(tmp, 'data', 'maps'))
            spec = enc.readJson(os.path.join(FIXTURE, 'forge_package.json'))['encounters']
            out = enc.install(tmp, FIXTURE, spec, log=lambda m: None)
            self.assertEqual(out['tablesInstalled'], 4)
            self.assertEqual(out['vanillaTablesReplaced'], 1)
            self.assertEqual(sorted(out['maps']['MAP_ROUTE101']['times']), sorted(enc.TIMES))
            before = enc.readJson(os.path.join(ENGINE_DIR, enc.TABLES_REL))
            after = enc.readJson(os.path.join(tmp, enc.TABLES_REL))
            self.assertEqual(len(after['wild_encounter_groups'][0]['encounters']),
                             len(before['wild_encounter_groups'][0]['encounters']) + 3)
            self.assertEqual(after['wild_encounter_groups'][1:], before['wild_encounter_groups'][1:])


if __name__ == '__main__':
    unittest.main()
