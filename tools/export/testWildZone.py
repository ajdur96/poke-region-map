"""Checks the game's own wild Pokemon rules (engine/regionBlock, src/wild_zone.c, C2) against the Forge's model.

    python -m unittest tools/export/testWildZone.py

Compiles wild_zone.c for this computer with stand-ins for the engine functions it calls, gives it the zones of
encounters/testRegion.js, and compares level ranges and the share of each evolved form with encounterGen.js, at every time
of day and four badge counts. Needs a C compiler and Node; no engine.
"""
import ctypes
import json
import os
import shutil
import subprocess
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
PATCH = os.path.join(REPO, 'engine', 'regionBlock', 'files')
TIMES = ['Morning', 'Day', 'Evening', 'Night']
BADGES = [0, 4, 8, 9]  # 9: Champion
ROLLS = 20000

STUB = '''
#include <stddef.h>
#include <stdint.h>
typedef uint8_t u8; typedef int8_t s8; typedef uint16_t u16; typedef uint32_t u32; typedef uint32_t bool32;
#define TRUE 1
#define FALSE 0
#define NUM_BADGES 8
#define FLAG_BADGE01_GET 1
#define FLAG_SYS_GAME_CLEAR 9
#define FLAG_RESTORED_T1 100
#define TIMES_OF_DAY_COUNT 4
#define LURE_STEP_COUNT gLure
enum TimeOfDay { TIME_MORNING, TIME_DAY, TIME_EVENING, TIME_NIGHT };
enum WildPokemonArea { WILD_AREA_LAND };
struct WildPokemon { u8 minLevel, maxLevel; u16 species; };
struct WildZone;
struct WildPokemonInfo { u8 encounterRate; const struct WildPokemon *wildPokemon; const struct WildZone *zone; const u8 *unlockBadges; };
struct WildPokemonHeader { u8 mapGroup, mapNum, biome, restored; };
extern u32 gLure;
u32 FlagGet(u32), Random(void);
enum TimeOfDay GetTimeOfDay(void);
u8 ChooseWildMonLevel(const struct WildPokemon *, u8, enum WildPokemonArea);
'''
MAIN = '''
#include "global.h"
#include "wild_zone.h"
u32 gLure, gBadges, gTime, gRestored, gSeed = 1;
u32 FlagGet(u32 flag) { return flag <= gBadges || (gRestored && flag == gRestored); }
u32 Random(void) { gSeed = gSeed * 1103515245 + 24691; return gSeed >> 16; }
enum TimeOfDay GetTimeOfDay(void) { return gTime; }
u8 ChooseWildMonLevel(const struct WildPokemon *mons, u8 slot, enum WildPokemonArea area)
{ return mons[slot].minLevel + Random() % (mons[slot].maxLevel - mons[slot].minLevel + 1); }
void sample(const struct WildPokemonInfo *info, u32 slot, u32 rolls, u32 *counts)
{ while (rolls--) counts[WildZone_RollSpecies(info, slot, WILD_AREA_LAND)]++; }
'''
MODEL = '''
const R = process.argv[1] + '/encounters/', EG = require(R + 'encounterGen.js'), P = require(R + 'profilesData.js');
const zr = require(R + 'zoneProfiles.js').buildZoneProfiles(require(R + 'testRegion.js')), a = EG.generate(P, zr, { seed:7 });
const constant = new Map(P.species.map(p => [p.name, p.constant || 'SPECIES_' + p.name.toUpperCase()])), out = { json:a.json, plans:[] };
for (const n of [0, 4, 8, 9]) out.plans.push(Object.fromEntries(Object.entries(EG.levelPlan(P, zr, a,
  { gyms:Array.from({ length:8 }, (_, i) => i < n), champion:n === 9 }).zones).map(([id, z]) => [a.zones.find(o => o.id === id).map,
    { range:z.range, stages:Object.fromEntries(Object.entries(z.stages).map(([rep, list]) => [constant.get(rep),
      EG.TIMES.map(t => list.map(s => [constant.get(s.name), EG.stageShare(s, t)]))])) }])));
console.log(JSON.stringify(out));
'''


class WildPokemon(ctypes.Structure):
    _fields_ = [('minLevel', ctypes.c_uint8), ('maxLevel', ctypes.c_uint8), ('species', ctypes.c_uint16)]


class WildEvolution(ctypes.Structure):
    _fields_ = [('from_', ctypes.c_uint16), ('to', ctypes.c_uint16), ('level', ctypes.c_uint8), ('shares', ctypes.c_uint8 * 4)]


class WildZone(ctypes.Structure):
    _fields_ = [('floor', ctypes.c_uint8), ('topOffset', ctypes.c_int8), ('evolutionCount', ctypes.c_uint16),
                ('evolutions', ctypes.POINTER(WildEvolution))]


class WildPokemonInfo(ctypes.Structure):
    _fields_ = [('encounterRate', ctypes.c_uint8), ('wildPokemon', ctypes.POINTER(WildPokemon)),
                ('zone', ctypes.POINTER(WildZone)), ('unlockBadges', ctypes.POINTER(ctypes.c_uint8))]


@unittest.skipUnless(shutil.which('cc') and shutil.which('node'), 'needs cc and node')
class WildZoneTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        folder = cls.tmp.name
        for name in ('global.h', 'event_data.h', 'random.h', 'rtc.h', 'wild_encounter.h', 'constants/flags.h',
                     'constants/item.h', 'constants/vars.h'):
            os.makedirs(os.path.dirname(os.path.join(folder, name)), exist_ok=True)
            with open(os.path.join(folder, name), 'w') as f:
                f.write(STUB if name == 'global.h' else '')
        with open(os.path.join(folder, 'main.c'), 'w') as f:
            f.write(MAIN)
        lib = os.path.join(folder, 'wildZone.so')
        subprocess.run(['cc', '-O1', '-Wall', '-Werror', '-shared', '-fPIC', '-I', folder, '-I', os.path.join(PATCH, 'include'), '-o', lib,
                        os.path.join(PATCH, 'src', 'wild_zone.c'), os.path.join(folder, 'main.c')], check=True)
        cls.game = ctypes.CDLL(lib)
        cls.model = json.loads(subprocess.run(['node', '-e', MODEL, REPO], check=True, capture_output=True, text=True).stdout)
        cls.zones = cls.model['json']['zone_progression']
        names = sorted({n for z in cls.zones.values() for e in z['evolutions'] for n in (e['from'], e['to'])}
                       | {n for plan in cls.model['plans'] for z in plan.values() for n in z['stages']})
        cls.number = {n: i + 1 for i, n in enumerate(names)}

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def setState(self, badges, time=0):
        ctypes.c_uint32.in_dll(self.game, 'gBadges').value = badges
        ctypes.c_uint32.in_dll(self.game, 'gTime').value = time

    def info(self, zone, species, unlocks=None):
        evolutions = (WildEvolution * max(1, len(zone['evolutions'])))(*(
            WildEvolution(self.number[e['from']], self.number[e['to']], e['level'], (ctypes.c_uint8 * 4)(*e['shares']))
            for e in zone['evolutions']))
        cZone = WildZone(zone['floor'], zone['top_offset'], len(zone['evolutions']), evolutions)
        mons = (WildPokemon * len(species))(*(WildPokemon(5, 5, self.number[s]) for s in species))
        return WildPokemonInfo(20, mons, ctypes.pointer(cZone), (ctypes.c_uint8 * len(unlocks))(*unlocks) if unlocks else None)

    def testLevelRanges(self):
        low, high = ctypes.c_uint8(), ctypes.c_uint8()
        for badges, plan in zip(BADGES, self.model['plans']):
            self.setState(badges)
            for name, zone in self.zones.items():
                self.game.WildZone_GetLevelRange(self.info(zone, []).zone, ctypes.byref(low), ctypes.byref(high))
                self.assertEqual([low.value, high.value], plan[name]['range'], (name, badges))

    def testEvolvedShares(self):
        compared = 0
        for badges, plan in zip(BADGES, self.model['plans']):
            for name, zone in self.zones.items():
                for rep, byTime in plan[name]['stages'].items():
                    info = self.info(zone, [rep])
                    for time, stages in enumerate(byTime):
                        self.setState(badges, time)
                        counts = (ctypes.c_uint32 * (len(self.number) + 1))()
                        self.game.sample(ctypes.byref(info), 0, ROLLS, counts)
                        want = {self.number[s]: share for s, share in stages}
                        for number, count in enumerate(counts):
                            self.assertAlmostEqual(count / ROLLS, want.get(number, 0), delta=0.02,
                                                   msg=f'{name} {rep} {TIMES[time]} badges {badges} species {number}')
                        compared += len(want)
        self.assertGreater(compared, 1000)

    def testRestoredBiome(self):
        """Of a map's two entries one is in use, whichever biomes are restored; a map without a biome has only the one."""
        restored = ctypes.c_uint32.in_dll(self.game, 'gRestored')
        inUse = lambda biome, after: bool(self.game.WildZone_IsInUse(bytes([0, 16, biome, after])))  # noqa: E731
        self.setState(0)
        for flag, want in ((0, (True, False)), (101, (False, True)), (100, (True, False)), (102, (True, False))):  # biome 2 is flag 101
            restored.value = flag
            self.assertEqual((inUse(2, 0), inUse(2, 1)), want, flag)
            self.assertTrue(inUse(0, 0))
        restored.value = 0

    def testSlotsAndCanMeet(self):
        zone = {'floor': 2, 'top_offset': -6, 'evolutions': [
            {'from': 'SPECIES_BUDEW', 'to': 'SPECIES_ROSELIA', 'level': 12, 'shares': [255, 255, 255, 0]}]}
        info = self.info(zone, ['SPECIES_HOPPIP', 'SPECIES_BUDEW'], [0, 3])
        meet = lambda s, time: bool(self.game.WildZone_CanMeet(ctypes.byref(info), self.number[s], 2, time))  # noqa: E731
        for badges, budew, roselia in ((0, False, False), (2, False, False), (3, True, True)):
            self.setState(badges)
            self.assertTrue(self.game.WildZone_IsSlotOpen(ctypes.byref(info), 0))
            self.assertEqual(bool(self.game.WildZone_IsSlotOpen(ctypes.byref(info), 1)), budew)
            self.assertEqual((meet('SPECIES_HOPPIP', 1), meet('SPECIES_BUDEW', 1), meet('SPECIES_ROSELIA', 1)), (True, budew, roselia))
            self.assertFalse(meet('SPECIES_ROSELIA', 3))  # not at night
        info = self.info(zone, ['SPECIES_BUDEW'], [0])  # open from the start, but Lv 9 at most without a badge
        self.setState(0)
        self.assertEqual((meet('SPECIES_BUDEW', 1), meet('SPECIES_ROSELIA', 1)), (True, False))


if __name__ == '__main__':
    unittest.main()
