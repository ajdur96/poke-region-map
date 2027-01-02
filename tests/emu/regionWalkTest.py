#!/usr/bin/env python3
"""Walk across a generated region in game (X4): do the connected maps load, line up and let the player through?

Usage (after tools/export/buildRom.py has applied and built PACKAGE into ENGINE):
    python3 tests/emu/regionWalkTest.py ENGINE PACKAGE [--timeout 600] [--out DIR] [--no-build]

1. Test build: tools/export/quickStart.py's patches with the package's own start ("quickStart" in
   forge_package.json), then an incremental make. Skipped with --no-build (the ROM is already a
   quick-start build of this package).
2. Plans a tour on the package's own block data: starting at the quick-start tile, it walks to the
   square it hasn't visited that is nearest on foot, until every square has been stood in, then to every bridge
   not walked on yet, over the top of every hill that runs on over an edge (and back), up every sheer cliff to the item on top (and back) and into every landmark's doorway, and through every cave: down to its last floor, up on its terraces, and back out, by shortest
   paths over walkable tiles (collision 0; no ledges, walls or water; elevation as the gates read it,
   tile behaviours from overworld/metatileKb.json). Every step's expected map and position is known
   in advance, so the in-game walk is checked tile by tile, seams included.
3. Runs regionWalkDriver.c in headless mGBA: each step must land exactly where planned; a step that
   changes map saves seam_<n>.ppm and must not open the map name banner (the squares share a name). Exit code 0 when every step matched and every seam the tour
   needed was crossed.

Needs: arm-none-eabi-nm, a C compiler, libmgba 0.10 with headers (Ubuntu 24.04: libmgba-dev).
"""
import argparse
import collections
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(REPO, 'tools', 'export'))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(REPO, 'tools', 'overworld'))
import addedMetatiles  # noqa: E402
import quickStart  # noqa: E402
import regionCheck as rc  # noqa: E402
from walkTest import fail, symbolAddress, mapId  # noqa: E402

NUM_PRIMARY = 512
HILLTOP = 113              # the top of Emerald's General cliff
STEP = {'U': (0, -1), 'D': (0, 1), 'L': (-1, 0), 'R': (1, 0)}


def loadRegion(packageDir):
    pkg = json.load(open(os.path.join(packageDir, 'forge_package.json'), encoding='utf-8'))
    if 'region' not in pkg or 'quickStart' not in pkg:
        fail('package has no "region" / "quickStart": make it with tools/export/solvedRegion.py')
    maps = {}
    for e in pkg['maps']:
        m = json.load(open(os.path.join(packageDir, e['file']), encoding='utf-8'))
        maps[m['map']['id']] = m
    return pkg, maps


def world(pkg, maps, kb):
    """One grid over the region: cell -> (passable, elevation), plus where each square sits."""
    sq = pkg['region']['squares']
    first = maps[sq[0]['map']]
    N, H = first['layout']['width'], first['layout']['height']

    def secondary(m):
        sec = m['layout']['secondary_tileset'].replace('gTileset_', '').lower()
        if sec not in kb['tilesets']:
            fail(f'no KB tileset for {m["layout"]["secondary_tileset"]}')
        return sec

    def behaviour(sec, mid):
        return kb['tilesets']['general'][mid]['behaviour'] if mid < NUM_PRIMARY else kb['tilesets'][sec][mid - NUM_PRIMARY]['behaviour']

    def passable(coll, beh):
        return (coll == 0 and not beh.startswith('JUMP_') and not beh.startswith('IMPASSABLE')
                and (beh == 'SHALLOW_WATER' or beh.startswith('BRIDGE_OVER') or not any(w in beh for w in ('WATER', 'POND', 'PUDDLE_DEEP', 'WATERFALL', 'CURRENT'))))
    x0, y0 = min(s['x'] for s in sq), min(s['y'] for s in sq)
    W, Hh = (max(s['x'] for s in sq) - x0 + 1)*N, (max(s['y'] for s in sq) - y0 + 1)*H
    grid = {}
    owner = {}
    shut = rc.bikesOnly(maps)               # the Cycling Road's ramps, to whoever is on foot
    bridges, water = set(), set()
    for s in sq:
        sec = secondary(maps[s['map']])
        b = maps[s['map']]['blocks']
        ox, oy = (s['x'] - x0)*N, (s['y'] - y0)*H
        for y in range(H):
            for x in range(N):
                mid, coll, elev = b['metatile'][y][x], b['collision'][y][x], b['elevation'][y][x]
                grid[(ox + x, oy + y)] = (passable(coll, behaviour(sec, mid)), elev)
                if coll == 0 and elev == 1 and any(w in behaviour(sec, mid) for w in ('WATER', 'POND')) and not grid[(ox + x, oy + y)][0]:
                    water.add((ox + x, oy + y))
                if 'BRIDGE' in behaviour(sec, mid):
                    bridges.add((ox + x, oy + y))
                owner[(ox + x, oy + y)] = (s['map'], x, y)
    for c in [c for c, o in owner.items() if o in shut]:
        grid[c] = (False, 0)
    for s in sq:                            # who offers the timed ride stands beside each ramp
        if s.get('deck', {}).get('host'):
            grid[(s['x'] - x0)*N + s['deck']['host']['x'], (s['y'] - y0)*H + s['deck']['host']['y']] = (False, 0)
    at = {s['map']: s for s in sq}
    for r in pkg['region'].get('rooms', []):          # the Day Care's man stands at the gap in the yard's fence
        if r['kind'] == 'dayCare':
            s = at[r['map']]
            grid[(s['x'] - x0)*N + r['man'][0], (s['y'] - y0)*H + r['man'][1]] = (False, 0)
    return grid, owner, bridges, water, N, H


def ridersOf(squares):
    """Where the Cycling Road's trainers stand and what they see: (map, x, y)."""
    way = {'W': (-1, 0), 'E': (1, 0), 'N': (0, -1), 'S': (0, 1)}
    return [(s['map'], r['x'] + k*way[r['face']][0], r['y'] + k*way[r['face']][1]) for s in squares for r in s.get('deck', {}).get('riders', []) for k in range(r['sight'] + 1)]


def tilesOf(maps, c):
    m, x, y = c
    b = maps[m]['blocks']
    return b['collision'][y][x], b['elevation'][y][x], b['metatile'][y][x]


def fits(e, t):
    return e == 0 or t == 0 or t == 15 or t == e


JUMP = {'JUMP_SOUTH': 'D', 'JUMP_NORTH': 'U', 'JUMP_WEST': 'L', 'JUMP_EAST': 'R'}


def slideTo(grid, c, d, ice, jumps=()):
    """Where a step in direction d onto slick ice at c ends: on over it until something stops the player, or ground that is no ice."""
    dx, dy = STEP[d]
    while c in ice:
        n = (c[0] + dx, c[1] + dy)
        t = grid.get(n)
        if not t or not t[0] or n in jumps or not fits(grid[c][1], t[1]):
            break
        c = n
    return c


def bfs(grid, start, startElev, goal, water=(), jumps=(), ice=(), floats=()):
    """Shortest walk from start to any cell in goal (a set); states carry the mover's elevation. Over `water` too, by Surf from low
    ground: a lower-case key where it is used, and under the `floats`, the Cycling Road's floor over water. Over `jumps`
    ({ledge: key}) the one way they go: one step that lands two tiles on."""
    prev = {(start, startElev): None}
    q = collections.deque([(start, startElev)])
    while q:
        c, e = q.popleft()
        if c in goal:
            path, k = [], (c, e)
            while prev[k] is not None:
                k, d = prev[k]
                path.append(d)
            return path[::-1], c, e
        for d, (dx, dy) in STEP.items():
            n = (c[0] + dx, c[1] + dy)
            if jumps and jumps.get(n) == d:
                n = (n[0] + dx, n[1] + dy)
            t = grid.get(n)
            if n in water and e in (1, 3):
                ne, d = 1, d if c in water or (e == 1 and grid[c][1] == 15) else d.lower()     # still afloat under a raised bridge
            elif not t or not t[0] or (t[1] != 3 and n not in floats if c in water else not fits(e, t[1])):
                continue
            else:
                if n in ice:
                    n = slideTo(grid, n, d, ice, jumps)
                    t = grid[n]
                ne = e if t[1] == 15 else t[1]
            if (n, ne) not in prev:
                prev[(n, ne)] = ((c, e), d)
                q.append((n, ne))
    return None, None, None


def plan(pkg, maps, kb, doorsOnly=False):
    grid, owner, bridges, water, N, Hm = world(pkg, maps, kb)
    qs = pkg['quickStart']
    sq = {s['map']: s for s in pkg['region']['squares']}
    x0, y0 = min(s['x'] for s in sq.values()), min(s['y'] for s in sq.values())
    s0 = sq[qs['map']]
    cur = ((s0['x'] - x0)*N + qs['x'], (s0['y'] - y0)*Hm + qs['y'])
    if not grid[cur][0]:
        fail(f'quick-start tile {qs} is not walkable')
    elev = grid[cur][1]

    floats = {c for c in bridges if 'deck' in sq[owner[c][0]]}          # nobody walks over these: they are ridden, and passed under by Surf
    bridges -= floats

    def way(grid, start, elev, goal):               # on foot, and by Surf only where a square's way over its water needs it
        found = bfs(grid, start, elev, goal)
        return bfs(grid, start, elev, goal, water, floats=floats) if found[0] is None and any(s.get('swim') for s in sq.values()) else found
    visited, moves = set(sq) if doorsOnly else {qs['map']}, []
    if doorsOnly:
        bridges.clear()

    def onBridge(c):
        """Standing on a bridge ticks off all its planks."""
        todo = [c]
        while todo:
            x, y = todo.pop()
            if (x, y) in bridges:
                bridges.remove((x, y))
                todo += [(x + dx, y + dy) for dx, dy in STEP.values()]
    while len(visited) < len(sq):
        # interior cells (3 tiles in from every edge) of unvisited squares, so a visit means really inside
        goal = {c for c, (m, x, y) in owner.items() if m not in visited and grid[c][0] and 3 <= x < N - 3 and 3 <= y < Hm - 3}
        path, cur2, elev2 = way(grid, cur, elev, goal)
        left = set(sq) - visited
        if path is None and all(sq[m].get('sea') for m in left):
            print(f'not walked, only reached by surfing: {" ".join(sorted(left))}')
            break
        if path is None:
            fail(f'no walk from {owner[cur]} reaches the squares not yet visited: {sorted(set(sq) - visited)}')
        for d in path:
            cur = (cur[0] + STEP[d.upper()][0], cur[1] + STEP[d.upper()][1])
            moves.append((d, owner[cur]))
            visited.add(owner[cur][0])
            onBridge(cur)
        elev = elev2
    while bridges:                      # then every bridge not crossed on the way
        path, cur2, elev = way(grid, cur, elev, bridges)
        if path is None:
            fail(f'no walk reaches the bridge at {owner[min(bridges)]}')
        for d in path:
            cur = (cur[0] + STEP[d.upper()][0], cur[1] + STEP[d.upper()][1])
            moves.append((d, owner[cur]))
        onBridge(cur)
    # then into every landmark's doorway, those that lead inside last
    doors = {((s['x'] - x0)*N + s['landmark']['door'][0], (s['y'] - y0)*Hm + s['landmark']['door'][1])
             for s in sq.values() if 'door' in s.get('landmark', {}) and not s['landmark'].get('sea') and not rc.leadsInside(s['landmark'], sq.values())}
    if doorsOnly:
        doors = set()
    doors = {d if grid[d][0] else (d[0], d[1] + 1) for d in doors}          # a shut door is walked up to
    if doors:
        print(f'{len(doors)} landmark doors to walk to')
    # up every hill's stairs to its highest ground, and off every ledge: one step down lands two tiles further
    at = lambda s, p: ((s['x'] - x0)*N + p[0], (s['y'] - y0)*Hm + p[1])   # noqa: E731
    tops = {at(s, s['hill']['top']) for s in sq.values() if 'hill' in s}
    drops = {at(s, (g['x'] + g['w']//2, g['y'] - 1)) for s in sq.values() for g in s.get('ledges', [])}
    if doorsOnly:
        tops, drops = set(), set()
    if tops or drops:
        print(f'{len(tops)} hills to climb, {len(drops)} ledges to jump')
    for what, goals in (('landmark door', doors), ('hilltop', tops), ('ledge', drops)):
        while goals:
            path, cur2, elev = way(grid, cur, elev, goals)
            if path is None:
                fail(f'no walk reaches the {what} at {owner[min(goals)]}')
            for d in path:
                cur = (cur[0] + STEP[d.upper()][0], cur[1] + STEP[d.upper()][1])
                moves.append((d, owner[cur]))
            goals.remove(cur)
            if what == 'ledge':
                cur = (cur[0], cur[1] + 2)
                moves.append(('D', owner[cur]))
                if not grid[cur][0]:
                    fail(f'the ledge above {owner[cur]} lands on a tile nobody can stand on')
    # by Surf under every raised bridge, from the south side of its deck to the north, and back ashore
    for s in sq.values() if not doorsOnly else ():
        if 'raised' not in s:
            continue
        r = s['raised']
        deck = {x for x in range(N) if grid[at(s, (x, r['row']))][1] == 15}
        rows = [{at(s, (x, y)) for x in deck if at(s, (x, y)) in water} for y in (r['row'] + 5, r['row'] - 2)]
        ashore = {c for c, (ok, e) in grid.items() if ok and e == 3 and owner[c][0] == s['map']}
        for goals in rows + [ashore]:
            path, cur2, elev = bfs(grid, cur, elev, goals, water)
            if path is None:
                fail(f'no way by Surf under the raised bridge of {s["map"]}')
            for d in path:
                cur = (cur[0] + STEP[d.upper()][0], cur[1] + STEP[d.upper()][1])
                moves.append((d, owner[cur]))
    # up every sheer cliff by Rock Climb, over its walkway to the holds of its upper wall, to the item on top, and back down
    for s in sq.values() if not doorsOnly else ():
        if 'sheer' not in s:
            continue
        foot, ledge, up, ball = (at(s, s['sheer'][k]) for k in ('foot', 'ledge', 'up', 'reward'))
        low, y = [ledge, foot], up[1] + 1
        while not grid[up[0], y][0]:
            y += 1
        high = [up, (up[0], y)]
        unpicked = {**grid, ball: (False, 0)}
        beside = next(((ball[0] - dx, ball[1] - dy), d) for d, (dx, dy) in STEP.items() if grid.get((ball[0] - dx, ball[1] - dy), (False,))[0])
        for goal, then in ((foot, ('U', ledge, 'climb')), (high[1], ('U', high[0], 'climb')), (beside[0], (beside[1], ball, 'smash')), (high[0], ('D', high[1], 'climb')), (low[0], ('D', low[1], 'climb'))):
            path, _, elev = way(unpicked if goal == beside[0] else grid, cur, elev, {goal})
            if path is None:
                fail(f'no way on the sheer cliff of {s["map"]} from {owner[cur]} to {owner[goal]}')
            for d in path:
                cur = (cur[0] + STEP[d.upper()][0], cur[1] + STEP[d.upper()][1])
                moves.append((d, owner[cur]))
            cur = then[1]
            moves.append((then[0].lower(), owner[cur], then[2]))
            elev = grid[cur][1]
    # into the bike shop, up to its counter, and out again
    shop = pkg['region'].get('bikeShop') if not doorsOnly else None
    if shop:
        front = at(sq[shop['map']], (shop['door'][0], shop['door'][1] + 1))
        path, _, elev = way(grid, cur, elev, {front})
        if path is None:
            fail(f'no walk reaches the bike shop of {owner[front][0]}')
        for d in path:
            cur = (cur[0] + STEP[d.upper()][0], cur[1] + STEP[d.upper()][1])
            moves.append((d, owner[cur]))
        x, y = shop['mat']
        moves += [('U', (shop['room'], x, y), 'warp'), ('U', (shop['room'], x, y - 1)), ('D', (shop['room'], x, y)), ('D', owner[front], 'warp')]
    # the Cycling Road: turned back on foot, then ridden from ramp to ramp over all its squares, where the bike can't be put away; down there it can.
    # Back again below it, by Surf where there is no other way, and there from the south side of the deck to the north, or from its east side to its west
    decks = [s for s in sq.values() if s.get('deck', {}).get('ramp')] if not doorsOnly else []
    for s in decks[:1]:
        o = decks[1]
        foot, far = at(s, s['deck']['ramp']['foot']), at(o, o['deck']['ramp']['foot'])
        ride = {c: (coll == 0 and (c in (foot, far) or mid >= NUM_PRIMARY), e) for c, (coll, e, mid) in ((c, tilesOf(maps, owner[c])) for c in grid)}
        for r in ridersOf(sq.values()):          # past the trainers, in the other lane
            ride[at(sq[r[0]], r[1:])] = (False, 0)

        def go(cells, goal):
            nonlocal cur, elev
            goals = goal if isinstance(goal, set) else {goal}
            path, _, e = way(cells, cur, elev, goals) if cells is grid else bfs(cells, cur, elev, goals)
            if path is None:
                fail(f'no way from {owner[cur]} to {owner[min(goals)]} at the Cycling Road')
            for n, d in enumerate(path):
                cur = (cur[0] + STEP[d.upper()][0], cur[1] + STEP[d.upper()][1])
                moves.append((d, owner[cur], *(['shotDeck'] if d.isupper() and (n % 12 == 6 or (cells is grid and cur in floats)) else [])))
            elev = e
        for end, other in ((foot, far), (far, None)):
            go(grid, end)
            moves.append(('U', owner[end], 'turned'))
            if other:
                moves.append(('U', owner[end], 'bike'))
                middle = min((c for c in ride if ride[c] == (True, 4) and owner[c][0] == o['map']), key=lambda c: c)
                go(ride, middle)
                moves.append(('U', owner[middle], 'bike'))
                go(ride, other)
                moves.append(('U', owner[other], 'bike'))
        wet = floats
        if s['deck'].get('down'):          # the long way: there from its east side to its west
            sides = [{(max(x for x, Y in wet if Y == y) + 5, y) for y in {c[1] for c in wet}}, {(min(x for x, Y in wet if Y == y) - 3, y) for y in {c[1] for c in wet}}]
        else:
            sides = [{(x, max(y for X, y in wet if X == x) + 5) for x in {c[0] for c in wet}}, {(x, min(y for X, y in wet if X == x) - 3) for x in {c[0] for c in wet}}]
        for goals in ([g & water for g in sides] if wet else []):
            go(grid, goals)
        go(grid, foot)
    # over the edge on top of every hill that runs on into the next square, and back
    def topped(m, c):
        return maps[m]['blocks']['metatile'][c // N][c % N] == HILLTOP
    for s in sq.values() if not doorsOnly else ():
        for side, d, mate, back in (('E', 'R', 'W', 'L'), ('S', 'D', 'N', 'U')):
            if side not in s.get('over', {}):
                continue
            o = next(o for o in sq.values() if (o['x'], o['y']) == (s['x'] + STEP[d][0], s['y'] + STEP[d][1]))
            goals = {at(s, (c % N, c // N)) for c, f in zip(s['over'][side], o['over'][mate]) if topped(s['map'], c) and topped(o['map'], f)}
            path, _, elev = way(grid, cur, elev, goals) if goals else (None, None, None)
            if path is None:
                fail(f'no way over the top of the hill between {s["map"]} and {o["map"]}')
            for k in path + [d, back]:
                cur = (cur[0] + STEP[k.upper()][0], cur[1] + STEP[k.upper()][1])
                moves.append((k, owner[cur]))
    # through every dungeon with a one-way door first: in at the first, out at the second, off its ledge into town, and round again
    # one behind a rock or a pond the same way, and out to the street and back up to the door as well
    twice = [s for s in sq.values() if 'floors' in s.get('landmark', {})]
    ledgeOf = {id(s): o for s in twice for o in sq.values() if [o['x'], o['y']] == s['landmark'].get('exit') and ('oneWay' in o['landmark'] or 'behind' in o['landmark'])}
    for s, through in [(s, True) for s in twice if id(s) in ledgeOf] + [(s, False) for s in twice]:
        door = at(s, s['landmark']['door'])
        b = maps[s['map']]
        mid, sec = b['blocks']['metatile'][s['landmark']['door'][1]][s['landmark']['door'][0]], b['layout']['secondary_tileset'].replace('gTileset_', '').lower()
        stood = kb['tilesets']['general' if mid < NUM_PRIMARY else sec][mid % NUM_PRIMARY]['behaviour'] == 'STAIRS_OUTSIDE_ABANDONED_SHIP'          # stood on and then walked up
        front = door if stood else (door[0], door[1] + 1)
        shutDoor = grid if stood else {**grid, door: (False, 0)}
        path, _, e = way(shutDoor, cur, elev, {front})
        if path is None and s['landmark'].get('sea'):              # an islet in open sea: by Surf
            path, _, e = bfs(shutDoor, cur, elev, {front}, water)
        elev = e
        if path is None:
            fail(f'no walk reaches the door of {s["map"]}')
        for d in path:
            cur = (cur[0] + STEP[d.upper()][0], cur[1] + STEP[d.upper()][1])
            moves.append((d, owner[cur]))
        other = next((o for o in sq.values() if [o['x'], o['y']] == s['landmark'].get('exit')), None)
        far = at(other, other['landmark']['door']) if other else None
        moves += inside(s['landmark']['floors'], maps, kb, owner[front], far and owner[far[0], far[1] + 1], through)
        if through:
            cur = (far[0], far[1] + 1)
            if 'behind' in other['landmark']:
                foot, rocks = at(other, other['landmark']['foot']), {at(other, c) for c in other['landmark'].get('rocks', [])}
                for d, last in (('D', foot[1]), ('U', cur[1]), ('D', foot[1])):
                    while cur[1] != last:
                        was, cur = cur, (cur[0], cur[1] + STEP[d][1])
                        afloat = grid[cur][1] == 1 and grid[was][1] != 1
                        moves.append((d.lower(), owner[cur], 'smash') if cur in rocks else (d.lower() if afloat else d, owner[cur]))
                elev = grid[cur][1]
                continue
            lip = at(other, other['landmark']['oneWay'])
            while cur[1] < lip[1] - 1:
                cur = (cur[0], cur[1] + 1)
                moves.append(('D', owner[cur]))
            cur = (cur[0], cur[1] + 2)
            moves.append(('D', owner[cur]))
            if not grid[cur][0]:
                fail(f'the ledge of a one-way door in {other["map"]} lands on a tile nobody can stand on')
            elev = grid[cur][1]
    # by Surf to every dive spot, down, up at its other end, the reward picked up there, and back the same way
    for s in sq.values():
        if 'dive' not in s.get('landmark', {}):
            continue
        deep = at(s, s['landmark']['door'])
        path, _, _ = bfs(grid, cur, elev, {deep}, water)
        if path is None:
            fail(f'no way by Surf to the dive spot of {s["map"]}')
        for d in path:
            cur = (cur[0] + STEP[d.upper()][0], cur[1] + STEP[d.upper()][1])
            moves.append((d, owner[cur]))
        elev = 1
        moves += under(s, maps, lambda c, s=s: grid[at(s, c)] if at(s, c) not in water else (True, 1))
    return moves


def under(s, maps, top):
    """The moves of one dive spot (overworld/solver/diveSpot.js), from its deep water back to it. top: a cell of its square -> (passable, elevation)."""
    dive, door, moves = s['landmark']['dive'], tuple(s['landmark']['door']), []

    def cellsOf(m):
        b = maps[m]['blocks']
        return {(x, y): (c == 0, b['elevation'][y][x]) for y, row in enumerate(b['collision']) for x, c in enumerate(row)}

    def go(m, start, goal, grid, shut=()):
        moves.extend((d, (m, *c)) for d, c in surfTo({c: (ok, e or 3) for c, (ok, e) in grid.items()}, tuple(start), tuple(goal), {tuple(c) for c in shut} - {tuple(goal)}))

    def take(m, start, spot, grid):
        """Up to the item ball from one side, pick it up, step where it lay."""
        for d, (dx, dy) in STEP.items():
            c = (spot[0] - dx, spot[1] - dy)
            if grid.get(c, (False,))[0] and grid[c][1] != 1:
                go(m, start, c, grid, [spot])
                moves.append((d.lower(), (m, *spot), 'smash'))
                return
        fail(f'{m}: nobody can stand beside the item at {spot}')
    bed, below = dive['map'], cellsOf(dive['map'])
    moves.append(('D', (bed, *door), 'dive'))
    if 'mouth' not in dive:
        up, w, h = tuple(s['landmark']['up']), maps[s['map']]['layout']['width'], maps[s['map']]['layout']['height']
        pocket = {(x, y): top((x, y)) for x in range(w) for y in range(h)}
        go(bed, door, up, below)
        moves.append(('U', (s['map'], *up), 'rise'))
        take(s['map'], up, dive['reward'], pocket)
        go(s['map'], dive['reward'], up, pocket)
        moves.append(('D', (bed, *up), 'dive'))
        go(bed, up, door, below)
    else:
        (mx, my), way, (outer, inner) = dive['mouth'], dive['passage'], dive['rooms']
        cave, first, last = (cellsOf(r['map']) for r in (way, outer, inner))
        go(bed, door, (mx, my + 1), below, [(mx, my)])
        moves.append(('U', (way['map'], *way['back']), 'warp'))
        go(way['map'], way['back'], way['up'], cave)
        moves.append(('U', (outer['map'], *outer['up']), 'rise'))
        x, y = outer['on']
        go(outer['map'], outer['up'], (x, y + 1), first, [(x, y)])
        moves.append(('U', (inner['map'], *inner['back']), 'warp'))
        take(inner['map'], inner['back'], inner['reward'], last)
        go(inner['map'], inner['reward'], inner['back'], last)
        moves.append(('D', (outer['map'], x, y + 1), 'warp'))
        go(outer['map'], (x, y + 1), outer['up'], first, [(x, y)])
        moves.append(('D', (way['map'], *way['up']), 'dive'))
        go(way['map'], way['up'], way['back'], cave)
        moves.append(('D', (bed, mx, my + 1), 'warp'))
        go(bed, (mx, my + 1), door, below, [(mx, my)])
    moves.append(('U', (s['map'], *door), 'rise'))
    return moves


def surfTo(grid, start, goal, shut=()):
    """Shortest way from low ground to low ground over water, not onto `shut`: [(key, cell)], a lower-case key where Surf is used."""
    prev, q = {start: None}, collections.deque([start])
    while q:
        c = q.popleft()
        if c == goal:
            out = []
            while prev[c]:
                b, d = prev[c]
                out.append((d.lower() if grid[c][1] == 1 and grid[b][1] != 1 else d, c))
                c = b
            return out[::-1]
        for d, (dx, dy) in STEP.items():
            n = (c[0] + dx, c[1] + dy)
            if n not in prev and n not in shut and grid.get(n, (False, 0))[0] and grid[n][1] in (1, 3):
                prev[n] = (c, d)
                q.append(n)
    fail(f'no way over the water from {start} to {goal}')


def nookCells(floor, grid, jumps):
    """The cells of a floor its rocks and boulders shut off, over any ledge in there."""
    todo = [(n['x'], n['y']) for n in floor.get('nooks', [])]
    boulders = {(o['x'], o['y']) for o in floor.get('objects', []) if o['kind'] == 'boulder'}      # the ground between a puzzle's boulders too
    seen = set(todo)
    while todo:
        x, y = todo.pop()
        for dx, dy in STEP.values():
            c = (x + dx, y + dy) if (x + dx, y + dy) not in jumps else (x + 2*dx, y + 2*dy)
            if c not in seen and grid.get(c, (False, 0))[0]:
                seen.add(c)
                todo.append(c)
    return seen


PRESSED = [0]              # which way round the statues' barriers stand: one switch for the whole game, first as the floors are drawn


def switchedWalk(floor, grid, start, goal):
    """The way over a floor with barriers that statues or floor buttons switch, on foot and by the fewest steps and presses: [(key, cell, pressed)]. Leaves PRESSED as it ends."""
    w, after = max(x for x, _ in grid) + 1, {}
    for c, b in floor['switches']['after']:
        after[c % w, c // w] = (b >> 10 & 3 == 0, 3)
    way, statues = [grid, {**grid, **after}], {(s['x'], s['y']) for s in floor['switches'].get('statues', [])}
    buttons = {(b['x'], b['y']): b['sets'] for b in floor['switches'].get('buttons', [])}          # stepped on, and down for good until one of the other colour is
    first = (start, PRESSED[0])
    prev, q = {first: None}, collections.deque([first])
    while q:
        c, s = k = q.popleft()
        if c == goal:
            out, PRESSED[0] = [], s
            while prev[k]:
                b, d = prev[k]
                out.append((d, k[0], b[0] == k[0]))
                k = b
            return out[::-1]
        for d, (dx, dy) in STEP.items():
            n = (c[0] + dx, c[1] + dy)
            n = (c, 1 - s) if n in statues else (n, buttons.get(n, s)) if way[s].get(n, (False,))[0] else None
            if n and n not in prev:
                prev[n] = (k, d)
                q.append(n)
    fail(f'{floor["map"]}: no way from {start} to {goal}, whatever is pressed')


def trickTour(floors, maps, kb, front):
    """The moves of a trick house (overworld/solver/trick.js), from its doorstep back to it: in each room down every button, through every pair of warp pads both ways,
    to the scroll, and with its code through the door; the reward in the last room and out by its door in front of the house; in again, through the open doors to
    the last room, and all the way back out over the mats."""
    moves, rooms = [], []
    for f in floors:
        b, sec = maps[f['map']]['blocks'], maps[f['map']]['layout']['secondary_tileset'].replace('gTileset_', '').lower()
        cells = {(x, y): m for y, row in enumerate(b['metatile']) for x, m in enumerate(row)}
        slick = {c for c, m in cells.items() if m >= NUM_PRIMARY and kb['tilesets'][sec][m % NUM_PRIMARY]['behaviour'] == 'TRICK_HOUSE_PUZZLE_8_FLOOR'}
        pads = {tuple(a): tuple(o) for p in f.get('pads', []) for a, o in (p, p[::-1])}
        rooms.append({'map': f['map'], 'door': tuple(f['ways']['on']), 'mat': tuple(f['ways'].get('out') or f['ways']['back']), 'scroll': tuple(f['scroll']), 'slick': slick, 'pads': pads, 'floor': {(x, y) for y, row in enumerate(b['collision']) for x, c in enumerate(row) if c == 0},
                      'buttons': {tuple(o['at']): n for n, o in enumerate(f.get('buttons', []))}, 'holes': {tuple(o['hole']): n for n, o in enumerate(f.get('buttons', []))}, 'reward': tuple(f['reward']) if 'reward' in f else None})

    def go(r, cur, goal, keys=''):
        """From cur, a cell and the buttons that are down, by the fewest keys to where goal(cell, step) holds; then keys as they are."""
        prev, q = {cur: None}, collections.deque([cur])
        while q:
            s = q.popleft()
            for d, (dx, dy) in STEP.items():
                def free(c):
                    return c != r['door'] and c != r['reward'] and (c in r['floor'] or (c in r['holes'] and r['holes'][c] in s[1]))
                n = (s[0][0] + dx, s[0][1] + dy)
                if not free(n):
                    continue
                slid = n in r['slick']
                while n in r['slick'] and free((n[0] + dx, n[1] + dy)):
                    n = (n[0] + dx, n[1] + dy)
                stepped, n = n, r['pads'].get(n, n)
                t = (n, s[1] | {r['buttons'][n]} if n in r['buttons'] else s[1])
                if t not in prev:
                    prev[t] = (s, (d, (r['map'], *n), *(['warp'] if stepped != n else ['slide'] if slid else [])))
                    q.append(t)
                if goal(n, stepped):
                    back, u = [], s
                    while prev[u]:
                        u, move = prev[u]
                        back.append(move)
                    moves.extend(back[::-1] + [(d, (r['map'], *n), *(['warp'] if stepped != n else ['slide'] if slid else []))])
                    return t
        fail(f'{r["map"]}: no way on from {cur[0]} with {len(cur[1])} buttons down')

    def beside(r, cur, spot, kind):
        """To a cell beside a thing, then face it: its cell if it is taken and stepped onto, else the player's own."""
        near = {(spot[0] - dx, spot[1] - dy): d for d, (dx, dy) in STEP.items()}
        if cur[0] not in near:
            cur = go(r, cur, lambda n, stepped: n in near)
        d = near[cur[0]]
        moves.append((d.lower(), (r['map'], *spot), kind) if kind == 'smash' else (d, (r['map'], *cur[0]), kind))
        return (spot, cur[1]) if kind == 'smash' else cur
    for last in (False, True):
        for k, r in enumerate(rooms):
            moves.append(('U', (r['map'], *r['mat']), 'warp'))
            cur, before = (r['mat'], frozenset(r['buttons'].values() if last else ())), (r['door'][0], r['door'][1] + 1)
            if not last:
                for n in r['buttons'].values():
                    if n not in cur[1]:
                        cur = go(r, cur, lambda c, stepped, n=n: r['buttons'].get(c) == n)
                for pad in r['pads']:
                    cur = go(r, cur, lambda c, stepped, pad=pad: stepped == pad)
                cur = beside(r, cur, r['scroll'], 'read')
                if r['reward']:
                    cur = beside(r, cur, r['reward'], 'smash')
                    r['reward'] = None
            if last and k == len(rooms) - 1:
                break
            cur = go(r, cur, lambda c, stepped: c == before)
            if not last:
                moves.append(('U', (r['map'], *before), 'read'))
        if not last:
            moves.append(('U', front, 'warp'))
    # the way back, first from the last room's mat
    for k in range(len(rooms) - 1, -1, -1):
        r = rooms[k]
        if k < len(rooms) - 1:
            cur = go(r, ((r['door'][0], r['door'][1] + 1), frozenset(r['buttons'].values())), lambda c, stepped: c == r['mat'])
        up = rooms[k - 1]
        moves.append(('D', (up['map'], up['door'][0], up['door'][1] + 1) if k else front, 'warp'))
    return moves


def doorWalk(floor, grid, start, goal):
    """The way over a floor whose parts are joined by doors (overworld/solver/wreck.js): [(key, cell, through a door)]."""
    doors = {(tuple(d['from']), d['key']): tuple(d['to']) for d in floor['doors']}
    prev, q = {start: None}, collections.deque([start])
    while q:
        c = q.popleft()
        if c == goal:
            out = []
            while prev[c]:
                b, d, through = prev[c]
                out.append((d, c, through))
                c = b
            return out[::-1]
        for d, (dx, dy) in STEP.items():
            n = doors.get((c, d), (c[0] + dx, c[1] + dy))
            if n not in prev and grid.get(n, (False, 0))[0] and grid[n][1] != 1:
                prev[n] = (c, d, (c, d) in doors)
                q.append(n)
    fail(f'{floor["map"]}: no way from {start} to {goal}, by any door')


def inside(floors, maps, kb, front, far=None, through=False):
    """In at the door, over every terrace, bridge and ladder and under every bridge, off every ledge, onto every lake, out by the second door (`far`: the tile before it) and in
    again, to the far end of the last floor, and back to the tile before the door. `through`: only straight from door to door."""
    if 'puzzle' in floors[0]:
        return trickTour(floors, maps, kb, front)
    grids, jumps, ices = [], [], []
    for f in floors:
        m = maps[f['map']]
        b, sec = m['blocks'], m['layout']['secondary_tileset'].replace('gTileset_', '').lower()
        grids.append({(x, y): (b['collision'][y][x] == 0 and not kb['tilesets']['general' if mid < NUM_PRIMARY else sec][mid % NUM_PRIMARY]['behaviour'].startswith('JUMP_'), b['elevation'][y][x])
                      for y, row in enumerate(b['metatile']) for x, mid in enumerate(row)})
        beh = {(x, y): kb['tilesets']['general' if mid < NUM_PRIMARY else sec][mid % NUM_PRIMARY]['behaviour'] for y, row in enumerate(b['metatile']) for x, mid in enumerate(row)}
        jumps.append({c: JUMP[v] for c, v in beh.items() if v in JUMP})
        ices.append({c for c, v in beh.items() if v == 'ICE' and grids[-1][c][0]})
        for c in f.get('thinIce', {}).get('ice', []) + f.get('cracks', []):           # ice and ground that break: walked only on purpose
            grids[-1][tuple(c)] = (False, 0)
        for way in f.get('gates', {}):                          # the other half of a gate two tiles wide
            grids[-1][f['ways'][way][0] + 1, f['ways'][way][1]] = (False, 0)
        for o in f.get('objects', []):                  # breakable rocks and boulders: walked round, never through
            if not o.get('way'):
                grids[-1][o['x'], o['y']] = (False, 0)
    barred = [{(o['x'], o['y']) for o in f.get('objects', []) if o.get('way')} for f in floors]          # rocks across the way on: smashed again on every visit
    asFound = [dict(g) for g in grids]                  # leaving a floor puts its rocks and boulders back
    moves = [('U', (floors[0]['map'], floors[0]['ways']['out'][0], floors[0]['ways']['out'][1] + bool(floors[0].get('stairsOut'))), 'warp')]

    def walk(k, start, goal, last=None):
        """Walk floor k to a cell; `last` is where the ladder there comes out."""
        shut = {tuple(w): (False, 0) for name, w in floors[k]['ways'].items() if name != 'end' and tuple(w) != tuple(goal)}
        if 'switches' in floors[k]:
            for d, c, press in switchedWalk(floors[k], {**grids[k], **shut}, tuple(start), tuple(goal)):
                moves.append((d, (floors[k]['map'], *c), 'press') if press else (d, (floors[k]['map'], *c)))
            if last and 'sides' not in floors[k]:
                moves[-1] = (moves[-1][0], last, 'warp')
            elif last:                                  # stairs walked into from the side
                way = next(w for w, c in floors[k]['ways'].items() if tuple(c) == tuple(goal))
                moves.append(('D' if way == 'out' else {'E': 'R', 'W': 'L'}[floors[k]['sides'][way]], last, 'warp'))
            return
        if 'doors' in floors[k]:
            for d, c, through in doorWalk(floors[k], {**grids[k], **shut}, tuple(start), tuple(goal)):
                moves.append((d, (floors[k]['map'], *c), *(['warp'] if through else [])))
            if last:                                        # stairs walked into from the side, the way out over its mat
                moves.append(('R' if tuple(goal) != tuple(floors[k]['ways'].get('out', ())) else 'D', last, 'warp'))
            return
        path, c, _ = bfs({**grids[k], **shut}, tuple(start), grids[k][tuple(start)][1], {tuple(goal)}, jumps=jumps[k], ice=ices[k])
        if path is None:
            fail(f'{floors[k]["map"]}: no walk from {start} to {goal}')
        c = tuple(start)
        for d in path:
            c = (c[0] + STEP[d][0], c[1] + STEP[d][1])
            if jumps[k].get(c) == d:
                c = (c[0] + STEP[d][0], c[1] + STEP[d][1])
            if c in ices[k]:
                c = slideTo({**grids[k], **shut}, c, d, ices[k], jumps[k])
                moves.append((d, (floors[k]['map'], *c), 'slide'))
                continue
            moves.append((d.lower(), (floors[k]['map'], *c), 'smash') if c in barred[k] else (d, (floors[k]['map'], *c)))
        if last:
            side = next((g for way, g in floors[k].get('gates', {}).items() if tuple(floors[k]['ways'][way]) == tuple(goal)), None)
            if side:                                    # a gate lets out whoever walks on past it; a ladder takes whoever steps on it
                moves.append(({'N': 'U', 'S': 'D'}[side], last, 'warp'))
            else:
                moves[-1] = (moves[-1][0], last, 'warp')

    def onto(k):
        """Where whoever comes back to floor k by its way on stands: on the ladder, or a tile out of a stairway's door."""
        x, y = floors[k]['ways']['on']
        return x, y + bool(floors[k].get('stairs') and 'sides' not in floors[k])

    def visitNooks(k, cur):
        """Smash a way through the rocks and push the boulders aside, to the end of every nook."""
        f, rocks = floors[k], {(o['x'], o['y']) for o in floors[k]['objects'] if o['kind'] == 'rock'}
        for n in f['nooks']:
            goal = (n['x'], n['y'])
            if n['by'] == 'smash':
                shut = {tuple(w): (False, 0) for w in f['ways'].values()}
                path, _, _ = bfs({**grids[k], **{c: (True, 3) for c in rocks}, **shut, tuple(cur): grids[k][tuple(cur)]}, tuple(cur), grids[k][tuple(cur)][1], {goal}, jumps=jumps[k])
                if path is None:
                    fail(f'{f["map"]}: no way through the rocks to {goal}')
                for d in path:
                    c = (cur[0] + STEP[d][0], cur[1] + STEP[d][1])
                    if jumps[k].get(c) == d:
                        c = (c[0] + STEP[d][0], c[1] + STEP[d][1])
                    moves.append((d.lower(), (f['map'], *c), 'smash') if c in rocks else (d, (f['map'], *c)))
                    if c in rocks:
                        rocks.remove(c)
                        grids[k][c] = (True, 3)
                    cur = c
            else:
                for i, (x, y, d) in enumerate(n['play']):       # the first push asks for Strength
                    dx, dy = STEP[d]
                    walk(k, cur, (x - dx, y - dy))
                    moves.append((d if i else d.lower(), (f['map'], x, y), 'push'))
                    grids[k][x, y], grids[k][x + dx, y + dy] = (True, 3), (False, 0)
                    cur = (x, y)
                walk(k, cur, goal)
            cur = goal
        return cur

    def visitRink(k, cur, rink):
        """Onto the rink's ice, to the stop on it that takes the most moves."""
        part, todo = {(rink['x'], rink['y'])}, [(rink['x'], rink['y'])]
        for x, y in todo:
            near = {(x + dx, y + dy) for dx in (-1, 0, 1) for dy in (-1, 0, 1)} & ices[k] - part
            part |= near
            todo += near
        shut, best = {tuple(w): (False, 0) for w in floors[k]['ways'].values()}, None
        for goal in sorted(part):
            path, _, _ = bfs({**grids[k], **shut, tuple(cur): grids[k][tuple(cur)]}, tuple(cur), grids[k][tuple(cur)][1], {goal}, jumps=jumps[k], ice=ices[k])
            if path and (best is None or len(path) > best[0]):
                best = (len(path), goal)
        if best is None:
            return cur
        walk(k, cur, best[1])
        return best[1]

    def visitThinIce(k, cur):
        """Over the ice to its far end and out again, no tile twice; then back onto the last of it, which has cracked: down to the floor below, and up again."""
        f, way = floors[k], [tuple(c) for c in floors[k]['thinIce']['way']]
        out = [next(c for c in ((x + dx, y + dy) for dx, dy in STEP.values()) if grids[k].get(c, (False,))[0]) for x, y in (way[0], way[-1])]
        walk(k, cur, out[0])
        for a, b in zip([out[0], *way], [*way, out[1]]):
            moves.append((next(d for d, s in STEP.items() if (a[0] + s[0], a[1] + s[1]) == b), (f['map'], *b)))
        return fall(k, out[1], way[-1], next(j for j in (k - 1, k + 1) if 0 <= j < len(floors) and floors[j]['map'] == f['thinIce']['below']))

    def visitCracks(k, cur):
        """Onto cracked ground (overworld/solver/pillar.js): down to the floor below, and up again."""
        a, b = next(((x + dx, y + dy), (x, y)) for x, y in floors[k]['cracks'] for dx, dy in STEP.values() if grids[k].get((x + dx, y + dy), (False,))[0])
        walk(k, cur, a)
        return fall(k, a, b, k - 1)

    def fall(k, a, b, below):
        """From a onto b, which gives way, and back to floor k by its ladder."""
        f = floors[k]
        moves.append((next(d for d, s in STEP.items() if (a[0] + s[0], a[1] + s[1]) == b), (floors[below]['map'], *b), 'warp'))
        if below > k:
            homeward(below, b, floors[below]['ways']['back'], (f['map'], *f['ways']['on']), swum=False)
        else:
            x, y = f['ways']['back']
            onward(below, b, floors[below]['ways']['on'], (f['map'], x, y + bool(f.get('stairs'))))
            if f.get('stairs'):                                     # whoever comes out of a doorway has taken a step already
                return x, y + 1
        x, y = f['ways']['on' if below > k else 'back']                # off the ladder, so that it can be taken again
        d, c = next((d, (x + dx, y + dy)) for d, (dx, dy) in STEP.items() if grids[k].get((x + dx, y + dy), (False,))[0])
        moves.append((d, (f['map'], *c)))
        return c

    def swim(k, start, goal, last=None):
        """Over floor k's water to a cell, not onto its ladders."""
        shut = {tuple(w) for name, w in floors[k]['ways'].items() if name != 'end' and tuple(w) != tuple(goal)}
        moves.extend((d, (floors[k]['map'], *c)) for d, c in surfTo(grids[k], tuple(start), tuple(goal), shut))
        if last:
            moves[-1] = (moves[-1][0], last, 'warp')

    def shoreOf(k):
        return tuple(floors[k]['lakes'][0]['from'])

    def onward(k, cur, goal, last=None):                # to the way on, by Surf where it lies over the first lake
        if floors[k].get('surfWay'):
            walk(k, cur, shoreOf(k))
            swim(k, shoreOf(k), goal, last)
        else:
            walk(k, cur, goal, last)
        if last:
            grids[k] = dict(asFound[k])

    def homeward(k, cur, goal, last=None, swum=True):              # and from it
        if swum and floors[k].get('surfWay'):
            swim(k, cur, shoreOf(k))
            cur = shoreOf(k)
        walk(k, cur, goal, last)
        if last:
            grids[k] = dict(asFound[k])

    if through:
        cur = floors[0]['ways']['out']
        for k, f in enumerate(floors):
            if 'exit' in f['ways']:
                homeward(k, cur, f['ways']['exit'])
                return moves + [('D', far, 'warp')]
            onward(k, cur, f['ways']['on'], (floors[k + 1]['map'], *floors[k + 1]['ways']['back']))
            cur = floors[k + 1]['ways']['back']
    for k, f in enumerate(floors):
        cur = f['ways']['out' if k == 0 else 'back']
        shutIn = nookCells(f, grids[k], jumps[k])                 # what rocks and boulders shut off is passed by
        cur, high = [cur[0], cur[1] + bool(f.get('outdoor') or (k and f.get('stairs') and 'sides' not in f) or f.get('stairsOut'))], {c for c, (ok, e) in grids[k].items() if ok and e == 4 and c not in shutIn}
        while high:                                     # one spot on each terrace
            goal = min(high)
            walk(k, cur, goal)
            cur, todo = goal, [goal]
            while todo:
                x, y = todo.pop()
                if (x, y) in high:
                    high.remove((x, y))
                    todo += [(x + dx, y + dy) for dx, dy in STEP.values()]
        for b in f.get('switches', {}).get('barriers', []):          # through every barrier while it stands open, and so by every way round
            goal = (b['x'] + b['w']//2, b['y'] + b['h'] - 1)
            walk(k, cur, goal)
            cur = goal
        for b in f.get('bridges', []):                  # over it from end to end, and under it from side to side
            if 'x' in b:
                y = (b['y0'] + b['y1'])//2
                goals = ((b['x'], b['y0']), (b['x'], b['y1']), (b['x'] - 1, y), (b['x'] + 2, y))
            else:
                x = (b['x0'] + b['x1'])//2
                goals = ((b['x0'], b['y']), (b['x1'], b['y']), (x, b['y'] - 1), (x, b['y'] + 2))
            for goal in goals:
                walk(k, cur, goal)
                cur = goal
        for g in f.get('ledges', []):                   # off every ledge
            key = {'S': 'D', 'W': 'L', 'E': 'R'}[g['dir']]
            dx, dy = STEP[key]
            if (g['x'] + dx, g['y'] + dy) in shutIn:
                continue
            walk(k, cur, (g['x'] - dx, g['y'] - dy))
            cur = (g['x'] + dx, g['y'] + dy)
            moves.append((key, (floors[k]['map'], *cur)))
        for door in f.get('doors', []):                 # through every door, both ways
            walk(k, cur, door['from'])
            cur = tuple(door['to'])
            moves.append((door['key'], (f['map'], *cur), 'warp'))
        for lake in f.get('lakes', []):                 # onto the water by Surf, a tile further, and back ashore
            x, y = lake['x'], lake['y']
            bank = tuple(lake['from'])
            dx, dy = x - bank[0], y - bank[1]
            out, back = next((d, b) for d, b in ('du', 'ud', 'lr', 'rl') if STEP[d.upper()] == (dx, dy))
            walk(k, cur, bank)
            for d, c in ((out, (x, y)), (out.upper(), (x + dx, y + dy)), (back.upper(), (x, y)), (back.upper(), bank)):
                moves.append((d, (floors[k]['map'], *c)))
            if 'alcove' in lake:                        # and over it, to the ground only a surfer gets to, and back
                swim(k, bank, lake['alcove'][:2])
                swim(k, lake['alcove'][:2], bank)
            cur = bank
        if 'dive' in f:                                 # down through its pool, along the seabed, up in the hidden chamber, through that, and back the same way
            d, pool = f['dive'], next(p for p in f['lakes'] if f['dive']['from'][0] - 1 <= p['x'] <= f['dive']['from'][2] + 1 and f['dive']['from'][1] - 1 <= p['y'] <= f['dive']['from'][3] + 1)
            bank, down, up = tuple(pool['from']), tuple(d['from'][:2]), tuple(d['to'][:2])
            bed = {(x, y): (c == 0, 3) for y, row in enumerate(maps[d['map']]['blocks']['collision']) for x, c in enumerate(row)}

            def along(start, goal):
                path, _, _ = bfs(bed, start, 3, {goal})
                if path is None:
                    fail(f'{d["map"]}: no way along the seabed')
                c = start
                for key in path:
                    c = (c[0] + STEP[key][0], c[1] + STEP[key][1])
                    moves.append((key, (d['map'], *c)))
            walk(k, cur, bank)
            swim(k, bank, down)
            moves.append(('D', (d['map'], *down), 'dive'))
            along(down, up)
            moves.append(('U', (f['map'], *up), 'rise'))
            x0, y0, x1, y1 = d['chamber']
            at = up
            for goal in ((x0, y0), (x1, y0), up):
                swim(k, at, goal)
                at = goal
            moves.append(('D', (d['map'], *up), 'dive'))
            along(up, down)
            moves.append(('U', (f['map'], *down), 'rise'))
            swim(k, down, bank)
            cur = bank
        if f.get('nooks'):
            cur = visitNooks(k, cur)
        for rink in f.get('rinks', []):
            cur = visitRink(k, cur, rink)
        if 'thinIce' in f:
            cur = visitThinIce(k, cur)
        if f.get('cracks'):
            cur = visitCracks(k, cur)
        if 'exit' in f['ways']:
            homeward(k, cur, f['ways']['exit'])
            grids[k] = dict(asFound[k])
            moves.extend([('D', far, 'warp'), ('U', (floors[k]['map'], *f['ways']['exit']), 'warp')])
            cur = f['ways']['exit']
        if 'on' in f['ways']:
            up = floors[k + 1]
            onward(k, cur, f['ways']['on'], (up['map'], up['ways']['back'][0], up['ways']['back'][1] + bool(up.get('outdoor') or (up.get('stairs') and 'sides' not in up))))          # out of a cave mouth, a tile further
        else:
            if 'end' in f['ways']:                  # a forest whose way out is on its last floor has no other end
                onward(k, cur, f['ways']['end'])
                cur = f['ways']['end']
            for j in range(k, 0, -1):
                homeward(j, cur, floors[j]['ways']['back'], (floors[j - 1]['map'], *onto(j - 1)))
                cur = onto(j - 1)
            homeward(0, cur, floors[0]['ways']['out'], front if floors[0].get('stairsOut') else None)
    if not floors[0].get('stairsOut'):          # else up the stairs and out already
        moves.append(('D', front, 'warp'))
    return moves


def buildDriver(out):
    """Compile regionWalkDriver.c into `out`; regionViewTest.py uses it too."""
    driver = os.path.join(out, 'regionWalkDriver')
    flags = subprocess.run(['pkg-config', '--cflags', '--libs', 'libmgba'], capture_output=True, text=True)
    libs = flags.stdout.split() if flags.returncode == 0 else ['-lmgba']
    r = subprocess.run(['cc', '-O1', '-o', driver, os.path.join(HERE, 'regionWalkDriver.c'), *libs], capture_output=True, text=True)
    if r.returncode:
        fail('regionWalkDriver.c did not compile:\n' + r.stderr[-3000:])
    return driver


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('engine')
    ap.add_argument('package')
    ap.add_argument('--timeout', type=int, default=600)
    ap.add_argument('--out', default=None)
    ap.add_argument('--jobs', type=int, default=os.cpu_count() or 2)
    ap.add_argument('--no-build', action='store_true')
    ap.add_argument('--inside', action='store_true', help='only to the doors that lead inside, and through what lies behind them')
    a = ap.parse_args()
    engine, packageDir = os.path.abspath(a.engine), os.path.abspath(a.package)
    out = os.path.abspath(a.out or os.path.join(engine, 'region-walk'))
    pkg, maps = loadRegion(packageDir)
    kb = addedMetatiles.loadKb()
    moves = plan(pkg, maps, kb, a.inside)
    crossings = sum(1 for i, (_, o, *_) in enumerate(moves) if (moves[i - 1][1][0] if i else pkg['quickStart']['map']) != o[0])
    print(f'tour: {len(moves)} steps through {len(maps)} maps, {crossings} seam crossings and doors')

    if not a.no_build:
        try:
            quickStart.apply(engine, start=pkg['quickStart'])
        except quickStart.QuickStartError as e:
            fail(str(e))
        r = subprocess.run(['make', f'-j{a.jobs}'], cwd=engine, capture_output=True, text=True)
        if r.returncode:
            fail('test build failed:\n' + '\n'.join((r.stdout + r.stderr).splitlines()[-30:]))

    os.makedirs(out, exist_ok=True)
    folder = {mid: m['map']['name'] for mid, m in maps.items()}
    ids = {mid: mapId(engine, folder[mid]) for mid in maps}
    stepsPath = os.path.join(out, 'steps.txt')
    with open(stepsPath, 'w') as f:
        for i, (d, (mid, x, y), *warp) in enumerate(moves):
            g, n = ids[mid]
            f.write(f'{warp[0] if warp else ""}{i + 1:04d}_{folder[mid]} {d} {g} {n} {x} {y}\n')
    driver = buildDriver(out)
    qs = pkg['quickStart']
    g, n = ids[qs['map']]
    cmd = [driver, os.path.join(engine, 'pokeemerald.gba'), out, f'0x{symbolAddress(engine, "gSaveBlock1Ptr"):08X}',
           str(g), str(n), str(qs['x']), str(qs['y']), stepsPath,
           f'0x{symbolAddress(engine, "gTasks"):08X}', f'0x{symbolAddress(engine, "Task_MapNamePopUpWindow"):08X}']
    print('running:', ' '.join(cmd), flush=True)
    try:
        subprocess.run(cmd, timeout=a.timeout)
    except subprocess.TimeoutExpired:
        print(f'driver stopped after {a.timeout}s')
    resultPath = os.path.join(out, 'walkResult.json')
    if not os.path.exists(resultPath):
        fail(f'no {resultPath}: the driver never finished')
    result = json.load(open(resultPath))
    steps = result.get('steps', [])
    bad = [s for s in steps if not s['ok']]
    for s in bad:
        print(f'FAIL  {s["name"]}: expected {s["expected"]}, got {s["got"]}')
    if result.get('error'):
        print('ERROR:', result['error'])
    ok = result.get('ok') and len(steps) == len(moves) and result.get('seamsCrossed') == crossings
    print(f'{len(steps) - len(bad)} of {len(moves)} steps matched, {result.get("seamsCrossed", 0)} of {crossings} seam crossings; '
          f'region walk {"passed" if ok else "FAILED"} (screenshots in {out})')
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
