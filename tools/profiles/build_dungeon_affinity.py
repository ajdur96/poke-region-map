"""Dungeon affinity per evolution family (all generations by default): how well each family fits each dungeon type.

  python build_dungeon_affinity.py --pokeapi-csv DIR [--max-dex 1025]

  --pokeapi-csv  PokeAPI's CSV dump (github.com/PokeAPI/pokeapi, data/v2/csv)

Reads data/profiles/dungeon_areas_v1.tsv (PokeAPI areas sorted into dungeon types),
data/profiles/profiles_v0_to1025.json (game habitat labels) and
data/profiles/dungeon_src/object_map.tsv (object mappings, hand-written).
Writes data/profiles/dungeon_affinity_v1.json and dungeon_affinity_v1_report.txt.

Evidence per family and dungeon type (dungeon decisions log, 2026-12-09/10):
  canon    - distinct canon places of that type where any family member appears (Let's Go and
             Sword/Shield count); score = places / (places + CANON_K). Split by method group.
  habitat  - the family's game habitat weight for the matching label (Cave, Cave Water, Mine, Ruins,
             Swamp, Forest).
  pokedex  - English Pokédex entries (all games in PokeAPI) naming the place: 1 entry 0.5, 2+ entries 1.0.
  object   - object mapping confidence (built dungeons, ruins, sacred sites, mines).
  organism - real cave use of the organisms behind the family (dungeon_src/cave_organisms.tsv: use x the Pokémon's
             link confidence, best link; land caves feed cave / ice / volcanic / mine, marine ones sea caves).
             Tagged so far: Gen 6-9 organisms (2026-12-13). It joins the blend only for families with a Gen 6-9
             member, so untagged generations are not pulled down; a well-known cave user (tag confidence >= 0.6,
             link confidence >= 0.4) can
             also raise the family's cave-dependence class above what canon alone shows.
Blend (owner: weighted blend, not strongest single source): sum(w * value) over the sources that
apply to that dungeon type, divided by the sum of their weights; a missing source counts as 0.
Weights are starting values to tune (WEIGHTS below).

Cave dependence (for the floor gates): share of a family's canon places that are underground
(cave, sea-cave, ice-cave, volcanic, mine, ruins); fewer than 2 underground places = none (one canon cave is too
noisy: it put Oddish and Budew at cave entrances); otherwise < 0.25 trogloxene (visits caves),
0.25-0.75 and 2+ places troglophile (lives in or out), >= 0.75 and 2+ places troglobite (cave
specialist). One underground place is never enough for more than trogloxene (small samples are noisy).
Depth: within each multi-floor canon place, floors are ranked by distance from the ground floor
(1F = 0, B1F/2F = 1, ...; "entrance" 0; "inside"/"back"/"lower" 1) and scaled 0-1; the family's
appearances are summarised as entrance (< 1/3), transition, deep (>= 2/3) shares.
Legendary, mythical, Ultra Beast and Paradox families are left out (flags from profiles_v0_to1025.json).
PokeAPI has no Scarlet/Violet or Legends: Arceus encounters, so most Gen 9 families have no canon
evidence; they lean on habitat labels (SV biomes), Pokédex text and object mappings. PokeAPI data is BSD-3.
"""
import argparse, collections, csv, json, math, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
PROF = os.path.join(HERE, '..', '..', 'data', 'profiles')

CANON_K = 2.0
WEIGHTS = {'canon': 0.45, 'habitat': 0.25, 'pokedex': 0.15, 'object': 0.15, 'organism': 0.25}
UNDERGROUND = {'cave', 'sea-cave', 'ice-cave', 'volcanic', 'mine', 'ruins'}
ARCHETYPES = ['cave', 'sea-cave', 'ice-cave', 'volcanic', 'mine', 'ruins', 'sacred', 'haunted',
              'ship', 'industrial', 'sewer', 'base', 'deep-forest', 'swamp']
# which evidence sources apply to each dungeon type ('organism' is listed but not built yet: not counted)
SOURCES = {a: ['canon', 'habitat', 'pokedex', 'organism'] for a in ['cave', 'sea-cave', 'ice-cave', 'volcanic']}
SOURCES.update({a: ['canon', 'habitat', 'pokedex'] for a in ['deep-forest', 'swamp']})
SOURCES.update({a: ['canon', 'pokedex', 'object'] for a in ['sacred', 'haunted', 'ship', 'industrial', 'sewer', 'base']})
SOURCES.update({'mine': ['canon', 'habitat', 'pokedex', 'object', 'organism'], 'ruins': ['canon', 'habitat', 'pokedex', 'object']})
BUILT_SOURCES = {'canon', 'habitat', 'pokedex', 'object', 'organism'}
TAGGED_FROM_DEX = 650             # organisms of Pokémon from this dex number on have been tagged (Gen 6-9)
ORG_ARCH = {'cave': ['cave', 'ice-cave', 'volcanic', 'mine'], 'sea-cave': ['sea-cave']}
CLASS_RANK = {'none': 0, 'trogloxene': 1, 'troglophile': 2, 'troglobite': 3}
HABITAT_LABELS = {'cave': ['Cave'], 'sea-cave': ['Cave Water', 'Cave'], 'ice-cave': ['Cave'], 'volcanic': ['Cave'],
                  'mine': ['Mine'], 'ruins': ['Ruins'], 'swamp': ['Swamp'], 'deep-forest': ['Forest']}
DEX_WORDS = {
    'cave': r'\b(caves?|caverns?|underground|tunnels?)\b',
    'sea-cave': r'\b(sea|undersea|ocean|seaside|coastal) ?caves?\b',
    'ice-cave': r'\b(ice|icy|frozen) ?(caves?|caverns?)\b',
    'volcanic': r'\b(volcan\w*|magma|lava|craters?)\b',
    'mine': r'\b(mines?|ore|iron ore|quarr\w+)\b',
    'ruins': r'\b(ruins?|ancient tombs?|tombs?|relics?|pyramids?)\b',
    'sacred': r'\b(temples?|shrines?|sacred|holy)\b',
    'haunted': r'\b(graves?|graveyards?|cemeter\w*|haunt\w*|abandoned|mansions?|cursed?)\b',
    'industrial': r'\b(power plants?|power lines?|factor(?:y|ies)|appliances?|machines?)\b',
    'sewer': r'\b(sewers?|garbage|trash|dumps?|sludge|pollut\w+)\b',
    'ship': r'\b(ships?|shipwrecks?|wrecks?|sunken)\b',
    'base': r'\b(laborator\w+|labs?|scientists?)\b',
    'deep-forest': r'\b(deep (?:in |within )?(?:the )?forests?|dense forests?|dark forests?|forest depths)\b',
    'swamp': r'\b(swamps?|marsh\w*|bogs?|wetlands?)\b',
}
WATER = {'old-rod', 'good-rod', 'super-rod', 'surf', 'super-rod-spots', 'surf-spots', 'bubbling-spots', 'feebas-tile-fishing',
         'overworld-water', 'overworld-water-special', 'wanderer-water', 'chase-water', 'roaming-water', 'seaweed', 'sos-from-bubbling-spot'}
SKIP = {'gift', 'gift-egg', 'static', 'pokeflute', 'squirt-bottle', 'wailmer-pail', 'devon-scope', 'island-scan', 'npc-trade',
        'roaming-grass', 'pokemon-channel-pal', 'pokemon-ranger', 'pokemon-battle-revolution', 'new-york-pokecenter-wish-eggs',
        'snag', 'snag-rematch', 'pokespot', 'dynamax-adventure', 'max-raid', 'colosseum-bonus-disc-us', 'colosseum-bonus-disc-jpn'}


def floor_depth(area):
    """Distance from the ground floor, or None when the area name doesn't say."""
    m = re.search(r'(?:^|-)(b?)(\d+)f(?:-|$)', area)
    if m:
        n = int(m.group(2))
        return n if m.group(1) else n - 1
    if area in ('entrance', 'outer', '-', ''):  # unnamed area = the main / ground floor
        return 0
    if area.startswith(('inside', 'back', 'lower', 'deep', 'inner')):
        return 1
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--pokeapi-csv', required=True)
    ap.add_argument('--max-dex', type=int, default=1025)
    a = ap.parse_args()
    R = lambda f: list(csv.DictReader(open(os.path.join(a.pokeapi_csv, f), encoding='utf-8')))

    prof = json.load(open(os.path.join(PROF, 'profiles_v0_to1025.json'), encoding='utf-8'))['species']
    species = {int(r['id']): r for r in R('pokemon_species.csv')}
    roster = {d: r for d, r in species.items() if d <= a.max_dex}
    chain = collections.defaultdict(list)
    for d, r in roster.items():
        chain[r['evolution_chain_id']].append(d)
    fam_of, families = {}, {}
    for cid, ds in chain.items():
        ds.sort()
        if any(roster[d]['is_legendary'] == '1' or roster[d]['is_mythical'] == '1' or
               any((prof.get(str(d), {}).get('excluded') or {}).values()) for d in ds):
            continue
        # basic stage: the member with no pre-evolution (babies included, as decided)
        base = min((d for d in ds if not roster[d]['evolves_from_species_id']), default=ds[0])
        families[base] = ds
        for d in ds:
            fam_of[d] = base
    name_to_dex = {r['identifier']: d for d, r in species.items()}

    # --- canon evidence: places per archetype, by method group; depth per appearance ---
    areas = {r['area_id']: r for r in csv.DictReader(open(os.path.join(PROF, 'dungeon_areas_v1.tsv'), encoding='utf-8'), delimiter='\t')}
    meth = {r['id']: r['identifier'] for r in R('encounter_methods.csv')}
    slot_meth = {r['id']: meth[r['encounter_method_id']] for r in R('encounter_slots.csv')}
    mon_species = {r['id']: int(r['species_id']) for r in R('pokemon.csv')}
    cv = {r['id']: r['identifier'] for r in R('encounter_condition_values.csv')}
    special = {'swarm-yes', 'radar-on', 'radio-hoenn', 'radio-sinnoh'} | {v for v in cv.values() if v.startswith('slot2-') and v != 'slot2-none'}
    bad = {m['encounter_id'] for m in R('encounter_condition_value_map.csv') if cv[m['encounter_condition_value_id']] in special}

    loc_depths = collections.defaultdict(set)
    for r in areas.values():
        dpt = floor_depth(r['area'])
        if dpt is not None:
            loc_depths[r['location']].add(dpt)

    places = collections.defaultdict(lambda: collections.defaultdict(lambda: collections.defaultdict(set)))  # fam -> arch -> group -> {location}
    depth_obs = collections.defaultdict(list)    # fam -> [relative depth] (underground and towers)
    for e in R('encounters.csv'):
        if e['id'] in bad:
            continue
        ar = areas.get(e['location_area_id'])
        if not ar or ar['archetype'] in ('exclude', 'review'):
            continue
        m = slot_meth[e['encounter_slot_id']]
        if m in SKIP:
            continue
        f = fam_of.get(mon_species[e['pokemon_id']])
        if f is None:
            continue
        g = 'water' if m in WATER else 'rockSmash' if m == 'rock-smash' else 'land'
        places[f][ar['archetype']][g].add(ar['location'])
        if ar['archetype'] in UNDERGROUND | {'sacred', 'haunted'}:
            dpt, mx = floor_depth(ar['area']), max(loc_depths.get(ar['location'], {0}))
            if dpt is not None and mx > 0:
                depth_obs[f].append((ar['location'], ar['area'], dpt / mx))

    # --- habitat labels (game habitat weights, best member) ---
    def habitat(f, arch):
        best = 0.0
        for d in families[f]:
            w = (prof.get(str(d), {}).get('habitat') or {}).get('weights') or {}
            best = max([best] + [w.get(l, 0.0) for l in HABITAT_LABELS.get(arch, [])])
        return round(best, 3)

    # --- Pokédex text (Gen 1-4 English entries) ---
    langs = {r['id'] for r in R('languages.csv') if r['iso639'] == 'en'}
    entries = collections.defaultdict(set)
    for r in R('pokemon_species_flavor_text.csv'):
        d = int(r['species_id'])
        if d in fam_of and r['language_id'] in langs:
            entries[fam_of[d]].add(' '.join(r['flavor_text'].split()).lower())
    dex_rx = {k: re.compile(v) for k, v in DEX_WORDS.items()}
    def pokedex(f, arch):
        hits = [t for t in entries[f] if dex_rx[arch].search(t)]
        return (min(1.0, 0.5 * len(hits)), hits[:2])

    # --- object mappings ---
    objects = collections.defaultdict(dict)
    with open(os.path.join(PROF, 'dungeon_src', 'object_map.tsv'), encoding='utf-8') as fh:
        rows = [l for l in fh if not l.startswith('#')]
    for r in csv.DictReader(rows, delimiter='\t'):
        d = int(r['dex'])
        if d in fam_of:
            f = fam_of[d]
            objects[f][r['archetype']] = max(objects[f].get(r['archetype'], 0.0), float(r['confidence']))

    # --- real organisms' cave use ---
    tags = {}
    with open(os.path.join(PROF, 'dungeon_src', 'cave_organisms.tsv'), encoding='utf-8') as fh:
        for r in csv.DictReader([l for l in fh if not l.startswith('#')], delimiter='\t'):
            tags[r['taxon']] = r
    orig = json.load(open(os.path.join(PROF, 'origins_v1.json'), encoding='utf-8'))['species']
    orig = orig.values() if isinstance(orig, dict) else orig
    links = collections.defaultdict(list)
    for x in orig:
        if x['dex'] in fam_of:
            for g in x.get('origins') or []:
                links[fam_of[x['dex']]].append(g)
    def organism(f, arch):
        best, cls, why = 0.0, 'none', None
        for g in links[f]:
            t = tags.get(g['taxon'])
            if not t or arch not in ORG_ARCH[t['where']]:
                continue
            v = float(t['use'])*g['confidence']
            if v > best: best, why = v, f"{t['common']} ({t['class']})"
            if g['confidence'] >= 0.4 and float(t['confidence']) >= 0.6 and CLASS_RANK[t['class']] > CLASS_RANK[cls]: cls = t['class']
        return round(best, 3), cls, why
    untagged_seen = sorted({g['taxon'] for f in families if max(families[f]) >= TAGGED_FROM_DEX for g in links[f] if g['taxon'] not in tags})

    # --- assemble ---
    out = {}
    for f, ds in sorted(families.items()):
        all_places = set().union(*[s for arch in places[f].values() for s in arch.values()]) if places[f] else set()
        ug = set().union(*[s for arch, gs in places[f].items() if arch in UNDERGROUND for s in gs.values()]) if places[f] else set()
        spec = len(ug) / len(all_places) if all_places else 0.0
        tagged = max(ds) >= TAGGED_FROM_DEX
        org_cls = max((organism(f, a)[1] for a in ('cave', 'sea-cave')), key=lambda c: CLASS_RANK[c]) if tagged else 'none'
        cls = ('none' if len(ug) < 2 else 'troglobite' if spec >= 0.75 else
               'troglophile' if spec >= 0.25 else 'trogloxene')
        canon_cls = cls
        if CLASS_RANK[org_cls] > CLASS_RANK[cls]: cls = org_cls
        obs = depth_obs[f]
        depth = None
        if obs:
            rel = [o[2] for o in obs]
            depth = {'n': len(rel), 'mean': round(sum(rel) / len(rel), 3),
                     'entrance': round(sum(x < 1 / 3 for x in rel) / len(rel), 3),
                     'transition': round(sum(1 / 3 <= x < 2 / 3 for x in rel) / len(rel), 3),
                     'deep': round(sum(x >= 2 / 3 for x in rel) / len(rel), 3)}
        aff = {}
        for arch in ARCHETYPES:
            gs = places[f].get(arch, {})
            n = len(set().union(*gs.values())) if gs else 0
            canon = n / (n + CANON_K)
            vals = {'canon': canon, 'habitat': habitat(f, arch), 'object': objects[f].get(arch, 0.0)}
            pdx, hits = pokedex(f, arch)
            vals['pokedex'] = pdx
            ov, _, owhy = organism(f, arch) if tagged else (0.0, 'none', None)
            vals['organism'] = ov
            srcs = [s for s in SOURCES[arch] if s in BUILT_SOURCES and (s != 'organism' or tagged)]
            blend = sum(WEIGHTS[s] * vals[s] for s in srcs) / sum(WEIGHTS[s] for s in srcs)
            if blend <= 0:
                continue
            aff[arch] = {'blend': round(blend, 3), 'canonPlaces': n,
                         'canonByMethod': {g: len(s) for g, s in gs.items()},
                         **{s: round(vals[s], 3) for s in srcs if s != 'canon' and vals[s] > 0}}
            if hits:
                aff[arch]['pokedexText'] = hits
            if owhy and ov > 0:
                aff[arch]['organismWhy'] = owhy
        out[str(f)] = {'name': species[f]['identifier'], 'members': ds,
                       'caveDependence': {'class': cls, 'canonClass': canon_cls, 'organismClass': org_cls, 'undergroundShare': round(spec, 3),
                                          'undergroundPlaces': len(ug), 'allPlaces': len(all_places)},
                       'depth': depth, 'affinity': aff}

    meta = {'version': 'dungeon-affinity-v1', 'roster': f'#1-{a.max_dex}, legendary/mythical/Ultra Beast/Paradox families excluded',
            'weights': WEIGHTS, 'canonK': CANON_K, 'sources': SOURCES, 'notBuiltYet': ['organism'],
            'licence': 'PokeAPI data BSD-3; habitat weights derived from Bulbapedia (CC BY-NC-SA 2.5) via profiles_v0_to1025.json'}
    json.dump({'meta': meta, 'families': out}, open(os.path.join(PROF, 'dungeon_affinity_v1.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

    # --- report ---
    L = [f"Dungeon affinity v1: {len(out)} families (#1-{a.max_dex})", '']
    L.append('Cave dependence: ' + str(dict(collections.Counter(v['caveDependence']['class'] for v in out.values()))))
    L.append('Families with depth evidence: ' + str(sum(1 for v in out.values() if v['depth'])))
    L.append('')
    for arch in ARCHETYPES:
        ranked = sorted(((v['affinity'][arch]['blend'], v['name']) for v in out.values() if arch in v['affinity']), reverse=True)
        strong = sum(b >= 0.3 for b, _ in ranked)
        L.append(f"{arch}: {len(ranked)} families with any evidence, {strong} at blend >= 0.3")
        L.append('  top: ' + ', '.join(f'{n} {b:.2f}' for b, n in ranked[:15]))
    L.append('')
    for cls in ('troglobite', 'troglophile'):
        L.append(f"{cls}: " + ', '.join(sorted(v['name'] for v in out.values() if v['caveDependence']['class'] == cls)))
    deep = sorted(((v['depth']['mean'], v['name'], v['depth']['n']) for v in out.values() if v['depth'] and v['depth']['n'] >= 3), reverse=True)
    L.append('')
    L.append('Deepest (mean relative depth, 3+ floor observations): ' + ', '.join(f'{n} {m:.2f} ({k})' for m, n, k in deep[:15]))
    L.append('Shallowest: ' + ', '.join(f'{n} {m:.2f} ({k})' for m, n, k in deep[-15:]))
    L.append('')
    L.append('Organism tags (dungeon_src/cave_organisms.tsv) raised the class of: ' + ', '.join(sorted(
        f"{v['name']} {v['caveDependence']['canonClass']} -> {v['caveDependence']['class']}" for v in out.values()
        if v['caveDependence']['class'] != v['caveDependence']['canonClass'])))
    L.append(f'Gen 6-9 organisms reviewed with no cave use ({len(untagged_seen)}): ' + ', '.join(untagged_seen))
    open(os.path.join(PROF, 'dungeon_affinity_v1_report.txt'), 'w', encoding='utf-8').write('\n'.join(L) + '\n')
    print('\n'.join(L))


if __name__ == '__main__':
    main()
