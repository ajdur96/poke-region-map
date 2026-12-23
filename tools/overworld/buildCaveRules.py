"""Rules for cave floors (overworld/solver/cave.js): every look's tiles by the part they play, and the neighbour pairs Emerald's
own caves show between them. Written from the O4 knowledge base; ids are read off Emerald's maps, named by each look.

Usage: python3 tools/overworld/buildCaveRules.py      writes overworld/solver/rules-cave.json
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OVERWORLD = os.path.join(HERE, '..', '..', 'overworld')

# Parts of a wall, named by the side that is lower: S a front, W and E the sides, N the rim seen from behind; SW and SE a front's
# ends, NW and NE a rim's; inSE and inSW where a front meets a side from inside, inN where a rim does. Rims and their ends come as
# they stand over the low floor and over higher ground. Where a part has several tiles, the first that fits is used.
GRANITE = {'S': [537], 'SW': [536], 'SE': [538], 'W': [528], 'E': [530], 'inSE': [539], 'inSW': [540], 'inN': [547, 548], 'N': [521, 545],
           'NW': [520, 544], 'NE': [522, 546]}
LOOKS = {
    # Granite Cave, Victory Road
    'granite': {'secondary': 'cave', 'low': 513, 'high': 529, 'top': 529, 'wall': GRANITE, 'stairs': 516, 'exit': [600, 601, 602], 'exitFloor': 519,
                'up': {'low': 573}, 'down': {'low': 575, 'high': 517}, 'rocks': [514, 515], 'music': 'MUS_PETALBURG_WOODS'},
    # Shoal Cave at low tide: Granite Cave's rock, with sand and pools of shallow water that end at a south wall
    'shoal': {'secondary': 'cave', 'low': 513, 'high': 529, 'top': 529, 'wall': GRANITE, 'stairs': 516, 'exit': [600, 601, 602], 'exitFloor': 519,
              'up': {'low': 573}, 'down': {'low': 575, 'high': 517}, 'rocks': [514, 515], 'music': 'MUS_MT_PYRE',
              'sand': [664, 665, 666, 672, 673, 674, 680, 681, 682], 'pool': [398, 422, 397, 415, 414, 413]},
    # Cave of Origin, 1F: no stairs in it, so its floors are all on one level
    'origin': {'secondary': 'cave', 'low': 795, 'high': None, 'top': 819,
               'wall': {'S': [809], 'SW': [808], 'SE': [810], 'W': [800], 'E': [802], 'inSE': [796], 'inSW': [797], 'inN': [804], 'N': [818],
                        'NW': [792, 783], 'NE': [794, 791]},
               'stairs': None, 'exit': [824, 825, 826], 'exitFloor': 827, 'up': {'low': 828}, 'down': {'low': 829}, 'rocks': [], 'music': 'MUS_CAVE_OF_ORIGIN'},
}


def idsOf(look):
    out = {look['low'], look['top'], look['exitFloor'], *look['exit'], *look['rocks'], *look['up'].values(), *look['down'].values(), *look.get('sand', []), *look.get('pool', [])}
    out |= {i for part in look['wall'].values() for i in part} | {look['high'], look['stairs']}
    return out - {None}


def build(kb):
    looks = {}
    for name, look in LOOKS.items():
        ids = idsOf(look)
        pairs = {d: sorted([a, b] for ctx in ('general', look['secondary']) for a, b, _ in kb['adjacency'][ctx][d] if a in ids and b in ids) for d in ('east', 'south')}
        looks[name] = {**look, **pairs}
    return {'format': 'poke-region-map-cave-rules/1', 'engine': kb['engine'], 'looks': looks}


def main():
    kb = json.load(open(os.path.join(OVERWORLD, 'metatileKb.json'), encoding='utf-8'))
    with open(os.path.join(OVERWORLD, 'solver', 'rules-cave.json'), 'w', encoding='utf-8') as f:
        json.dump(build(kb), f, separators=(',', ':'), sort_keys=True)
        f.write('\n')


if __name__ == '__main__':
    main()
