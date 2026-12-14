#!/usr/bin/env python3
"""Profiles v1, step 2: climate niche of each Pokémon's real organisms from GBIF occurrences.

Run locally (GBIF is not reachable from Claude's workspace):
    pip install pillow rasterio
    Download WorldClim 2.1 "bio 2.5m" from https://worldclim.org/data/worldclim21.html and unzip it into
    a folder named worldclim/ in the repo root (git-ignored; WorldClim may not be redistributed).
    python3 tools/profiles/gbif_niche.py
Options: --min-conf 0.1 (skip weaker origin links)  --pages 5 (×300 records per taxon)
         --worldclim worldclim (folder with wc2.1_*_bio_<n>.tif)
         --climate-source chelsa --chelsa chelsa (folder with CHELSA_bio1/bio12_1981-2010_V.2.1.tif; CC0)
         --cache gbif_cache (raw responses, kept on your machine, never committed)  --sleep 0.2

What it does, per organism in data/profiles/origins_v1.json:
  1. Matches the taxon name to a GBIF backbone key (species/match).
  2. Samples occurrences (occurrence/search): coordinates present, no geospatial issue, status PRESENT;
     drops zoo/garden (LIVING_SPECIMEN) and fossil records and records with > 10 km uncertainty.
     Pages are spread across the whole result set, not just the first records.
  3. Thins to one record per 0.1° cell (reduces sampling bias toward heavily surveyed places).
  4. Looks up each cell's Köppen class in data/climate (Rubel et al. 2017, the same map the zones use).
  5. Samples WorldClim 2.1 at each cell: annual mean temp (bio1, °C), temperature seasonality (bio4, SD×100),
     max temp of warmest month (bio5, °C), min temp of coldest month (bio6, °C), annual precipitation
     (bio12, mm), precipitation seasonality (bio15, CV %). Sea cells have no value.
  6. Summarises robustly: 10/25/50/75/90th percentiles per variable, Köppen shares, |latitude| percentiles.
Per Pokémon, organisms are pooled, each weighted by its origin confidence (halved if sparse/unmatched):
weighted percentiles for each climate variable and weighted Köppen shares.

Output (derived summaries only; no GBIF records are stored in the repo):
  data/profiles/gbif_niche_v1.json and gbif_niche_v1_report.txt
Resumable: responses are cached; rerunning only fetches what is missing.
"""
import argparse, json, math, os, sys, time, urllib.parse, urllib.request
from collections import Counter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
KG = ['', 'Af','Am','As','Aw','BSh','BSk','BWh','BWk','Cfa','Cfb','Cfc','Csa','Csb','Csc','Cwa','Cwb','Cwc',
      'Dfa','Dfb','Dfc','Dfd','Dsa','Dsb','Dsc','Dsd','Dwa','Dwb','Dwc','Dwd','EF','ET']
API = 'https://api.gbif.org/v1/'
BAD_BASIS = {'LIVING_SPECIMEN', 'FOSSIL_SPECIMEN'}
MAX_UNC_M = 10000
CELL = 0.1


def get(url, cache_path, sleep):
    if cache_path and os.path.exists(cache_path):
        with open(cache_path, encoding='utf-8') as f:
            return json.load(f)
    waits = [5, 15, 30, 60, 120]
    data = None
    for attempt in range(len(waits) + 1):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'poke-region-map profiles (github.com/ajdur96/poke-region-map)'})
            with urllib.request.urlopen(req, timeout=90) as r:
                data = json.load(r)
            break
        except Exception as e:                    # GBIF 503s and slow reads are usually brief
            if attempt == len(waits):
                print(f'  gave up on this request ({e}); skipping it, rerun later to fill it in', file=sys.stderr)
                return None                       # not cached, so a later run retries it
            print(f'  retry in {waits[attempt]} s ({e})', file=sys.stderr)
            time.sleep(waits[attempt])
    time.sleep(sleep)
    if cache_path:
        os.makedirs(os.path.dirname(cache_path), exist_ok=True)
        with open(cache_path, 'w', encoding='utf-8') as f:
            json.dump(data, f)
    return data


class Koppen:
    """Köppen class at a point from the repo's 10° tiles (36 px per degree, row 0 = north edge)."""
    def __init__(self, folder):
        from PIL import Image
        self.Image, self.folder, self.tiles = Image, folder, {}
        with open(os.path.join(folder, 'index.json'), encoding='utf-8') as f:
            idx = json.load(f)
        self.have = set(idx if isinstance(idx, list) else idx.get('tiles', idx))

    def at(self, lat, lon):
        tx, ty = math.floor(lon / 10), math.floor(lat / 10)
        key = f'{tx}_{ty}'
        if key not in self.have:
            return 'ocean'
        if key not in self.tiles:
            self.tiles[key] = self.Image.open(os.path.join(self.folder, key + '.png')).load()
        px = self.tiles[key]
        col = min(359, int((lon - tx * 10) * 36))
        row = min(359, int((ty * 10 + 10 - lat) * 36))
        v = px[col, row]
        return KG[v] if 0 < v < len(KG) else 'ocean'


WC_VARS = {  # WorldClim 2.1 bioclimatic variables (Fick & Hijmans 2017), names in the output
    'bio1': 'annualMeanTempC', 'bio4': 'tempSeasonality', 'bio5': 'maxTempWarmestMonthC',
    'bio6': 'minTempColdestMonthC', 'bio12': 'annualPrecipMm', 'bio15': 'precipSeasonality'}


class WorldClim:
    """Samples the WorldClim 2.1 bioclimatic GeoTIFFs (any resolution) at points. Needs rasterio."""
    def __init__(self, folder):
        import glob, rasterio
        self.rasterio, self.files = rasterio, {}
        for var in WC_VARS:
            hits = glob.glob(os.path.join(folder, '**', f'wc2.1_*_bio_{var[3:]}.tif'), recursive=True)
            if not hits:
                sys.exit(f'WorldClim file for {var} not found under {folder} (expected wc2.1_<res>_bio_{var[3:]}.tif)')
            self.files[var] = hits[0]

    def sample(self, pts):
        """pts = [(lat, lon)] → {var: [value or None]}; None over sea / no data."""
        out = {}
        xy = [(lon, lat) for lat, lon in pts]
        for var, path in self.files.items():
            with self.rasterio.open(path) as ds:
                nod = ds.nodata
                vals = []
                for (v,) in ds.sample(xy):
                    v = float(v)
                    vals.append(None if (nod is not None and v == nod) or v < -1e30 or math.isnan(v) else v)
            out[var] = vals
        return out


class Chelsa:
    """Samples local CHELSA v2.1 bioclim GeoTIFFs (CHELSA_bio<n>_1981-2010_V.2.1.tif, CC0) at points.
    bio1 and bio12 are required (the generator uses them); the other variables are sampled if present.
    Values are stored scaled; the file's scale/offset is applied, or the documented one."""
    DOC = {'bio1': (0.1, -273.15), 'bio5': (0.1, -273.15), 'bio6': (0.1, -273.15), 'bio12': (0.1, 0.0), 'bio15': (0.1, 0.0)}

    def __init__(self, folder):
        import rasterio
        self.rasterio, self.files = rasterio, {}
        for var in WC_VARS:
            path = os.path.join(folder, f'CHELSA_{var}_1981-2010_V.2.1.tif')
            if os.path.exists(path):
                self.files[var] = path
            elif var in ('bio1', 'bio12'):
                sys.exit(f'CHELSA file missing: {path}')

    def sample(self, pts):
        out = {}
        xy = [(lon, lat) for lat, lon in pts]
        for var, path in self.files.items():
            with self.rasterio.open(path) as ds:
                sc, off = (ds.scales[0] if ds.scales else 1.0), (ds.offsets[0] if ds.offsets else 0.0)
                if (sc, off) == (1.0, 0.0):
                    if var not in self.DOC:
                        continue                      # e.g. bio4: no documented scale, skip rather than guess
                    sc, off = self.DOC[var]
                nod = ds.nodata
                out[var] = [None if (nod is not None and float(v) == nod) or math.isnan(float(v)) else float(v) * sc + off
                            for (v,) in ds.sample(xy)]
        return out


def wquant(pairs, p):
    """Weighted quantile of [(value, weight)]."""
    pairs = sorted(pairs)
    tot = sum(w for _, w in pairs)
    if not tot:
        return None
    acc = 0.0
    for v, w in pairs:
        acc += w
        if acc >= p * tot:
            return round(v, 2)
    return round(pairs[-1][0], 2)


QS = (('p10', .1), ('p25', .25), ('p50', .5), ('p75', .75), ('p90', .9))


def safe(name):
    return ''.join(c if c.isalnum() else '_' for c in name)


def match(taxon, rank, kingdom, a):
    """Backbone match that only accepts the exact name (or, for a subspecies, its species).
    GBIF's default answer for some genus/family names is HIGHERRANK (it falls back to the kingdom)
    or a FUZZY look-alike (Hystricomorpha → the moth genus Hystrichomorpha), so we read its
    alternatives and keep the one whose canonical name and kingdom match ours."""
    q = {'name': taxon, 'kingdom': kingdom, 'strict': 'false', 'verbose': 'true'}
    url = API + 'species/match?' + urllib.parse.urlencode(q)
    m = get(url, os.path.join(a.cache, 'match_v2', safe(taxon) + '.json'), a.sleep)
    if m is None:
        return {'matchType': 'FAILED'}
    want = taxon.strip().lower()
    cands = [m] + m.get('alternatives', [])
    def ok(c):
        return (c.get('canonicalName', '').lower() == want and c.get('kingdom', kingdom) == kingdom
                and c.get('usageKey'))
    hits = [c for c in cands if ok(c)]
    hits.sort(key=lambda c: (c.get('status') != 'ACCEPTED', -(c.get('confidence') or 0)))
    if hits:
        h = dict(hits[0])
        h['matchType'] = 'EXACT'
        if h.get('status') == 'SYNONYM' and h.get('acceptedUsageKey'):
            h['usageKey'] = h['acceptedUsageKey']
        return h
    parts = taxon.split()
    if len(parts) == 3:                       # subspecies GBIF doesn't know: use the species
        h = match(' '.join(parts[:2]), 'species', kingdom, a)
        if h.get('matchType') == 'EXACT':
            h['matchType'] = 'SPECIES_FOR_SUBSPECIES'
        return h
    return {'matchType': 'NONE', 'scientificName': m.get('scientificName'), 'note': f'GBIF answered {m.get("matchType")}'}


def marine_flag(key, a):
    """GBIF species profiles (from WoRMS and other checklists) say whether a taxon is marine, freshwater or terrestrial.
    True = marine (more checklists say marine than terrestrial), False = not, None = no profile (genus/family keys
    often have none). Added 2026-12-12: CHELSA has values on coastal land pixels, so the land share alone missed
    sea animals that are mostly seen near coasts (ocean sunfish: 542 of 593 cells read as land)."""
    d = get(API + f'species/{key}/speciesProfiles?limit=100', os.path.join(a.cache, 'profiles', f'{key}.json'), a.sleep)
    rs = (d or {}).get('results') or []
    m = sum(1 for r in rs if r.get('marine')); te = sum(1 for r in rs if r.get('terrestrial'))
    return None if not (m or te) else m > te


def occurrences(key, a):
    base = {'taxonKey': key, 'hasCoordinate': 'true', 'hasGeospatialIssue': 'false',
            'occurrenceStatus': 'PRESENT', 'limit': 300}
    first = get(API + 'occurrence/search?' + urllib.parse.urlencode({**base, 'offset': 0}),
                os.path.join(a.cache, 'occ', f'{key}_0.json'), a.sleep)
    if first is None:
        return None, [], 1
    count = first.get('count', 0)
    pages = [first]
    reach = min(count, 100000 - 300)          # GBIF search paging limit
    if a.pages > 1 and reach > 300:
        step = reach // a.pages
        for p in range(1, a.pages):
            off = p * step
            pages.append(get(API + 'occurrence/search?' + urllib.parse.urlencode({**base, 'offset': off}),
                             os.path.join(a.cache, 'occ', f'{key}_{off}.json'), a.sleep))
    missing = sum(1 for pg in pages if pg is None)
    pages = [pg for pg in pages if pg is not None]
    recs = []
    for pg in pages:
        for r in pg.get('results', []):
            if r.get('basisOfRecord') in BAD_BASIS:
                continue
            unc = r.get('coordinateUncertaintyInMeters')
            if unc is not None and unc > MAX_UNC_M:
                continue
            lat, lon = r.get('decimalLatitude'), r.get('decimalLongitude')
            if lat is None or lon is None:
                continue
            recs.append((lat, lon, r.get('license', '')))
    return count, recs, missing


class SeaTemp:
    """Annual mean sea surface temperature from the forge's data/sst/ tiles (NOAA World Ocean Atlas 2023, 1991–2020;
    built by tools/build_sst_data.py). A point on a land pixel (coasts at 0.25°) takes the mean of the sea pixels
    within one pixel; None if there are none. Added 2026-12-12 for the sea pass."""
    def __init__(self, folder):
        from PIL import Image
        self.Image, self.folder, self.tiles = Image, folder, {}
        self.ok = os.path.isdir(folder) and any(f.endswith('.png') for f in os.listdir(folder))

    def _tile(self, tx, ty):
        k = (tx, ty)
        if k not in self.tiles:
            path = os.path.join(self.folder, f'{tx}_{ty}.png')
            self.tiles[k] = self.Image.open(path).load() if os.path.exists(path) else None
            if self.tiles[k] is not None:
                self.tiles[k] = (self.tiles[k], self.Image.open(path).size[0])
        return self.tiles[k]

    def at(self, lat, lon, open_only=False):
        """open_only: True only for a point on a sea pixel itself (no borrowing from a neighbour)."""
        tx, ty = math.floor(lon / 10), math.floor(lat / 10)
        got = self._tile(tx, ty)
        if not got:
            return None
        px, n = got
        c = min(n - 1, int((lon - tx * 10) / 10 * n)); r = min(n - 1, int((ty * 10 + 10 - lat) / 10 * n))
        if open_only:
            return bool(px[c, r])
        vals = [px[cc, rr] for rr in (r - 1, r, r + 1) for cc in (c - 1, c, c + 1)
                if 0 <= rr < n and 0 <= cc < n and px[cc, rr]] if not px[c, r] else [px[c, r]]
        return round(sum((v - 1) / 7 - 3 for v in vals) / len(vals), 2) if vals else None


def pct(xs, p):
    if not xs:
        return None
    xs = sorted(xs)
    k = (len(xs) - 1) * p
    lo, hi = math.floor(k), math.ceil(k)
    return round(xs[lo] + (xs[hi] - xs[lo]) * (k - lo), 2)


def licence(l):
    l = (l or '').lower()
    if 'by-nc' in l or 'by_nc' in l: return 'CC BY-NC'
    if 'zero' in l or 'cc0' in l or 'publicdomain' in l: return 'CC0'
    if '/by/' in l or 'cc_by_' in l: return 'CC BY'
    return 'other/unknown'


def summarise(recs, kg, wc=None):
    cells = {}
    for lat, lon, lic in recs:
        cells.setdefault((math.floor(lat / CELL), math.floor(lon / CELL)), (lat, lon, lic))
    classes, alat, lic = Counter(), [], Counter()
    for lat, lon, l in cells.values():
        classes[kg.at(lat, lon)] += 1
        alat.append(abs(lat))
        lic[licence(l)] += 1
    n = len(cells)
    res = {}
    if wc and n:
        pts = [(lat, lon) for lat, lon, _ in cells.values()]
        vals = wc.sample(pts)
        clim = {}
        for var, name in WC_VARS.items():
            xs = [v for v in vals.get(var, []) if v is not None]
            if xs:
                clim[name] = {k: pct(xs, q) for k, q in QS}
            res.setdefault('_values', {})[name] = xs
        res['climateCells'] = len([v for v in vals['bio1'] if v is not None])
        res['climate'] = clim
    return {**res, 'records': len(recs), 'cells': n,
            'koppen': {k: round(v / n, 3) for k, v in classes.most_common()} if n else {},
            'absLat': {'p10': pct(alat, .1), 'p50': pct(alat, .5), 'p90': pct(alat, .9)},
            'licences': dict(lic)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--origins', default=os.path.join(ROOT, 'data', 'profiles', 'origins_v1.json'))
    ap.add_argument('--climate', default=os.path.join(ROOT, 'data', 'climate'))
    ap.add_argument('--out', default=os.path.join(ROOT, 'data', 'profiles'))
    ap.add_argument('--cache', default=os.path.join(ROOT, 'gbif_cache'))
    ap.add_argument('--min-conf', type=float, default=0.1)
    ap.add_argument('--climate-source', choices=['worldclim', 'chelsa'], default='worldclim')
    ap.add_argument('--chelsa', default=os.path.join(ROOT, 'chelsa'), help='folder with CHELSA_bio<n>_1981-2010_V.2.1.tif')
    ap.add_argument('--worldclim', default=os.path.join(ROOT, 'worldclim'),
                    help='folder with the WorldClim 2.1 bioclimatic GeoTIFFs (wc2.1_<res>_bio_<n>.tif)')
    ap.add_argument('--sst', default=os.path.join(ROOT, 'data', 'sst'), help='forge sea temperature tiles (tools/build_sst_data.py)')
    ap.add_argument('--pages', type=int, default=5)
    ap.add_argument('--sleep', type=float, default=0.2)
    ap.add_argument('--min-cells', type=int, default=20, help='fewer thinned cells than this = low confidence')
    a = ap.parse_args()

    origins = json.load(open(a.origins, encoding='utf-8'))
    kg = Koppen(a.climate)
    if a.climate_source == 'chelsa':
        wc = Chelsa(a.chelsa)
        print(f'Climate: CHELSA v2.1 from {a.chelsa} ({", ".join(wc.files)})')
    else:
        wc = WorldClim(a.worldclim) if os.path.isdir(a.worldclim) else None
        print('Climate: ' + (f'WorldClim from {a.worldclim}' if wc else 'WorldClim not found, climate values skipped (Köppen only)'))
    sea = SeaTemp(a.sst)
    print('Sea temperature: ' + (f'World Ocean Atlas 2023 tiles from {a.sst}' if sea.ok else 'data/sst not found, sea pass skipped'))
    taxa = {}
    for sp in origins['species']:
        for o in sp['origins']:
            if o['confidence'] >= a.min_conf:
                taxa.setdefault(o['taxon'], o)
    print(f'{len(taxa)} taxa to look up (origin confidence ≥ {a.min_conf})')

    per_taxon, report = {}, []
    for i, (name, o) in enumerate(sorted(taxa.items()), 1):
        m = match(name, o['rank'], o['kingdom'], a)
        key = m.get('usageKey')
        entry = {'gbifKey': key, 'matchType': m.get('matchType'), 'matchedName': m.get('scientificName'),
                 'matchedRank': m.get('rank'), 'matchConfidence': m.get('confidence')}
        if m.get('matchType') == 'FAILED':
            entry['problem'] = 'GBIF did not answer; rerun'
            report.append(f'FAILED    {name}: GBIF did not answer; rerun')
        elif not key or m.get('matchType') not in ('EXACT', 'SPECIES_FOR_SUBSPECIES'):
            entry['problem'] = 'no exact GBIF match'
            report.append(f'NO MATCH  {name} ({m.get("note", "")})')
        else:
            count, recs, missing = occurrences(key, a)
            if m.get('rank') == 'SUBSPECIES' and m.get('speciesKey') and len({(math.floor(r[0] / CELL), math.floor(r[1] / CELL)) for r in recs}) < a.min_cells:
                key = m['speciesKey']             # too few subspecies records (e.g. domestic chicken): use the species
                entry.update({'gbifKey': key, 'matchType': 'SPECIES_FOR_SPARSE_SUBSPECIES'})
                count, recs, missing = occurrences(key, a)
            entry['gbifCount'] = count
            # climate sampling is the slow part (random reads in the global rasters), so each organism's summary is
            # cached per climate source and reused while its GBIF records are unchanged (added 2026-12-11)
            sc_path = os.path.join(a.cache, f'summary_{a.climate_source if wc else "koppen"}', f'{key}.json')
            sig = [len(recs), round(sum(r[0] + r[1] for r in recs), 4)]
            cached = json.load(open(sc_path, encoding='utf-8')) if os.path.exists(sc_path) else None
            if cached and cached.get('sig') == sig:
                summ = cached['summary']
            else:
                summ = summarise(recs, kg, wc)
                os.makedirs(os.path.dirname(sc_path), exist_ok=True)
                json.dump({'sig': sig, 'summary': summ}, open(sc_path, 'w', encoding='utf-8'))
            entry.update(summ)
            if sea.ok:   # sea pass (2026-12-12): sea temperature at each thinned cell, cached like the climate summary
                ss_path = os.path.join(a.cache, 'summary_sst', f'{key}.json')
                cached = json.load(open(ss_path, encoding='utf-8')) if os.path.exists(ss_path) else None
                if cached and cached.get('sig') == sig and 'openSeaCells' in cached['summary']:
                    ss = cached['summary']
                else:
                    cells = {}
                    for lat, lon, _ in recs:
                        cells.setdefault((math.floor(lat / CELL), math.floor(lon / CELL)), (lat, lon))
                    xs = [v for v in (sea.at(lat, lon) for lat, lon in cells.values()) if v is not None]
                    op = sum(1 for lat, lon in cells.values() if sea.at(lat, lon, open_only=True))
                    ss = {'seaCells': len(xs), 'openSeaCells': op, '_sst': xs,
                          'seaTempC': {k: pct(xs, q) for k, q in QS} if xs else None}
                    os.makedirs(os.path.dirname(ss_path), exist_ok=True)
                    json.dump({'sig': sig, 'summary': ss}, open(ss_path, 'w', encoding='utf-8'))
                entry.update(ss)
            # Marine (fix 2026-12-14): seaCells also counts land points near the coast (they borrow a neighbour's
            # sea temperature), and family-level GBIF profiles call ducks and iguanas marine, so it now takes the
            # share of points on open-sea pixels: profile says marine and ≥ 25% open sea, or no profile and ≥ 50%.
            mf = marine_flag(key, a)
            share = entry.get('openSeaCells', 0) / entry['cells'] if entry.get('cells') else 0
            entry['openSeaShare'] = round(share, 3)
            # no profile: needs 65% open sea and enough cells (tiny-island land animals - habu, Ryukyu spiny rat,
            # Marquesas lorikeet - sit on sea pixels at 0.25°; fix 2026-12-14)
            entry['marine'] = (mf is True and share >= 0.25) or (mf is None and share >= 0.65 and entry['cells'] >= a.min_cells)
            entry['marineSource'] = (f'GBIF species profiles {"marine" if mf else "not marine"}' if mf is not None
                                     else 'no profile') + f'; open-sea share {share:.0%}'
            if missing:
                entry['pagesMissing'] = missing
                report.append(f'INCOMPLETE {name}: {missing} page(s) failed; rerun to fill in')
            if entry['cells'] < a.min_cells:
                entry['problem'] = f'only {entry["cells"]} cells'
                report.append(f'SPARSE    {name}: {entry["cells"]} cells')
        per_taxon[name] = entry
        print(f'[{i}/{len(taxa)}] {name}: {entry.get("cells", "-")} cells {entry.get("problem", "")}')

    species = []
    for sp in origins['species']:
        mix, wsum, used, pooled = Counter(), 0.0, [], {}
        sea_pool, sea_w = [], 0.0
        for o in sp['origins']:
            t = per_taxon.get(o['taxon'])
            if o['confidence'] < a.min_conf or not t or 'koppen' not in t or not t['koppen']:
                continue
            w = o['confidence'] * (1.0 if 'problem' not in t else 0.5)
            for k, v in t['koppen'].items():
                mix[k] += w * v
            land = t.get('climateCells', 0) / t['cells'] if t.get('cells') else 0
            sea_animal = t.get('marine', False)
            for name, xs in (t.get('_values', {}) if not sea_animal else {}).items():   # mostly-sea organisms: coastal land climate would mislead, so skip
                # each organism contributes its weight, spread over its cells
                pooled.setdefault(name, []).extend((x, w / len(xs)) for x in xs)
            if t.get('seaCells') and sea_animal:   # sea animals give the Pokémon a sea temperature range
                xs = t.get('_sst') or []
                sea_pool.extend((x, w / len(xs)) for x in xs)
                sea_w += w
            wsum += w
            used.append({'taxon': o['taxon'], 'confidence': o['confidence'], 'weight': round(w, 2)})
        species.append({'dex': sp['dex'], 'name': sp['name'], 'organisms': used,
                        'koppen': {k: round(v / wsum, 3) for k, v in mix.most_common()} if wsum else None,
                        'climate': {name: {k: wquant(pr, q) for k, q in QS} for name, pr in pooled.items()} or None,
                        'evidence': round(wsum, 2),
                        'seaTempC': {k: wquant(sea_pool, q) for k, q in QS} if sea_pool else None,
                        'seaEvidence': round(sea_w, 2)})

    for t in per_taxon.values():
        t.pop('_values', None); t.pop('_sst', None)
        if t.get('marine'):
            report.append(f'SEA       {t.get("matchedName")} ({t.get("marineSource")}): sea temperature from {t.get("seaCells", 0)} of {t["cells"]} cells; land climate not used')
    out = {'version': 'gbif_niche_v1', 'queried': time.strftime('%Y-%m-%d'),
           'credit': 'Occurrence data: GBIF.org, occurrence search API (queried on the date above); records '
                     'licensed CC0 / CC BY / CC BY-NC by their publishers. Only derived summaries are stored. '
                     'Köppen: Rubel et al. 2017 via kgcpy (same map as the zone profiles). '
                     + ('Climate: CHELSA v2.1 bioclim, 1981–2010 (Karger et al. 2017, 2021; CC0), sampled locally; '
                        'only percentiles are stored.' if a.climate_source == 'chelsa' else
                        'Climate: WorldClim 2.1 bioclimatic variables, 1970–2000 (Fick & Hijmans 2017), sampled locally; '
                        'only percentiles are stored (WorldClim data are not redistributed).'),
           'method': {'minOriginConfidence': a.min_conf, 'pagesPerTaxon': a.pages, 'recordsPerPage': 300,
                      'climateSource': a.climate_source, 'climateVariables': WC_VARS, 'percentiles': [k for k, _ in QS],
                      'excludedBasis': sorted(BAD_BASIS), 'maxUncertaintyM': MAX_UNC_M, 'thinningCellDeg': CELL,
                      'speciesMix': 'organism Köppen shares weighted by origin confidence; halved for sparse/problem taxa'},
           'taxa': per_taxon, 'species': species}
    os.makedirs(a.out, exist_ok=True)
    with open(os.path.join(a.out, 'gbif_niche_v1.json'), 'w', encoding='utf-8') as f:
        json.dump(out, f, indent=1, ensure_ascii=False)
    none = [s['name'] for s in species if not s['koppen']]
    with open(os.path.join(a.out, 'gbif_niche_v1_report.txt'), 'w', encoding='utf-8') as f:
        f.write(f'{len(per_taxon)} taxa, {sum(1 for t in per_taxon.values() if "problem" not in t)} usable\n')
        f.write(f'{len(none)} species without a climate niche: {", ".join(none)}\n\n')
        f.write('\n'.join(report) + '\n')
    print(f'done: {len(species) - len(none)} species with a niche, {len(none)} without; see gbif_niche_v1_report.txt')


if __name__ == '__main__':
    main()
