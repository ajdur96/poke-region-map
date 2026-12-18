"""Review sheet for ecological analogues (E2 option A3, owner 2026-12-17).

Some Pokémon have no real organism behind them (their Bulbapedia origin is an object, a myth or a person), and some
have one whose climate fights their game habitat (a snowy Pokémon modelled on a temperate animal). Climate fit can't
judge the first group and judges the second wrongly. This sheet lists both, one row per family's basic stage, so the
owner can name a living ECOLOGICAL ANALOGUE for each: a real organism that lives where the Pokémon would live. It is
not a claim about design origin, and it is the owner's own call, not Bulbapedia's.

    python3 tools/profiles/analogue_review.py            writes data/profiles/analogues/analogue_review.tsv
    python3 tools/profiles/analogue_review.py --refresh  rebuilds the rows, keeping every filled-in analogue

Then fill the analogue columns (same format as origins_src: common|taxon|rank|conf;...) and run
    python3 tools/profiles/build_origins.py --tsv-glob 'data/profiles/origins_src/*.tsv' \
        --analogues data/profiles/analogues/analogue_review.tsv --out data/profiles/origins_v1.json
    python3 tools/profiles/gbif_niche.py --climate-source chelsa        (owner's machine)
    python3 tools/profiles/build_runtime_profiles.py

Rows: base species #1–1025 only (forms have their own climate rules; listed separately later if needed).
Columns the owner fills: analogues; mode (blank or "add" = alongside the current origins, "replace" = instead of
them, for climate clashes); notes. Everything else is generated.
"""
import argparse, csv, json, os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
P = lambda *a: os.path.join(ROOT, *a)
OUT = P('data', 'profiles', 'analogues', 'analogue_review.tsv')
COLS = ['dex', 'name', 'priority', 'reason', 'types', 'habitat', 'currentOrigins', 'archetype',
        'heatP10', 'heatP50', 'heatP90', 'rainP50', 'analogues', 'mode', 'notes']
CLIMATE_LABELS = ('Snowfield', 'Desert', 'Rough-terrain', 'Wasteland', 'Bamboo')   # same anchors as encounterGen's stand-in


def clash_flags(hab, heat, moist):
    """Same rule as build_runtime_profiles.clash_flags (copied, not imported: that script runs on import)."""
    w = lambda k: hab.get(k, 0)
    t10, t50, r50 = heat[0], heat[2], moist[2]
    dry = w('Desert') + w('Wasteland') + 0.5 * w('Rough-terrain')
    h = ((w('Snowfield') >= 0.3 and t50 > 15) or (w('Snowfield') < 0.1 and w('Mountain') < 0.3 and t50 < 3)
         or (w('Mountain') >= 0.5 and t10 >= 14))
    m = (dry >= 0.4 and r50 > 800) or (w('Swamp') >= 0.3 and r50 < 300)
    return [a for a, on in (('heat', h), ('moist', m)) if on]


def build_rows():
    prof = json.load(open(P('data', 'profiles', 'profiles_v0_to1025.json'), encoding='utf-8'))['species']
    prof = list(prof.values()) if isinstance(prof, dict) else prof
    origins = {s['dex']: s for s in json.load(open(P('data', 'profiles', 'origins_v1.json'), encoding='utf-8'))['species']}
    niche = {s['dex']: s for s in json.load(open(P('data', 'profiles', 'gbif_niche_v1.json'), encoding='utf-8'))['species']}
    fams = {}
    for p in prof:
        fams.setdefault(p['family'], []).append(p)
    rows = []
    for members in fams.values():
        dexes = {m['dex'] for m in members}
        basic = next((m for m in members if not m['evolvesFrom'] or m['evolvesFrom'] not in dexes), members[0])
        if any(any((m.get('excluded') or {}).values()) for m in members):
            continue                                   # legendaries and the like: one-time encounters
        hab = {k: v for k, v in basic['habitat']['weights'].items() if k != 'Rare'}
        has_org = any(origins.get(m['dex'], {}).get('origins') for m in members)
        cl = (niche.get(basic['dex']) or {}).get('climate') or {}
        t, r = cl.get('annualMeanTempC') or {}, cl.get('annualPrecipMm') or {}
        heat = [t.get(q) for q in ('p10', 'p25', 'p50', 'p75', 'p90')]
        moist = [r.get(q) for q in ('p10', 'p25', 'p50', 'p75', 'p90')]
        if not has_org:
            reason = 'no organism'
        elif None not in heat and None not in moist and clash_flags(hab, heat, moist):
            reason = 'climate clash: ' + ', '.join(clash_flags(hab, heat, moist))
        else:
            continue
        telling = any(hab.get(k, 0) >= 0.2 for k in CLIMATE_LABELS) or any(x in ('Ice', 'Fire') for x in basic['types'])
        o = origins.get(basic['dex'], {})
        rows.append({
            'dex': basic['dex'], 'name': basic['name'], 'priority': 'high' if telling else 'normal', 'reason': reason,
            'types': '/'.join(basic['types']),
            'habitat': ', '.join(f'{k} {v:.2f}' for k, v in sorted(hab.items(), key=lambda kv: -kv[1])[:3]),
            'currentOrigins': '; '.join(f"{x['common']} ({x['confidence']})" for x in o.get('origins', [])) or 'none',
            'archetype': o.get('archetype') or '',
            'heatP10': heat[0] if heat[0] is not None else '', 'heatP50': heat[2] if heat[2] is not None else '',
            'heatP90': heat[4] if heat[4] is not None else '', 'rainP50': moist[2] if moist[2] is not None else '',
            'analogues': '', 'mode': '', 'notes': ''})
    rows.sort(key=lambda r: (r['priority'] != 'high', r['reason'] != 'no organism', r['dex']))
    return rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=OUT)
    ap.add_argument('--refresh', action='store_true', help='rebuild rows, keeping filled-in analogues and notes')
    a = ap.parse_args()
    kept = {}
    if os.path.exists(a.out):
        if not a.refresh:
            print(f'{a.out} exists; skipping (use --refresh to rebuild and keep your entries)')
            return
        for r in csv.DictReader(open(a.out, encoding='utf-8'), delimiter='\t'):
            if r.get('analogues') or r.get('notes') or r.get('mode'):
                kept[int(r['dex'])] = (r.get('analogues', ''), r.get('mode', ''), r.get('notes', ''))
    rows = build_rows()
    for r in rows:
        if r['dex'] in kept:
            r['analogues'], r['mode'], r['notes'] = kept[r['dex']]
    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    with open(a.out, 'w', encoding='utf-8', newline='') as f:
        w = csv.DictWriter(f, COLS, delimiter='\t')
        w.writeheader()
        w.writerows(rows)
    hi = sum(r['priority'] == 'high' for r in rows)
    print(f'{len(rows)} rows ({hi} high priority, {sum(r["reason"] == "no organism" for r in rows)} with no organism) → {a.out}')
    lost = set(kept) - {r['dex'] for r in rows}
    if lost:
        print(f'kept entries for dex {sorted(lost)} no longer have a row; they are dropped from the sheet, check them')


if __name__ == '__main__':
    main()
