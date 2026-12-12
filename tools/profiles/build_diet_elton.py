"""Diet shares for the origin crosswalk's birds and mammals, from EltonTraits 1.0 (Wilman et al. 2014).

Reads the EltonTraits bird and mammal tables (the .rda copies in the traitdata R package,
https://github.com/RS-eco/traitdata, or the original text files) and writes, per origin taxon that matches,
the mean diet shares (10% steps in the source) and how many EltonTraits species went into the mean.
Genus / family / order taxa average every EltonTraits species in that group. Only these summaries are stored.

    python tools/profiles/build_diet_elton.py --elton-dir DIR --origins data/profiles/origins_v1.json \
        --out data/profiles/diet_elton_v1.json
"""
import argparse, json, os
import pyreadr

ANIMAL = ['Diet.Inv', 'Diet.Vend', 'Diet.Vect', 'Diet.Vfish', 'Diet.Vunk', 'Diet.Scav']
PLANT = ['Diet.Fruit', 'Diet.Nect', 'Diet.Seed', 'Diet.PlantO']

ap = argparse.ArgumentParser()
ap.add_argument('--elton-dir', required=True); ap.add_argument('--origins', required=True); ap.add_argument('--out', required=True)
a = ap.parse_args()

tabs = []
for name, cls in (('elton_birds', 'bird'), ('elton_mammals', 'mammal')):
    df = list(pyreadr.read_r(os.path.join(a.elton_dir, name + '.rda')).values())[0]
    for _, r in df.iterrows():
        if any(r[c] != r[c] for c in ANIMAL + PLANT):   # NaN row
            continue
        tabs.append({'cls': cls, 'species': f"{r['Genus']} {r['Species']}", 'genus': r['Genus'], 'family': r.get('Family'),
                     'order': r.get('Order') if cls == 'bird' else None, 'diet': {c[5:]: float(r[c]) for c in ANIMAL + PLANT}})

# EltonTraits follows older taxonomies (MSW3 for mammals, BirdLife 2011 for birds): crosswalk names it lists differently
SYNONYMS = {'Canis familiaris': 'Canis lupus', 'Mustela furo': 'Mustela putorius', 'Pica serica': 'Pica pica',
            'Corvus cornix': 'Corvus corone', 'Parahyaena brunnea': 'Hyaena brunnea', 'Larvivora akahige': 'Erithacus akahige',
            'Neomonachus schauinslandi': 'Monachus schauinslandi', 'Urva auropunctata': 'Herpestes javanicus',
            'Drepanis coccinea': 'Vestiaria coccinea', 'Cebuella pygmaea': 'Callithrix pygmaea', 'Cyanistes caeruleus': 'Parus caeruleus',
            'Coloeus monedula': 'Corvus monedula', 'Bubo scandiacus': 'Bubo scandiaca'}

def members(taxon, rank):
    t = SYNONYMS.get(taxon.strip(), taxon.strip())
    if rank in ('species', 'subspecies'):
        two = ' '.join(t.split()[:2]); return [x for x in tabs if x['species'] == two]
    if rank == 'genus': return [x for x in tabs if x['genus'] == t]
    if rank == 'family': return [x for x in tabs if x['family'] == t]
    if rank == 'order': return [x for x in tabs if x['order'] == t]
    return []

O = json.load(open(a.origins, encoding='utf-8'))
out, seen, missed = {}, set(), []
for s in O['species']:
    for o in s['origins']:
        key = o['taxon']
        if key in seen or o.get('kingdom', 'Animalia') != 'Animalia': continue
        seen.add(key)
        m = members(key, o.get('rank', 'species'))
        if not m:
            missed.append(key); continue
        mean = {k: round(sum(x['diet'][k] for x in m) / len(m), 1) for k in m[0]['diet']}
        animal = sum(mean[c[5:]] for c in ANIMAL)
        out[key] = {'class': m[0]['cls'], 'n': len(m), 'diet': mean, 'animalShare': round(animal / 100, 3),
                    'scavShare': round(mean['Scav'] / 100, 3)}
json.dump({'source': 'EltonTraits 1.0 (Wilman et al. 2014, Ecology 95:2027), via the traitdata R package; '
                     'only per-taxon mean diet shares are stored', 'taxa': out}, open(a.out, 'w'), indent=1)
print(f'{len(out)} origin taxa matched in EltonTraits; {len(missed)} animal taxa not birds/mammals or not found')
