#!/usr/bin/env python3
"""O7 checkers: can a generated region be finished, do its seams hold, is any tree cut in half, is the tile work clean?

Usage:
    python3 tools/overworld/regionCheck.py PACKAGE [--out REPORT_JSON]

Reads the package the ROM is built from (tools/export/solvedRegion.py), not the solver's own output, so what is
checked is what ships. The solver's gates (overworld/solver/gates.js) look at the squares laid side by side. This
looks at them the way the game shows them: from inside one map, where the engine draws the map, a strip of each
connected map, and the 2x2 border block everywhere else (src/fieldmap.c: InitBackupMapLayoutConnections and
GetBorderBlockAt). A square that only touches the current one at a corner is NOT drawn; the border block is.

Checks (level "fail" stops a region, "flag" is for a person to look at):
  finish   fail: a scenery map the player could enter; a port, or a whole map, the player can't walk to from the start; a spot they can walk into and not
           back out of. flag: a pocket of walkable ground the player can see and never reach, not even by Rock Climb.
  seam     fail: a connection without its mate, or a crossing open on one side only. flag: a corner where the player
           sees the border block in place of the square that is really there.
  wall     fail: an invisible wall, a blocked tile that looks open (on Emerald's maps it is open at least half the time) beside
           ground or water the player gets to, or past the edge of a map. A building or a landmark is drawn solid.
  tree     fail: a tree with a missing half, in any view the player can stand in. Trees cut out of sight aren't
           listed, only counted.
  polish   flag: a sign with nothing to read; a screen of bare grass with nothing on it.

Tree halves come from TREE_NEEDS below: which halves each tree metatile must touch, checked against the O4 knowledge
base by testRegionCheck.py. Movement rules are the gates': collision, ledges one-way, elevation 0 and 15 match all.
Standard library only.
"""
import argparse
import collections
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import addedMetatiles  # noqa: E402

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
REPORT_FORMAT = 'poke-region-map-region-check/1'
NUM_PRIMARY = 512
STEP = {'up': (0, -1), 'down': (0, 1), 'left': (-1, 0), 'right': (1, 0)}
MATE = {'up': 'down', 'down': 'up', 'left': 'right', 'right': 'left'}
PORT_SIDE = {'N': 'up', 'S': 'down', 'W': 'left', 'E': 'right'}
JUMP = {'JUMP_SOUTH': 'down', 'JUMP_NORTH': 'up', 'JUMP_EAST': 'right', 'JUMP_WEST': 'left'}
BRIDGE = 'BRIDGE_OVER'
WET = ('WATER', 'POND', 'PUDDLE_DEEP', 'WATERFALL', 'CURRENT')

# what the engine keeps around a map: 7 cells on every side, 8 on the east (MAP_OFFSET, include/fieldmap.h)
PAD = 7
PAD_EAST = 8
# the 240x160 screen with the player in the middle: 7 cells left and right, 5 up and down (the outer rows half shown)
VIEW_X, VIEW_Y = 7, 5

# Emerald's General trees. Column trees are 1x2 and share their middles when stacked; round trees are 2x2.
COLUMN_TOP, COLUMN_MID, COLUMN_FOOT = {14, 15, 29, 37, 64, 206, 403}, {198, 199}, {22, 23}
TOP_LEFT, TOP_RIGHT = {468, 470, 508}, {469, 471, 509}
FOOT_LEFT, FOOT_RIGHT = {476, 478, 484, 486, 492, 499}, {477, 479, 485, 487, 493, 498}
FOOT_OVER_COLUMN = {492, 493}                   # a round tree's foot with a column tree's crown in front of it
TREES = COLUMN_TOP | COLUMN_MID | COLUMN_FOOT | TOP_LEFT | TOP_RIGHT | FOOT_LEFT | FOOT_RIGHT


def treeNeeds():
    """{direction: {metatile: metatiles that finish the tree on that side}}"""
    needs = {d: {} for d in STEP}

    def rule(direction, tiles, partners):
        for t in tiles:
            needs[direction][t] = partners
    rule('down', COLUMN_TOP | COLUMN_MID | FOOT_OVER_COLUMN, COLUMN_MID | COLUMN_FOOT)
    rule('up', COLUMN_MID | COLUMN_FOOT, COLUMN_TOP | COLUMN_MID | FOOT_OVER_COLUMN)
    rule('down', TOP_LEFT, FOOT_LEFT)
    rule('down', TOP_RIGHT, FOOT_RIGHT)
    rule('up', FOOT_LEFT, TOP_LEFT)
    rule('up', FOOT_RIGHT, TOP_RIGHT)
    rule('down', {476, 498}, TOP_LEFT)          # these feet already show the next tree's tip
    rule('down', {477, 499}, TOP_RIGHT)
    rule('right', TOP_LEFT, TOP_RIGHT)
    rule('left', TOP_RIGHT, TOP_LEFT)
    rule('right', FOOT_LEFT, FOOT_RIGHT)
    rule('left', FOOT_RIGHT, FOOT_LEFT)
    return needs


TREE_NEEDS = treeNeeds()
SIGNS = {3}                                     # General 3: the metal route sign
GROUND = {1, 2, 13, 211, 212}                   # General's short grass and the banks south of water
CROWN = 29                                      # a tree's crown at a bank, blocked 30 times in Emerald's 71
PLAIN = {1}                                     # General 1: plain short grass


def cut(a, b, direction):
    """Is a tree cut where metatile b lies on a's `direction` side? Secondary art may draw its own trees, so it passes."""
    if a >= NUM_PRIMARY or b >= NUM_PRIMARY:
        return False
    need, back = TREE_NEEDS[direction].get(a), TREE_NEEDS[MATE[direction]].get(b)
    return (need is not None and b not in need) or (back is not None and a not in back)


def bikesOnly(maps):
    """Cells whose trigger turns walkers back: the ramps of the Cycling Road (tools/export/solvedRegion.py rampScripts)."""
    return {(m, e['x'], e['y']) for m, d in maps.items() for e in d['map'].get('coord_events') or [] if 'EventScript_CyclingRoad' in e.get('script', '')}


class Region:
    """Maps in the package format, joined by their connections. maps: {MAP_ID: package map}."""

    def __init__(self, maps, kb, lookOnly=(), drawn=None, yards=()):
        self.maps, self.kb, self.lookOnly = maps, kb, set(lookOnly)     # lookOnly: scenery maps nobody can enter
        self.drawn = drawn or {}                    # {map: [(x, y, w, h), ..]}, its buildings and landmarks
        self.men = {(d['map'], *d['man']) for d in yards}       # the Day Care's man, who keeps everybody out of the yard behind him
        self.yards = {d['map']: d['fence'] for d in yards}
        self.open_ = {}
        self.bikesOnly = bikesOnly(maps)            # the Cycling Road's ramps, shut to whoever is on foot
        self.size = {m: (d['layout']['width'], d['layout']['height']) for m, d in maps.items()}
        self.conns = {m: [c for c in (d['map'].get('connections') or []) if c['direction'] in STEP] for m, d in maps.items()}
        self.cells = {}
        for m, d in maps.items():
            sec = d['layout']['secondary_tileset'].replace('gTileset_', '').lower()
            b = d['blocks']
            self.cells[m] = [[(mid, b['collision'][y][x], b['elevation'][y][x], self.behaviour(sec, mid))
                              for x, mid in enumerate(row)] for y, row in enumerate(b['metatile'])]

    def behaviour(self, sec, mid):
        t = self.kb['tilesets']['general' if mid < NUM_PRIMARY else sec]
        i = mid if mid < NUM_PRIMARY else mid - NUM_PRIMARY
        return t[i]['behaviour'] if i < len(t) else 'NORMAL'

    def looksOpen(self, c):
        """Does the tile look like somewhere to go, though it may be blocked here?"""
        m, x, y = c
        mid, _, _, beh = self.cell(c)
        if mid == CROWN or c in self.men:
            return False
        if mid not in GROUND and not any(w in beh for w in WET) and any(X <= x < X + w and Y <= y < Y + h for X, Y, w, h in self.drawn.get(m, ())):
            return False
        sec = 'general' if mid < NUM_PRIMARY else self.maps[m]['layout']['secondary_tileset'].replace('gTileset_', '').lower()
        if (sec, mid) not in self.open_:
            seen = self.kb['cells'].get(sec, {}).get(str(mid), [])
            total = sum(n for _, _, n in seen)
            self.open_[sec, mid] = total > 0 and 2*sum(n for coll, _, n in seen if not coll) >= total
        return self.open_[sec, mid]

    def at(self, m, x, y):
        """The cell at (x, y) of map m, following a connection past the edge: (map, x, y), or None where the border is."""
        w, h = self.size[m]
        if 0 <= x < w and 0 <= y < h:
            return m, x, y
        for c in self.conns[m]:
            if c['map'] not in self.maps:
                continue
            cw, ch = self.size[c['map']]
            off, d = c['offset'], c['direction']
            if d == 'up' and y < 0:
                p = (x - off, y + ch)
            elif d == 'down' and y >= h:
                p = (x - off, y - h)
            elif d == 'left' and x < 0:
                p = (x + cw, y - off)
            elif d == 'right' and x >= w:
                p = (x - w, y - off)
            else:
                continue
            if 0 <= p[0] < cw and 0 <= p[1] < ch:
                return (c['map'], *p)
        return None

    def view(self, m):
        """What the engine draws around map m: {(x, y): (metatile, cell or None for the border block)}."""
        w, h = self.size[m]
        border = self.maps[m]['border']['metatile']
        out = {}
        for y in range(-PAD, h + PAD):
            for x in range(-PAD, w + PAD_EAST):
                c = self.at(m, x, y)
                # GetBorderBlockAt picks by (x + 1) & 1 in padded coordinates, 7 more than ours: our own parity
                out[(x, y)] = (self.cells[c[0]][c[2]][c[1]][0], c) if c else (border[y % len(border)][x % len(border[0])], None)
        return out

    def byWater(self, c):
        """Within two cells of water: a bank that ends at a map's edge may be walkable on one side of it."""
        near = (self.at(c[0], c[1] + i, c[2] + j) for j in range(-3, 4) for i in range(-3, 4))
        return any(n and any(w in self.cell(n)[3] for w in WET) for n in near)

    def cell(self, c):
        return self.cells[c[0]][c[2]][c[1]]

    def inYard(self, c):
        """The Day Care's yard, seen over its fence and never entered, and the tree at each end of the fence."""
        X, Y, w, h = self.yards.get(c[0], (0, 0, -2, 0))
        return X - 1 <= c[1] <= X + w and Y <= c[2] < Y + h

    def walkable(self, c):
        _, coll, _, beh = self.cell(c)
        return coll == 0 and c not in self.men and c not in self.bikesOnly and not beh.startswith(('JUMP_', 'IMPASSABLE')) and (beh == 'SHALLOW_WATER' or beh.startswith(BRIDGE) or not any(w in beh for w in WET))

    def deck(self, c):
        """The floor of the Cycling Road (overworld/solver/deck.js), which is only ridden on."""
        mid, _, elev, _ = self.cell(c)
        return mid >= NUM_PRIMARY and elev in (0, 4) and self.maps[c[0]]['layout']['secondary_tileset'] == 'gTileset_CyclingRoad'

    def under(self, c):
        """A raised bridge, which whoever surfs passes under."""
        _, coll, elev, beh = self.cell(c)
        return coll == 0 and elev == 15 and beh.startswith(BRIDGE)

    def surfable(self, c):
        _, coll, elev, beh = self.cell(c)
        return coll == 0 and elev == 1 and any(w in beh for w in WET)

    def moves(self, state, surf=False, climb=False):
        """Steps from (cell, elevation). surf: also onto open water from field ground (elevation 3), over it, and back.
        climb: also up and down a wall by Rock Climb, over all its holds at once."""
        c, elev = state
        afloat = surf and elev == 1 and (self.surfable(c) or self.under(c))
        for d, (dx, dy) in STEP.items():
            n = self.at(c[0], c[1] + dx, c[2] + dy)
            if n and JUMP.get(self.cell(n)[3]) == d:
                n = self.at(n[0], n[1] + dx, n[2] + dy)
            if climb and dy and n and self.cell(n)[3] == 'ROCK_CLIMB' and not afloat:
                while n and self.cell(n)[3] == 'ROCK_CLIMB':
                    n = self.at(n[0], n[1], n[2] + dy)
                if n and self.walkable(n):
                    yield n, self.cell(n)[2]
                continue
            if n is None:
                continue
            if surf and self.surfable(n):
                if afloat or elev == 3:
                    yield n, 1
                continue
            if afloat and self.under(n):
                yield n, 1
                continue
            if not self.walkable(n):
                continue
            e = self.cell(n)[2]
            if afloat:
                if e == 3:
                    yield n, 3
                continue
            if elev == 0 or e in (0, 15, elev):
                yield n, elev if e == 15 else e

    def reach(self, start, surf=False, climb=False):
        """Every (cell, elevation) the player can stand in from `start`, and the steps between them, reversed."""
        s = (start, self.cell(start)[2])
        seen, back, queue = {s}, collections.defaultdict(list), collections.deque([s])
        while queue:
            a = queue.popleft()
            for b in self.moves(a, surf, climb):
                back[b].append(a)
                if b not in seen:
                    seen.add(b)
                    queue.append(b)
        home, queue = {s}, collections.deque([s])
        while queue:
            for a in back[queue.popleft()]:
                if a not in home:
                    home.add(a)
                    queue.append(a)
        return seen, home


def flag(check, level, rule, m, x, y, w=1, h=1, **more):
    return {'check': check, 'level': level, 'rule': rule, 'map': m, 'x': x, 'y': y, 'w': w, 'h': h, **more}


def groups(cells):
    """Side-by-side cells of one map, as sorted lists."""
    left, out = set(cells), []
    while left:
        todo, got = [left.pop()], []
        while todo:
            x, y = todo.pop()
            got.append((x, y))
            for dx, dy in STEP.values():
                n = (x + dx, y + dy)
                if n in left:
                    left.remove(n)
                    todo.append(n)
        out.append(sorted(got))
    return sorted(out)


def box(cells):
    xs, ys = [c[0] for c in cells], [c[1] for c in cells]
    return min(xs), min(ys), max(xs) - min(xs) + 1, max(ys) - min(ys) + 1


def seenFrom(stand):
    """Cells on screen from any of the cells in `stand` (one map's)."""
    return {(x + dx, y + dy) for x, y in stand for dx in range(-VIEW_X, VIEW_X + 1) for dy in range(-VIEW_Y, VIEW_Y + 1)}


def checkFinish(region, stand, seen, home, ports, climbed=()):
    out = []
    for m in region.maps:
        if m in region.lookOnly:
            if stand[m] or any(c[1] == 0 for row in region.cells[m] for c in row):
                out.append(flag('finish', 'fail', 'scenery map can be entered', m, 0, 0, *region.size[m]))
        elif not stand[m]:
            out.append(flag('finish', 'fail', 'map never reached', m, 0, 0, *region.size[m]))
    for m, side, cells in ports:
        missed = [c for c in cells if c not in stand[m]]
        if missed:
            out.append(flag('finish', 'fail', 'opening not reached', m, *box(missed), side=side))
    stuck = collections.defaultdict(set)
    for c, _ in seen - home:
        stuck[c[0]].add(c[1:])
    for m, cells in stuck.items():
        for g in groups(cells):
            out.append(flag('finish', 'fail', 'no way back out', m, *box(g), cells=len(g)))
    for m in region.maps:
        shown = seenFrom(stand[m])
        w, h = region.size[m]
        rest = {(x, y) for y in range(h) for x in range(w) if (x, y) not in stand[m] and (m, x, y) not in climbed and region.walkable((m, x, y)) and not region.deck((m, x, y)) and not region.inYard((m, x, y))}
        for g in groups(rest):
            if any(c in shown for c in g):
                out.append(flag('finish', 'flag', 'ground the player sees and never reaches', m, *box(g), cells=len(g)))
    return out


def checkWalls(region, afloat):
    """Owner, 2026-12-24: \"I want nowhere for the player to be able to run into an invisible wall.\" """
    bad = collections.defaultdict(set)
    for m, cells in afloat.items():
        for x, y in cells:
            for dx, dy in STEP.values():
                n = region.at(m, x + dx, y + dy)
                if n and region.cell(n)[1] and region.looksOpen(n):
                    bad[n[0]].add(n[1:])
    return [flag('wall', 'fail', 'an invisible wall', m, *box(g), cells=len(g)) for m, cells in sorted(bad.items()) for g in groups(cells)]


def checkSeams(region, stand):
    out = []
    for m, conns in region.conns.items():
        w, h = region.size[m]
        for c in conns:
            other, d = c['map'], c['direction']
            if other not in region.maps:
                continue
            if other not in region.lookOnly and not any(b['map'] == m and b['direction'] == MATE[d] and b['offset'] == -c['offset'] for b in region.conns[other]):
                out.append(flag('seam', 'fail', 'connection without its mate', m, 0, 0, w, h, other=other))
            edge = [(x, 0 if d == 'up' else h - 1) for x in range(w)] if d in ('up', 'down') else \
                   [(0 if d == 'left' else w - 1, y) for y in range(h)]
            odd = []
            for x, y in edge:
                n = region.at(m, x + STEP[d][0], y + STEP[d][1])
                if n and n[0] == other and region.walkable((m, x, y)) != region.walkable(n) and not region.byWater((m, x, y)):
                    odd.append((x, y))
            for g in groups(odd):
                out.append(flag('seam', 'fail', 'open on one side only', m, *box(g), other=other))
        # the four corners: border block on screen where a connected map has a neighbour of its own
        shown = seenFrom(stand[m])
        for sx, sy, vert, horiz in ((-1, -1, 'up', 'left'), (w, -1, 'up', 'right'), (-1, h, 'down', 'left'), (w, h, 'down', 'right')):
            real = None
            for d, (ox, oy) in ((vert, (sx, 0)), (horiz, (0, sy))):
                n = next((c for c in conns if c['direction'] == d and c['map'] in region.maps), None)
                if n is None or real:
                    continue
                nw, nh = region.size[n['map']]
                px = sx - n['offset'] if d == vert else (nw - 1 if d == 'left' else 0)
                py = sy - n['offset'] if d == horiz else (nh - 1 if d == 'up' else 0)
                real = region.at(n['map'], px, py)
            if real is None or region.at(m, sx, sy):
                continue
            xs = range(-PAD, 0) if sx < 0 else range(w, w + PAD)
            ys = range(-PAD, 0) if sy < 0 else range(h, h + PAD)
            border = region.maps[m]['border']['metatile']
            wrong, n = [], 0
            for y in ys:
                for x in xs:
                    if (x, y) not in shown:
                        continue
                    n += 1
                    rx, ry = real[1] + x - sx, real[2] + y - sy
                    rw, rh = region.size[real[0]]
                    if 0 <= rx < rw and 0 <= ry < rh and region.cells[real[0]][ry][rx][0] != border[y % len(border)][x % len(border[0])]:
                        wrong.append((x, y))
            if wrong:
                out.append(flag('seam', 'flag', 'corner shows the border, not the square there', m, *box(wrong),
                                other=real[0], cells=len(wrong), shown=n))
    return out


def checkTrees(region, stand):
    """Cut trees in every map's own view. Returns the flags for cuts on screen, and how many are never on screen."""
    out, hidden = [], 0
    for m in region.maps:
        view, shown = region.view(m), seenFrom(stand[m])
        w, h = region.size[m]
        bad = collections.defaultdict(set)
        for (x, y), (mid, c) in view.items():
            for d in ('right', 'down'):
                n = (x + STEP[d][0], y + STEP[d][1])
                if n not in view or not cut(mid, view[n][0], d):
                    continue
                if (x, y) not in shown or n not in shown:
                    hidden += 1
                    continue
                other = view[n][1]
                place = ('inside a map' if c and other and c[0] == other[0] else 'across a seam' if c and other else
                         'against the border')
                # a cut in the strip of a neighbour is that neighbour's own; count it there
                if place == 'inside a map' and c[0] != m and c[0] not in region.lookOnly:
                    continue
                bad[place].add((x, y))
                bad[place].add(n)
        for place, cells in sorted(bad.items()):
            for g in groups(cells):
                out.append(flag('tree', 'fail', f'tree cut {place}', m, *box(g), cells=len(g)))
    return out, hidden


def checkPolish(region, stand):
    out = []
    for m, d in region.maps.items():
        w, h = region.size[m]
        signs = {(e['x'], e['y']) for e in d['map'].get('bg_events') or []}
        shown = seenFrom(stand[m])
        for y in range(h):
            for x in range(w):
                if region.cells[m][y][x][0] in SIGNS and (x, y) not in signs and (x, y) in shown:
                    out.append(flag('polish', 'flag', 'sign with nothing to read', m, x, y))
        view = region.view(m)
        bare = {(x, y) for x, y in stand[m] if all(view[(x + dx, y + dy)][0] in PLAIN
                for dx in range(-VIEW_X, VIEW_X + 1) for dy in range(-VIEW_Y + 1, VIEW_Y))}
        for g in groups(bare):
            out.append(flag('polish', 'flag', 'a whole screen of bare grass', m, *box(g), cells=len(g)))
    return out


def check(region, start, ports=(), sea=()):
    """start: (map, x, y). ports: [(map, side, [(x, y), ..])], the openings the plan asked for. sea: maps on a sea route,
    which only have to be reached over water. Trees and corners are judged from wherever the player can walk or surf."""
    if not region.walkable(start):
        raise ValueError(f'the start {start} is not walkable')
    seen, home = region.reach(start)
    stand = {m: set() for m in region.maps}
    for c, _ in seen:
        stand[c[0]].add(c[1:])
    afloat = {m: set() for m in region.maps}
    for c, _ in region.reach(start, surf=True)[0]:
        afloat[c[0]].add(c[1:])
    climbed = {c for c, _ in region.reach(start, surf=True, climb=True)[0] if c[1:] not in afloat[c[0]]}        # sheer cliffs (overworld/solver/sheer.js)
    trees, hidden = checkTrees(region, afloat)
    onFoot = {m: afloat[m] if m in sea else stand[m] for m in region.maps}
    flags = checkFinish(region, onFoot, seen, home, ports, climbed) + checkSeams(region, afloat) + checkWalls(region, afloat) + trees + checkPolish(region, onFoot)
    fails = sum(f['level'] == 'fail' for f in flags)
    counts = collections.Counter(f'{f["check"]}: {f["rule"]}' for f in flags)
    return {'format': REPORT_FORMAT, 'pass': not fails, 'fails': fails, 'flagCount': len(flags) - fails,
            'cellsReached': sum(len(s) for s in stand.values()), 'treeCutsOffScreen': hidden,
            'counts': dict(sorted(counts.items())), 'flags': flags}


def loadKb():
    return addedMetatiles.loadKb()


def loadPackage(packageDir):
    """(maps, start, ports, look-only maps) of a package made by tools/export/solvedRegion.py."""
    def read(name):
        with open(os.path.join(packageDir, name), encoding='utf-8') as f:
            return json.load(f)
    pkg = read('forge_package.json')
    maps = {d['map']['id']: d for d in (read(e['file']) for e in pkg['maps'])}
    for m in [pkg['region'].get('bikeShop', {}).get('room'), *(r.get(k) for r in pkg['region'].get('rooms', []) for k in ('room', 'upstairs'))]:
        maps.pop(m, None)
    for s in pkg['region']['squares']:                      # the floors behind the doors aren't part of the open region
        for f in s.get('landmark', {}).get('floors', []):
            del maps[f['map']]
            if 'dive' in f:
                del maps[f['dive']['map']]
        dive = s.get('landmark', {}).get('dive')                # nor is what lies under a dive spot
        for m in [r['map'] for r in ([dive, *([dive['passage'], *dive['rooms']] if 'passage' in dive else [])] if dive else [])]:
            del maps[m]
    qs = pkg['quickStart']
    ports = [(s['map'], PORT_SIDE[side], [(i % maps[s['map']]['layout']['width'], i // maps[s['map']]['layout']['width']) for i in cells])
             for s in pkg['region']['squares'] for side, cells in s['openings'].items()]
    return maps, (qs['map'], qs['x'], qs['y']), ports, [s['map'] for s in pkg['region'].get('scenery', [])]


def drawnBoxes(packageDir):
    """{map: [(x, y, w, h), ..]}: where the package's buildings and landmarks stand."""
    with open(os.path.join(packageDir, 'forge_package.json'), encoding='utf-8') as f:
        return {s['map']: [tuple(b) for b in s.get('drawn', [])] for s in json.load(f)['region']['squares']}


def dayCares(packageDir):
    with open(os.path.join(packageDir, 'forge_package.json'), encoding='utf-8') as f:
        return [r for r in json.load(f)['region'].get('rooms', []) if r['kind'] == 'dayCare']


def leadsInside(landmark, squares):
    """Whether a landmark's doorway takes the player to floors behind it: its own, or those of the dungeon it is the second way out of."""
    return 'floors' in landmark or any([s['x'], s['y']] == landmark.get('exitOf') and 'floors' in s.get('landmark', {}) for s in squares)


def overWater(region, home):
    """Maps that only have to be reached over water: those on a sea route, and those a way that needs Surf ('swim': a square's
    openings by what joins them on foot) cuts off from map `home`."""
    squares = region['squares']
    index = {id(s): i for i, s in enumerate(squares)}

    def node(s, side):
        return index[id(s)], next((i for i, g in enumerate(s.get('swim', [])) if side in g), 0)
    at, joined = {(s['x'], s['y']): s for s in squares}, collections.defaultdict(set)
    for s in squares:
        for side, mate, dx, dy in (('E', 'W', 1, 0), ('S', 'N', 0, 1)):
            o = at.get((s['x'] + dx, s['y'] + dy))
            if side in s['openings'] and o and mate in o['openings']:
                joined[node(s, side)].add(node(o, mate))
                joined[node(o, mate)].add(node(s, side))
    todo = [node(s, side) for s in squares if s['map'] == home for side in s['openings']][:1]
    dry = set(todo)
    while todo:
        for n in joined[todo.pop()] - dry:
            dry.add(n)
            todo.append(n)
    cut = [s['map'] for s in squares if any(node(s, side) not in dry for side in s['openings'])] if any(s.get('swim') for s in squares) else []
    return sorted({s['map'] for s in squares if s.get('sea')} | set(cut))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('package')
    ap.add_argument('--out', default=None, help='write the full report here (JSON); porymapFlags.py reads it')
    a = ap.parse_args()
    maps, start, ports, lookOnly = loadPackage(a.package)
    with open(os.path.join(a.package, 'forge_package.json'), encoding='utf-8') as f:
        sea = overWater(json.load(f)['region'], start[0])
    report = check(Region(maps, loadKb(), lookOnly, drawnBoxes(a.package), dayCares(a.package)), start, ports, sea)
    if a.out:
        with open(a.out, 'w', encoding='utf-8') as f:
            json.dump(report, f, indent=1)
            f.write('\n')
    print(f'{report["cellsReached"]} cells reached, {report["fails"]} fails, {report["flagCount"]} flags; '
          f'{report["treeCutsOffScreen"]} tree cuts never on screen')
    for rule, n in report['counts'].items():
        print(f'  {n:4d}  {rule}')
    sys.exit(0 if report['pass'] else 1)


if __name__ == '__main__':
    main()
