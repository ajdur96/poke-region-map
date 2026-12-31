#!/usr/bin/env python3
"""Solver output -> a package of new engine maps, one per square, joined by connections (X4).

Usage:
    python3 tools/export/solvedRegion.py SOLVED_JSON PACKAGE_DIR --name Grass3x3 [--start X,Y]

SOLVED_JSON is what overworld/solver/runPair.js writes (both hard gates must have passed). Each square
becomes a map named <name>_<x>_<y> (MAP_<NAME>_<X>_<Y>), with its own 36x36 layout on the solver's
tilesets, the tree border the solver planned its edges against ("border" in SOLVED_JSON; Route 101's without
one), no events, and a connection across every
seam (offset 0: the squares are the same size and line up edge to edge). Where a river leaves the region,
<name>_<x>_<y>_<side> is a look-only map behind that edge: every tile blocks, and only the square connects to it. The maps go into their own map
group, gMapGroup_<name>, and on into gMapGroup_<name>2 when that is full, so vanilla map numbers don't move.

Placeholders, until X5 brings the region's own MAPSECs, music and weather: every square uses
MAPSEC_ROUTE_101 (one shared name, so buildRom.py's banner switch hides it at the seams), Route 101's music, sunny weather, map type ROUTE.

--start X,Y picks the square the quick start drops the player in (default: the first square); the
spot is the middle of the road's widest straight run there, written to forge_package.json as
"quickStart": {"map": "MAP_...", "x": .., "y": ..} for buildRom.py --quick-start and the walk test.

Standard library only.
"""
import argparse
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mapFormat as mf  # noqa: E402
from exportMap import ENGINE_PIN, PACKAGE_FORMAT  # noqa: E402

ENGINE_SETS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'engine')
TILESETS = {'petalburg': ('gTileset_General', 'gTileset_Petalburg'), 'rustboro': ('gTileset_General', 'gTileset_Rustboro'),
            'fortree': ('gTileset_General', 'gTileset_Fortree'), 'facility': ('gTileset_General', 'gTileset_Facility'),
            'mauville': ('gTileset_General', 'gTileset_Mauville'),
            'lavaridge': ('gTileset_General', 'gTileset_Lavaridge'), 'fallarbor': ('gTileset_General', 'gTileset_Fallarbor'),
            'slateport': ('gTileset_General', 'gTileset_Slateport'), 'dewford': ('gTileset_General', 'gTileset_Dewford'),
            'pacifidlog': ('gTileset_General', 'gTileset_Pacifidlog'), 'lilycove': ('gTileset_General', 'gTileset_Lilycove'),
            'sheercliffs': ('gTileset_General', 'gTileset_SheerCliffs'),       # engine/sheerCliffs
            'cyclingroad': ('gTileset_General', 'gTileset_CyclingRoad'),       # engine/cyclingRoad
            'kantolandmarks': ('gTileset_General', 'gTileset_KantoLandmarks')}   # engine/kantoLandmarks
# the sets behind the doors (tools/overworld/buildCaveRules.py)
INSIDE = {'shadyforest': ('gTileset_General', 'gTileset_ShadyForest'), 'bricksewer': ('gTileset_General', 'gTileset_BrickSewer'), 'landfill': ('gTileset_General', 'gTileset_Landfill'), 'wastehall': ('gTileset_General', 'gTileset_WasteHall'), 'trickhousepuzzle': ('gTileset_Building', 'gTileset_TrickHousePuzzle'), 'insideship': ('gTileset_General', 'gTileset_InsideShip'), 'pacifidlog': TILESETS['pacifidlog'], 'cave': ('gTileset_General', 'gTileset_Cave'), 'icecave': ('gTileset_General', 'gTileset_IceCave'), 'volcanocave': ('gTileset_General', 'gTileset_VolcanoCave'), 'mirageruins': ('gTileset_General', 'gTileset_MirageRuins'), 'sewer': ('gTileset_General', 'gTileset_Sewer'), 'swamp': ('gTileset_General', 'gTileset_Swamp'), 'newmauvillehalls': ('gTileset_General', 'gTileset_NewMauvilleHalls'), 'mansionhalls': ('gTileset_General', 'gTileset_MansionHalls'), 'powerplanthalls': ('gTileset_General', 'gTileset_PowerPlantHalls'), 'dottedhole': ('gTileset_General', 'gTileset_DottedHole'), 'tanobychambers': ('gTileset_General', 'gTileset_TanobyChambers'), 'facility': TILESETS['facility'], 'rustboro': TILESETS['rustboro'], 'underwater': ('gTileset_General', 'gTileset_Underwater'), 'coralreef': ('gTileset_General', 'gTileset_CoralReef')}
SNOW = 'gTileset_GeneralSnow'         # engine/peakSnow: General in other colours, for a peak with snow
# Route 101's border (data/layouts/Route101/border.bin on the pinned engine): a 2x2 block of tree, General tiles
BORDER = {'metatile': [[468, 469], [476, 477]], 'collision': [[0, 0], [0, 0]], 'elevation': [[0, 0], [0, 0]]}
SIDE = {'N': 'up', 'S': 'down', 'W': 'left', 'E': 'right'}
DIRECTION = {'E': ('right', 'left'), 'S': ('down', 'up')}


class RegionError(Exception):
    pass


def addedSets(solved):
    """The engine patches a region needs because a square draws a metatile this project adds (engine/<set>/metatiles.json)."""
    out = []
    for name in sorted(os.listdir(ENGINE_SETS)):
        path = os.path.join(ENGINE_SETS, name, 'metatiles.json')
        if not os.path.exists(path):
            continue
        with open(path, encoding='utf-8') as f:
            added = json.load(f)
        ids = {m['id'] for m in added['metatiles']}
        drawn = [(q.get('secondary', solved['secondary']), q['blocks']) for q in solved['squares']] + [(f.get('secondary', i['secondary']), f['blocks']) for i in solved.get('interiors', []) for f in i['floors']] + [(d['seabed']['secondary'], d['seabed']['blocks']) for d in solved.get('dives', [])]
        # a tileset in colours of its own is needed even where only the tiles it copies are drawn
        if 'copyOf' in added and any(sec == added['secondary'] for sec, _ in drawn) or any(b & mf.METATILE_MASK in ids for sec, blocks in drawn if added['secondary'] in ('general', sec) for b in blocks):
            out += [name, *added.get('needs', [])]
    if any(f.get('snow') for i in solved.get('interiors', []) for f in i['floors']):
        out.append('peakSnow')
    return sorted(set(out))


def borderBlock(solved):
    ids = solved.get('border')
    return BORDER if ids is None else {'metatile': ids, 'collision': [[0, 0], [0, 0]], 'elevation': [[0, 0], [0, 0]]}


def mapNames(name, x, y, side=None):
    folder = f'{name}_{x}_{y}'.replace('-', 'm') + (f'_{side}' if side else '')          # a square past the plan's own edge: m1
    const = folder.upper()
    return folder, f'MAP_{const}', f'LAYOUT_{const}'


ENTERED, GROUP = 127, 255     # maps of a group the player may enter: the save keeps a map's number in a signed byte; maps in a group at all


def inGroups(group, entered, seen=()):
    """(map, its map group) for maps the player enters, and for those only seen past the edge, which may have the higher numbers."""
    groups = [entered[k:k + ENTERED] for k in range(0, len(entered), ENTERED)]
    seen = list(seen)
    while seen:
        if not groups or len(groups[-1]) == GROUP:
            groups.append([])
        free = GROUP - len(groups[-1])
        groups[-1], seen = groups[-1] + seen[:free], seen[free:]
    return [(m, group + (str(k + 1) if k else '')) for k, g in enumerate(groups) for m in g]


def splitBlocks(blocks, w, h):
    grids = {k: [[0]*w for _ in range(h)] for k in ('metatile', 'collision', 'elevation')}
    for i, b in enumerate(blocks):
        y, x = divmod(i, w)
        grids['metatile'][y][x] = b & mf.METATILE_MASK
        grids['collision'][y][x] = (b >> mf.COLLISION_SHIFT) & mf.COLLISION_MASK
        grids['elevation'][y][x] = (b >> mf.ELEVATION_SHIFT) & mf.ELEVATION_MASK
    return grids


def objectEvents(objects):
    """A floor's breakable rocks and boulders (overworld/solver/puzzles.js). A smashed rock stays gone and a pushed boulder stays put until
    the player leaves the floor, as in Emerald: the rocks' flags are the ones the engine clears on every entry."""
    out, rocks = [], 0
    for o in objects:
        rock = o['kind'] == 'rock'
        rocks += rock
        out.append({'graphics_id': 'OBJ_EVENT_GFX_BREAKABLE_ROCK' if rock else 'OBJ_EVENT_GFX_PUSHABLE_BOULDER', 'x': o['x'], 'y': o['y'], 'elevation': 3,
                    'movement_type': 'MOVEMENT_TYPE_LOOK_AROUND', 'movement_range_x': 0, 'movement_range_y': 0, 'trainer_type': 'TRAINER_TYPE_NONE',
                    'trainer_sight_or_berry_tree_id': '0', 'script': 'EventScript_RockSmash' if rock else 'EventScript_StrengthBoulder',
                    'flag': f'FLAG_TEMP_{0x10 + rocks:X}' if rock else '0'})
    if rocks > 15:
        raise RegionError(f'{rocks} breakable rocks on one floor; the engine has 15 flags for them')
    return out


def fallScripts(folder, below, callback):
    """The map scripts of a floor the player can fall through: the engine's own for a floor with holes, as Sky Pillar's, with its step callback for cracked ground
    (overworld/solver/pillar.js) or this project's for ice that breaks (ice.js, engine/iceCave). The player lands on the same spot of the map below."""
    return (f'\tmap_script MAP_SCRIPT_ON_FRAME_TABLE, CaveHole_CheckFallDownHole\n\tmap_script MAP_SCRIPT_ON_TRANSITION, {folder}_OnTransition\n'
            f'\tmap_script MAP_SCRIPT_ON_RESUME, {folder}_SetHoleWarp\n\t.byte 0\n\n{folder}_OnTransition:\n\tsetvar VAR_ICE_STEP_COUNT, 1\n\tend\n\n'
            f'{folder}_SetHoleWarp:\n\tsetstepcallback {callback}\n\tsetholewarp {below}\n\tend\n')


TRICK_CODES = ['humble', 'patient', 'dizzy', 'cunning', 'tireless', 'sneaky', 'dazzling', 'modest', 'bold']
TRICK_DOOR = (631, 523)                 # shut and open (rules-cave.json's trick)
TRICK_HOUSES = 8                        # the engine has a variable for each of Emerald's eight rooms; a house of ours needs one


def trickScripts(folder, f, house, room):
    """The scripts of a room of a trick house (overworld/solver/trick.js). As in Emerald, the scroll holds a secret code that opens the door at the far end,
    and the door stays open. One variable for each house: 2 * room + 1 once the room's scroll is read, 2 * room + 2 once its door is open. A floor button
    shuts its hole until the player leaves the room; once the door is open all of them stay shut."""
    var, read, opened = f'VAR_TRICK_HOUSE_PUZZLE_{house + 1}_STATE', 2*room + 1, 2*room + 2
    code = TRICK_CODES[(3*house + room) % len(TRICK_CODES)]
    (sx, sy), (dx, dy), buttons = f['scroll'], f['ways']['on'], f.get('buttons', [])
    temps = [f'VAR_TEMP_{n + 1}' for n in range(len(buttons))]
    out = f'\tmap_script MAP_SCRIPT_ON_TRANSITION, {folder}_OnTransition\n\tmap_script MAP_SCRIPT_ON_LOAD, {folder}_OnLoad\n\t.byte 0\n\n'
    out += f'{folder}_OnTransition:\n\tgoto_if_ge {var}, {opened}, {folder}_EventScript_AllShut\n\tend\n\n'
    out += f'{folder}_EventScript_AllShut:\n' + ''.join(f'\tsetvar {t}, 1\n' for t in temps) + '\tend\n\n'
    out += f'{folder}_OnLoad:\n' + ''.join(f'\tcall_if_eq {t}, 1, {folder}_EventScript_Press{n + 1}\n' for n, t in enumerate(temps))
    out += f'\tcall_if_lt {var}, {opened}, {folder}_EventScript_ShutDoor\n\tend\n\n'
    out += f'{folder}_EventScript_ShutDoor:\n\tsetmetatile {dx}, {dy}, {TRICK_DOOR[0]}, TRUE\n\treturn\n\n'
    for n, (b, t) in enumerate(zip(buttons, temps)):
        out += (f'{folder}_EventScript_Button{n + 1}::\n\tlockall\n\tsetvar {t}, 1\n\tplayse SE_PIN\n\tcall {folder}_EventScript_Press{n + 1}\n\tspecial DrawWholeMapView\n\treleaseall\n\tend\n\n'
                f'{folder}_EventScript_Press{n + 1}:\n\tsetmetatile {b["at"][0]}, {b["at"][1]}, METATILE_TrickHousePuzzle_Button_Pressed, FALSE\n'
                f'\tsetmetatile {b["hole"][0]}, {b["hole"][1]}, METATILE_TrickHousePuzzle_Door_Shuttered, FALSE\n\treturn\n\n')
    out += (f'{folder}_EventScript_Scroll::\n\tlockall\n\tgoto_if_ge {var}, {read}, {folder}_EventScript_ReadAgain\n\tsetvar {var}, {read}\n\tplayse SE_SELECT\n'
            f'\tmsgbox {folder}_Text_FoundScroll, MSGBOX_DEFAULT\n\treleaseall\n\tend\n\n{folder}_EventScript_ReadAgain:\n\tmsgbox {folder}_Text_ReadAgain, MSGBOX_DEFAULT\n\treleaseall\n\tend\n\n'
            f'{folder}_EventScript_Door::\n\tlockall\n\tgoto_if_ge {var}, {opened}, {folder}_EventScript_DoorIsOpen\n\tgoto_if_eq {var}, {read}, {folder}_EventScript_OpenDoor\n'
            f'\tmsgbox {folder}_Text_Locked, MSGBOX_DEFAULT\n\treleaseall\n\tend\n\n{folder}_EventScript_DoorIsOpen:\n\treleaseall\n\tend\n\n'
            f'{folder}_EventScript_OpenDoor:\n\tmsgbox {folder}_Text_Opened, MSGBOX_DEFAULT\n\tsetvar {var}, {opened}\n\tplayse SE_PIN\n\tsetmetatile {dx}, {dy}, {TRICK_DOOR[1]}, FALSE\n\tspecial DrawWholeMapView\n\treleaseall\n\tend\n\n'
            f'{folder}_Text_FoundScroll:\n\t.string "{{PLAYER}} found a scroll with a\\n"\n\t.string "secret code on it.\\p"\n\t.string "“TRICK MASTER is {code}.”$"\n\n'
            f'{folder}_Text_ReadAgain:\n\t.string "The scroll says:\\n"\n\t.string "“TRICK MASTER is {code}.”$"\n\n'
            f'{folder}_Text_Locked:\n\t.string "The door is locked. It has a space\\n"\n\t.string "to write a secret code in.$"\n\n'
            f'{folder}_Text_Opened:\n\t.string "{{PLAYER}} wrote the secret code on\\n"\n\t.string "the door.\\p"\n\t.string "“TRICK MASTER is {code}.”\\p"\n\t.string "The lock clicked open!$"\n')
    events = [{'type': 'sign', 'x': x, 'y': y, 'elevation': 0, 'player_facing_dir': 'BG_EVENT_PLAYER_FACING_ANY', 'script': f'{folder}_EventScript_{what}'} for (x, y), what in (((sx, sy), 'Scroll'), ((dx, dy), 'Door'))]
    steps = [{'type': 'trigger', 'x': b['at'][0], 'y': b['at'][1], 'elevation': 3, 'var': t, 'var_value': '0', 'script': f'{folder}_EventScript_Button{n + 1}'} for n, (b, t) in enumerate(zip(buttons, temps))]
    return out, events, steps


def insideMaps(solved, names, name):
    """The floors behind the landmark doors (overworld/solver/interiors.js), joined by warps: the doorway to the way out of the
    first floor, each ladder to its other end. Returns the maps, each landmark's list of floors for the package, and the
    warp each square's doorway needs."""
    maps, floorsOf, doors, houses = [], {}, {}, 0
    for inside in solved.get('interiors', []):
        q = solved['squares'][inside['square']]
        ids = [f'{names[inside["square"]][0]}_{f["name"]}' for f in inside['floors']]
        const = [i.upper() for i in ids]
        door = q['landmark']['door']
        house, houses = houses, houses + ('puzzle' in inside['floors'][0])
        if houses > TRICK_HOUSES:
            raise RegionError(f'more than {TRICK_HOUSES} trick houses; the engine has a variable for each')
        # a floor's warps: 0 is the way back (out of the first floor, down or up a ladder on the others), 1 the way on
        for k, (f, folder, c) in enumerate(zip(inside['floors'], ids, const)):
            ways = [('out' if k == 0 else 'back', names[inside['square']][1] if k == 0 else f'MAP_{const[k - 1]}', 0 if k == 0 else 1)]
            if 'on' in f['ways']:
                ways.append(('on', f'MAP_{const[k + 1]}' if k + 1 < len(ids) else names[inside['square']][1], 0))          # behind a trick house's last door the player is out in front
            if 'exit' in f['ways']:                 # the second way out, at another square's door
                ways.append(('exit', names[inside['exit']][1], 0))
                x, y = solved['squares'][inside['exit']]['landmark']['door']
                doors[inside['exit']] = {'x': x, 'y': y, 'elevation': 0, 'dest_map': f'MAP_{c}', 'dest_warp_id': str(len(ways) - 1)}
            under = f'MAP_{const[k - 1 if inside["goes"] == "up" else k + 1]}' if 'thinIce' in f or 'cracks' in f else None
            fall = {'scripts': fallScripts(folder, under, 'STEP_CB_THIN_ICE' if 'thinIce' in f else 'STEP_CB_CRACKED_FLOOR')} if under else {}
            if 'switches' in f:                     # every barrier as the last statue or button pressed left it (engine/statueSwitches)
                fall = {'scripts': '\tmap_script MAP_SCRIPT_ON_LOAD, StatueSwitch_OnLoad\n\t.byte 0\n'}
            if 'thinIce' in f:
                f['thinIce']['below'] = under
            if f.get('locked'):                     # doors that say they are locked (overworld/solver/wreck.js)
                fall = {'scripts': f'\t.byte 0\n\n{folder}_EventScript_LockedDoor::\n\tmsgbox {folder}_Text_LockedDoor, MSGBOX_SIGN\n\tend\n\n{folder}_Text_LockedDoor:\n\t.string "The door is locked.$"\n'}
            if f.get('drain'):
                fall = {'scripts': MURK_SCRIPTS}
            if f.get('tide'):
                fall = {'scripts': tideScripts(folder, f['tide'])}
            if f.get('scrap'):
                fall = {'scripts': SCRAP_SCRIPTS}
            if f.get('hold'):
                fall = {'scripts': HOLD_SCRIPTS}
            if f.get('roost'):                      # never on a floor with scripts of its own
                fall = {'scripts': ROOST_SCRIPTS}
            signs, triggers, balls = [], [], []
            if 'puzzle' in f:
                scripts, signs, triggers = trickScripts(folder, f, house, k)
                fall = {'scripts': scripts}
                if 'reward' in f:
                    balls = [itemBall(inside['item'], f['reward'], len(solved.get('dives', [])) + house)]
            own, border = f.get('secondary', inside['secondary']), f.get('border', inside['border'])
            maps.append({
                'format': mf.MAP_FORMAT, **fall,
                'map': {
                    'id': f'MAP_{c}', 'name': folder, 'layout': f'LAYOUT_{c}',
                    'music': f.get('music', inside['music']), 'region': 'REGION_HOENN', 'region_map_section': 'MAPSEC_ROUTE_101',
                    'requires_flash': False, 'weather': 'WEATHER_SUNNY' if f.get('outdoor') else 'WEATHER_FOG_HORIZONTAL' if f.get('fog') else 'WEATHER_SHADE' if f.get('weather') == 'shade' else 'WEATHER_NONE',
                    'map_type': 'MAP_TYPE_ROUTE' if f.get('outdoor') or inside['goes'] == 'level' else 'MAP_TYPE_UNDERGROUND',
                    'allow_cycling': True, 'allow_escaping': True, 'allow_running': True, 'show_map_name': False,
                    'battle_scene': 'MAP_BATTLE_SCENE_NORMAL', 'connections': None, 'object_events': objectEvents(f.get('objects', [])) + balls + (roostPeople(f['roost']) if f.get('roost') else []) + (scrapPeople(f['scrap']) if f.get('scrap') else []) + (murkPeople(f['drain']) if f.get('drain') else []) + (tidePeople(f['tide']) if f.get('tide') else []) + (holdPeople(f['hold']) if f.get('hold') else []),
                    'warp_events': [{'x': f['ways'][w][0], 'y': f['ways'][w][1], 'elevation': 0, 'dest_map': to, 'dest_warp_id': str(n)}
                                    for w, to, n in ways] + [           # a gate is two tiles wide; whoever comes in stands on the first
                                        {'x': f['ways'][w][0] + 1, 'y': f['ways'][w][1], 'elevation': 0, 'dest_map': to, 'dest_warp_id': str(n)}
                                        for w, to, n in ways if w in f.get('gates', {})] + [       # doors between two parts of this map
                                            {'x': d['at'][0], 'y': d['at'][1], 'elevation': 0, 'dest_map': f'MAP_{c}', 'dest_warp_id': str(len(ways) + len(f.get('gates', {})) + next(i for i, o in enumerate(f['doors']) if o['from'] == d['to']))}
                                            for d in f.get('doors', [])] + [       # warp pads, each to its other one
                                                {'x': at[0], 'y': at[1], 'elevation': 0, 'dest_map': f'MAP_{c}', 'dest_warp_id': str(len(ways) + len(f.get('gates', {})) + 2*n + 1 - i)}
                                                for n, pair in enumerate(f.get('pads', [])) for i, at in enumerate(pair)],
                    'coord_events': [{'type': 'trigger', 'x': b['x'], 'y': b['y'], 'elevation': 3, 'var': 'VAR_TEMP_1', 'var_value': '0',          # always 0 here: the script looks at the flag
                                      'script': f'StatueSwitch_EventScript_{("Green", "Blue")[b["sets"]]}Button'} for b in f.get('switches', {}).get('buttons', [])] + triggers,
                    'bg_events': [{'type': 'sign', 'x': s['x'], 'y': s['y'], 'elevation': 0, 'player_facing_dir': 'BG_EVENT_PLAYER_FACING_ANY',
                                                       'script': 'StatueSwitch_EventScript_Statue'} for s in f.get('switches', {}).get('statues', [])] + [
                                      {'type': 'sign', 'x': x, 'y': y, 'elevation': 0, 'player_facing_dir': 'BG_EVENT_PLAYER_FACING_ANY', 'script': f'{folder}_EventScript_LockedDoor'} for x, y in f.get('locked', [])] + signs,
                },
                'layout': {'id': f'LAYOUT_{c}', 'name': f'{folder}_Layout', 'width': f['w'], 'height': f['h'],
                           'primary_tileset': SNOW if f.get('snow') else INSIDE[own][0], 'secondary_tileset': INSIDE[own][1], 'layout_version': 'emerald'},
                'blocks': splitBlocks(f['blocks'], f['w'], f['h']),
                'border': {'metatile': [border[:2], border[2:]] if isinstance(border, list) else [[border]*2]*2, 'collision': [[1, 1], [1, 1]], 'elevation': [[0, 0], [0, 0]]},
            })
        if 'seabed' in inside:                      # under its floor, tile for tile: the engine's own dive and emerge connections join them
            b, floor = inside['seabed'], maps[inside['seabed']['floor'] - len(ids)]
            folder = f'{names[inside["square"]][0]}_{b["name"]}'
            c = folder.upper()
            floor['map']['connections'] = [{'map': f'MAP_{c}', 'offset': 0, 'direction': 'dive'}]
            maps.append({
                'format': mf.MAP_FORMAT,
                'map': {
                    'id': f'MAP_{c}', 'name': folder, 'layout': f'LAYOUT_{c}', 'music': b['music'], 'region': 'REGION_HOENN', 'region_map_section': 'MAPSEC_ROUTE_101',
                    'requires_flash': False, 'weather': 'WEATHER_UNDERWATER_BUBBLES', 'map_type': 'MAP_TYPE_UNDERWATER',
                    'allow_cycling': True, 'allow_escaping': False, 'allow_running': True, 'show_map_name': False, 'battle_scene': 'MAP_BATTLE_SCENE_NORMAL',
                    'connections': [{'map': floor['map']['id'], 'offset': 0, 'direction': 'emerge'}],
                    'object_events': [], 'warp_events': [], 'coord_events': [], 'bg_events': [],
                },
                'layout': {'id': f'LAYOUT_{c}', 'name': f'{folder}_Layout', 'width': b['w'], 'height': b['h'],
                           'primary_tileset': INSIDE[b['secondary']][0], 'secondary_tileset': INSIDE[b['secondary']][1], 'layout_version': 'emerald'},
                'blocks': splitBlocks(b['blocks'], b['w'], b['h']),
                'border': {'metatile': [[b['border']]*2]*2, 'collision': [[1, 1], [1, 1]], 'elevation': [[0, 0], [0, 0]]},
            })
            inside['floors'][b['floor']]['dive']['map'] = f'MAP_{c}'
        floorsOf[inside['square']] = [{'map': f'MAP_{c}', 'name': f['name'], 'ways': f['ways'], **{k: f[k] for k in ('bridges', 'lakes', 'ledges', 'surfWay', 'outdoor', 'snow', 'fog', 'mood', 'objects', 'nooks', 'dive', 'rinks', 'thinIce', 'cracks', 'doors', 'locked', 'gates', 'sides', 'switches', 'stairs', 'stairsOut', 'shrines', 'puzzle', 'scroll', 'buttons', 'pads', 'reward', 'roost', 'scrap', 'drain', 'tide', 'hold') if k in f}} for c, f in zip(const, inside['floors'])]
        doors[inside['square']] = {'x': door[0], 'y': door[1], 'elevation': 0, 'dest_map': f'MAP_{const[0]}', 'dest_warp_id': '0'}
    return maps, floorsOf, doors


# The rewards' flags are the first item balls' of Hoenn, whose maps no region leads to: an item that is taken stays taken
REWARD_FLAGS = ['ROUTE_102_POTION', 'ROUTE_116_X_SPECIAL', 'ROUTE_104_PP_UP', 'ROUTE_105_IRON', 'ROUTE_106_PROTEIN', 'ROUTE_109_PP_UP', 'ROUTE_110_RARE_CANDY', 'ROUTE_110_DIRE_HIT', 'ROUTE_111_TM_SANDSTORM', 'ROUTE_111_STARDUST',
                'ROUTE_111_HP_UP', 'ROUTE_112_NUGGET', 'ROUTE_113_MAX_ETHER', 'ROUTE_113_SUPER_REPEL', 'ROUTE_114_RARE_CANDY', 'ROUTE_114_PROTEIN', 'ROUTE_115_SUPER_POTION', 'ROUTE_115_TM_FOCUS_PUNCH', 'ROUTE_115_IRON', 'ROUTE_116_ETHER']


CLIFF_ITEMS = ['ITEM_STAR_PIECE', 'ITEM_RARE_CANDY', 'ITEM_NUGGET', 'ITEM_PP_UP']         # what lies on top of a sheer cliff, in turn: the way up asks for Rock Climb


def itemBall(item, spot, n, elevation=3):
    if n >= len(REWARD_FLAGS):
        raise RegionError(f'more than {len(REWARD_FLAGS)} rewards; tools/export/solvedRegion.py has a flag for each')
    return {'graphics_id': 'OBJ_EVENT_GFX_ITEM_BALL', 'x': spot[0], 'y': spot[1], 'elevation': elevation, 'movement_type': 'MOVEMENT_TYPE_LOOK_AROUND', 'movement_range_x': 1, 'movement_range_y': 1,
            'trainer_type': 'TRAINER_TYPE_NONE', 'trainer_sight_or_berry_tree_id': item, 'script': 'Common_EventScript_FindItem', 'flag': f'FLAG_ITEM_{REWARD_FLAGS[n]}'}


def diveMaps(solved, names):
    """What lies under the dive spots (overworld/solver/diveSpot.js): the seabed, tile for tile under its square, joined by the engine's own dive and
    emerge connections; behind its cave mouth the way up to the hidden rooms, joined by scripts as Emerald joins the Sealed Chamber. Returns the maps,
    {square: its dive for the package} and the reward that lies on a square itself."""
    maps, diveOf, lying = [], {}, {}

    def add(folder, room, weather, mapType, **own):
        c = folder.upper()
        warps = [{'x': x, 'y': y, 'elevation': 0, 'dest_map': to, 'dest_warp_id': '0'} for (x, y), to in own.get('warps', [])]
        maps.append({
            'format': mf.MAP_FORMAT, **({'scripts': own['scripts']} if 'scripts' in own else {}),
            'map': {
                'id': f'MAP_{c}', 'name': folder, 'layout': f'LAYOUT_{c}', 'music': room['music'], 'region': 'REGION_HOENN', 'region_map_section': 'MAPSEC_ROUTE_101',
                'requires_flash': False, 'weather': weather, 'map_type': mapType,
                'allow_cycling': True, 'allow_escaping': False, 'allow_running': True, 'show_map_name': False, 'battle_scene': 'MAP_BATTLE_SCENE_NORMAL',
                'connections': own.get('connections'), 'object_events': own.get('objects', []), 'warp_events': warps, 'coord_events': [], 'bg_events': [],
            },
            'layout': {'id': f'LAYOUT_{c}', 'name': f'{folder}_Layout', 'width': room['w'], 'height': room['h'],
                       'primary_tileset': INSIDE[room['secondary']][0], 'secondary_tileset': INSIDE[room['secondary']][1], 'layout_version': 'emerald'},
            'blocks': splitBlocks(room['blocks'], room['w'], room['h']),
            'border': {'metatile': [[room['border']]*2]*2, 'collision': [[1, 1], [1, 1]], 'elevation': [[0, 0], [0, 0]]},
        })

    def surfacing(folder, to, spot):
        """A diver goes up or down here to one spot of another map, wherever on this one."""
        return f'\tmap_script MAP_SCRIPT_ON_DIVE_WARP, {folder}_OnDive\n\t.byte 0\n\n{folder}_OnDive:\n\tsetdivewarp {to}, {spot[0]}, {spot[1]}\n\tend\n'
    for n, d in enumerate(solved.get('dives', [])):
        folder, own, _ = names[d['square']]
        sea = ('WEATHER_UNDERWATER_BUBBLES', 'MAP_TYPE_UNDERWATER')
        bed, item = f'{folder}_{d["seabed"]["name"]}', itemBall(d['item'], d.get('reward') or d['rooms'][-1]['reward'], n)
        about = {'look': d['look'], 'map': f'MAP_{bed.upper()}'}
        up, task = [{'map': own, 'offset': 0, 'direction': 'emerge'}], {'scripts': SEA_FLOOR_SCRIPTS, 'objects': trapPeople(d['traps'])} if d.get('traps') else {}
        if d['look'] == 'cove':
            add(bed, d['seabed'], *sea, connections=up, **task)
            lying[d['square']] = item
            diveOf[d['square']] = {**about, 'reward': d['reward']}
            continue
        way, (outer, inner) = d['passage'], d['rooms']
        under, first, last = (f'{folder}_{r["name"]}' for r in (way, outer, inner))
        add(bed, d['seabed'], *sea, connections=up, warps=[(d['seabed']['mouth'], f'MAP_{under.upper()}')], **task)
        add(under, way, *sea, warps=[(way['back'], f'MAP_{bed.upper()}')], scripts=surfacing(under, f'MAP_{first.upper()}', outer['up']))
        add(first, outer, 'WEATHER_NONE', 'MAP_TYPE_UNDERGROUND', warps=[(outer['ways']['on'], f'MAP_{last.upper()}')], scripts=surfacing(first, f'MAP_{under.upper()}', way['up']))
        add(last, inner, 'WEATHER_NONE', 'MAP_TYPE_UNDERGROUND', warps=[(inner['ways']['back'], f'MAP_{first.upper()}')], objects=[item])
        diveOf[d['square']] = {**about, 'mouth': d['seabed']['mouth'], 'passage': {'map': f'MAP_{under.upper()}', 'back': way['back'], 'up': way['up']},
                               'rooms': [{'map': f'MAP_{first.upper()}', 'up': outer['up'], 'on': outer['ways']['on']}, {'map': f'MAP_{last.upper()}', 'back': inner['ways']['back'], 'reward': inner['reward']}]}
    return maps, diveOf, lying


LOT_PATCHES = ['restorationTasks', 'regionBlock', 'projectConfig']      # in this order, after every set with a tileset: the task needs the wild tables the block brings


def jobLot(name, const):
    """The map of the paid lot (engine/restorationTasks, the job lot): 16 squares of 4x4 tiles among trees, and a path that takes the player back to the town they came from."""
    w, h, path, (x0, y0) = 22, 26, (10, 11), (3, 4)
    ground = lambda x, y: 2 <= x < w - 2 and 2 <= y < h - 3 or x in path and y >= 2      # noqa: E731
    blocks = [1 | 3 << 12 if ground(x, y) else (0xC6 + (x + y) % 2) | 1 << 10 for y in range(h) for x in range(w)]
    folder, person = f'{name}_JobLot', gardener({'gardener': (13, 21)})
    return {'format': mf.MAP_FORMAT,
            'scripts': f'\tmap_script MAP_SCRIPT_ON_TRANSITION, Job_OnTransition\n\tmap_script MAP_SCRIPT_ON_LOAD, {folder}_OnLoad\n\t.byte 0\n\n{folder}_OnLoad:\n\tsetvar VAR_LOT_CORNER, {x0} + {y0} * 256\n\tsetvar VAR_LOT_SIZE, 16 + 16 * 256\n\tgoto Depaving_OnLoad\n',
            'map': {'id': f'MAP_{const}', 'name': folder, 'layout': f'LAYOUT_{const}', 'music': 'MUS_ROUTE101', 'region': 'REGION_HOENN', 'region_map_section': 'MAPSEC_ROUTE_101', 'requires_flash': False,
                    'weather': 'WEATHER_SUNNY', 'map_type': 'MAP_TYPE_ROUTE', 'allow_cycling': True, 'allow_escaping': False, 'allow_running': True, 'show_map_name': False, 'battle_scene': 'MAP_BATTLE_SCENE_NORMAL', 'connections': None,
                    'object_events': [{**person, 'graphics_id': 'OBJ_EVENT_GFX_HIKER', 'script': 'Job_EventScript_Foreman'}], 'warp_events': [],
                    'coord_events': [{'type': 'trigger', 'x': x, 'y': h - 2, 'elevation': 3, 'var': 'VAR_TEMP_1', 'var_value': '0', 'script': 'Job_EventScript_Leave'} for x in path], 'bg_events': []},
            'layout': {'id': f'LAYOUT_{const}', 'name': f'{folder}_Layout', 'width': w, 'height': h, 'primary_tileset': 'gTileset_General', 'secondary_tileset': 'gTileset_Petalburg', 'layout_version': 'emerald'},
            'blocks': splitBlocks(blocks, w, h), 'border': splitBlocks([0xC6, 0xC7, 0xC7, 0xC6], 2, 2)}


def lotScripts(folder, lot, job):
    """The load script of a town with an abandoned parking lot (overworld/solver/lots.js), for engine/restorationTasks to pave its park over."""
    return (f'\tmap_script MAP_SCRIPT_ON_LOAD, {folder}_OnLoad\n\t.byte 0\n\n{folder}_OnLoad:\n\tsetvar VAR_LOT_CORNER, {lot["x"]} + {lot["y"]} * 256\n'
            f'\tsetvar VAR_LOT_SIZE, {lot["w"]} + {lot["h"]} * 256\n\tsetvar VAR_JOB_LOT, {job}\n\tgoto Depaving_OnLoad\n')


def gardener(lot):
    x, y = lot['gardener']
    return {'graphics_id': 'OBJ_EVENT_GFX_EXPERT_F', 'x': x, 'y': y, 'elevation': 3, 'movement_type': 'MOVEMENT_TYPE_LOOK_AROUND', 'movement_range_x': 0, 'movement_range_y': 0,
            'trainer_type': 'TRAINER_TYPE_NONE', 'trainer_sight_or_berry_tree_id': '0', 'script': 'Depaving_EventScript_Gardener', 'flag': '0'}


def logScripts():
    """The scripts of a forest map with fallen logs (overworld/solver/logs.js), for engine/restorationTasks to close the ones that aren't carved yet."""
    return '\tmap_script MAP_SCRIPT_ON_TRANSITION, HollowLogs_OnTransition\n\tmap_script MAP_SCRIPT_ON_LOAD, HollowLogs_OnLoad\n\t.byte 0\n'


def logPeople(logs):
    """Whoever asks for help, and a newcomer in the middle of every log: who it is, and whether it has moved in, the game decides."""
    person = lambda gfx, x, y, movement, script, flag: {
        'graphics_id': gfx, 'x': x, 'y': y, 'elevation': 3, 'movement_type': movement, 'movement_range_x': 0, 'movement_range_y': 0,
        'trainer_type': 'TRAINER_TYPE_NONE', 'trainer_sight_or_berry_tree_id': '0', 'script': script, 'flag': flag}
    return [person('OBJ_EVENT_GFX_BUG_CATCHER', *logs['catcher'], 'MOVEMENT_TYPE_LOOK_AROUND', 'HollowLogs_EventScript_Catcher', '0')] + \
           [person(f'OBJ_EVENT_GFX_VAR_{i}', x + 1, y, 'MOVEMENT_TYPE_FACE_DOWN', 'HollowLogs_EventScript_Newcomer', f'FLAG_TEMP_{0x1C + i:X}') for i, (x, y) in enumerate(logs['at'])]


def meadowScripts(folder, meadow):
    """The load script of a map with an overgrown meadow (overworld/solver/meadows.js), for engine/restorationTasks to draw the growth over it."""
    return (f'\tmap_script MAP_SCRIPT_ON_LOAD, {folder}_OnLoad\n\t.byte 0\n\n{folder}_OnLoad:\n\tsetvar VAR_MEADOW_CORNER, {meadow["x"]} + {meadow["y"]} * 256\n'
            f'\tsetvar VAR_MEADOW_SIZE, {meadow["w"]} + {meadow["h"]} * 256\n\tgoto Meadow_EventScript_OnLoad\n')


def picnicker(meadow):
    x, y = meadow['asker']
    return {**gardener({'gardener': (x, y)}), 'graphics_id': 'OBJ_EVENT_GFX_PICNICKER', 'script': 'Meadow_EventScript_Picnicker'}


LAKE_SCRIPTS = '\tmap_script MAP_SCRIPT_ON_TRANSITION, Lake_OnTransition\n\tmap_script MAP_SCRIPT_ON_LOAD, Lake_EventScript_OnLoad\n\t.byte 0\n'


def lakePeople(lake):
    """Whoever asks for help at a muddy lake (overworld/solver/lakes.js), and the Pokemon that stir it up: who they are, and whether they still do, the game decides."""
    person = gardener({'gardener': lake['angler']})
    return [{**person, 'graphics_id': 'OBJ_EVENT_GFX_FISHERMAN', 'script': 'Lake_EventScript_Fisher'}] + \
           [{**person, 'graphics_id': f'OBJ_EVENT_GFX_VAR_{i}', 'x': x, 'y': y, 'elevation': 1, 'script': 'Lake_EventScript_Stirrer', 'flag': f'FLAG_TEMP_{0x1C + i:X}'} for i, (x, y) in enumerate(lake['stirrers'])]


REEF_SCRIPTS = '\tmap_script MAP_SCRIPT_ON_TRANSITION, Reef_OnTransition\n\tmap_script MAP_SCRIPT_ON_LOAD, Reef_EventScript_OnLoad\n\t.byte 0\n'


def reefPeople(reef):
    """Whoever asks for help at a bitten reef (overworld/solver/reefs.js), its raiders, and in the same places the builders that come after them."""
    person = gardener({'gardener': reef['asker']})
    swimmer = lambda i, k, flag, script: {**person, 'graphics_id': f'OBJ_EVENT_GFX_VAR_{k + i}', 'x': reef['raiders'][i][0], 'y': reef['raiders'][i][1], 'elevation': 1, 'script': script, 'flag': f'FLAG_TEMP_{flag + i:X}'}      # noqa: E731
    return [{**person, 'graphics_id': 'OBJ_EVENT_GFX_SAILOR', 'script': 'Reef_EventScript_Sailor'}] + \
           [swimmer(i, 0, 0x1C, 'Reef_EventScript_Raider') for i in range(len(reef['raiders']))] + [swimmer(i, 3, 0x19, 'HollowLogs_EventScript_Newcomer') for i in range(len(reef['raiders']))]


SCRAP_SCRIPTS = '\tmap_script MAP_SCRIPT_ON_TRANSITION, Scrap_OnTransition\n\tmap_script MAP_SCRIPT_ON_LOAD, Scrap_EventScript_OnLoad\n\t.byte 0\n'


def scrapPeople(scrap):
    """Whoever asks for help in a mine full of scrap (overworld/solver/scraps.js), the heaps, and the scrap eaters, who end up where the pit was: who they are, and whether they are there, the game decides."""
    person, (x, y) = gardener({'gardener': scrap['miner']}), scrap['pit']
    return [{**person, 'graphics_id': 'OBJ_EVENT_GFX_HIKER', 'script': 'Scrap_EventScript_Miner'}] + \
           [{**person, 'graphics_id': 'OBJ_EVENT_GFX_SCRAP_HEAP', 'x': i, 'y': j, 'movement_type': 'MOVEMENT_TYPE_NONE', 'script': 'Scrap_EventScript_Heap', 'flag': f'FLAG_TEMP_{0x1C + k:X}'} for k, (i, j) in enumerate(scrap['heaps'])] + \
           [{**person, 'graphics_id': f'OBJ_EVENT_GFX_VAR_{k}', 'x': x + i, 'y': y + j, 'script': 'HollowLogs_EventScript_Newcomer', 'flag': f'FLAG_TEMP_{0x19 + k:X}'} for k, (i, j) in enumerate(((0, 0), (2, 0), (1, 1)))]


MURK_SCRIPTS = '\tmap_script MAP_SCRIPT_ON_TRANSITION, Murk_OnTransition\n\tmap_script MAP_SCRIPT_ON_LOAD, Murk_EventScript_OnLoad\n\t.byte 0\n'


def murkPeople(drain):
    """Whoever asks for help at a sewer's clogged corridor (overworld/solver/drains.js), and the junk in it. The game counts on its order."""
    person = gardener({'gardener': drain['worker']})
    return [{**person, 'graphics_id': 'OBJ_EVENT_GFX_WORKER_M', 'script': 'Murk_EventScript_Worker'}] + \
           [{**person, 'graphics_id': f'OBJ_EVENT_GFX_JUNK_{("TYRE", "CAN", "BOOT")[k % 3]}', 'x': x, 'y': y, 'movement_type': 'MOVEMENT_TYPE_NONE', 'script': 'Murk_EventScript_Junk', 'flag': f'FLAG_TEMP_{0x19 + k:X}'} for k, (x, y) in enumerate(drain['junk'])]


SHORE_SCRIPTS = '\tmap_script MAP_SCRIPT_ON_TRANSITION, Shore_OnTransition\n\tmap_script MAP_SCRIPT_ON_LOAD, Shore_EventScript_OnLoad\n\t.byte 0\n'


def shorePeople(shore):
    """Whoever asks for help at a littered bank (overworld/solver/shores.js), and the heaps of trash: what is left of each, and who is under it, the game decides."""
    person = gardener({'gardener': shore['asker']})
    return [{**person, 'graphics_id': 'OBJ_EVENT_GFX_TUBER_F', 'script': 'Shore_EventScript_Tuber'}] + \
           [{**person, 'graphics_id': f'OBJ_EVENT_GFX_VAR_{k}', 'x': x, 'y': y, 'movement_type': 'MOVEMENT_TYPE_FACE_DOWN', 'script': 'Shore_EventScript_Heap', 'flag': f'FLAG_TEMP_{0x19 + k:X}'} for k, (x, y) in enumerate(shore['heaps'])]


RIVER_SCRIPTS = '\tmap_script MAP_SCRIPT_ON_TRANSITION, River_OnTransition\n\tmap_script MAP_SCRIPT_ON_LOAD, River_EventScript_OnLoad\n\t.byte 0\n'


def riverPeople(river):
    """Whoever asks for help at a river full of trash (overworld/solver/rivers.js), and the piles, two objects each: the first can be who hides in it, the game decides."""
    person, kinds = gardener({'gardener': river['asker']}), ('POT', 'CRATE', 'BOX')
    piece = lambda k, x, y, graphics: {**person, 'graphics_id': f'OBJ_EVENT_GFX_{graphics}', 'x': x, 'y': y, 'elevation': 1, 'movement_type': 'MOVEMENT_TYPE_NONE', 'script': 'River_EventScript_Pile', 'flag': f'FLAG_TEMP_{0x19 + k:X}'}      # noqa: E731
    return [{**person, 'graphics_id': 'OBJ_EVENT_GFX_CAMPER', 'script': 'River_EventScript_Camper'}] + \
           [piece(k, x, y, f'FLOATING_{kinds[(k + 1) % 3]}' if n else f'VAR_{k}') for k, pile in enumerate(river['piles']) for n, (x, y) in enumerate(pile)]


OCEAN_SCRIPTS = '\tmap_script MAP_SCRIPT_ON_TRANSITION, Ocean_OnTransition\n\tmap_script MAP_SCRIPT_ON_LOAD, Ocean_EventScript_OnLoad\n\t.byte 0\n'


def oceanPeople(net):
    """Whoever asks for help at a lost net in the open ocean (overworld/solver/oceans.js), on the water too, and the Pokemon caught in it: who that is, the game decides."""
    person, (x, y) = {**gardener({'gardener': net['asker']}), 'elevation': 1}, net['middle']
    return [{**person, 'graphics_id': 'OBJ_EVENT_GFX_SWIMMER_M', 'script': 'Ocean_EventScript_Swimmer'},
            {**person, 'graphics_id': 'OBJ_EVENT_GFX_VAR_0', 'x': x, 'y': y, 'script': '0x0', 'flag': 'FLAG_TEMP_1C'}]


SEA_FLOOR_SCRIPTS = '\tmap_script MAP_SCRIPT_ON_TRANSITION, SeaFloor_OnTransition\n\tmap_script MAP_SCRIPT_ON_LOAD, SeaFloor_EventScript_OnLoad\n\t.byte 0\n'


def trapPeople(traps):
    """The lost traps on the deep sea floor (overworld/solver/lostTraps.js), two objects each: the trap, in front of who is in it. Who that is, the game decides."""
    piece = lambda k, graphics: {**gardener({'gardener': traps[k]}), 'graphics_id': f'OBJ_EVENT_GFX_{graphics}', 'movement_type': 'MOVEMENT_TYPE_FACE_DOWN', 'script': 'SeaFloor_EventScript_Trap', 'flag': f'FLAG_TEMP_{0x19 + k:X}'}      # noqa: E731
    return [piece(k, graphics) for k in range(len(traps)) for graphics in ('LOST_TRAP', f'VAR_{k}')]


HEATH_SCRIPTS = '\tmap_script MAP_SCRIPT_ON_TRANSITION, Heath_OnTransition\n\tmap_script MAP_SCRIPT_ON_LOAD, Heath_EventScript_OnLoad\n\t.byte 0\n'


def heathPeople(heath):
    """Whoever asks for help at the bare ground of a shrubland (overworld/solver/heaths.js), and the mounds over its seeds."""
    person = gardener({'gardener': heath['asker']})
    return [{**person, 'graphics_id': 'OBJ_EVENT_GFX_OLD_WOMAN', 'script': 'Heath_EventScript_OldWoman'}] + \
           [{**person, 'graphics_id': 'OBJ_EVENT_GFX_SEED_MOUND', 'x': x, 'y': y, 'movement_type': 'MOVEMENT_TYPE_NONE', 'script': 'Heath_EventScript_Mound', 'flag': f'FLAG_TEMP_{0x19 + k:X}'} for k, (x, y) in enumerate(heath['mounds'])]


MARSH_SCRIPTS = '\tmap_script MAP_SCRIPT_ON_TRANSITION, Marsh_OnTransition\n\tmap_script MAP_SCRIPT_ON_LOAD, Marsh_EventScript_OnLoad\n\t.byte 0\n'


def marshPeople(marsh):
    """Whoever asks for help at a drained marsh (overworld/solver/marshes.js), and the logs above its ditches. The game finds the plots by them."""
    person = gardener({'gardener': marsh['asker']})
    return [{**person, 'graphics_id': 'OBJ_EVENT_GFX_LITTLE_BOY', 'script': 'Marsh_EventScript_Boy'}] + \
           [{**person, 'graphics_id': 'OBJ_EVENT_GFX_MARSH_LOG', 'x': x, 'y': y, 'movement_type': 'MOVEMENT_TYPE_NONE', 'script': 'Marsh_EventScript_Log', 'flag': f'FLAG_TEMP_{0x19 + k:X}'} for k, (x, y) in enumerate(marsh['logs'])]


FLAT_SCRIPTS = '\tmap_script MAP_SCRIPT_ON_TRANSITION, Flat_OnTransition\n\tmap_script MAP_SCRIPT_ON_LOAD, Flat_EventScript_OnLoad\n\t.byte 0\n'


def flatPeople(flat):
    """Whoever asks for help at a mudflat eaten bare (overworld/solver/marshes.js), and the holes in it, each of which can be who comes out. The game finds the plots by them."""
    person = gardener({'gardener': flat['asker']})
    return [{**person, 'graphics_id': 'OBJ_EVENT_GFX_WOMAN_2', 'script': 'Flat_EventScript_Watcher'}] + \
           [{**person, 'graphics_id': f'OBJ_EVENT_GFX_VAR_{k}', 'x': x, 'y': y, 'movement_type': 'MOVEMENT_TYPE_FACE_DOWN', 'script': 'Flat_EventScript_Hole', 'flag': f'FLAG_TEMP_{0x19 + k:X}'} for k, (x, y) in enumerate(flat['holes'])]


HOLD_SCRIPTS = '\tmap_script MAP_SCRIPT_ON_TRANSITION, Hold_OnTransition\n\tmap_script MAP_SCRIPT_ON_LOAD, Hold_EventScript_OnLoad\n\t.byte 0\n'
ROOMS = [(1 + 8*(r % 3), 2 + 6*(r//3)) for r in range(6)]      # the top left corners of the hold's rooms (overworld/solver/holds.js)


def holdPeople(hold):
    """Whoever asks for help in the sunken hold of a wreck (overworld/solver/holds.js), its hatches, each with the side it opens from, and who moves into every room but the first."""
    person = gardener({'gardener': hold['sailor']})
    return [{**person, 'graphics_id': 'OBJ_EVENT_GFX_SAILOR', 'script': 'Hold_EventScript_Sailor'}] + \
           [{**person, 'graphics_id': 'OBJ_EVENT_GFX_HATCH', 'x': h['at'][0], 'y': h['at'][1], 'elevation': 1, 'movement_type': 'MOVEMENT_TYPE_NONE', 'trainer_sight_or_berry_tree_id': str(h['opens']),
             'script': 'Hold_EventScript_Hatch', 'flag': f'FLAG_TEMP_{0x12 + k:X}'} for k, h in enumerate(hold['hatches'])] + \
           [{**person, 'graphics_id': f'OBJ_EVENT_GFX_VAR_{k}', 'x': x + 3, 'y': y + 2, 'elevation': 1, 'script': '0x0', 'flag': f'FLAG_TEMP_{0x19 + k:X}'} for k, (x, y) in enumerate(ROOMS[1:])]


NESTS_SCRIPTS = '\tmap_script MAP_SCRIPT_ON_TRANSITION, Nests_OnTransition\n\tmap_script MAP_SCRIPT_ON_LOAD, Nests_EventScript_OnLoad\n\t.byte 0\n'


def nestsPeople(tracks):
    """Whoever asks for help by the raided nests (overworld/solver/tracks.js), the nests on the rock, the birds behind them, who hides at the end of each trail, and the corners of
    the trails, which nobody sees."""
    person, (x, y) = gardener({'gardener': tracks['asker']}), tracks['rock']
    still = {**person, 'movement_type': 'MOVEMENT_TYPE_NONE', 'script': '0x0'}
    return [{**person, 'graphics_id': 'OBJ_EVENT_GFX_BLACK_BELT', 'script': 'Nests_EventScript_Ranger'}] + \
           [{**still, 'graphics_id': 'OBJ_EVENT_GFX_VAR_6', 'x': x + 1 + k, 'y': y + 2, 'script': 'Nests_EventScript_Nest'} for k in range(3)] + \
           [{**still, 'graphics_id': f'OBJ_EVENT_GFX_VAR_{3 + k}', 'x': x + 1 + k, 'y': y + 1, 'flag': f'FLAG_TEMP_{0x1C + k:X}'} for k in range(3)] + \
           [{**person, 'graphics_id': f'OBJ_EVENT_GFX_VAR_{k}', 'x': trail[-1][0], 'y': trail[-1][1], 'script': '0x0', 'flag': f'FLAG_TEMP_{0x19 + k:X}'} for k, trail in enumerate(tracks['trails'])] + \
           [{**still, 'x': i, 'y': j, 'trainer_sight_or_berry_tree_id': str(k), 'flag': 'FLAG_TEMP_1F'} for k, trail in enumerate(tracks['trails']) for i, j in trail]


DENS_SCRIPTS = '\tmap_script MAP_SCRIPT_ON_TRANSITION, Dens_OnTransition\n\tmap_script MAP_SCRIPT_ON_LOAD, Dens_EventScript_OnLoad\n\t.byte 0\n'


def densPeople(dens):
    """Whoever asks for help in a desert (overworld/solver/dens.js), its scrapes, those that become burrows first, and who moves into each of these."""
    person = gardener({'gardener': dens['asker']})
    return [{**person, 'graphics_id': 'OBJ_EVENT_GFX_MANIAC', 'script': 'Dens_EventScript_Maniac'}] + \
           [{**person, 'graphics_id': f'OBJ_EVENT_GFX_VAR_{4 + k:X}', 'x': x, 'y': y, 'movement_type': 'MOVEMENT_TYPE_NONE', 'script': 'Dens_EventScript_Scrape', 'flag': '0' if k < 4 else f'FLAG_TEMP_{0x15 + k:X}'} for k, (x, y) in enumerate(dens['burrows'] + dens['decoys'])] + \
           [{**person, 'graphics_id': f'OBJ_EVENT_GFX_VAR_{k}', 'x': x, 'y': y + 1, 'script': '0x0', 'flag': f'FLAG_TEMP_{0x1C + k:X}'} for k, (x, y) in enumerate(dens['burrows'])]


POOLS_SCRIPTS = '\tmap_script MAP_SCRIPT_ON_TRANSITION, Pools_OnTransition\n\tmap_script MAP_SCRIPT_ON_LOAD, Pools_EventScript_OnLoad\n\t.byte 0\n'


def poolsPeople(rings):
    """Whoever asks for help at the rings of rocks (overworld/solver/rings.js), the rock each of them lacks, and who moves in. The game finds the rings by the last ones."""
    person = gardener({'gardener': rings['asker']})
    return [{**person, 'graphics_id': 'OBJ_EVENT_GFX_POKEFAN_F', 'script': 'Pools_EventScript_Woman'}] + \
           [{**person, 'graphics_id': 'OBJ_EVENT_GFX_PUSHABLE_BOULDER', 'x': r['stone'][0], 'y': r['stone'][1], 'movement_type': 'MOVEMENT_TYPE_NONE', 'script': 'Pools_EventScript_Stone', 'flag': f'FLAG_TEMP_{0x19 + k:X}'} for k, r in enumerate(rings['rings'])] + \
           [{**person, 'graphics_id': f'OBJ_EVENT_GFX_VAR_{k}', 'x': r['at'][0] + 1, 'y': r['at'][1] + 1, 'script': '0x0', 'flag': f'FLAG_TEMP_{0x1C + k:X}'} for k, r in enumerate(rings['rings'])]


GROVE_SCRIPTS = '\tmap_script MAP_SCRIPT_ON_LOAD, Grove_EventScript_OnLoad\n\t.byte 0\n'


def tideScripts(folder, tide):
    """The scripts of a sea cave's floor with a silted channel (overworld/solver/tides.js), for engine/restorationTasks to dry out what the sea doesn't reach yet."""
    (x, y), (toX, toY), (left, top, w, h) = tide['from'], tide['to'], tide['pool']
    return (f'\tmap_script MAP_SCRIPT_ON_TRANSITION, Tide_OnTransition\n\tmap_script MAP_SCRIPT_ON_LOAD, {folder}_OnLoad\n\t.byte 0\n\n{folder}_OnLoad:\n\tsetvar VAR_TIDE_FROM, {x} + {y} * 256\n'
            f'\tsetvar VAR_TIDE_TO, {toX} + {toY} * 256\n\tsetvar VAR_TIDE_POOL, {left} + {top} * 256\n\tsetvar VAR_TIDE_SIZE, {w} + {h} * 256\n\tgoto Tide_OnFloorLoad\n')


def tidePeople(tide):
    """Whoever asks for help at a silted channel, and the plugs of sand in it."""
    person = gardener({'gardener': tide['worker']})
    return [{**person, 'graphics_id': 'OBJ_EVENT_GFX_EXPERT_M', 'script': 'Tide_EventScript_OldMan'}] + \
           [{**person, 'graphics_id': 'OBJ_EVENT_GFX_SAND_PLUG', 'x': x, 'y': y, 'movement_type': 'MOVEMENT_TYPE_NONE', 'script': 'Tide_EventScript_Plug', 'flag': f'FLAG_TEMP_{0x19 + k:X}'} for k, (x, y) in enumerate(tide['plugs'])]


ROOST_SCRIPTS = '\tmap_script MAP_SCRIPT_ON_TRANSITION, Roost_OnTransition\n\tmap_script MAP_SCRIPT_ON_LOAD, Roost_EventScript_OnLoad\n\t.byte 0\n'


def roostPeople(roost):
    """Whoever asks for help at a cave's collapsed roost (overworld/solver/roosts.js), and its flyers: who they are, and whether they are home, the game decides."""
    person = gardener({'gardener': roost['hiker']})
    return [{**person, 'graphics_id': 'OBJ_EVENT_GFX_HIKER', 'script': 'Roost_EventScript_Hiker'}] + \
           [{**person, 'graphics_id': f'OBJ_EVENT_GFX_VAR_{i}', 'x': x, 'y': y, 'script': 'HollowLogs_EventScript_Newcomer', 'flag': f'FLAG_TEMP_{0x1C + i:X}'} for i, (x, y) in enumerate(roost['flyers'])]


def startSpot(square, w):
    """A walkable road-corridor cell (reserved == 1) in the middle of the square's path, nearest its centre;
    a square with grass trails only gives a trail cell."""
    reserved = square['reserved']
    cells = [i for i, v in enumerate(reserved) if v == 1] or [i for i, v in enumerate(reserved) if v == 2 and not square['blocks'][i] >> mf.COLLISION_SHIFT & mf.COLLISION_MASK]
    if not cells:
        raise RegionError(f'square ({square["x"]}, {square["y"]}) has no path corridor to start on')
    c = (w - 1)/2
    i = min(cells, key=lambda i: ((i % w) - c)**2 + ((i // w) - c)**2)
    return i % w, i // w


def drawnOf(q):
    """Where a square's buildings and its landmark stand (regionCheck.py): x, y, width, height."""
    boxes = [[b[k] for k in 'xywh'] for b in [*(q.get('buildings') or []), *([q['landmark']] if q.get('landmark') else [])]]
    return {'drawn': boxes} if boxes else {}


ON_RAMP = 'VAR_TEMP_2'          # 1: the bike is on a ramp of the Cycling Road, 2: off it


def rampScripts(folder, ramp, side, ride, trainers):
    """A ramp of the Cycling Road (overworld/solver/deck.js), open to bikes only (owner, 2026-12-29), as Emerald's gatehouses do it: whoever comes on foot is
    turned back from its first tile, and on a bike the flag of the Cycling Road is set there, so the bike can't be put away up there. The ground at its foot
    clears it. Each line marks itself in ON_RAMP and speaks up again only after the other: a trigger that changes nothing runs again every frame and the
    bike stands still. The game empties ON_RAMP (0) with every map, so both lines answer to 0 too. The timed ride (engine/cyclingRoad) starts and ends on
    the same two lines. side: 1 the west ramp, 2 the east one; ride: the road's length in steps; trainers: all of the road's, who
    have to be beaten before anyone is timed (owner, 2026-12-30). Returns scripts and triggers."""
    script, off, keeper = f'{folder}_EventScript_CyclingRoadRamp', f'{folder}_EventScript_OffTheRamp', f'{folder}_EventScript_Timekeeper'
    text = f'\t.byte 0\n\n{script}::\n\tspecialvar VAR_RESULT, GetPlayerAvatarBike\n\tgoto_if_eq VAR_RESULT, 0, {script}OnFoot\n\tsetflag FLAG_SYS_CYCLING_ROAD\n\tsetvar {ON_RAMP}, 1\n' \
        f'\tsetvar VAR_0x8005, {side}\n\tspecial StartCyclingRoadRide\n\tend\n\n' \
        f'{off}::\n\tsetvar VAR_0x8004, {ride}\n\tsetvar VAR_0x8005, {side}\n\tspecialvar VAR_RESULT, FinishCyclingRoadRide\n\tclearflag FLAG_SYS_CYCLING_ROAD\n\tsetvar {ON_RAMP}, 2\n' \
        f'\tgoto_if_eq VAR_RESULT, TRUE, CyclingRoad_EventScript_Result\n\tend\n\n' \
        f'{keeper}::\n' + ''.join(f'\tgoto_if_not_defeated TRAINER_{t}, CyclingRoad_EventScript_TrainersFirst\n' for t in trainers) + f'\tsetvar VAR_0x8005, {side}\n\tgoto CyclingRoad_EventScript_Timekeeper\n\n' \
        f'{script}OnFoot::\n\tlockall\n\tmsgbox {folder}_Text_BikesOnly, MSGBOX_DEFAULT\n\tclosemessage\n\tapplymovement LOCALID_PLAYER, {folder}_Movement_BackDown\n\twaitmovement 0\n\treleaseall\n\tend\n\n' \
        f'{folder}_Movement_BackDown:\n\twalk_down\n\tstep_end\n\n{folder}_Text_BikesOnly:\n\t.string "The CYCLING ROAD is for BIKES only.$"\n'
    return text, [{'type': 'trigger', 'x': x, 'y': y + down, 'elevation': 0, 'var': ON_RAMP, 'var_value': was, 'script': name}
                  for name, down, before in ((script, 0, '02'), (off, 1, '01')) for x, y in ramp['landing'] for was in before]


# Emerald's own five trainers of the Cycling Road, with the parties they have there: trainer, on which bike, and what they say before, at the end of and after the battle
CYCLISTS = [('JACOB', 'M', 'You came all this way without a bump?\\nLet me fix that!', 'I went down like a flat tire!', 'My VOLTORB rolls faster than my BIKE.'),
            ('JASMINE', 'F', 'No drafting behind me, please.\\nBattle me instead!', 'You blew right past me!', 'The other lane is free, you know.\\nI only look straight ahead.'),
            ('ANTHONY', 'M', 'My legs need a rest.\\nMy POKéMON do not!', 'Now we all need a rest!', 'The timekeepers want us all beaten\\nbefore they start a clock.'),
            ('BENJAMIN_1', 'M', 'I ride this road every single day.\\nToday I battle on it too!', 'I should have kept riding!', 'Whoever takes a bend slowly comes\\nout of it fast.'),
            ('ABIGAIL_1', 'F', 'Hey! Racers have to battle me!', 'Fine, you may pass!', 'You can turn round up here. It just\\ndoesn\'t count as a timed ride.')]
FACING = {'W': 'LEFT', 'E': 'RIGHT', 'N': 'UP', 'S': 'DOWN'}


def cyclist(sex, x, y, elevation, face, sight, script):
    return {'graphics_id': f'OBJ_EVENT_GFX_CYCLING_TRIATHLETE_{sex}', 'x': x, 'y': y, 'elevation': elevation, 'movement_type': f'MOVEMENT_TYPE_FACE_{FACING[face]}',
            'movement_range_x': 0, 'movement_range_y': 0, 'trainer_type': 'TRAINER_TYPE_NORMAL' if sight else 'TRAINER_TYPE_NONE', 'trainer_sight_or_berry_tree_id': str(sight), 'script': script, 'flag': '0'}


def deckScripts(folder, deck, trainer, trainers):
    """What the Cycling Road brings to one square: scripts, triggers and people. trainer: the square's own of CYCLISTS, None once all of them stand on it; trainers: the names of all on the road."""
    text, triggers, people = '', [], []
    if deck.get('ramp'):
        side = 1 if deck['end'] == 'W' else 2
        text, triggers = rampScripts(folder, deck['ramp'], side, deck['ride'], trainers)
        people.append(cyclist('MF'[side - 1], deck['host']['x'], deck['host']['y'], 3, deck['host']['face'], 0, f'{folder}_EventScript_Timekeeper'))
    if deck.get('rider') and trainer:
        name, sex, *said = trainer
        text += ('\n' if text else '\t.byte 0\n\n') + f'{folder}_EventScript_Cyclist::\n\ttrainerbattle_single TRAINER_{name}, {folder}_Text_CyclistIntro, {folder}_Text_CyclistDefeat\n\tmsgbox {folder}_Text_CyclistAfter, MSGBOX_AUTOCLOSE\n\tend\n' \
            + ''.join(f'\n{folder}_Text_Cyclist{when}:\n\t.string "{words}$"\n' for when, words in zip(('Intro', 'Defeat', 'After'), said))
        r = deck['rider']
        people.append(cyclist(sex, r['x'], r['y'], 4, r['face'], r['sight'], f'{folder}_EventScript_Cyclist'))
    return text or None, triggers, people


def build(solved, name, start=None):
    if not solved.get('ok'):
        raise RegionError('the solver output did not pass its gates; only a passing region is exported')
    squares = solved['squares']
    real = [i for i, q in enumerate(squares) if not q.get('look')]              # the others are only seen, past the edge
    tilesets = [q.get('secondary', solved['secondary']) for q in squares]       # O8a: a bridge square brings its own
    for sec in tilesets:
        if sec not in TILESETS:
            raise RegionError(f'no tileset pair for secondary {sec!r}')
    names = [mapNames(name, q['x'], q['y']) for q in squares]
    conns = [[] for _ in squares]
    for s in solved['seams']:
        there, back = DIRECTION[s['side']]
        for a, b, direction in ((s['a'], s['b'], there), (s['b'], s['a'], back)):
            if a in real:
                conns[a].append({'map': names[b][1], 'offset': 0, 'direction': direction})
    # squares that meet at a wet corner see each other past it: a second connection, moved a whole map sideways. The engine
    # fills the corner from it (src/fieldmap.c, FillNorthConnection), and nobody can cross it
    for s in solved.get('diagonals', []):
        w = squares[s['a']]['w'] * (1 if s['side'] == 'SE' else -1)
        for a, b, direction, offset in ((s['a'], s['b'], 'down', w), (s['b'], s['a'], 'up', -w)):
            if a in real:
                conns[a].append({'map': names[b][1], 'offset': offset, 'direction': direction})
    # look-only maps where a river leaves the region (sceneryMaps.js): joined from the square's side only, drawn with its tileset
    scenery, look = solved.get('scenery', []), []
    for s in scenery:
        q = squares[s['square']]
        n = mapNames(name, q['x'], q['y'], s['side'])
        look.append(n)
        conns[s['square']].append({'map': n[1], 'offset': 0, 'direction': SIDE[s['side']]})
    group = f'gMapGroup_{name}'
    maps = []
    drawn = squares + [{**s, 'secondary': tilesets[s['square']]} for s in scenery]
    inside, floorsOf, doors = insideMaps(solved, names, name)
    below, diveOf, lying = diveMaps(solved, names)
    taken = len(solved.get('dives', [])) + sum('puzzle' in d['floors'][0] for d in solved.get('interiors', []))
    cliffs = [i for i in real if squares[i].get('sheer')]
    for k, i in enumerate(cliffs):
        s = squares[i]['sheer']
        lying[i] = itemBall(CLIFF_ITEMS[k % len(CLIFF_ITEMS)], s['reward'], taken + k, squares[i]['blocks'][s['reward'][1]*squares[i]['w'] + s['reward'][0]] >> 12)
    inside += below
    job = jobLot(name, f'{name.upper()}_JOBLOT') if any(q.get('lot') for q in squares) else None
    inside += [job] if job else []
    for i in diveOf:
        conns[i].append({'map': diveOf[i]['map'], 'offset': 0, 'direction': 'dive'})
    cyclists = dict(zip([i for i in real if squares[i].get('deck', {}).get('rider')], CYCLISTS))
    for i, (q, (folder, mapId, layoutId), c) in enumerate(zip(drawn, names + look, conns + [[] for _ in scenery])):
        w, h = q['w'], q['h']
        primary, secondary = TILESETS[q.get('secondary', solved['secondary'])]
        scripts, triggers, people = deckScripts(folder, q['deck'], cyclists.get(i), [c[0] for c in cyclists.values()]) if q.get('deck') else (None, [], [])
        if q.get('lot'):
            scripts, people = lotScripts(folder, q['lot'], job['map']['id']), [gardener(q['lot'])]      # never on a square of the Cycling Road
        if q.get('logs'):
            scripts, people = logScripts(), logPeople(q['logs'])
        if q.get('meadow'):
            scripts, people = meadowScripts(folder, q['meadow']), [picnicker(q['meadow'])]
        if q.get('lake'):
            scripts, people = LAKE_SCRIPTS, lakePeople(q['lake'])
        if q.get('reef'):
            scripts, people = REEF_SCRIPTS, reefPeople(q['reef'])
        if q.get('net'):
            scripts, people = OCEAN_SCRIPTS, oceanPeople(q['net'])
        if q.get('heath'):
            scripts, people = HEATH_SCRIPTS, heathPeople(q['heath'])
        if q.get('marsh'):
            scripts, people = MARSH_SCRIPTS, marshPeople(q['marsh'])
        if q.get('flat'):
            scripts, people = FLAT_SCRIPTS, flatPeople(q['flat'])
        if q.get('tracks'):
            scripts, people = NESTS_SCRIPTS, nestsPeople(q['tracks'])
        if q.get('dens'):
            scripts, people = DENS_SCRIPTS, densPeople(q['dens'])
        if q.get('rings'):
            scripts, people = POOLS_SCRIPTS, poolsPeople(q['rings'])
        if q.get('grove'):         # overworld/solver/groves.js
            scripts, people = GROVE_SCRIPTS, [{**gardener({'gardener': q['grove']['asker']}), 'graphics_id': 'OBJ_EVENT_GFX_SCIENTIST_1', 'script': 'Grove_EventScript_Botanist'}]
        if q.get('river'):
            scripts, people = RIVER_SCRIPTS, riverPeople(q['river'])
        if q.get('shore'):
            scripts, people = SHORE_SCRIPTS, shorePeople(q['shore'])
        maps.append({
            'format': mf.MAP_FORMAT, **({'scripts': scripts} if scripts else {}),
            'map': {
                'id': mapId, 'name': folder, 'layout': layoutId,
                'music': 'MUS_ROUTE101', 'region': 'REGION_HOENN', 'region_map_section': 'MAPSEC_ROUTE_101',
                'requires_flash': False, 'weather': 'WEATHER_SUNNY', 'map_type': 'MAP_TYPE_ROUTE',
                'allow_cycling': True, 'allow_escaping': False, 'allow_running': True, 'show_map_name': False,
                'battle_scene': 'MAP_BATTLE_SCENE_NORMAL',
                'connections': sorted(c, key=lambda e: (['up', 'down', 'left', 'right', 'dive'].index(e['direction']), abs(e['offset']))),
                'object_events': objectEvents([{'kind': 'rock', 'x': x, 'y': y} for x, y in (q.get('landmark') or {}).get('rocks', [])]) + ([lying[i]] if i in lying else []) + people, 'warp_events': [doors[i]] if i in doors else [], 'coord_events': triggers, 'bg_events': [],
            },
            'layout': {'id': layoutId, 'name': f'{folder}_Layout', 'width': w, 'height': h,
                       'primary_tileset': primary, 'secondary_tileset': secondary, 'layout_version': 'emerald'},
            'blocks': splitBlocks(q['blocks'], w, h),
            'border': borderBlock(solved),
        })
    si = real[0]
    if start is not None:
        si = next((i for i, q in enumerate(squares) if i in real and (q['x'], q['y']) == start), None)
        if si is None:
            raise RegionError(f'no square at {start}')
    sx, sy = startSpot(squares[si], squares[si]['w'])
    beyond = [{'map': n[1], 'square': names[s['square']][1], 'side': s['side']} for n, s in zip(look, scenery)] + \
             [{'map': n[1]} for q, n in zip(squares, names) if q.get('look')]
    if real != list(range(len(real))):
        raise RegionError('squares past the edge must come after the region\'s own')
    patches = addedSets(solved)
    if any(q.get('lot') or q.get('logs') or q.get('meadow') or q.get('lake') or q.get('reef') or q.get('shore') or q.get('river') or q.get('net') or q.get('heath') or q.get('marsh') or q.get('flat') or q.get('grove') or q.get('rings') or q.get('dens') or q.get('tracks') for q in squares) or any(f.get('roost') or f.get('scrap') or f.get('drain') or f.get('tide') or f.get('hold') for d in solved.get('interiors', []) for f in d['floors']) or any(d.get('traps') for d in solved.get('dives', [])):
        patches += LOT_PATCHES
    if (any(q.get('lake') or q.get('reef') or q.get('river') or q.get('net') for q in squares) or any(f.get('hold') for d in solved.get('interiors', []) for f in d['floors'])) and 'surfMons' not in patches:
        patches += ['surfMons']       # the helper that carries the player is drawn as itself
    package = {
        'format': PACKAGE_FORMAT, 'engine': ENGINE_PIN,
        **({'enginePatches': patches} if patches else {}),
        'maps': [{'file': f'maps/{n}.json', 'group': g} for n, g in
                 inGroups(group, [n[0] for n in names[:len(real)]], [n[0] for n in names[len(real):] + look]) +
                 inGroups(f'{group}Inside', [m['map']['name'] for m in inside])],
        'quickStart': {'map': names[si][1], 'x': sx, 'y': sy, **({'climb': True} if cliffs else {}), **({'bike': True} if any(q.get('deck') for q in squares) else {})},
        'region': {'name': name, 'source': solved.get('source', ''), 'squares': [
            {'x': q['x'], 'y': q['y'], 'map': n[1], 'openings': q['openings'], **({'sea': q['sea']} if q.get('sea') else {}), **drawnOf(q), **({'swim': q['swim']} if q.get('swim') else {}),
             **({'landmark': {**{k: q['landmark'][k] for k in ('kind', 'look', 'door', 'sea', 'exit', 'exitOf', 'oneWay', 'behind', 'foot', 'rocks', 'up') if k in q['landmark']}, **({'floors': floorsOf[i]} if i in floorsOf else {}), **({'dive': diveOf[i]} if i in diveOf else {})}} if q.get('landmark') else {}),
             **({'hill': {k: q['hill'][k] for k in ('stairs', 'top', 'tiers') if k in q['hill']}} if q.get('hill') else {}), **({'raised': q['raised']} if q.get('raised') else {}), **({'sheer': {k: q['sheer'][k] for k in ('foot', 'ledge', 'up', 'reward')}} if q.get('sheer') else {}), **({'deck': q['deck']} if q.get('deck') else {}), **({'over': q['over']} if q.get('over') else {}), **({'ledges': q['ledges']} if q.get('ledges') else {})}
            for i, (q, n) in enumerate(zip(squares, names)) if not q.get('look')],
            'seams': [s for s in solved['seams'] if s['a'] in real and s['b'] in real],
            **({'scenery': beyond} if beyond else {}), **({'jobLot': job['map']['id']} if job else {})},
    }
    return package, maps + inside


def write(packageDir, package, maps):
    os.makedirs(os.path.join(packageDir, 'maps'), exist_ok=True)
    for m in maps:
        mf.writeJson(os.path.join(packageDir, 'maps', m['map']['name'] + '.json'), m)
    mf.writeJson(os.path.join(packageDir, 'forge_package.json'), package)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('solved')
    ap.add_argument('package')
    ap.add_argument('--name', required=True, help='map name stem, letters and digits, e.g. Grass3x3')
    ap.add_argument('--start', default=None, help='square X,Y for the quick start (default: the first square)')
    a = ap.parse_args()
    if not a.name.isalnum() or not a.name[0].isalpha():
        sys.exit('--name must be letters and digits, starting with a letter')
    start = tuple(int(v) for v in a.start.split(',')) if a.start else None
    solved = json.load(open(a.solved, encoding='utf-8'))
    try:
        package, maps = build(solved, a.name, start)
    except RegionError as e:
        sys.exit(f'ERROR: {e}')
    write(a.package, package, maps)
    print(f'wrote {len(maps)} maps to {a.package} (group gMapGroup_{a.name}); quick start {package["quickStart"]}')


if __name__ == '__main__':
    main()
