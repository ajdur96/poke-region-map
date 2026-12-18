#!/usr/bin/env python3
"""Real-animal land cover → habitat evidence for low- and no-confidence habitats (no-confidence includes starters whose only Scarlet/Violet rows were the DLC dome; owner 2026-12-18) (owner, 2026-12-12: option 1).

For the real organisms behind the low-confidence basic-stage Pokémon, reads ESA WorldCover 2021 (10 m, the same land
cover the forge uses; CC BY 4.0) in a ~500 m window around each thinned GBIF sighting (the cached sightings from
gbif_niche.py, so no new GBIF downloads), and turns the result into habitat labels with the forge's own crosswalk.

Bias correction: GBIF sightings cluster near roads, towns and farmland. So every other origin organism also gets a
small background sample, and an organism's preference for a land-cover class = its share there ÷ the background
share (a selection ratio; the background gets a small floor so rare classes don't explode), normalised to 1.
Classes the animal is never seen in stay at 0.

    pip install rasterio pillow
    python tools/profiles/organism_landcover.py            (≈1 hour the first time; cached per organism afterwards)

Output: data/profiles/organism_landcover_v1.json (per organism: land-cover shares, preference; per Pokémon: proposed
habitat weights). Only these summaries are stored. Nothing is applied until the owner approves.
"""
import argparse, json, math, os, random, sys
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import gbif_niche as G                     # cached GBIF matching and sightings

ROOT = os.path.join(HERE, '..', '..')
WC_URL = 'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{}_Map.tif'
CLASSES = {10: 'tree', 20: 'shrub', 30: 'grass', 40: 'crop', 50: 'builtUp', 60: 'bare', 70: 'snowIce', 80: 'water',
           90: 'wetland', 95: 'mangrove', 100: 'mossLichen'}
HALF = 25                                  # window half-width in 10 m pixels (≈500 m square)
SMOOTH = 0.02                              # floor added to the background share before the ratio


def tile_name(lat, lon):
    la, lo = math.floor(lat / 3) * 3, math.floor(lon / 3) * 3
    return f"{'N' if la >= 0 else 'S'}{abs(la):02d}{'E' if lo >= 0 else 'W'}{abs(lo):03d}"


class WorldCover:
    def __init__(self):
        import rasterio
        from rasterio.windows import Window
        os.environ.setdefault('GDAL_DISABLE_READDIR_ON_OPEN', 'EMPTY_DIR')
        os.environ.setdefault('CPL_VSIL_CURL_ALLOWED_EXTENSIONS', '.tif')
        self.rio, self.Window, self.open = rasterio, Window, {}

    def shares(self, lat, lon):
        name = tile_name(lat, lon)
        if name not in self.open:
            try:
                self.open[name] = self.rio.open('/vsicurl/' + WC_URL.format(name))
            except Exception:
                self.open[name] = None             # no tile = open sea
        ds = self.open[name]
        if ds is None:
            return None
        r, c = ds.index(lon, lat)
        win = self.Window(c - HALF, r - HALF, 2 * HALF + 1, 2 * HALF + 1)
        try:
            a = ds.read(1, window=win, boundless=True, fill_value=0)
        except Exception:
            return None
        cnt = Counter(int(v) for v in a.ravel() if v)
        n = sum(cnt.values())
        return {CLASSES[k]: v / n for k, v in cnt.items() if k in CLASSES} if n else None


def sample_taxon(key, recs, n_cells, wc, cache, seed):
    path = os.path.join(cache, f'{key}_{n_cells}.json')
    if os.path.exists(path):
        return json.load(open(path, encoding='utf-8'))
    cells = {}
    for lat, lon, _ in recs:
        cells.setdefault((math.floor(lat / G.CELL), math.floor(lon / G.CELL)), (lat, lon))
    pts = list(cells.values())
    random.Random(seed).shuffle(pts)
    tot, used = Counter(), 0
    for lat, lon in pts[:n_cells]:
        s = wc.shares(lat, lon)
        if s:
            used += 1
            for k, v in s.items():
                tot[k] += v
    res = {'cells': used, 'shares': {k: round(v / used, 4) for k, v in tot.items()} if used else {}}
    os.makedirs(cache, exist_ok=True)
    json.dump(res, open(path, 'w', encoding='utf-8'))
    return res


def labels_from(s, koppen):
    """The forge's crosswalk (encounters/zoneProfiles.js, cover labels plus Town), applied to a preference vector."""
    g = lambda k: s.get(k, 0.0)
    arid, polar = koppen.startswith('B'), koppen.startswith('E')
    humid_warm = koppen in ('Af', 'Am', 'Cfa', 'Cwa')
    lab = {'Forest': g('tree') + 0.5 * g('mangrove'),
           'Prairie': g('grass') + 0.6 * g('crop') + 0.3 * g('shrub'),
           'Desert': (g('bare') + 0.5 * g('shrub')) * (1 if arid else 0.3),
           'Rocky': (g('bare') + 0.4 * g('shrub')) * (0.3 if arid else 0.6),
           'Snowfield': (g('snowIce') + 0.6 * g('mossLichen')) * (1 if polar else 0.6),
           'Swamp': g('wetland') + g('mangrove'),
           'Lake': g('water'),
           'Town': g('builtUp')}
    if humid_warm:                              # dense humid forest reads as Bamboo in the crosswalk (decided)
        lab['Bamboo'] = 0.4 * lab['Forest']
    tot = sum(lab.values())
    lab = {k: v / tot for k, v in lab.items() if tot and v / tot >= 0.05}
    tot = sum(lab.values())
    return {k: round(v / tot, 3) for k, v in sorted(lab.items(), key=lambda kv: -kv[1])} if tot else {}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--origins', default=os.path.join(ROOT, 'data', 'profiles', 'origins_v1.json'))
    ap.add_argument('--profiles', default=os.path.join(ROOT, 'data', 'profiles', 'profiles_v0_to1025.json'))
    ap.add_argument('--niche', default=os.path.join(ROOT, 'data', 'profiles', 'gbif_niche_v1.json'))
    ap.add_argument('--out', default=os.path.join(ROOT, 'data', 'profiles', 'organism_landcover_v1.json'))
    ap.add_argument('--cache', default=os.path.join(ROOT, 'gbif_cache'))
    ap.add_argument('--target-cells', type=int, default=200)
    ap.add_argument('--background-cells', type=int, default=15)
    ap.add_argument('--min-conf', type=float, default=0.1)
    ap.add_argument('--pages', type=int, default=5)
    ap.add_argument('--sleep', type=float, default=0.2)
    a = ap.parse_args()

    prof = json.load(open(a.profiles, encoding='utf-8'))['species']
    prof = prof.values() if isinstance(prof, dict) else prof
    targets = {p['dex'] for p in prof if not any(p['excluded'].values()) and p['habitat']['confidence'] in ('low', 'none')
               and p['dex'] == p['baseForm']}
    origins = json.load(open(a.origins, encoding='utf-8'))['species']
    niche = json.load(open(a.niche, encoding='utf-8'))['taxa']
    taxa, target_taxa = {}, set()
    for sp in origins:
        for o in sp['origins']:
            if o['confidence'] >= a.min_conf and o.get('kingdom', 'Animalia') == 'Animalia':
                taxa.setdefault(o['taxon'], o)
                if sp['dex'] in targets:
                    target_taxa.add(o['taxon'])
    print(f'{len(targets)} low-confidence basic stages; {len(target_taxa)} of their organisms; '
          f'{len(taxa) - len(target_taxa)} others for the background')

    wc = WorldCover()
    per = {}
    for i, (name, o) in enumerate(sorted(taxa.items(), key=lambda kv: kv[0] not in target_taxa), 1):
        if niche.get(name, {}).get('marine'):
            continue                                       # sea animals: land cover says little
        m = G.match(name, o['rank'], o['kingdom'], a)
        key = m.get('usageKey')
        if not key or m.get('matchType') not in ('EXACT', 'SPECIES_FOR_SUBSPECIES'):
            continue
        key = niche.get(name, {}).get('gbifKey') or key
        _, recs, _ = G.occurrences(key, a)
        n = a.target_cells if name in target_taxa else a.background_cells
        res = sample_taxon(key, recs, n, wc, os.path.join(a.cache, 'landcover'), key)
        res['target'] = name in target_taxa
        per[name] = res
        print(f'[{i}/{len(taxa)}] {name}: {res["cells"]} cells {"(target)" if res["target"] else ""}')

    # background = mean share over every organism's sample, each organism weighted equally
    bg = Counter()
    others = [r for r in per.values() if r['shares']]
    for r in others:
        for k, v in r['shares'].items():
            bg[k] += v / len(others)
    for r in per.values():
        if not r['target'] or not r['shares']:
            continue
        ratio = {k: r['shares'].get(k, 0) / (bg.get(k, 0) + SMOOTH) for k in CLASSES.values() if r['shares'].get(k, 0) > 0}
        tot = sum(ratio.values())
        r['preference'] = {k: round(v / tot, 4) for k, v in sorted(ratio.items(), key=lambda kv: -kv[1])}

    species = {}
    for sp in origins:
        if sp['dex'] not in targets:
            continue
        mix, wsum, used = Counter(), 0.0, []
        kg = Counter()
        for o in sp['origins']:
            r = per.get(o['taxon'])
            if not r or 'preference' not in r or r['cells'] < 10:
                continue
            w = o['confidence']
            for k, v in r['preference'].items():
                mix[k] += w * v
            for k, v in (niche.get(o['taxon'], {}).get('koppen') or {}).items():
                kg[k] += w * v
            wsum += w
            used.append({'taxon': o['taxon'], 'confidence': o['confidence'], 'cells': r['cells']})
        if not wsum:
            continue
        pref = {k: v / wsum for k, v in mix.items()}
        species[sp['dex']] = {'name': sp['name'], 'organisms': used, 'evidence': round(wsum, 2),
                              'habitat': labels_from(pref, kg.most_common(1)[0][0] if kg else '')}
    out = {'version': 'organism_landcover_v1',
           'credit': '© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by '
                     'ESA WorldCover consortium (CC BY 4.0). Sightings: GBIF.org (see gbif_niche_v1.json). Only '
                     'per-organism summaries are stored.',
           'method': {'windowM': (2 * HALF + 1) * 10, 'targetCells': a.target_cells, 'backgroundCells': a.background_cells,
                      'smoothing': SMOOTH, 'bias': 'selection ratio against the mean of every origin organism'},
           'background': {k: round(v, 4) for k, v in bg.most_common()}, 'taxa': per, 'species': species}
    json.dump(out, open(a.out, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
    print(f'{len(species)} of {len(targets)} low-confidence basic stages got a land-cover habitat → {a.out}')


if __name__ == '__main__':
    main()
