#!/usr/bin/env python3
"""Build data/chelsa/: a coarse copy of CHELSA v2.1 climate for the public forge (decided 2026-12-10).

    pip install rasterio numpy pillow
    python3 tools/build_chelsa_data.py --chelsa-dir path/to/chelsa [--px 240] [--vars bio1,bio12,pet]

--chelsa-dir  folder with CHELSA_bio1_1981-2010_V.2.1.tif, CHELSA_bio12_1981-2010_V.2.1.tif and CHELSA_petmean_1981-2010_V.2.1.tif
              (the same files gbif_niche.py --climate-source chelsa uses; 30 arc-seconds, ~1 km)
--vars        which of them to build (default all three)
--px          pixels per 10° tile (default 240 = 2.5 arc-minutes, ~4.6 km; 120 = 5', ~9 km)

Kept: bio1 (annual mean temperature) and bio12 (annual precipitation), which the encounter generator uses, and pet
(annual potential evapotranspiration, 12 x CHELSA's monthly mean petmean, Penman-Monteith), for the aridity index. Each output pixel is the mean of the CHELSA land cells inside it (precipitation averaged in mm,
not in log space). Output, like data/climate (Köppen): one 8-bit greyscale PNG per 10°×10° tile that has land,
row 0 = north edge, named <tx>_<ty>.png (tx = floor(lon/10), ty = floor(lat/10)), plus index.json, in
data/chelsa/bio1/, data/chelsa/bio12/ and data/chelsa/pet/.
Encoding (0 = no data / ocean):
  bio1   v = round((T + 55) × 2) + 1, clamped to 1–255   → T = (v − 1)/2 − 55 °C (0.5 °C steps, −55 … +72 °C)
  bio12  v = round(log10(P + 1)/4.2 × 254) + 1             → P = 10^((v − 1)/254 × 4.2) − 1 mm (~4% steps)
  pet    v = round(PET / 12) + 1, clamped to 1–255          → PET = (v − 1) × 12 mm a year (0 … 3,048 mm)
CHELSA is CC0 (Karger et al. 2017, 2021), so this copy may ship with the forge.
"""
import argparse, json, math, os, sys
import numpy as np

ap = argparse.ArgumentParser()
ap.add_argument('--chelsa-dir', required=True)
ap.add_argument('--px', type=int, default=240)
ap.add_argument('--vars', default='bio1,bio12,pet')
ap.add_argument('--out', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'chelsa'))
a = ap.parse_args()
try:
    import rasterio
    from rasterio.windows import from_bounds
    from PIL import Image
except ImportError:
    sys.exit('Needs: pip install rasterio numpy pillow')

DOC = {'bio1': (0.1, -273.15), 'bio12': (0.1, 0.0), 'pet': (0.01, 0.0)}   # documented scale/offset if the file has none


def encode(var, x):
    v = np.zeros(x.shape, np.uint8)
    ok = ~np.isnan(x)
    if var == 'bio1':
        v[ok] = np.clip(np.round((x[ok] + 55) * 2) + 1, 1, 255)
    elif var == 'pet':
        v[ok] = np.clip(np.round(x[ok] / 12) + 1, 1, 255)
    else:
        v[ok] = np.clip(np.round(np.log10(np.maximum(x[ok], 0) + 1) / 4.2 * 254) + 1, 1, 255)
    return v


for var in a.vars.split(','):
    path = os.path.join(a.chelsa_dir, f'CHELSA_{"petmean" if var == "pet" else var}_1981-2010_V.2.1.tif')
    if not os.path.exists(path):
        sys.exit(f'Missing {path}')
    ds = rasterio.open(path)
    sc, off = (ds.scales[0] if ds.scales else 1.0), (ds.offsets[0] if ds.offsets else 0.0)
    if (sc, off) == (1.0, 0.0):
        sc, off = DOC[var]
    nod = ds.nodata
    out = os.path.join(a.out, var)
    os.makedirs(out, exist_ok=True)
    index, total = [], 0
    for ty in range(-9, 9):
        for tx in range(-18, 18):
            w, s, e, n = tx * 10, ty * 10, tx * 10 + 10, ty * 10 + 10
            win = from_bounds(w, s, e, n, ds.transform).round_offsets().round_lengths()
            raw = ds.read(1, window=win, boundless=True, fill_value=nod if nod is not None else 0).astype(np.float64)
            bad = np.isnan(raw) | ((raw == nod) if nod is not None else False)
            if bad.all():
                continue
            x = (raw * sc + off) * (12 if var == 'pet' else 1)     # petmean is a month's mean
            x[bad] = np.nan
            # block means down to px × px (crop to a multiple first; the 30" grid has 1200 cells per 10°)
            f = x.shape[0] // a.px
            x = x[:a.px * f, :a.px * f].reshape(a.px, f, a.px, f)
            with np.errstate(invalid='ignore'):
                cnt = (~np.isnan(x)).sum(axis=(1, 3))
                m = np.where(cnt > 0, np.nansum(x, axis=(1, 3)) / np.maximum(cnt, 1), np.nan)
            v = encode(var, m)
            if not v.any():
                continue
            name = f'{tx}_{ty}'
            Image.fromarray(v, 'L').save(os.path.join(out, name + '.png'), optimize=True)
            total += os.path.getsize(os.path.join(out, name + '.png'))
            index.append(name)
        print(f'  {var}: row {ty} done', file=sys.stderr)
    with open(os.path.join(out, 'index.json'), 'w') as fh:
        json.dump(index, fh)
    print(f'{var}: {len(index)} tiles, {total / 1e6:.1f} MB → {out}')
print('Credit: CHELSA v2.1 (Karger et al. 2017, 2021), CC0. Commit data/chelsa/ to ship it with the forge.')
