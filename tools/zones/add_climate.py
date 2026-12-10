#!/usr/bin/env python3
"""Add continuous climate to an ENCOUNTER ZONES export (local, for calibration).

    pip install rasterio
    python3 tools/zones/add_climate.py data/profiles/Region_zones.json            (CHELSA, read over the internet)
    python3 tools/zones/add_climate.py data/profiles/Region_zones.json --source worldclim
    → Region_zones_climate.json (same file plus zone.climateWC)

CHELSA v2.1 (default, decided 2026-12-08): 1981–2010 climatologies, 30 arc-seconds, CC0. The files are
cloud-optimised GeoTIFFs, so only the few blocks around the region's points are downloaded; nothing to install
beyond rasterio. Values are stored scaled (temperatures in 0.1 K); the file's own scale/offset is applied, or the
documented one (×0.1, −273.15 for temperatures). No elevation correction: CHELSA is already terrain-resolved at ~1 km.
--chelsa-dir reads local copies instead (CHELSA_bio<n>_1981-2010_V.2.1.tif).

WorldClim 2.1 (--source worldclim):
Both need a zones export made after 2026-12-08 (each zone carries geo.center and geo.pts, a 3×3 grid of
lat/lng sample points) and the WorldClim "bio 2.5m" GeoTIFFs in worldclim/ (the same folder gbif_niche.py uses).
Each zone gets the mean of the 9 points for the six variables the Pokémon niches use. If WorldClim's
elevation file (wc2.1_2.5m_elev.tif, a separate download) is in the folder too, temperatures are corrected
for the zone's mean elevation at 6.5 °C per 1,000 m (decided); otherwise they are left as WorldClim gives them.
WorldClim output stays on your machine (WorldClim may not be redistributed); CHELSA output (CC0) may be shared.
"""
import argparse, glob, json, math, os, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
VARS = {'bio1': 'annualMeanTempC', 'bio4': 'tempSeasonality', 'bio5': 'maxTempWarmestMonthC',
        'bio6': 'minTempColdestMonthC', 'bio12': 'annualPrecipMm', 'bio15': 'precipSeasonality'}
TEMP = {'annualMeanTempC', 'maxTempWarmestMonthC', 'minTempColdestMonthC'}
LAPSE = -6.5 / 1000          # °C per metre (decided)


CHELSA_URLS = ['https://os.zhdk.cloud.switch.ch/chelsav2/GLOBAL/climatologies/1981-2010/bio/CHELSA_{v}_1981-2010_V.2.1.tif',
               'https://os.zhdk.cloud.switch.ch/envicloud/chelsa/chelsa_V2/GLOBAL/climatologies/1981-2010/bio/CHELSA_{v}_1981-2010_V.2.1.tif']
CHELSA_DOC = {'bio1': (0.1, -273.15), 'bio5': (0.1, -273.15), 'bio6': (0.1, -273.15), 'bio12': (0.1, 0.0),
              'bio15': (0.1, 0.0)}   # documented scale/offset; bio4 has no documented value here, so it needs file metadata


def chelsa_sampler(var, rasterio, folder):
    srcs = [os.path.join(folder, f'CHELSA_{var}_1981-2010_V.2.1.tif')] if folder else ['/vsicurl/' + u.format(v=var) for u in CHELSA_URLS]
    last = None
    for src in srcs:
        try:
            ds = rasterio.open(src)
            break
        except Exception as e:
            last = e
    else:
        sys.exit(f'Could not open CHELSA {var}: {last}')
    sc, off = (ds.scales[0] if ds.scales else 1.0), (ds.offsets[0] if ds.offsets else 0.0)
    if (sc, off) == (1.0, 0.0):
        if var not in CHELSA_DOC:
            print(f'  {var}: no scale in the file and none documented; left out', file=sys.stderr)
            return None
        sc, off = CHELSA_DOC[var]
    nod = ds.nodata

    def at(pts):
        out = []
        for (v,) in ds.sample([(lng, lat) for lat, lng in pts]):
            v = float(v)
            out.append(None if (nod is not None and v == nod) or math.isnan(v) else v * sc + off)
        return out
    return at


def find(folder, pattern):
    hits = glob.glob(os.path.join(folder, '**', pattern), recursive=True)
    return hits[0] if hits else None


def sampler(path, rasterio):
    ds = rasterio.open(path)
    nod = ds.nodata

    def at(pts):
        out = []
        for (v,) in ds.sample([(lng, lat) for lat, lng in pts]):
            v = float(v)
            out.append(None if (nod is not None and v == nod) or v < -1e30 or math.isnan(v) else v)
        return out
    return at


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('zones')
    ap.add_argument('--source', choices=['chelsa', 'worldclim'], default='chelsa')
    ap.add_argument('--worldclim', default=os.path.join(ROOT, 'worldclim'))
    ap.add_argument('--chelsa-dir', help='local folder of CHELSA bio GeoTIFFs (default: read them over the internet)')
    ap.add_argument('--out')
    a = ap.parse_args()
    import rasterio

    elev = None
    if a.source == 'chelsa':
        print('Reading CHELSA v2.1 (only the blocks the region needs are downloaded)...')
        samp = {v: chelsa_sampler(v, rasterio, a.chelsa_dir) for v in VARS}
        samp = {v: f for v, f in samp.items() if f}
        source = 'CHELSA v2.1 bioclim, 1981–2010 (Karger et al. 2017, 2021; CC0), mean of 3×3 points per zone'
    else:
        files = {v: find(a.worldclim, f'wc2.1_*_bio_{v[3:]}.tif') for v in VARS}
        missing = [v for v, f in files.items() if not f]
        if missing:
            sys.exit(f'WorldClim files missing under {a.worldclim}: {missing}')
        samp = {v: sampler(f, rasterio) for v, f in files.items()}
        elev_f = find(a.worldclim, 'wc2.1_*_elev.tif')
        elev = sampler(elev_f, rasterio) if elev_f else None
        source = ('WorldClim 2.1 bioclimatic variables, 1970–2000 (Fick & Hijmans 2017), mean of 3×3 points per zone'
                  + ('; temperatures lapse-corrected to the zone mean elevation' if elev else '; no elevation correction'))

    zr = json.load(open(a.zones, encoding='utf-8'))
    if not all('geo' in z for z in zr['zones']):
        sys.exit('This export has no zone locations. Export ENCOUNTER ZONES again from the current Forge.')
    nodata = 0
    for z in zr['zones']:
        pts = z['geo']['pts']
        vals = {VARS[v]: samp[v](pts) for v in samp}
        keep = [i for i in range(len(pts)) if vals['annualMeanTempC'][i] is not None]
        if not keep:
            nodata += 1
            continue
        cw = {k: round(sum(vs[i] for i in keep) / len(keep), 2) for k, vs in vals.items()}
        if elev and z.get('elevationM', {}).get('mean') is not None:
            ev = [e for e in (elev(pts)[i] for i in keep) if e is not None]
            if ev:
                shift = LAPSE * (z['elevationM']['mean'] - sum(ev) / len(ev))
                for k in TEMP:
                    cw[k] = round(cw[k] + shift, 2)
                cw['lapseShiftC'] = round(shift, 2)
        cw['points'] = len(keep)
        cw['source'] = a.source
        z['climateWC'] = cw
    zr['climateSource'] = source
    out = a.out or a.zones.replace('.json', '_climate.json')
    json.dump(zr, open(out, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
    print(f'{len(zr["zones"]) - nodata} zones with climate, {nodata} without (all points over sea). '
          + (f'elevation correction {"on" if elev else "off (no wc2.1_*_elev.tif)"} ' if a.source == 'worldclim' else '')
          + f'→ {out}')
    t = [z['climateWC']['annualMeanTempC'] for z in zr['zones'] if 'climateWC' in z]
    if t and not (-40 < min(t) and max(t) < 40):
        print('WARNING: temperatures outside -40..40 °C; the scale/offset may be wrong. Tell Claude.', file=sys.stderr)


if __name__ == '__main__':
    main()
