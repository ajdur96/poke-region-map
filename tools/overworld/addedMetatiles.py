"""The metatiles this project adds to a vanilla tileset (engine/<set>/metatiles.json), joined to the O4 knowledge
base at load time. overworld/metatileKb.json itself stays what it says it is: vanilla. overworld/solver/gates.js withAdded does
the same in JavaScript.
"""
import glob
import json
import os
import struct
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
sys.path.insert(0, os.path.join(ROOT, 'engine'))
import cutTileset  # noqa: E402

KB = os.path.join(ROOT, 'overworld', 'metatileKb.json')
ADDED = sorted(glob.glob(os.path.join(ROOT, 'engine', '*', 'metatiles.json')))
NUM_PRIMARY = 512


def readJson(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def withAdded(kb, added):
    """kb plus the added metatiles: behaviour from the vanilla metatile each is like, one collision and elevation."""
    if added.get('newTileset'):
        if added['secondary'] in kb['tilesets']:
            raise ValueError(f'{added["secondary"]}: Emerald has a tileset of that name')
        kb['tilesets'][added['secondary']], kb['cells'][added['secondary']] = [], {}
    if 'copyOf' in added:               # the same tileset in other colours, with everything known of it
        to, of = added['secondary'], added['copyOf']
        if to in kb['tilesets']:
            raise ValueError(f'{to}: Emerald has a tileset of that name')
        kb['tilesets'][to], kb['cells'][to] = list(kb['tilesets'][of]), dict(kb['cells'][of])
        for k in ('adjacency', 'seamAdjacency'):
            if of in kb[k]:
                kb[k][to] = kb[k][of]
        kb.setdefault('copies', {})[to] = of
    tiles, cells = kb['tilesets'][added['secondary']], kb['cells'][added['secondary']]
    for m in added['metatiles']:
        if added.get('replaces'):       # General is full: takes the place of a metatile no map uses
            if str(m['id']) in cells:
                raise ValueError(f'{added["secondary"]}: metatile {m["id"]} stands in a vanilla map')
            tiles[m['id']] = dict(tiles[m['like']])
            cells[str(m['id'])] = [[m['collision'], m['elevation'], 0]]
            continue
        if m['id'] - NUM_PRIMARY != len(tiles):
            raise ValueError(f'{added["secondary"]}: metatile {m["id"]} does not follow the {len(tiles)} already there')
        tiles.append(dict(kb['tilesets']['general'][m['like']] if m['like'] < NUM_PRIMARY else tiles[m['like'] - NUM_PRIMARY]))
        if 'behaviour' in m:
            tiles[-1]['behaviour'] = m['behaviour']
        cells[str(m['id'])] = [[m['collision'], m['elevation'], 0]] + ([[1, 0, 0]] if m.get('alsoShut') else [])
    return kb


def loadKb():
    kb = readJson(KB)
    for path in ADDED:
        withAdded(kb, readJson(path))
    return kb


def addToRenderer(ns):
    """Teach the classifier's render() (measureForestSecondaries.loadClassifier) the added metatiles, on a clean engine."""
    generalSets, drawnLater = [], {}
    for path in ADDED:
        added = readJson(path)
        if added.get('replaces'):
            generalSets.append(added)
            continue
        key = ('general', added['secondary'])
        if added.get('art') == 'teamAqua':      # downloaded, and only when it is drawn
            drawnLater[key] = os.path.basename(os.path.dirname(path))
            continue
        if added.get('newTileset'):
            pal, tiles, prim, _, primAttr, _ = ns['tileset_pair']('general', 'petalburg')
            own, palettes = cutTileset.cut(ns['PE'], added)
            ns['_cache'][key] = (pal[:cutTileset.FIRST_PALETTE] + palettes, tiles[:NUM_PRIMARY] + own, prim, cutTileset.tables(added)[0], primAttr,
                                 cutTileset.tables(added)[1])
            continue
        if 'copyOf' in added:
            pal, tiles, prim, sec, primAttr, secAttr = ns['tileset_pair']('general', added['copyOf'])
            pal = [list(p) for p in cutTileset.recoloured(ns['PE'], added)]
            pal[:cutTileset.FIRST_PALETTE] = ns['tileset_pair']('general', 'petalburg')[0][:cutTileset.FIRST_PALETTE]
            tiles = list(tiles) + [[[0]*8]*8]*(2*NUM_PRIMARY - len(tiles))
            for t, rows in added.get('drawnTiles', {}).items():
                tiles[int(t)] = [[int(v, 16) for v in row] for row in rows]
            ns['_cache'][key] = (pal, tiles, prim, sec + b''.join(struct.pack('<8H', *m['entries']) for m in added['metatiles']), primAttr,
                                 secAttr + b''.join(struct.pack('<H', m['attributes']) for m in added['metatiles']))
            continue
        pal, tiles, prim, sec, primAttr, secAttr = ns['tileset_pair'](*key)
        if len(sec) == 16*added['vanillaCount']:
            sec += b''.join(struct.pack('<8H', *m['entries']) for m in added['metatiles'])
            secAttr += b''.join(struct.pack('<H', m['attributes']) for m in added['metatiles'])
            ns['_cache'][key] = (pal, tiles, prim, sec, primAttr, secAttr)
    # General's own, for whatever tileset it is drawn with
    pairOf = ns['tileset_pair']

    def withGeneral(primary, secondary):
        key = (primary, secondary)
        if key in drawnLater and key not in ns['_cache']:
            import aquaTileset
            pal, tiles, prim, _, primAttr, _ = pairOf('general', 'petalburg')
            own, palettes, sec, secAttr = aquaTileset.cut(ns['PE'], drawnLater[key])
            ns['_cache'][key] = (pal[:cutTileset.FIRST_PALETTE] + palettes[cutTileset.FIRST_PALETTE:], tiles[:NUM_PRIMARY] + own, prim, sec, primAttr, secAttr)
        pair = pairOf(*key)
        if primary != 'general':
            return pair
        prim, attr = bytearray(pair[2]), bytearray(pair[4])
        for m in (m for added in generalSets for m in added['metatiles']):
            prim[16*m['id']:16*m['id'] + 16] = struct.pack('<8H', *m['entries'])
            attr[2*m['id']:2*m['id'] + 2] = struct.pack('<H', m['attributes'])
        return (pair[0], pair[1], bytes(prim), pair[3], bytes(attr), pair[5])
    ns['tileset_pair'] = withGeneral
