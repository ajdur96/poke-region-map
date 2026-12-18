"""Build data/profiles/origins_v1.json from the hand-written origin crosswalk TSVs.

Each TSV row: dex <tab> name <tab> origins <tab> archetype
  origins = "common|taxon|rank|conf;..." or "none"
Source text: Bulbapedia "Origin" sections (CC BY-NC-SA 2.5), read and
summarised by hand; no Bulbapedia text is stored here.
"""
import argparse, glob, json

ap = argparse.ArgumentParser()
ap.add_argument('--tsv-glob', required=True)
ap.add_argument('--out', required=True)
ap.add_argument('--analogues', help="owner's ecological analogues (data/profiles/analogues/analogue_review.tsv, A3 2026-12-17)")
a = ap.parse_args()

rows = {}
for path in sorted(glob.glob(a.tsv_glob)):
    for line in open(path, encoding='utf-8'):
        line = line.rstrip('\n')
        if not line.strip() or line.startswith('#'):
            continue
        f = line.split('\t') + ['']
        dex, name, org, arche = int(f[0]), f[1], f[2], f[3].strip()
        origins = []
        if org.strip() != 'none':
            for part in org.split(';'):
                common, taxon, rank, conf = part.split('|')
                kingdom = 'Animalia'
                for k, tag in (('Plantae', '(plant)'), ('Fungi', '(fungus)'), ('Protozoa', '(protozoan)'), ('Chromista', '(chromist)')):
                    if tag in common:
                        kingdom, common = k, common.replace(tag, '').strip()
                origins.append({'common': common, 'taxon': taxon, 'rank': rank,
                                'kingdom': kingdom, 'confidence': float(conf)})
        origins.sort(key=lambda o: -o['confidence'])
        rows[dex] = {'dex': dex, 'name': name, 'origins': origins,
                     'archetype': arche or None}

def parse_origins(org):
    out = []
    for part in org.split(';'):
        common, taxon, rank, conf = [x.strip() for x in part.split('|')]
        kingdom = 'Animalia'
        for k, tag in (('Plantae', '(plant)'), ('Fungi', '(fungus)'), ('Protozoa', '(protozoan)'), ('Chromista', '(chromist)')):
            if tag in common:
                kingdom, common = k, common.replace(tag, '').strip()
        out.append({'common': common, 'taxon': taxon, 'rank': rank, 'kingdom': kingdom, 'confidence': float(conf)})
    return out

# Ecological analogues (owner's own choices, not Bulbapedia): a living organism that lives where the Pokémon would.
# mode "replace" drops the Bulbapedia origins (climate clashes); blank or "add" keeps them alongside.
n_analogue = 0
if a.analogues:
    import csv
    for r in csv.DictReader(open(a.analogues, encoding='utf-8'), delimiter='\t'):
        if not (r.get('analogues') or '').strip():
            continue
        dex = int(r['dex'])
        row = rows.setdefault(dex, {'dex': dex, 'name': r['name'], 'origins': [], 'archetype': None})
        new = [dict(o, source='analogue') for o in parse_origins(r['analogues'])]
        row['origins'] = new + ([] if (r.get('mode') or '').strip() == 'replace' else row['origins'])
        row['origins'].sort(key=lambda o: -o['confidence'])
        n_analogue += 1

out = {
    'version': 'origins_v1',
    'credit': 'Origins summarised from Bulbapedia species "Origin" sections, '
              'CC BY-NC-SA 2.5 (https://bulbapedia.bulbagarden.net). No source text stored.',
    'confidenceScale': {
        '0.8-0.9': 'stated directly ("is based on", designer quote)',
        '0.6-0.7': '"appears/seems to be based on"',
        '0.4-0.5': '"may be based on" / one of several named candidates',
        '0.1-0.3': 'single trait borrowed (crest, tail, colour)',
    },
    'analogues': 'Entries with source "analogue" are the owner\'s ecological analogues (A3, 2026-12-17), not design origins.',
    'notes': 'Several organisms per species are allowed, each with its own confidence. '
             '"none" = no real organism (object, myth, human archetype). Extinct '
             'taxa are kept in archetype, not origins, since GBIF has no live occurrences. '
             'Legendaries/mythicals are not included (one-time encounters).',
    'species': [rows[k] for k in sorted(rows)],
}
json.dump(out, open(a.out, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
n = len(rows); none = sum(1 for r in rows.values() if not r['origins'])
print(f'{n} species, {none} with no organism, '
      f'{sum(len(r["origins"]) for r in rows.values())} origin links, {n_analogue} with owner analogues')
