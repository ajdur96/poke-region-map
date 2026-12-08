#!/usr/bin/env python3
"""Add WorldClim 2.1 climate to an ENCOUNTER ZONES export (local, for calibration).

    pip install rasterio
    python3 tools/zones/add_climate.py Bitterroot_zones.json
    → Bitterroot_zones_climate.json (same file plus zone.climateWC)

Needs a zones export made after 2026-12-08 (each zone carries geo.center and geo.pts, a 3×3 grid of
lat/lng sample points) and the WorldClim "bio 2.5m" GeoTIFFs in worldclim/ (the same folder gbif_niche.py uses).
Each zone gets the mean of the 9 points for the six variables the Pokémon niches use. If WorldClim's
elevation file (wc2.1_2.5m_elev.tif, a separate download) is in the folder too, temperatures are corrected
for the zone's mean elevation at 6.5 °C per 1,000 m (decided); otherwise they are left as WorldClim gives them.
The output stays on your machine: it contains WorldClim-derived values, which may not be redistributed.
"""
import argparse, glob, json, math, os, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
VARS = {'bio1': 'annualMeanTempC', 'bio4': 'tempSeasonality', 'bio5': 'maxTempWarmestMonthC',
        'bio6': 'minTempColdestMonthC', 'bio12': 'annualPrecipMm', 'bio15': 'precipSeasonality'}
TEMP = {'annualMeanTempC', 'maxTempWarmestMonthC', 'minTempColdestMonthC'}
LAPSE = -6.5 / 1000          # °C per metre (decided)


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
    ap.add_argument('--worldclim', default=os.path.join(ROOT, 'worldclim'))
    ap.add_argument('--out')
    a = ap.parse_args()
    import rasterio

    files = {v: find(a.worldclim, f'wc2.1_*_bio_{v[3:]}.tif') for v in VARS}
    missing = [v for v, f in files.items() if not f]
    if missing:
        sys.exit(f'WorldClim files missing under {a.worldclim}: {missing}')
    samp = {v: sampler(f, rasterio) for v, f in files.items()}
    elev_f = find(a.worldclim, 'wc2.1_*_elev.tif')
    elev = sampler(elev_f, rasterio) if elev_f else None

    zr = json.load(open(a.zones, encoding='utf-8'))
    if not all('geo' in z for z in zr['zones']):
        sys.exit('This export has no zone locations. Export ENCOUNTER ZONES again from the current Forge.')
    nodata = 0
    for z in zr['zones']:
        pts = z['geo']['pts']
        vals = {VARS[v]: samp[v](pts) for v in VARS}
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
        z['climateWC'] = cw
    zr['climateSource'] = ('WorldClim 2.1 bioclimatic variables, 1970–2000 (Fick & Hijmans 2017), mean of 3×3 points per zone'
                           + ('; temperatures lapse-corrected to the zone mean elevation' if elev else '; no elevation correction'))
    out = a.out or a.zones.replace('.json', '_climate.json')
    json.dump(zr, open(out, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
    print(f'{len(zr["zones"]) - nodata} zones with climate, {nodata} without (all points over sea); '
          f'elevation correction {"on" if elev else "off (no wc2.1_*_elev.tif)"} → {out}')


if __name__ == '__main__':
    main()
