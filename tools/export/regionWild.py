#!/usr/bin/env python3
"""Wild Pokemon for a solved region: joins the Forge's tables to the maps tools/export/solvedRegion.py made from the same region.

    python3 tools/export/regionWild.py PACKAGE wild_encounters.json --out region.json

wild_encounters.json is the Forge's ("ENCOUNTER TABLES"). Its "places" say on which square each of its maps lies, and which floor of a
dungeon it is. The region file it writes goes into a built ROM with regionBlock.py --region.

A town's lot restores the town (overworld/solver/lots.js). A town without room for a lot, because of the Cycling Road for one, is restored
together with the closest town that has one (owner, 2026-12-30).

The Forge gives a town map with next to no green no wild Pokemon, but the solver draws overgrown lots in every city, and the game looks a map's
restoration spot up with its wild Pokemon. Such a map gets the grass Pokemon of the closest town map, its own town's first (Claude's).

Standard library only.
"""
import argparse
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import mapFormat as mf  # noqa: E402

REGION_FORMAT = 'poke-region-map-region/1'
TOWNS = 'T7'                    # the urban biome, encounters/habitatNames.js
LOT = 'Depaving_OnLoad'         # the load script of a map with a lot (solvedRegion.py, lotScripts)


class RegionWildError(Exception):
    pass


def joinMaps(package, places):
    """{the Forge's map: the solved region's}. Every square and every floor the Forge has tables for must have been drawn as that kind of place."""
    squares = {(q['x'], q['y']): q for q in package['region']['squares']}
    maps, wrong = {}, []
    for name, place in places.items():
        q = squares.get(tuple(place['square']))
        if q and 'dungeon' in place:
            landmark = q.get('landmark', {})
            dive = landmark.get('dive')         # under a dive spot: the sea floor, then the hidden chamber's rooms; a cove has none, so the Forge's deeper floors go unused
            floors = [dive, *dive.get('rooms', [])] if dive else landmark.get('floors', [])
            if dive and landmark.get('kind') == place['dungeon'] and place['floor'] >= len(floors):
                continue
            if landmark.get('kind') == place['dungeon'] and place['floor'] < len(floors):
                maps[name] = floors[place['floor']]['map']
        elif q:
            maps[name] = q['map']
        if name not in maps:
            wrong.append(name)
    if wrong:
        raise RegionWildError(f'{len(wrong)} maps with wild Pokemon are not in the package, so it was solved from another plan: {", ".join(wrong[:5])}')
    if len(set(maps.values())) < len(maps):
        raise RegionWildError('two maps of the Forge on one map of the package')
    return maps


def lotSpots(spots, biomes, places, maps, withLot):
    """The restoration spots, with each town that has no lot joined to the closest one that has. withLot: the solved maps with a lot."""
    towns = {}
    for name, spot in spots.items():
        if biomes[name] == TOWNS and places[name]['kind'] == 'town':
            towns.setdefault(spot, []).append(name)
    able = sorted(spot for spot, names in towns.items() if any(maps[n] in withLot for n in names))
    if not able:
        return spots            # a region without lots
    apart = lambda a, b: min(math.dist(places[m]['square'], places[n]['square']) for m in towns[a] for n in towns[b])
    joined = {spot: min(able, key=lambda other: (apart(spot, other), other)) for spot in towns if spot not in able}
    return {name: joined.get(spot, spot) for name, spot in spots.items()}


def lotMaps(packageDir, package):
    return {m['map']['id'] for m in (mf.readJson(os.path.join(packageDir, e['file'])) for e in package['maps']) if LOT in (m.get('scripts') or '')}


def fillTowns(game):
    """The Forge's file with grass Pokemon on every town map."""
    places, rest, group = game['places'], game['restoration'], game['wild_encounter_groups'][0]
    towns = [n for n, p in places.items() if p['kind'] == 'town']
    grass = {e['map'] for e in group['encounters'] if 'land_mons' in e}
    bare = [n for n in towns if n not in {e['map'] for e in group['encounters']}]
    if not bare or not grass & set(towns):
        return game
    source = {n: min((t for t in towns if t in grass), key=lambda t: (rest['spots'][t] != rest['spots'][n], math.dist(places[t]['square'], places[n]['square']), t)) for n in bare}

    def tables(encounters):
        return encounters + [{'map': n, 'base_label': f'g{"".join(w.title() for w in n[4:].split("_"))}_{e["base_label"].rsplit("_", 1)[1]}', 'land_mons': e['land_mons']}
                             for n in bare for e in encounters if e['map'] == source[n] and 'land_mons' in e]

    def zones(progression):
        return {**progression, **{n: progression[source[n]] for n in bare if source[n] in progression}}
    return {**game, 'wild_encounter_groups': [{**group, 'encounters': tables(group['encounters'])}, *game['wild_encounter_groups'][1:]], 'zone_progression': zones(game['zone_progression']),
            'restoration': {**rest, 'encounters': tables(rest['encounters']), 'zone_progression': zones(rest['zone_progression'])}}


def fillHolds(package, game):
    """The Forge's file with a map for the hold under every wreck that has one (overworld/solver/holds.js): the last deck's Pokemon, zone and restoration spot."""
    places, rest, group = game['places'], game['restoration'], game['wild_encounter_groups'][0]
    holds = {(q['x'], q['y']): k for q in package['region']['squares'] for k, f in enumerate(q.get('landmark', {}).get('floors', [])) if 'hold' in f}
    decks = {}
    for name, place in places.items():
        at = tuple(place['square'])
        if at in holds and 'dungeon' in place and place['floor'] < holds[at] and (at not in decks or place['floor'] > places[decks[at]]['floor']):
            decks[at] = name
    under = {name: f'{name}_HOLD' for name in decks.values()}
    if not under:
        return game

    def tables(encounters):
        return encounters + [{**e, 'map': under[e['map']], 'base_label': f'{e["base_label"].rsplit("_", 1)[0]}Hold_{e["base_label"].rsplit("_", 1)[1]}'} for e in encounters if e['map'] in under]

    def copied(byMap):
        return {**byMap, **{new: byMap[old] for old, new in under.items() if old in byMap}}
    return {**game, 'places': {**places, **{under[n]: {**places[n], 'floor': holds[at]} for at, n in decks.items()}},
            'wild_encounter_groups': [{**group, 'encounters': tables(group['encounters'])}, *game['wild_encounter_groups'][1:]], 'zone_progression': copied(game['zone_progression']),
            'restoration': {**rest, **{k: copied(rest[k]) for k in ('biomes', 'spots', 'zone_progression') if k in rest}, 'encounters': tables(rest['encounters'])}}


def join(packageDir, game):
    """(the region file's "maps", the Forge's file with its spots joined)"""
    if 'places' not in game:
        raise RegionWildError('no "places" in the wild encounters: export them from the Forge again')
    package = mf.readJson(os.path.join(packageDir, 'forge_package.json'))
    game = fillHolds(package, fillTowns(game))
    maps, rest = joinMaps(package, game['places']), game['restoration']
    spots = lotSpots(rest['spots'], rest['biomes'], game['places'], maps, lotMaps(packageDir, package))
    have = {e['map'] for e in game['wild_encounter_groups'][0]['encounters']}
    return {n: m for n, m in maps.items() if n in have}, {**game, 'restoration': {**rest, 'spots': spots}}


def write(packageDir, game, out):
    maps, tables = join(packageDir, game)
    beside = os.path.splitext(out)[0] + '_wild.json'
    mf.writeJson(beside, tables)
    mf.writeJson(out, {'format': REGION_FORMAT, 'encounters': {'tables': os.path.basename(beside), 'maps': maps}})
    return maps, tables


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('package')
    ap.add_argument('encounters')
    ap.add_argument('--out', default='region.json')
    a = ap.parse_args()
    game = json.load(open(a.encounters, encoding='utf-8'))
    try:
        maps, tables = write(a.package, game, os.path.abspath(a.out))
    except RegionWildError as e:
        sys.exit(f'ERROR: {e}')
    was, now = game['restoration']['spots'], tables['restoration']['spots']
    print(f'wrote {a.out}: wild Pokemon on {len(maps)} maps, {len(set(now.values()))} restoration spots')
    for spot in sorted({was[n] for n in was if was[n] != now[n]}):
        print(f'spot {spot} has no lot: {", ".join(n for n in was if was[n] == spot)} restored with spot {next(now[n] for n in was if was[n] == spot)}')


if __name__ == '__main__':
    main()
