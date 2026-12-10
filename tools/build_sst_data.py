#!/usr/bin/env python3
"""Build data/sst/: sea surface temperature for the forge, from NOAA's World Ocean Atlas 2023 (decided 2026-12-10).

    pip install netCDF4 numpy pillow
    python3 tools/build_sst_data.py                      (downloads the annual 0.25° file, ~100 MB, once)
    python3 tools/build_sst_data.py --nc path/to/woa23_decav91C0_t00_04.nc      (use a file you already have)
    python3 tools/build_sst_data.py --res 1              (the 1° file instead, ~10 MB)

Source: World Ocean Atlas 2023, temperature, "decav91C0" = the 1991–2020 climate normal, t00 = annual mean,
04 = 0.25° grid (01 = 1°). Variable t_an (objectively analysed mean), top depth level (0 m). NOAA/NCEI data are
US public domain, so the bundle may ship with the forge. Credit: Locarnini et al. 2024, World Ocean Atlas 2023, Vol. 1.

Output, like data/climate and data/chelsa: one 8-bit greyscale PNG per 10°×10° tile that has sea, row 0 = north
edge, named <tx>_<ty>.png (tx = floor(lon/10), ty = floor(lat/10)), plus index.json, in data/sst/.
Encoding: v = round((T + 3) × 7) + 1, clamped to 1–255 → T = (v − 1)/7 − 3 °C (1/7 °C steps, −3 … +33 °C);
0 = land / no data. The download is cached next to the script's output (data/sst/_source/, git-ignored).
"""
import argparse, json, os, sys, urllib.request

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
ap = argparse.ArgumentParser()
ap.add_argument('--nc', help='a WOA23 temperature netCDF you already downloaded')
ap.add_argument('--res', choices=['0.25', '1'], default='0.25')
ap.add_argument('--out', default=os.path.join(ROOT, 'data', 'sst'))
a = ap.parse_args()
try:
    import numpy as np
    from netCDF4 import Dataset
    from PIL import Image
except ImportError:
    sys.exit('Needs: pip install netCDF4 numpy pillow')

code = '04' if a.res == '0.25' else '01'
name = f'woa23_decav91C0_t00_{code}.nc'
URLS = [f'https://www.ncei.noaa.gov/data/oceans/woa/WOA23/DATA/temperature/netcdf/decav91C0/{a.res}/{name}',
        f'https://www.ncei.noaa.gov/thredds-ocean/fileServer/woa23/DATA/temperature/netcdf/decav91C0/{a.res}/{name}']

path = a.nc
if not path:
    cache = os.path.join(a.out, '_source')
    os.makedirs(cache, exist_ok=True)
    path = os.path.join(cache, name)
    if not os.path.exists(path):
        for u in URLS:
            try:
                print(f'Downloading {u} …')
                urllib.request.urlretrieve(u, path + '.part')
                os.replace(path + '.part', path)
                break
            except Exception as e:
                print(f'  failed: {e}')
        else:
            sys.exit('Could not download the WOA23 file. Download it in a browser from\n'
                     '  https://www.ncei.noaa.gov/products/world-ocean-atlas  (Temperature → netCDF → 1991–2020 → '
                     f'{a.res}° → annual)\nand run again with --nc <file>.')

ds = Dataset(path)
t = ds.variables['t_an']                                   # (time, depth, lat, lon)
lat = np.array(ds.variables['lat'][:]); lon = np.array(ds.variables['lon'][:])
sst = np.ma.filled(t[0, 0, :, :].astype('f8'), np.nan)     # top level = surface
if lat[0] < lat[-1]:                                       # make row 0 the north edge
    sst, lat = sst[::-1], lat[::-1]
step = abs(float(lat[1] - lat[0]))
PX = int(round(10 / step))                                 # pixels per 10° tile (40 at 0.25°, 10 at 1°)
print(f'{name}: {sst.shape[1]}×{sst.shape[0]}, {step}°, surface {np.nanmin(sst):.1f} … {np.nanmax(sst):.1f} °C')

v = np.zeros(sst.shape, np.uint8)
ok = ~np.isnan(sst)
v[ok] = np.clip(np.round((sst[ok] + 3) * 7) + 1, 1, 255)
os.makedirs(a.out, exist_ok=True)
index, total = [], 0
lon0 = float(lon[0]) - step / 2                            # west edge of column 0 (−180 in WOA)
for ty in range(-9, 9):
    for tx in range(-18, 18):
        r0 = int(round((90 - (ty * 10 + 10)) / step)); c0 = int(round((tx * 10 - lon0) / step))
        tile = v[r0:r0 + PX, c0:c0 + PX]
        if tile.shape != (PX, PX) or not tile.any():
            continue
        k = f'{tx}_{ty}'
        Image.fromarray(tile, 'L').save(os.path.join(a.out, k + '.png'), optimize=True)
        total += os.path.getsize(os.path.join(a.out, k + '.png'))
        index.append(k)
with open(os.path.join(a.out, 'index.json'), 'w') as fh:
    json.dump(index, fh)
print(f'{len(index)} tiles, {total / 1e6:.2f} MB → {a.out}')
print('Commit data/sst/ (not data/sst/_source/). Credit: NOAA World Ocean Atlas 2023 (Locarnini et al. 2024), public domain.')
