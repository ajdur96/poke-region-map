"""Pokémon profile builder, version 0 (offline). Builds data/profiles/profiles_v0.json.

Decisions this follows are in the project's wild encounters log (claude/wild-encounters-decisions.md)
and the habitat crosswalk (claude/habitat-landcover-crosswalk.md).

Usage:
  python build_profiles_v0.py --sv-wikitext DIR --pokeapi-csv DIR --expansion DIR [--max-dex 1025]
                              [--tags data/profiles/tags_v0.json] [--out data/profiles]

Inputs:
  --sv-wikitext  raw Bulbapedia wikitext of the Scarlet/Violet area pages (owner's pokeBiomeScraper.py)
  --pokeapi-csv  PokeAPI's CSV dump (github.com/PokeAPI/pokeapi, data/v2/csv)
  --expansion    a pokeemerald-expansion checkout (pinned: expansion/1.17.2)
  --tags         trophic and day/night tags read from Pokédex text (written separately; optional)

What each species gets (all Gen 1–3, #1–386, base forms; regional forms come later):
  game data       types, growth rate, egg cycles, height, weight, legendary/mythical flags (expansion = ground truth)
  habitat         weights over habitat labels (SV biomes and FRLG habitats, the crosswalk's vocabulary)
  methods         which encounter methods it fits (grass, surf, oldRod, goodRod, superRod, rockSmash)
  pioneerMature   0 = most pioneer-like, 1 = most mature-like (per evolution family, from the base form)
  diel            day/night activity, if known (canon time-of-day spawns, then Pokédex tags)
  trophic         diet role and prey (from Pokédex tags)
Each field records its source and a confidence.

Licence: habitat weights derived from Bulbapedia (CC BY-NC-SA 2.5) — credit Bulbapedia; the output file
carries the same licence. PokeAPI data is BSD-3. Game data comes from the decomp.
"""
import argparse, csv, json, math, re, sys
from collections import Counter, defaultdict
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import sv_spawns

MAX_DEX = 386

# ---------- habitat settings (decided 2026-12-01 unless marked) ----------
# Labels the crosswalk ignores (decided 2026-11-24): Volcano, Underground. Chargestone merges into Cave.
SV_IGNORE = {"Volcano", "Underground"}
SV_RENAME = {"Chargestone": "Cave"}
# SV's precision at predicting the FRLG habitat (owner's calibration on 208 Gen 1–3 species).
# Used as the weight given to SV when it and FRLG are blended (decided 2026-12-01: blend by trust).
SV_TRUST = {"Sea": .85, "Water's-edge": .64, "Urban": .56, "Forest": .50, "Rough-terrain": .44,
            "Grassland": .39, "Mountain": .32, "Cave": .20}
FRLG_NAMES = {"grassland": "Grassland", "forest": "Forest", "waters-edge": "Water's-edge", "sea": "Sea",
              "cave": "Cave", "mountain": "Mountain", "rough-terrain": "Rough-terrain", "urban": "Urban", "rare": "Rare"}
CAVE_WORDS = re.compile(r"\b(caves?|cavern|caverns|underground|tunnels?|mines?)\b", re.I)

# ---------- encounter methods ----------
POKEAPI_METHODS = {  # PokeAPI encounter_methods identifier -> our method
    "walk": "grass", "dark-grass": "grass", "grass-spots": "grass", "cave-spots": "grass", "bridge-spots": "grass",
    "yellow-flowers": "grass", "purple-flowers": "grass", "red-flowers": "grass", "rough-terrain": "grass",
    "roaming-grass": "grass", "overworld": "grass",
    "old-rod": "oldRod", "good-rod": "goodRod", "super-rod": "superRod", "super-rod-spots": "superRod",
    "feebas-tile-fishing": "superRod",
    "surf": "surf", "surf-spots": "surf", "roaming-water": "surf", "overworld-water": "surf",
    "rock-smash": "rockSmash",
}
METHODS = ["grass", "surf", "oldRod", "goodRod", "superRod", "rockSmash"]

# Trophic level k for the energy factor T^k (decided T = 0.5). Base level 0: producers, herbivores,
# detritivores (incl. rock/garbage eaters) and "energy" feeders (electricity, dreams, emotions, sunlight).
TROPHIC_LEVEL = {"producer": 0, "herbivore": 0, "detritivore": 0, "energy": 0, "parasite": 0.5,
                 "omnivore": 0.5, "mesopredator": 1, "predator": 2, "apex": 3}
# Species with no habitat from SV or FRLG, read from Pokédex text (dex -> (weights, note)).
STARTER_BASICS = {1, 4, 7, 152, 155, 158, 252, 255, 258, 387, 390, 393, 495, 498, 501, 650, 653, 656,
                  722, 725, 728, 810, 813, 816, 906, 909, 912}   # basic stages of the 27 starter lines
HABITAT_FROM_DEX = {201: ({"Ruins": 1.0}, "Unown: Pokédex links it to hieroglyphs on ancient tablets (ruins)"),
    # Gen 4+ read by Claude from PokeAPI's English Pokédex entries (2026-12-10; owner to review). Only species whose
    # entries say where they live; the rest fall back to their family, then to canon neighbours.
    564: ({"Ocean": 0.6, "Beach": 0.4}, "Tirtouga: swam in oceans, also went on land to attack prey"),
    565: ({"Ocean": 0.5, "Beach": 0.5}, "Carracosta: lives both in the ocean and on land"),
    566: ({"Forest": 1.0}, "Archen: lived in treetops, hopping from branch to branch"),
    698: ({"Snowfield": 1.0}, "Amaura: lived in a cold land; frozen in ice"),
    699: ({"Snowfield": 1.0}, "Aurorus: found frozen in a glacier; very cold body"),
    767: ({"Beach": 0.6, "Ocean": 0.4}, "Wimpod: habitat varies from beaches to seabeds"),
    768: ({"Ocean": 1.0}, "Golisopod: meditates in caves deep beneath the sea"),
    824: ({"Flower": 0.6, "Urban": 0.4}, "Blipbug: often found in gardens"),
    829: ({"Grassland": 1.0}, "Gossifleur: anchored in the ground, basks in the sun, whirls in the wind"),
    831: ({"Grassland": 1.0}, "Wooloo: herded livestock (Yamper is Galar's herding dog)"),
    835: ({"Grassland": 1.0}, "Yamper: popular herding dog"),
    852: ({"Beach": 0.6, "Ocean": 0.4}, "Clobbopus: comes onto land from the sea in search of food"),
    853: ({"Ocean": 0.6, "Beach": 0.4}, "Grapploct: emerges onto land, then returns to the sea"),
    881: ({"Beach": 1.0}, "Arctozolt: lived on prehistoric seashores"),
    883: ({"Ocean": 1.0}, "Arctovish: (same seashore line) captures prey by freezing its surroundings; breathes underwater"),
    882: ({"Ocean": 0.5, "Riverside": 0.5}, "Dracovish: can't breathe unless underwater; runs on powerful legs"),
    880: ({"Prairie": 1.0}, "Dracozolt: ate plants until it exhausted its food sources"),
    909: ({"Rocky": 1.0}, "Fuecoco: lies on warm rocks"),
    912: ({"Riverside": 1.0}, "Quaxly: swims in fast-flowing rivers"),
    913: ({"Riverside": 0.5, "Lake": 0.5}, "Quaxwell: runs through shallow waters"),
    999: ({"Ruins": 1.0}, "Gimmighoul: born in an ancient treasure chest (1,500 years)"),
    451: ({"Desert": 1.0}, "Skorupi: lives in arid lands, buried in sand"),
    452: ({"Desert": 1.0}, "Drapion: attacks people and Pokémon that cross the desert"),
    # Pokédex pass over low-confidence Gen 4+ habitats (owner approved, 2026-12-10): entries that say where it lives
    388: ({"Forest": 0.6, "Riverside": 0.4}, "Grotle: lives along water in forests"),
    389: ({"Rocky": 0.6, "Prairie": 0.4}, "Torterra: owner, 2026-12-10 — 'moving forest' is a name for its herds, which roam in search of water, so it lives in water-scarce areas (kept the inferred Rocky/Prairie)"),
    394: ({"Ocean": 0.7, "Snowfield": 0.3}, "Prinplup: searches for prey in icy seas"),
    395: ({"Ocean": 0.7, "Snowfield": 0.3}, "Empoleon: slices drifting ice and ice floes"),
    399: ({"Riverside": 0.5, "Lake": 0.3, "Forest": 0.2}, "Bidoof: nests in groups by the water; chews trees"),
    400: ({"Riverside": 0.7, "Forest": 0.3}, "Bibarel: dams streams and rivers to live in"),
    406: ({"Lake": 0.5, "Grassland": 0.5}, "Budew: lives alongside clear ponds"),
    409: ({"Forest": 1.0}, "Rampardos: tears down jungle trees while catching prey"),
    414: ({"Grassland": 0.4, "Mountain": 0.3, "Flower": 0.3}, "Mothim: flies over fields and mountains for floral honey"),
    445: ({"Mountain": 0.6, "Cave": 0.4}, "Garchomp: makes its home in volcanic mountains (Gible: geothermal caves)"),
    455: ({"Swamp": 0.7, "Forest": 0.3}, "Carnivine: binds itself to trees in marshes"),
    473: ({"Snowfield": 0.7, "Mountain": 0.3}, "Mamoswine: ice-age mammoth with tusks of ice"),
    497: ({"Forest": 0.6, "Prairie": 0.4}, "Serperior: known as the Lord of the Forest"),
    511: ({"Forest": 1.0}, "Pansage: dwells deep in the forest"),
    513: ({"Cave": 0.5, "Mountain": 0.5}, "Pansear: lives in caves in volcanoes"),
    519: ({"Urban": 0.7, "Prairie": 0.3}, "Pidove: lives in cities"),
    520: ({"Forest": 0.6, "Prairie": 0.4}, "Tranquill: lives deep in the forest"),
    526: ({"Mine": 0.5, "Cave": 0.5}, "Gigalith: found on construction sites and in mines"),
    527: ({"Cave": 0.6, "Forest": 0.4}, "Woobat: habitat is dark forests and caves"),
    539: ({"Mountain": 0.7, "Forest": 0.3}, "Sawk: secludes itself in the mountains to train"),
    556: ({"Desert": 1.0}, "Maractus: arid regions are its habitat"),
    558: ({"Desert": 0.5, "Rocky": 0.5}, "Crustle: carries slabs across arid land"),
    561: ({"Ruins": 0.6, "Desert": 0.4}, "Sigilyph: guardian of an ancient city found in the desert"),
    562: ({"Ruins": 0.7, "Desert": 0.3}, "Yamask: wanders through ruins by night"),
    563: ({"Ruins": 1.0}, "Cofagrigus: depicted in ancient tombs"),
    583: ({"Snowfield": 0.6, "Mountain": 0.4}, "Vanillish: snowy mountains are its habitat"),
    587: ({"Forest": 1.0}, "Emolga: lives on treetops, nests in tree holes"),
    597: ({"Cave": 1.0}, "Ferroseed: mossy caves are its preferred dwellings"),
    598: ({"Cave": 1.0}, "Ferrothorn: attaches itself to cave ceilings"),
    605: ({"Desert": 0.6, "Rocky": 0.4}, "Elgyem: appeared from far in the desert"),
    606: ({"Prairie": 1.0}, "Beheeyem: found drifting above wheat fields (cropland counts as Prairie)"),
    608: ({"Urban": 0.6, "Rocky": 0.4}, "Lampent: lurks in cities pretending to be a lamp"),
    612: ({"Cave": 0.5, "Mine": 0.5}, "Haxorus: nests in caves and abandoned mines"),
    615: ({"Snowfield": 0.6, "Cave": 0.4}, "Cryogonal: born in snow clouds"),
    621: ({"Cave": 0.7, "Rocky": 0.3}, "Druddigon: lives in narrow caves, still sunbathes"),
    632: ({"Mountain": 0.6, "Rocky": 0.4}, "Durant: digs nests in mountains"),
    709: ({"Forest": 0.6, "Bamboo": 0.4}, "Trevenant: controls the trees of the forest it protects"),
    729: ({"Ocean": 0.7, "Beach": 0.3}, "Brionne: dances on nights when the sea is calm"),
    738: ({"Forest": 0.6, "Rocky": 0.4}, "Vikavolt: weaves between trees shooting down birds"),
    748: ({"Ocean": 0.6, "Beach": 0.4}, "Toxapex: crawls along the ocean floor"),
    776: ({"Mountain": 0.7, "Cave": 0.3}, "Turtonator: lives in volcanoes, shelters in caves when it rains"),
    780: ({"Mountain": 1.0}, "Drampa: lives deep in mountains nearly two miles high"),
    858: ({"Forest": 1.0}, "Hatterene: the Forest Witch"),
    1018: ({"Mountain": 0.7, "Cave": 0.3}, "Archaludon: digs holes on mountains for food"),
    906: ({"Forest": 0.7, "Grassland": 0.3}, "Sprigatito: owner, 2026-12-10 — forest with some grassland (Pokédex silent; other cats don't share a habitat)"),
}

# Medium habitats whose Pokédex entries point elsewhere: blended 50/50 with the reading (owner approved, 2026-12-11)
DEX_BLENDS = {
    387: ({"Lake": 1.0}, "Turtwig: lives along lakes"),
    408: ({"Forest": 1.0}, "Cranidos: lived in jungles"),
    410: ({"Forest": 1.0}, "Shieldon: lived in primeval jungles"),
    438: ({"Desert": 0.6, "Rocky": 0.4}, "Bonsly: prefers arid places"),
    541: ({"Forest": 1.0}, "Swadloon: eats leaves in forests"),
    542: ({"Forest": 1.0}, "Leavanny: Swadloon line, forests"),
    552: ({"Desert": 1.0}, "Krokorok: desert sands"),
    553: ({"Desert": 1.0}, "Krookodile: swims through desert sands"),
    636: ({"Mountain": 1.0}, "Larvesta: base of volcanoes"),
    731: ({"Forest": 1.0}, "Pikipek: pecks holes in trees"),
    736: ({"Forest": 1.0}, "Grubbin: nests in the forest floor"),
    782: ({"Mountain": 1.0}, "Jangmo-o: tall mountains"),
    884: ({"Cave": 1.0}, "Duraludon: lives in caves"),
    885: ({"Ocean": 1.0}, "Dreepy: haunts the prehistoric seas it lived in"),
    947: ({"Desert": 1.0}, "Brambleghast: arid regions"),
    874: ({"Grassland": 1.0}, "Stonjourner: strides across grassy plains"),
    390: ({"Mountain": 0.6, "Rocky": 0.4}, "Chimchar: craggy mountains"),
    996: ({"Forest": 0.5, "Rocky": 0.5}, "Frigibax: forests and craggy areas"),
}

# Low-confidence Gen 4+ habitats whose Pokédex entries agree with them (2026-12-10)
DEX_CONFIRMS = {424: "Ambipom: lives on large trees", 450: "Hippowdon: sand", 458: "Mantyke: ocean surface",
    467: "Magmortar: volcanic craters", 525: "Boldore: explores caves", 582: "Vanillite: sleeps buried in snow",
    584: "Vanilluxe: makes snow", 592: "Frillish: ocean floor", 593: "Jellicent: seafloor", 604: "Eelektross: ocean and shore",
    694: "Helioptile: home in deserts", 695: "Heliolisk: desert culture", 755: "Morelull: dark forests",
    756: "Shiinotic: forests", 771: "Pyukumuku: shallow seas near beaches", 781: "Dhelmise: seabed",
    839: "Coalossal: mines", 844: "Sandaconda: sand", 861: "Grimmsnarl: deep within the forest",
    902: "Basculegion: Hisui's rivers", 904: "Overqwil: sea fiend"}

# Total EXP to reach level 100 per growth group (Gen 3 tables) — pioneer species level faster.
GROWTH_EXP = {"GROWTH_ERRATIC": 600000, "GROWTH_FAST": 800000, "GROWTH_MEDIUM_FAST": 1000000,
              "GROWTH_MEDIUM_SLOW": 1059860, "GROWTH_SLOW": 1250000, "GROWTH_FLUCTUATING": 1640000}


def read_csv(d, name):
    with open(Path(d) / name, encoding="utf-8") as f:
        return list(csv.DictReader(f))


# ---------- expansion species data ----------
def resolve_types(expr, defines, depth=0):
    """TYPE_* names from a .types expression, following #defines and taking the modern branch of
    `P_UPDATED_TYPES >= GEN_N ? new : old` ternaries."""
    out = []
    for tok in re.findall(r"\w+|\?|:", expr):
        if tok.startswith("TYPE_"):
            out.append(tok[5:].title())
        elif tok in defines and depth < 5:
            val = defines[tok]
            if "?" in val:
                val = val.split("?", 1)[1].split(":", 1)[0]
            out += resolve_types(val, defines, depth + 1)
    seen = []
    for t in out:
        if t not in seen:
            seen.append(t)
    return seen


def load_expansion(root):
    """Base-form species blocks: natDex -> fields. Takes the first (modern) value of P_UPDATED_* ternaries."""
    out, defines = {}, {}
    info = Path(root) / "src/data/pokemon/species_info"
    for f in sorted(info.glob("gen_*_families.h"), key=lambda q: int(re.search(r"gen_(\d+)", q.name).group(1))):
        text = f.read_text(encoding="utf-8")
        # simple #defines (the first one wins: expansion lists the modern branch of an #if first)
        for d in re.finditer(r"#define\s+(\w+)\s+([^\n\\]+)\n", text):
            defines.setdefault(d.group(1), d.group(2).strip())
        # multi-line macro bodies used as whole species blocks (e.g. UNOWN_MISC_INFO)
        macros = {mm.group(1): mm.group(2).replace("\\\n", "\n")
                  for mm in re.finditer(r"#define\s+(\w+)\([^)]*\)\s*\\\n(.*?)\n(?=\S)", text, re.S)}
        blocks = [(m.group(1), m.group(2)) for m in re.finditer(r"\[SPECIES_(\w+)\]\s*=\s*\{(.*?)\n    \},", text, re.S)]
        blocks += [(m.group(1), macros[m.group(2)]) for m in re.finditer(r"\[SPECIES_(\w+)\]\s*=\s*(\w+)\(", text) if m.group(2) in macros]
        for name, body in blocks:
            nd = re.search(r"\.natDexNum\s*=\s*NATIONAL_DEX_(\w+)", body)
            if not nd:
                continue
            def field(key):
                f = re.search(rf"\.{key}\s*=\s*([^,\n]+)", body)
                if not f:
                    return None
                v = f.group(1).strip()
                if "?" in v and ":" in v:  # P_UPDATED_X >= GEN_N ? new : old
                    v = v.split("?", 1)[1].split(":", 1)[0].strip()
                return v
            flags = {k: bool(re.search(rf"\.{k}\s*=\s*TRUE", body)) for k in
                     ["isLegendary", "isSubLegendary", "isRestrictedLegendary", "isMythical", "isUltraBeast", "isParadox",
                      "isAlolanForm", "isGalarianForm", "isHisuianForm", "isPaldeanForm", "isMegaEvolution",
                      "isGigantamax", "isPrimalReversion", "isTotem"]}
            if any(flags[k] for k in ["isAlolanForm", "isGalarianForm", "isHisuianForm", "isPaldeanForm",
                                      "isMegaEvolution", "isGigantamax", "isPrimalReversion", "isTotem"]):
                continue  # base forms only in v0
            types = re.search(r"\.types\s*=\s*([^\n]+)", body)
            types_list = resolve_types(types.group(1), defines) if types else []
            rec = dict(constant="SPECIES_" + name, natDexName=nd.group(1),
                       types=types_list,
                       growthRate=field("growthRate"), eggCycles=int(field("eggCycles") or 0),
                       heightDm=int(field("height") or 0), weightHg=int(field("weight") or 0),
                       legendary=flags["isLegendary"] or flags["isSubLegendary"] or flags["isRestrictedLegendary"],
                       mythical=flags["isMythical"], ultraBeast=flags["isUltraBeast"], paradox=flags["isParadox"])
            out.setdefault(nd.group(1), rec)  # first block for a dex number = its base form
    return out


# ---------- SV habitat profiles ----------
def sv_profiles(rows):
    """Owner's method: share of each area's biome pool, averaged over that region's pages with the biome,
    each region weighted equally. Returns dex -> Counter(biome -> share) for base (non-regional) forms."""
    pages = defaultdict(set)
    for r in rows:
        pages[(r["region"], r["biome"])].add(r["area"])
    scores = defaultdict(lambda: defaultdict(Counter))
    for r in rows:
        if r["regional"] or r["dex"] > MAX_DEX:
            continue
        scores[r["dex"]][r["region"]][r["biome"]] += r["shareOfBiomePool"] / len(pages[(r["region"], r["biome"])])
    prof = {}
    for dex, by_region in scores.items():
        c = Counter()
        for bs in by_region.values():
            tot = sum(bs.values())
            for b, v in bs.items():
                c[b] += v / tot / len(by_region)
        prof[dex] = c
    return prof


def renorm(c):
    tot = sum(v for v in c.values() if v > 0)
    return Counter({k: v / tot for k, v in c.items() if v > 0}) if tot > 0 else Counter()


def load_sv_crosswalk(path):
    cw = {}
    for r in csv.DictReader(open(path, encoding="utf-8")):
        cw[r["biome"].replace("Cave water", "Cave Water")] = {h: float(r[h]) for h in SV_TRUST}
    return cw


def predicted_frlg(profile_raw, cw):
    sc = Counter()
    for b, s in profile_raw.items():
        for h, p in cw.get(b, {}).items():
            sc[h] += s * p
    return sc.most_common(1)[0][0] if sc else None


# ---------- main ----------
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sv-wikitext", required=True)
    ap.add_argument("--pokeapi-csv", required=True)
    ap.add_argument("--expansion", required=True)
    ap.add_argument("--sv-crosswalk", default=str(Path(__file__).with_name("sv_frlg_crosswalk.csv")))
    ap.add_argument("--tags", default=str(Path(__file__).resolve().parents[2] / "data/profiles/tags_v0.json"))
    ap.add_argument("--out", default="data/profiles")
    ap.add_argument("--max-dex", type=int, default=386, help="386 = Gen 1–3 (live file); 1025 = all generations")
    a = ap.parse_args()
    global MAX_DEX
    MAX_DEX = a.max_dex
    stem = "profiles_v0" if MAX_DEX == 386 else f"profiles_v0_to{MAX_DEX}"   # all-generation runs go to their own file
    out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    report = []

    # PokeAPI
    species = {int(r["id"]): r for r in read_csv(a.pokeapi_csv, "pokemon_species.csv") if int(r["id"]) <= MAX_DEX}
    habitat_names = {r["id"]: FRLG_NAMES[r["identifier"]] for r in read_csv(a.pokeapi_csv, "pokemon_habitats.csv")}
    shape_names = {r["id"]: r["identifier"] for r in read_csv(a.pokeapi_csv, "pokemon_shapes.csv")}
    eng = next(r["id"] for r in read_csv(a.pokeapi_csv, "languages.csv") if r["iso639"] == "en")
    dex_text = defaultdict(set)
    for r in read_csv(a.pokeapi_csv, "pokemon_species_flavor_text.csv"):
        if r["language_id"] == eng and int(r["species_id"]) <= MAX_DEX:
            dex_text[int(r["species_id"])].add(" ".join(r["flavor_text"].split()))
    chain_members = defaultdict(list)
    for dex, r in species.items():
        chain_members[r["evolution_chain_id"]].append(dex)

    # canon methods and time-of-day (all games in PokeAPI)
    method_id = {r["id"]: POKEAPI_METHODS.get(r["identifier"]) for r in read_csv(a.pokeapi_csv, "encounter_methods.csv")}
    slot = {r["id"]: r for r in read_csv(a.pokeapi_csv, "encounter_slots.csv")}
    pokemon_species = {r["id"]: int(r["species_id"]) for r in read_csv(a.pokeapi_csv, "pokemon.csv")}
    cond_name = {r["id"]: r["identifier"] for r in read_csv(a.pokeapi_csv, "encounter_condition_values.csv")}
    enc_conds = defaultdict(set)
    for r in read_csv(a.pokeapi_csv, "encounter_condition_value_map.csv"):
        enc_conds[r["encounter_id"]].add(cond_name[r["encounter_condition_value_id"]])
    canon_methods = defaultdict(Counter)
    canon_time = defaultdict(Counter)   # species -> period -> rarity mass (only time-conditioned encounters)
    # Symbol/overworld encounters (Let's Go, Sword/Shield and its DLC) don't map cleanly to grass vs water
    # (e.g. Magikarp "overworld" on land), so method evidence comes from the other games only.
    skip_versions = {r["id"] for r in read_csv(a.pokeapi_csv, "versions.csv")
                     if re.match(r"(lets-go|sword|shield|the-isle-of-armor|the-crown-tundra)", r["identifier"])}
    for r in read_csv(a.pokeapi_csv, "encounters.csv"):
        sp = pokemon_species.get(r["pokemon_id"])
        if not sp or sp > MAX_DEX or r["version_id"] in skip_versions:
            continue
        s = slot[r["encounter_slot_id"]]
        m = method_id.get(s["encounter_method_id"])
        if m:
            canon_methods[sp][m] += 1
        for c in enc_conds.get(r["id"], ()):
            if c in ("time-morning", "time-day", "time-night"):
                canon_time[sp][c[5:]] += int(s["rarity"] or 0) or 1

    # expansion
    exp = load_expansion(a.expansion)
    by_name = {re.sub(r"[^a-z0-9]", "", k.lower()): v for k, v in exp.items()}

    # SV
    rows, skipped = sv_spawns.parse_folder(a.sv_wikitext)
    report.append(f"SV rows: {len(rows)} ({dict(skipped)})")
    svp = sv_profiles(rows)
    # The DLC dome ("Terarium" in sv_spawns.region_of) mixes unrelated biomes, so a species seen only there gets a
    # habitat built entirely from an artificial park. Owner, 2026-12-18: starters seen only in the dome drop their
    # SV evidence (whole line, so evolutions match) and fall through to the other sources (real-animal land cover,
    # organism_landcover.py). Every other
    # dome-only species is listed in the report for review (step d) and left as it is for now.
    regions_by_dex = defaultdict(set)
    for r in rows:
        if not r["regional"]:
            regions_by_dex[r["dex"]].add(r["region"])
    dome_only = sorted(d for d, rg in regions_by_dex.items() if rg == {"Terarium"} and d <= MAX_DEX)
    starter_lines = {d for m in chain_members.values() if STARTER_BASICS & set(m) for d in m}
    dome_dropped = [d for d in dome_only if d in starter_lines]   # whole starter lines, so evolutions match
    for d in dome_dropped:
        svp.pop(d, None)
    report.append(f"SV dome-only species (Terarium only): {len(dome_only)}: {dome_only}")
    report.append(f"  dome-only starters, SV dropped (owner, 2026-12-18): {dome_dropped}")
    cw = load_sv_crosswalk(a.sv_crosswalk)
    sv_terrain = defaultdict(Counter)
    sv_time = defaultdict(Counter)
    for r in rows:
        if r["regional"] or r["dex"] > MAX_DEX:
            continue
        for f in sv_spawns.TERRAIN_FLAGS:
            if r[f"t_{f}"]:
                sv_terrain[r["dex"]][f] += 1
        if r["timeRestricted"]:
            for t in sv_spawns.TIMES:
                sv_time[r["dex"]][t] += r[f"w_{t}"] * r["shareOfBiomePool"] / max(r["weight"], 1)

    # Prairie down-weight (decided 2026-12-01): keep only the Prairie share above the average across species.
    prairie_base = sum(p.get("Prairie", 0) for p in svp.values()) / max(len(svp), 1)
    report.append(f"Prairie baseline (average share across {len(svp)} SV species): {prairie_base:.3f}")

    tags = json.load(open(a.tags, encoding="utf-8")) if a.tags and Path(a.tags).exists() else {}
    if MAX_DEX > 386:   # later generations' tags live beside tags_v0.json, one file per generation (tags_gen4.json …)
        for f in sorted(Path(a.tags).parent.glob("tags_gen*.json")):
            tags.update({k: v for k, v in json.load(open(f, encoding="utf-8")).items() if not k.startswith("_")})

    # pioneer–mature inputs per family (from the base form)
    def base_of(dex):
        r = species[dex]
        while r["evolves_from_species_id"] and int(r["evolves_from_species_id"]) <= MAX_DEX:
            r = species[int(r["evolves_from_species_id"])]
        return int(r["id"])

    def exp_rec(dex):
        return by_name.get(re.sub(r"[^a-z0-9]", "", species[dex]["identifier"].replace("-", "")))

    bases = sorted({base_of(d) for d in species})
    feats = {}
    for b in bases:
        e = exp_rec(b)
        if e and e["heightDm"] and e["weightHg"]:
            feats[b] = [math.log(GROWTH_EXP.get(e["growthRate"], 1e6)), e["eggCycles"],
                        math.log(e["heightDm"]), math.log(e["weightHg"])]
    cols = list(zip(*feats.values()))
    mu = [sum(c) / len(c) for c in cols]
    sd = [max(1e-9, (sum((x - m) ** 2 for x in c) / len(c)) ** .5) for c, m in zip(cols, mu)]
    raw_pm = {b: sum((f[i] - mu[i]) / sd[i] for i in range(4)) / 4 for b, f in feats.items()}
    order = sorted(raw_pm, key=raw_pm.get)
    pm_rank = {b: i / max(len(order) - 1, 1) for i, b in enumerate(order)}

    profiles, issues = {}, Counter()
    for dex in sorted(species):
        sp = species[dex]
        e = exp_rec(dex)
        if not e:
            issues["no expansion record"] += 1
        frlg = habitat_names.get(sp["habitat_id"])
        texts = sorted(dex_text[dex])
        cave_second = (frlg == "Cave") or any(CAVE_WORDS.search(t) for t in texts)

        # ---- habitat ----
        hab, sources, conf, notes = Counter(), [], "medium", []
        if dex in svp:
            raw = svp[dex]
            pred = predicted_frlg(raw, cw)
            p = Counter()
            for b, s in raw.items():
                b = SV_RENAME.get(b, b)
                if b in SV_IGNORE:
                    continue
                if b == "Prairie":
                    s = max(0.0, s - prairie_base)
                p[b] += s
            if p.get("Cave") and not cave_second:   # decided 2026-12-01: SV Cave needs a second source
                notes.append(f"SV Cave share {p['Cave']:.2f} dropped (no FRLG Cave or Pokédex cave mention)")
                del p["Cave"]
            if p.get("Prairie", 0) == 0 and raw.get("Prairie") and not any(v for k, v in p.items() if k != "Prairie"):
                p["Prairie"] = raw["Prairie"]   # a pure-Prairie species keeps Prairie
            p = renorm(p)
            if p and frlg and frlg != "Rare":
                w = SV_TRUST.get(pred, .5)
                for b, s in p.items():
                    hab[b] += w * s
                hab[frlg] += 1 - w
                sources = ["SV (Bulbapedia)", "FRLG (PokeAPI)"]
                conf = "high" if pred == frlg else "medium"
                notes.append(f"blend: SV weight {w:.2f} (SV points to {pred}; FRLG says {frlg})")
            elif p:
                hab, sources, conf = p, ["SV (Bulbapedia)"], "medium"
            elif frlg and frlg != "Rare":
                hab[frlg] = 1.0; sources = ["FRLG (PokeAPI)"]
        elif frlg and frlg != "Rare":
            hab[frlg] = 1.0; sources = ["FRLG (PokeAPI)"]
        if not hab and dex in HABITAT_FROM_DEX:   # read from Pokédex text (inference chain step 2)
            hab = Counter(HABITAT_FROM_DEX[dex][0]); sources = ["Pokédex reading"]
            conf = "medium" if dex > 386 else "low"   # Gen 4+: the entry states where it lives (2026-12-10); Unown kept as built
            notes.append(HABITAT_FROM_DEX[dex][1])
        if not hab:   # inference chain step 1: inherit within the evolution family
            fam = [d for d in chain_members[sp["evolution_chain_id"]] if d != dex]
            for d in fam:
                fh = habitat_names.get(species[d]["habitat_id"])
                if fh and fh != "Rare":
                    hab[fh] += 1
            hab = renorm(hab)
            if hab:
                sources, conf = ["family (FRLG)"], "low"
            else:
                sources, conf = ["none — needs Pokédex reading"], "none"
                issues["no habitat"] += 1

        # ---- methods ----
        meth = {m: bool(canon_methods[dex][m]) for m in METHODS}
        msrc = "canon (PokeAPI)" if any(meth.values()) else None
        # canon only lists where a species was placed; SV terrain flags are used only when nothing canon exists
        if not any(meth.values()):   # 1) inherit from the family (e.g. evolved forms, gift Pokémon)
            for d in chain_members[sp["evolution_chain_id"]]:
                for m in METHODS:
                    meth[m] = meth[m] or bool(canon_methods[d][m])
            msrc = "family (canon)" if any(meth.values()) else None
        ter = sv_terrain.get(dex, {})
        if not any(meth.values()) and ter:   # 2) SV terrain flags, only when nothing canon exists
            meth["grass"] = bool(ter.get("land") or ter.get("overland") or ter.get("sky"))
            meth["surf"] = bool(ter.get("watersurface"))
            meth["superRod"] = bool(ter.get("underwater"))
            msrc = "SV terrain" if any(meth.values()) else None
        if not any(meth.values()):   # 3) last resort from habitat and type (low confidence)
            aquatic = set(hab) <= {"Sea", "Ocean", "Water's-edge", "Lake", "Riverside", "Beach", "Swamp"} and "Water" in (e["types"] if e else [])
            meth["surf" if aquatic else "grass"] = True
            msrc = "extrapolated from habitat/type (low)"
            issues["methods extrapolated"] += 1
        # ---- day/night ----
        diel, dsrc = None, None
        if dex in sv_time and sum(sv_time[dex].values()):
            st = renorm(sv_time[dex]); diel = {k: round(v, 3) for k, v in st.items()}; dsrc = "SV time weights"
        elif canon_time.get(dex):
            ct = renorm(canon_time[dex]); diel = {k: round(v, 3) for k, v in ct.items()}; dsrc = "canon time-of-day (PokeAPI)"
        t = tags.get(str(dex), {})
        diel_class, dsrc2 = (t["diel"], "Pokédex reading (+ canon times where given)") if t.get("diel") else (None, None)

        b = base_of(dex)
        profiles[dex] = dict(
            dex=dex, name=sp["identifier"], generation=int(sp["generation_id"]),
            constant=e["constant"] if e else None, types=e["types"] if e else [],
            excluded=dict(legendary=bool(e and e["legendary"]) or sp["is_legendary"] == "1",
                          mythical=bool(e and e["mythical"]) or sp["is_mythical"] == "1",
                          **({} if MAX_DEX == 386 else dict(ultraBeast=bool(e and e["ultraBeast"]),   # decided 2026-11-24
                                                            paradox=bool(e and e["paradox"])))),
            family=int(sp["evolution_chain_id"]), baseForm=b, isBaby=sp["is_baby"] == "1",
            evolvesFrom=int(sp["evolves_from_species_id"]) if sp["evolves_from_species_id"] else None,
            bodyShape=shape_names.get(sp["shape_id"]),   # PokeAPI body shape (used for encounter-method rules)
            game=dict(growthRate=e and e["growthRate"], eggCycles=e and e["eggCycles"],
                      heightM=e and e["heightDm"] / 10, weightKg=e and e["weightHg"] / 10),
            habitat=dict(weights={k: round(v, 4) for k, v in sorted(hab.items(), key=lambda kv: -kv[1])},
                         frlg=frlg, sources=sources, confidence=conf, notes=notes),
            methods=dict(**meth, source=msrc),
            pioneerMature=dict(score=round(pm_rank.get(b, .5), 3), from_base=b,
                               source="growth rate, egg cycles, log height, log weight (expansion)"),
            diel=dict(cls=diel_class, canonShares=diel, canonSource=dsrc, clsSource=dsrc2),
            trophic=dict(role=t.get("role"), level=TROPHIC_LEVEL.get(t.get("role")), preyClass=t.get("preyClass"),
                         prey=t.get("prey", []), generalist=("any" in t.get("prey", []) or len(t.get("prey", [])) >= 3),
                         confidence=t.get("confidence"), reason=t.get("reason"),
                         source="Pokédex reading (Claude, 2026-12-01)" if t.get("role") else None),
        )

    # Gen 4+ only (all-generation runs): a species with no habitat of its own inherits the mean habitat of its
    # evolution family members that have one, from any source (inference chain step 1). Gen 1–3 is left as built.
    for dex, pr in profiles.items():
        if dex <= 386 or pr["habitat"]["weights"]:
            continue
        fam = [profiles[d] for d in chain_members[species[dex]["evolution_chain_id"]] if d != dex and d in profiles
               and profiles[d]["habitat"]["weights"] and "family" not in " ".join(profiles[d]["habitat"]["sources"])]
        if fam:
            h = Counter()
            for q in fam:
                for k, v in q["habitat"]["weights"].items():
                    h[k] += v / len(fam)
            pr["habitat"].update(weights={k: round(v, 4) for k, v in sorted(renorm(h).items(), key=lambda kv: -kv[1])},
                                 sources=["family (any source)"], confidence="low")
            issues["no habitat"] -= 1
            issues["habitat from family (Gen 4+)"] += 1

    # Gen 4+ only: canon neighbours (decided inference chain, step 3; owner approved 2026-12-10). A species still
    # without habitat takes the mean habitat of the species it shares canon encounter areas with, by method group
    # (land = grass/Rock Smash, water = surf/rods), counting only neighbours whose habitat is their own (SV, FRLG,
    # Pokédex), not inferred. Its family's encounter records count when it has none. Swarm, Poké Radar, GBA-slot and
    # radio encounters, and Let's Go / Sword-Shield, are left out (as for encounter methods). Labels under 5% dropped.
    if MAX_DEX > 386:
        quirk = {"swarm-yes", "radar-on", "radio-hoenn", "radio-sinnoh"} | {c for c in cond_name.values() if c.startswith("slot2-")}
        # second round (owner, 2026-12-10): Sword/Shield (and its DLC) records count for habitat only, for species
        # still without habitat — their wandering encounters don't separate grass from water well enough for methods
        swsh = {r["id"] for r in read_csv(a.pokeapi_csv, "versions.csv")
                if re.match(r"(sword|shield|the-isle-of-armor|the-crown-tundra)", r["identifier"])}
        enc_rows = read_csv(a.pokeapi_csv, "encounters.csv")
        own = lambda q: q["habitat"]["weights"] and not any(("family" in x or "neighbour" in x) for x in q["habitat"]["sources"])
        filled = {}
        for rnd, label in ((0, "canon neighbours (PokeAPI)"), (1, "canon neighbours, Sword/Shield (PokeAPI)")):
          area_sp = defaultdict(lambda: defaultdict(set))      # area -> group -> species
          sp_areas = defaultdict(set)                          # species -> {(area, group)}
          for r in enc_rows:
            sp_ = pokemon_species.get(r["pokemon_id"])
            m = method_id.get(slot[r["encounter_slot_id"]]["encounter_method_id"])
            ok_ver = r["version_id"] not in skip_versions or (rnd == 1 and r["version_id"] in swsh)
            if not sp_ or sp_ > MAX_DEX or not m or not ok_ver or enc_conds.get(r["id"], set()) & quirk:
                continue
            g = "land" if m in ("grass", "rockSmash") else "water"
            area_sp[r["location_area_id"]][g].add(sp_)
            sp_areas[sp_].add((r["location_area_id"], g))
          for dex, pr in profiles.items():
              if dex <= 386 or pr["habitat"]["weights"] or any(pr["excluded"].values()) or dex in filled:
                  continue
              keys = sp_areas.get(dex) or {k for d in chain_members[species[dex]["evolution_chain_id"]] for k in sp_areas.get(d, ())}
              h, n = Counter(), 0
              for area, g in keys:
                  nb = [profiles[d] for d in area_sp[area][g] if d in profiles and d not in chain_members[species[dex]["evolution_chain_id"]] and own(profiles[d])]
                  if not nb:
                      continue
                  n += 1
                  for q in nb:
                      for k, v in q["habitat"]["weights"].items():
                          h[k] += v / len(nb)
              if n:
                  h = renorm(Counter({k: v for k, v in renorm(h).items() if v >= 0.05}))
                  filled[dex] = (h, n, label)
        for dex, (h, n, label) in filled.items():
            profiles[dex]["habitat"].update(weights={k: round(v, 4) for k, v in sorted(h.items(), key=lambda kv: -kv[1])},
                                            sources=[label], confidence="low")
            profiles[dex]["habitat"]["notes"].append(f"mean habitat of co-occurring species in {n} canon area/method groups")
            issues["no habitat"] -= 1
            issues["habitat from canon neighbours (Gen 4+)"] += 1
        # family members still without habitat inherit from a neighbour-filled relative
        for dex, pr in profiles.items():
            if dex <= 386 or pr["habitat"]["weights"] or any(pr["excluded"].values()):
                continue
            rel = [profiles[d] for d in chain_members[species[dex]["evolution_chain_id"]] if d in filled]
            if rel:
                h = Counter()
                for q in rel:
                    for k, v in q["habitat"]["weights"].items():
                        h[k] += v / len(rel)
                pr["habitat"].update(weights={k: round(v, 4) for k, v in sorted(renorm(h).items(), key=lambda kv: -kv[1])},
                                     sources=["family (canon neighbours)"], confidence="low")
                issues["no habitat"] -= 1
                issues["habitat from family (Gen 4+)"] += 1

    # Pokédex readings that contradict a medium (Scarlet/Violet) habitat are blended in half and half (owner, 2026-12-11)
    for dex, (rd, note) in DEX_BLENDS.items():
        pr = profiles.get(dex)
        if not pr or MAX_DEX <= 386 or not pr["habitat"]["weights"]:
            continue
        w = pr["habitat"]["weights"]
        b = {k: 0.5 * w.get(k, 0) + 0.5 * rd.get(k, 0) for k in set(w) | set(rd)}
        pr["habitat"]["weights"] = {k: round(v, 4) for k, v in sorted(b.items(), key=lambda kv: -kv[1]) if v > 0}
        pr["habitat"]["sources"] = pr["habitat"]["sources"] + ["Pokédex reading (blended half)"]
        pr["habitat"]["notes"].append(note)

    # Pokédex agrees with an inferred (low) habitat: raised to medium (owner approved, 2026-12-10)
    for dex in DEX_CONFIRMS:
        pr = profiles.get(dex)
        if pr and MAX_DEX > 386 and pr["habitat"]["confidence"] == "low":
            pr["habitat"]["confidence"] = "medium"
            pr["habitat"]["sources"] = pr["habitat"]["sources"] + ["Pokédex agrees"]
            pr["habitat"]["notes"].append(DEX_CONFIRMS[dex])

    # Real-animal land cover for low-confidence basic stages (owner, 2026-12-14): blended half and half with the
    # current habitat, raised to medium. Family members that only inherited the low habitat get the same blend.
    lc_path = Path(__file__).resolve().parents[2] / "data/profiles/organism_landcover_v1.json"
    if lc_path.exists() and MAX_DEX > 386:
        lc = json.loads(lc_path.read_text(encoding="utf-8"))["species"]
        for dex_s, rec in lc.items():
            base = profiles.get(int(dex_s))
            if not base or base["habitat"]["confidence"] not in ("low", "none") or not rec["habitat"]:
                continue
            for pr in profiles.values():
                if pr["family"] != base["family"] or pr["habitat"]["confidence"] not in ("low", "none"):
                    continue
                if pr is not base and not any(s.startswith(("family", "none")) for s in pr["habitat"]["sources"]):
                    continue
                w, rd = pr["habitat"]["weights"], rec["habitat"]
                # no habitat at all (e.g. a dome-only starter after its SV rows were dropped): the land cover alone
                b = dict(rd) if not w else {k: 0.5 * w.get(k, 0) + 0.5 * rd.get(k, 0) for k in set(w) | set(rd)}
                pr["habitat"]["weights"] = {k: round(v, 4) for k, v in sorted(b.items(), key=lambda kv: -kv[1]) if v > 0}
                pr["habitat"]["sources"] = pr["habitat"]["sources"] + ["real-animal land cover (" + ("alone" if not w else "blended half") + ")"]
                pr["habitat"]["confidence"] = "medium"
                issues["habitat blended with real-animal land cover"] += 1

    # Bulbapedia Biology sections for low-confidence basic stages without an animal origin (owner, 2026-12-14). Read by
    # Claude: where the section says where it lives, that replaces the inferred habitat (as the Pokédex pass did);
    # where it agrees, confidence goes up. Raised to medium; family members that only inherited the habitat follow.
    BIOLOGY_READINGS = {
        442: ({"Ruins": 0.6, "Cave": 0.4}, "Spiritomb: sealed in Odd Keystones in the Underground; shrine at the Shrouded Ruins"),
        554: ({"Desert": 1.0}, "Darumaka: prefers to live in a desert environment"),
        568: ({"Urban": 1.0}, "Trubbish: prefers unsanitary places such as garbage dumps"),
        599: ({"Cave": 1.0}, "Klink: generally found in caves (first recorded in Chargestone Cave)"),
        679: ({"Grassland": 1.0}, "Honedge: typically resides in grassy plains"),
    }
    BIOLOGY_CONFIRMS = {201: "Unown: usually in ruins, stuck to walls like engravings",
                        524: "Roggenrola: born deep underground, found in fissures of exposed rock"}
    if MAX_DEX > 386:
        for dex, val in list(BIOLOGY_READINGS.items()) + [(d, None) for d in BIOLOGY_CONFIRMS]:
            base = profiles.get(dex)
            if not base or base["habitat"]["confidence"] != "low":
                continue
            for pr in profiles.values():
                if pr["family"] != base["family"] or pr["habitat"]["confidence"] != "low":
                    continue
                if pr is not base and not any(s.startswith("family") for s in pr["habitat"]["sources"]):
                    continue
                if val:
                    pr["habitat"]["weights"] = dict(val[0])
                    pr["habitat"]["sources"] = ["Bulbapedia Biology reading"]
                    pr["habitat"]["notes"].append(val[1])
                else:
                    pr["habitat"]["sources"] = pr["habitat"]["sources"] + ["Bulbapedia Biology agrees"]
                    pr["habitat"]["notes"].append(BIOLOGY_CONFIRMS[dex])
                pr["habitat"]["confidence"] = "medium"
                issues["habitat from Bulbapedia Biology"] += 1

    # Food-chain level from diet (owner, 2026-12-12: options 6 + 3; numbers approved 2026-12-13).
    #   6: level follows what is eaten, not how it is obtained: a detritivore with animal prey (a carrion eater) ranks
    #      like the smallest hunter of that prey (1). Rock, garbage and plant-litter eaters stay 0.
    #   3: for birds and mammals, EltonTraits diet shares of the real organisms give a diet-weighted level:
    #      animal share x hunting level (the tag's level when it hunts, else 1).
    #   Weight of the real animal (owner, 2026-12-13: options 4 + 5): its evidence (confidence sum, capped at 1) times a
    #      cap set by how sure the Pokédex tag is (high 0.2, medium 0.35, low 0.5; Claude's placeholders, the owner
    #      found 0.75 too high), and x0.25 when the two clash (diet level more than 1 away from the tag's level), so a
    #      deliberate call such as an apex bear stands.
    #   Levels the owner set by role are kept: producer, energy, parasite, and detritivores without animal prey.
    DIET_WEIGHT_CAP = {"high": 0.2, "medium": 0.35, "low": 0.5}
    DIET_CLASH_GAP, DIET_CLASH_FACTOR = 1.0, 0.25
    root = Path(__file__).resolve().parents[2]
    o_path, d_path = root / "data/profiles/origins_v1.json", root / "data/profiles/diet_elton_v1.json"
    if o_path.exists() and d_path.exists():
        origins = {s["dex"]: s["origins"] for s in json.loads(o_path.read_text(encoding="utf-8"))["species"]}
        diet = json.loads(d_path.read_text(encoding="utf-8"))["taxa"]
        for dex, pr in profiles.items():
            tr = pr["trophic"]; role = tr["role"]
            if not role:
                continue
            k_tag = TROPHIC_LEVEL[role]
            carrion = role == "detritivore" and bool(tr["prey"])
            k_food = 1 if carrion else k_tag
            detail = dict(tagLevel=k_tag, foodLevel=k_food)
            level = k_food
            if role in ("herbivore", "omnivore", "mesopredator", "predator", "apex") or carrion:
                hits = [(o["confidence"], diet[o["taxon"]]) for o in origins.get(dex, []) if o["taxon"] in diet]
                if hits:
                    c = sum(h[0] for h in hits)
                    animal = sum(h[0] * h[1]["animalShare"] for h in hits) / c
                    k_hunt = k_food if k_food >= 1 else 1
                    k_elton = animal * k_hunt
                    cap = DIET_WEIGHT_CAP.get(tr.get("confidence"), 0.35)
                    clash = abs(k_elton - k_food) > DIET_CLASH_GAP
                    w = cap * min(1.0, c) * (DIET_CLASH_FACTOR if clash else 1.0)
                    detail.update(weightCap=cap, clash=clash)
                    level = w * k_elton + (1 - w) * k_food
                    detail.update(eltonAnimalShare=round(animal, 3), eltonLevel=round(k_elton, 3), eltonWeight=round(w, 3),
                                  organisms=[o["taxon"] for o in origins.get(dex, []) if o["taxon"] in diet])
            detail["approved"] = "owner, 2026-12-13"
            tr["level"] = round(level, 2)              # approved 2026-12-13; the tag's own level stays in levelDetail
            tr["levelDetail"] = detail

    roster = "Gen 1–3 base forms (#1–386)" if MAX_DEX == 386 else f"base forms #1–{MAX_DEX}"
    meta = dict(version="profiles-v0", roster=roster,
                licence="Habitat weights derived from Bulbapedia (CC BY-NC-SA 2.5; credit Bulbapedia). "
                        "This file is shared under CC BY-NC-SA 2.5. PokeAPI data BSD-3; game data from pokeemerald-expansion.",
                engine="pokeemerald-expansion expansion/1.17.2", prairieBaseline=round(prairie_base, 4),
                svTrust=SV_TRUST)
    (out / f"{stem}.json").write_text(json.dumps(dict(meta=meta, species=profiles), indent=1, ensure_ascii=False),
                                          encoding="utf-8")
    # report
    n = len(profiles)
    conf = Counter(p["habitat"]["confidence"] for p in profiles.values())
    srcs = Counter(" + ".join(p["habitat"]["sources"]) for p in profiles.values())
    report += [f"Species: {n}", f"Habitat confidence: {dict(conf)}", f"Habitat sources: {dict(srcs)}",
               f"SV Cave shares dropped (no second source): {sum(any('Cave share' in x for x in p['habitat']['notes']) for p in profiles.values())}",
               f"Methods: " + ", ".join(f"{m} {sum(p['methods'][m] for p in profiles.values())}" for m in METHODS),
               f"Day/night from canon: {sum(1 for p in profiles.values() if p['diel']['canonShares'])}",
               f"Tags read: {sum(1 for p in profiles.values() if p['trophic']['role'])}",
               f"Excluded (legendary/mythical): {sum(1 for p in profiles.values() if any(p['excluded'].values()))}",
               f"Issues: {dict(issues)}"]
    (out / f"{stem}_report.txt").write_text("\n".join(report) + "\n", encoding="utf-8")
    print("\n".join(report))


if __name__ == "__main__":
    main()
