"""How a region's maps are spread over map groups (tools/export/solvedRegion.py). No engine needed.

    python3 tools/export/testSolvedRegion.py
"""
import os
import re
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import solvedRegion
import townRooms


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


class TestTownRooms(unittest.TestCase):
    def rooms(self, towns):
        squares = [{'buildings': [{'id': 'house', 'door': [3, 3]}, {'id': 'pokemonCenter', 'door': [5, 6]}, {'id': 'mart', 'door': [9, 6]}]} for _ in range(towns)]
        return townRooms.townRooms(squares, [(f'T_{i}', f'MAP_T_{i}', '') for i in range(towns)], {1: 2})

    def testDoorsLeadBothWays(self):
        maps, doors, told, heals = self.rooms(2)
        byId = {m['map']['id']: m['map'] for m in maps}
        self.assertEqual((len(maps), len(told), len(heals)), (6, 4, 2))
        for i, before in ((0, 0), (1, 2)):          # the second town's map already has two doors
            for n, d in enumerate(doors[i], before):
                back = byId[d['dest_map']]['warp_events'][0]
                self.assertEqual((back['dest_map'], back['dest_warp_id']), (f'MAP_T_{i}', str(n)))

    def testHealLocations(self):
        self.assertEqual(len({h['id'] for h in self.rooms(16)[3]}), 16)
        with self.assertRaises(townRooms.TownRoomError):
            self.rooms(17)

    def testEveryMartHasItsOwnShelf(self):
        mart = {'buildings': [{'id': 'mart', 'door': [9, 6]}]}
        squares = [{'x': x, 'y': 0, **(mart if x != 1 else {})} for x in range(4)]
        land = [{'name': 'A', 'squares': [[1, 0], [2, 0]], 'shelf': 'sea'}, {'name': 'B', 'squares': [[3, 0]], 'shelf': 'cold'}]
        self.assertEqual(townRooms.shelfOf(squares, land), {0: 'beach', 2: 'sea', 3: 'cold'})          # a town of two squares has one Mart; the first town's land is not known
        clerks = [m for m in self.rooms(3)[0] if m['map']['name'].endswith('_Mart')]
        self.assertEqual([re.search(r'VAR_0x8004, (\d+)', m['scripts'])[1] for m in clerks], ['0', '1', '2'])
        for bad in ([{'name': 'A', 'squares': [[0, 0]], 'shelf': 'moon'}], [{'name': c, 'squares': [[x, 0]], 'shelf': 'sea'} for c, x in (('A', 0), ('B', 2))]):
            with self.assertRaises(townRooms.TownRoomError):
                townRooms.shelfOf(squares, bad)


class TestDayCare(unittest.TestCase):
    def testPeopleAreNumberedAfterThoseAlreadyThere(self):
        spot = {'door': [20, 5], 'man': [16, 4], 'egg': [16, 6], 'sign': [18, 5], 'yard': [[16, 2], [18, 2]], 'x': 9, 'y': 0, 'w': 16, 'h': 6}
        room, door, sign, people, table, scripts, told = townRooms.dayCare(spot, 'T_0', 'MAP_T_0', 3, 2)
        self.assertEqual([(w['dest_map'], w['dest_warp_id']) for w in room['map']['warp_events']], [('MAP_T_0', '3')]*2)
        self.assertEqual(door['dest_map'], room['map']['id'])
        self.assertEqual([(p['x'], p['y'], p['flag']) for p in people], [(16, 4, '0'), (16, 2, 'FLAG_TEMP_1'), (18, 2, 'FLAG_TEMP_2')])
        self.assertIn('setobjectxyperm 3, 16, 6', scripts)          # two people stand on the map before the man
        self.assertEqual({line.split()[1].strip(',') for line in scripts.splitlines() if 'setobjectmovementtype' in line}, {'4', '5'})
        self.assertIn(table.split()[-1] + ':', scripts)
        self.assertEqual((told['room'], told['fence']), (room['map']['id'], [9, 0, 16, 6]))


if __name__ == '__main__':
    unittest.main()
