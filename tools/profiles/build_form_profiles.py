"""Regional forms (Alolan, Galarian, Hisuian, Paldean) as profiles: data/profiles/forms_v1.json.

Run after build_profiles_v0.py (it copies each form's base-species profile and overrides what differs):
  python tools/profiles/build_form_profiles.py [--expansion /path/to/pokeemerald-expansion]

Rules (owner, 2026-12-14):
  - A form whose line starts with a form (Rattata-A, Sandshrew-A …) is its own family. It and the normal family form
    an exclusion group: both can live in a region, never in the same zone; the better fit per zone wins.
  - A form that exists only as a later stage (Raichu-A, Exeggutor-A, Typhlosion-H …) is a branch evolution in the
    normal family, under the existing branch rule (share follows each branch's fit).
  - Evolutions that come only from a form (Obstagoon, Perrserker, Sneasler …) join the form's family
    (build_runtime_profiles.py moves them).
Keys: a form's "dex" is its PokeAPI pokemon id (10091 …, also its sprite id); "natDex" is the national number.
Habitats: Claude's reading of Bulbapedia's Biology sections (tools/profiles/biologyWikitext), medium confidence.
Climate: inherited from the base species' organisms, except forms adapted to a different climate ("drop"):
those get no organism climate rather than a guessed organism.
"""
import argparse, copy, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_profiles_v0 import resolve_types

GEN = {"alola": 7, "galar": 8, "hisui": 8, "paldea": 9}
# pid, name, constant, natDex, region, evolvesFrom (pid or natDex), habitat, extra overrides
F = []
def form(pid, name, const, nat, region, frm=None, hab=None, **kw):
    F.append(dict(pid=pid, name=name, const=const, nat=nat, region=region, frm=frm, hab=hab, **kw))

COLD = dict(climate="drop")
# Alola
form(10091, "rattata-alola", "RATTATA_ALOLA", 19, "alola", hab={"Urban": .6, "Town": .4}, diel="nocturnal")
form(10092, "raticate-alola", "RATICATE_ALOLA", 20, "alola", 10091, {"Urban": .6, "Town": .4}, diel="nocturnal")
form(10100, "raichu-alola", "RAICHU_ALOLA", 26, "alola", 25, {"Beach": .5, "Forest": .5})
form(10101, "sandshrew-alola", "SANDSHREW_ALOLA", 27, "alola", hab={"Snowfield": .6, "Mountain": .4}, **COLD)
form(10102, "sandslash-alola", "SANDSLASH_ALOLA", 28, "alola", 10101, {"Snowfield": .6, "Mountain": .4}, **COLD)
form(10103, "vulpix-alola", "VULPIX_ALOLA", 37, "alola", hab={"Snowfield": .6, "Mountain": .4}, **COLD)
form(10104, "ninetales-alola", "NINETALES_ALOLA", 38, "alola", 10103, {"Snowfield": .6, "Mountain": .4}, **COLD)
form(10105, "diglett-alola", "DIGLETT_ALOLA", 50, "alola", hab={"Cave": .5, "Mountain": .5})
form(10106, "dugtrio-alola", "DUGTRIO_ALOLA", 51, "alola", 10105, {"Cave": .5, "Mountain": .5})
form(10107, "meowth-alola", "MEOWTH_ALOLA", 52, "alola", hab={"Urban": .6, "Town": .4})
form(10108, "persian-alola", "PERSIAN_ALOLA", 53, "alola", 10107, {"Urban": .6, "Town": .4})
form(10109, "geodude-alola", "GEODUDE_ALOLA", 74, "alola", hab={"Rocky": .4, "Cave": .3, "Mountain": .3})
form(10110, "graveler-alola", "GRAVELER_ALOLA", 75, "alola", 10109, {"Rocky": .4, "Cave": .3, "Mountain": .3})
form(10111, "golem-alola", "GOLEM_ALOLA", 76, "alola", 10110, {"Rocky": .4, "Cave": .3, "Mountain": .3})
form(10112, "grimer-alola", "GRIMER_ALOLA", 88, "alola", hab={"Urban": .6, "Town": .4})
form(10113, "muk-alola", "MUK_ALOLA", 89, "alola", 10112, {"Urban": .6, "Town": .4})
form(10114, "exeggutor-alola", "EXEGGUTOR_ALOLA", 103, "alola", 102, {"Beach": .4, "Prairie": .3, "Forest": .3})
form(10115, "marowak-alola", "MAROWAK_ALOLA", 105, "alola", 104, {"Mountain": .6, "Rocky": .4})
# Galar
form(10161, "meowth-galar", "MEOWTH_GALAR", 52, "galar", hab={"Urban": .5, "Beach": .5}, **COLD)
form(10162, "ponyta-galar", "PONYTA_GALAR", 77, "galar", hab={"Forest": 1.0})
form(10163, "rapidash-galar", "RAPIDASH_GALAR", 78, "galar", 10162, {"Forest": 1.0})
form(10164, "slowpoke-galar", "SLOWPOKE_GALAR", 79, "galar")                         # base habitat
form(10165, "slowbro-galar", "SLOWBRO_GALAR", 80, "galar", 10164)
form(10172, "slowking-galar", "SLOWKING_GALAR", 199, "galar", 10164)
form(10166, "farfetchd-galar", "FARFETCHD_GALAR", 83, "galar", hab={"Grassland": 1.0})
form(10167, "weezing-galar", "WEEZING_GALAR", 110, "galar", 109, "baseUrban")
form(10168, "mr-mime-galar", "MR_MIME_GALAR", 122, "galar", 439, {"Snowfield": .6, "Town": .4}, **COLD)
form(10173, "corsola-galar", "CORSOLA_GALAR", 222, "galar", hab={"Ocean": .4, "Beach": .3, "Rocky": .3})
form(10174, "zigzagoon-galar", "ZIGZAGOON_GALAR", 263, "galar", hab={"Prairie": .4, "Forest": .3, "Town": .3})
form(10175, "linoone-galar", "LINOONE_GALAR", 264, "galar", 10174, {"Prairie": .4, "Forest": .3, "Town": .3})
form(10176, "darumaka-galar", "DARUMAKA_GALAR", 554, "galar", hab={"Snowfield": 1.0}, **COLD)
form(10177, "darmanitan-galar-standard", "DARMANITAN_GALAR_STANDARD", 555, "galar", 10176, {"Snowfield": 1.0}, **COLD)
form(10179, "yamask-galar", "YAMASK_GALAR", 562, "galar", hab={"Ruins": .6, "Desert": .4})
form(10180, "stunfisk-galar", "STUNFISK_GALAR", 618, "galar", hab={"Swamp": .6, "Beach": .4})
# Hisui
form(10229, "growlithe-hisui", "GROWLITHE_HISUI", 58, "hisui", hab={"Mountain": .4, "Rocky": .3, "Beach": .3}, **COLD)
form(10230, "arcanine-hisui", "ARCANINE_HISUI", 59, "hisui", 10229, {"Mountain": .4, "Rocky": .3, "Beach": .3}, **COLD)
form(10231, "voltorb-hisui", "VOLTORB_HISUI", 100, "hisui", hab={"Forest": .5, "Prairie": .5})
form(10232, "electrode-hisui", "ELECTRODE_HISUI", 101, "hisui", 10231, {"Forest": .5, "Prairie": .5})
form(10233, "typhlosion-hisui", "TYPHLOSION_HISUI", 157, "hisui", 156)
form(10234, "qwilfish-hisui", "QWILFISH_HISUI", 211, "hisui", hab={"Ocean": 1.0}, **COLD)
form(10235, "sneasel-hisui", "SNEASEL_HISUI", 215, "hisui", hab={"Mountain": .5, "Rocky": .5})
form(10236, "samurott-hisui", "SAMUROTT_HISUI", 503, "hisui", 502)
form(10237, "lilligant-hisui", "LILLIGANT_HISUI", 549, "hisui", 548, {"Mountain": .5, "Snowfield": .5}, **COLD)
form(10247, "basculin-white-striped", "BASCULIN_WHITE_STRIPED", 550, "hisui", hab={"Riverside": .4, "Lake": .3, "Ocean": .3})
form(10238, "zorua-hisui", "ZORUA_HISUI", 570, "hisui", hab={"Snowfield": .4, "Mountain": .3, "Forest": .3}, **COLD)
form(10239, "zoroark-hisui", "ZOROARK_HISUI", 571, "hisui", 10238, {"Snowfield": .4, "Mountain": .3, "Forest": .3}, **COLD)
form(10240, "braviary-hisui", "BRAVIARY_HISUI", 628, "hisui", 627)
form(10241, "sliggoo-hisui", "SLIGGOO_HISUI", 705, "hisui", 704)
form(10242, "goodra-hisui", "GOODRA_HISUI", 706, "hisui", 10241)
form(10243, "avalugg-hisui", "AVALUGG_HISUI", 713, "hisui", 712, {"Mountain": .5, "Snowfield": .5}, **COLD)
form(10244, "decidueye-hisui", "DECIDUEYE_HISUI", 724, "hisui", 723, {"Forest": .4, "Mountain": .3, "Snowfield": .3}, **COLD)
# Paldea
form(10250, "tauros-paldea-combat-breed", "TAUROS_PALDEA_COMBAT", 128, "paldea", hab={"Prairie": 1.0})
form(10251, "tauros-paldea-blaze-breed", "TAUROS_PALDEA_BLAZE", 128, "paldea", hab={"Prairie": 1.0})
form(10252, "tauros-paldea-aqua-breed", "TAUROS_PALDEA_AQUA", 128, "paldea", hab={"Prairie": 1.0})
form(10253, "wooper-paldea", "WOOPER_PALDEA", 194, "paldea", hab={"Swamp": .6, "Lake": .4})

# evolutions that exist only from a form: name -> (form pid it evolves from)
FORM_ONLY_EVOS = {"perrserker": 10161, "sirfetchd": 10166, "mr-rime": 10168, "cursola": 10173, "obstagoon": 10175,
                  "runerigus": 10179, "overqwil": 10234, "sneasler": 10235, "basculegion": 10247, "clodsire": 10253}


def form_types(exp_root):
    info = Path(exp_root) / "src/data/pokemon/species_info"
    defines, out = {}, {}
    for f in sorted(info.glob("gen_*_families.h")):
        text = f.read_text(encoding="utf-8")
        for d in re.finditer(r"#define\s+(\w+)\s+([^\n\\]+)\n", text):
            defines.setdefault(d.group(1), d.group(2).strip())
        for m in re.finditer(r"\[SPECIES_(\w+)\]\s*=\s*\{(.*?)\n    \},", text, re.S):
            t = re.search(r"\.types\s*=\s*([^\n]+)", m.group(2))
            if t:
                out[m.group(1)] = resolve_types(t.group(1), defines)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--expansion", default="/home/claude/src/pe")
    a = ap.parse_args()
    src = json.loads((ROOT / "data/profiles/profiles_v0_to1025.json").read_text(encoding="utf-8"))["species"]
    by_dex = {int(k): v for k, v in src.items()}
    types = form_types(a.expansion)
    recs, pid_rec = [], {}
    for f in F:
        base = by_dex[f["nat"]]
        r = copy.deepcopy(base)
        r.update(dex=f["pid"], natDex=f["nat"], name=f["name"], constant="SPECIES_" + f["const"],
                 types=types.get(f["const"], base["types"]), form=f["region"], generation=GEN[f["region"]],
                 evolvesFrom=f["frm"], isBaby=False)
        if f["frm"] is None:                                   # basic stage of a form line: its own family
            r.update(family=f["pid"], formFamily=True, rivalFamily=base["family"], baseForm=f["pid"])
        elif f["frm"] in pid_rec:                              # later stage of a form line, or a branch off a form
            p = pid_rec[f["frm"]]
            r.update(family=p["family"], formFamily=p.get("formFamily", False), baseForm=p["baseForm"])
            if p.get("rivalFamily"):
                r["rivalFamily"] = p["rivalFamily"]
        else:                                                  # branch evolution in the normal family
            r.update(family=by_dex[f["frm"]]["family"], formFamily=False)
        hab = f["hab"]
        if hab == "baseUrban":                                 # Weezing-G: base habitat plus city air
            hab = {k: v * .6 for k, v in base["habitat"]["weights"].items()}
            hab["Urban"] = hab.get("Urban", 0) + .4
        if hab:
            r["habitat"] = dict(weights={k: round(v, 4) for k, v in hab.items()}, frlg=None, confidence="medium",
                                sources=["Bulbapedia Biology (regional form), Claude's reading 2026-12-14"], notes=[])
        else:
            r["habitat"]["sources"] = r["habitat"].get("sources", []) + ["regional form: base species' habitat"]
        if f.get("diel"):
            r["diel"] = dict(r["diel"], cls=f["diel"], clsSource="Bulbapedia Biology (regional form)")
        r["climateMode"] = f.get("climate", "inherit")
        pid_rec[f["pid"]] = r
        recs.append(r)
    out = dict(meta=dict(source="tools/profiles/build_form_profiles.py", forms=len(recs),
                         formOnlyEvolutions=FORM_ONLY_EVOS,
                         licence="CC BY-NC-SA 2.5 (habitat weights derived from Bulbapedia)"),
               species={str(r["dex"]): r for r in recs})
    p = ROOT / "data/profiles/forms_v1.json"
    p.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    fams = {r["family"] for r in recs if r.get("formFamily")}
    print(f"{p.relative_to(ROOT)}: {len(recs)} forms, {len(fams)} form families, "
          f"{sum(1 for r in recs if not r.get('formFamily'))} branches in normal families, "
          f"{sum(1 for r in recs if r['climateMode'] == 'drop')} with organism climate dropped")


if __name__ == "__main__":
    main()
