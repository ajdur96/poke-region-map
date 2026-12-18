"""Slim the Pokémon profiles into a browser bundle: encounters/profilesData.js (window.PokemonProfiles).

Keeps only what the encounter generator reads. Run after build_profiles_v0.py:
  python tools/profiles/build_runtime_profiles.py
Licence of the output: CC BY-NC-SA 2.5 (habitat weights derived from Bulbapedia); see data/profiles/README.md.
"""
import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
import argparse as _ap
_args = _ap.ArgumentParser(); _args.add_argument("--max-dex", type=int, default=1025,
    help="last national dex number in the Forge (386 = Gen 1–3 from profiles_v0.json; more reads profiles_v0_to1025.json)")
MAX_DEX = _args.parse_args().max_dex
if MAX_DEX <= 386:
    src = json.loads((ROOT / "data/profiles/profiles_v0.json").read_text(encoding="utf-8"))
else:                                         # Gen 4 added to the Forge (owner, 2026-12-11)
    src = json.loads((ROOT / "data/profiles/profiles_v0_to1025.json").read_text(encoding="utf-8"))
    sp = src["species"]
    src["species"] = {k: v for k, v in (sp.items() if isinstance(sp, dict) else ((str(x["dex"]), x) for x in sp)) if v["dex"] <= MAX_DEX}
    src["meta"] = dict(src["meta"], roster=f"base forms #1–{MAX_DEX}")

# Climate niche (profiles v1): GBIF organisms × WorldClim 2.1, from tools/profiles/gbif_niche.py.
# Per species: heat = annual mean temperature (°C), moist = annual precipitation (mm), each as 10/25/50/75/90th
# percentiles; ev = origin evidence (sum of confidence weights). Clash flags compare the organism's climate
# with the climate the Pokémon's own game habitat implies (thresholds are Claude's judgment, to calibrate).
QS = ("p10", "p25", "p50", "p75", "p90")
niche_path = ROOT / "data/profiles/gbif_niche_v1.json"
niche = {}
# Köppen shares of each Pokémon's real organisms' GBIF sightings (same file; Rubel et al. 2017, the zones' map).
# Used by the Safari Zone to find climates that are rare in a region. Classes under 2% are dropped.
koppen = {}
if niche_path.exists():
    for sp in json.loads(niche_path.read_text(encoding="utf-8"))["species"]:
        if sp.get("koppen"):
            koppen[sp["dex"]] = {k: round(v, 2) for k, v in sp["koppen"].items() if v >= 0.02}
        c = sp.get("climate") or {}
        if "annualMeanTempC" in c and "annualPrecipMm" in c:
            niche[sp["dex"]] = dict(heat=[c["annualMeanTempC"][q] for q in QS],
                                    moist=[c["annualPrecipMm"][q] for q in QS], ev=sp["evidence"])


# Habitat overrides (owner decisions; each logged in docs/decisions/encounters.md). Replace the built weights.
HABITAT_OVERRIDES = {
    "snorunt": {"Snowfield": 0.6, "Mountain": 0.3, "Cave": 0.1},   # owner 2026-12-18: snow Pokémon; FRLG Cave had outweighed SV Mountain
}
CLASH_OVERRIDES = {"fearow": []}   # owner, 2026-12-10: rough terrain alone isn't a dry-habitat clash for Fearow


def clash_flags(hab, cl):
    w = lambda k: hab.get(k, 0)
    t10, t50, r50 = cl["heat"][0], cl["heat"][2], cl["moist"][2]
    dry = w("Desert") + w("Wasteland") + 0.5 * w("Rough-terrain")
    heat = ((w("Snowfield") >= 0.3 and t50 > 15)                              # snowy habitat, warm organism
            or (w("Snowfield") < 0.1 and w("Mountain") < 0.3 and t50 < 3)      # cold organism, no cold habitat
            or (w("Mountain") >= 0.5 and t10 >= 14))                           # mountain habitat, tropical-lowland organism
    moist = (dry >= 0.4 and r50 > 800) or (w("Swamp") >= 0.3 and r50 < 300)    # dry habitat/wet organism, swamp/dry
    return [a for a, on in (("heat", heat), ("moist", moist)) if on]


# Evolution levels (levels decision, 2026-12-08): from pokeemerald-expansion's species data (ground truth); evolutions
# that are not by level use the decided virtual thresholds by EXP growth group (Fast 25 … Slow 37), never earlier
# than 5 levels after the stage before.
import re
BABY_LEVEL = 12
VIRTUAL = {"GROWTH_FAST": 25, "GROWTH_MEDIUM_FAST": 30, "GROWTH_ERRATIC": 30, "GROWTH_MEDIUM_SLOW": 33,
           "GROWTH_FLUCTUATING": 35, "GROWTH_SLOW": 37}
EXP = Path(os.environ.get("EXPANSION", "/home/claude/src/pe"))
evo_to = {}                                   # SPECIES_CHILD -> (method, level or None)
evo_cond = {}                                 # SPECIES_CHILD -> branch conditions
for f in sorted((EXP / "src/data/pokemon/species_info").glob("gen_*_families.h")):
    cur = None
    for line in f.read_text(encoding="utf-8").splitlines():
        m = re.match(r"\s*\[(SPECIES_[A-Z0-9_]+)\]\s*=", line)
        if m:
            cur = m.group(1)
        for meth, arg, child, rest in re.findall(r"\{(EVO_[A-Z_]+),\s*([^,]+),\s*(SPECIES_[A-Z0-9_]+)(.*?)(?=\{EVO_|$)", line):
            lvl = int(arg) if meth == "EVO_LEVEL" and arg.strip().isdigit() else None
            if child not in evo_to or (lvl and not evo_to[child][1]):
                evo_to[child] = (meth, lvl)
            # branch conditions (owner, 2026-12-11): time of day, or traits of the individual (gender, personality,
            # stats, nature); a child with any route free of a time condition can evolve at any time
            t = None
            if "IF_NOT_TIME, TIME_NIGHT" in rest: t = ["Morning", "Day", "Evening"]
            elif "IF_TIME, TIME_NIGHT" in rest: t = ["Night"]
            elif "IF_TIME, TIME_EVENING" in rest: t = ["Evening"]
            elif "IF_TIME, TIME_DAY" in rest: t = ["Morning", "Day"]
            c = evo_cond.setdefault(child, {"times": set(), "anyTime": False, "individual": False})
            if t: c["times"].update(t)
            else: c["anyTime"] = True
            if re.search(r"IF_GENDER|IF_PID_|IF_ATK_|NATURE", rest): c["individual"] = True

# Evolutions that only come from a regional form (owner, 2026-12-13): left out until regional forms join the roster,
# so a Hoenn Zigzagoon never evolves into Obstagoon.
# Regional forms (owner, 2026-12-14): data/profiles/forms_v1.json from build_form_profiles.py. A form's "dex" is its
# PokeAPI id (10091 …, also its sprite); natDex is the national number. Evolutions that come only from a form
# (Obstagoon, Perrserker, Sneasler …) move into the form's family.
forms, FORM_ONLY = {}, {}
fp = ROOT / "data/profiles/forms_v1.json"
if MAX_DEX > 386 and fp.exists():
    fj = json.loads(fp.read_text(encoding="utf-8"))
    forms, FORM_ONLY = fj["species"], fj["meta"]["formOnlyEvolutions"]
    src["species"] = dict(src["species"], **forms)
    for k, p in list(src["species"].items()):
        if p["name"] in FORM_ONLY:
            f = forms[str(FORM_ONLY[p["name"]])]
            # a form adapted to another climate passes that on: its evolution's own organisms are not used either
            src["species"][k] = dict(p, family=f["family"], evolvesFrom=f["dex"], formFamily=f.get("formFamily", False),
                                     climateMode=f.get("climateMode", "inherit"),
                                     **({"rivalFamily": f["rivalFamily"]} if f.get("rivalFamily") else {}))
# sea temperature (gbif_niche.py --sst): marine organisms' annual mean sea surface temperature, for surf/fish tables
sea_t = {}
if niche_path.exists():
    for sp in json.loads(niche_path.read_text(encoding="utf-8"))["species"]:
        s = sp.get("seaTempC")
        if s:
            sea_t[sp["dex"]] = dict(q=[s[q] for q in QS], ev=sp.get("seaEvidence") or sp["evidence"])
out = []
for k, p in sorted(src["species"].items(), key=lambda kv: int(kv[0])):
    t, d = p["trophic"], p["diel"]
    nat = p.get("natDex", p["dex"])
    inherit = p.get("climateMode", "inherit") != "drop"
    out.append(dict(
        dex=p["dex"], name=p["name"], constant=p["constant"], types=p["types"],
        family=p["family"], evolvesFrom=p["evolvesFrom"], baby=p["isBaby"], shape=p.get("bodyShape"),
        excluded=any(p["excluded"].values()),
        habitat=HABITAT_OVERRIDES.get(p["name"], p["habitat"]["weights"]),
        habitatConfidence="owner" if p["name"] in HABITAT_OVERRIDES else p["habitat"]["confidence"],
        methods={m: v for m, v in p["methods"].items() if m != "source" and v},
        pm=p["pioneerMature"]["score"],
        diel=d["cls"], dielShares=d["canonShares"],
        role=t["role"], level=t["level"], preyClass=t["preyClass"], prey=t["prey"],
    ))
    if p.get("form"):
        out[-1].update(natDex=nat, form=p["form"], gen=p["generation"])
    if p.get("rivalFamily"):
        out[-1]["rivalFamily"] = p["rivalFamily"]
    if p.get("evolvesFrom"):
        meth, lvl = evo_to.get(p["constant"], (None, None))
        out[-1]["evo"] = dict(level=lvl, method=meth, virtual=lvl is None, growth=p.get("growthRate"))
        c = evo_cond.get(p["constant"])
        if c and c["times"] and not c["anyTime"]:
            out[-1]["evo"]["times"] = sorted(c["times"], key=["Morning", "Day", "Evening", "Night"].index)
        if c and c["individual"]:
            out[-1]["evo"]["individual"] = True
    if nat in niche and inherit:
        cl = niche[nat]
        out[-1]["climate"] = dict(cl, clash=CLASH_OVERRIDES.get(p["name"], clash_flags(HABITAT_OVERRIDES.get(p["name"], p["habitat"]["weights"]), cl)))
    if koppen.get(nat) and inherit:
        out[-1]["koppen"] = koppen[nat]
    if nat in sea_t and inherit:
        out[-1]["seaTemp"] = sea_t[nat]
# resolve virtual levels in dex order (a pre-evolution always has a lower dex number in Gen 1–3 except babies, handled by evolvesFrom)
by_dex = {o["dex"]: o for o in out}
def evo_level(o, seen=()):
    e = o.get("evo")
    if not e:
        return 0
    if e["level"]:
        return e["level"]
    prev = by_dex.get(o["evolvesFrom"])
    if prev and prev.get("baby"):
        e["virtual"] = True
        return BABY_LEVEL                     # babies grow up at Lv 12 (owner, 2026-12-10)
    base = evo_level(prev) if prev and prev["dex"] not in seen else 0
    return max(VIRTUAL.get(e.get("growth"), 30), base + 5)
for o in out:
    if o.get("evo"):
        o["evo"]["level"] = evo_level(o, (o["dex"],))
        o["evo"].pop("growth", None)
meta = dict(src["meta"], built_from="data/profiles/profiles_v0.json" if MAX_DEX <= 386 else "data/profiles/profiles_v0_to1025.json",
            climate_from="data/profiles/gbif_niche_v1.json (GBIF occurrences × WorldClim 2.1; summaries only)" if niche else None)
js = ("// Generated by tools/profiles/build_runtime_profiles.py — do not edit by hand.\n"
      f"// Pokémon profiles v0 (#1–{MAX_DEX}). Licence: CC BY-NC-SA 2.5 (habitat weights derived from Bulbapedia).\n"
      "(function(root){ const data = " + json.dumps(dict(meta=meta, species=out), ensure_ascii=False, separators=(",", ":")) +
      ";\nif (typeof module !== 'undefined' && module.exports) module.exports = data; else root.PokemonProfiles = data;\n"
      "})(typeof self !== 'undefined' ? self : this);\n")
(ROOT / "encounters/profilesData.js").write_text(js, encoding="utf-8")
print(f"encounters/profilesData.js: {len(out)} species, {len(js)//1024} KB")
