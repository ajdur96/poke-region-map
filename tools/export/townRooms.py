"""The rooms behind a town's Pokémon Center and Mart (owner, 2026-12-31), for tools/export/solvedRegion.py.

Every town has one of each (a city too, wherever its squares put them). The rooms, the nurse, the clerk and the people are Emerald's own, and all towns share
Emerald's three layouts (townRooms.json), so a town costs the ROM its map headers, people and a few lines of script. Which people stand about takes turns
from town to town; only those are used whose words name no place.

- Center: the nurse heals, the PC works, and entering it sets where a blackout ends: one of Emerald's heal locations per town ("healLocations" in the package,
  in the fields of tools/export/regionHealing.py; buildRom.py writes them). Upstairs are Emerald's counters for the Wireless Club, without the Mystery Gift man.
- Mart: the basics are the same in every town and grow with the player's badges; on top of them each town has a local shelf of its own ("marts" in the solver's
  output, from overworld/solver/martShelves.js). A region made without the Forge says nothing of its land, so its towns take the shelves in turn. What is on
  the shelves: engine/townRooms, src/town_mart.c.
- Day Care (owner, 2027-01-01), in one town (overworld/solver/dayCare.js): Emerald's couple, room and rules, open from the start. The man stands at the gap in
  the yard's fence, outside it while an Egg waits, and the Pokémon left there walk about in the yard as the following Pokémon of the engine do.
"""
import json
import os

import mapFormat as mf

PATCH = 'townRooms'
CENTER, MART = 'pokemonCenter', 'mart'          # the buildings' names in the solver's output
CENTER_MAT, MART_MAT, STAIRS = [(7, 8), (6, 8)], [(3, 7), (4, 7)], (1, 6)
NURSE, CLERK = (7, 2), (1, 3)
SHELVES = ['sea', 'beach', 'lake', 'riverbank', 'trees', 'grass', 'crops', 'dry', 'builtUp', 'height', 'relief', 'flat', 'mixed', 'cold', 'junction', 'remote']      # the engine's order
# Emerald's heal locations by town; its 16th, for a region of 16 towns (PL-15), is one no script of a region uses
HEALS = ['HEAL_LOCATION_' + n for n in ('OLDALE_TOWN', 'PETALBURG_CITY', 'RUSTBORO_CITY', 'DEWFORD_TOWN', 'SLATEPORT_CITY', 'MAUVILLE_CITY', 'VERDANTURF_TOWN', 'FALLARBOR_TOWN', 'LAVARIDGE_TOWN',
                                        'FORTREE_CITY', 'LILYCOVE_CITY', 'MOSSDEEP_CITY', 'SOOTOPOLIS_CITY', 'PACIFIDLOG_TOWN', 'EVER_GRANDE_CITY', 'SOUTHERN_ISLAND_EXTERIOR')]
# who stands about: look, x, y, movement, how far they wander, whose words
CENTER_PEOPLE = [[('GENTLEMAN', 4, 4, 'FACE_DOWN', 0, 'OldaleTown', 'Gentleman'), ('BOY_1', 10, 6, 'FACE_RIGHT', 0, 'OldaleTown', 'Boy')],
                 [('FAT_MAN', 2, 3, 'FACE_DOWN', 0, 'PetalburgCity', 'FatMan'), ('YOUNGSTER', 9, 6, 'WANDER_AROUND', 1, 'PetalburgCity', 'Youngster'), ('WOMAN_5', 5, 4, 'LOOK_AROUND', 0, 'PetalburgCity', 'Woman')],
                 [('MAN_1', 11, 2, 'FACE_LEFT', 0, 'RustboroCity', 'Man'), ('BOY_1', 3, 4, 'WANDER_AROUND', 1, 'RustboroCity', 'Boy')],
                 [('SAILOR', 2, 3, 'FACE_DOWN', 0, 'SlateportCity', 'Sailor'), ('WOMAN_5', 10, 7, 'FACE_RIGHT', 0, 'SlateportCity', 'Woman')],
                 [('GIRL_1', 3, 5, 'LOOK_AROUND', 0, 'MossdeepCity', 'Girl'), ('BOY_1', 10, 7, 'FACE_RIGHT', 0, 'LilycoveCity', 'Boy')]]
MART_PEOPLE = [[('MAN_1', 9, 4, 'FACE_RIGHT', 0, 'PetalburgCity', 'Man'), ('BOY_1', 6, 3, 'FACE_DOWN', 0, 'PetalburgCity', 'Boy'), ('WOMAN_2', 5, 5, 'FACE_RIGHT', 0, 'PetalburgCity', 'Woman')],
               [('WOMAN_2', 9, 3, 'FACE_UP', 0, 'FortreeCity', 'Woman'), ('GIRL_3', 8, 5, 'WANDER_AROUND', 1, 'FortreeCity', 'Girl'), ('BOY_2', 5, 6, 'FACE_RIGHT', 0, 'FortreeCity', 'Boy')],
               [('EXPERT_M', 5, 4, 'FACE_RIGHT', 0, 'MauvilleCity', 'ExpertM'), ('MAN_3', 5, 5, 'FACE_RIGHT', 0, 'MauvilleCity', 'Man')],
               [('BOY_1', 9, 4, 'WANDER_UP_AND_DOWN', 1, 'OldaleTown', 'Boy'), ('MAN_3', 5, 5, 'LOOK_AROUND', 0, 'SlateportCity', 'Man')],
               [('WOMAN_5', 1, 5, 'FACE_UP', 0, 'MossdeepCity', 'Woman'), ('BOY_2', 8, 3, 'WANDER_UP_AND_DOWN', 1, 'MossdeepCity', 'Boy')]]


class TownRoomError(Exception):
    pass


def person(look, x, y, move, reach, script):
    return {'graphics_id': f'OBJ_EVENT_GFX_{look}', 'x': x, 'y': y, 'elevation': 3, 'movement_type': f'MOVEMENT_TYPE_{move}', 'movement_range_x': reach, 'movement_range_y': reach,
            'trainer_type': 'TRAINER_TYPE_NONE', 'trainer_sight_or_berry_tree_id': '0', 'script': script, 'flag': '0'}


def warp(x, y, to, n, elevation=0):
    return {'x': x, 'y': y, 'elevation': elevation, 'dest_map': to, 'dest_warp_id': str(n)}


def roomMap(rooms, kind, folder, music, people, warps, **own):
    room = rooms[kind]
    return {'format': mf.MAP_FORMAT, **({'scripts': own.pop('scripts')} if 'scripts' in own else {}), 'map': {
        'id': f'MAP_{folder.upper()}', 'name': folder, 'layout': room['layout']['id'], 'music': music, 'region': 'REGION_HOENN', 'region_map_section': 'MAPSEC_ROUTE_101',
        'requires_flash': False, 'weather': 'WEATHER_NONE', 'map_type': 'MAP_TYPE_INDOOR', 'allow_cycling': False, 'allow_escaping': False, 'allow_running': False, 'show_map_name': False,
        'battle_scene': 'MAP_BATTLE_SCENE_NORMAL', 'connections': None, 'object_events': people, 'warp_events': warps, 'coord_events': [], 'bg_events': [], **own},
        'layout': room['layout'], 'blocks': room['blocks'], 'border': room['border']}


def shelfOf(squares, marts):
    """{square with a Mart: its local shelf}: the one "marts" gives its town, for any other the next no town has."""
    at = {tuple(xy): t['shelf'] for t in marts for xy in t['squares']}
    for shelf in at.values():
        if shelf not in SHELVES:
            raise TownRoomError(f'no local shelf {shelf!r}')
    having = [i for i, q in enumerate(squares) if not q.get('look') and any(b['id'] == MART and b.get('door') for b in q.get('buildings') or [])]
    out = {i: at[xy] for i in having if (xy := (squares[i].get('x'), squares[i].get('y'))) in at}
    free = iter([s for s in SHELVES if s not in at.values()])
    for i in having:
        if i not in out:
            out[i] = next(free, None)
            if out[i] is None:
                raise TownRoomError(f'more Marts than the {len(SHELVES)} local shelves')
    if len(set(out.values())) < len(out):
        raise TownRoomError('two Marts with the same local shelf')
    return out


def townRooms(squares, names, taken, marts=()):
    """squares: the solver's, marts: its local shelves by town, names: their (folder, map, layout), taken: {square: how many doors its map already has}. Returns the rooms' maps, {square: its new
    warps}, what the package says of them (region.rooms) and its heal locations."""
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'townRooms.json'), encoding='utf-8') as f:
        rooms = json.load(f)
    maps, doors, told, heals, turn, shelves = [], {}, [], [], {CENTER: 0, MART: 0}, shelfOf(squares, marts)
    for i, q in enumerate(squares):
        for b in q.get('buildings') or []:
            if q.get('look') or b['id'] not in turn or not b.get('door'):
                continue
            folder, outside, _ = names[i]
            k, n, (x, y) = turn[b['id']], taken.get(i, 0) + len(doors.get(i, [])), b['door']
            turn[b['id']] += 1
            if b['id'] == CENTER:
                if k >= len(HEALS):
                    raise TownRoomError(f'more than {len(HEALS)} Pokémon Centers; tools/export/townRooms.py has a heal location for each')
                one, two = f'{folder}_PokemonCenter_1F', f'{folder}_PokemonCenter_2F'
                cast = [person(*p[:5], f'{p[5]}_PokemonCenter_1F_EventScript_{p[6]}') for p in CENTER_PEOPLE[k % len(CENTER_PEOPLE)]]
                nurse = f'\tmap_script MAP_SCRIPT_ON_TRANSITION, {one}_OnTransition\n\tmap_script MAP_SCRIPT_ON_RESUME, CableClub_OnResume\n\t.byte 0\n\n{one}_OnTransition:\n\tsetrespawn {HEALS[k]}\n\tend\n\n' \
                    f'{one}_EventScript_Nurse::\n\tsetvar VAR_0x800B, 1\n\tcall Common_EventScript_PkmnCenterNurse\n\twaitmessage\n\twaitbuttonpress\n\trelease\n\tend\n'
                maps.append(roomMap(rooms, 'center', one, 'MUS_POKE_CENTER', [person('NURSE', *NURSE, 'FACE_DOWN', 0, f'{one}_EventScript_Nurse'), *cast],
                                    [*[warp(*at, outside, n, 3) for at in CENTER_MAT], warp(*STAIRS, f'MAP_{two.upper()}', 0, 4)], scripts=nurse))
                maps.append(roomMap(rooms, 'upstairs', two, 'MUS_POKE_CENTER', [person('TEALA', x2, 2, 'FACE_DOWN', 1, f'Common_EventScript_{who}Attendant') for x2, who in ((6, 'UnionRoom'), (2, 'WirelessClub'), (10, 'DirectCorner'))],
                                    [warp(*STAIRS, f'MAP_{one.upper()}', 2, 4), warp(5, 1, 'MAP_UNION_ROOM', 0, 3), warp(9, 1, 'MAP_TRADE_CENTER', 0, 3)], shared_scripts_map='OldaleTown_PokemonCenter_2F'))
                heals.append({'id': HEALS[k], 'map': outside, 'x': x, 'y': y + 1, 'respawn_map': f'MAP_{one.upper()}', 'respawn_npc': 1})
                told.append({'kind': CENTER, 'map': outside, 'door': [x, y], 'room': f'MAP_{one.upper()}', 'mat': list(CENTER_MAT[0]), 'upstairs': f'MAP_{two.upper()}', 'heal': HEALS[k]})
                room = one
            else:
                room = f'{folder}_Mart'
                clerk = f'\t.byte 0\n\n{room}_EventScript_Clerk::\n\tsetvar VAR_0x8004, {SHELVES.index(shelves[i])} @ the local shelf: {shelves[i]}\n\tgoto TownMart_EventScript_Clerk\n'
                cast = [person(*p[:5], f'{p[5]}_Mart_EventScript_{p[6]}') for p in MART_PEOPLE[k % len(MART_PEOPLE)]]
                maps.append(roomMap(rooms, 'mart', room, 'MUS_POKE_MART', [person('MART_EMPLOYEE', *CLERK, 'FACE_RIGHT', 0, f'{room}_EventScript_Clerk'), *cast], [warp(*at, outside, n) for at in MART_MAT], scripts=clerk))
                told.append({'kind': MART, 'map': outside, 'door': [x, y], 'room': f'MAP_{room.upper()}', 'mat': list(MART_MAT[0]), 'shelf': shelves[i]})
            doors.setdefault(i, []).append(warp(x, y, f'MAP_{room.upper()}', 0))
    return maps, doors, told, heals


DAY_CARE = 'dayCare'
DAY_CARE_MAT, LADY = [(2, 8), (3, 8)], (2, 2)
DAY_CARE_SAYS = 'Route117_PokemonDayCare_EventScript_'


def dayCare(spot, folder, outside, n, before):
    """The Day Care: its room, and what the town's own map gets. spot: the solver's dayCare, n: the door's number on the map, before: how many people the map
    has already (a person's number in a script is their place in the list). Returns the room's map, the door, the sign, the people, the line for the map's
    script table, the scripts it names (Route 117's own, with this town's numbers) and what the package says of it (region.rooms)."""
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'townRooms.json'), encoding='utf-8') as f:
        rooms = json.load(f)
    room = f'{folder}_DayCare'
    lady = person('OLD_WOMAN', *LADY, 'FACE_DOWN', 0, DAY_CARE_SAYS + 'DaycareWoman')          # first in her room, as LOCALID_DAYCARE_LADY has it
    inside = roomMap(rooms, DAY_CARE, room, 'MUS_RUSTBORO', [lady], [warp(*at, outside, n) for at in DAY_CARE_MAT])
    man, one, two = before + 1, before + 2, before + 3
    yard = [{**person(f'VAR_{k}', x, y, 'LOOK_AROUND', 0, 'NULL'), 'trainer_sight_or_berry_tree_id': f'VAR_TEMP_{k}', 'flag': f'FLAG_TEMP_{k + 1}'} for k, (x, y) in enumerate(spot['yard'])]
    people = [person('OLD_MAN', *spot['man'], 'FACE_DOWN', 0, 'Route117_EventScript_DaycareMan'), *yard]
    sign = {'type': 'sign', 'x': spot['sign'][0], 'y': spot['sign'][1], 'elevation': 0, 'player_facing_dir': 'BG_EVENT_PLAYER_FACING_ANY', 'script': 'Route117_EventScript_DayCareSign'}
    at, move = f'{folder}_DayCare', 'setobjectmovementtype'
    scripts = f"""{at}_OnTransition:
\tgoto_if_unset FLAG_PENDING_DAYCARE_EGG, {at}_Yard
\tsetobjectxyperm {man}, {spot['egg'][0]}, {spot['egg'][1]}
{at}_Yard:
\tsetflag FLAG_TEMP_1
\tsetflag FLAG_TEMP_2
\tgetdaycaregfx VAR_OBJ_GFX_ID_0, VAR_OBJ_GFX_ID_1, VAR_TEMP_0, VAR_TEMP_1
\tgoto_if_eq VAR_RESULT, 2, {at}_Two
\tgoto_if_eq VAR_RESULT, 1, {at}_One
\tend

{at}_Two:
\tspecial SetDaycareCompatibilityString
\tcall_if_eq VAR_RESULT, PARENTS_INCOMPATIBLE, {at}_Apart
\tcall_if_eq VAR_RESULT, PARENTS_MED_COMPATIBILITY, {at}_Closer
\tcall_if_eq VAR_RESULT, PARENTS_MAX_COMPATIBILITY, {at}_Close
\tclearflag FLAG_TEMP_2
{at}_One:
\tclearflag FLAG_TEMP_1
\tend

{at}_Apart:
\t{move} {one}, MOVEMENT_TYPE_FACE_DOWN_UP_AND_LEFT
\t{move} {two}, MOVEMENT_TYPE_FACE_DOWN_UP_AND_RIGHT
\treturn

{at}_Closer:
\t{move} {one}, MOVEMENT_TYPE_FACE_DOWN_AND_RIGHT
\t{move} {two}, MOVEMENT_TYPE_FACE_DOWN_AND_LEFT
\treturn

{at}_Close:
\t{move} {one}, MOVEMENT_TYPE_FACE_RIGHT
\t{move} {two}, MOVEMENT_TYPE_FACE_LEFT
\treturn
"""
    return inside, warp(*spot['door'], f'MAP_{room.upper()}', 0), sign, people, f'\tmap_script MAP_SCRIPT_ON_TRANSITION, {at}_OnTransition\n', scripts, \
        {'kind': DAY_CARE, 'map': outside, 'room': f'MAP_{room.upper()}', 'mat': list(DAY_CARE_MAT[0]), **{k: spot[k] for k in ('door', 'man', 'egg', 'sign', 'yard')}, 'fence': [spot[k] for k in 'xywh']}


def writeHeals(engine, entries):
    """A package's heal locations in place of the engine's of the same name."""
    path = os.path.join(engine, 'src', 'data', 'heal_locations.json')
    data = mf.readJson(path)
    at = {h['id']: k for k, h in enumerate(data['heal_locations'])}
    for e in entries:
        if e['id'] not in at:
            raise TownRoomError(f'the engine has no heal location {e["id"]}')
        data['heal_locations'][at[e['id']]] = e
    mf.writeJson(path, data)
