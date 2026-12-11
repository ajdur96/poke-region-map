"""Sort every PokeAPI location area with wild encounters into a dungeon archetype.

  python build_dungeon_areas.py --pokeapi-csv DIR [--out data/profiles/dungeon_areas_v1.tsv]

  --pokeapi-csv  PokeAPI's CSV dump (github.com/PokeAPI/pokeapi, data/v2/csv)

The location -> archetype table below was written by hand (Claude, 2026-12-09) for the owner to
review; area overrides split mixed places (e.g. Mt. Coronet's snowy exterior is outdoor).
Archetypes: cave, sea-cave, ice-cave, volcanic, mine, ruins, sacred, haunted, ship, industrial,
sewer, base, deep-forest, swamp; plus outdoor, exclude (events, buildings, non-places) and review.
Swarm, Poke Radar, GBA-slot and HGSS radio encounters are dropped (not a place's normal fauna).
symbol_games_only = yes when an area's encounters come only from Let's Go or Sword/Shield.
Used later as the canon evidence for each family's dungeon affinity (dungeon decisions log).
PokeAPI data is BSD-3.
"""
import argparse, csv, collections, re, os
ap = argparse.ArgumentParser(); ap.add_argument('--pokeapi-csv', required=True)
ap.add_argument('--out', default=os.path.join(os.path.dirname(__file__), '..', '..', 'data', 'profiles', 'dungeon_areas_v1.tsv'))
_a = ap.parse_args(); CSV, OUT = _a.pokeapi_csv, _a.out
R = lambda f: list(csv.DictReader(open(os.path.join(CSV, f))))

# location identifier -> (archetype, confidence, note). Unlisted routes/cities/seas default to outdoor.
L = {}
def put(arch, names, conf='high', note=''):
    for n in names.split(): L[n] = (arch, conf, note)

put('cave', '''cerulean-cave digletts-cave kanto-altering-cave kanto-victory-road-1 kanto-victory-road-2 lost-cave mt-moon rock-tunnel
 dark-cave mt-mortar mt-silver tohjo-falls dragons-den union-cave slowpoke-well
 artisan-cave cave-of-origin desert-underpass granite-cave hoenn-altering-cave hoenn-victory-road meteor-falls mirage-spot-cave rusturf-tunnel scorched-slab terra-cave
 maniac-tunnel mt-coronet oreburgh-gate ravaged-path ruin-maniac-cave sinnoh-victory-road turnback-cave wayward-cave
 challengers-cave chargestone-cave giant-chasm mistralton-cave twist-mountain unova-victory-road unova-victory-road-2 wellspring-cave
 connecting-cave glittering-cave kalos-victory-road reflection-cave
 digletts-tunnel dividing-peak-tunnel resolution-cave ten-carat-hill verdant-cavern verdant-cavern--trial-site
 brawlers-cave courageous-cavern isle-of-armor-caves lakeside-cave tunnel-to-the-top warm-up-tunnel''')
L['lost-cave'] = ('cave', 'high', 'ghost-heavy maze cave')
L['dragons-den'] = ('cave', 'medium', 'cave with a freshwater pool; also sacred')
L['slowpoke-well'] = ('cave', 'medium', 'a well; could count as built underground')
L['turnback-cave'] = ('cave', 'medium', 'also a sacred site (Giratina)')
put('sea-cave', 'whirl-islands marine-cave seafloor-cavern shoal-cave seaside-cave sandy-cave seaward-cave roaring-sea-caves')
L['shoal-cave'] = ('sea-cave', 'high', 'tidal; includes an ice room')
L['sandy-cave'] = ('sea-cave', 'medium', 'beach cave')
put('ice-cave', 'icefall-cave seafoam-islands ice-path frost-cavern')
L['seafoam-islands'] = ('ice-cave', 'high', 'also a sea cave (currents)')
put('volcanic', 'mt-ember fiery-path stark-mountain reversal-mountain')
put('mine', 'iron-island oreburgh-mine clay-tunnel terminus-cave galar-mine galar-mine-no-2')
L['terminus-cave'] = ('mine', 'medium', 'former mine; mostly a cave now')
put('ruins', '''dilford-chamber liptoo-chamber monean-chamber rixy-chamber scufib-chamber viapos-chamber weepth-chamber
 ruins-of-alph ancient-tomb desert-ruins island-cave mirage-tower solaceon-ruins relic-castle relic-passage underground-ruins
 glacier-room iron-room rocky-mountain-room galar-iceberg-ruins galar-iron-ruins galar-rock-peak-ruins''')
L['mirage-tower'] = ('ruins', 'high', 'sand-buried tower')
put('sacred', 'navel-rock bell-tower embedded-tower sprout-tower sky-pillar snowpoint-temple dragonspiral-tower tower-of-mastery crown-shrine ruins-of-abundance ruins-of-conflict ruins-of-hope ruins-of-life')
put('haunted', 'pokemon-mansion pokemon-tower burned-tower mt-pyre lost-tower old-chateau celestial-tower strange-house lost-hotel hauoli-cemetery memorial-hill thrifty-megamart old-cemetery')
L['burned-tower'] = ('haunted', 'medium', 'burned ruin; also sacred')
L['hauoli-cemetery'] = ('haunted', 'high', 'outdoor cemetery')
L['memorial-hill'] = ('haunted', 'high', 'outdoor cemetery hill')
L['old-cemetery'] = ('haunted', 'high', 'outdoor cemetery')
put('ship', 'ss-anne abandoned-ship sea-mauville')
L['ss-anne'] = ('ship', 'medium', 'working ship, not a wreck')
put('industrial', 'kanto-power-plant new-mauville energy-plant')
# encounters at these are in the grass and water around the site, not inside it (Claude, 2026-12-10)
put('outdoor', 'fuego-ironworks valley-windworks cold-storage virbank-complex', 'high', 'outdoor grounds of an industrial site')
put('sewer', 'castelia-sewers kanto-underground-path')
L['kanto-underground-path'] = ('sewer', 'low', 'built underground passage, not a sewer')
put('base', 'team-rocket-hq team-aqua-hideout team-magma-hideout p2-laboratory team-flare-secret-hq aether-paradise')
L['team-magma-hideout'] = ('base', 'high', 'inside a volcano; also volcanic')
put('deep-forest', 'berry-forest pattern-bush viridian-forest ilex-forest mirage-spot-forest petalburg-woods eterna-forest lostlorn-forest pinwheel-forest santalune-forest lush-jungle forest-of-focus glimwood-tangle slumbering-weald')
put('swamp', 'great-marsh moor-of-icirrus soothing-wetlands')
put('cave', 'guidance-chamber trial-chamber', 'high', 'owner, 2026-12-10: Unova caves')
put('exclude', '''birth-island kanto-pokecenter roaming-kanto trainer-tower johto-pokemart roaming-johto sinjoh-ruins safari-zone-gate unknown-all-bugs unknown-all-poliwag unknown-all-rattata
 battle-resort crescent-isle fabled-cave faraway-island gnarled-den hoenn-battle-frontier hoenn-pokecenter mossdeep-space-center nameless-cavern pathless-plain roaming-hoenn soaring-in-the-sky southern-island trackless-forest
 distortion-world flower-paradise newmoon-island roaming-sinnoh sinnoh-hall-of-origin-1 sinnoh-pokemart sinnoh-pokemon-league spear-pillar trainers-school
 ns-castle friend-safari kalos-berry-fields roaming-kalos sea-spirits-den unknown-dungeon
 alola-berry-fields altar-of-the-moone altar-of-the-sunne poke-pelago team-rockets-castle ultra-megalopolis ultra-space ultra-space-wilds
 galar-battle-tower galar-wild-area-max-dens master-dojo max-lair roaming-crown-tundra roaming-galar-wild-area roaming-isle-of-armor''', 'high', 'event, legendary-only, building or non-place')

# area-level overrides: (location, area) -> archetype
A = {}
for loc, areas in {'mt-coronet': 'exterior-snowfall exterior-blizzard', 'mt-silver': 'outside mountainside top', 'mt-pyre': 'outside summit',
                   'mt-ember': 'summit', 'stark-mountain': 'entrance', 'ruins-of-alph': 'outside', 'mt-moon': 'mt-moon-square',
                   'dragonspiral-tower': 'outside', 'unova-victory-road': 'outside', 'kalos-victory-road': 'outside', 'giant-chasm': 'outside forest hidden-grotto',
                   'virbank-complex': 'outer', 'pinwheel-forest': 'outside rumination-field hidden-grotto-outer-area hidden-grotto-inner-area',
                   'lostlorn-forest': 'hidden-grotto', 'ten-carat-hill': 'farthest-hollow', 'mount-lanakila': 'base outside crater',
                   'vast-poni-canyon': 'outside northwest'}.items():
    for a in areas.split(): A[(loc, a)] = 'outdoor'
A[('mount-lanakila', 'cave')] = 'ice-cave'; A[('lush-jungle', 'east-cave')] = 'cave'
A[('vast-poni-canyon', 'inside')] = 'cave'; A[('stark-mountain', 'heatran-chamber')] = 'exclude'
A[('terminus-cave', 'zygardes-chamber')] = 'exclude'; A[('giant-chasm', 'forest-cave')] = 'cave'
A[('johto-route-47', 'inside-cave')] = 'cave'; A[('johto-route-47', 'cave-gate')] = 'cave'
A[('lake-acuity', 'cavern')] = 'exclude'; A[('lake-valor', 'cavern')] = 'exclude'

loc = {r['id']: r for r in R('locations.csv')}
reg = {r['id']: r['identifier'] for r in R('regions.csv')}
vers = {r['id']: r['identifier'] for r in R('versions.csv')}
area = {r['id']: r for r in R('location_areas.csv')}
meth = {r['id']: r['identifier'] for r in R('encounter_methods.csv')}
slot = {r['id']: r for r in R('encounter_slots.csv')}
mon = {r['id']: r for r in R('pokemon.csv')}
spc = {r['id']: r['identifier'] for r in R('pokemon_species.csv')}

# drop special-condition encounters (swarms, Poké Radar, GBA slot, HGSS radio): not part of the place's normal fauna
cv = {r['id']: r['identifier'] for r in R('encounter_condition_values.csv')}
SPECIAL = {'swarm-yes', 'radar-on', 'radio-hoenn', 'radio-sinnoh'} | {v for v in cv.values() if v.startswith('slot2-') and v != 'slot2-none'}
bad = {m['encounter_id'] for m in R('encounter_condition_value_map.csv') if cv[m['encounter_condition_value_id']] in SPECIAL}
SYMBOL = {'lets-go-pikachu', 'lets-go-eevee', 'sword', 'shield'}
encA = collections.defaultdict(list)
for r in R('encounters.csv'):
    if r['id'] not in bad: encA[r['location_area_id']].append(r)

rows, flags = [], []
for aid, es in encA.items():
    a = area[aid]; l = loc[a['location_id']]; ln, an = l['identifier'], a['identifier']
    rg = reg.get(l['region_id'], '?')
    if rg == 'orre': arch, conf, note = 'exclude', 'high', 'Orre: no ordinary wild encounters'
    elif ln in L: arch, conf, note = L[ln]
    else:
        arch, conf, note = 'outdoor', 'high', ''
        if re.search(r'cave|tunnel|grotto|well|tower|ruin|mine', an): conf, note = 'low', 'route/city area with a dungeon-like name'; flags.append(f'{ln} | {an}')
    if (ln, an) in A: arch, conf, note = A[(ln, an)], 'high', 'area override'
    if an.startswith('max-den'): arch, note = 'exclude', 'Max Raid den'
    if 'house' in an or 'museum' in an: arch, note = 'exclude', 'building'
    games = sorted({vers[e['version_id']] for e in es})
    methods = sorted({meth[slot[e['encounter_slot_id']]['encounter_method_id']] for e in es})
    species = sorted({spc[mon[e['pokemon_id']]['species_id']] for e in es})
    rows.append(dict(symbol_games_only='yes' if set(games) <= SYMBOL else 'no', area_id=aid, location_id=l['id'], region=rg, location=ln, area=an or '-', archetype=arch, confidence=conf, note=note,
                     games=' '.join(games), methods=' '.join(methods), n_species=len(species), species=' '.join(species)))
rows.sort(key=lambda r: (r['archetype'], r['region'], r['location'], r['area']))
with open(OUT, 'w', newline='') as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0]), delimiter='\t'); w.writeheader(); w.writerows(rows)
c = collections.Counter(r['archetype'] for r in rows)
print('areas by archetype:', dict(c))
print('locations by archetype:', dict(collections.Counter(a for a in {(r['location'], r['archetype']) for r in rows} for a in [a[1]])))
print('route/city areas with dungeon-like names (kept outdoor unless overridden):', flags)
rep = collections.defaultdict(collections.Counter); places = collections.defaultdict(set)
for r in rows:
    if r['archetype'] in ('outdoor', 'exclude', 'review'): continue
    places[r['archetype']].add(r['location'])
    for sp in set(r['species'].split()): rep[r['archetype']][sp] += 1
with open(OUT.replace('.tsv', '_report.txt'), 'w') as f:
    f.write('Dungeon archetypes from PokeAPI location areas (areas each species appears in)\n\n')
    for k in sorted(rep):
        f.write(f"{k}: {len(places[k])} places, {len(rep[k])} species\n  places: {', '.join(sorted(places[k]))}\n  top: {', '.join(f'{s} {n}' for s, n in rep[k].most_common(15))}\n\n")
    f.write('review: ' + ', '.join(sorted({r['location'] for r in rows if r['archetype'] == 'review'})) + '\n')
