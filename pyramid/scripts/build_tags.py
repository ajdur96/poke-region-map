"""Build data/tags.json from the trophic tags review workbook.

Reads data/source/trophic-tags-review.xlsx (sheet "Tags"). Where a reviewer
filled in a "Your role", "Your eats" or "Your day/night" cell, that value
replaces the original tag. Run from the repo root:

    python scripts/build_tags.py           # skips if data/tags.json exists
    python scripts/build_tags.py --force   # rebuilds anyway
"""
import json
import os
import re
import sys
from pathlib import Path

import openpyxl

repoRoot = Path(__file__).resolve().parent.parent
workbookPath = repoRoot / "data" / "source" / "trophic-tags-review.xlsx"
outputPath = repoRoot / "data" / "tags.json"

roleLevels = {
    "producer": 0, "herbivore": 0, "detritivore": 0, "energy": 0,
    "parasite": 0.5, "omnivore": 0.5,
    "mesopredator": 1, "predator": 2, "apex": 3,
}
habitatPattern = re.compile(r"([A-Za-z' -]+?) (\d+)%")



# Types: the review sheet leaves placeholders (e.g. "Ralts_Family_Type2") or blanks where a family's type changed with the
# Fairy type. Those fall back to the Forge's own profiles (encounters/profilesData.js), which carry the modern types that
# pokeemerald-expansion uses.
_profileTypes = None
def typesFor(dex, sheetTypes):
    global _profileTypes
    if sheetTypes and "_" not in str(sheetTypes):
        return sheetTypes
    if _profileTypes is None:
        import json as _json, re as _re
        here = os.path.dirname(os.path.abspath(__file__))
        src = open(os.path.join(here, "..", "..", "encounters", "profilesData.js"), encoding="utf-8").read()
        _profileTypes = {}
        for m in _re.finditer(r'"dex":(\d+),[^{}]*?"types":(\[[^\]]*\])', src):
            _profileTypes[int(m.group(1))] = "/".join(_json.loads(m.group(2)))
    return _profileTypes.get(int(dex), sheetTypes)

def cleanText(value):
    return None if value is None or str(value).strip() == "" else str(value).strip()


def splitEats(value):
    text = cleanText(value)
    if text is None or text == "-":
        return []
    return [part.strip() for part in text.split(",") if part.strip()]


def buildTags():
    if outputPath.exists() and "--force" not in sys.argv:
        print(f"{outputPath} already exists; pass --force to rebuild.")
        return

    sheet = openpyxl.load_workbook(workbookPath, data_only=True)["Tags"]
    header = [cell.value for cell in next(sheet.iter_rows(min_row=1, max_row=1))]
    col = {name: index for index, name in enumerate(header)}

    tags = []
    overrideCount = 0
    for row in sheet.iter_rows(min_row=2, values_only=True):
        if row[col["Dex"]] is None:
            continue
        role = cleanText(row[col["Your role"]]) or row[col["Role"]]
        eatsCell = row[col["Your eats"]] if cleanText(row[col["Your eats"]]) else row[col["Eats"]]
        dayNight = cleanText(row[col["Your day/night"]]) or row[col["Day/night"]]
        if any(cleanText(row[col[name]]) for name in ("Your role", "Your eats", "Your day/night")):
            overrideCount += 1
        if role not in roleLevels:
            print(f"Unknown role '{role}' for {row[col['Pokémon']]}; skipped.")
            continue
        labels = [[match[0].strip(), int(match[1]) / 100]
                  for match in habitatPattern.findall(row[col["Top habitat labels"]] or "")]
        tags.append({
            "d": row[col["Dex"]],
            "n": row[col["Pokémon"]],
            "t": typesFor(row[col["Dex"]], row[col["Types"]]),
            "role": role,
            "k": roleLevels[role],
            "as": row[col["Eaten as"]],
            "eats": splitEats(eatsCell),
            "dn": dayNight,
            "conf": row[col["Confidence"]],
            "labs": labels,
        })

    # Gen 4+ (and every family id): from the all-generation profiles, whose tags come from data/profiles/tags_gen*.json
    profiles = json.loads((repoRoot.parent / "data" / "profiles" / "profiles_v0_to1025.json").read_text(encoding="utf-8"))
    species = profiles["species"] if isinstance(profiles, dict) and "species" in profiles else profiles
    species = species if isinstance(species, list) else list(species.values())
    # regional forms (2026-12-14): dex = PokeAPI form id; evolutions that come only from a form join its family
    formsPath = repoRoot.parent / "data" / "profiles" / "forms_v1.json"
    if formsPath.exists():
        fj = json.loads(formsPath.read_text(encoding="utf-8"))
        species = species + list(fj["species"].values())
        fam = {f["dex"]: f["family"] for f in fj["species"].values()}
        for s in species:
            if s["name"] in fj["meta"]["formOnlyEvolutions"]:
                s["family"] = fam[fj["meta"]["formOnlyEvolutions"][s["name"]]]
    byDex = {s["dex"]: s for s in species}
    have = {t["d"] for t in tags}
    for t in tags:
        if t["d"] in byDex:
            t["f"] = byDex[t["d"]]["family"]
            t["k"] = byDex[t["d"]]["trophic"]["level"]       # diet-based level (approved 2026-12-13)
    added = 0
    for s in sorted(species, key=lambda s: s["dex"]):
        tr = s.get("trophic")
        if s["dex"] in have or not isinstance(tr, dict) or any((s.get("excluded") or {}).values()):
            continue
        w = (s.get("habitat") or {}).get("weights") or {}
        tags.append({
            "d": s["dex"],
            "n": " ".join(part.capitalize() for part in s["name"].split("-")),
            "t": "/".join(s.get("types") or []),
            "role": tr["role"],
            "k": tr["level"],
            "as": tr.get("preyClass") or "none",
            "eats": tr.get("prey") or [],
            "dn": (s.get("diel") or {}).get("cls"),
            "conf": tr.get("confidence"),
            "labs": [[k, round(v, 2)] for k, v in sorted(w.items(), key=lambda kv: -kv[1])[:3]],
            "f": s["family"],
        })
        added += 1
    print(f"Added {added} Gen 4+ Pokémon from the all-generation profiles.")

    outputPath.write_text(json.dumps(tags, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {len(tags)} Pokémon to {outputPath} ({overrideCount} with reviewer overrides).")


if __name__ == "__main__":
    buildTags()
