"""Checks regionWild.py: the Forge's wild Pokemon on the maps of a solved region.

    python -m unittest tools/export/testRegionWild.py
"""
import copy
import os
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import mapFormat as mf  # noqa: E402
import regionWild  # noqa: E402

FLOORS = [{'map': f'MAP_R_2_0_{f}', 'name': f} for f in ('1F', '2F', '3F', 'Peak')]
# towns: A on two squares with its lot on the second, B without a lot, C with one but nothing green; a route with a cave
PLACES = {'MAP_A_1': ('town', 0, 0), 'MAP_A_2': ('town', 1, 0), 'MAP_ROUTE': ('route', 2, 0), 'MAP_B': ('town', 3, 0), 'MAP_C': ('town', 9, 0)}
SPOTS = {'MAP_A_1': 1, 'MAP_A_2': 1, 'MAP_B': 2, 'MAP_C': 3, 'MAP_ROUTE': 4}
LOTS = {'MAP_R_1_0', 'MAP_R_9_0'}


def monTable(name, species, **more):
    return {'map': name, 'base_label': f'g{name[4:].title().replace("_", "")}_Day', 'land_mons': {'encounter_rate': 20, 'mons': [species]}, **more}


def forgeFile():
    places = {n: {'kind': k, 'square': [x, y]} for n, (k, x, y) in PLACES.items()}
    places.update({f'MAP_CAVE_{i + 1}F': {'kind': 'dungeon', 'square': [2, 0], 'dungeon': 'cave', 'floor': i} for i in range(3)})
    green = [n for n in places if n != 'MAP_C']
    tables = lambda stage: [monTable(n, f'{stage} {n}', **({'water_mons': {}} if n == 'MAP_B' else {})) for n in green]
    zones = {n: {'floor': 5, 'top_offset': 0, 'evolutions': []} for n in green}
    dungeon = {n: 5 for n in places if 'CAVE' in n}
    return {'wild_encounter_groups': [{'label': 'gWildMonHeaders', 'encounters': tables('before')}], 'zone_progression': zones, 'places': places,
            'restoration': {'biomes': {n: 'T7' if p['kind'] == 'town' else 'S1' if 'dungeon' in p else 'T2' for n, p in places.items()},
                            'spots': {**SPOTS, **dungeon}, 'encounters': tables('after'), 'zone_progression': zones}}


class RegionWildTest(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        squares = [{'x': x, 'y': y, 'map': f'MAP_R_{x}_{y}'} for _, x, y in PLACES.values()]
        next(q for q in squares if q['x'] == 2)['landmark'] = {'kind': 'cave', 'floors': FLOORS}
        self.package = {'maps': [{'file': f'maps/{q["map"]}.json'} for q in squares], 'region': {'squares': squares}}
        for q in squares:
            scripts = {'scripts': 'setvar VAR_LOT_SIZE, 5\n\tgoto Depaving_OnLoad\n'} if q['map'] in LOTS else {}
            mf.writeJson(os.path.join(self.folder.name, 'maps', q['map'] + '.json'), {'map': {'id': q['map']}, **scripts})
        self.savePackage()

    def savePackage(self):
        mf.writeJson(os.path.join(self.folder.name, 'forge_package.json'), self.package)

    def join(self, game=None):
        return regionWild.join(self.folder.name, game or forgeFile())

    def testMaps(self):
        maps, _ = self.join()
        self.assertEqual(maps, {**{n: f'MAP_R_{x}_{y}' for n, (_, x, y) in PLACES.items()}, **{f'MAP_CAVE_{i + 1}F': FLOORS[i]['map'] for i in range(3)}})

    def testDiveSpot(self):
        dive, rooms = {'look': 'cove', 'map': 'MAP_R_SEABED'}, [{'map': 'MAP_R_CHAMBER'}, {'map': 'MAP_R_SEALED'}]
        square, game = next(q for q in self.package['region']['squares'] if q['x'] == 2), forgeFile()
        for name in (f'MAP_CAVE_{i + 1}F' for i in range(3)):
            game['places'][name]['dungeon'] = 'dive-spot'
        for look, there in ((dive, ['MAP_R_SEABED']), ({**dive, 'look': 'chamber', 'rooms': rooms}, ['MAP_R_SEABED', 'MAP_R_CHAMBER', 'MAP_R_SEALED'])):
            square['landmark'] = {'kind': 'dive-spot', 'dive': look}
            self.savePackage()
            maps, _ = self.join(game)
            self.assertEqual([maps.get(f'MAP_CAVE_{i + 1}F') for i in range(3)], there + [None]*(3 - len(there)))

    def testTownWithoutLot(self):
        spots = self.join()[1]['restoration']['spots']
        self.assertEqual({n: spots[n] for n in SPOTS}, {**SPOTS, 'MAP_B': 1})       # A is 2 squares away, C 6

    def testNoLotsAtAll(self):
        for name in LOTS:
            mf.writeJson(os.path.join(self.folder.name, 'maps', name + '.json'), {'map': {'id': name}})
        self.assertEqual(self.join()[1]['restoration']['spots'], forgeFile()['restoration']['spots'])

    def testTownWithNothingGreen(self):
        game = forgeFile()
        was = copy.deepcopy(game)
        _, tables = self.join(game)
        self.assertEqual(game, was)
        for stage, encounters in (('before', tables['wild_encounter_groups'][0]['encounters']), ('after', tables['restoration']['encounters'])):
            own = [e for e in encounters if e['map'] == 'MAP_C']
            self.assertEqual([(e['land_mons']['mons'], 'water_mons' in e, e['base_label']) for e in own], [([f'{stage} MAP_B'], False, 'gC_Day')])
        self.assertIn('MAP_C', tables['zone_progression'])
        self.assertEqual(tables['restoration']['spots']['MAP_C'], 3)

    def testAnotherPlan(self):
        next(q for q in self.package['region']['squares'] if q['x'] == 2)['landmark']['kind'] = 'mine'
        self.savePackage()
        with self.assertRaisesRegex(regionWild.RegionWildError, 'MAP_CAVE_1F'):
            self.join()

    def testOldExport(self):
        game = forgeFile()
        del game['places']
        with self.assertRaisesRegex(regionWild.RegionWildError, 'export them from the Forge again'):
            self.join(game)


if __name__ == '__main__':
    unittest.main()
